import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { PACK_VERSION, writeJsonAtomic } from './paths.js'

const REPO_URL = 'https://github.com/hongmaple0820/dsh-plugin-pack'
const HOMEPAGE_URL = 'https://hongmaple0820.github.io/dsh-plugin-pack/'
const AUTHOR = Object.freeze({
  name: 'hongmaple',
  email: '2496155694@qq.com',
  url: 'https://scale-os.hongmaple.top/',
})

const BUNDLE_META = Object.freeze({
  'dsh-pack-all': {
    displayName: 'DSH Agent Pack (All-in-One)',
    titleZh: 'DSH 多 Agent 插件工作台',
    titleTw: 'DSH 多 Agent 外掛工作台',
    description: 'All-in-one DSH Agent Pack (AIHot, Remote SSH/noVNC, WeChat MP, CI/CD) sharing one local daemon and Web Workbench.',
    pluginFilter: '',
    defaultPanel: 'plugins',
    tools: [
      { name: 'agent_pack_status', description: 'Inspect DSH Agent Pack local daemon status, active plugins, and tool profiles.' },
      { name: 'agent_pack_open_panel', description: 'Mint an authenticated local Web Workbench URL (supports plugins, remote, aihot, wxmp, cicd).' },
      { name: 'aihot_latest', description: 'Fetch latest AIHot AI news and digests.' },
      { name: 'remote_hosts', description: 'List configured SSH/SFTP/noVNC remote hosts.' },
      { name: 'wxmp_discover_hot', description: 'Discover trending WeChat MP articles.' },
      { name: 'cicd_projects', description: 'List local-first CI/CD pipeline projects.' },
    ],
  },
  'dsh-aihot': {
    displayName: 'AIHot News Radar',
    titleZh: 'AI 热点资讯雷达',
    titleTw: 'AI 熱點資訊雷達',
    description: 'AIHot latest/hot AI news, daily/weekly/monthly digests, free token offers and model reset calendars.',
    pluginFilter: 'aihot',
    defaultPanel: 'aihot',
    tools: [
      { name: 'aihot_latest', description: 'Fetch latest AIHot AI news.' },
      { name: 'aihot_search', description: 'Search AIHot stories by keyword.' },
      { name: 'aihot_hot', description: 'Fetch trending AIHot topics.' },
      { name: 'aihot_resets', description: 'Inspect model quota reset schedules.' },
      { name: 'agent_pack_open_panel', description: 'Open the AIHot visual Web Workbench panel.' },
    ],
  },
  'dsh-remote': {
    displayName: 'Remote SSH, SFTP & noVNC',
    titleZh: '远程主机运维工作台',
    titleTw: '遠端主機維運工作台',
    description: 'Manage SSH hosts, run single/cluster commands, browse/edit SFTP files, open tunnels, and launch PTY/noVNC panels.',
    pluginFilter: 'remote',
    defaultPanel: 'remote',
    tools: [
      { name: 'remote_hosts', description: 'List configured remote hosts.' },
      { name: 'remote_host_test', description: 'Probe remote host connectivity and latency.' },
      { name: 'remote_exec', description: 'Execute a command on a remote host over SSH.' },
      { name: 'remote_ls', description: 'List files on a remote host via SFTP.' },
      { name: 'agent_pack_open_panel', description: 'Open the Remote Ops PTY/noVNC Web Workbench panel.' },
    ],
  },
  'dsh-wxmp': {
    displayName: 'WeChat MP Radar',
    titleZh: '微信公众号追踪雷达',
    titleTw: '微信公眾號追蹤雷達',
    description: 'Discover trending WeChat MP articles, subscribe via login-free albums, read full Markdown articles, and generate daily briefings.',
    pluginFilter: 'wxmp',
    defaultPanel: 'wxmp',
    tools: [
      { name: 'wxmp_discover_hot', description: 'Discover trending WeChat MP articles.' },
      { name: 'wxmp_list_subscriptions', description: 'List WeChat MP album and account subscriptions.' },
      { name: 'wxmp_daily_briefing', description: 'Generate WeChat MP daily briefing.' },
      { name: 'agent_pack_open_panel', description: 'Open the WeChat MP Radar Web Workbench panel.' },
    ],
  },
  'dsh-cicd': {
    displayName: 'Local-First CI/CD',
    titleZh: '本地优先轻量 CI/CD',
    titleTw: '本地優先輕量 CI/CD',
    description: 'Plan, run, inspect logs, approve and rollback local/remote CI/CD pipelines with pipe.yml.',
    pluginFilter: 'cicd',
    defaultPanel: 'cicd',
    tools: [
      { name: 'cicd_projects', description: 'List CI/CD pipeline projects.' },
      { name: 'cicd_plan', description: 'Preview execution plan for a pipe.yml pipeline.' },
      { name: 'cicd_status', description: 'Inspect status of CI/CD pipeline runs.' },
      { name: 'agent_pack_open_panel', description: 'Open the CI/CD visual Web Workbench panel.' },
    ],
  },
})

