import { randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import {
  DEFAULT_PORT,
  PACK_DIR,
  PACK_VERSION,
  WORKSPACE_PACKAGES_DIR,
  ensureRuntimeDirs,
  removeLockFile,
  resolveHomeDir,
  writeLockFile,
} from './paths.js'
import { createSqliteStorageHub } from './storage.js'
import { createHttpGateway, readNodeBody } from './http-gateway.js'
import { createPluginManager, createToolRegistry } from './plugin-manager.js'
import { createLifecycleManager } from './lifecycle.js'
import { createMcpHub } from './mcp-hub.js'
import { buildMagpiePanelBootJs, buildMagpiePanelHtml, buildMagpiePanelJs, getPanelCss } from './mcp-apps.js'
import { getBundleMeta } from './platform-bridges.js'
import { buildHostSnippets, exportHostBundles } from './adapters.js'
import { connectAgentHosts, detectAgentHosts, disconnectAgentHosts, resolveInstallMode } from './host-connector.js'
import {
  executeFullUninstall,
  inspectAllPlatforms,
  listPlatformRollbacks,
  planFullUninstall,
  rollbackPlatform,
  syncUpdatedPlatforms,
} from './platform-lifecycle.js'
import { runDoctor } from './doctor.js'

const WEB_DIR = resolve(PACK_DIR, 'web')
const DAEMON_VERSION = PACK_VERSION
const BOOTSTRAP_CODE_TTL_MS = 5 * 60 * 1000 // 5 minutes, single-use
const MAX_BOOTSTRAP_CODES = 64
const MAX_WEB_SESSIONS = 64
const MAGPIE_BOOT_NONCE_TTL_MS = 60 * 1000 // 60 seconds, single-use
const MAGPIE_PANEL_SESSION_TTL_MS = 30 * 60 * 1000 // 30 minutes, sliding
const MAX_MAGPIE_SESSIONS = 64
const VALID_MAGPIE_BUNDLES = new Set(['dsh-pack-all', 'dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd'])

function safeTokenEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

function isAllowedMagpieOrigin(originHeader, port) {
  if (originHeader === undefined || originHeader === null || originHeader === '') return true
  const raw = Array.isArray(originHeader) ? originHeader.join(',') : String(originHeader)
  const trimmed = raw.trim()
  if (trimmed === 'null') return true
  const lower = trimmed.toLowerCase()
  if (
    lower === `http://127.0.0.1:${port}`
    || lower === `http://localhost:${port}`
    || lower === `http://[::1]:${port}`
  ) {
    return true
  }
  return /^https?:\/\/wails\.localhost(:\d+)?$/i.test(trimmed)
}

function inferMagpieToolPluginId(tool, fallbackFilter = null) {
  const uri = tool?._meta?.['io.modelcontextprotocol/ui']?.resourceUri || tool?._meta?.ui?.resourceUri || ''
  const m = /^ui:\/\/dsh-agent-pack\/([a-z0-9_-]+)$/i.exec(String(uri))
  if (m) return m[1]
  const name = String(tool?.name || '')
  if (name.startsWith('aihot_')) return 'aihot'
  if (name.startsWith('remote_')) return 'remote'
  if (name.startsWith('wxmp_')) return 'wxmp'
  if (name.startsWith('cicd_')) return 'cicd'
  if (name.startsWith('agent_pack_')) return '_meta'
  return Array.isArray(fallbackFilter) && fallbackFilter.length === 1 ? fallbackFilter[0] : '_meta'
}

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
}

async function readJsonBody(req) {
  const buf = await readNodeBody(req, 1024 * 1024)
  const raw = buf.toString('utf8').trim()
  if (!raw) return {}
  return JSON.parse(raw)
}

function serveStaticFile(res, filePath, extraHeaders = {}) {
  if (!existsSync(filePath)) return false
  let st
  try {
    st = statSync(filePath)
  } catch {
    return false
  }
  if (!st.isFile()) return false
  const ext = extname(filePath).toLowerCase()
  const mime = MIME_MAP[ext] || 'application/octet-stream'
  const buf = readFileSync(filePath)
  res.writeHead(200, {
    'content-type': mime,
    'cache-control': 'no-cache',
    ...extraHeaders,
  })
  res.end(buf)
  return true
}

function sanitizePanelNext(panel) {
  const clean = String(panel || 'plugins').replace(/[^a-z0-9_-]/gi, '')
  return `/#panel/${encodeURIComponent(clean || 'plugins')}`
}

/**
 * Starts the @hongmaple0820/dsh-agent-pack universal local daemon.
 */
