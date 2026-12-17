import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { startSshFixture } from '../harness/ssh-fixture.mjs'
import { startAgentPackHost } from '../harness/dual-host.mjs'
import { apply as applyAihot } from '../../packages/dsh-aihot/index.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const PLAYWRIGHT_ENTRY = join(ROOT, 'packages', 'dsh-user-data-backup', 'node_modules', 'playwright', 'index.mjs')

async function launchBrowser() {
  const pw = await import(pathToFileURL(PLAYWRIGHT_ENTRY).href)
  if (existsSync(pw.chromium.executablePath())) {
    return pw.chromium.launch({ headless: true })
  }
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await pw.chromium.launch({ channel, headless: true })
    } catch {
      /* try next browser channel */
    }
  }
  throw new Error('No headless Chromium / Edge / Chrome browser found for Playwright E2E')
}

function runCli(scriptRel, args) {
  return new Promise((resolveCli, rejectCli) => {
    const child = spawn(process.execPath, [join(ROOT, scriptRel), ...args], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (c) => { out += c.toString('utf8') })
    child.stderr.on('data', (c) => { err += c.toString('utf8') })
    child.on('error', rejectCli)
    child.on('close', (code) => resolveCli({ code, out, err }))
  })
}

const tempRoot = mkdtempSync(join(tmpdir(), 'dsh-e2e-pack-all-'))
const cicdProjectDir = join(tempRoot, 'demo-app')
const cicdWorkDir = join(tempRoot, 'cicd-work')
const aihotCacheDir = join(tempRoot, 'aihot-cache')
mkdirSync(cicdProjectDir, { recursive: true })
mkdirSync(cicdWorkDir, { recursive: true })
mkdirSync(aihotCacheDir, { recursive: true })
writeFileSync(join(cicdProjectDir, 'pipe.yml'), `name: demo-app
version: 1
targets:
  staging:
    hosts:
      - seed
    path: /srv/demo-app
stages:
  - id: build
    steps:
      - name: echo
        run: echo build-ok
`, 'utf8')

const fx = await startSshFixture()
let apHost = null
let browser = null
let context = null