function writeTextFile(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, content, 'utf8')
}

export function getBundleMeta(bundleName) {
  return BUNDLE_META[bundleName] || BUNDLE_META['dsh-pack-all']
}

/**
 * Generates an inline, zero-dependency shared daemon client snippet that connects
 * any thin platform bridge (Magpie / Orca / OpenCode) to the single local dsh-agent-pack daemon.
 */
function buildSharedDaemonClientCode({ daemonBin, homeDir, pluginFilter, defaultPanel }) {
  return `import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const DEFAULT_HOME_OVERRIDE = ${JSON.stringify(homeDir || '')}
const LOCAL_DAEMON_BIN = ${JSON.stringify(daemonBin || '')}
const PLUGIN_FILTER = ${JSON.stringify(pluginFilter || '')}
const DEFAULT_PANEL = ${JSON.stringify(defaultPanel || 'plugins')}

export function resolvePackHome(override) {
  return resolve(override || process.env.DSH_AGENT_PACK_HOME || DEFAULT_HOME_OVERRIDE || join(homedir(), '.dsh-agent-pack'))
}

function readLock(homeDir) {
  const file = join(homeDir, 'daemon.lock')
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err?.code === 'EPERM'
  }
}

export function daemonHttp({ port, path, method = 'GET', token, body = null, timeoutMs = 15000 }) {
  return new Promise((resolveReq, rejectReq) => {
    const payload = body !== null && body !== undefined
      ? Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
      : null
    const headers = {
      accept: 'application/json, text/event-stream',
      connection: 'close',
      ...(token ? { authorization: \`Bearer \${token}\` } : {}),
      ...(payload ? { 'content-type': 'application/json', 'content-length': String(payload.length) } : {}),
    }
    const req = http.request({ host: '127.0.0.1', port, path, method, headers, timeout: timeoutMs }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('error', rejectReq)
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let json = null
        try { json = JSON.parse(text) } catch { /* non-json */ }
        resolveReq({ status: res.statusCode || 0, headers: res.headers, text, json })
      })
    })
    req.on('timeout', () => req.destroy(new Error('Daemon request timed out')))
    req.on('error', rejectReq)
    if (payload) req.write(payload)
    req.end()
  })
}

export async function probeSharedDaemon(homeOverride) {
  const homeDir = resolvePackHome(homeOverride)
  const lock = readLock(homeDir)
  if (!lock || !lock.port || !lock.token || !isPidAlive(lock.pid)) return null
  try {
    const res = await daemonHttp({ port: lock.port, path: '/healthz', timeoutMs: 1200 })
    if (res.status !== 200 || !res.json?.ok || res.json.pid !== lock.pid) return null
    return { ...lock, origin: res.json.origin || \`http://127.0.0.1:\${lock.port}\`, health: res.json, homeDir }
  } catch {
    return null
  }
}

export async function ensureSharedDaemon(homeOverride) {
  const live = await probeSharedDaemon(homeOverride)
  if (live) return live
  const homeDir = resolvePackHome(homeOverride)
  const useLocal = LOCAL_DAEMON_BIN && existsSync(LOCAL_DAEMON_BIN)
  const cmd = useLocal ? process.execPath : (process.platform === 'win32' ? 'npx.cmd' : 'npx')
  const args = useLocal
    ? [LOCAL_DAEMON_BIN, 'start', \`--home=\${homeDir}\`]
    : ['-y', '@hongmaple0820/dsh-agent-pack', 'start', \`--home=\${homeDir}\`]
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true })
  child.unref()
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150))
    const ready = await probeSharedDaemon(homeDir)
    if (ready) return ready
  }
  throw new Error(\`Timed out waiting for shared dsh-agent-pack daemon in \${homeDir}\`)
}

export async function callSharedMcpTool(name, args = {}, options = {}) {
  const daemon = await ensureSharedDaemon(options.homeDir)
  const mcpPath = PLUGIN_FILTER ? \`/mcp/\${encodeURIComponent(PLUGIN_FILTER)}?profile=core\` : '/mcp?profile=core'
  const initRes = await daemonHttp({
    port: daemon.port,
    path: mcpPath,
    method: 'POST',
    token: daemon.token,
    body: {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: options.clientName || 'dsh-platform-bridge', version: ${JSON.stringify(PACK_VERSION)} } },
    },
  })
  const sessionId = initRes.headers['mcp-session-id']
  const callPayload = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args || {} } }
  const callHeaders = sessionId ? { 'mcp-session-id': sessionId } : {}
  const res = await new Promise((resolveReq, rejectReq) => {
    const buf = Buffer.from(JSON.stringify(callPayload), 'utf8')
    const req = http.request({
      host: '127.0.0.1',
      port: daemon.port,
      path: mcpPath,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': String(buf.length),
        accept: 'application/json, text/event-stream',
        authorization: \`Bearer \${daemon.token}\`,
        connection: 'close',
        ...callHeaders,
      },
      timeout: 60_000,
    }, (httpRes) => {
      const chunks = []
      httpRes.on('data', (c) => chunks.push(c))
      httpRes.on('error', rejectReq)
      httpRes.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let json = null
        try { json = JSON.parse(text) } catch { /* ignore */ }
        resolveReq({ status: httpRes.statusCode || 0, text, json })
      })
    })
    req.on('timeout', () => req.destroy(new Error('MCP tool call timed out')))
    req.on('error', rejectReq)
    req.write(buf)
    req.end()
  })
  if (res.status !== 200 || !res.json) {
    throw new Error(\`Shared daemon MCP call failed (HTTP \${res.status}): \${res.text.slice(0, 240)}\`)
  }
  if (res.json.error) {
    throw new Error(res.json.error.message || 'Shared daemon MCP error')
  }
  return res.json.result || { content: [{ type: 'text', text: 'OK' }] }
}

export async function mintWorkbenchUrl(panel = DEFAULT_PANEL, options = {}) {
  const daemon = await ensureSharedDaemon(options.homeDir)
  const res = await daemonHttp({
    port: daemon.port,
    path: '/api/agent-pack/auth/mint-code',
    method: 'POST',
    token: daemon.token,
    body: { panel: panel || DEFAULT_PANEL },
  })
  if (res.status !== 200 || !res.json?.url) {
    throw new Error(res.json?.error || \`Failed to mint workbench URL (HTTP \${res.status})\`)
  }
  return res.json.url
}

export async function getSharedDaemonStatus(options = {}) {
  const daemon = await probeSharedDaemon(options.homeDir)
  if (!daemon) {
    return { running: false, homeDir: resolvePackHome(options.homeDir), plugins: [] }
  }
  const res = await daemonHttp({
    port: daemon.port,
    path: '/api/agent-pack/status',
    method: 'GET',
    token: daemon.token,
    timeoutMs: 4000,
  })
  if (res.status === 200 && res.json?.ok) {
    return { running: true, ...res.json }
  }
  return { running: true, daemon: daemon.health, plugins: daemon.health?.plugins || [] }
}
`
}

