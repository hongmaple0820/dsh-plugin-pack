/**
 * End-to-end verification gate for @hongmaple0820/dsh-agent-pack:
 *  1. UniversalCtx + single local daemon mounts all 4 core DSH plugins unmodified
 *  2. MCP Streamable HTTP (aggregate + per-plugin routes + core/full profiles + session lifecycle + MCP Apps ui://)
 *  3. Real tool execution + authenticated HTTP plugin routes + one-time bootstrap code Web Workbench auth
 *  4. Intra-daemon dsh-cicd -> dsh-remote loopback call succeeds under authenticated gateway
 *  5. Security hardening (no GET / cookie leak, token redaction, 401 plugin routes, 403 DNS rebinding, 403 CSRF, 403/401 CSWSH, XSS escaping)
 *  6. Lifecycle & auto-update engine:
 *     - Semver comparison, update classification, npm spec injection defense, registry SSRF defense
 *     - Local plugin install -> MCP hot exposure -> uninstall preserving disk source
 *     - npm plugin install -> check updates -> upgrade (ESM cache bust) -> broken upgrade auto-rollback -> uninstall
 *     - Auto-update policy (patch-minor skips major & respects per-plugin pin `off`)
 *  7. Reliability & Windows hardening (EADDRINUSE port fallback, node:sqlite persistence, stdio-bridge NDJSON)
 *  8. Export of 4-host x 5-bundle ("4 single + 1 all-in-one") packages for Antigravity, Claude Code, Codex, ZCode
 */

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import http from 'node:http'
import net from 'node:net'
import { startDaemon } from '../packages/dsh-agent-pack/lib/daemon.js'
import { exportExtendedPlatformBundles, exportHostBundles, exportRepoMarketplace } from '../packages/dsh-agent-pack/lib/adapters.js'
import { createSqliteStorageHub } from '../packages/dsh-agent-pack/lib/storage.js'
import { buildMcpAppHtml } from '../packages/dsh-agent-pack/lib/mcp-hub.js'
import { buildInteractivePanelHtml } from '../packages/dsh-agent-pack/lib/mcp-apps.js'
import { buildMagpieLoaderJs, buildMagpiePageHtml, buildOrcaPanelHtml, writeMagpiePlatformBundle, writeOrcaPlatformBundle } from '../packages/dsh-agent-pack/lib/platform-bridges.js'
import { INSTALL_RECEIPT_FILE, backupFileIfExists, connectAgentHosts, detectAgentHosts, disconnectAgentHosts } from '../packages/dsh-agent-pack/lib/host-connector.js'
import {
  executeFullUninstall,
  inspectAllPlatforms,
  listPlatformRollbacks,
  planFullUninstall,
  rollbackPlatform,
  syncUpdatedPlatforms,
} from '../packages/dsh-agent-pack/lib/platform-lifecycle.js'
import { checkHostBackups, runDoctor } from '../packages/dsh-agent-pack/lib/doctor.js'
import { PACK_VERSION } from '../packages/dsh-agent-pack/lib/paths.js'
import {
  classifyUpdateKind,
  compareSemver,
  parseNpmSpec,
  shouldAutoApply,
  validateRegistryUrl,
} from '../packages/dsh-agent-pack/lib/lifecycle.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BRIDGE_BIN = join(ROOT, 'packages', 'dsh-agent-pack', 'bin', 'stdio-bridge.mjs')
const tempHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-test-'))
const tempExport = join(tempHome, 'exported-adapters')

const passed = []
const failed = []

async function check(name, fn) {
  try {
    await fn()
    passed.push(name)
  } catch (error) {
    const cause = error?.cause ? `\n  [cause] ${error.cause.stack || error.cause.message || error.cause}` : ''
    failed.push(`${name}: ${error?.stack || error?.message || error}${cause}`)
  }
}

// Keep-alive 连接被服务端空闲回收后，Node fetch 偶发 "fetch failed"；本地测试端点对这类瞬时网络错误重试一次。
async function fetchLocal(url, init) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fetch(url, init)
    } catch (err) {
      if (attempt === 1 || !/fetch failed/i.test(String(err?.message || ''))) throw err
    }
  }
}

async function mcpPost(origin, path, token, payload, extraHeaders = {}) {
  const res = await fetchLocal(`${origin}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null }
}

function rawHttpRequest(port, { hostHeader, path, headers = {} }) {
  return new Promise((resolveReq, rejectReq) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path,
      method: 'GET',
      headers: { Host: hostHeader, ...headers },
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolveReq({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', rejectReq)
    req.end()
  })
}

function rawUpgradeProbe(port, { path, originHeader, cookieHeader }) {
  return new Promise((resolveProbe, rejectProbe) => {
    const socket = net.connect(port, '127.0.0.1', () => {
      const lines = [
        `GET ${path} HTTP/1.1`,
        `Host: 127.0.0.1:${port}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version: 13',
      ]
      if (originHeader) lines.push(`Origin: ${originHeader}`)
      if (cookieHeader) lines.push(`Cookie: ${cookieHeader}`)
      socket.write(lines.join('\r\n') + '\r\n\r\n')
    })
    let data = ''
    socket.on('data', (chunk) => {
      data += chunk.toString('utf8')
      if (data.includes('\r\n\r\n')) {
        socket.destroy()
        const m = /^HTTP\/1\.1\s+(\d+)/.exec(data)
        resolveProbe({ status: m ? Number(m[1]) : 0, raw: data })
      }
    })
    socket.on('error', rejectProbe)
  })
}

function runStdioBridgeTest({ homeDir, args, messages }) {
  return new Promise((resolveBridge, rejectBridge) => {
    const child = spawn(process.execPath, [BRIDGE_BIN, `--home=${homeDir}`, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        try { child.kill() } catch { /* ignore */ }
        rejectBridge(new Error(`stdio-bridge timed out after 15s; stderr: ${stderr}`))
      }
    }, 15_000)

    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8') })
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8') })
    child.on('error', (err) => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        rejectBridge(err)
      }
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        const lines = stdout.split('\n').map((l) => l.trim()).filter(Boolean)
        const parsed = lines.map((l) => JSON.parse(l))
        resolveBridge({ code, replies: parsed, stderr })
      } catch (err) {
        rejectBridge(new Error(`Invalid JSON on bridge stdout: ${err.message}; raw=${stdout}; stderr=${stderr}`))
      }
    })
    for (const msg of messages) {
      child.stdin.write(JSON.stringify(msg) + '\n')
    }
    child.stdin.end()
  })
}