export async function startDaemon(options = {}) {
  const homeDir = resolveHomeDir(options.homeDir)
  const dirs = ensureRuntimeDirs(homeDir)
  const token = options.token || randomBytes(24).toString('hex')
  const requestedPort = Number.isInteger(options.port) ? options.port : DEFAULT_PORT
  const writeLock = options.writeLock !== false
  const startedAt = new Date().toISOString()

  const webSessions = new Set()
  const bootstrapCodes = new Map() // code -> { expiresAt }
  const magpieBootNonces = new Map() // nonce -> { panelToken, bundleName, pluginFilter, expiresAt }
  const magpiePanelSessions = new Map() // panelToken -> { bundleName, pluginFilter, expiresAt }

  function resolveMagpieBundleOptions(rawBundle) {
    const bundleName = VALID_MAGPIE_BUNDLES.has(rawBundle) ? rawBundle : 'dsh-pack-all'
    const meta = getBundleMeta(bundleName)
    const pluginFilter = meta.pluginFilter ? [meta.pluginFilter] : null
    const plugins = meta.pluginFilter ? [meta.pluginFilter] : ['aihot', 'remote', 'wxmp', 'cicd']
    return {
      bundleName,
      pluginFilter,
      panelOptions: {
        transportMode: 'magpie',
        bundleName,
        title: meta.titleZh || meta.displayName,
        subtitle: meta.displayName,
        version: DAEMON_VERSION,
        defaultPlugin: meta.pluginFilter || 'overview',
        defaultPanel: meta.defaultPanel,
        plugins,
        tools: meta.tools || [],
        subtitleBadge: 'Magpie Panel (isolated service)',
      },
    }
  }

  function mintMagpiePanelSession(rawBundle) {
    const now = Date.now()
    for (const [k, v] of magpieBootNonces.entries()) {
      if (v.expiresAt <= now) magpieBootNonces.delete(k)
    }
    for (const [k, v] of magpiePanelSessions.entries()) {
      if (v.expiresAt <= now) magpiePanelSessions.delete(k)
    }
    while (magpieBootNonces.size >= MAX_MAGPIE_SESSIONS) {
      const oldest = magpieBootNonces.keys().next().value
      if (oldest === undefined) break
      magpieBootNonces.delete(oldest)
    }
    while (magpiePanelSessions.size >= MAX_MAGPIE_SESSIONS) {
      const oldest = magpiePanelSessions.keys().next().value
      if (oldest === undefined) break
      magpiePanelSessions.delete(oldest)
    }
    const spec = resolveMagpieBundleOptions(rawBundle)
    const panelToken = randomBytes(24).toString('hex')
    const bootNonce = randomBytes(16).toString('hex')
    magpiePanelSessions.set(panelToken, {
      bundleName: spec.bundleName,
      pluginFilter: spec.pluginFilter,
      expiresAt: now + MAGPIE_PANEL_SESSION_TTL_MS,
    })
    magpieBootNonces.set(bootNonce, {
      panelToken,
      bundleName: spec.bundleName,
      pluginFilter: spec.pluginFilter,
      expiresAt: now + MAGPIE_BOOT_NONCE_TTL_MS,
    })
    return { bootNonce, panelToken, ...spec }
  }

  function consumeMagpieBootNonce(nonce) {
    if (!nonce || typeof nonce !== 'string') return null
    const entry = magpieBootNonces.get(nonce)
    if (!entry) return null
    magpieBootNonces.delete(nonce)
    if (entry.expiresAt <= Date.now()) return null
    return entry
  }

  function validateMagpiePanelToken(incoming) {
    if (!incoming || typeof incoming !== 'string') return null
    const now = Date.now()
    let matchedKey = null
    let matchedVal = null
    for (const [k, v] of magpiePanelSessions.entries()) {
      if (v.expiresAt <= now) {
        magpiePanelSessions.delete(k)
        continue
      }
      if (safeTokenEqual(k, incoming)) {
        matchedKey = k
        matchedVal = v
      }
    }
    if (!matchedVal) return null
    matchedVal.expiresAt = now + MAGPIE_PANEL_SESSION_TTL_MS
    return { token: matchedKey, ...matchedVal }
  }

  function mintBootstrapCode() {
    const now = Date.now()
    for (const [k, v] of bootstrapCodes.entries()) {
      if (v.expiresAt <= now) bootstrapCodes.delete(k)
    }
    while (bootstrapCodes.size >= MAX_BOOTSTRAP_CODES) {
      const oldest = bootstrapCodes.keys().next().value
      if (oldest === undefined) break
      bootstrapCodes.delete(oldest)
    }
    const code = randomBytes(20).toString('hex')
    bootstrapCodes.set(code, { expiresAt: now + BOOTSTRAP_CODE_TTL_MS })
    return code
  }

  function consumeBootstrapCode(code) {
    if (!code || typeof code !== 'string') return false
    const entry = bootstrapCodes.get(code)
    if (!entry) return false
    bootstrapCodes.delete(code)
    return entry.expiresAt > Date.now()
  }

  function createWebSession() {
    while (webSessions.size >= MAX_WEB_SESSIONS) {
      const oldest = webSessions.values().next().value
      if (oldest === undefined) break
      webSessions.delete(oldest)
    }
    const sid = randomBytes(24).toString('hex')
    webSessions.add(sid)
    return sid
  }

  function mintPanelUrl(panel = 'plugins') {
    const code = mintBootstrapCode()
    const next = sanitizePanelNext(panel)
    return `${httpGateway.getOrigin()}/auth/exchange?code=${encodeURIComponent(code)}&next=${encodeURIComponent(next)}`
  }

  const storageHub = createSqliteStorageHub(dirs.storage)
  const toolRegistry = createToolRegistry()
  const workbenchSseClients = new Set()

  function broadcastWorkbenchEvent(event) {
    if (workbenchSseClients.size === 0) return 0
    const payload = `event: change\ndata: ${JSON.stringify({ ts: Date.now(), ...(event || {}) })}\n\n`
    let sent = 0
    for (const client of [...workbenchSseClients]) {
      try {
        client.res.write(payload)
        sent++
      } catch {
        clearInterval(client.keepalive)
        workbenchSseClients.delete(client)
      }
    }
    return sent
  }

  let pluginManager = null
  let lifecycle = null
  let mcpHub = null
  let httpGateway = null
  let stopped = false

  function getDaemonInfo() {
    return {
      name: '@hongmaple0820/dsh-agent-pack',
      version: DAEMON_VERSION,
      pid: process.pid,
      port: httpGateway?.port || 0,
      origin: httpGateway?.getOrigin() || '',
      homeDir,
      startedAt,
    }
  }

  async function handleSystemRequest(req, res, helpers) {
    const { url, pathname, isBearerAuthorized, isAuthorized, makeSessionCookieHeader, sendJson } = helpers

    // 1. Health check (loopback only, unauthenticated for bridge discovery; never returns secrets)
    if (pathname === '/healthz') {
      sendJson(res, 200, {
        ok: true,
        ...getDaemonInfo(),
        plugins: pluginManager ? pluginManager.listPlugins().map((p) => ({
          id: p.id,
          status: p.status,
          enabled: p.enabled,
          version: p.version,
          toolProfile: p.toolProfile,
          exposedTools: p.exposedTools,
        })) : [],
      })
      return true
    }

    // 2. Single-use bootstrap code exchange -> separate HttpOnly browser session cookie
    if (pathname === '/auth/exchange' && req.method === 'GET') {
      const code = url.searchParams.get('code') || ''
      if (!consumeBootstrapCode(code)) {
        sendJson(res, 401, { ok: false, error: 'Invalid or expired bootstrap code. Run `dsh-agent-pack open` or call `agent_pack_open_panel`.' })
        return true
      }
      const sid = createWebSession()
      const rawNext = url.searchParams.get('next') || '/#panel/plugins'
      const safeNext = (rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/\\')) ? rawNext : '/#panel/plugins'
      res.writeHead(302, {
        location: safeNext,
        'set-cookie': makeSessionCookieHeader(sid),
        'cache-control': 'no-store',
      })
      res.end()
      return true
    }

    // 3. MCP Streamable HTTP endpoint (/mcp or /mcp/:pluginId)
    if (pathname === '/mcp' || pathname.startsWith('/mcp/')) {
      if (!isBearerAuthorized()) {
        sendJson(res, 401, { ok: false, error: 'Unauthorized: valid Bearer token required for /mcp' })
        return true
      }
      await mcpHub.handleHttpRequest(req, res, helpers)
      return true
    }

    // 3b. Magpie isolated interactive panel (/magpie-panel/*)
    // Security model:
    //  - Strictly isolated from /api/agent-pack/* and /mcp (never exposes daemon.token or admin routes).
    //  - HTML & single-use boot.js NEVER emit Access-Control-Allow-Origin, blocking cross-site token theft.
    //  - /magpie-panel/api/* enforces loopback/null/wails Origin fence + constant-time x-dsh-panel-token.
    if (pathname === '/magpie-panel') {
      if (!isAllowedMagpieOrigin(req.headers.origin, httpGateway.port)) {
        sendJson(res, 403, { ok: false, error: 'Forbidden Origin for Magpie panel' })
        return true
      }
      res.writeHead(302, {
        location: `magpie-panel/${url.search || ''}`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      })
      res.end()
      return true
    }

    if (pathname.startsWith('/magpie-panel/')) {
      const boundPort = httpGateway.port
      if (!isAllowedMagpieOrigin(req.headers.origin, boundPort)) {
        sendJson(res, 403, { ok: false, error: 'Forbidden Origin for Magpie panel' })
        return true
      }

      if (pathname.startsWith('/magpie-panel/api/')) {
        const apiCorsHeaders = {
          'access-control-allow-origin': '*',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
        }
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            ...apiCorsHeaders,
            'access-control-allow-methods': 'GET, POST, OPTIONS',
            'access-control-allow-headers': 'content-type, x-dsh-panel-token',
            'access-control-max-age': '86400',
            'cache-control': 'no-store',
          })
          res.end()
          return true
        }
        const incomingToken = typeof req.headers['x-dsh-panel-token'] === 'string'
          ? req.headers['x-dsh-panel-token'].trim()
          : ''
        const panelSession = validateMagpiePanelToken(incomingToken)
        if (!panelSession) {
          sendJson(res, 401, { ok: false, error: 'Unauthorized: valid x-dsh-panel-token required' }, apiCorsHeaders)
          return true
        }

        if (pathname === '/magpie-panel/api/status' && req.method === 'GET') {
          const allPlugins = pluginManager.listPlugins()
          const filteredPlugins = Array.isArray(panelSession.pluginFilter) && panelSession.pluginFilter.length > 0
            ? allPlugins.filter((p) => panelSession.pluginFilter.includes(p.id))
            : allPlugins
          sendJson(res, 200, {
            ok: true,
            running: true,
            bundle: panelSession.bundleName,
            daemon: getDaemonInfo(),
            plugins: filteredPlugins,
          }, apiCorsHeaders)
          return true
        }

        if (pathname === '/magpie-panel/api/tools' && req.method === 'GET') {
          const requestedPlugin = (url.searchParams.get('pluginId') || '').trim()
          let effectiveFilter = panelSession.pluginFilter
          if (!effectiveFilter && requestedPlugin && requestedPlugin !== 'overview' && requestedPlugin !== '_meta') {
            effectiveFilter = [requestedPlugin]
          }
          const reply = await mcpHub.handleJsonRpcMessage(
            { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
            { pluginFilter: effectiveFilter, profileOverride: null },
          )
          const rawTools = Array.isArray(reply?.result?.tools) ? reply.result.tools : []
          const byPlugin = {}
          const tools = rawTools.map((t) => {
            const pluginId = inferMagpieToolPluginId(t, effectiveFilter)
            const item = {
              name: t.name,
              description: t.description || '',
              inputSchema: t.inputSchema || { type: 'object', properties: {} },
              annotations: t.annotations || {},
              pluginId,
            }
            if (!byPlugin[pluginId]) byPlugin[pluginId] = []
            byPlugin[pluginId].push(item)
            return item
          })
          sendJson(res, 200, {
            ok: true,
            bundle: panelSession.bundleName,
            tools,
            byPlugin,
          }, apiCorsHeaders)
          return true
        }

        if (pathname === '/magpie-panel/api/tool' && req.method === 'POST') {
          let body
          try {
            body = await readJsonBody(req)
          } catch (error) {
            sendJson(res, error?.statusCode === 413 ? 413 : 400, { ok: false, error: 'Invalid JSON request body' }, apiCorsHeaders)
            return true
          }
          const name = typeof body?.name === 'string' ? body.name.trim() : ''
          if (!name) {
            sendJson(res, 400, { ok: false, error: 'Missing required field: name' }, apiCorsHeaders)
            return true
          }
          const toolArgs = body?.arguments && typeof body.arguments === 'object' && !Array.isArray(body.arguments)
            ? body.arguments
            : {}
          const reply = await mcpHub.handleJsonRpcMessage(
            { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: toolArgs } },
            { pluginFilter: panelSession.pluginFilter, profileOverride: null },
          )
          if (reply?.error) {
            sendJson(res, 400, { ok: false, error: reply.error.message || 'Tool execution error' }, apiCorsHeaders)
            return true
          }
          const result = reply?.result || { content: [{ type: 'text', text: 'OK' }] }
          const errText = result?.isError
            ? (Array.isArray(result?.content) ? result.content.map((c) => c?.text).filter(Boolean).join('\n') : 'Tool returned error')
            : undefined
          sendJson(res, 200, {
            ok: !result?.isError,
            isError: Boolean(result?.isError),
            content: result?.content || [],
            structuredContent: result?.structuredContent,
            ...(errText ? { error: errText } : {}),
          }, apiCorsHeaders)
          return true
        }

        if (pathname === '/magpie-panel/api/open-workbench' && req.method === 'POST') {
          let body = {}
          try {
            body = await readJsonBody(req)
          } catch {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON request body' }, apiCorsHeaders)
            return true
          }
          const defaultTarget = Array.isArray(panelSession.pluginFilter) && panelSession.pluginFilter.length === 1
            ? panelSession.pluginFilter[0]
            : 'plugins'
          const requestedPanel = typeof body?.panel === 'string' && body.panel.trim()
            ? body.panel.trim()
            : defaultTarget
          const targetPanel = Array.isArray(panelSession.pluginFilter) && panelSession.pluginFilter.length === 1
            ? panelSession.pluginFilter[0]
            : requestedPanel
          sendJson(res, 200, { ok: true, url: mintPanelUrl(targetPanel) }, apiCorsHeaders)
          return true
        }

        sendJson(res, 404, { ok: false, error: `Unknown Magpie panel API: ${pathname}` }, apiCorsHeaders)
        return true
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Method not allowed' })
        return true
      }

      // Non-API Magpie panel assets: NEVER emit Access-Control-Allow-Origin.
      if (pathname === '/magpie-panel/' || pathname === '/magpie-panel/index.html') {
        const minted = mintMagpiePanelSession(url.searchParams.get('bundle') || '')
        const html = buildMagpiePanelHtml(minted.panelOptions, { bootNonce: minted.bootNonce })
        const loopbackOrigins = `http://127.0.0.1:${boundPort} http://localhost:${boundPort}`
        const csp = [
          'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox',
          "default-src 'none'",
          `script-src 'self' ${loopbackOrigins}`,
          `style-src 'self' 'unsafe-inline' ${loopbackOrigins}`,
          `connect-src 'self' ${loopbackOrigins}`,
          `img-src 'self' data: ${loopbackOrigins}`,
        ].join('; ')
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'content-security-policy': csp,
        })
        res.end(req.method === 'HEAD' ? '' : html)
        return true
      }

      if (pathname === '/magpie-panel/boot.js') {
        const nonce = url.searchParams.get('n') || ''
        const entry = consumeMagpieBootNonce(nonce)
        if (!entry) {
          sendJson(res, 401, { ok: false, error: 'Invalid or expired Magpie panel boot nonce' }, {
            'x-content-type-options': 'nosniff',
            'referrer-policy': 'no-referrer',
          })
          return true
        }
        const spec = resolveMagpieBundleOptions(entry.bundleName)
        const js = buildMagpiePanelBootJs({ ...spec.panelOptions, panelToken: entry.panelToken })
        res.writeHead(200, {
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
        })
        res.end(req.method === 'HEAD' ? '' : js)
        return true
      }

      if (pathname === '/magpie-panel/panel.css') {
        const css = getPanelCss()
        res.writeHead(200, {
          'content-type': 'text/css; charset=utf-8',
          'cache-control': 'no-cache',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
        })
        res.end(req.method === 'HEAD' ? '' : css)
        return true
      }

      if (pathname === '/magpie-panel/panel.js') {
        const js = buildMagpiePanelJs()
        res.writeHead(200, {
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'no-cache',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
        })
        res.end(req.method === 'HEAD' ? '' : js)
        return true
      }

      sendJson(res, 404, { ok: false, error: `Unknown Magpie panel asset: ${pathname}` })
      return true
    }

    // 4. Admin & Workbench management API (/api/agent-pack/*)
    if (pathname.startsWith('/api/agent-pack/')) {
      const isWrite = req.method !== 'GET' && req.method !== 'HEAD'
      if (!isAuthorized()) {
        sendJson(res, 401, { ok: false, error: 'Unauthorized: open Workbench via `dsh-agent-pack open` or `agent_pack_open_panel`' })
        return true
      }
      if (isWrite && !isBearerAuthorized() && req.headers['x-agent-pack-csrf'] !== '1') {
        sendJson(res, 403, { ok: false, error: 'Missing x-agent-pack-csrf: 1 header for write operation' })
        return true
      }

      if (pathname === '/api/agent-pack/auth/mint-code' && req.method === 'POST') {
        if (!isBearerAuthorized()) {
          sendJson(res, 403, { ok: false, error: 'Bearer token required to mint bootstrap code' })
          return true
        }
        try {
          const body = await readJsonBody(req)
          sendJson(res, 200, { ok: true, url: mintPanelUrl(body.panel || 'plugins') })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/events' && req.method === 'GET') {
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        })
        res.write(': connected\n\n')
        const keepalive = setInterval(() => {
          try { res.write(': keepalive\n\n') } catch { /* ignore */ }
        }, 25_000)
        if (typeof keepalive.unref === 'function') keepalive.unref()
        const client = { res, keepalive }
        workbenchSseClients.add(client)
        const cleanup = () => {
          clearInterval(keepalive)
          workbenchSseClients.delete(client)
        }
        req.on('close', cleanup)
        res.on('close', cleanup)
        res.on('error', cleanup)
        return true
      }

      if (pathname === '/api/agent-pack/tools' && req.method === 'GET') {
        const queryPlugins = url.searchParams.get('plugins')
        const pluginFilter = queryPlugins
          ? queryPlugins.split(',').map((s) => s.trim()).filter(Boolean)
          : null
        const profileOverride = url.searchParams.get('profile') || null
        const includeHidden = url.searchParams.get('all') === '1'
        const visible = mcpHub
          ? mcpHub.resolveVisibleTools({ pluginFilter, profileOverride: includeHidden ? 'full' : profileOverride })
          : []
        sendJson(res, 200, {
          ok: true,
          tools: visible.map((v) => ({
            name: v.mcpTool.name,
            pluginId: v.pluginId,
            isMeta: Boolean(v.isMeta),
            description: v.mcpTool.description,
            inputSchema: v.mcpTool.inputSchema,
            annotations: v.mcpTool.annotations,
          })),
        })
        return true
      }

      if (pathname === '/api/agent-pack/tools/call' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const toolName = String(body.name || '').trim()
          if (!toolName) {
            sendJson(res, 400, { ok: false, code: 'INVALID_PARAM', error: 'name is required' })
            return true
          }
          const rpcReply = await mcpHub.handleJsonRpcMessage({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: {
              name: toolName,
              arguments: body.arguments && typeof body.arguments === 'object' ? body.arguments : {},
            },
          }, { profileOverride: body.profile || 'full' })
          const result = rpcReply?.result || {}
          const isError = Boolean(result.isError)
          let parsed = result.structuredContent
          if (parsed === undefined && Array.isArray(result.content) && result.content[0]?.text) {
            try { parsed = JSON.parse(result.content[0].text) } catch { parsed = result.content[0].text }
          }
          sendJson(res, isError ? 400 : 200, {
            ok: !isError,
            name: toolName,
            result: parsed,
            content: result.content,
          })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/status' && req.method === 'GET') {
        const lc = lifecycle.getSettings()
        sendJson(res, 200, {
          ok: true,
          daemon: getDaemonInfo(),
          plugins: pluginManager.listPlugins(),
          catalog: lifecycle.getCatalog(),
          lifecycle: lc,
          circuits: mcpHub ? mcpHub.getCircuitState() : {},
          snippets: buildHostSnippets({ origin: httpGateway.getOrigin(), homeDir }),
          logs: pluginManager.getLogs().slice(-50),
        })
        return true
      }

      if (pathname === '/api/agent-pack/plugins/toggle' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          let plugin = null
          if (typeof body.enabled === 'boolean') plugin = await pluginManager.setEnabled(body.pluginId, body.enabled)
          if (typeof body.toolProfile === 'string') plugin = await pluginManager.setToolProfile(body.pluginId, body.toolProfile)
          if (typeof body.autoUpdate === 'string') plugin = await pluginManager.setAutoUpdatePolicy(body.pluginId, body.autoUpdate)
          if (body.config && typeof body.config === 'object') plugin = await pluginManager.updateConfig(body.pluginId, body.config)
          sendJson(res, 200, { ok: true, plugin })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/plugins/reload' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const plugin = await pluginManager.reloadPlugin(body.pluginId)
          sendJson(res, 200, { ok: true, plugin })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/plugins/install' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const plugin = await lifecycle.installPlugin({
            source: body.source || 'npm',
            spec: body.spec,
            id: body.id,
            path: body.path,
            packageName: body.packageName,
            toolProfile: body.toolProfile || 'core',
            registry: body.registry,
          })
          sendJson(res, 200, { ok: true, plugin })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/plugins/uninstall' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const result = await lifecycle.uninstallPlugin(body.pluginId, {
            purgeData: Boolean(body.purgeData),
          })
          sendJson(res, 200, { ok: true, ...result })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      // Backward-compatible alias for local path registration
      if (pathname === '/api/agent-pack/plugins/register' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const plugin = await lifecycle.installPlugin({
            source: 'local',
            id: body.id,
            path: body.path,
            toolProfile: body.toolProfile || 'core',
          })
          sendJson(res, 200, { ok: true, plugin })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/updates/check' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const result = await lifecycle.checkUpdates({ registry: body.registry })
          sendJson(res, 200, { ok: true, ...result })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/updates/apply' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          if (body.all === true) {
            const result = await lifecycle.updateAll({ trigger: 'manual', respectAutoPolicy: false, registry: body.registry })
            sendJson(res, 200, { ok: true, ...result })
          } else {
            const result = await lifecycle.updatePlugin(body.pluginId, {
              targetVersion: body.targetVersion || 'latest',
              registry: body.registry,
              trigger: 'manual',
            })
            sendJson(res, 200, { ok: true, ...result })
          }
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error), rolledBack: Boolean(error?.rolledBack) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/updates/settings' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const settings = lifecycle.updateAutoUpdateSettings(body)
          sendJson(res, 200, { ok: true, lifecycle: settings })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/adapters/export' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const outDir = (body.outDir && isBearerAuthorized()) ? resolve(body.outDir) : dirs.adapters
          const mode = body.mode === 'local' ? 'local' : 'portable'
          const result = exportHostBundles({
            outDir,
            origin: httpGateway.getOrigin(),
            homeDir,
            mode,
          })
          sendJson(res, 200, { ok: true, ...result })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/doctor' && (req.method === 'GET' || req.method === 'POST')) {
        try {
          const body = req.method === 'POST' ? await readJsonBody(req) : {}
          const report = await runDoctor({
            homeDir,
            packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
            fix: req.method === 'POST' && Boolean(body.fix),
            probeNetwork: req.method === 'POST' ? Boolean(body.probeNetwork) : url.searchParams.get('network') === '1',
            registry: body.registry,
            fetchImpl: options.fetchImpl || globalThis.fetch,
          })
          sendJson(res, 200, report)
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/hosts' && req.method === 'GET') {
        const bundle = url.searchParams.get('bundle') || url.searchParams.get('plugins') || ''
        const defaultMode = resolveInstallMode({ packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR })
        const platformStatus = inspectAllPlatforms({
          packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
          homeDir,
        })
        const statusById = new Map(platformStatus.platforms.map((p) => [p.id, p]))
        const hosts = detectAgentHosts({ bundle: bundle || undefined }).map((h) => {
          const st = statusById.get(h.id)
          return {
            ...h,
            drifted: Boolean(st?.drifted),
            driftedFiles: st?.driftedFiles || [],
            driftedReasons: st?.driftedReasons || [],
            driftDetails: st?.driftDetails || [],
            remediationHints: st?.remediationHints || [],
            rollbackCount: st?.rollbackCount || 0,
            latestRollbackId: st?.latestRollbackId || null,
            installedVersion: st?.installedVersion || null,
            availableVersion: st?.availableVersion || null,
            installMode: st?.installMode || null,
          }
        })
        sendJson(res, 200, {
          ok: true,
          bundle: bundle || 'dsh-pack-all',
          defaultMode,
          summary: platformStatus.summary,
          hosts,
        })
        return true
      }

      if (pathname === '/api/agent-pack/platforms/status' && req.method === 'GET') {
        sendJson(res, 200, inspectAllPlatforms({
          packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
          homeDir,
        }))
        return true
      }

      if (pathname === '/api/agent-pack/platforms/sync' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const result = syncUpdatedPlatforms({
            targets: Array.isArray(body.targets) ? body.targets : undefined,
            mode: typeof body.mode === 'string' && ['auto', 'local', 'portable'].includes(body.mode) ? body.mode : 'auto',
            force: Boolean(body.force),
            dryRun: Boolean(body.dryRun),
            packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
            homeDir,
          })
          sendJson(res, 200, result)
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/platforms/rollbacks' && req.method === 'GET') {
        try {
          const hostId = url.searchParams.get('hostId') || undefined
          sendJson(res, 200, listPlatformRollbacks({ hostId, homeDir }))
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/platforms/rollback' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const hostId = typeof body.hostId === 'string' ? body.hostId.trim() : ''
          if (!hostId) {
            sendJson(res, 400, { ok: false, error: 'Missing required field: hostId' })
            return true
          }
          const result = rollbackPlatform(hostId, {
            backupId: typeof body.backupId === 'string' && body.backupId.trim() ? body.backupId.trim() : undefined,
            dryRun: Boolean(body.dryRun),
            homeDir,
          })
          sendJson(res, 200, result)
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/platforms/uninstall-plan' && req.method === 'GET') {
        sendJson(res, 200, planFullUninstall({
          packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
          homeDir,
        }))
        return true
      }

      if (pathname === '/api/agent-pack/platforms/uninstall-all' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const result = executeFullUninstall({
            packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
            homeDir,
            dryRun: body.dryRun !== false,
            purgeData: Boolean(body.purgeData),
            confirmPurge: Boolean(body.confirmPurge),
          })
          sendJson(res, 200, result)
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/hosts/connect' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const rawMode = typeof body.mode === 'string' && ['auto', 'local', 'portable'].includes(body.mode)
            ? body.mode
            : 'auto'
          const result = connectAgentHosts({
            targets: Array.isArray(body.targets) ? body.targets : undefined,
            mode: rawMode,
            bundle: body.bundle || '',
            plugins: body.plugins || '',
            profile: body.profile || 'core',
            repoDir: typeof body.repoDir === 'string' && body.repoDir.trim() ? body.repoDir.trim() : undefined,
            path: typeof body.path === 'string' && body.path.trim() ? body.path.trim() : undefined,
            homeDir: typeof body.homeDir === 'string' && body.homeDir.trim() ? body.homeDir.trim() : undefined,
            packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
            dryRun: Boolean(body.dryRun),
          })
          sendJson(res, 200, result)
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/hosts/disconnect' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const result = disconnectAgentHosts({
            targets: Array.isArray(body.targets) ? body.targets : undefined,
            bundle: body.bundle || '',
            plugins: body.plugins || '',
            repoDir: typeof body.repoDir === 'string' && body.repoDir.trim() ? body.repoDir.trim() : undefined,
            path: typeof body.path === 'string' && body.path.trim() ? body.path.trim() : undefined,
            packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
            dryRun: Boolean(body.dryRun),
          })
          sendJson(res, 200, result)
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/bootstrap' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          const result = await lifecycle.bootstrapCorePlugins({
            ids: Array.isArray(body.ids) ? body.ids : undefined,
            registry: body.registry,
            toolProfile: body.toolProfile || 'core',
          })
          sendJson(res, 200, result)
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/circuit/reset' && req.method === 'POST') {
        try {
          const body = await readJsonBody(req)
          mcpHub.resetCircuit(body.pluginId || undefined)
          sendJson(res, 200, { ok: true, circuits: mcpHub.getCircuitState() })
        } catch (error) {
          sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        }
        return true
      }

      if (pathname === '/api/agent-pack/shutdown' && req.method === 'POST') {
        if (!isBearerAuthorized()) {
          sendJson(res, 403, { ok: false, error: 'Bearer token required to shut down daemon' })
          return true
        }
        sendJson(res, 200, { ok: true, shuttingDown: true })
        setTimeout(() => { stop().catch(() => {}) }, 50)
        return true
      }

      sendJson(res, 404, { ok: false, error: `Unknown admin endpoint: ${pathname}` })
      return true
    }

    // 5. Plugin client.js & icon.svg serving (/plugins/:id/client.js)
    const pluginAssetMatch = /^\/plugins\/([a-z0-9_-]+)\/(client\.js|icon\.svg)$/i.exec(pathname)
    if (pluginAssetMatch && req.method === 'GET') {
      if (!isAuthorized()) {
        sendJson(res, 401, { ok: false, error: 'Unauthorized' })
        return true
      }
      const [, pluginId, file] = pluginAssetMatch
      if (file === 'client.js') {
        const code = pluginManager.readPluginClientCode(pluginId)
        if (!code) {
          sendJson(res, 404, { ok: false, error: `No client.js for plugin ${pluginId}` })
          return true
        }
        res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-cache' })
        res.end(code)
        return true
      }
      const svg = pluginManager.readPluginIcon(pluginId)
      if (!svg) {
        sendJson(res, 404, { ok: false, error: `No icon.svg for plugin ${pluginId}` })
        return true
      }
      res.writeHead(200, {
        'content-type': 'image/svg+xml',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      })
      res.end(svg)
      return true
    }

    // 6. Web Workbench static shell files (NEVER auto-mints auth cookies on GET /)
    if (req.method === 'GET' && pathname === '/favicon.ico') {
      res.writeHead(204, { 'cache-control': 'public, max-age=86400' })
      res.end()
      return true
    }

    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      if (serveStaticFile(res, join(WEB_DIR, 'index.html'))) return true
    }

    if (req.method === 'GET' && pathname.startsWith('/shell/')) {
      const rel = pathname.slice('/shell/'.length)
      if (rel && !rel.includes('\0')) {
        const resolved = resolve(WEB_DIR, rel)
        if (resolved.startsWith(WEB_DIR + sep) && serveStaticFile(res, resolved)) return true
      }
    }

    return false
  }

  httpGateway = createHttpGateway({
    token,
    validateSessionCookie: (sid) => webSessions.has(sid),
    onSystemRequest: handleSystemRequest,
  })

  async function stop() {
    if (stopped) return
    stopped = true
    try {
      if (lifecycle) lifecycle.stopScheduler()
      for (const client of [...workbenchSseClients]) {
        clearInterval(client.keepalive)
        try { client.res.end() } catch { /* ignore */ }
        workbenchSseClients.delete(client)
      }
      if (mcpHub) mcpHub.closeAllStreams()
      if (pluginManager) await pluginManager.disposeAll()
    } finally {
      await httpGateway.stop()
      await storageHub.closeAll()
      if (writeLock) removeLockFile(homeDir, process.pid)
    }
  }

  try {
    let listenResult
    try {
      listenResult = await httpGateway.start({ port: requestedPort, host: '127.0.0.1' })
    } catch (error) {
      if (error?.code === 'EADDRINUSE' && options.allowPortFallback !== false && requestedPort !== 0) {
        listenResult = await httpGateway.start({ port: 0, host: '127.0.0.1' })
      } else {
        throw error
      }
    }

    const services = {
      storage: storageHub,
      profileContext: {
        home: dirs.home,
        dir: dirs.profile,
        name: 'default',
      },
    }

    pluginManager = createPluginManager({
      homeDir,
      packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
      services,
      httpGateway,
      toolRegistry,
      internalToken: token,
      initialPlugins: options.plugins,
      persistConfig: options.persistConfig !== false,
      onChange: (ev) => {
        if (mcpHub) mcpHub.notifyListChanged(ev || {})
        broadcastWorkbenchEvent({ type: 'plugin-change', ...(ev || {}) })
      },
    })

    lifecycle = createLifecycleManager({
      homeDir,
      packagesRoot: options.packagesRoot || WORKSPACE_PACKAGES_DIR,
      pluginManager,
      fetchImpl: options.fetchImpl || globalThis.fetch,
      npmRunner: options.npmRunner,
      allowLoopbackRegistry: Boolean(options.allowLoopbackRegistry),
    })

    mcpHub = createMcpHub({
      pluginManager,
      lifecycle,
      httpGateway,
      getDaemonInfo,
      mintPanelUrl,
      onToolMutation: (ev) => {
        broadcastWorkbenchEvent({ type: 'tool-mutation', ...(ev || {}) })
      },
      circuitThreshold: options.circuitThreshold,
      circuitCooldownMs: options.circuitCooldownMs,
    })

    await pluginManager.init()

    if (options.autoUpdateScheduler !== false) {
      lifecycle.startScheduler({ initialDelayMs: options.initialUpdateCheckDelayMs ?? 15_000 })
    }

    if (writeLock) {
      writeLockFile(homeDir, {
        pid: process.pid,
        version: DAEMON_VERSION,
        port: listenResult.port,
        origin: listenResult.origin,
        token,
        startedAt,
      })
    }

    return {
      port: listenResult.port,
      origin: listenResult.origin,
      token,
      homeDir,
      pluginManager,
      lifecycle,
      mcpHub,
      httpGateway,
      toolRegistry,
      getDaemonInfo,
      mintPanelUrl,
      stop,
    }
  } catch (error) {
    await stop()
    throw error
  }
}