function buildDualOpenCodeMagpiePluginJs({ bundleName, meta }) {
  const toolSpecs = JSON.stringify(meta.tools, null, 2)
  return `import { callSharedMcpTool, getSharedDaemonStatus, mintWorkbenchUrl } from './lib/daemon-client.mjs'

const BUNDLE_NAME = ${JSON.stringify(bundleName)}
const DEFAULT_PANEL = ${JSON.stringify(meta.defaultPanel)}
const TOOL_DEFS = ${toolSpecs}

export function createDshPackPlugin(options = {}) {
  const tool = {}
  for (const def of TOOL_DEFS) {
    tool[def.name] = {
      description: def.description,
      args: { type: 'object', properties: {} },
      execute: async (args = {}) => {
        if (def.name === 'agent_pack_open_panel') {
          const url = await mintWorkbenchUrl(args?.panel || args?.pluginId || DEFAULT_PANEL, options)
          return JSON.stringify({ ok: true, bundle: BUNDLE_NAME, url }, null, 2)
        }
        const res = await callSharedMcpTool(def.name, args, { ...options, clientName: 'opencode-magpie-bridge' })
        const texts = Array.isArray(res?.content) ? res.content.map((c) => c?.text).filter(Boolean) : []
        return texts.join('\\n') || JSON.stringify(res, null, 2)
      },
    }
  }
  return {
    bundle: BUNDLE_NAME,
    tool,
    async getStatus() {
      return getSharedDaemonStatus(options)
    },
    async 'experimental.chat.system.transform'(_input, output) {
      if (Array.isArray(output?.system)) {
        output.system.push(\`[DSH Agent Pack (\${BUNDLE_NAME})] Connected to shared local daemon (127.0.0.1:47320). Prefer core tools and call agent_pack_open_panel for full PTY/noVNC/CI/CD workbench UI.\`)
      }
    },
  }
}

export async function DshAgentPackPlugin(ctx = {}) {
  return createDshPackPlugin({
    homeDir: ctx?.homeDir || process.env.DSH_AGENT_PACK_HOME,
  })
}

export default DshAgentPackPlugin
`
}

