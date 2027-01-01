import http from 'node:http'
import { Readable } from 'node:stream'
import { timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE_NAME = 'dsh_agent_pack_sid'
const MAX_BODY_BYTES = 16 * 1024 * 1024 // 16 MiB cap for buffered requests

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

function parseCookies(headerValue) {
  const out = {}
  if (!headerValue) return out
  for (const part of String(headerValue).split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const rawVal = part.slice(idx + 1).trim()
    try {
      out[key] = decodeURIComponent(rawVal)
    } catch {
      out[key] = rawVal
    }
  }
  return out
}

function isAllowedHostHeader(hostHeader, port) {
  if (!hostHeader) return false
  const normalized = String(hostHeader).trim().toLowerCase()
  const allowed = new Set([
    `127.0.0.1:${port}`,
    `localhost:${port}`,
    `[::1]:${port}`,
    '127.0.0.1',
    'localhost',
    '[::1]',
  ])
  return allowed.has(normalized)
}

function isAllowedLoopbackOrigin(originHeader, port) {
  if (!originHeader) return false
  const normalized = String(originHeader).trim().toLowerCase()
  return normalized === `http://127.0.0.1:${port}`
    || normalized === `http://localhost:${port}`
    || normalized === `http://[::1]:${port}`
}

export function readNodeBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    req.on('data', (chunk) => {
      if (done) return
      total += chunk.length
      if (total > maxBytes) {
        done = true
        const err = new Error(`Request body exceeds ${maxBytes} bytes limit`)
        err.statusCode = 413
        req.resume()
        reject(err)
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!done) {
        done = true
        resolve(Buffer.concat(chunks))
      }
    })
    req.on('error', (err) => {
      if (!done) {
        done = true
        reject(err)
      }
    })
  })
}

async function nodeReqToWebRequest(req, origin) {
  const method = (req.method || 'GET').toUpperCase()
  const url = new URL(req.url || '/', origin).href
  const headers = new Headers()
  for (const [key, val] of Object.entries(req.headers)) {
    if (val === undefined) continue
    if (Array.isArray(val)) {
      for (const item of val) headers.append(key, item)
    } else {
      headers.set(key, val)
    }
  }
  const init = { method, headers }
  if (method !== 'GET' && method !== 'HEAD') {
    const bodyBuf = await readNodeBody(req)
    if (bodyBuf.length > 0) init.body = bodyBuf
  }
  return new Request(url, init)
}

async function writeWebResponse(webRes, nodeRes) {
  if (nodeRes.headersSent) return
  const status = webRes.status || 200
  const headers = {}
  const setCookies = typeof webRes.headers.getSetCookie === 'function' ? webRes.headers.getSetCookie() : []
  for (const [k, v] of webRes.headers.entries()) {
    if (k.toLowerCase() === 'set-cookie') continue
    headers[k] = v
  }
  if (setCookies.length > 0) {
    headers['set-cookie'] = setCookies
  }
  nodeRes.writeHead(status, headers)
  if (!webRes.body) {
    nodeRes.end()
    return
  }
  try {
    const nodeStream = Readable.fromWeb(webRes.body)
    await new Promise((resolvePipe, rejectPipe) => {
      nodeStream.on('error', rejectPipe)
      nodeRes.on('error', rejectPipe)
      nodeRes.on('finish', resolvePipe)
      nodeStream.pipe(nodeRes)
    })
  } catch {
    try { nodeRes.destroy() } catch { /* ignore */ }
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  })
  res.end(body)
}

/**
 * Local-only HTTP + WebSocket gateway hosting:
 *  - Plugin routes registered via `webServer.register(...)` (authenticated unless `route.auth === 'anonymous'`)
 *  - Plugin upgrades registered via `webServer.registerUpgrade(...)` (strict loopback Origin + auth check)
 *  - System handlers (/healthz, /auth/exchange, /mcp*, /api/agent-pack/*, /plugins/*, / web workbench)
 */