try {
  // 1. Start full dsh-agent-pack daemon with all 4 visual plugins + seeded configs
  apHost = await startAgentPackHost({
    plugins: ['aihot', 'remote', 'wxmp', 'cicd'],
    toolProfile: 'core',
    inlineHosts: {
      seed: { host: fx.host, port: fx.port, user: fx.user, password: fx.password, env: 'staging' },
    },
    pluginConfigs: {
      cicd: {
        workDir: cicdWorkDir,
        projects: [{ id: 'demo-app', name: 'demo-app', path: cicdProjectDir, pipe: join(cicdProjectDir, 'pipe.yml') }],
        runners: { joinToken: 'patch-inline-token-001' },
        scheduler: { enabled: false },
      },
      wxmp: {
        pollIntervalMs: 0,
      },
    },
  })

  // 2. Playwright browser audit across ALL 4 Workbench panels + cicd joinToken overlay UI + wxmp SSE
  browser = await launchBrowser()
  context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)

  const pageErrors = []
  const consoleErrors = []
  const badAssetResponses = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('console', (msg) => {
    const text = msg.text()
    // Offline/firewalled test machines may fail fetching external https://aihot.news -> 502 from proxy;
    // deterministic aihot stale fallback is tested below via mock fetch.
    if (msg.type() === 'error' && !text.includes('502')) consoleErrors.push(text)
  })
  page.on('response', (res) => {
    const u = res.url()
    if (res.status() >= 400 && !u.includes('/api/plugins/aihot/')) {
      badAssetResponses.push(`${res.status()} ${u}`)
    }
  })

  const cicdUrl = await apHost.mintWorkbenchUrl('cicd')
  await page.goto(cicdUrl, { waitUntil: 'networkidle' })
  await page.waitForSelector('.cicd-nav-runners')
  console.log('  ✓ 1. Workbench booted with all 4 plugins active')

  // Visit remote, wxmp, aihot panels via sidebar navigation and check 0 overflow / 0 page errors
  for (const labelPattern of [/远程主机|Remote/, /公众号|WeChat/, /AI 资讯|AI News/, /流水线|Pipelines/]) {
    await page.locator('.ap-nav-item', { hasText: labelPattern }).first().click()
    await page.waitForTimeout(250)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert.ok(overflow <= 2, `Horizontal overflow ${overflow}px on panel ${labelPattern}`)
  }
  console.log('  ✓ 2. All 4 visual panels rendered cleanly with zero horizontal overflow')

  // 3. cicd joinToken Layer Overlay in Workbench UI: config baseline -> Rotate -> override -> Reset -> config
  await page.click('.cicd-nav-runners')
  await page.waitForSelector('.cicd-runners-head')
  // Wait for /runners initial load to render rotate button
  await page.waitForSelector('.cicd-runners-head .cicd-arm-group button')
  const rotateBtn = page.locator('.cicd-runners-head .cicd-arm-group button').first()
  await rotateBtn.click() // arm confirm
  await page.locator('.cicd-runners-head .cicd-arm-group button', { hasText: /确认|Confirm/ }).click()
  await page.waitForSelector('.cicd-token-banner')
  const resetBtn = page.locator('.cicd-runners-head .cicd-arm-group button', { hasText: /恢复配置令牌|Reset Config Token/ })
  await resetBtn.waitFor({ state: 'visible' })
  await resetBtn.click()
  await page.waitForFunction(() => !document.querySelector('.cicd-token-banner'))
  console.log('  ✓ 3. dsh-cicd joinToken Layer Overlay rotate + reset verified in Workbench UI')

  // 4. cicd MCP tools (discover_tools + call cicd_projects, cicd_validate, cicd_plan, cicd_runners overlay)
  const projRes = await apHost.mcpCall('tools/call', { name: 'cicd_projects', arguments: {} }, 10)
  assert.equal(projRes.body.result.isError, undefined)
  assert.equal(projRes.body.result.structuredContent.projects[0].id, 'demo-app')

  const valRes = await apHost.mcpCall('tools/call', {
    name: 'agent_pack_call_tool',
    arguments: { name: 'cicd_validate', arguments: { project: 'demo-app' } },
  }, 11)
  assert.equal(valRes.body.result.isError, undefined)
  assert.equal(valRes.body.result.structuredContent.ok, true)

  const planRes = await apHost.mcpCall('tools/call', { name: 'cicd_plan', arguments: { project: 'demo-app' } }, 12)
  assert.equal(planRes.body.result.isError, undefined)
  assert.equal(planRes.body.result.structuredContent.target, 'staging')

  const rotMcp = await apHost.mcpCall('tools/call', {
    name: 'agent_pack_call_tool',
    arguments: { name: 'cicd_runners', arguments: { action: 'rotate_join_token' } },
  }, 13)
  assert.equal(rotMcp.body.result.structuredContent.joinTokenSource, 'override')
  const resetMcp = await apHost.mcpCall('tools/call', {
    name: 'agent_pack_call_tool',
    arguments: { name: 'cicd_runners', arguments: { action: 'reset_join_token' } },
  }, 14)
  assert.equal(resetMcp.body.result.structuredContent.joinTokenSource, 'config')
  console.log('  ✓ 4. dsh-cicd MCP tools & joinToken Layer Overlay verified')

  // 5. wxmp SSE live sync & self-healing LOGIN_EXPIRED structured error
  await page.locator('.ap-nav-item', { hasText: /公众号|WeChat/ }).first().click()
  await page.waitForSelector('.wxmp-page')
  await page.evaluate(() => {
    window.__wxmpChangeEvents = []
    window.addEventListener('dsh-agent-pack:change', (ev) => {
      if (ev?.detail?.pluginId === 'wxmp') window.__wxmpChangeEvents.push(ev.detail)
    })
  })
  const subMcp = await apHost.mcpCall('tools/call', {
    name: 'agent_pack_call_tool',
    arguments: {
      name: 'wxmp_subscribe',
      arguments: { fakeid: 'e2e_wx_01', nickname: 'E2E Tech Account', category: 'AI' },
    },
  }, 20)
  assert.equal(subMcp.body.result.isError, undefined)
  await page.waitForFunction(() => (window.__wxmpChangeEvents || []).some((e) => e.kind === 'subscribe'))

  const wxErrMcp = await apHost.mcpCall('tools/call', {
    name: 'agent_pack_call_tool',
    arguments: { name: 'wxmp_search_accounts', arguments: { query: 'OpenAI' } },
  }, 21)
  assert.equal(wxErrMcp.body.result.isError, true)
  const wxErrBody = JSON.parse(wxErrMcp.body.result.content[0].text)
  assert.equal(wxErrBody.code, 'LOGIN_EXPIRED')
  assert.equal(wxErrBody.suggestedNextTool, 'wxmp_login_status')
  console.log('  ✓ 5. dsh-wxmp MCP -> Workbench SSE live event & self-healing LOGIN_EXPIRED verified')

  // 6. aihot disk stale-cache fallback on HTTP JSON route + MCP Markdown tool (deterministic mock upstream)
  let mockFailUpstream = false
  const mockRoutes = []
  const mockTools = new Map()
  const mockCtx = {
    dataDir: aihotCacheDir,
    tools: { register(def) { mockTools.set(def.name, def); return () => mockTools.delete(def.name) } },
    get(name) {
      if (name === 'webServer') return { register(r) { mockRoutes.push(r); return () => {} } }
      return undefined
    },
    inject(_deps, fn) { fn(mockCtx); return () => {} },
    effect() { return () => {} },
  }
  applyAihot(mockCtx, {
    cacheTtlMs: 0,
    cacheDir: aihotCacheDir,
    fetch: async (url, init) => {
      if (mockFailUpstream) return new Response('Upstream Down', { status: 503 })
      const accept = String(init?.headers?.accept || init?.headers?.Accept || '')
      if (String(url).includes('.md') || accept.includes('text/markdown')) {
        return new Response('# AIHOT Latest\n\n1. Test Story\n', { status: 200, headers: { 'content-type': 'text/markdown; charset=utf-8' } })
      }
      return new Response(JSON.stringify({ items: [{ id: 'it-1', title: 'Test AI News', url: 'https://example.com/1' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    },
  })
  const itemsRoute = mockRoutes.find((r) => r.path === '/api/plugins/aihot/items')
  const firstHttp = await itemsRoute.resource(new Request('http://127.0.0.1/api/plugins/aihot/items?window=24h'))
  assert.equal(firstHttp.status, 200)
  const firstBody = await firstHttp.json()
  assert.equal(firstBody.ok, true)
  assert.equal(Boolean(firstBody.stale), false)
  const firstMd = await mockTools.get('aihot_latest').execute({ limit: 5 })
  assert.match(firstMd, /Test Story/)

  mockFailUpstream = true
  const staleHttp = await itemsRoute.resource(new Request('http://127.0.0.1/api/plugins/aihot/items?window=24h'))
  assert.equal(staleHttp.status, 200, 'HTTP /items must serve disk stale cache (200) instead of 502')
  const staleBody = await staleHttp.json()
  assert.equal(staleBody.ok, true)
  assert.equal(staleBody.stale, true)
  assert.ok(staleBody.cachedAt)
  const staleMd = await mockTools.get('aihot_latest').execute({ limit: 5 })
  assert.match(staleMd, /本地缓存副本/)
  console.log('  ✓ 6. dsh-aihot disk stale-cache fallback verified across HTTP JSON & MCP Markdown')

  // 7. Non-interactive CLI --json against running daemon
  const cliTools = await runCli('packages/dsh-cicd/bin/mcp.mjs', ['tools', '--json', '--home', apHost.homeDir])
  assert.equal(cliTools.code, 0, `CLI tools --json failed: ${cliTools.err}`)
  const parsedTools = JSON.parse(cliTools.out)
  assert.ok(Array.isArray(parsedTools.tools) && parsedTools.tools.some((t) => t.name === 'cicd_projects'))

  const cliDoctor = await runCli('packages/dsh-wxmp/bin/mcp.mjs', ['doctor', '--json', '--home', apHost.homeDir])
  assert.equal(cliDoctor.code, 0, `CLI doctor --json failed: ${cliDoctor.err}`)
  const parsedDoctor = JSON.parse(cliDoctor.out)
  assert.ok(parsedDoctor && typeof parsedDoctor === 'object')
  console.log('  ✓ 7. Non-interactive standalone CLI tools --json & doctor --json verified')

  assert.deepEqual(badAssetResponses, [], `Unexpected HTTP >=400 responses:\n${badAssetResponses.join('\n')}`)
  assert.deepEqual(consoleErrors, [], `Console errors:\n${consoleErrors.join('\n')}`)
  assert.deepEqual(pageErrors, [], `Page errors:\n${pageErrors.join('\n')}`)
  console.log('\nPASS: pack-all E2E verified all 7 cross-plugin journeys.')
} catch (error) {
  console.error('FAIL pack-all E2E:', error?.stack || error?.message || error)
  process.exitCode = 1
} finally {
  if (context) await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))])
  if (browser) await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))])
  if (apHost) await apHost.close().catch(() => {})
  await fx.close().catch(() => {})
  rmSync(tempRoot, { recursive: true, force: true })
  process.exit(process.exitCode || 0)
}
