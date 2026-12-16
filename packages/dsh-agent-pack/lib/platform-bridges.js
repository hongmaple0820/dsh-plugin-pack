import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { PACK_VERSION, writeJsonAtomic } from './paths.js'
import { buildInteractivePanelHtml } from './mcp-apps.js'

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

export function daemonHttp({ port, path, method = 'GET', token, body = null, timeoutMs = 15000, headers: extraHeaders = {} }) {
  return new Promise((resolveReq, rejectReq) => {
    const payload = body !== null && body !== undefined
      ? Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
      : null
    const headers = {
      accept: 'application/json, text/event-stream',
      connection: 'close',
      ...(token ? { authorization: \`Bearer \${token}\` } : {}),
      ...(payload ? { 'content-type': 'application/json', 'content-length': String(payload.length) } : {}),
      ...extraHeaders,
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

const mcpSessionCache = new Map()
let mcpRpcSeq = 1

function buildMcpPath(options = {}) {
  const filter = PLUGIN_FILTER || (typeof options.pluginFilter === 'string' ? options.pluginFilter.trim() : '')
  const base = filter ? \`/mcp/\${encodeURIComponent(filter)}\` : '/mcp'
  const profile = typeof options.profile === 'string' && options.profile.trim() ? options.profile.trim() : ''
  return profile ? \`\${base}?profile=\${encodeURIComponent(profile)}\` : base
}

async function initMcpSession(daemon, mcpPath, clientName) {
  const cacheKey = \`\${daemon.port}:\${daemon.token}:\${mcpPath}\`
  const initRes = await daemonHttp({
    port: daemon.port,
    path: mcpPath,
    method: 'POST',
    token: daemon.token,
    timeoutMs: 15000,
    body: {
      jsonrpc: '2.0',
      id: mcpRpcSeq++,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: clientName || 'dsh-platform-bridge', version: ${JSON.stringify(PACK_VERSION)} } },
    },
  })
  if (initRes.status !== 200) {
    throw new Error(\`Shared daemon MCP initialize failed (HTTP \${initRes.status}): \${initRes.text.slice(0, 240)}\`)
  }
  const sid = initRes.headers['mcp-session-id'] || ''
  if (sid) mcpSessionCache.set(cacheKey, sid)
  return sid
}

async function sendMcpJsonRpc(daemon, mcpPath, method, params, { clientName = 'dsh-platform-bridge', timeoutMs = 60_000 } = {}) {
  const cacheKey = \`\${daemon.port}:\${daemon.token}:\${mcpPath}\`
  let sessionId = mcpSessionCache.get(cacheKey) || ''
  if (!sessionId) {
    sessionId = await initMcpSession(daemon, mcpPath, clientName)
  }
  const invokeOnce = (sid) => daemonHttp({
    port: daemon.port,
    path: mcpPath,
    method: 'POST',
    token: daemon.token,
    timeoutMs,
    headers: sid ? { 'mcp-session-id': sid } : {},
    body: { jsonrpc: '2.0', id: mcpRpcSeq++, method, params },
  })

  let res = await invokeOnce(sessionId)
  if (res.status === 404 && sessionId) {
    mcpSessionCache.delete(cacheKey)
    sessionId = await initMcpSession(daemon, mcpPath, clientName)
    res = await invokeOnce(sessionId)
  }
  if (res.status !== 200 || !res.json) {
    throw new Error(\`Shared daemon MCP \${method} failed (HTTP \${res.status}): \${res.text.slice(0, 240)}\`)
  }
  if (res.json.error) {
    throw new Error(res.json.error.message || 'Shared daemon MCP error')
  }
  return res.json.result
}

function inferToolPluginId(tool) {
  const uri = tool?._meta?.['io.modelcontextprotocol/ui']?.resourceUri || tool?._meta?.ui?.resourceUri || ''
  const m = /^ui:\\/\\/dsh-agent-pack\\/([a-z0-9_-]+)$/i.exec(String(uri))
  if (m) return m[1]
  const name = String(tool?.name || '')
  if (name.startsWith('aihot_')) return 'aihot'
  if (name.startsWith('remote_')) return 'remote'
  if (name.startsWith('wxmp_')) return 'wxmp'
  if (name.startsWith('cicd_')) return 'cicd'
  if (name.startsWith('agent_pack_')) return '_meta'
  return PLUGIN_FILTER || '_meta'
}

export async function listSharedMcpTools(options = {}) {
  const daemon = options.autoStart === false
    ? await probeSharedDaemon(options.homeDir)
    : await ensureSharedDaemon(options.homeDir)
  if (!daemon) {
    return { running: false, tools: [], byPlugin: {} }
  }
  const mcpPath = buildMcpPath(options)
  const result = await sendMcpJsonRpc(daemon, mcpPath, 'tools/list', {}, {
    clientName: options.clientName || 'dsh-platform-bridge',
    timeoutMs: 15_000,
  })
  const rawTools = Array.isArray(result?.tools) ? result.tools : []
  const byPlugin = {}
  const tools = rawTools.map((t) => {
    const pluginId = inferToolPluginId(t)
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
  return { running: true, tools, byPlugin }
}

export async function callSharedMcpTool(name, args = {}, options = {}) {
  const daemon = await ensureSharedDaemon(options.homeDir)
  const mcpPath = buildMcpPath(options)
  const result = await sendMcpJsonRpc(daemon, mcpPath, 'tools/call', { name, arguments: args || {} }, {
    clientName: options.clientName || 'dsh-platform-bridge',
    timeoutMs: options.timeoutMs || 60_000,
  })
  return result || { content: [{ type: 'text', text: 'OK' }] }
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
  return `import { callSharedMcpTool, ensureSharedDaemon, getSharedDaemonStatus, mintWorkbenchUrl } from './lib/daemon-client.mjs'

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
  const homeDir = ctx?.homeDir || process.env.DSH_AGENT_PACK_HOME
  if (ctx?.warmDaemon !== false && process.env.DSH_AGENT_PACK_SKIP_WARM !== '1') {
    // Non-blocking background daemon warmup so Magpie's page.service (47320) is ready
    // without consuming the host plugin startup budget.
    void ensureSharedDaemon(homeDir).catch(() => {})
  }
  return createDshPackPlugin({ homeDir })
}

export default DshAgentPackPlugin
`
}

function buildMagpieHooksJs({ bundleName }) {
  return `import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { callSharedMcpTool, ensureSharedDaemon, getSharedDaemonStatus, mintWorkbenchUrl } from './lib/daemon-client.mjs'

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
  if (ctx?.warmDaemon !== false && process.env.DSH_AGENT_PACK_SKIP_WARM !== '1') {
    void ensureSharedDaemon(ctx?.homeDir).catch(() => {})
  }
  if (ctx?.pageDir) {
    try { await writeLiveFile(ctx.pageDir, { homeDir: ctx.homeDir }) } catch { /* ignore */ }
  }
  return { ok: true, bundle: ${JSON.stringify(bundleName)} }
}

export async function callTool(name, args = {}, options = {}) {
  return callSharedMcpTool(name, args, { ...options, clientName: 'magpie-hooks' })
}

export async function openWorkbench(panel, options = {}) {
  return mintWorkbenchUrl(panel, options)
}

export default { onLoad, buildLiveSnapshot, writeLiveFile, callTool, openWorkbench }
`
}

export function buildMagpieLoaderJs({ bundleName, version }) {
  const resolvedVersion = version || PACK_VERSION
  return `// Thin CSP-safe Magpie page loader:
// Magpie serves static plugin pages with \`connect-src 'none'\` and exposes \`magpie.service\`
// pointing to either local http://127.0.0.1:<port>/ (desktop) or /_magpie/plugin/<token>/_magpie/service/ (web).
// Navigate via location.replace to the daemon's isolated /magpie-panel/ service (never an iframe),
// and gracefully render the live.js snapshot when opened outside Magpie.
(async function () {
  var BUNDLE_NAME = ${JSON.stringify(bundleName)};
  var PACK_VER = ${JSON.stringify(resolvedVersion)};
  var live = globalThis.DshAgentPackMagpieLive || null;
  var st = document.getElementById('status');
  var list = document.getElementById('plugins');
  var hint = document.getElementById('hint');

  function ensureTrailingSlash(u) {
    if (!u.pathname.endsWith('/')) u.pathname += '/';
    return u;
  }

  function buildTargetUrl(baseUrl) {
    var base = ensureTrailingSlash(new URL(baseUrl, location.href));
    var target = new URL('magpie-panel/?bundle=' + encodeURIComponent(BUNDLE_NAME), base);
    if (target.hash === '#') target.hash = '';
    return target;
  }

  function renderFallback(reasonText, targetHref) {
    if (st) st.textContent = reasonText;
    if (hint && targetHref) {
      hint.textContent = '';
      var a = document.createElement('a');
      a.href = targetHref;
      a.className = 'btn';
      a.textContent = '打开本地交互面板 ↗';
      hint.appendChild(a);
    }
    if (!list) return;
    list.textContent = '';
    var plugins = (live && Array.isArray(live.plugins)) ? live.plugins : [];
    if (plugins.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'pill muted';
      empty.textContent = '共享本地 Daemon (127.0.0.1:47320) 待机中 · v' + PACK_VER;
      list.appendChild(empty);
      return;
    }
    for (var i = 0; i < plugins.length; i++) {
      var p = plugins[i];
      var card = document.createElement('div');
      card.className = 'pill';
      var strong = document.createElement('strong');
      strong.textContent = String(p.id || '');
      card.appendChild(strong);
      card.appendChild(document.createTextNode(' v' + String(p.version || '')));
      card.appendChild(document.createElement('br'));
      var meta = document.createElement('span');
      meta.className = 'muted';
      meta.textContent = String(p.status || 'ready') + ' · ' + String(p.exposedTools || 0) + ' tools';
      card.appendChild(meta);
      list.appendChild(card);
    }
  }

  var host = typeof globalThis.magpie !== 'undefined' ? globalThis.magpie : null;
  if (host && host.ready && typeof host.ready.then === 'function') {
    try {
      await Promise.race([
        host.ready,
        new Promise(function (resolve) { setTimeout(resolve, 1500); }),
      ]);
    } catch {
      /* fall through to service detection */
    }
  }

  var fallbackOrigin = (live && typeof live.origin === 'string' && /^https?:\\/\\//i.test(live.origin))
    ? live.origin
    : 'http://127.0.0.1:47320/';

  if (host && typeof host.service === 'string' && host.service) {
    var proxiedTarget = buildTargetUrl(host.service);
    location.replace(proxiedTarget.href);
    return;
  }

  var localTarget = buildTargetUrl(fallbackOrigin);
  if (host) {
    location.replace(localTarget.href);
    return;
  }

  var statusLine = live
    ? ('Daemon: ' + (live.running ? 'RUNNING' : 'STANDBY') + ' · ' + (live.origin || 'http://127.0.0.1:47320'))
    : '离线预览模式：请在 Magpie 中打开以自动连接共享本地交互面板（127.0.0.1:47320）。';
  renderFallback(statusLine, localTarget.href);
})();
`
}

export function buildMagpiePageHtml({ bundleName, meta, version }) {
  const resolvedMeta = meta || getBundleMeta(bundleName)
  const resolvedVersion = version || PACK_VERSION
  const esc = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="dsh-agent-pack-magpie-page" content="1" />
  <title>${esc(resolvedMeta.titleZh)} (${esc(bundleName)} v${esc(resolvedVersion)})</title>
  <script src="_magpie/bridge.js"></script>
  <script src="live.js"></script>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 20px; background: #0d1017; color: #eef2f7; }
    .card { max-width: 780px; margin: 0 auto; background: #151923; border: 1px solid rgba(255,255,255,.10); border-radius: 12px; padding: 20px; }
    h1 { margin: 0 0 8px; font-size: 16px; }
    p { margin: 0 0 12px; color: #8d99ae; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; margin-top: 12px; }
    .pill { background: #1c2230; border: 1px solid rgba(255,255,255,.10); border-radius: 8px; padding: 10px; font-size: 12px; }
    .muted { color: #8d99ae; font-size: 12px; }
    .btn { display: inline-block; margin-top: 10px; padding: 6px 12px; border-radius: 7px; background: #4f8cff; color: #fff; text-decoration: none; font-size: 12px; font-weight: 500; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${esc(resolvedMeta.titleZh)} · <code>${esc(bundleName)}</code> v${esc(resolvedVersion)}</h1>
    <p>${esc(resolvedMeta.description)}</p>
    <div id="status" class="muted">正在连接共享本地交互面板（Magpie page.service）…</div>
    <div id="hint"></div>
    <div id="plugins" class="grid"></div>
  </div>
  <script src="loader.js"></script>
</body>
</html>
`
}

function buildPlatformIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#10b981" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="20" width="24" height="24" rx="6"/><circle cx="11" cy="14" r="4.5"/><circle cx="53" cy="14" r="4.5"/><circle cx="11" cy="50" r="4.5"/><circle cx="53" cy="50" r="4.5"/><path d="M15 17l5 5M49 17l-5 5M15 47l5-5M49 47l-5-5"/><path d="M28 32h8M32 28v8"/></svg>\n`
}

function buildOrcaWorkerJs({ bundleName, meta }) {
  return `import { callSharedMcpTool, ensureSharedDaemon, getSharedDaemonStatus, listSharedMcpTools, mintWorkbenchUrl } from '../lib/daemon-client.mjs'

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
    const offStatus = orca.panels.handle('dsh.status', async (payload = {}) => {
      try {
        if (payload?.autoStart === true) {
          await ensureSharedDaemon(homeDir)
        }
        const status = await getSharedDaemonStatus({ homeDir })
        return { ok: true, bundle: BUNDLE_NAME, ...status }
      } catch (err) {
        return { ok: false, bundle: BUNDLE_NAME, error: err?.message || String(err) }
      }
    })
    if (typeof offStatus === 'function') cleanups.push(offStatus)

    const offTools = orca.panels.handle('dsh.tools', async (payload = {}) => {
      try {
        const listed = await listSharedMcpTools({
          homeDir,
          pluginFilter: typeof payload?.pluginId === 'string' ? payload.pluginId.trim() : undefined,
          profile: typeof payload?.profile === 'string' ? payload.profile.trim() : undefined,
          autoStart: payload?.autoStart !== false,
          clientName: 'orca-trusted-worker',
        })
        return { ok: true, bundle: BUNDLE_NAME, ...listed }
      } catch (err) {
        return { ok: false, bundle: BUNDLE_NAME, tools: [], byPlugin: {}, error: err?.message || String(err) }
      }
    })
    if (typeof offTools === 'function') cleanups.push(offTools)

    const offTool = orca.panels.handle('dsh.tool', async (payload = {}) => {
      const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
      if (!name) return { ok: false, error: 'Missing tool name' }
      try {
        const result = await callSharedMcpTool(name, payload.arguments || {}, { homeDir, clientName: 'orca-trusted-worker' })
        broadcastUpdate(\`tool:\${name}\`)
        const errText = result?.isError
          ? (Array.isArray(result?.content) ? result.content.map((c) => c?.text).filter(Boolean).join('\\n') : 'Tool returned error')
          : undefined
        return {
          ok: !result?.isError,
          isError: Boolean(result?.isError),
          content: result?.content || [],
          structuredContent: result?.structuredContent,
          ...(errText ? { error: errText } : {}),
        }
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

export function buildOrcaPanelHtml({ bundleName, meta, version }) {
  const resolvedMeta = meta || getBundleMeta(bundleName)
  const resolvedVersion = version || PACK_VERSION
  const plugins = resolvedMeta.pluginFilter
    ? [resolvedMeta.pluginFilter]
    : ['aihot', 'remote', 'wxmp', 'cicd']
  return buildInteractivePanelHtml({
    transportMode: 'orca',
    metaTag: { name: 'dsh-agent-pack-orca-panel', content: '1' },
    bundleName,
    title: resolvedMeta.titleZh || resolvedMeta.displayName,
    subtitle: resolvedMeta.displayName,
    version: resolvedVersion,
    defaultPlugin: resolvedMeta.pluginFilter || 'overview',
    defaultPanel: resolvedMeta.defaultPanel,
    plugins,
    tools: resolvedMeta.tools || [],
    subtitleBadge: 'Orca Panel (trusted-worker)',
  })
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
  writeTextFile(join(destDir, 'page', 'loader.js'), buildMagpieLoaderJs({ bundleName, version }))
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
    driftFiles: ['package.json', 'index.mjs', 'dsh-pack.hooks.mjs', 'lib/daemon-client.mjs', 'page/index.html', 'page/loader.js', '.mcp.json'],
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
