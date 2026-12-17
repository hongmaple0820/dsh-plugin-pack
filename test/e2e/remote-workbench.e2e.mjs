import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { startSshFixture } from '../harness/ssh-fixture.mjs'
import { startAgentPackHost } from '../harness/dual-host.mjs'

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

const fx = await startSshFixture()
let apHost = null
let browser = null
let context = null

try {
  apHost = await startAgentPackHost({
    inlineHosts: {
      seed: {
        host: fx.host,
        port: fx.port,
        user: fx.user,
        password: fx.password,
        env: 'prod',
        group: 'core',
        tags: ['edge'],
      },
    },
    toolProfile: 'core',
    plugins: ['remote'],
  })

  browser = await launchBrowser()
  context = await browser.newContext({ viewport: { width: 1360, height: 860 } })
  const page = await context.newPage()

  const consoleErrors = []
  const pageErrors = []
  const badResponses = []
  const hostSaveRequests = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('request', (req) => {
    if (req.url().includes('/api/plugins/remote/host-save')) {
      hostSaveRequests.push({ method: req.method(), url: req.url() })
    }
  })
  page.on('response', (res) => {
    if (res.status() >= 400) {
      badResponses.push(`${res.status()} ${res.url()}`)
    }
  })

  const workbenchUrl = await apHost.mintWorkbenchUrl('remote')
  await page.goto(workbenchUrl, { waitUntil: 'networkidle' })

  // 1. Seed patch host is visible with `patch` badge and write buttons are ENABLED
  await page.waitForSelector('[data-host-alias="seed"]', { timeout: 10_000 })
  const seedOrigin = await page.getAttribute('[data-host-alias="seed"]', 'data-host-origin')
  assert.equal(seedOrigin, 'patch')
  assert.equal(await page.isDisabled('.remote-new-host-btn'), false, '+ New button must be enabled even when config.hosts exists')
  console.log('  ✓ 1. Patch baseline host rendered with Layer Overlay write controls unlocked')

  // 2. Create new host via modal -> Test Connection inside modal -> Save via POST (no password in URL)
  await page.click('.remote-new-host-btn')
  const dialog = page.locator('[role="dialog"]')
  await dialog.waitFor({ state: 'visible' })
  await dialog.locator('input[placeholder="app01"]').fill('e2e-live')
  await dialog.locator('input[placeholder="10.0.0.11"]').fill(fx.host)
  await dialog.locator('input[placeholder="22"]').fill(String(fx.port))
  await dialog.locator('input[placeholder="root"]').fill(fx.user)
  await dialog.locator('select').nth(1).selectOption('password')
  await dialog.locator('input[type="password"]').fill(fx.password)

  await dialog.locator('.remote-draft-test-btn').click()
  await dialog.locator('.remote-draft-test-result').waitFor({ state: 'visible', timeout: 10_000 })
  const testResultText = await dialog.locator('.remote-draft-test-result').textContent()
  assert.match(testResultText || '', /ms/)

  await dialog.locator('.remote-host-save-btn').click()
  await page.waitForSelector('[data-host-alias="e2e-live"]', { timeout: 10_000 })
  assert.ok(hostSaveRequests.length >= 1)
  assert.equal(hostSaveRequests[0].method, 'POST', 'Host save in Agent Pack Workbench must use POST')
  assert.equal(hostSaveRequests[0].url.includes(fx.password), false, 'Password must NEVER appear in request URL')
  console.log('  ✓ 2. Created host with inline Test Connection & POST JSON save (no secret in URL)')

  // 3. Run real command on newly selected host `e2e-live`
  await page.fill('textarea[placeholder*="Ctrl+Enter"]', 'echo HELLO_WORKBENCH')
  await page.click('.remote-exec-run-btn')
  await page.waitForFunction(() => document.body.innerText.includes('HELLO_WORKBENCH'), { timeout: 10_000 })
  console.log('  ✓ 3. Executed command on new host via real SSH fixture')

  // 4. Edit remote file via SFTP FilesPanel and verify persistence on disk
  await page.waitForSelector('.remote-files-row button[title="hello.txt"]', { timeout: 10_000 })
  await page.dblclick('.remote-files-row button[title="hello.txt"]')
  const editorTextarea = page.locator('textarea[aria-label]')
  await editorTextarea.waitFor({ state: 'visible', timeout: 10_000 })
  await editorTextarea.fill('edited-from-playwright-e2e\n')
  await editorTextarea.locator('..').locator('button').first().click()
  await page.waitForFunction(() => !document.querySelector('textarea[aria-label]'), { timeout: 10_000 })
  assert.equal(readFileSync(join(fx.rootDir, 'hello.txt'), 'utf8'), 'edited-from-playwright-e2e\n')
  console.log('  ✓ 4. SFTP inline file edit persisted cleanly')

  // 5. Override `seed` patch host -> verify `override` badge -> Reset back to `patch`
  await page.locator('[data-host-alias="seed"] .remote-host-edit-btn').click()
  const editDialog = page.locator('[role="dialog"]')
  await editDialog.waitFor({ state: 'visible' })
  await editDialog.locator('.remote-host-save-btn').click()
  await page.waitForFunction(
    () => document.querySelector('[data-host-alias="seed"]')?.getAttribute('data-host-origin') === 'override',
    { timeout: 10_000 },
  )
  await page.locator('[data-host-alias="seed"] .remote-host-reset-btn').click()
  await page.waitForFunction(
    () => document.querySelector('[data-host-alias="seed"]')?.getAttribute('data-host-origin') === 'patch',
    { timeout: 10_000 },
  )
  console.log('  ✓ 5. Patch host override and one-click Reset to patch baseline verified')

  // 6. Real-time Agent -> UI SSE Sync: Agent calls remote_host_save via MCP while browser stays open
  const mcpRes = await apHost.mcpCall('tools/call', {
    name: 'remote_host_save',
    arguments: {
      alias: 'ai-synced',
      host: fx.host,
      port: fx.port,
      user: fx.user,
      auth: 'password',
      secret: fx.password,
    },
  }, 50)
  assert.equal(mcpRes.body.result.isError, undefined)
  await page.waitForSelector('[data-host-alias="ai-synced"]', { timeout: 6_000 })
  console.log('  ✓ 6. Live Agent MCP -> UI SSE sync updated browser host list without reload')

  // 7. Switch language EN <-> 中文 and verify layout integrity (no horizontal overflow)
  await page.click('.remote-lang-btn')
  await page.waitForFunction(() => document.body.innerText.includes('Test') || document.body.innerText.includes('Remote hosts'), { timeout: 5_000 })
  await page.click('.remote-lang-btn')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(overflow <= 2, `Unexpected horizontal overflow: ${overflow}px`)

  assert.equal(badResponses.length, 0, `Unexpected HTTP >=400 responses:\n${badResponses.join('\n')}`)
  assert.equal(consoleErrors.length, 0, `Console errors detected:\n${consoleErrors.join('\n')}`)
  assert.equal(pageErrors.length, 0, `Page errors detected:\n${pageErrors.join('\n')}`)
  console.log('  ✓ 7. Bilingual toggle, zero overflow, zero console/page/HTTP errors')
  console.log('\nremote-workbench E2E passed: 7 journeys.')
} catch (error) {
  console.error('FAIL remote-workbench E2E:', error?.stack || error?.message || error)
  process.exitCode = 1
} finally {
  if (context) await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))])
  if (browser) await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))])
  if (apHost) await apHost.close().catch(() => {})
  await fx.close().catch(() => {})
  process.exit(process.exitCode || 0)
}
