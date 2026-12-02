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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import net from 'node:net'
import { startDaemon } from '../packages/dsh-agent-pack/lib/daemon.js'
import { exportHostBundles, exportRepoMarketplace } from '../packages/dsh-agent-pack/lib/adapters.js'
import { createSqliteStorageHub } from '../packages/dsh-agent-pack/lib/storage.js'
import { buildMcpAppHtml } from '../packages/dsh-agent-pack/lib/mcp-hub.js'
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
    failed.push(`${name}: ${error?.stack || error?.message || error}`)
  }
}

async function mcpPost(origin, path, token, payload, extraHeaders = {}) {
  const res = await fetch(`${origin}${path}`, {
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

  await check('Daemon mounts all 4 plugins unmodified (79 tools, >=130 routes + 2 WS upgrades)', async () => {
    const list = daemon.pluginManager.listPlugins()
    assert.equal(list.length, 4)
    for (const p of list) {
      assert.equal(p.status, 'active', `Plugin ${p.id} failed: ${p.error}`)
      assert.equal(p.hasClient, true, `Plugin ${p.id} missing client.js`)
    }
    const totalTools = list.reduce((sum, p) => sum + p.totalTools, 0)
    assert.equal(totalTools, 79, `Expected 79 total tools, got ${totalTools}`)
    const routes = daemon.httpGateway.listRoutes()
    const upgrades = routes.filter((r) => r.kind === 'upgrade')
    assert.ok(routes.length >= 130, `Expected >= 130 routes, got ${routes.length}`)
    assert.ok(upgrades.some((u) => u.path === '/api/plugins/remote/vnc-ws'), 'Missing remote vnc-ws upgrade')
    assert.ok(upgrades.some((u) => u.path === '/api/plugins/cicd/log-ws'), 'Missing cicd log-ws upgrade')
  })

  await check('MCP Streamable HTTP initialize + session validation + core tool budget (21 core + 4 meta = 25)', async () => {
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
    assert.equal(tools.length, 25, `Expected 25 tools in core profile, got ${tools.length}`)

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
    assert.equal(aihotOnly.body.result.tools.length, 9, 'Expected 5 core aihot + 4 meta = 9')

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
    assert.equal(remoteFull.body.result.tools.length, 17, 'Expected 13 full remote + 4 meta = 17')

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
    assert.equal(tools.length, 14, `Expected 5 aihot + 5 remote + 4 meta = 14, got ${tools.length}`)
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
      assert.equal(standalone.getDaemonInfo().version, '0.1.0')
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
    assert.equal(tools.length, 9, `Expected 5 remote core + 4 meta = 9 tools, got ${tools.length}`)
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