export function createHttpGateway({ token, validateSessionCookie, onSystemRequest }) {
  const exactRoutes = new Map()
  const prefixRoutes = []
  const upgradeRoutes = new Map()
  let listeningPort = 0
  let server = null

  function getOrigin() {
    return `http://127.0.0.1:${listeningPort}`
  }

  function isBearerAuthorized(req) {
    const authHeader = req.headers.authorization || ''
    return authHeader.startsWith('Bearer ') && safeEqual(authHeader.slice(7).trim(), token)
  }

  function isCookieAuthorized(req) {
    const cookies = parseCookies(req.headers.cookie)
    const sid = cookies[SESSION_COOKIE_NAME]
    if (!sid) return false
    if (typeof validateSessionCookie === 'function') return Boolean(validateSessionCookie(sid))
    return false
  }

  function isAuthorizedRequest(req) {
    return isBearerAuthorized(req) || isCookieAuthorized(req)
  }

  function registerRoute(pluginId, route) {
    if (!route || typeof route.path !== 'string') {
      throw new Error(`Invalid route registered by ${pluginId}`)
    }
    const entry = { pluginId, ...route }
    if (route.kind === 'prefix') {
      prefixRoutes.push(entry)
      prefixRoutes.sort((a, b) => b.path.length - a.path.length)
      return () => {
        const idx = prefixRoutes.indexOf(entry)
        if (idx >= 0) prefixRoutes.splice(idx, 1)
      }
    }
    exactRoutes.set(route.path, entry)
    return () => {
      if (exactRoutes.get(route.path) === entry) exactRoutes.delete(route.path)
    }
  }

  function registerUpgrade(pluginId, spec) {
    if (!spec || typeof spec.path !== 'string' || typeof spec.handler !== 'function') {
      throw new Error(`Invalid upgrade route registered by ${pluginId}`)
    }
    const entry = { pluginId, ...spec }
    upgradeRoutes.set(spec.path, entry)
    return () => {
      if (upgradeRoutes.get(spec.path) === entry) upgradeRoutes.delete(spec.path)
    }
  }

  function matchPluginRoute(pathname) {
    const exact = exactRoutes.get(pathname)
    if (exact) return exact
    for (const route of prefixRoutes) {
      if (pathname === route.path || pathname.startsWith(route.path.endsWith('/') ? route.path : `${route.path}/`)) {
        return route
      }
    }
    return null
  }

  function listRoutes(pluginId) {
    const out = []
    for (const r of exactRoutes.values()) {
      if (!pluginId || r.pluginId === pluginId) out.push({ kind: 'exact', path: r.path, pluginId: r.pluginId })
    }
    for (const r of prefixRoutes) {
      if (!pluginId || r.pluginId === pluginId) out.push({ kind: 'prefix', path: r.path, pluginId: r.pluginId })
    }
    for (const u of upgradeRoutes.values()) {
      if (!pluginId || u.pluginId === pluginId) out.push({ kind: 'upgrade', path: u.path, pluginId: u.pluginId })
    }
    return out
  }

  async function handleRequest(req, res) {
    // 1. Defend against DNS Rebinding
    if (!isAllowedHostHeader(req.headers.host, listeningPort)) {
      return sendJson(res, 403, { ok: false, error: 'Forbidden Host header (loopback only)' })
    }

    let parsedUrl
    try {
      parsedUrl = new URL(req.url || '/', getOrigin())
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Invalid request URL' })
    }

    const pathname = parsedUrl.pathname

    // 2. System endpoints (healthz, auth exchange, MCP, admin API, web shell static assets)
    if (typeof onSystemRequest === 'function') {
      const handled = await onSystemRequest(req, res, {
        url: parsedUrl,
        pathname,
        isBearerAuthorized: () => isBearerAuthorized(req),
        isCookieAuthorized: () => isCookieAuthorized(req),
        isAuthorized: () => isAuthorizedRequest(req),
        makeSessionCookieHeader: (sid) => `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Strict`,
        sendJson,
      })
      if (handled) return
    }

    // 3. Plugin HTTP routes
    const route = matchPluginRoute(pathname)
    if (!route) {
      return sendJson(res, 404, { ok: false, error: `Route not found: ${pathname}` })
    }

    // Require authentication on plugin routes unless explicitly declared anonymous
    // (e.g. dsh-cicd runner/v2 & webhook endpoints that perform their own token/HMAC auth).
    if (route.auth !== 'anonymous' && !isAuthorizedRequest(req)) {
      return sendJson(res, 401, { ok: false, error: 'Unauthorized: daemon session or Bearer token required' })
    }

    try {
      if (typeof route.handler === 'function') {
        await route.handler(req, res)
        return
      }
      if (typeof route.resource === 'function') {
        const webReq = await nodeReqToWebRequest(req, getOrigin())
        const webRes = await route.resource(webReq)
        if (!(webRes instanceof Response)) {
          return sendJson(res, 500, { ok: false, error: `Plugin ${route.pluginId} returned non-Response` })
        }
        await writeWebResponse(webRes, res)
        return
      }
      return sendJson(res, 500, { ok: false, error: `Invalid route definition on ${pathname}` })
    } catch (error) {
      if (!res.headersSent) {
        const status = error?.statusCode === 413 ? 413 : 500
        sendJson(res, status, { ok: false, error: error?.message || String(error) })
      }
    }
  }

  function handleUpgrade(req, socket, head) {
    if (!isAllowedHostHeader(req.headers.host, listeningPort)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    // Enforce exact loopback Origin and session/bearer auth to block CSWSH.
    if (!isAllowedLoopbackOrigin(req.headers.origin, listeningPort)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    if (!isAuthorizedRequest(req)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    let pathname = '/'
    try {
      pathname = new URL(req.url || '/', getOrigin()).pathname
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    const entry = upgradeRoutes.get(pathname)
    if (!entry) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    try {
      entry.handler(req, socket, head)
    } catch {
      try {
        socket.destroy()
      } catch {
        /* ignore */
      }
    }
  }

  async function start({ port = 0, host = '127.0.0.1' } = {}) {
    if (server) return { port: listeningPort, origin: getOrigin() }
    const srv = http.createServer((req, res) => {
      handleRequest(req, res).catch((err) => {
        if (!res.headersSent) {
          const status = err?.statusCode === 413 ? 413 : 500
          sendJson(res, status, { ok: false, error: err?.message || String(err) })
        }
      })
    })
    // Keep idle connections alive longer than Node's 5s default so clients (Workbench / MCP / tests)
    // reusing a pooled keep-alive socket after a long synchronous step don't race the server close
    // and hit ECONNRESET / "fetch failed". headersTimeout must stay greater than keepAliveTimeout.
    srv.keepAliveTimeout = 65000
    srv.headersTimeout = 66000
    srv.on('upgrade', handleUpgrade)
    await new Promise((resolveStart, rejectStart) => {
      const onError = (err) => {
        try { srv.close() } catch { /* ignore */ }
        rejectStart(err)
      }
      srv.once('error', onError)
      srv.listen(port, host, () => {
        srv.off('error', onError)
        server = srv
        listeningPort = srv.address().port
        resolveStart()
      })
    })
    return { port: listeningPort, origin: getOrigin() }
  }

  async function stop() {
    if (!server) return
    const current = server
    server = null
    listeningPort = 0
    await new Promise((resolveStop) => {
      const timer = setTimeout(() => resolveStop(), 1500)
      if (typeof timer.unref === 'function') timer.unref()
      current.close(() => {
        clearTimeout(timer)
        resolveStop()
      })
      if (typeof current.closeAllConnections === 'function') {
        current.closeAllConnections()
      }
    })
  }

  return {
    get port() {
      return listeningPort
    },
    getOrigin,
    registerRoute,
    registerUpgrade,
    listRoutes,
    start,
    stop,
  }
}
