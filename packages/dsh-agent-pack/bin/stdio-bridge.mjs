#!/usr/bin/env node
/**
 * Transparent stdio MCP bridge for @hongmaple0820/dsh-agent-pack.
 *
 * - Ensures a single shared local daemon instance is running (auto-spawns detached daemon if needed).
 * - Forwards MCP JSON-RPC 2.0 frames between Agent stdio and Daemon Streamable HTTP (/mcp).
 * - Reconnects cleanly on daemon restart / 401 token rotation / 404 stale session.
 * - Never writes diagnostics or non-JSON-RPC payloads to stdout (all logs go to stderr).
 *
 * Flags:
 *   --plugins=aihot,remote     Limit exposed MCP tools/resources to specific plugin IDs
 *   --profile=core|full|workbench-only
 *   --home=<dir>               Override daemon home directory
 */

import { spawn } from 'node:child_process'
import http from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isProcessAlive, readLockFile, resolveHomeDir } from '../lib/paths.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const DAEMON_BIN = join(HERE, 'daemon.mjs')

function httpRequest({ port, path, method = 'GET', headers = {}, body = null, timeoutMs = 120000 }) {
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

function parseFlags(argv) {
  const flags = {}
  for (const token of argv) {
    if (!token.startsWith('--')) continue
    const idx = token.indexOf('=')
    if (idx > 0) flags[token.slice(2, idx)] = token.slice(idx + 1)
    else flags[token.slice(2)] = true
  }
  return flags
}

async function probeDaemon(homeDir) {
  const lock = readLockFile(homeDir)
  if (!lock || !lock.port || !lock.token || !isProcessAlive(lock.pid)) return null
  try {
    const res = await httpRequest({ port: lock.port, path: '/healthz', timeoutMs: 800 })
    if (res.status !== 200) return null
    const data = JSON.parse(res.text)
    if (!data?.ok || data.pid !== lock.pid || resolve(data.homeDir || '') !== resolve(homeDir)) return null
    return lock
  } catch {
    return null
  }
}

async function ensureDaemon(homeDir) {
  const live = await probeDaemon(homeDir)
  if (live) return live

  const args = [DAEMON_BIN, 'start', `--home=${homeDir}`]
  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  child.unref()

  const deadline = Date.now() + 8000
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150))
    const ready = await probeDaemon(homeDir)
    if (ready) return ready
  }
  throw new Error(`Timed out waiting for dsh-agent-pack daemon in ${homeDir}`)
}

function isJsonRpcMessage(obj) {
  if (Array.isArray(obj)) return obj.length > 0 && obj.every((item) => item && item.jsonrpc === '2.0')
  return Boolean(obj && typeof obj === 'object' && obj.jsonrpc === '2.0')
}

async function main() {
  const flags = parseFlags(process.argv.slice(2))
  const homeDir = resolveHomeDir(typeof flags.home === 'string' ? flags.home : undefined)
  let daemon = await ensureDaemon(homeDir)
  let sessionId = null

  const query = new URLSearchParams()
  if (typeof flags.plugins === 'string' && flags.plugins.trim()) query.set('plugins', flags.plugins.trim())
  if (typeof flags.profile === 'string' && flags.profile.trim()) query.set('profile', flags.profile.trim())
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

  async function forwardJsonRpc(rawJson, framed) {
    let parsed
    try {
      parsed = JSON.parse(rawJson)
    } catch {
      writeMessage({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, framed)
      return
    }

    const postOnce = async () => {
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

    let res
    try {
      res = await postOnce()
      // Reconnect transparently if daemon restarted with a new token (401) or dropped our session (404).
      if (res.status === 401 || res.status === 404) {
        sessionId = null
        daemon = await ensureDaemon(homeDir)
        res = await postOnce()
      }
    } catch (err) {
      try {
        sessionId = null
        daemon = await ensureDaemon(homeDir)
        res = await postOnce()
      } catch (retryErr) {
        console.error('[dsh-agent-pack-mcp] daemon unreachable:', retryErr?.message || err?.message)
        replyErrorIfNeeded(parsed, framed, -32603, `Daemon unreachable: ${retryErr?.message || err?.message}`)
        return
      }
    }

    const sid = res.headers['mcp-session-id']
    if (sid) sessionId = String(sid)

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

  // Dual-framing reader: supports both NDJSON (MCP standard stdio) and arbitrary-order Content-Length headers.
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
      // NDJSON line starts with '{' or '['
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

      // Header-framed message (Content-Length in any header order, CRLF or LF)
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
    drainBuffer(true)
    chain.finally(() => {
      process.exitCode = 0
    })
  })

  console.error(`[dsh-agent-pack-mcp] stdio bridge connected to ${daemon.origin}/mcp${qs}`)
}

main().catch((err) => {
  console.error('[dsh-agent-pack-mcp] fatal:', err?.message || err)
  process.exitCode = 1
})