function writeFakePlugin(dir, { name, version, toolName, failApply = false }) {
  mkdirSync(join(dir, 'lib'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version, type: 'module' }, null, 2))
  writeFileSync(join(dir, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>')
  // Multi-file relative submodule verifies version-slot ESM isolation (not just index.js query string).
  writeFileSync(join(dir, 'lib', 'helper.js'), `export const SUBMODULE_VERSION = ${JSON.stringify(`sub-v${version}`)};\n`, 'utf8')
  writeFileSync(
    join(dir, 'index.js'),
    failApply
      ? `export function apply() { throw new Error('simulated broken v${version} crash') }\n`
      : `import { SUBMODULE_VERSION } from './lib/helper.js'
export function apply(ctx) {
  ctx.tools.register({
    name: ${JSON.stringify(toolName)},
    description: 'Fake plugin tool v${version} for lifecycle testing',
    parameters: { type: 'object', properties: {} },
    output: { schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: String(v) }] },
    async execute() { return 'ok-' + SUBMODULE_VERSION },
  })
}\n`,
    'utf8',
  )
}

let daemon = null

try {
  daemon = await startDaemon({
    homeDir: tempHome,
    port: 0,
    writeLock: true,
    autoUpdateScheduler: false,
  })

  await check('Daemon mounts all 4 plugins unmodified (89 tools, >=130 routes + 3 WS upgrades)', async () => {
    const list = daemon.pluginManager.listPlugins()
    assert.equal(list.length, 4)
    for (const p of list) {
      assert.equal(p.status, 'active', `Plugin ${p.id} failed: ${p.error}`)
      assert.equal(p.hasClient, true, `Plugin ${p.id} missing client.js`)
    }
    const totalTools = list.reduce((sum, p) => sum + p.totalTools, 0)
    assert.equal(totalTools, 89, `Expected 89 total tools, got ${totalTools}`)
    const routes = daemon.httpGateway.listRoutes()
    const upgrades = routes.filter((r) => r.kind === 'upgrade')
    assert.ok(routes.length >= 130, `Expected >= 130 routes, got ${routes.length}`)
    assert.ok(upgrades.some((u) => u.path === '/api/plugins/remote/vnc-ws'), 'Missing remote vnc-ws upgrade')
    assert.ok(upgrades.some((u) => u.path === '/api/plugins/remote/shell-ws'), 'Missing remote shell-ws upgrade')
    assert.ok(upgrades.some((u) => u.path === '/api/plugins/cicd/log-ws'), 'Missing cicd log-ws upgrade')
  })

  await check('MCP Streamable HTTP initialize + session validation + core tool budget (25 core + 6 meta = 31)', async () => {
    const initRes = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', clientInfo: { name: 'test-agent', version: '1.0' } },
    })
    assert.equal(initRes.status, 200)
    assert.equal(initRes.body.result.serverInfo.name, '@hongmaple0820/dsh-agent-pack')
    const sid = initRes.headers.get('mcp-session-id')
    assert.ok(sid, 'Expected mcp-session-id on initialize')

    const listRes = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
    }, { 'mcp-session-id': sid })
    const tools = listRes.body.result.tools
    assert.equal(tools.length, 31, `Expected 31 tools in core profile, got ${tools.length}`)

    const remoteExec = tools.find((t) => t.name === 'remote_exec')
    assert.ok(remoteExec, 'remote_exec should be in core profile')
    assert.equal(remoteExec.annotations.destructiveHint, true)
    assert.equal(remoteExec._meta['com.google.antigravity/ui'].surface, 'aux_pane')
    assert.equal(remoteExec._meta['io.modelcontextprotocol/ui'].resourceUri, 'ui://dsh-agent-pack/remote')

    const staleRes = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 99,
      method: 'ping',
    }, { 'mcp-session-id': 'non-existent-session' })
    assert.equal(staleRes.status, 404)
  })

  await check('Per-plugin MCP routing (/mcp/aihot) and dynamic toolProfile toggle via meta tool', async () => {
    const aihotOnly = await mcpPost(daemon.origin, '/mcp/aihot', daemon.token, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/list',
    })
    assert.equal(aihotOnly.body.result.tools.length, 11, 'Expected 5 core aihot + 6 meta = 11')

    const forbiddenRes = await mcpPost(daemon.origin, '/mcp/aihot', daemon.token, {
      jsonrpc: '2.0',
      id: 31,
      method: 'resources/read',
      params: { uri: 'ui://dsh-agent-pack/remote' },
    })
    assert.ok(forbiddenRes.body.error, 'Filtered MCP scope should reject reading other plugin resources')

    const toggleRes = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'agent_pack_toggle_plugin', arguments: { pluginId: 'remote', toolProfile: 'full' } },
    })
    assert.equal(toggleRes.body.result.isError, undefined)

    const remoteFull = await mcpPost(daemon.origin, '/mcp/remote', daemon.token, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/list',
    })
    assert.equal(remoteFull.body.result.tools.length, 29, 'Expected 23 full remote + 6 meta = 29')

    await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'agent_pack_toggle_plugin', arguments: { pluginId: 'remote', toolProfile: 'core' } },
    })
  })

  await check('MCP Apps ui:// resources escape </script> XSS, verify ev.source, and serve bespoke SEP-1865 views for all 4 plugins', async () => {
    const html = buildMcpAppHtml({
      plugin: { id: 'test', version: '1.0', title: { zh: 'T', en: 'T' }, packageName: 'test' },
      workbenchUrl: 'http://127.0.0.1:47320/#panel/test',
      tools: [{ definition: { name: 'evil', description: '</script><script>alert(1)</script>', parameters: {} } }],
    })
    assert.ok(!html.includes('</script><script>alert(1)'), 'Unescaped </script> breakout detected')
    assert.ok(html.includes('\\u003c/script\\u003e'))
    assert.ok(html.includes('ev.source !== window.parent'))
    assert.ok(html.includes('ui/initialize') && html.includes('ui/notifications/initialized') && html.includes('ui/open-link'))

    const expectedSignatures = {
      aihot: ['aihot_latest', 'aihot_search', 'aihot_resets', 'grok-bot'],
      remote: ['remote_hosts', 'remote_exec', 'remote_ls'],
      wxmp: ['wxmp_discover_hot', 'wxmp_list_subscriptions', 'wxmp_local_articles', 'wxmp_daily_briefing'],
      cicd: ['cicd_projects', 'cicd_plan', 'cicd_run', 'cicd_logs', 'cicd_releases'],
    }
    for (const [id, tokens] of Object.entries(expectedSignatures)) {
      const readRes = await mcpPost(daemon.origin, '/mcp', daemon.token, {
        jsonrpc: '2.0',
        id: 80,
        method: 'resources/read',
        params: { uri: `ui://dsh-agent-pack/${id}` },
      })
      const content = readRes.body.result.contents[0]
      assert.equal(content.mimeType, 'text/html;profile=mcp-app')
      for (const tok of tokens) {
        assert.ok(content.text.includes(tok), `MCP App ui://dsh-agent-pack/${id} missing expected tool binding "${tok}"`)
      }
      // Verify inline <script> compiles with zero syntax errors, has no baked ?code= secret,
      // and has a working URL linkification regex.
      assert.ok(!content.text.includes('?code='), `MCP App ui://dsh-agent-pack/${id} must not bake live ?code= bootstrap secret into resources/read HTML`)
      const scriptMatch = /<script>([\s\S]*?)<\/script>/.exec(content.text)
      assert.ok(scriptMatch, `MCP App ui://dsh-agent-pack/${id} missing inline <script>`)
      // eslint-disable-next-line no-new-func
      new Function(scriptMatch[1])
      const reMatch = /const tokenRe = (\/.*\/g);/.exec(scriptMatch[1])
      assert.ok(reMatch, `MCP App ui://dsh-agent-pack/${id} missing tokenRe`)
      // eslint-disable-next-line no-new-func
      const tokenRe = new Function(`return ${reMatch[1]}`)()
      assert.deepEqual('See https://example.com/path?a=1 and `code`'.match(tokenRe), ['https://example.com/path?a=1', '`code`'])
      assert.deepEqual('[link](https://example.com/foo)'.match(tokenRe), ['https://example.com/foo'])
      if (id === 'remote') {
        assert.ok(scriptMatch[1].includes('^[-*]\\s+([a-zA-Z0-9._-]+)\\s+\\S+@\\S+'), 'remote_hosts parser must match "- alias user@host:port" lines')
      }
    }
  })

  await check('One-time bootstrap auth flow + separate session cookie + authenticated plugin routes', async () => {
    const indexRes = await fetch(`${daemon.origin}/`)
    assert.equal(indexRes.status, 200)
    assert.equal(indexRes.headers.get('set-cookie'), null, 'GET / must not auto-mint cookies')

    const unauthRemote = await fetch(`${daemon.origin}/api/plugins/remote/hosts`)
    assert.equal(unauthRemote.status, 401)

    const bootstrapUrl = daemon.mintPanelUrl('aihot')
    const exRes = await fetch(bootstrapUrl, { redirect: 'manual' })
    assert.equal(exRes.status, 302)
    const setCookie = exRes.headers.get('set-cookie') || ''
    assert.ok(setCookie.includes('dsh_agent_pack_sid='))
    assert.ok(!setCookie.includes(daemon.token), 'Session cookie must NOT contain raw Bearer token')

    const replayRes = await fetch(bootstrapUrl, { redirect: 'manual' })
    assert.equal(replayRes.status, 401)

    const cookie = setCookie.split(';')[0]
    const statusRes = await fetch(`${daemon.origin}/api/agent-pack/status`, { headers: { cookie } })
    assert.equal(statusRes.status, 200)
    const statusText = await statusRes.text()
    assert.ok(!statusText.includes(daemon.token), '/api/agent-pack/status must NOT leak raw Bearer token')
    const statusJson = JSON.parse(statusText)
    assert.ok(Array.isArray(statusJson.catalog) && statusJson.catalog.length >= 4)
    assert.ok(statusJson.lifecycle && statusJson.lifecycle.autoUpdate)

    const aihotClient = await fetch(`${daemon.origin}/plugins/aihot/client.js`, { headers: { cookie } })
    assert.equal(aihotClient.status, 200)
    assert.ok((await aihotClient.text()).includes('window.__ModuleLoader__.load'))

    const remoteHttp = await fetch(`${daemon.origin}/api/plugins/remote/hosts`, { headers: { cookie } })
    assert.equal(remoteHttp.status, 200)
  })

  await check('Intra-daemon dsh-cicd -> dsh-remote loopback call succeeds under authenticated gateway', async () => {
    const projDir = join(tempHome, 'cicd-loopback-proj')
    mkdirSync(projDir, { recursive: true })
    writeFileSync(
      join(projDir, 'pipe.yml'),
      [
        'version: 1',
        'name: loopback-check',
        'targets:',
        '  prod:',
        '    hosts: ["env:prod"]',
        '    path: /srv/app',
        'stages:',
        '  - name: build',
        '    steps:',
        '      - name: echo',
        '        run: echo ok',
      ].join('\n') + '\n',
      'utf8',
    )
    await daemon.pluginManager.updateConfig('cicd', {
      workDir: join(tempHome, 'cicd-work'),
      projects: [{ id: 'loopback', path: projDir }],
    })
    const planRes = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 11,
      method: 'tools/call',
      params: { name: 'cicd_plan', arguments: { project: 'loopback', target: 'prod' } },
    })
    const text = planRes.body?.result?.content?.[0]?.text || ''
    assert.ok(!text.includes('HTTP 401'), `dsh-cicd -> dsh-remote loopback failed with 401: ${text}`)
    assert.ok(!text.includes('Unauthorized'), `dsh-cicd -> dsh-remote loopback unauthorized: ${text}`)
  })

  await check('Semver engine + npm spec injection defense + registry SSRF defense', async () => {
    assert.equal(compareSemver('1.2.3', '1.2.4'), -1)
    assert.equal(compareSemver('1.2.3', '1.2.3-rc.1'), 1)
    assert.equal(classifyUpdateKind('1.2.0', '1.2.1'), 'patch')
    assert.equal(classifyUpdateKind('1.2.0', '1.3.0'), 'minor')
    assert.equal(classifyUpdateKind('1.2.0', '2.0.0'), 'major')
    assert.equal(classifyUpdateKind('2.0.0', '1.9.9'), 'none')
    assert.equal(shouldAutoApply('notify', 'patch'), false)
    assert.equal(shouldAutoApply('patch-minor', 'minor'), true)
    assert.equal(shouldAutoApply('patch-minor', 'major'), false)
    assert.equal(shouldAutoApply('all', 'major'), true)

    assert.deepEqual(parseNpmSpec('@hongmaple0820/dsh-aihot@2.1.0'), {
      name: '@hongmaple0820/dsh-aihot',
      version: '2.1.0',
      spec: '@hongmaple0820/dsh-aihot@2.1.0',
    })
    for (const bad of ['--evil-flag', 'pkg; calc', 'file:/etc/passwd', 'https://evil.com/a.tgz', '../escape']) {
      assert.throws(() => parseNpmSpec(bad), `Should reject malicious npm spec: ${bad}`)
    }
    assert.equal(validateRegistryUrl('https://registry.npmmirror.com/'), 'https://registry.npmmirror.com')
    assert.throws(() => validateRegistryUrl('http://169.254.169.254/latest'), 'Should block non-loopback HTTP registry SSRF')
    assert.throws(() => validateRegistryUrl('http://127.0.0.1:8080'), 'Should block loopback HTTP by default in production')
    assert.throws(() => validateRegistryUrl('https://user:pass@registry.npmjs.org'), 'Should block credentials in registry URL')
    assert.throws(() => validateRegistryUrl('https://10.0.0.1'), 'Should block private IP HTTPS registry URL')
    assert.equal(validateRegistryUrl('http://127.0.0.1:8080', { allowLoopback: true }), 'http://127.0.0.1:8080')
  })

  await check('SVG icon endpoint enforces sandbox CSP and nosniff headers', async () => {
    const exRes = await fetch(daemon.mintPanelUrl('plugins'), { redirect: 'manual' })
    const cookie = (exRes.headers.get('set-cookie') || '').split(';')[0]
    const iconRes = await fetch(`${daemon.origin}/plugins/aihot/icon.svg`, { headers: { cookie } })
    assert.equal(iconRes.status, 200)
    assert.equal(iconRes.headers.get('x-content-type-options'), 'nosniff')
    assert.ok((iconRes.headers.get('content-security-policy') || '').includes('sandbox'))
  })

  await check('Local plugin install -> hot MCP exposure -> safe uninstall preserves disk source', async () => {
    const localPluginDir = join(tempHome, 'my-local-demo')
    writeFakePlugin(localPluginDir, { name: '@demo/local-demo', version: '0.5.0', toolName: 'demo_ping' })

    const instRes = await fetch(`${daemon.origin}/api/agent-pack/plugins/install`, {
      method: 'POST',
      headers: { authorization: `Bearer ${daemon.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'local', id: 'localdemo', path: localPluginDir }),
    })
    assert.equal(instRes.status, 200)
    const instData = await instRes.json()
    assert.equal(instData.plugin.id, 'localdemo')
    assert.equal(instData.plugin.sourceType, 'local')

    const callRes = await mcpPost(daemon.origin, '/mcp/localdemo', daemon.token, {
      jsonrpc: '2.0',
      id: 41,
      method: 'tools/call',
      params: { name: 'demo_ping', arguments: {} },
    })
    assert.equal(callRes.body.result.content[0].text, 'ok-sub-v0.5.0')

    const uninstRes = await fetch(`${daemon.origin}/api/agent-pack/plugins/uninstall`, {
      method: 'POST',
      headers: { authorization: `Bearer ${daemon.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ pluginId: 'localdemo' }),
    })
    assert.equal(uninstRes.status, 200)
    const uninstData = await uninstRes.json()
    assert.equal(uninstData.removedFiles, false)
    assert.ok(existsSync(join(localPluginDir, 'index.js')), 'Uninstalling local plugin MUST NOT delete source on disk')
    assert.equal(daemon.pluginManager.getPlugin('localdemo'), null)
  })

  await check('npm install -> checkUpdates -> upgrade (ESM cache bust) -> broken v2 auto-rollback -> auto-update policy -> uninstall', async () => {
    const lcHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-lc-'))
    const npmActions = []
    let remoteLatest = '1.0.0'

    // Mock isolated npm runner that writes fake packages into `<cwd>/node_modules/<pkg>`
    const mockNpmRunner = async ({ cwd, args }) => {
      npmActions.push(args.join(' '))
      if (args[0] === 'install') {
        const spec = args[args.length - 1]
        const atIdx = spec.lastIndexOf('@')
        const name = spec.slice(0, atIdx)
        const ver = spec.slice(atIdx + 1) === 'latest' ? remoteLatest : spec.slice(atIdx + 1)
        const pkgDir = join(cwd, 'node_modules', ...name.split('/'))
        if (ver === '1.0.0') writeFakePlugin(pkgDir, { name, version: '1.0.0', toolName: 'mock_v1' })
        else if (ver === '1.1.0') writeFakePlugin(pkgDir, { name, version: '1.1.0', toolName: 'mock_v2' })
        else if (ver === '2.0.0') writeFakePlugin(pkgDir, { name, version: '2.0.0', toolName: 'mock_broken', failApply: true })
        return { code: 0, stdout: 'ok', stderr: '' }
      }
      if (args[0] === 'uninstall') {
        const name = args[args.length - 1]
        rmSync(join(cwd, 'node_modules', ...name.split('/')), { recursive: true, force: true })
        return { code: 0, stdout: 'ok', stderr: '' }
      }
      throw new Error(`Unexpected npm cmd: ${args[0]}`)
    }

    const mockFetch = async (url) => {
      if (String(url).includes('mock-plug/latest')) {
        return new Response(JSON.stringify({ version: remoteLatest }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      return new Response('{}', { status: 404 })
    }

    let lcDaemon = null
    try {
      lcDaemon = await startDaemon({
        homeDir: lcHome,
        port: 0,
        plugins: ['aihot'],
        writeLock: false,
        autoUpdateScheduler: false,
        fetchImpl: mockFetch,
        npmRunner: mockNpmRunner,
      })

      // 1. Install v1.0.0 from npm
      const p1 = await lcDaemon.lifecycle.installPlugin({ source: 'npm', spec: '@demo/mock-plug@1.0.0', id: 'mockplug' })
      assert.equal(p1.version, '1.0.0')
      assert.equal(p1.sourceType, 'npm')
      assert.ok(lcDaemon.toolRegistry.get('mock_v1'))

      // 2. Registry publishes 1.1.0 -> checkUpdates detects minor update
      remoteLatest = '1.1.0'
      const check1 = await lcDaemon.lifecycle.checkUpdates()
      assert.equal(check1.updates.mockplug.hasUpdate, true)
      assert.equal(check1.updates.mockplug.updateKind, 'minor')

      // 3. Auto-update with patch-minor policy upgrades 1.0.0 -> 1.1.0 cleanly (including multi-file ./lib/helper.js!)
      lcDaemon.lifecycle.updateAutoUpdateSettings({ enabled: true, mode: 'patch-minor', intervalHours: 1 })
      const autoRes1 = await lcDaemon.lifecycle.updateAll({ trigger: 'auto', respectAutoPolicy: true })
      assert.equal(autoRes1.applied.length, 1)
      assert.equal(autoRes1.applied[0].toVersion, '1.1.0')
      assert.equal(lcDaemon.pluginManager.getPlugin('mockplug').version, '1.1.0')
      const v2Tool = lcDaemon.toolRegistry.get('mock_v2')
      assert.ok(v2Tool, 'Upgraded ESM module should register mock_v2')
      assert.equal(await v2Tool.definition.execute({}, {}), 'ok-sub-v1.1.0', 'Relative ./lib/helper.js submodule MUST reload in new version slot')
      assert.equal(lcDaemon.toolRegistry.get('mock_v1'), null, 'Old mock_v1 tool should be disposed')
      // Verify `--ignore-scripts` and `--` end-of-options separation were passed to npm
      assert.ok(npmActions.every((a) => a.includes('--ignore-scripts') && a.includes(' -- ')), `Missing --ignore-scripts or -- in npm args: ${npmActions.join(' ; ')}`)

      // 4. Registry publishes broken major 2.0.0 -> patch-minor auto-update SKIPS major!
      remoteLatest = '2.0.0'
      const autoRes2 = await lcDaemon.lifecycle.updateAll({ trigger: 'auto', respectAutoPolicy: true })
      assert.equal(autoRes2.applied.length, 0, 'patch-minor policy must skip major updates')

      // 5. Manual forced upgrade to broken 2.0.0 fails & instantly rolls back OFFLINE to 1.1.0!
      const installCountBeforeRollback = npmActions.length
      let caught = null
      try {
        await lcDaemon.lifecycle.updatePlugin('mockplug', { targetVersion: '2.0.0' })
      } catch (err) {
        caught = err
      }
      assert.ok(caught, 'Broken 2.0.0 upgrade should throw')
      assert.equal(caught.rolledBack, true, 'Failed upgrade must roll back automatically')
      assert.equal(npmActions.length, installCountBeforeRollback + 1, 'Rollback must reuse previous version slot offline without extra npm install')
      assert.equal(lcDaemon.pluginManager.getPlugin('mockplug').version, '1.1.0')
      assert.equal(lcDaemon.pluginManager.getPlugin('mockplug').status, 'active')
      assert.ok(lcDaemon.toolRegistry.get('mock_v2'), 'Rolled-back v1.1.0 tool must remain active')

      // 6. Uninstall npm plugin removes isolated version slot cleanly
      const uninst = await lcDaemon.lifecycle.uninstallPlugin('mockplug')
      assert.equal(uninst.removedFiles, true)
      assert.equal(lcDaemon.pluginManager.getPlugin('mockplug'), null)
    } finally {
      if (lcDaemon) await lcDaemon.stop()
      rmSync(lcHome, { recursive: true, force: true })
    }
  })

  await check('Security boundaries: 401 MCP, 403 DNS rebinding, 403 forged Bearer CSRF, 403/401 CSWSH WS', async () => {
    const unauth = await fetch(`${daemon.origin}/mcp`, { method: 'POST', body: '{}' })
    assert.equal(unauth.status, 401)

    const badHost = await rawHttpRequest(daemon.port, { hostHeader: 'evil.attacker.com', path: '/healthz' })
    assert.equal(badHost.status, 403)

    const exRes = await fetch(daemon.mintPanelUrl('plugins'), { redirect: 'manual' })
    const cookie = (exRes.headers.get('set-cookie') || '').split(';')[0]
    const forgedCsrf = await fetch(`${daemon.origin}/api/agent-pack/plugins/toggle`, {
      method: 'POST',
      headers: { cookie, authorization: 'Bearer wrong-token', 'content-type': 'application/json' },
      body: JSON.stringify({ pluginId: 'aihot', enabled: true }),
    })
    assert.equal(forgedCsrf.status, 403, 'Forged Bearer token must not bypass CSRF check')

    const crossWs = await rawUpgradeProbe(daemon.port, {
      path: '/api/plugins/cicd/log-ws?runId=x',
      originHeader: 'https://evil.example.com',
      cookieHeader: cookie,
    })
    assert.equal(crossWs.status, 403, `Expected 403 on cross-origin WS, got ${crossWs.status}`)

    const unauthWs = await rawUpgradeProbe(daemon.port, {
      path: '/api/plugins/cicd/log-ws?runId=x',
      originHeader: daemon.origin,
    })
    assert.equal(unauthWs.status, 401, `Expected 401 on unauthenticated WS, got ${unauthWs.status}`)
  })

  await check('EADDRINUSE port fallback binds a valid non-zero ephemeral port', async () => {
    const blocker = http.createServer((_req, res) => res.end('busy'))
    await new Promise((r) => blocker.listen(0, '127.0.0.1', r))
    const busyPort = blocker.address().port
    const fallbackHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-fb-'))
    let second = null
    try {
      second = await startDaemon({
        homeDir: fallbackHome,
        port: busyPort,
        plugins: ['aihot'],
        writeLock: false,
        persistConfig: false,
        autoUpdateScheduler: false,
      })
      assert.ok(second.port > 0 && second.port !== busyPort, `Expected valid fallback port, got ${second.port}`)
      const health = await fetch(`${second.origin}/healthz`)
      assert.equal(health.status, 200)
    } finally {
      if (second) await second.stop()
      await new Promise((r) => blocker.close(r))
      rmSync(fallbackHome, { recursive: true, force: true })
    }
  })

  await check('node:sqlite storage domain persists across restarts and handles undefined values', async () => {
    const dir = join(tempHome, 'storage-unit-test')
    const hub1 = createSqliteStorageHub(dir)
    const d1 = await hub1.open({ name: 'wxmp' })
    await d1.table('subscriptions').put('biz_1', { fakeid: 'biz_1', nickname: 'TestBiz' })
    await d1.table('subscriptions').put('biz_undef', undefined)
    await hub1.closeAll()

    const hub2 = createSqliteStorageHub(dir)
    const d2 = await hub2.open({ name: 'wxmp' })
    const rows = [...d2.table('subscriptions').entries()]
    assert.equal(rows.length, 2)
    assert.equal(rows[0][0], 'biz_1')
    assert.equal(rows[0][1].nickname, 'TestBiz')
    assert.equal(rows[1][1], null)
    await hub2.closeAll()
  })

  await check('stdio-bridge.mjs reuses running daemon cleanly over NDJSON stdio (zero stdout pollution)', async () => {
    const result = await runStdioBridgeTest({
      homeDir: tempHome,
      args: ['--plugins=aihot,remote', '--profile=core'],
      messages: [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', clientInfo: { name: 'claude-code', version: '1.0' } } },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'remote_hosts', arguments: {} } },
      ],
    })
    assert.equal(result.code, 0, `stdio-bridge exited with ${result.code}; stderr: ${result.stderr}`)
    assert.equal(result.replies.length, 3, `Expected 3 JSON-RPC replies, got ${result.replies.length}`)
    assert.equal(result.replies[0].result.serverInfo.name, '@hongmaple0820/dsh-agent-pack')
    const tools = result.replies[1].result.tools
    assert.equal(tools.length, 20, `Expected 5 aihot + 9 remote + 6 meta = 20, got ${tools.length}`)
    assert.equal(result.replies[2].result.isError, undefined)
  })

  await check('Standalone npm mode (outside monorepo) starts cleanly with 0 errors and full Store catalog', async () => {
    const emptyPkgRoot = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-empty-pkgs-'))
    const standaloneHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-standalone-'))
    let standalone = null
    try {
      standalone = await startDaemon({
        homeDir: standaloneHome,
        packagesRoot: emptyPkgRoot,
        port: 0,
        writeLock: false,
        autoUpdateScheduler: false,
      })
      const list = standalone.pluginManager.listPlugins()
      assert.equal(list.length, 0, `Expected 0 auto-errored plugins in standalone mode, got ${list.length}`)
      const catalog = standalone.lifecycle.getCatalog()
      assert.equal(catalog.length, 4)
      assert.ok(catalog.every((item) => item.installed === false && item.workspaceAvailable === false))
      assert.equal(standalone.getDaemonInfo().version, PACK_VERSION)
    } finally {
      if (standalone) await standalone.stop()
      rmSync(emptyPkgRoot, { recursive: true, force: true })
      rmSync(standaloneHome, { recursive: true, force: true })
    }
  })

  await check('Standalone single-package CLI (packages/dsh-remote/bin/mcp.mjs) auto-mounts and serves MCP over stdio', async () => {
    const remoteBin = join(ROOT, 'packages', 'dsh-remote', 'bin', 'mcp.mjs')
    const result = await new Promise((resolveCli, rejectCli) => {
      const child = spawn(process.execPath, [remoteBin, `--home=${tempHome}`, '--profile=core'], {
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      let stdout = ''
      let stderr = ''
      let settled = false
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true
          try { child.kill() } catch { /* ignore */ }
          rejectCli(new Error(`dsh-remote bin timed out; stderr=${stderr}`))
        }
      }, 15_000)
      child.stdout.on('data', (c) => { stdout += c.toString('utf8') })
      child.stderr.on('data', (c) => { stderr += c.toString('utf8') })
      child.on('error', (err) => { if (!settled) { settled = true; clearTimeout(timer); rejectCli(err) } })
      child.on('close', (code) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        try {
          const replies = stdout.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l))
          resolveCli({ code, replies, stderr })
        } catch (err) {
          rejectCli(new Error(`Invalid JSON on dsh-remote CLI stdout: ${err.message}; raw=${stdout}; stderr=${stderr}`))
        }
      })
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }) + '\n')
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n')
      child.stdin.end()
    })
    assert.equal(result.code, 0, `dsh-remote bin exited ${result.code}; stderr: ${result.stderr}`)
    assert.equal(result.replies.length, 2)
    const tools = result.replies[1].result.tools
    assert.equal(tools.length, 15, `Expected 9 remote core + 6 meta = 15 tools, got ${tools.length}`)
  })

  await check('Offline React 18 vendor assets served locally with matching SRI + Workbench ErrorBoundary & heartbeat', async () => {
    const { createHash } = await import('node:crypto')
    const htmlRes = await fetch(`${daemon.origin}/`)
    assert.equal(htmlRes.status, 200)
    const html = await htmlRes.text()
    const reactSriMatch = /REACT_SRI\s*=\s*'([^']+)'/.exec(html)
    const domSriMatch = /REACT_DOM_SRI\s*=\s*'([^']+)'/.exec(html)
    assert.ok(reactSriMatch && domSriMatch, 'index.html must declare REACT_SRI and REACT_DOM_SRI')

    for (const [path, expectedSri] of [
      ['/shell/vendor/react.production.min.js', reactSriMatch[1]],
      ['/shell/vendor/react-dom.production.min.js', domSriMatch[1]],
    ]) {
      const res = await fetch(`${daemon.origin}${path}`)
      assert.equal(res.status, 200, `Offline vendor ${path} must return 200`)
      const buf = Buffer.from(await res.arrayBuffer())
      assert.ok(buf.length > 5000, `Vendor ${path} unexpectedly small (${buf.length} bytes)`)
      const actualSri = 'sha384-' + createHash('sha384').update(buf).digest('base64')
      assert.equal(actualSri, expectedSri, `SRI mismatch for ${path}: index.html=${expectedSri}, disk=${actualSri}`)
    }

    const shellRes = await fetch(`${daemon.origin}/shell/shell.js`)
    assert.equal(shellRes.status, 200)
    const shellCode = await shellRes.text()
    assert.doesNotThrow(() => new Function(shellCode), 'shell.js must be syntactically valid JS')
    assert.ok(shellCode.includes('class PluginErrorBoundary'), 'shell.js must wrap plugin panels in PluginErrorBoundary')
    assert.ok(shellCode.includes('function CommandPalette'), 'shell.js must provide Cmd/Ctrl+K CommandPalette')
    assert.ok(shellCode.includes('/api/agent-pack/doctor'), 'shell.js must integrate Health & Doctor center')
    assert.ok(shellCode.includes('/api/agent-pack/hosts/connect'), 'shell.js must integrate 1-click 10-host connector')
    assert.ok(shellCode.includes('/api/agent-pack/bootstrap'), 'shell.js must integrate core plugin onboarding bootstrap')
    assert.ok(shellCode.includes('/api/agent-pack/circuit/reset'), 'shell.js must integrate circuit breaker reset')
    assert.ok(shellCode.includes('missingDependencies'), 'shell.js must render missing dependency banner')
    assert.ok(shellCode.includes('npx -y @hongmaple0820/dsh-agent-pack open'), 'shell.js auth hint must use portable npx command')
    assert.ok(!shellCode.includes('node packages/dsh-agent-pack/bin/daemon.mjs open'), 'shell.js must not hardcode monorepo path')
    assert.ok(shellCode.includes('function BootScreen'), 'shell.js must render a boot splash')
    assert.ok(shellCode.includes('const BOOT_MIN_MS = 5200'), 'boot splash must honour the 5s minimum')
    assert.ok(shellCode.includes('function PanelGate'), 'shell.js must transition plugin panels through a skeleton gate')
    assert.ok(shellCode.includes('__DSH_BOOT_STARTED_AT__'), 'boot clock must be shared with the static splash')
    assert.ok(html.includes('id="bootSplash"'), 'index.html must paint a static boot splash before React')
    assert.ok(html.includes('id="bootSkip"'), 'boot splash must expose a skip control')

    // Verify 100% zh/en I18N key parity in shell.js
    const i18nStart = shellCode.indexOf('const I18N = {')
    const i18nEnd = shellCode.indexOf('function parsePanelFromHash', i18nStart)
    assert.ok(i18nStart > 0 && i18nEnd > i18nStart, 'Expected I18N block in shell.js')
    const I18N = new Function(`${shellCode.slice(i18nStart, i18nEnd)}; return I18N;`)()
    assert.deepEqual(Object.keys(I18N.zh).sort(), Object.keys(I18N.en).sort(), 'shell.js I18N.zh and I18N.en keys must match 100%')

    const cssRes = await fetch(`${daemon.origin}/shell/shell.css`)
    assert.equal(cssRes.status, 200)
    const cssText = await cssRes.text()
    for (const cls of ['.ap-cmdk', '.ap-dep-banner', '.ap-onboarding', '.ap-host-grid', '.ap-doctor-row', '.ap-boot', '.ap-sk', '.ap-panel-cover']) {
      assert.ok(cssText.includes(cls), `shell.css missing ${cls}`)
    }
  })

  await check('Persistent plugin dataDir survives remote host creation & reload, and purgeData cleans it cleanly', async () => {
    const prevEnv = process.env.DSH_REMOTE_HOSTS
    delete process.env.DSH_REMOTE_HOSTS
    try {
      const remoteDataDir = join(tempHome, 'data', 'plugins', 'remote')
      const saveRes = await fetch(
        `${daemon.origin}/api/plugins/remote/host-save?alias=phase0-box&host=10.99.0.1&port=22&user=ops&auth=none`,
        {
          headers: {
            authorization: `Bearer ${daemon.token}`,
            'x-dsh-remote-exec': '1',
          },
        },
      )
      assert.equal(saveRes.status, 200, `First-time host-save must succeed (not 409), got ${saveRes.status}`)
      const savedBody = await saveRes.json()
      assert.equal(savedBody.path, join(remoteDataDir, 'hosts.json'))
      assert.ok(existsSync(join(remoteDataDir, 'hosts.json')), 'hosts.json must be stored in persistent plugin dataDir')

      // Reload plugin and verify hosts survive cleanly outside package dir
      await daemon.pluginManager.reloadPlugin('remote')
      const listRes = await fetch(`${daemon.origin}/api/plugins/remote/hosts`, {
        headers: { authorization: `Bearer ${daemon.token}` },
      })
      assert.equal(listRes.status, 200)
      const listBody = await listRes.json()
      assert.ok(listBody.hosts.some((h) => h.alias === 'phase0-box'), 'Saved host must persist across plugin reload')

      // Verify cicd and wxmp also received isolated dataDir under tempHome/data/plugins/<id>
      const plugins = daemon.pluginManager.listPlugins()
      for (const pid of ['remote', 'wxmp', 'cicd']) {
        const meta = plugins.find((p) => p.id === pid)
        assert.equal(meta?.dataDir, join(tempHome, 'data', 'plugins', pid))
      }

      // Verify uninstall --purge-data removes data/plugins/<id> for an isolated test plugin
      const purgeSrc = join(tempHome, 'purge-data-plugin')
      writeFakePlugin(purgeSrc, { name: 'purge-data-test', version: '1.0.0', toolName: 'purge_data_ping' })
      await daemon.lifecycle.installPlugin({ source: 'local', id: 'purge-data-test', path: purgeSrc })
      const purgeDir = join(tempHome, 'data', 'plugins', 'purge-data-test')
      writeFileSync(join(purgeDir, 'state.json'), '{"ok":true}', 'utf8')
      assert.ok(existsSync(join(purgeDir, 'state.json')))
      const unRes = await daemon.lifecycle.uninstallPlugin('purge-data-test', { purgeData: true })
      assert.equal(unRes.purgedData, true)
      assert.equal(existsSync(purgeDir), false, 'uninstall --purge-data must remove persistent plugin dataDir')
    } finally {
      if (prevEnv === undefined) delete process.env.DSH_REMOTE_HOSTS
      else process.env.DSH_REMOTE_HOSTS = prevEnv
    }
  })

  await check('MCP Streamable HTTP SSE pushes live list_changed notifications + plugin circuit breaker trips & resets', async () => {
    const received = []
    let sseReq = null
    await new Promise((resolveReady, rejectReady) => {
      const timer = setTimeout(() => rejectReady(new Error('SSE stream connect timed out')), 5000)
      sseReq = http.request(
        {
          host: '127.0.0.1',
          port: daemon.port,
          path: '/mcp',
          method: 'GET',
          headers: {
            accept: 'text/event-stream',
            authorization: `Bearer ${daemon.token}`,
          },
          agent: false,
        },
        (res) => {
          if (res.statusCode !== 200) {
            clearTimeout(timer)
            rejectReady(new Error(`SSE GET /mcp returned ${res.statusCode}`))
            return
          }
          let buf = ''
          res.on('data', (chunk) => {
            buf += chunk.toString('utf8')
            if (buf.includes(': connected')) {
              clearTimeout(timer)
              resolveReady()
            }
            let idx
            while ((idx = buf.indexOf('\n\n')) >= 0) {
              const block = buf.slice(0, idx)
              buf = buf.slice(idx + 2)
              for (const line of block.split(/\r?\n/)) {
                if (line.startsWith('data:')) {
                  try { received.push(JSON.parse(line.slice(5).trim())) } catch { /* ignore */ }
                }
              }
            }
          })
        },
      )
      sseReq.on('error', (err) => {
        clearTimeout(timer)
        rejectReady(err)
      })
      sseReq.end()
    })

    try {
      await daemon.pluginManager.setToolProfile('aihot', 'full')
      await daemon.pluginManager.setToolProfile('aihot', 'core')
      const deadline = Date.now() + 3000
      while (Date.now() < deadline && !received.some((m) => m.method === 'notifications/tools/list_changed')) {
        await new Promise((r) => setTimeout(r, 30))
      }
      assert.ok(received.some((m) => m.method === 'notifications/tools/list_changed'), 'Expected live tools/list_changed over SSE')
      assert.ok(received.some((m) => m.method === 'notifications/resources/list_changed'), 'Expected live resources/list_changed over SSE')
    } finally {
      if (sseReq) sseReq.destroy()
    }

    // Circuit breaker test: 5 consecutive failures open the circuit, reset endpoint clears it.
    const flakyDir = join(tempHome, 'flaky-circuit-plugin')
    mkdirSync(flakyDir, { recursive: true })
    writeFileSync(join(flakyDir, 'package.json'), JSON.stringify({ name: 'flaky-circuit-plugin', version: '1.0.0', type: 'module' }))
    writeFileSync(
      join(flakyDir, 'index.js'),
      `export function apply(ctx) {
  ctx.tools.register({
    name: 'flaky_boom',
    description: 'Always fails to test circuit breaker isolation',
    parameters: { type: 'object', properties: {} },
    output: { schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: String(v) }] },
    async execute() { throw new Error('simulated upstream meltdown') },
  })
}\n`,
    )
    await daemon.lifecycle.installPlugin({ source: 'local', id: 'flaky-test', path: flakyDir })
    try {
      for (let i = 0; i < 5; i++) {
        const failCall = await mcpPost(daemon.origin, '/mcp', daemon.token, {
          jsonrpc: '2.0',
          id: 500 + i,
          method: 'tools/call',
          params: { name: 'flaky_boom', arguments: {} },
        })
        assert.equal(failCall.body.result.isError, true)
        assert.match(failCall.body.result.content[0].text, /simulated upstream meltdown/)
      }
      const tripped = await mcpPost(daemon.origin, '/mcp', daemon.token, {
        jsonrpc: '2.0',
        id: 506,
        method: 'tools/call',
        params: { name: 'flaky_boom', arguments: {} },
      })
      assert.equal(tripped.body.result.isError, true)
      assert.match(tripped.body.result.content[0].text, /Circuit breaker open/)
      assert.equal(daemon.mcpHub.getCircuitState('flaky-test').open, true)

      const resetRes = await fetch(`${daemon.origin}/api/agent-pack/circuit/reset`, {
        method: 'POST',
        headers: { authorization: `Bearer ${daemon.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ pluginId: 'flaky-test' }),
      })
      assert.equal(resetRes.status, 200)
      assert.equal(daemon.mcpHub.getCircuitState('flaky-test').open, false)
    } finally {
      await daemon.lifecycle.uninstallPlugin('flaky-test')
    }
  })

  await check('stdio-bridge forwards live SSE notifications and self-heals session across daemon restarts', async () => {
    const healHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-heal-'))
    let d1 = null
    let d2 = null
    let child = null
    try {
      d1 = await startDaemon({
        homeDir: healHome,
        port: 0,
        writeLock: true,
        autoUpdateScheduler: false,
        plugins: ['aihot'],
      })

      child = spawn(process.execPath, [BRIDGE_BIN, `--home=${healHome}`, '--plugins=aihot', '--profile=core'], {
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      const messages = []
      let stdoutBuf = ''
      let stderr = ''
      child.stdout.on('data', (chunk) => {
        stdoutBuf += chunk.toString('utf8')
        let nl
        while ((nl = stdoutBuf.indexOf('\n')) >= 0) {
          const line = stdoutBuf.slice(0, nl).trim()
          stdoutBuf = stdoutBuf.slice(nl + 1)
          if (line) messages.push(JSON.parse(line))
        }
      })
      child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8') })

      const waitFor = async (pred, label, ms = 8000) => {
        const end = Date.now() + ms
        while (Date.now() < end) {
          const hit = messages.find(pred)
          if (hit) return hit
          await new Promise((r) => setTimeout(r, 30))
        }
        throw new Error(`Timed out waiting for ${label}; got=${JSON.stringify(messages)}; stderr=${stderr}`)
      }

      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }) + '\n')
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
      await waitFor((m) => m.id === 1, 'initial initialize reply')

      // Allow SSE stream to attach, then toggle toolProfile and assert live list_changed arrives on bridge stdout
      await new Promise((r) => setTimeout(r, 150))
      await d1.pluginManager.setToolProfile('aihot', 'full')
      await waitFor((m) => m.method === 'notifications/tools/list_changed', 'SSE tools/list_changed over stdio')

      // Stop daemon 1 and start daemon 2 (new port, new token, empty session map) in same homeDir
      await d1.stop()
      d1 = null
      d2 = await startDaemon({
        homeDir: healHome,
        port: 0,
        writeLock: true,
        autoUpdateScheduler: false,
        plugins: ['aihot'],
      })

      // Same stdio-bridge process must transparently re-probe lock, replay initialize, and serve tools/list
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n')
      const listAfterRestart = await waitFor((m) => m.id === 2, 'post-restart tools/list reply')
      assert.ok(Array.isArray(listAfterRestart.result?.tools) && listAfterRestart.result.tools.length >= 9)

      child.stdin.end()
      await new Promise((r) => child.once('close', r))
      child = null
    } finally {
      if (child) { try { child.kill() } catch { /* ignore */ } }
      if (d1) await d1.stop()
      if (d2) await d2.stop()
      rmSync(healHome, { recursive: true, force: true })
    }
  })

  await check('npx source lifecycle upgrades into npm version slots + bootstrapCorePlugins installs all 4 core plugins standalone', async () => {
    const emptyPkgRoot = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-boot-pkgs-'))
    const bootHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-boot-home-'))
    const npxCacheDir = join(bootHome, '_npx', 'ephemeral-sample')
    writeFakePlugin(npxCacheDir, { name: '@test/dsh-npxdemo', version: '1.0.0', toolName: 'npxdemo_ping' })

    const fakeNpmRunner = async ({ cwd, args }) => {
      const spec = args[args.length - 1]
      const atIdx = spec.lastIndexOf('@')
      const pkgName = atIdx > 0 ? spec.slice(0, atIdx) : spec
      const verRaw = atIdx > 0 ? spec.slice(atIdx + 1) : 'latest'
      const ver = verRaw === 'latest' ? '1.1.0' : verRaw
      const targetDir = join(cwd, 'node_modules', ...pkgName.split('/'))
      const slug = pkgName.split('/').pop().replace(/^dsh-/, '')
      writeFakePlugin(targetDir, { name: pkgName, version: ver, toolName: `${slug}_boot_ping` })
      return { code: 0, stdout: 'installed', stderr: '' }
    }
    const fakeFetch = async (url) => {
      if (String(url).includes('dsh-npxdemo')) {
        return new Response(JSON.stringify({ version: '1.1.0' }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      return new Response(JSON.stringify({ version: '1.1.0' }), { status: 200, headers: { 'content-type': 'application/json' } })
    }

    let bootDaemon = null
    try {
      bootDaemon = await startDaemon({
        homeDir: bootHome,
        packagesRoot: emptyPkgRoot,
        port: 0,
        writeLock: false,
        autoUpdateScheduler: false,
        npmRunner: fakeNpmRunner,
        fetchImpl: fakeFetch,
      })
      assert.equal(bootDaemon.pluginManager.listPlugins().length, 0)

      // 1. Bootstrap all 4 core plugins via HTTP endpoint
      const bootRes = await fetch(`${bootDaemon.origin}/api/agent-pack/bootstrap`, {
        method: 'POST',
        headers: { authorization: `Bearer ${bootDaemon.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ toolProfile: 'core' }),
      })
      assert.equal(bootRes.status, 200)
      const bootBody = await bootRes.json()
      assert.equal(bootBody.ok, true)
      assert.equal(bootBody.installed.length, 4)
      assert.equal(bootDaemon.pluginManager.listPlugins().length, 4)

      // 2. Mount an npx package -> checkUpdates sees 1.1.0 -> updatePlugin migrates it into isolated npm slot
      const installedNpx = await bootDaemon.lifecycle.installPlugin({
        source: 'npx',
        id: 'npxdemo',
        path: npxCacheDir,
        packageName: '@test/dsh-npxdemo',
      })
      assert.equal(installedNpx.sourceType, 'npx')
      assert.equal(installedNpx.version, '1.0.0')

      const checked = await bootDaemon.lifecycle.checkUpdates()
      assert.equal(checked.updates.npxdemo?.hasUpdate, true, 'npx-mounted plugin must participate in checkUpdates')
      assert.equal(checked.updates.npxdemo?.latestVersion, '1.1.0')

      const upgraded = await bootDaemon.lifecycle.updatePlugin('npxdemo', { targetVersion: '1.1.0' })
      assert.equal(upgraded.updated, true)
      assert.equal(upgraded.toVersion, '1.1.0')
      assert.equal(upgraded.plugin.sourceType, 'npm', 'Upgraded npx plugin must transition to persistent npm version slot')
    } finally {
      if (bootDaemon) await bootDaemon.stop()
      rmSync(emptyPkgRoot, { recursive: true, force: true })
      rmSync(bootHome, { recursive: true, force: true })
    }
  })

  await check('Multi-Agent host-connector (5 native plugin platforms + WorkBuddy/MCP connectors, local-first) + doctor --fix self-healing', async () => {
    const fakeUserHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-hosts-'))
    const xdgDir = join(fakeUserHome, '.config')
    const docHome = mkdtempSync(join(tmpdir(), 'dsh-agent-pack-doc-'))
    try {
      // Seed detected host directories & pre-existing configs to verify preservation + backup
      mkdirSync(join(fakeUserHome, '.claude'), { recursive: true })
      writeFileSync(join(fakeUserHome, '.claude', 'settings.json'), JSON.stringify({ theme: 'dark', enabledPlugins: { 'keep@official': true } }, null, 2))
      writeFileSync(join(fakeUserHome, '.claude.json'), JSON.stringify({ theme: 'dark', mcpServers: { existing: { command: 'echo' } } }, null, 2))
      mkdirSync(join(fakeUserHome, '.cursor'), { recursive: true })
      mkdirSync(join(fakeUserHome, '.codex'), { recursive: true })
      writeFileSync(join(fakeUserHome, '.codex', 'config.toml'), 'model = "o3"\n\n[mcp_servers.other]\ncommand = "node"\nargs = ["x.js"]\n', 'utf8')
      mkdirSync(join(fakeUserHome, '.zcode'), { recursive: true })
      writeFileSync(join(fakeUserHome, '.zcode', 'mcp.json'), JSON.stringify({ mcpServers: { memloom: { command: 'node', args: ['m.mjs'] } } }, null, 2))
      mkdirSync(join(fakeUserHome, '.gemini', 'antigravity'), { recursive: true })
      mkdirSync(join(fakeUserHome, '.dsh'), { recursive: true })
      writeFileSync(join(fakeUserHome, '.dsh', 'cordis.patch.yml'), "- insert:\n    - id: rea-mcp\n      name: '@deepseek-ai/dsh-mcp-client'\n", 'utf8')
      mkdirSync(join(fakeUserHome, '.workbuddy'), { recursive: true })
      writeFileSync(join(fakeUserHome, '.workbuddy', 'mcp.json'), JSON.stringify({ mcpServers: { existingWb: { type: 'stdio', command: 'echo', args: ['keep'] } } }, null, 2))
      mkdirSync(join(xdgDir, 'opencode'), { recursive: true })
      writeFileSync(join(xdgDir, 'opencode', 'opencode.json'), JSON.stringify({ theme: 'system' }, null, 2))

      const env = { XDG_CONFIG_HOME: xdgDir }
      const detected = detectAgentHosts({ userHome: fakeUserHome, platform: 'linux', env })
      assert.equal(detected.length, 14)
      assert.equal(detected.filter((h) => h.kind === 'native-plugin').length, 8)
      assert.equal(detected.find((h) => h.id === 'workbuddy')?.kind, 'mcp-connector')
      assert.ok(detected.filter((h) => h.detected).length >= 8)

      // Local-first default (mode omitted -> resolves to 'local' using repo stdio-bridge & local DSH packages)
      const conn = connectAgentHosts({
        targets: ['auto'],
        userHome: fakeUserHome,
        platform: 'linux',
        env,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(conn.ok, true)
      assert.equal(conn.mode, 'local')
      assert.ok(conn.connected.length >= 8)

      // 1. Claude Code native plugin (cache + installed_plugins.json + known_marketplaces.json + settings.json enabledPlugins)
      const claudeInstalled = JSON.parse(readFileSync(join(fakeUserHome, '.claude', 'plugins', 'installed_plugins.json'), 'utf8'))
      const claudeEntry = claudeInstalled.plugins['dsh-pack-all@dsh-plugin-pack'][0]
      assert.ok(existsSync(join(claudeEntry.installPath, '.claude-plugin', 'plugin.json')))
      const claudeMcp = JSON.parse(readFileSync(join(claudeEntry.installPath, '.mcp.json'), 'utf8'))
      assert.equal(claudeMcp.mcpServers['dsh-pack-all'].command, process.execPath)
      assert.ok(claudeMcp.mcpServers['dsh-pack-all'].args[0].endsWith('stdio-bridge.mjs'))
      const claudeSettings = JSON.parse(readFileSync(join(fakeUserHome, '.claude', 'settings.json'), 'utf8'))
      assert.equal(claudeSettings.enabledPlugins['dsh-pack-all@dsh-plugin-pack'], true)
      assert.equal(claudeSettings.enabledPlugins['keep@official'], true)

      // 2. Codex native plugin + skills + TOML preservation
      const codexToml = readFileSync(join(fakeUserHome, '.codex', 'config.toml'), 'utf8')
      assert.ok(codexToml.includes('model = "o3"'))
      assert.ok(codexToml.includes('[mcp_servers.other]'))
      assert.ok(codexToml.includes('[mcp_servers.dsh-pack-all]'))
      assert.ok(existsSync(join(fakeUserHome, '.codex', 'plugins', 'dsh-pack-all', '.codex-plugin', 'plugin.json')))
      assert.ok(existsSync(join(fakeUserHome, '.codex', 'skills', 'dsh-remote', 'SKILL.md')))

      // 3. ZCode native plugin + manifest + mcp.json preservation
      assert.ok(existsSync(join(fakeUserHome, '.zcode', 'plugins', 'dsh-pack-all', '.zcode-plugin', 'plugin.json')))
      const zcodeMcp = JSON.parse(readFileSync(join(fakeUserHome, '.zcode', 'mcp.json'), 'utf8'))
      assert.ok(zcodeMcp.mcpServers.memloom)
      assert.equal(zcodeMcp.mcpServers['dsh-pack-all'].command, process.execPath)

      // 4. Antigravity native plugin + global_skills + mcp_config.json
      assert.ok(existsSync(join(fakeUserHome, '.gemini', 'antigravity', 'plugins', 'dsh-pack-all', '.antigravity-plugin', 'plugin.json')))
      assert.ok(existsSync(join(fakeUserHome, '.gemini', 'antigravity', 'global_skills', 'dsh-aihot', 'SKILL.md')))

      // 5. DSH native Cordis plugin expansion (dsh-pack-all -> 4 local package paths) + existing rea-mcp preserved
      const dshPatch = readFileSync(join(fakeUserHome, '.dsh', 'cordis.patch.yml'), 'utf8')
      assert.ok(dshPatch.includes('id: rea-mcp'))
      assert.ok(dshPatch.includes('id: dsh-remote'))
      assert.ok(dshPatch.includes('id: dsh-aihot'))
      assert.ok(dshPatch.includes('packages/dsh-remote'))
      assert.ok(existsSync(join(fakeUserHome, '.dsh', 'local-bundles', 'dsh-pack-all', 'plugin.json')))

      // 6. WorkBuddy MCP connector (type: 'stdio' + local stdio-bridge + existing server preserved)
      const wbMcp = JSON.parse(readFileSync(join(fakeUserHome, '.workbuddy', 'mcp.json'), 'utf8'))
      assert.ok(wbMcp.mcpServers.existingWb)
      assert.equal(wbMcp.mcpServers['dsh-pack-all'].type, 'stdio')
      assert.equal(wbMcp.mcpServers['dsh-pack-all'].command, process.execPath)

      // 7. OpenCode native ESM plugin + MCP entry (local-first)
      const opencodeCfg = JSON.parse(readFileSync(join(xdgDir, 'opencode', 'opencode.json'), 'utf8'))
      assert.equal(opencodeCfg.mcp['dsh-pack-all'].type, 'local')
      assert.equal(opencodeCfg.mcp['dsh-pack-all'].command[0], process.execPath)
      assert.ok(Array.isArray(opencodeCfg.plugin) && opencodeCfg.plugin.some((p) => p.includes('dsh-pack-all')))
      assert.ok(existsSync(join(xdgDir, 'opencode', 'plugins', 'dsh-pack-all', 'index.mjs')))

      // Single-bundle native install & uninstall across Claude Code, Codex, ZCode, Antigravity, DSH + WorkBuddy
      const singleConn = connectAgentHosts({
        targets: ['claude-code', 'codex', 'zcode', 'antigravity', 'dsh', 'workbuddy'],
        bundle: 'dsh-remote',
        userHome: fakeUserHome,
        platform: 'linux',
        env,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(singleConn.ok, true)
      assert.ok(existsSync(join(fakeUserHome, '.gemini', 'antigravity', 'plugins', 'dsh-remote', 'plugin.json')))
      assert.ok(existsSync(join(fakeUserHome, '.zcode', 'plugins', 'dsh-remote', 'plugin.json')))
      assert.ok(existsSync(join(fakeUserHome, '.dsh', 'local-bundles', 'dsh-remote', 'plugin.json')))
      assert.equal(JSON.parse(readFileSync(join(fakeUserHome, '.workbuddy', 'mcp.json'), 'utf8')).mcpServers['dsh-remote'].type, 'stdio')

      // Explicit portable mode uses npx + npm package name
      const portableConn = connectAgentHosts({
        targets: ['workbuddy', 'dsh'],
        bundle: 'dsh-aihot',
        mode: 'portable',
        userHome: fakeUserHome,
        platform: 'linux',
        env,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(portableConn.ok, true)
      assert.equal(portableConn.mode, 'portable')
      assert.equal(JSON.parse(readFileSync(join(fakeUserHome, '.workbuddy', 'mcp.json'), 'utf8')).mcpServers['dsh-aihot'].command, 'npx')
      assert.ok(readFileSync(join(fakeUserHome, '.dsh', 'cordis.patch.yml'), 'utf8').includes("'@hongmaple0820/dsh-aihot'"))

      // Uninstall single bundles while keeping dsh-pack-all intact
      const singleDisc = disconnectAgentHosts({
        targets: ['claude-code', 'codex', 'zcode', 'antigravity', 'dsh', 'workbuddy'],
        bundle: 'dsh-remote',
        userHome: fakeUserHome,
        platform: 'linux',
        env,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(singleDisc.ok, true)
      assert.equal(existsSync(join(fakeUserHome, '.dsh', 'local-bundles', 'dsh-remote')), false)
      assert.ok(existsSync(join(fakeUserHome, '.codex', 'skills', 'dsh-remote', 'SKILL.md')), 'Shared skill from remaining dsh-pack-all must stay')
      disconnectAgentHosts({
        targets: ['workbuddy', 'dsh'],
        bundle: 'dsh-aihot',
        userHome: fakeUserHome,
        platform: 'linux',
        env,
        packagesRoot: join(ROOT, 'packages'),
      })

      // Disconnect all dsh-pack-all and confirm pre-existing settings remain untouched
      const disc = disconnectAgentHosts({
        targets: ['all'],
        userHome: fakeUserHome,
        platform: 'linux',
        env,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(disc.ok, true)
      assert.equal(JSON.parse(readFileSync(join(fakeUserHome, '.claude', 'plugins', 'installed_plugins.json'), 'utf8')).plugins['dsh-pack-all@dsh-plugin-pack'], undefined)
      assert.equal(JSON.parse(readFileSync(join(fakeUserHome, '.claude', 'settings.json'), 'utf8')).enabledPlugins['dsh-pack-all@dsh-plugin-pack'], undefined)
      assert.equal(JSON.parse(readFileSync(join(fakeUserHome, '.claude', 'settings.json'), 'utf8')).enabledPlugins['keep@official'], true)
      const codexAfter = readFileSync(join(fakeUserHome, '.codex', 'config.toml'), 'utf8')
      assert.ok(!codexAfter.includes('[mcp_servers.dsh-pack-all]'))
      assert.ok(codexAfter.includes('[mcp_servers.other]'))
      const dshAfter = readFileSync(join(fakeUserHome, '.dsh', 'cordis.patch.yml'), 'utf8')
      assert.ok(dshAfter.includes('id: rea-mcp'))
      assert.ok(!dshAfter.includes('id: dsh-remote'))
      const wbAfter = JSON.parse(readFileSync(join(fakeUserHome, '.workbuddy', 'mcp.json'), 'utf8'))
      assert.ok(wbAfter.mcpServers.existingWb)
      assert.equal(wbAfter.mcpServers['dsh-pack-all'], undefined)

      // Doctor --fix: plant stale locks, dead plugin path, and unmigrated legacy hosts.json
      const legacyRemoteDir = join(docHome, 'legacy-remote-dir')
      mkdirSync(legacyRemoteDir, { recursive: true })
      writeFileSync(join(legacyRemoteDir, 'hosts.json'), JSON.stringify({ hosts: { legacy1: { host: '10.0.0.8' } } }))
      writeFileSync(join(docHome, 'daemon.lock'), JSON.stringify({ pid: 999999, port: 47320, token: 'dead' }))
      writeFileSync(join(docHome, 'daemon.starting'), JSON.stringify({ pid: 999999, ts: 0 }))
      writeFileSync(join(docHome, 'plugins.json'), JSON.stringify({
        plugins: [
          { id: 'remote', path: legacyRemoteDir, sourceType: 'local', enabled: true },
          { id: 'ghost', path: join(docHome, 'missing-dir-gone'), sourceType: 'npx', enabled: true },
        ],
      }))

      const fixedReport = await runDoctor({ homeDir: docHome, fix: true, userHome: fakeUserHome, platform: 'linux', env })
      assert.equal(fixedReport.ok, true)
      assert.ok(fixedReport.summary.fixed >= 2, `Expected doctor --fix to repair stale locks & legacy data, got ${JSON.stringify(fixedReport.summary)}`)
      assert.equal(existsSync(join(docHome, 'daemon.lock')), false)
      assert.equal(existsSync(join(docHome, 'daemon.starting')), false)
      assert.ok(existsSync(join(docHome, 'data', 'plugins', 'remote', 'hosts.json')), 'doctor --fix must migrate legacy hosts.json')
      const cleanedCfg = JSON.parse(readFileSync(join(docHome, 'plugins.json'), 'utf8'))
      assert.equal(cleanedCfg.plugins.some((p) => p.id === 'ghost'), false, 'doctor --fix must prune dead plugin paths')

      // HTTP /api/agent-pack/doctor endpoint also works
      const apiDoc = await fetch(`${daemon.origin}/api/agent-pack/doctor`, {
        headers: { authorization: `Bearer ${daemon.token}` },
      })
      assert.equal(apiDoc.status, 200)
      const apiDocBody = await apiDoc.json()
      assert.equal(apiDocBody.ok, true)
      assert.ok(Array.isArray(apiDocBody.checks) && apiDocBody.checks.length >= 6)
    } finally {
      rmSync(fakeUserHome, { recursive: true, force: true })
      rmSync(docHome, { recursive: true, force: true })
    }
  })

  await check('doctor host-backups: Orca manifest tracking, directory guard, and non-masked --fix failures', async () => {
    const fakeHome = mkdtempSync(join(tmpdir(), 'dsh-pack-orca-doc-home-'))
    const docHome = mkdtempSync(join(tmpdir(), 'dsh-pack-orca-doc-data-'))
    const env = { XDG_CONFIG_HOME: join(fakeHome, '.config') }
    try {
      const orcaPluginsDir = join(fakeHome, '.orca', 'plugins')
      mkdirSync(orcaPluginsDir, { recursive: true })
      assert.equal(backupFileIfExists(orcaPluginsDir), null, 'backupFileIfExists must return null for directory paths')

      const conn = connectAgentHosts({
        targets: ['orca'],
        bundle: 'dsh-pack-all',
        userHome: fakeHome,
        platform: 'linux',
        env,
        homeDir: docHome,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(conn.ok, true, `connectAgentHosts(orca) failed: ${JSON.stringify(conn.errors)}`)

      const bundleDir = join(orcaPluginsDir, 'dsh-pack-all')
      const manifestPath = join(bundleDir, 'orca-plugin.json')
      assert.ok(existsSync(manifestPath))
      for (const name of readdirSync(bundleDir)) {
        if (name.startsWith('orca-plugin.json.dsh-backup.')) {
          rmSync(join(bundleDir, name), { force: true })
        }
      }

      const warnReport = await runDoctor({ homeDir: docHome, fix: false, userHome: fakeHome, platform: 'linux', env })
      const warnCheck = warnReport.checks.find((c) => c.id === 'host-backups')
      assert.ok(warnCheck)
      assert.equal(warnCheck.status, 'warn')
      assert.match(warnCheck.detail, /\(1\): .*orca-plugin\.json$/)
      assert.equal(warnCheck.detail.includes(`${orcaPluginsDir},`), false)

      const unfixedCheck = checkHostBackups({
        userHome: fakeHome,
        platform: 'linux',
        env,
        fix: true,
        hosts: warnReport.hosts,
        backupFn: () => {
          throw new Error('EACCES')
        },
      })
      assert.equal(unfixedCheck.status, 'warn', 'doctor --fix must not mask unfixable host-backups as ok')
      assert.equal(unfixedCheck.fixable, true)
      assert.equal(unfixedCheck.fixed, false)

      const fixedReport = await runDoctor({ homeDir: docHome, fix: true, userHome: fakeHome, platform: 'linux', env })
      const fixedCheck = fixedReport.checks.find((c) => c.id === 'host-backups')
      assert.ok(fixedCheck)
      assert.equal(fixedCheck.status, 'ok')
      assert.equal(fixedCheck.fixed, true)
      const createdBackups = readdirSync(bundleDir).filter((n) => n.startsWith('orca-plugin.json.dsh-backup.'))
      assert.ok(createdBackups.length >= 1, 'doctor --fix must create sibling orca-plugin.json.dsh-backup.* file')

      const postReport = await runDoctor({ homeDir: docHome, fix: false, userHome: fakeHome, platform: 'linux', env })
      const postCheck = postReport.checks.find((c) => c.id === 'host-backups')
      assert.ok(postCheck)
      assert.equal(postCheck.status, 'ok')
      assert.equal(postCheck.fixed, false)
    } finally {
      rmSync(fakeHome, { recursive: true, force: true })
      rmSync(docHome, { recursive: true, force: true })
    }
  })

  await check('Stage 1 & 2 platform-lifecycle: Magpie/Orca v2/OpenCode/DSH desktop profile + SHA-256 drift healing + safe full-uninstall preserving data', async () => {
    const fakeHome = mkdtempSync(join(tmpdir(), 'dsh-pack-s12-home-'))
    const fakeXdg = join(fakeHome, '.config')
    const fakePackHome = mkdtempSync(join(tmpdir(), 'dsh-pack-s12-data-'))
    const env = { XDG_CONFIG_HOME: fakeXdg }
    try {
      // Seed Magpie, Orca, OpenCode, WorkBuddy, and a real DSH desktop profile with pre-existing third-party bundles
      mkdirSync(join(fakeHome, '.config', 'magpie'), { recursive: true })
      writeFileSync(join(fakeHome, '.config', 'magpie', 'plugins.json'), JSON.stringify({ plugins: [{ spec: '@magpie-community/tools-calc@latest' }] }, null, 2))
      writeFileSync(join(fakeHome, '.config', 'magpie', 'library.json'), JSON.stringify({ mcp: [{ name: 'keep-mcp', transport: 'stdio', command: 'echo', args: [] }] }, null, 2))
      mkdirSync(join(fakeHome, '.orca'), { recursive: true })
      mkdirSync(join(fakeXdg, 'opencode'), { recursive: true })
      writeFileSync(join(fakeXdg, 'opencode', 'opencode.json'), JSON.stringify({ plugin: ['existing-opencode-plugin'] }, null, 2))
      mkdirSync(join(fakeHome, '.workbuddy'), { recursive: true })
      writeFileSync(join(fakeHome, '.workbuddy', 'mcp.json'), JSON.stringify({ mcpServers: { keepWb: { type: 'stdio', command: 'echo', args: [] } } }, null, 2))
      mkdirSync(join(fakeHome, '.dsh', 'profiles', 'desktop'), { recursive: true })
      writeFileSync(join(fakeHome, '.dsh', 'profiles', 'desktop', 'package.json'), JSON.stringify({
        name: 'dsh-profile-desktop',
        private: true,
        dependencies: { '@local/dsh-remote': 'file:C:/keep.tgz', 'dsh-ops': '0.5.5' },
        dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@local/dsh-remote', 'dsh-ops'] } },
      }, null, 2))

      // Seed persistent user data sentinel inside fakePackHome/data to prove safe full-uninstall never deletes it
      mkdirSync(join(fakePackHome, 'data', 'plugins', 'remote'), { recursive: true })
      const sentinelFile = join(fakePackHome, 'data', 'plugins', 'remote', 'hosts.json')
      writeFileSync(sentinelFile, JSON.stringify({ hosts: { prod1: { host: '10.0.0.1' } } }), 'utf8')
      writeFileSync(join(fakePackHome, 'daemon.lock'), JSON.stringify({ pid: 999998, port: 47320, token: 'stale' }), 'utf8')

      // 1. Install dsh-pack-all across Magpie, Orca, OpenCode, DSH, and WorkBuddy (local-first)
      const res = connectAgentHosts({
        targets: ['magpie', 'orca', 'opencode', 'dsh', 'workbuddy'],
        bundle: 'dsh-pack-all',
        userHome: fakeHome,
        platform: 'linux',
        env,
        homeDir: tempHome,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(res.ok, true, `connectAgentHosts failed: ${JSON.stringify(res.errors)}`)
      assert.equal(res.mode, 'local')

      // Verify Magpie thin bundle + plugins.json + library.json preservation
      const magpieDir = join(fakeHome, '.config', 'magpie', 'dsh-plugins', 'dsh-pack-all')
      const magpiePkg = JSON.parse(readFileSync(join(magpieDir, 'package.json'), 'utf8'))
      assert.equal(magpiePkg.magpie.page.file, 'page/index.html')
      assert.equal(magpiePkg.magpie.hooks, './dsh-pack.hooks.mjs')
      assert.ok(existsSync(join(magpieDir, 'page', 'index.html')))
      assert.ok(existsSync(join(magpieDir, INSTALL_RECEIPT_FILE)))
      const magpiePluginsJson = JSON.parse(readFileSync(join(fakeHome, '.config', 'magpie', 'plugins.json'), 'utf8'))
      assert.ok(magpiePluginsJson.plugins.some((p) => p.spec === '@magpie-community/tools-calc@latest'))
      assert.ok(magpiePluginsJson.plugins.some((p) => p.spec.includes('dsh-pack-all')))
      const magpieLibJson = JSON.parse(readFileSync(join(fakeHome, '.config', 'magpie', 'library.json'), 'utf8'))
      assert.ok(magpieLibJson.mcp.some((m) => m.name === 'keep-mcp'))
      assert.ok(magpieLibJson.mcp.some((m) => m.name === 'dsh-pack-all'))

      // Verify Orca v2 bundle + live trusted-worker RPC against running test daemon
      const orcaDir = join(fakeHome, '.orca', 'plugins', 'dsh-pack-all')
      const orcaManifest = JSON.parse(readFileSync(join(orcaDir, 'orca-plugin.json'), 'utf8'))
      assert.equal(orcaManifest.manifestVersion, 2)
      assert.equal(orcaManifest.execution, 'trusted-worker')
      assert.equal(orcaManifest.contributes.panels[0].entry, 'panel/index.html')
      assert.equal(orcaManifest.contributes.mcpServers[0].command, process.execPath)
      assert.ok(existsSync(join(orcaDir, 'panel', 'index.html')))
      assert.ok(existsSync(join(orcaDir, INSTALL_RECEIPT_FILE)))

      const orcaWorkerMod = await import(`${pathToFileURL(join(orcaDir, 'worker', 'main.mjs')).href}?t=${Date.now()}`)
      const rpcHandlers = new Map()
      const orcaRt = orcaWorkerMod.createOrcaBridgeRuntime(
        { panels: { handle: (m, fn) => { rpcHandlers.set(m, fn); return () => rpcHandlers.delete(m) }, post: () => {} } },
        { homeDir: tempHome },
      )
      const orcaStatus = await rpcHandlers.get('dsh.status')()
      assert.equal(orcaStatus.ok, true)
      assert.equal(orcaStatus.running, true)
      const orcaTools = await rpcHandlers.get('dsh.tools')({})
      assert.equal(orcaTools.ok, true)
      assert.equal(orcaTools.tools.length, 31, `Expected 31 core tools via Orca dsh.tools, got ${orcaTools.tools.length}`)
      assert.ok(Array.isArray(orcaTools.byPlugin.aihot) && orcaTools.byPlugin.aihot.length >= 5)
      assert.ok(Array.isArray(orcaTools.byPlugin.remote) && orcaTools.byPlugin.remote.length >= 5)
      assert.ok(Array.isArray(orcaTools.byPlugin.wxmp) && orcaTools.byPlugin.wxmp.length >= 5)
      assert.ok(Array.isArray(orcaTools.byPlugin.cicd) && orcaTools.byPlugin.cicd.length >= 6)
      const orcaToolRes = await rpcHandlers.get('dsh.tool')({ name: 'agent_pack_status', arguments: {} })
      assert.equal(orcaToolRes.ok, true)
      const orcaWbRes = await rpcHandlers.get('dsh.openWorkbench')({ panel: 'remote' })
      assert.equal(orcaWbRes.ok, true)
      assert.ok(orcaWbRes.url.includes('/auth/exchange?code='))
      await orcaRt.dispose()

      // Verify OpenCode native ESM plugin live execution against running test daemon
      const ocDir = join(fakeXdg, 'opencode', 'plugins', 'dsh-pack-all')
      assert.ok(existsSync(join(ocDir, INSTALL_RECEIPT_FILE)))
      const ocMod = await import(`${pathToFileURL(join(ocDir, 'index.mjs')).href}?t=${Date.now()}`)
      const ocInst = await ocMod.DshAgentPackPlugin({ homeDir: tempHome })
      const ocToolOut = await ocInst.tool.agent_pack_status.execute({})
      assert.match(ocToolOut, /dsh-agent-pack/)

      // Verify DSH desktop profile alignment (preserves @local/dsh-remote & dsh-ops while adding 4 @hongmaple0820/dsh-* local file deps)
      const dshDesktopPkg = JSON.parse(readFileSync(join(fakeHome, '.dsh', 'profiles', 'desktop', 'package.json'), 'utf8'))
      assert.equal(dshDesktopPkg.dependencies['@local/dsh-remote'], 'file:C:/keep.tgz')
      assert.ok(String(dshDesktopPkg.dependencies['@hongmaple0820/dsh-remote']).startsWith('file:'))
      assert.ok(dshDesktopPkg.dsh.profile.bundles.includes('@hongmaple0820/dsh-remote'))
      assert.ok(dshDesktopPkg.dsh.profile.bundles.includes('@local/dsh-remote'))

      // 2. SHA-256 drift detection & safe in-place healing (syncUpdatedPlatforms)
      const beforeDrift = inspectAllPlatforms({ userHome: fakeHome, platform: 'linux', env, packagesRoot: join(ROOT, 'packages'), homeDir: tempHome })
      assert.equal(beforeDrift.summary.drifted, 0, `Expected 0 drifted right after install, got ${JSON.stringify(beforeDrift.platforms.filter((p) => p.drifted))}`)

      // Tamper a file inside Orca and Magpie bundles to simulate drift
      writeFileSync(join(orcaDir, 'panel', 'index.html'), '<!-- drifted -->', 'utf8')
      writeFileSync(join(magpieDir, 'dsh-pack.hooks.mjs'), '// drifted\n', 'utf8')
      const detectedDrift = inspectAllPlatforms({ userHome: fakeHome, platform: 'linux', env, packagesRoot: join(ROOT, 'packages'), homeDir: tempHome })
      assert.equal(detectedDrift.summary.drifted, 2)
      assert.equal(detectedDrift.platforms.find((p) => p.id === 'orca')?.drifted, true)
      assert.equal(detectedDrift.platforms.find((p) => p.id === 'magpie')?.drifted, true)

      const synced = syncUpdatedPlatforms({ userHome: fakeHome, platform: 'linux', env, packagesRoot: join(ROOT, 'packages'), homeDir: tempHome })
      assert.equal(synced.ok, true)
      assert.equal(synced.updated.length, 2)
      const afterHeal = inspectAllPlatforms({ userHome: fakeHome, platform: 'linux', env, packagesRoot: join(ROOT, 'packages'), homeDir: tempHome })
      assert.equal(afterHeal.summary.drifted, 0, 'All drifted platforms must be clean after syncUpdatedPlatforms')

      // 3. Safe full-uninstall preview & execution preserving user data
      const uPlan = planFullUninstall({ userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome, packagesRoot: join(ROOT, 'packages') })
      assert.ok(uPlan.installedPlatforms.length >= 4)
      assert.equal(uPlan.connectedConnectors.length, 1)
      assert.ok(uPlan.preservedDataPaths.includes(join(fakePackHome, 'data')))

      assert.throws(() => executeFullUninstall({
        userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome, packagesRoot: join(ROOT, 'packages'),
        dryRun: false, purgeData: true, confirmPurge: false,
      }), /confirmation/i)

      const uExec = executeFullUninstall({
        userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome, packagesRoot: join(ROOT, 'packages'),
        dryRun: false, purgeData: false,
      })
      assert.equal(uExec.ok, true)
      assert.equal(uExec.dataPreserved, true)
      assert.equal(existsSync(sentinelFile), true, 'User data sentinel MUST be preserved on default full uninstall')
      assert.equal(existsSync(join(fakePackHome, 'daemon.lock')), false, 'Stale runtime lock must be cleaned')
      assert.equal(existsSync(orcaDir), false)
      assert.equal(existsSync(magpieDir), false)
      const dshAfterPkg = JSON.parse(readFileSync(join(fakeHome, '.dsh', 'profiles', 'desktop', 'package.json'), 'utf8'))
      assert.equal(dshAfterPkg.dependencies['@hongmaple0820/dsh-remote'], undefined)
      assert.equal(dshAfterPkg.dependencies['@local/dsh-remote'], 'file:C:/keep.tgz', 'Unrelated DSH desktop bundle must remain untouched')
      const wbAfter = JSON.parse(readFileSync(join(fakeHome, '.workbuddy', 'mcp.json'), 'utf8'))
      assert.ok(wbAfter.mcpServers.keepWb)
      assert.equal(wbAfter.mcpServers['dsh-pack-all'], undefined)

      // 4. Extended platform bundle export (Magpie + Orca + OpenCode x 5 bundles = 15) + Workbench API endpoints
      const extOut = join(fakePackHome, 'ext-bundles')
      const extRes = exportExtendedPlatformBundles({ outDir: extOut, mode: 'portable' })
      assert.equal(extRes.count, 15)
      assert.ok(existsSync(join(extOut, 'orca', 'dsh-remote', 'orca-plugin.json')))
      assert.ok(existsSync(join(extOut, 'magpie', 'dsh-pack-all', 'package.json')))
      assert.ok(existsSync(join(extOut, 'opencode', 'dsh-aihot', 'index.mjs')))

      const apiPlat = await fetchLocal(`${daemon.origin}/api/agent-pack/platforms/status`, {
        headers: { authorization: `Bearer ${daemon.token}` },
      })
      assert.equal(apiPlat.status, 200)
      const apiPlatJson = await apiPlat.json()
      assert.equal(apiPlatJson.ok, true)
      assert.equal(apiPlatJson.summary.total, 14)

      const apiPlan = await fetchLocal(`${daemon.origin}/api/agent-pack/platforms/uninstall-plan`, {
        headers: { authorization: `Bearer ${daemon.token}` },
      })
      assert.equal(apiPlan.status, 200)
      assert.equal((await apiPlan.json()).ok, true)
    } finally {
      rmSync(fakeHome, { recursive: true, force: true })
      rmSync(fakePackHome, { recursive: true, force: true })
    }
  })

  await check('Host install observability: fine-grained driftDetails/remediation hints + per-host rollback preserving data + API endpoints', async () => {
    const fakeHome = mkdtempSync(join(tmpdir(), 'dsh-pack-obs-home-'))
    const fakePackHome = mkdtempSync(join(tmpdir(), 'dsh-pack-obs-data-'))
    const env = { XDG_CONFIG_HOME: join(fakeHome, '.config') }
    try {
      mkdirSync(join(fakeHome, '.config', 'magpie'), { recursive: true })
      const origMagpiePlugins = JSON.stringify({ plugins: [{ spec: '@magpie-community/tools-calc@latest' }] }, null, 2)
      writeFileSync(join(fakeHome, '.config', 'magpie', 'plugins.json'), origMagpiePlugins, 'utf8')
      mkdirSync(join(fakeHome, '.workbuddy'), { recursive: true })
      const origWbMcp = JSON.stringify({ mcpServers: { keepOnly: { type: 'stdio', command: 'echo', args: ['ok'] } } }, null, 2)
      writeFileSync(join(fakeHome, '.workbuddy', 'mcp.json'), origWbMcp, 'utf8')
      mkdirSync(join(fakePackHome, 'data'), { recursive: true })
      const dataSentinel = join(fakePackHome, 'data', 'keep.txt')
      writeFileSync(dataSentinel, 'important-user-data', 'utf8')

      // 1. Connect magpie & workbuddy -> records per-host rollback snapshots
      const conn = connectAgentHosts({
        targets: ['magpie', 'workbuddy'],
        bundle: 'dsh-pack-all',
        userHome: fakeHome,
        platform: 'linux',
        env,
        homeDir: fakePackHome,
        packagesRoot: join(ROOT, 'packages'),
      })
      assert.equal(conn.ok, true)
      const magpieConn = conn.connected.find((c) => c.hostId === 'magpie')
      const wbConn = conn.connected.find((c) => c.hostId === 'workbuddy')
      assert.ok(magpieConn?.rollbackId && magpieConn.rollbackId.startsWith('rb-'))
      assert.ok(wbConn?.rollbackId && wbConn.rollbackId.startsWith('rb-'))

      // 2. Tamper magpie file + break workbuddy MCP bridge path -> verify granular driftDetails & remediationHints
      const magpieDir = join(fakeHome, '.config', 'magpie', 'dsh-plugins', 'dsh-pack-all')
      writeFileSync(join(magpieDir, 'page', 'index.html'), '<!-- tampered -->', 'utf8')
      const wbDoc = JSON.parse(readFileSync(join(fakeHome, '.workbuddy', 'mcp.json'), 'utf8'))
      wbDoc.mcpServers['dsh-pack-all'].args[0] = join(fakeHome, 'missing-dir', 'stdio-bridge.mjs')
      writeFileSync(join(fakeHome, '.workbuddy', 'mcp.json'), JSON.stringify(wbDoc, null, 2), 'utf8')

      const inspected = inspectAllPlatforms({ userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome, packagesRoot: join(ROOT, 'packages') })
      const magpiePlat = inspected.platforms.find((p) => p.id === 'magpie')
      const wbPlat = inspected.platforms.find((p) => p.id === 'workbuddy')
      assert.equal(magpiePlat.drifted, true)
      assert.ok(magpiePlat.driftDetails.some((d) => d.code === 'sha256-mismatch' && d.file === 'page/index.html' && d.expected && d.actual && d.suggestedCommand.includes('update-platforms magpie')))
      assert.ok(magpiePlat.remediationHints.length >= 1)
      assert.ok(magpiePlat.rollbackCount >= 1)

      assert.equal(wbPlat.drifted, true)
      assert.ok(wbPlat.driftDetails.some((d) => d.code === 'broken-entry-path' && d.severity === 'error' && d.suggestedCommand.includes('connect workbuddy')))

      // 3. Per-host rollback dry-run & real execution on magpie restores original plugins.json & removes created dir, keeping data
      const listed = listPlatformRollbacks({ hostId: 'magpie', userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome })
      assert.equal(listed.ok, true)
      assert.equal(listed.hosts[0].count, 1)

      const rbDry = rollbackPlatform('magpie', { dryRun: true, userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome })
      assert.equal(rbDry.ok, true)
      assert.equal(rbDry.dryRun, true)
      assert.ok(rbDry.actions.some((a) => a.type === 'restore-file' && a.to.endsWith('plugins.json')))
      assert.ok(rbDry.actions.some((a) => a.type === 'remove-created-dir'))
      assert.equal(existsSync(magpieDir), true, 'dry-run rollback must not remove files')

      const rbExec = rollbackPlatform('magpie', { dryRun: false, userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome })
      assert.equal(rbExec.ok, true)
      assert.equal(rbExec.dataPreserved, true)
      assert.equal(existsSync(magpieDir), false, 'rollback must remove newly created plugin dir')
      assert.equal(readFileSync(join(fakeHome, '.config', 'magpie', 'plugins.json'), 'utf8'), origMagpiePlugins)
      assert.equal(readFileSync(dataSentinel, 'utf8'), 'important-user-data', 'personal data must remain untouched after rollback')

      // 4. Rollback workbuddy MCP config back to original pre-connect state
      const wbRb = rollbackPlatform('workbuddy', { dryRun: false, userHome: fakeHome, platform: 'linux', env, homeDir: fakePackHome })
      assert.equal(wbRb.ok, true)
      assert.equal(readFileSync(join(fakeHome, '.workbuddy', 'mcp.json'), 'utf8'), origWbMcp)

      // 5. Daemon HTTP endpoints for rollbacks & rollback validation
      const apiRbList = await fetchLocal(`${daemon.origin}/api/agent-pack/platforms/rollbacks`, {
        headers: { authorization: `Bearer ${daemon.token}` },
      })
      assert.equal(apiRbList.status, 200)
      const apiRbListJson = await apiRbList.json()
      assert.equal(apiRbListJson.ok, true)
      assert.equal(apiRbListJson.hosts.length, 14)

      const apiRbBad = await fetchLocal(`${daemon.origin}/api/agent-pack/platforms/rollback`, {
        method: 'POST',
        headers: { authorization: `Bearer ${daemon.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({}),
      })
      assert.equal(apiRbBad.status, 400)
    } finally {
      rmSync(fakeHome, { recursive: true, force: true })
      rmSync(fakePackHome, { recursive: true, force: true })
    }
  })

  await check('Phase 2 closure: MCP remote_host_save/test/delete + cicd dependsOn/missingDependencies synergy', async () => {
    const prevEnv = process.env.DSH_REMOTE_HOSTS
    delete process.env.DSH_REMOTE_HOSTS
    try {
      // 1. Save a host via MCP tool (core profile) and probe it via remote_host_test
      const saveCall = await mcpPost(daemon.origin, '/mcp', daemon.token, {
        jsonrpc: '2.0',
        id: 801,
        method: 'tools/call',
        params: {
          name: 'remote_host_save',
          arguments: { alias: 'mcp-box', host: '127.0.0.1', port: 1, protocol: 'telnet', env: 'dev', group: 'app' },
        },
      })
      assert.equal(saveCall.body.result.isError, undefined)
      assert.match(saveCall.body.result.content[0].text, /mcp-box/)

      const testCall = await mcpPost(daemon.origin, '/mcp', daemon.token, {
        jsonrpc: '2.0',
        id: 802,
        method: 'tools/call',
        params: { name: 'remote_host_test', arguments: { host: 'mcp-box', timeoutSec: 2 } },
      })
      assert.equal(testCall.body.result.isError, undefined)
      const probeJson = JSON.parse(testCall.body.result.content[0].text)
      assert.equal(probeJson.host, 'mcp-box')
      assert.equal(typeof probeJson.latencyMs, 'number')

      // Delete host via full profile
      await daemon.pluginManager.setToolProfile('remote', 'full')
      const delCall = await mcpPost(daemon.origin, '/mcp', daemon.token, {
        jsonrpc: '2.0',
        id: 803,
        method: 'tools/call',
        params: { name: 'remote_host_delete', arguments: { alias: 'mcp-box' } },
      })
      assert.equal(delCall.body.result.isError, undefined)
      await daemon.pluginManager.setToolProfile('remote', 'core')

      // 2. Verify cicd declares dependsOn=['remote'] and dynamically reports missingDependencies when remote is disabled
      const cicdBefore = daemon.pluginManager.listPlugins().find((p) => p.id === 'cicd')
      assert.deepEqual(cicdBefore.dependsOn, ['remote'])
      assert.deepEqual(cicdBefore.missingDependencies, [])

      await daemon.pluginManager.setEnabled('remote', false)
      const cicdMissing = daemon.pluginManager.listPlugins().find((p) => p.id === 'cicd')
      assert.deepEqual(cicdMissing.missingDependencies, ['remote'])

      await daemon.pluginManager.setEnabled('remote', true)
      const cicdRestored = daemon.pluginManager.listPlugins().find((p) => p.id === 'cicd')
      assert.deepEqual(cicdRestored.missingDependencies, [])
    } finally {
      if (prevEnv === undefined) delete process.env.DSH_REMOTE_HOSTS
      else process.env.DSH_REMOTE_HOSTS = prevEnv
    }
  })

  await check('Phase 1 Orca interactive panel: shared multi-tab UI, XSS/token safety, dsh.tools dynamic profile & live 4-plugin RPC', async () => {
    // 1. Validate generated HTML across all 5 Orca bundles (all-in-one + 4 single-plugin)
    const bundles = ['dsh-pack-all', 'dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd']
    for (const bundleName of bundles) {
      const html = buildOrcaPanelHtml({ bundleName, version: '0.2.0' })
      assert.ok(html.includes('<meta name="dsh-agent-pack-orca-panel" content="1" />'), `${bundleName} missing orca panel meta tag`)
      assert.ok(!html.includes('innerHTML'), `${bundleName} must not use raw innerHTML`)
      assert.ok(!html.includes('?code='), `${bundleName} must not bake ?code= secret`)
      assert.ok(!html.includes(daemon.token), `${bundleName} must not leak daemon token`)
      for (const rpcName of ['dsh.status', 'dsh.tools', 'dsh.tool', 'dsh.openWorkbench', 'dsh.update']) {
        assert.ok(html.includes(rpcName), `${bundleName} missing Orca RPC binding "${rpcName}"`)
      }
      const scriptMatch = /<script>([\s\S]*?)<\/script>/.exec(html)
      assert.ok(scriptMatch, `${bundleName} missing inline <script>`)
      // eslint-disable-next-line no-new-func
      new Function(scriptMatch[1])
      if (bundleName === 'dsh-pack-all') {
        assert.ok(html.includes('"multiPlugin":true'), 'dsh-pack-all must enable multiPlugin switcher')
        assert.ok(html.includes('"activePlugin":"overview"'), 'dsh-pack-all should default to overview')
        for (const toolTok of ['aihot_latest', 'remote_hosts', 'remote_exec', 'wxmp_discover_hot', 'cicd_projects', 'cicd_run']) {
          assert.ok(html.includes(toolTok), `dsh-pack-all Orca panel missing tool binding "${toolTok}"`)
        }
      } else {
        const expectedPlugin = bundleName.replace(/^dsh-/, '')
        assert.ok(html.includes('"multiPlugin":false'), `${bundleName} must be single-plugin mode`)
        assert.ok(html.includes(`"activePlugin":"${expectedPlugin}"`), `${bundleName} should default to ${expectedPlugin}`)
      }
    }

    // 2. Verify XSS escaping on buildInteractivePanelHtml
    const xssHtml = buildInteractivePanelHtml({
      transportMode: 'orca',
      bundleName: 'dsh-test',
      title: '<img src=x onerror=alert(1)>',
      plugins: ['remote'],
      tools: [{ name: 'evil_tool', description: '</script><script>alert(1)</script>', parameters: {} }],
    })
    assert.ok(!xssHtml.includes('</script><script>alert(1)'), 'Unescaped </script> breakout in interactive panel')
    assert.ok(xssHtml.includes('\\u003c/script\\u003e'))
    assert.ok(!xssHtml.includes('<img src=x onerror=alert(1)>'))

    // 3. Live Orca trusted-worker RPC: dynamic profile switching + session reuse + single-plugin scope isolation
    const orcaTmp = mkdtempSync(join(tmpdir(), 'dsh-orca-phase1-'))
    try {
      const allDir = join(orcaTmp, 'dsh-pack-all')
      const remoteDir = join(orcaTmp, 'dsh-remote')
      const dummyEntry = { command: process.execPath, args: [BRIDGE_BIN] }
      writeOrcaPlatformBundle({ destDir: allDir, bundleName: 'dsh-pack-all', version: '0.2.0', homeDir: tempHome, entry: dummyEntry })
      writeOrcaPlatformBundle({ destDir: remoteDir, bundleName: 'dsh-remote', version: '0.2.0', homeDir: tempHome, entry: dummyEntry })

      const allMod = await import(`${pathToFileURL(join(allDir, 'worker', 'main.mjs')).href}?t=${Date.now()}`)
      const allHandlers = new Map()
      const postedEvents = []
      const allRt = allMod.createOrcaBridgeRuntime(
        {
          panels: {
            handle: (m, fn) => { allHandlers.set(m, fn); return () => allHandlers.delete(m) },
            post: (ev, payload) => { postedEvents.push({ ev, payload }) },
          },
        },
        { homeDir: tempHome },
      )

      try {
        // Core profile -> full profile switch must be reflected dynamically by dsh.tools
        const coreRemote = await allHandlers.get('dsh.tools')({ pluginId: 'remote' })
        assert.equal(coreRemote.ok, true)
        assert.equal(coreRemote.tools.length, 15, `Expected 9 core remote + 6 meta = 15, got ${coreRemote.tools.length}`)

        await daemon.pluginManager.setToolProfile('remote', 'full')
        const fullRemote = await allHandlers.get('dsh.tools')({ pluginId: 'remote' })
        assert.equal(fullRemote.ok, true)
        assert.equal(fullRemote.tools.length, 29, `Expected 23 full remote + 6 meta = 29, got ${fullRemote.tools.length}`)
        await daemon.pluginManager.setToolProfile('remote', 'core')

        // Live real plugin tool calls via Orca worker + dsh.update event broadcast
        const hostsRes = await allHandlers.get('dsh.tool')({ name: 'remote_hosts', arguments: {} })
        assert.equal(hostsRes.ok, true)
        const cicdRes = await allHandlers.get('dsh.tool')({ name: 'cicd_projects', arguments: {} })
        assert.equal(cicdRes.ok, true)
        const wxmpRes = await allHandlers.get('dsh.tool')({ name: 'wxmp_list_subscriptions', arguments: {} })
        assert.equal(wxmpRes.ok, true)
        assert.ok(postedEvents.some((e) => e.ev === 'dsh.update' && e.payload?.reason === 'tool:remote_hosts'))
        assert.ok(postedEvents.some((e) => e.ev === 'dsh.update' && e.payload?.reason === 'tool:cicd_projects'))
      } finally {
        await allRt.dispose()
      }

      // Single-plugin bundle (dsh-remote) must strictly stay within remote scope even if caller requests aihot
      const remoteMod = await import(`${pathToFileURL(join(remoteDir, 'worker', 'main.mjs')).href}?t=${Date.now()}`)
      const remoteHandlers = new Map()
      const remoteRt = remoteMod.createOrcaBridgeRuntime(
        { panels: { handle: (m, fn) => { remoteHandlers.set(m, fn); return () => remoteHandlers.delete(m) }, post: () => {} } },
        { homeDir: tempHome },
      )
      try {
        const scopedTools = await remoteHandlers.get('dsh.tools')({ pluginId: 'aihot' })
        assert.equal(scopedTools.ok, true)
        assert.ok(!scopedTools.tools.some((t) => t.name.startsWith('aihot_')), 'Single-plugin dsh-remote worker must not expose aihot tools')
        assert.ok(scopedTools.tools.some((t) => t.name === 'remote_hosts'))
      } finally {
        await remoteRt.dispose()
      }
    } finally {
      rmSync(orcaTmp, { recursive: true, force: true })
    }
  })

  await check('Phase 2 Magpie isolated panel: thin loader, /magpie-panel/* capability-token fence, Origin/CORS isolation & live 4-plugin API', async () => {
    const assertZeroInlineScripts = (html, label) => {
      const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)]
      assert.ok(scripts.length > 0, `${label} must include external script tags`)
      for (const [, attrs, body] of scripts) {
        assert.ok(/\bsrc=/i.test(attrs), `${label} has <script> without src attribute`)
        assert.equal(body.trim(), '', `${label} must not contain inline script body`)
      }
    }

    // 1. Validate Magpie thin loader HTML + JS across all 5 bundles (zero inline scripts, zero innerHTML, zero root-absolute assets)
    const bundles = ['dsh-pack-all', 'dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd']
    for (const bundleName of bundles) {
      const pageHtml = buildMagpiePageHtml({ bundleName, version: '0.2.0' })
      assert.ok(pageHtml.includes('<meta name="dsh-agent-pack-magpie-page" content="1" />'))
      assert.ok(pageHtml.includes('<script src="_magpie/bridge.js"></script>'))
      assert.ok(pageHtml.includes('<script src="loader.js"></script>'))
      assertZeroInlineScripts(pageHtml, `${bundleName} Magpie page/index.html`)
      assert.ok(!pageHtml.includes('innerHTML'), `${bundleName} Magpie page/index.html must not use innerHTML`)
      assert.ok(!pageHtml.includes(daemon.token), `${bundleName} Magpie page/index.html must not leak daemon token`)

      const loaderJs = buildMagpieLoaderJs({ bundleName, version: '0.2.0' })
      // eslint-disable-next-line no-new-func
      new Function(loaderJs)
      assert.ok(loaderJs.includes('magpie-panel/?bundle='))
      assert.ok(loaderJs.includes('location.replace'))
      assert.ok(!loaderJs.includes('innerHTML'))
      assert.ok(!loaderJs.includes(daemon.token))
    }

    // 2. Verify writeMagpiePlatformBundle writes page/loader.js + hooks callTool works live
    const magpieTmp = mkdtempSync(join(tmpdir(), 'dsh-magpie-phase2-'))
    try {
      const bundleDir = join(magpieTmp, 'dsh-pack-all')
      const dummyEntry = { command: process.execPath, args: [BRIDGE_BIN] }
      const written = writeMagpiePlatformBundle({ destDir: bundleDir, bundleName: 'dsh-pack-all', version: '0.2.0', homeDir: tempHome, entry: dummyEntry })
      assert.ok(existsSync(join(bundleDir, 'page', 'loader.js')), 'writeMagpiePlatformBundle must emit page/loader.js')
      assert.ok(written.driftFiles.includes('page/loader.js'), 'driftFiles must include page/loader.js')

      const hooksMod = await import(`${pathToFileURL(join(bundleDir, 'dsh-pack.hooks.mjs')).href}?t=${Date.now()}`)
      const hookLoadRes = await hooksMod.onLoad({ pageDir: join(bundleDir, 'page'), homeDir: tempHome })
      assert.equal(hookLoadRes.ok, true)
      const hookToolRes = await hooksMod.callTool('cicd_projects', {}, { homeDir: tempHome })
      assert.ok(!hookToolRes.isError)
    } finally {
      rmSync(magpieTmp, { recursive: true, force: true })
    }

    // 3. Relative trailing-slash redirect on /magpie-panel
    const redirRes = await fetch(`${daemon.origin}/magpie-panel?bundle=dsh-remote`, { redirect: 'manual' })
    assert.equal(redirRes.status, 302)
    assert.equal(redirRes.headers.get('location'), 'magpie-panel/?bundle=dsh-remote')

    // 4. Isolated HTML + single-use bootNonce + static assets: NO ACAO, strict CSP, zero root-absolute paths, zero daemon token
    const htmlRes = await fetch(`${daemon.origin}/magpie-panel/?bundle=dsh-pack-all`)
    assert.equal(htmlRes.status, 200)
    assert.equal(htmlRes.headers.get('access-control-allow-origin'), null, 'GET /magpie-panel/ MUST NOT expose ACAO')
    const csp = htmlRes.headers.get('content-security-policy') || ''
    assert.ok(csp.includes('sandbox allow-scripts'), `Expected sandbox CSP, got ${csp}`)
    assert.ok(csp.includes("default-src 'none'"), `Expected default-src none, got ${csp}`)
    assert.ok(!csp.includes("script-src 'unsafe-inline'") && !/script-src[^;]*'unsafe-inline'/.test(csp), 'script-src must not allow unsafe-inline')
    const panelHtml = await htmlRes.text()
    assert.ok(panelHtml.includes('href="./panel.css"'))
    assert.ok(panelHtml.includes('src="./panel.js"'))
    assertZeroInlineScripts(panelHtml, 'Magpie panel HTML')
    assert.ok(!panelHtml.includes('?code='), 'Magpie panel HTML must not embed ?code=')
    assert.ok(!panelHtml.includes(daemon.token), 'Magpie panel HTML must not leak daemon token')
    assert.ok(!/(?:src|href)="\//.test(panelHtml), 'Magpie panel HTML must not use root-absolute asset URLs')

    const bootMatch = /src="\.\/boot\.js\?n=([a-f0-9]+)"/.exec(panelHtml)
    assert.ok(bootMatch, 'Magpie panel HTML missing relative ./boot.js?n=<nonce>')
    const bootNonce = bootMatch[1]

    const bootRes = await fetch(`${daemon.origin}/magpie-panel/boot.js?n=${bootNonce}`)
    assert.equal(bootRes.status, 200)
    assert.equal(bootRes.headers.get('access-control-allow-origin'), null, 'GET /magpie-panel/boot.js MUST NOT expose ACAO')
    const bootJs = await bootRes.text()
    assert.ok(!bootJs.includes(daemon.token), 'boot.js must never leak long-lived daemon.token')
    // eslint-disable-next-line no-new-func
    const bootSandbox = {}
    new Function('globalThis', bootJs)(bootSandbox)
    const panelToken = bootSandbox.__DSH_PANEL_BOOT__?.panelToken
    assert.ok(typeof panelToken === 'string' && panelToken.length >= 32, 'boot.js must provide scoped panelToken')
    assert.notEqual(panelToken, daemon.token)

    // Boot nonce must be single-use
    const replayBoot = await fetch(`${daemon.origin}/magpie-panel/boot.js?n=${bootNonce}`)
    assert.equal(replayBoot.status, 401, 'Replayed bootNonce must be rejected with 401')

    const [cssRes, jsRes] = await Promise.all([
      fetch(`${daemon.origin}/magpie-panel/panel.css`),
      fetch(`${daemon.origin}/magpie-panel/panel.js`),
    ])
    assert.equal(cssRes.status, 200)
    assert.equal(cssRes.headers.get('access-control-allow-origin'), null)
    assert.equal(jsRes.status, 200)
    assert.equal(jsRes.headers.get('access-control-allow-origin'), null)
    const panelJs = await jsRes.text()
    // eslint-disable-next-line no-new-func
    new Function(panelJs)
    assert.ok(!panelJs.includes('innerHTML'), 'Magpie panel.js must not use innerHTML')
    assert.ok(!panelJs.includes("fetch('/api/"), 'Magpie panel.js must use relative ./api/* paths')
    assert.ok(panelJs.includes('./api/status') && panelJs.includes('./api/tools') && panelJs.includes('./api/tool') && panelJs.includes('./api/open-workbench'))

    // 5. Security boundaries: evil Origin -> 403, Origin: null preflight -> 204, missing/forged token -> 401, no privilege escalation
    const evilHtml = await fetch(`${daemon.origin}/magpie-panel/`, { headers: { Origin: 'https://evil.example' } })
    assert.equal(evilHtml.status, 403)
    const evilApi = await fetch(`${daemon.origin}/magpie-panel/api/status`, {
      headers: { Origin: 'https://evil.example', 'x-dsh-panel-token': panelToken },
    })
    assert.equal(evilApi.status, 403)
    const evilOpt = await fetch(`${daemon.origin}/magpie-panel/api/tool`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    })
    assert.equal(evilOpt.status, 403)

    const preflightRes = await fetch(`${daemon.origin}/magpie-panel/api/tool`, {
      method: 'OPTIONS',
      headers: { Origin: 'null' },
    })
    assert.equal(preflightRes.status, 204)
    assert.equal(preflightRes.headers.get('access-control-allow-origin'), '*')
    assert.ok((preflightRes.headers.get('access-control-allow-headers') || '').toLowerCase().includes('x-dsh-panel-token'))

    const noTokRes = await fetch(`${daemon.origin}/magpie-panel/api/status`, { headers: { Origin: 'null' } })
    assert.equal(noTokRes.status, 401)
    const forgedDaemonTok = await fetch(`${daemon.origin}/magpie-panel/api/status`, {
      headers: { Origin: 'null', 'x-dsh-panel-token': daemon.token },
    })
    assert.equal(forgedDaemonTok.status, 401, 'Long-lived daemon.token must not be accepted as Magpie panel token')
    const escalateAdmin = await fetch(`${daemon.origin}/api/agent-pack/status`, {
      headers: { authorization: `Bearer ${panelToken}`, 'x-dsh-panel-token': panelToken },
    })
    assert.equal(escalateAdmin.status, 401, 'Magpie panelToken must not grant access to /api/agent-pack/*')
    const unknownPanelApi = await fetch(`${daemon.origin}/magpie-panel/api/shutdown`, {
      method: 'POST',
      headers: { Origin: 'null', 'x-dsh-panel-token': panelToken },
    })
    assert.equal(unknownPanelApi.status, 404, 'Magpie panel API must strictly allowlist only 4 endpoints')

    // 6. Live 4-plugin interactive API under Origin: null + valid x-dsh-panel-token
    const stRes = await fetch(`${daemon.origin}/magpie-panel/api/status`, {
      headers: { Origin: 'null', 'x-dsh-panel-token': panelToken },
    })
    assert.equal(stRes.status, 200)
    assert.equal(stRes.headers.get('access-control-allow-origin'), '*')
    const stJson = await stRes.json()
    assert.equal(stJson.ok, true)
    assert.equal(stJson.running, true)
    assert.equal(stJson.plugins.length, 4)

    const toolsRes = await fetch(`${daemon.origin}/magpie-panel/api/tools`, {
      headers: { Origin: 'null', 'x-dsh-panel-token': panelToken },
    })
    assert.equal(toolsRes.status, 200)
    const toolsJson = await toolsRes.json()
    assert.equal(toolsJson.ok, true)
    assert.equal(toolsJson.tools.length, 31)
    assert.ok(Array.isArray(toolsJson.byPlugin.aihot) && toolsJson.byPlugin.aihot.length >= 5)
    assert.ok(Array.isArray(toolsJson.byPlugin.remote) && toolsJson.byPlugin.remote.length >= 5)
    assert.ok(Array.isArray(toolsJson.byPlugin.wxmp) && toolsJson.byPlugin.wxmp.length >= 5)
    assert.ok(Array.isArray(toolsJson.byPlugin.cicd) && toolsJson.byPlugin.cicd.length >= 6)

    for (const toolName of ['remote_hosts', 'cicd_projects', 'wxmp_list_subscriptions']) {
      const callRes = await fetch(`${daemon.origin}/magpie-panel/api/tool`, {
        method: 'POST',
        headers: { Origin: 'null', 'content-type': 'application/json', 'x-dsh-panel-token': panelToken },
        body: JSON.stringify({ name: toolName, arguments: {} }),
      })
      assert.equal(callRes.status, 200)
      const callJson = await callRes.json()
      assert.equal(callJson.ok, true, `Magpie panel tool call ${toolName} failed: ${JSON.stringify(callJson)}`)
    }

    const wbRes = await fetch(`${daemon.origin}/magpie-panel/api/open-workbench`, {
      method: 'POST',
      headers: { Origin: 'null', 'content-type': 'application/json', 'x-dsh-panel-token': panelToken },
      body: JSON.stringify({ panel: 'remote' }),
    })
    assert.equal(wbRes.status, 200)
    const wbJson = await wbRes.json()
    assert.equal(wbJson.ok, true)
    assert.ok(wbJson.url.includes('/auth/exchange?code='))

    // 7. Single-plugin scope isolation (?bundle=dsh-remote)
    const remoteHtmlRes = await fetch(`${daemon.origin}/magpie-panel/?bundle=dsh-remote`)
    const remoteHtml = await remoteHtmlRes.text()
    const remoteNonce = /src="\.\/boot\.js\?n=([a-f0-9]+)"/.exec(remoteHtml)[1]
    const remoteBootJs = await (await fetch(`${daemon.origin}/magpie-panel/boot.js?n=${remoteNonce}`)).text()
    const remoteSandbox = {}
    new Function('globalThis', remoteBootJs)(remoteSandbox)
    const remoteToken = remoteSandbox.__DSH_PANEL_BOOT__.panelToken
    assert.equal(remoteSandbox.__DSH_PANEL_BOOT__.multiPlugin, false)
    assert.equal(remoteSandbox.__DSH_PANEL_BOOT__.activePlugin, 'remote')

    const remoteSt = await (await fetch(`${daemon.origin}/magpie-panel/api/status`, {
      headers: { Origin: 'null', 'x-dsh-panel-token': remoteToken },
    })).json()
    assert.equal(remoteSt.plugins.length, 1)
    assert.equal(remoteSt.plugins[0].id, 'remote')

    const remoteTools = await (await fetch(`${daemon.origin}/magpie-panel/api/tools?pluginId=aihot`, {
      headers: { Origin: 'null', 'x-dsh-panel-token': remoteToken },
    })).json()
    assert.ok(!remoteTools.tools.some((t) => t.name.startsWith('aihot_')), 'dsh-remote Magpie session must not expose aihot tools')
    assert.ok(remoteTools.tools.some((t) => t.name === 'remote_hosts'))

    const deniedCrossCall = await (await fetch(`${daemon.origin}/magpie-panel/api/tool`, {
      method: 'POST',
      headers: { Origin: 'null', 'content-type': 'application/json', 'x-dsh-panel-token': remoteToken },
      body: JSON.stringify({ name: 'cicd_projects', arguments: {} }),
    })).json()
    assert.equal(deniedCrossCall.ok, false, 'dsh-remote Magpie session must deny cicd_projects call')
    assert.equal(deniedCrossCall.isError, true)
  })

  await check('Export 4 hosts x 5 bundles (portable npx + local dev) and validate committed repo-root native marketplaces', async () => {
    const res = exportHostBundles({
      outDir: tempExport,
      origin: daemon.origin,
      homeDir: tempHome,
      mode: 'portable',
    })
    assert.equal(res.count, 20, `Expected 20 exported bundles, got ${res.count}`)
    assert.equal(res.mode, 'portable')

    const claudeMarket = JSON.parse(readFileSync(join(tempExport, 'claude-code', '.claude-plugin', 'marketplace.json'), 'utf8'))
    assert.equal(claudeMarket.plugins.length, 5)
    assert.ok(existsSync(join(tempExport, 'antigravity', 'dsh-pack-all', 'plugin.json')))
    assert.ok(existsSync(join(tempExport, 'antigravity', 'dsh-remote', 'mcp_config.json')))
    assert.ok(existsSync(join(tempExport, 'codex', '.agents', 'plugins', 'marketplace.json')))
    assert.ok(existsSync(join(tempExport, 'zcode', 'plugins', 'dsh-aihot', '.zcode-plugin', 'plugin.json')))

    // Portable mode must use npx (never hardcode local paths)
    const remoteMcp = JSON.parse(readFileSync(join(tempExport, 'claude-code', 'plugins', 'dsh-remote', '.mcp.json'), 'utf8'))
    assert.equal(remoteMcp.mcpServers['dsh-remote'].command, 'npx')
    assert.deepEqual(remoteMcp.mcpServers['dsh-remote'].args, ['-y', '@hongmaple0820/dsh-remote', '--profile=core'])

    // Verify repo-root unified native marketplace (Claude Code, Codex, Antigravity, ZCode)
    const repoCheckDir = join(tempHome, 'repo-market-check')
    const synced = exportRepoMarketplace({ repoDir: repoCheckDir, mode: 'portable' })
    assert.equal(synced.count, 5)
    assert.equal(synced.marketplaces.length, 4)

    for (const rootDir of [repoCheckDir, ROOT]) {
      const cc = JSON.parse(readFileSync(join(rootDir, '.claude-plugin', 'marketplace.json'), 'utf8'))
      const cx = JSON.parse(readFileSync(join(rootDir, '.agents', 'plugins', 'marketplace.json'), 'utf8'))
      const ag = JSON.parse(readFileSync(join(rootDir, '.antigravity-plugin', 'marketplace.json'), 'utf8'))
      const zc = JSON.parse(readFileSync(join(rootDir, 'marketplace.json'), 'utf8'))
      assert.equal(cc.plugins.length, 5)
      assert.equal(cx.plugins.length, 5)
      assert.equal(ag.plugins.length, 5)
      assert.equal(zc.plugins.length, 5)
      for (const p of cc.plugins) {
        assert.ok(p.source.startsWith('./plugins/') && !p.source.includes('..'), `Invalid source path: ${p.source}`)
        const pDir = join(rootDir, p.source)
        assert.ok(existsSync(join(pDir, '.claude-plugin', 'plugin.json')))
        assert.ok(existsSync(join(pDir, '.codex-plugin', 'plugin.json')))
        assert.ok(existsSync(join(pDir, '.antigravity-plugin', 'plugin.json')))
        assert.ok(existsSync(join(pDir, '.zcode-plugin', 'plugin.json')))
        assert.ok(existsSync(join(pDir, 'plugin.json')))
        assert.ok(existsSync(join(pDir, '.mcp.json')))
        assert.ok(existsSync(join(pDir, 'mcp_config.json')))
        const mcp = JSON.parse(readFileSync(join(pDir, '.mcp.json'), 'utf8'))
        const srv = mcp.mcpServers[p.name]
        assert.equal(srv.command, 'npx', `Repo plugin ${p.name} must use portable npx command`)
        const claudeMeta = JSON.parse(readFileSync(join(pDir, '.claude-plugin', 'plugin.json'), 'utf8'))
        assert.equal(claudeMeta.license, 'SEE LICENSE IN LICENSE', `Repo plugin ${p.name} must match repository LICENSE`)
        const codexMeta = JSON.parse(readFileSync(join(pDir, '.codex-plugin', 'plugin.json'), 'utf8'))
        assert.ok(codexMeta.extensions?.['com.openai']?.interface?.shortDescription, `Codex plugin ${p.name} missing shortDescription`)
      }
    }

    // 平台插件说明文档：双语 README + 自包含预览图，必备阐述/教程/作者/协议/Star/双语互链，
    // 且仓库已提交文档必须与 exportRepoMarketplace 的重新生成结果逐字节一致（防过期）。
    for (const p of synced.plugins) {
      const en = readFileSync(join(ROOT, 'plugins', p.name, 'README.md'), 'utf8')
      const zh = readFileSync(join(ROOT, 'plugins', p.name, 'README.zh-CN.md'), 'utf8')
      for (const [label, text] of [['README.md', en], ['README.zh-CN.md', zh]]) {
        assert.ok(text.includes('](assets/preview-'), `${p.name}/${label} 缺少预览图`)
        assert.ok(text.includes('鸿枫 / [hongmaple]'), `${p.name}/${label} 缺少作者署名`)
        assert.ok(text.includes('DSH Plugin Pack Community License v2.0'), `${p.name}/${label} 缺少协议信息`)
        assert.ok(text.includes('[English](README.md)') && text.includes('[简体中文](README.zh-CN.md)'), `${p.name}/${label} 缺少双语互链`)
        assert.ok(/\*\*Star/.test(text) && /star\]\(https:\/\/github\.com\/hongmaple0820\/dsh-plugin-pack\)/i.test(text), `${p.name}/${label} 缺少温和 Star 引导`)
        assert.ok(text.includes(label === 'README.md' ? '## Quick Start' : '## 快速上手'), `${p.name}/${label} 缺少上手教程`)
        assert.ok(text.includes('```bash'), `${p.name}/${label} 缺少命令行示例`)
        assert.ok(text.includes('## Internationalization') || text.includes('## 国际化'), `${p.name}/${label} 缺少国际化说明`)
      }
      for (const asset of ['assets/preview-en.svg', 'assets/preview-zh.svg']) {
        const svg = readFileSync(join(ROOT, 'plugins', p.name, asset), 'utf8')
        assert.ok(svg.startsWith('<svg ') && svg.includes('</svg>'), `${p.name}/${asset} 不是完整 SVG 预览图`)
      }
      for (const rel of ['README.md', 'README.zh-CN.md', 'assets/preview-en.svg', 'assets/preview-zh.svg']) {
        assert.equal(
          readFileSync(join(ROOT, 'plugins', p.name, rel), 'utf8'),
          readFileSync(join(repoCheckDir, 'plugins', p.name, rel), 'utf8'),
          `${p.name}/${rel} 与重新生成结果不一致，请运行 npm run sync:marketplace`,
        )
      }
    }
    // 导出到各宿主的单插件目录也带同一套双语文档与预览图
    assert.ok(existsSync(join(tempExport, 'claude-code', 'plugins', 'dsh-wxmp', 'README.zh-CN.md')))
    assert.ok(existsSync(join(tempExport, 'codex', 'plugins', 'dsh-wxmp', 'assets', 'preview-en.svg')))
    assert.ok(existsSync(join(tempExport, 'antigravity', 'dsh-wxmp', 'README.md')))
    assert.ok(existsSync(join(tempExport, 'zcode', 'plugins', 'dsh-wxmp', 'assets', 'preview-zh.svg')))
  })

  await check('Agent-First MCP Hub: discover/call meta tools, prompts, structuredContent, self-healing errors & SSE events', async () => {
    const discRes = await mcpPost(daemon.origin, '/mcp/remote', daemon.token, {
      jsonrpc: '2.0',
      id: 901,
      method: 'tools/call',
      params: { name: 'agent_pack_discover_tools', arguments: { pluginId: 'remote', query: 'file_op' } },
    })
    assert.equal(discRes.body.result.isError, undefined)
    assert.equal(discRes.body.result.structuredContent.total, 1)
    assert.equal(discRes.body.result.structuredContent.tools[0].name, 'remote_file_op')
    assert.equal(discRes.body.result.structuredContent.tools[0].exposedInCurrentProfile, false)

    const callHiddenRes = await mcpPost(daemon.origin, '/mcp/remote', daemon.token, {
      jsonrpc: '2.0',
      id: 902,
      method: 'tools/call',
      params: { name: 'agent_pack_call_tool', arguments: { name: 'remote_host_adopt', arguments: { overwrite: false } } },
    })
    assert.equal(callHiddenRes.body.result.isError, undefined)
    assert.equal(callHiddenRes.body.result.structuredContent.adoptedCount, 0)

    const missingToolRes = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 903,
      method: 'tools/call',
      params: { name: 'remote_file_op', arguments: {} },
    })
    assert.equal(missingToolRes.body.result.isError, true)
    const errObj = JSON.parse(missingToolRes.body.result.content[0].text)
    assert.equal(errObj.code, 'TOOL_NOT_IN_CORE_PROFILE')
    assert.equal(errObj.suggestedNextTool, 'agent_pack_call_tool')

    const promptsList = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 904,
      method: 'prompts/list',
    })
    assert.ok(promptsList.body.result.prompts.length >= 4)

    const promptGet = await mcpPost(daemon.origin, '/mcp', daemon.token, {
      jsonrpc: '2.0',
      id: 905,
      method: 'prompts/get',
      params: { name: 'remote_diagnose_host', arguments: { host: 'prod' } },
    })
    assert.match(promptGet.body.result.messages[0].content.text, /prod/)

    // Verify /api/agent-pack/events SSE endpoint streams connected header and live events
    const ac = new AbortController()
    const sseRes = await fetch(`${daemon.origin}/api/agent-pack/events`, {
      headers: { authorization: `Bearer ${daemon.token}` },
      signal: ac.signal,
    })
    assert.equal(sseRes.status, 200)
    assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/)
    ac.abort()
  })
} finally {
  if (daemon) await daemon.stop()
  rmSync(tempHome, { recursive: true, force: true })
}

console.log('--- Multi-Agent Pack 验收通过 ---')
for (const line of passed) console.log('  ✓ ' + line)
if (failed.length > 0) {
  console.log('--- 失败 ---')
  for (const line of failed) console.log('  ✗ ' + line)
  process.exitCode = 1
} else {
  console.log(`\n全部通过：${passed.length} 项端到端验收。`)
}