function buildMagpieHooksJs({ bundleName }) {
  return `import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getSharedDaemonStatus, mintWorkbenchUrl } from './lib/daemon-client.mjs'

export async function buildLiveSnapshot(options = {}) {
  const status = await getSharedDaemonStatus(options)
  return {
    bundle: ${JSON.stringify(bundleName)},
    updatedAt: new Date().toISOString(),
    running: Boolean(status.running),
    origin: status.daemon?.origin || 'http://127.0.0.1:47320',
    version: status.daemon?.version || null,
    plugins: Array.isArray(status.plugins) ? status.plugins.map((p) => ({
      id: p.id,
      version: p.version,
      status: p.status,
      exposedTools: p.exposedTools,
      totalTools: p.totalTools,
    })) : [],
  }
}

export async function writeLiveFile(pageDir, options = {}) {
  const snapshot = await buildLiveSnapshot(options)
  writeFileSync(
    join(pageDir, 'live.js'),
    \`globalThis.DshAgentPackMagpieLive = \${JSON.stringify(snapshot)};\\n\`,
    'utf8',
  )
  return snapshot
}

export async function onLoad(ctx = {}) {
  if (ctx?.pageDir) {
    try { await writeLiveFile(ctx.pageDir, { homeDir: ctx.homeDir }) } catch { /* ignore */ }
  }
  return { ok: true, bundle: ${JSON.stringify(bundleName)} }
}

export async function openWorkbench(panel, options = {}) {
  return mintWorkbenchUrl(panel, options)
}

export default { onLoad, buildLiveSnapshot, writeLiveFile, openWorkbench }
`
}

