import http from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startDaemon } from '../../packages/dsh-agent-pack/lib/daemon.js'
import { apply as applyRemote } from '../../packages/dsh-remote/index.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

/**
 * Mode A: Real `@hongmaple0820/dsh-agent-pack` daemon in an isolated temp homeDir.
 * Allows seeding inline plugin config (simulating cordis.patch.yml config.hosts).
 */
export async function startAgentPackHost({
  inlineHosts = null,
  pluginConfigs = null,
  toolProfile = 'core',
  plugins = ['remote'],
} = {}) {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-e2e-ap-'))
  const pluginSpecs = plugins.map((id) => {
    const customCfg = pluginConfigs && typeof pluginConfigs === 'object' ? pluginConfigs[id] : null
    if (id === 'remote' && (inlineHosts || customCfg)) {
      return {
        id: 'remote',
        toolProfile,
        config: { ...(customCfg || {}), ...(inlineHosts ? { hosts: inlineHosts } : {}) },
      }
    }
    if (customCfg && typeof customCfg === 'object') {
      return { id, toolProfile, config: customCfg }
    }
    return { id, toolProfile }
  })

  const daemon = await startDaemon({
    homeDir: tempHome,
    port: 0,
    writeLock: true,
    autoUpdateScheduler: false,
    plugins: pluginSpecs,
  })

  return {
    mode: 'agent-pack',
    homeDir: tempHome,
    origin: daemon.origin,
    port: daemon.port,
    token: daemon.token,
    daemon,
    async mintWorkbenchUrl(panel = 'remote') {
      const res = await fetch(`${daemon.origin}/api/agent-pack/auth/mint-code`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${daemon.token}`,
        },
        body: JSON.stringify({ panel }),
      })
      const data = await res.json()
      if (!res.ok || !data.url) throw new Error(`Failed to mint panel url: ${JSON.stringify(data)}`)
      return data.url
    },
    async mcpCall(method, params = {}, id = 1, path = '/mcp') {
      const res = await fetch(`${daemon.origin}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${daemon.token}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      })
      return { status: res.status, headers: res.headers, body: await res.json() }
    },
    async close() {
      await daemon.stop()
      rmSync(tempHome, { recursive: true, force: true })
    },
  }
}

/**
 * Mode B: Simulated DSH Cordis host mounting `packages/dsh-remote/index.js` directly
 * with inline `config.hosts`, isolated `ctx.dataDir`, and optional `getOnlyCarrier` mode.
 */
export async function startDshPatchHost({
  inlineHosts = null,
  getOnlyCarrier = false,
} = {}) {
  const tempDataDir = mkdtempSync(join(tmpdir(), 'dsh-e2e-dsh-'))
  mkdirSync(tempDataDir, { recursive: true })
  const routes = []
  const tools = new Map()
  const disposers = []
  const changeEvents = []

  const ctx = {
    dataDir: tempDataDir,
    tools: {
      register(def) {
        tools.set(def.name, def)
        return () => tools.delete(def.name)
      },
    },
    notifyChange(ev) {
      changeEvents.push(ev)
    },
    inject(_deps, fn) {
      const d = typeof fn === 'function' ? fn(ctx) : null
      if (typeof d === 'function') disposers.push(d)
      return () => {}
    },
    get(name) {
      if (name === 'dataDir') return tempDataDir
      if (name === 'tools') return ctx.tools
      if (name === 'webServer') {
        return {
          register(route) {
            routes.push(route)
            return () => {}
          },
          registerUpgrade() {
            return () => {}
          },
          getOrigin: () => origin,
        }
      }
      return undefined
    },
    effect(fn) {
      const d = typeof fn === 'function' ? fn() : null
      if (typeof d === 'function') disposers.push(d)
      return () => {}
    },
    logger: Object.assign(() => {}, { debug() {}, info() {}, warn() {}, error() {}, success() {} }),
  }

  let origin = 'http://127.0.0.1:0'
  applyRemote(ctx, inlineHosts ? { hosts: inlineHosts } : {})

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', origin)
    if (getOnlyCarrier && req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: 'GET-only carrier simulated 405' }))
      return
    }
    const route = routes.find((r) => r.kind === 'exact' && r.path === reqUrl.pathname)
    if (!route) {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: `Route not found: ${reqUrl.pathname}` }))
      return
    }
    const headers = new Headers()
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x))
      else if (typeof v === 'string') headers.set(k, v)
    }
    const chunks = []
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      for await (const c of req) chunks.push(c)
    }
    const webReq = new Request(reqUrl.href, {
      method: req.method,
      headers,
      body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
    })
    try {
      const webRes = await route.resource(webReq)
      const outHeaders = {}
      webRes.headers.forEach((v, k) => { outHeaders[k] = v })
      res.writeHead(webRes.status, outHeaders)
      res.end(Buffer.from(await webRes.arrayBuffer()))
    } catch (err) {
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }))
    }
  })

  await new Promise((res, rej) => {
    server.once('error', rej)
    server.listen(0, '127.0.0.1', res)
  })
  origin = `http://127.0.0.1:${server.address().port}`

  return {
    mode: 'dsh-patch',
    dataDir: tempDataDir,
    origin,
    tools,
    changeEvents,
    async callTool(name, args = {}) {
      const def = tools.get(name)
      if (!def) throw new Error(`Tool ${name} not registered`)
      return def.execute(args, {})
    },
    async close() {
      for (const d of disposers.reverse()) {
        try { d() } catch { /* ignore */ }
      }
      await new Promise((r) => server.close(() => r()))
      rmSync(tempDataDir, { recursive: true, force: true })
    },
  }
}

export function createTempSshConfig(entries = []) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-sshcfg-'))
  const file = join(dir, 'config')
  const blocks = entries.map((e) => [
    `Host ${e.alias}`,
    `  HostName ${e.host}`,
    e.user ? `  User ${e.user}` : null,
    e.port ? `  Port ${e.port}` : null,
    e.identityFile ? `  IdentityFile ${e.identityFile}` : null,
  ].filter(Boolean).join('\n'))
  writeFileSync(file, blocks.join('\n\n') + '\n', 'utf8')
  return {
    dir,
    path: file,
    cleanup() {
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
