import { spawn } from 'node:child_process'
import http from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PACK_VERSION, isProcessAlive, readLockFile, resolveHomeDir } from './paths.js'
import { compareSemver } from './lifecycle.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const DAEMON_BIN = resolve(HERE, '..', 'bin', 'daemon.mjs')

export function httpRequest({ port, path, method = 'GET', headers = {}, body = null, timeoutMs = 120000 }) {
  return new Promise((resolveReq, rejectReq) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path,
        method,
        headers: { Connection: 'close', ...headers },
        agent: false,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('error', rejectReq)
        res.on('end', () => {
          resolveReq({
            status: res.statusCode || 0,
            headers: res.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          })
        })
      },
    )
    req.on('timeout', () => req.destroy(new Error('HTTP request timed out')))
    req.on('error', rejectReq)
    if (body !== null && body !== undefined) req.write(body)
    req.end()
  })
}

export async function probeDaemon(homeDir) {
  const lock = readLockFile(homeDir)
  if (!lock || !lock.port || !lock.token || !isProcessAlive(lock.pid)) return null
  try {
    const res = await httpRequest({ port: lock.port, path: '/healthz', timeoutMs: 1000 })
    if (res.status !== 200) return null
    const data = JSON.parse(res.text)
    if (!data?.ok || data.pid !== lock.pid || resolve(data.homeDir || '') !== resolve(homeDir)) return null
    return { ...lock, version: data.version || lock.version || null }
  } catch {
    return null
  }
}

async function stopOutdatedDaemon(live) {
  try {
    await httpRequest({
      port: live.port,
      path: '/api/agent-pack/shutdown',
      method: 'POST',
      headers: { authorization: `Bearer ${live.token}` },
      timeoutMs: 3000,
    })
  } catch {
    return
  }
  const deadline = Date.now() + 4000
  while (Date.now() < deadline && isProcessAlive(live.pid)) {
    await new Promise((r) => setTimeout(r, 100))
  }
}

export async function ensureDaemon(homeDir, { autoUpgrade = true, timeoutMs = 25_000 } = {}) {
  const live = await probeDaemon(homeDir)
  if (live) {
    if (autoUpgrade && live.version && compareSemver(PACK_VERSION, live.version) > 0) {
      console.error(`[dsh-agent-pack-mcp] upgrading running daemon v${live.version} -> v${PACK_VERSION}...`)
      await stopOutdatedDaemon(live)
    } else {
      return live
    }
  }

  const args = [DAEMON_BIN, 'start', `--home=${homeDir}`]
  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  child.unref()

  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150))
    const ready = await probeDaemon(homeDir)
    if (ready) return ready
  }
  throw new Error(`Timed out waiting for dsh-agent-pack daemon in ${homeDir} (${Math.round(timeoutMs / 1000)}s)`)
}

function isJsonRpcMessage(obj) {
  if (Array.isArray(obj)) return obj.length > 0 && obj.every((item) => item && item.jsonrpc === '2.0')
  return Boolean(obj && typeof obj === 'object' && obj.jsonrpc === '2.0')
}