function buildMagpiePageHtml({ bundleName, meta, version }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="dsh-agent-pack-magpie-page" content="1" />
  <title>${meta.titleZh} (${bundleName} v${version})</title>
  <script src="_magpie/bridge.js"></script>
  <script src="live.js"></script>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 20px; background: #0f172a; color: #e2e8f0; }
    .card { max-width: 780px; margin: 0 auto; background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; }
    h1 { margin: 0 0 8px; font-size: 18px; }
    p { margin: 0 0 14px; color: #94a3b8; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; margin-top: 12px; }
    .pill { background: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 10px; font-size: 12px; }
    .ok { color: #34d399; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${meta.titleZh} · <code>${bundleName}</code> v${version}</h1>
    <p>${meta.description}</p>
    <div id="status">Loading shared local daemon snapshot…</div>
    <div id="plugins" class="grid"></div>
  </div>
  <script>
    (function () {
      var live = globalThis.DshAgentPackMagpieLive || null;
      var st = document.getElementById('status');
      var list = document.getElementById('plugins');
      if (!live) {
        st.textContent = 'Shared local daemon (127.0.0.1:47320) ready — invoke agent_pack_open_panel for full Web Workbench.';
        return;
      }
      st.innerHTML = 'Daemon: <span class="ok">' + (live.running ? 'RUNNING' : 'STANDBY') + '</span> · ' + (live.origin || 'http://127.0.0.1:47320');
      list.innerHTML = (live.plugins || []).map(function (p) {
        return '<div class="pill"><strong>' + p.id + '</strong> v' + (p.version || '') + '<br/>' + p.status + ' · ' + (p.exposedTools || 0) + ' tools</div>';
      }).join('');
    })();
  </script>
</body>
</html>
`
}

function buildPlatformIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#10b981" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="20" width="24" height="24" rx="6"/><circle cx="11" cy="14" r="4.5"/><circle cx="53" cy="14" r="4.5"/><circle cx="11" cy="50" r="4.5"/><circle cx="53" cy="50" r="4.5"/><path d="M15 17l5 5M49 17l-5 5M15 47l5-5M49 47l-5-5"/><path d="M28 32h8M32 28v8"/></svg>\n`
}

function buildOrcaWorkerJs({ bundleName, meta }) {
  return `import { callSharedMcpTool, getSharedDaemonStatus, mintWorkbenchUrl } from '../lib/daemon-client.mjs'

const BUNDLE_NAME = ${JSON.stringify(bundleName)}
const DEFAULT_PANEL = ${JSON.stringify(meta.defaultPanel)}

export function createOrcaBridgeRuntime(orca, options = {}) {
  const cleanups = []
  let disposed = false
  const homeDir = options.homeDir || orca?.env?.DSH_AGENT_PACK_HOME

  const broadcastUpdate = (reason) => {
    if (disposed) return
    try { orca?.panels?.post?.('dsh.update', { bundle: BUNDLE_NAME, reason, ts: Date.now() }) } catch { /* ignore */ }
  }

  if (typeof orca?.panels?.handle === 'function') {
    const offStatus = orca.panels.handle('dsh.status', async () => {
      try {
        const status = await getSharedDaemonStatus({ homeDir })
        return { ok: true, bundle: BUNDLE_NAME, ...status }
      } catch (err) {
        return { ok: false, bundle: BUNDLE_NAME, error: err?.message || String(err) }
      }
    })
    if (typeof offStatus === 'function') cleanups.push(offStatus)

    const offTool = orca.panels.handle('dsh.tool', async (payload = {}) => {
      const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
      if (!name) return { ok: false, error: 'Missing tool name' }
      try {
        const result = await callSharedMcpTool(name, payload.arguments || {}, { homeDir, clientName: 'orca-trusted-worker' })
        broadcastUpdate(\`tool:\${name}\`)
        return { ok: !result?.isError, content: result?.content || [], structuredContent: result?.structuredContent }
      } catch (err) {
        return { ok: false, error: err?.message || String(err) }
      }
    })
    if (typeof offTool === 'function') cleanups.push(offTool)

    const offOpen = orca.panels.handle('dsh.openWorkbench', async (payload = {}) => {
      try {
        const url = await mintWorkbenchUrl(payload?.panel || DEFAULT_PANEL, { homeDir })
        return { ok: true, url }
      } catch (err) {
        return { ok: false, error: err?.message || String(err) }
      }
    })
    if (typeof offOpen === 'function') cleanups.push(offOpen)
  }

  return {
    bundle: BUNDLE_NAME,
    broadcastUpdate,
    async dispose() {
      if (disposed) return
      disposed = true
      for (const fn of cleanups) {
        try { fn() } catch { /* ignore */ }
      }
    },
  }
}

let activeRuntime = null

export default async function activate(orca) {
  if (activeRuntime) {
    await activeRuntime.dispose()
    activeRuntime = null
  }
  activeRuntime = createOrcaBridgeRuntime(orca)
  return activeRuntime
}

export async function deactivate() {
  if (activeRuntime) {
    await activeRuntime.dispose()
    activeRuntime = null
  }
}
`
}

function buildOrcaPanelHtml({ bundleName, meta, version }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="dsh-agent-pack-orca-panel" content="1" />
  <title>${meta.displayName} (${bundleName} v${version})</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 14px; background: #0f172a; color: #e2e8f0; font-size: 13px; }
    .hdr { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
    .hdr h1 { margin: 0; font-size: 15px; }
    .btn { background: #10b981; color: #052e16; border: 0; border-radius: 6px; padding: 6px 10px; font-weight: 600; cursor: pointer; font-size: 12px; }
    .btn-ghost { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 10px; margin-bottom: 10px; }
    .row { display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid rgba(148,163,184,0.12); }
    .row:last-child { border-bottom: 0; }
    .muted { color: #94a3b8; font-size: 12px; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>${meta.displayName}</h1>
    <div>
      <button id="refreshBtn" class="btn btn-ghost" type="button">Refresh</button>
      <button id="openBtn" class="btn" type="button">Workbench</button>
    </div>
  </div>
  <div id="daemonBox" class="card muted">Connecting to Orca trusted-worker…</div>
  <div id="pluginList" class="card"></div>
  <script>
    (function () {
      var rpc = (window.orca && typeof window.orca.invoke === 'function')
        ? function (m, p) { return window.orca.invoke(m, p); }
        : null;
      var daemonBox = document.getElementById('daemonBox');
      var listEl = document.getElementById('pluginList');
      async function refresh() {
        if (!rpc) {
          daemonBox.textContent = 'Shared local daemon: http://127.0.0.1:47320 (${bundleName} v${version})';
          return;
        }
        try {
          var st = await rpc('dsh.status', {});
          daemonBox.textContent = st.running
            ? 'Daemon running at ' + (st.daemon && st.daemon.origin || 'http://127.0.0.1:47320') + ' (v' + (st.daemon && st.daemon.version || '${version}') + ')'
            : 'Shared daemon standby — will auto-start on first tool call.';
          listEl.innerHTML = (st.plugins || []).map(function (p) {
            return '<div class="row"><span><strong>' + p.id + '</strong> v' + (p.version || '') + '</span><span class="muted">' + p.status + ' · ' + (p.exposedTools || 0) + ' tools</span></div>';
          }).join('') || '<div class="muted">No active plugins yet.</div>';
        } catch (err) {
          daemonBox.textContent = 'RPC error: ' + (err && err.message || err);
        }
      }
      document.getElementById('refreshBtn').addEventListener('click', refresh);
      document.getElementById('openBtn').addEventListener('click', async function () {
        if (!rpc) return;
        var res = await rpc('dsh.openWorkbench', { panel: '${meta.defaultPanel}' });
        if (res && res.ok && res.url) window.open(res.url, '_blank', 'noopener');
      });
      refresh();
    })();
  </script>
</body>
</html>
`
}

/**
 * Generates a self-contained thin Magpie Page + Tools + Hooks plugin directory.
 * All tool calls and workbench pages proxy to the single shared local daemon.
 */
export function writeMagpiePlatformBundle({ destDir, bundleName, version, daemonBin, homeDir, entry }) {
  const meta = getBundleMeta(bundleName)
  const pkgName = bundleName === 'dsh-pack-all' ? '@hongmaple0820/magpie-dsh-pack' : `@hongmaple0820/magpie-${bundleName}`

  writeTextFile(
    join(destDir, 'lib', 'daemon-client.mjs'),
    buildSharedDaemonClientCode({ daemonBin, homeDir, pluginFilter: meta.pluginFilter, defaultPanel: meta.defaultPanel }),
  )
  writeTextFile(join(destDir, 'index.mjs'), buildDualOpenCodeMagpiePluginJs({ bundleName, meta }))
  writeTextFile(join(destDir, 'dsh-pack.hooks.mjs'), buildMagpieHooksJs({ bundleName }))
  writeTextFile(join(destDir, 'page', 'index.html'), buildMagpiePageHtml({ bundleName, meta, version }))
  writeTextFile(join(destDir, 'page', 'icon.svg'), buildPlatformIconSvg())
  writeTextFile(
    join(destDir, 'page', 'live.js'),
    `globalThis.DshAgentPackMagpieLive = ${JSON.stringify({ bundle: bundleName, running: false, origin: 'http://127.0.0.1:47320', plugins: [] })};\n`,
  )
  writeJsonAtomic(join(destDir, '.mcp.json'), { mcpServers: { [bundleName]: entry } })
  writeJsonAtomic(join(destDir, 'package.json'), {
    name: pkgName,
    version: version || PACK_VERSION,
    description: `${meta.displayName} Magpie Page & Tools plugin backed by the shared local dsh-agent-pack daemon.`,
    type: 'module',
    license: 'SEE LICENSE IN LICENSE',
    author: AUTHOR,
    homepage: HOMEPAGE_URL,
    repository: { type: 'git', url: `git+${REPO_URL}.git` },
    main: './index.mjs',
    exports: {
      '.': './index.mjs',
      './hooks': './dsh-pack.hooks.mjs',
      './package.json': './package.json',
    },
    keywords: ['magpie', 'magpie-plugin', 'magpie-page', 'dsh-agent-pack', bundleName],
    engines: { magpie: '>=0.1.1318', node: '>=22' },
    magpie: {
      name: meta.displayName,
      page: {
        title: meta.displayName,
        titles: { zh: meta.titleZh, 'zh-TW': meta.titleTw },
        file: 'page/index.html',
        icon: 'page/icon.svg',
        service: { port: 47320, option: 'daemonPort' },
      },
      hooks: './dsh-pack.hooks.mjs',
      permissions: [],
      options: { lang: 'auto', daemonPort: 47320, bundle: bundleName },
    },
  })
  return {
    pkgName,
    driftFiles: ['package.json', 'index.mjs', 'dsh-pack.hooks.mjs', 'lib/daemon-client.mjs', 'page/index.html', '.mcp.json'],
  }
}

/**
 * Generates a self-contained Orca v2 trusted-worker + sidebar panel plugin directory.
 * Compatible with https://github.com/stablyai/orca (`orca-plugin.json` v2 schema).
 */
export function writeOrcaPlatformBundle({ destDir, bundleName, version, daemonBin, homeDir, entry }) {
  const meta = getBundleMeta(bundleName)

  writeTextFile(
    join(destDir, 'lib', 'daemon-client.mjs'),
    buildSharedDaemonClientCode({ daemonBin, homeDir, pluginFilter: meta.pluginFilter, defaultPanel: meta.defaultPanel }),
  )
  writeTextFile(join(destDir, 'worker', 'main.mjs'), buildOrcaWorkerJs({ bundleName, meta }))
  writeTextFile(join(destDir, 'panel', 'index.html'), buildOrcaPanelHtml({ bundleName, meta, version }))
  writeJsonAtomic(join(destDir, 'orca-plugin.json'), {
    $schema: 'https://stablyai.github.io/orca/schemas/orca-plugin.v2.schema.json',
    manifestVersion: 2,
    id: bundleName,
    name: meta.displayName,
    version: version || PACK_VERSION,
    description: meta.description,
    author: AUTHOR.name,
    homepage: HOMEPAGE_URL,
    repository: REPO_URL,
    execution: 'trusted-worker',
    pluginApi: 1,
    engines: { orca: '>=1.4.276' },
    main: 'worker/main.mjs',
    skills: 'skills',
    contributes: {
      panels: [
        {
          id: 'workbench',
          title: meta.displayName,
          entry: 'panel/index.html',
          ui: 'html',
        },
      ],
      mcpServers: [
        {
          name: bundleName,
          command: entry.command,
          args: entry.args || [],
          ...(entry.env && Object.keys(entry.env).length > 0 ? { env: entry.env } : {}),
        },
      ],
    },
    capabilities: [{ kind: 'workspace:read' }],
  })
  return {
    driftFiles: ['orca-plugin.json', 'worker/main.mjs', 'panel/index.html', 'lib/daemon-client.mjs'],
  }
}

/**
 * Generates a thin OpenCode native ESM plugin directory delegating to the shared local daemon.
 */
export function writeOpenCodePlatformBundle({ destDir, bundleName, version, daemonBin, homeDir, entry }) {
  const meta = getBundleMeta(bundleName)
  const pkgName = bundleName === 'dsh-pack-all' ? '@hongmaple0820/opencode-dsh-pack' : `@hongmaple0820/opencode-${bundleName}`

  writeTextFile(
    join(destDir, 'lib', 'daemon-client.mjs'),
    buildSharedDaemonClientCode({ daemonBin, homeDir, pluginFilter: meta.pluginFilter, defaultPanel: meta.defaultPanel }),
  )
  writeTextFile(join(destDir, 'index.mjs'), buildDualOpenCodeMagpiePluginJs({ bundleName, meta }))
  writeJsonAtomic(join(destDir, '.mcp.json'), { mcpServers: { [bundleName]: entry } })
  writeJsonAtomic(join(destDir, 'package.json'), {
    name: pkgName,
    version: version || PACK_VERSION,
    description: `${meta.displayName} OpenCode native plugin delegating to the shared local dsh-agent-pack daemon.`,
    type: 'module',
    license: 'SEE LICENSE IN LICENSE',
    author: AUTHOR,
    homepage: HOMEPAGE_URL,
    repository: { type: 'git', url: `git+${REPO_URL}.git` },
    main: './index.mjs',
    exports: {
      '.': './index.mjs',
      './package.json': './package.json',
    },
    keywords: ['opencode', 'opencode-plugin', 'dsh-agent-pack', bundleName],
    engines: { node: '>=22' },
  })
  return {
    pkgName,
    driftFiles: ['package.json', 'index.mjs', 'lib/daemon-client.mjs', '.mcp.json'],
  }
}