export async function runStdioBridge({ homeDir: rawHome, plugins, profile, bootstrap = false, enableSse = true } = {}) {
  const homeDir = resolveHomeDir(rawHome)
  let daemon = await ensureDaemon(homeDir)
  let sessionId = null
  let lastInitializeRaw = null
  let wasInitialized = false
  let lastFramed = false
  let stdinClosed = false
  let sseReq = null
  let sseReconnectTimer = null

  if (bootstrap) {
    try {
      const stRes = await httpRequest({
        port: daemon.port,
        path: '/api/agent-pack/status',
        method: 'GET',
        headers: { authorization: `Bearer ${daemon.token}` },
        timeoutMs: 5000,
      })
      if (stRes.status === 200) {
        const st = JSON.parse(stRes.text)
        if (Array.isArray(st.plugins) && st.plugins.length === 0) {
          console.error('[dsh-agent-pack-mcp] bootstrapping official core plugins...')
          const body = Buffer.from(JSON.stringify({ toolProfile: profile || 'core' }), 'utf8')
          await httpRequest({
            port: daemon.port,
            path: '/api/agent-pack/bootstrap',
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'content-length': String(body.length),
              authorization: `Bearer ${daemon.token}`,
            },
            body,
            timeoutMs: 180_000,
          })
        }
      }
    } catch (err) {
      console.error('[dsh-agent-pack-mcp] bootstrap warning:', err?.message || err)
    }
  }

  const query = new URLSearchParams()
  if (typeof plugins === 'string' && plugins.trim()) query.set('plugins', plugins.trim())
  if (typeof profile === 'string' && profile.trim()) query.set('profile', profile.trim())
  const qs = query.toString() ? `?${query.toString()}` : ''

  function writeMessage(obj, framed) {
    const json = JSON.stringify(obj)
    if (framed) {
      const len = Buffer.byteLength(json, 'utf8')
      process.stdout.write(`Content-Length: ${len}\r\n\r\n${json}`)
    } else {
      process.stdout.write(json + '\n')
    }
  }

  function replyErrorIfNeeded(parsed, framed, code, message) {
    if (parsed && !Array.isArray(parsed) && parsed.id !== undefined && parsed.id !== null) {
      writeMessage({ jsonrpc: '2.0', id: parsed.id, error: { code, message } }, framed)
    }
  }

  function closeSse() {
    if (sseReconnectTimer) {
      clearTimeout(sseReconnectTimer)
      sseReconnectTimer = null
    }
    if (sseReq) {
      const reqToKill = sseReq
      sseReq = null
      try { reqToKill.destroy() } catch { /* ignore */ }
    }
  }

  function openSseStream() {
    if (!enableSse || stdinClosed || !daemon || sseReq) return
    const headers = {
      accept: 'text/event-stream',
      authorization: `Bearer ${daemon.token}`,
    }
    if (sessionId) headers['mcp-session-id'] = sessionId

    const req = http.request(
      {
        host: '127.0.0.1',
        port: daemon.port,
        path: `/mcp${qs}`,
        method: 'GET',
        headers,
        agent: false,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume()
          if (sseReq === req) sseReq = null
          return
        }
        let sseBuf = ''
        res.on('data', (chunk) => {
          sseBuf += chunk.toString('utf8')
          let idx
          while ((idx = sseBuf.indexOf('\n\n')) >= 0) {
            const block = sseBuf.slice(0, idx)
            sseBuf = sseBuf.slice(idx + 2)
            const dataLines = []
            for (const line of block.split(/\r?\n/)) {
              if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trimStart())
              }
            }
            if (dataLines.length === 0) continue
            const rawData = dataLines.join('\n').trim()
            if (!rawData) continue
            try {
              const notif = JSON.parse(rawData)
              if (isJsonRpcMessage(notif)) {
                writeMessage(notif, lastFramed)
              }
            } catch {
              /* ignore malformed SSE event */
            }
          }
        })
        const scheduleReconnect = () => {
          if (sseReq === req) sseReq = null
          if (!stdinClosed && enableSse) {
            sseReconnectTimer = setTimeout(() => {
              sseReconnectTimer = null
              openSseStream()
            }, 2000)
            if (typeof sseReconnectTimer.unref === 'function') sseReconnectTimer.unref()
          }
        }
        res.on('end', scheduleReconnect)
        res.on('error', scheduleReconnect)
      },
    )
    req.on('error', () => {
      if (sseReq === req) sseReq = null
      if (!stdinClosed && enableSse && !sseReconnectTimer) {
        sseReconnectTimer = setTimeout(() => {
          sseReconnectTimer = null
          openSseStream()
        }, 2000)
        if (typeof sseReconnectTimer.unref === 'function') sseReconnectTimer.unref()
      }
    })
    sseReq = req
    req.end()
  }

  async function postJsonRpc(rawJson) {
    const bodyBuf = Buffer.from(rawJson, 'utf8')
    const headers = {
      'content-type': 'application/json',
      'content-length': String(bodyBuf.length),
      authorization: `Bearer ${daemon.token}`,
    }
    if (sessionId) headers['mcp-session-id'] = sessionId
    return httpRequest({
      port: daemon.port,
      path: `/mcp${qs}`,
      method: 'POST',
      headers,
      body: bodyBuf,
    })
  }

  async function replaySessionHandshake(isCurrentInit) {
    closeSse()
    sessionId = null
    daemon = await ensureDaemon(homeDir)
    if (!isCurrentInit && lastInitializeRaw) {
      const initRes = await postJsonRpc(lastInitializeRaw)
      const newSid = initRes.headers['mcp-session-id']
      if (newSid) sessionId = String(newSid)
      if (wasInitialized) {
        await postJsonRpc(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })).catch(() => {})
      }
      openSseStream()
    }
  }

  async function forwardJsonRpc(rawJson, framed) {
    lastFramed = framed
    let parsed
    try {
      parsed = JSON.parse(rawJson)
    } catch {
      writeMessage({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, framed)
      return
    }

    const isInit = !Array.isArray(parsed) && parsed?.method === 'initialize'
    const isInitializedNotif = !Array.isArray(parsed) && parsed?.method === 'notifications/initialized'
    if (isInit) lastInitializeRaw = rawJson
    if (isInitializedNotif) wasInitialized = true

    let res
    try {
      res = await postJsonRpc(rawJson)
      if (res.status === 401 || res.status === 404) {
        await replaySessionHandshake(isInit)
        res = await postJsonRpc(rawJson)
      }
    } catch (err) {
      try {
        await replaySessionHandshake(isInit)
        res = await postJsonRpc(rawJson)
      } catch (retryErr) {
        console.error('[dsh-agent-pack-mcp] daemon unreachable:', retryErr?.message || err?.message)
        replyErrorIfNeeded(parsed, framed, -32603, `Daemon unreachable: ${retryErr?.message || err?.message}`)
        return
      }
    }

    const sid = res.headers['mcp-session-id']
    if (sid) sessionId = String(sid)
    if (isInit && res.status >= 200 && res.status < 300) {
      openSseStream()
    }

    if (res.status === 202 || res.status === 204) return

    const text = res.text || ''
    if (res.status < 200 || res.status >= 300) {
      try {
        const errObj = JSON.parse(text)
        if (isJsonRpcMessage(errObj)) {
          writeMessage(errObj, framed)
          return
        }
      } catch {
        /* fall through */
      }
      replyErrorIfNeeded(parsed, framed, -32603, `Daemon returned HTTP ${res.status}`)
      return
    }

    if (!text.trim()) return
    try {
      const reply = JSON.parse(text)
      if (!isJsonRpcMessage(reply)) {
        replyErrorIfNeeded(parsed, framed, -32603, 'Daemon returned non-JSON-RPC payload')
        return
      }
      writeMessage(reply, framed)
    } catch {
      replyErrorIfNeeded(parsed, framed, -32603, `Invalid JSON reply from daemon (HTTP ${res.status})`)
    }
  }

  let buffer = Buffer.alloc(0)
  let chain = Promise.resolve()

  function schedule(rawJson, framed) {
    chain = chain.then(() => forwardJsonRpc(rawJson, framed)).catch((err) => {
      console.error('[dsh-agent-pack-mcp] unexpected forward error:', err?.message || err)
    })
  }

  function findHeaderSeparator(buf) {
    const crlf = buf.indexOf('\r\n\r\n')
    const lf = buf.indexOf('\n\n')
    if (crlf >= 0 && (lf < 0 || crlf < lf)) return { idx: crlf, len: 4 }
    if (lf >= 0) return { idx: lf, len: 2 }
    return null
  }

  function drainBuffer(isEof = false) {
    while (buffer.length > 0) {
      let firstNonWs = 0
      while (firstNonWs < buffer.length && (buffer[firstNonWs] === 0x0a || buffer[firstNonWs] === 0x0d || buffer[firstNonWs] === 0x20 || buffer[firstNonWs] === 0x09)) {
        firstNonWs++
      }
      if (firstNonWs > 0) buffer = buffer.subarray(firstNonWs)
      if (buffer.length === 0) break

      const firstByte = buffer[0]
      if (firstByte === 0x7b || firstByte === 0x5b) {
        const nlIdx = buffer.indexOf(0x0a)
        if (nlIdx < 0) {
          if (isEof) {
            const tail = buffer.toString('utf8').trim()
            buffer = Buffer.alloc(0)
            if (tail) schedule(tail, false)
          }
          break
        }
        const line = buffer.subarray(0, nlIdx).toString('utf8').trim()
        buffer = buffer.subarray(nlIdx + 1)
        if (line) schedule(line, false)
        continue
      }

      const sep = findHeaderSeparator(buffer)
      if (!sep) break
      const headerText = buffer.subarray(0, sep.idx).toString('ascii')
      const match = /^content-length:\s*(\d+)\s*$/im.exec(headerText)
      if (!match) {
        buffer = buffer.subarray(sep.idx + sep.len)
        continue
      }
      const contentLen = Number(match[1])
      const bodyStart = sep.idx + sep.len
      if (buffer.length < bodyStart + contentLen) break
      const payload = buffer.subarray(bodyStart, bodyStart + contentLen).toString('utf8')
      buffer = buffer.subarray(bodyStart + contentLen)
      schedule(payload, true)
    }
  }

  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk])
    drainBuffer(false)
  })

  process.stdin.on('end', () => {
    stdinClosed = true
    drainBuffer(true)
    chain.finally(() => {
      closeSse()
      process.exitCode = 0
    })
  })

  console.error(`[dsh-agent-pack-mcp] stdio bridge connected to ${daemon.origin}/mcp${qs}`)
}
