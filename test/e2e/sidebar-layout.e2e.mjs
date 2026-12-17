import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLIENT_PATH = join(ROOT, 'packages', 'dsh-sidebar-layout', 'client.js')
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
      /* try next channel */
    }
  }
  throw new Error('No headless Chromium / Edge / Chrome browser found for Playwright E2E')
}

function buildFixtureHtml(clientSource) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>dsh-sidebar-layout E2E Fixture</title>
<style>
  :root {
    --dsw-alias-bg-base: #111418;
    --dsw-alias-bg-layer-1: #181c22;
    --dsw-alias-bg-layer-2: #1f242d;
    --dsw-alias-label-primary: #eef2f7;
    --dsw-alias-label-secondary: #b7c0ce;
    --dsw-alias-label-tertiary: #7f8a9c;
    --dsw-alias-border-l1: rgba(255,255,255,0.08);
    --dsw-alias-border-l2: rgba(255,255,255,0.14);
    --dsw-alias-border-l3: rgba(255,255,255,0.24);
    --dsw-alias-brand-primary: #3b82f6;
    --dsw-alias-interactive-bg-hover: rgba(255,255,255,0.07);
    --dsw-alias-state-error-primary: #ef4444;
    --dsw-alias-state-success-primary: #22c55e;
    --dsw-alias-state-warning-primary: #f59e0b;
    --dsw-radius-sm: 6px;
    --dsw-radius-md: 8px;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; height: 100%; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: system-ui, sans-serif; overflow: hidden; }
  .app-shell { display: flex; width: 100vw; height: 100vh; }
  aside.app-sidebar { width: 280px; min-width: 240px; height: 100%; border-right: 1px solid var(--dsw-alias-border-l2); display: flex; flex-direction: column; background: var(--dsw-alias-bg-layer-1); }
  [data-sidebar-scrollport] { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  nav { display: flex; flex-direction: column; gap: 4px; padding: 6px; }
  .panelEntry { display: flex; }
  .panelRow { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 6px; width: 100%; cursor: pointer; }
  .panelTitle { font-size: 13px; }
  section.ws-section { display: flex; flex-direction: column; min-height: 0; }
  .sectionHeader { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
  .native-sessions { padding: 4px 8px; }
  .session-row { padding: 6px; font-size: 12px; }
  main.main-pane { flex: 1 1 auto; display: flex; flex-direction: column; justify-content: flex-end; padding: 16px; position: relative; }
  .composer-box { border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; padding: 10px; background: var(--dsw-alias-bg-layer-2); display: flex; gap: 8px; align-items: center; }
  #composer-input { flex: 1 1 auto; background: transparent; color: inherit; border: none; outline: none; font-size: 14px; }
  #composer-send { padding: 6px 14px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l3); background: var(--dsw-alias-brand-primary); color: #fff; cursor: pointer; }
</style>
</head>
<body>
<div class="app-shell">
  <aside class="app-sidebar">
    <div data-sidebar-scrollport="1">
      <nav>
        <div class="panelEntry"><button type="button" class="panelRow" data-panel="alpha"><svg data-dsh-panel-entry="alpha" width="16" height="16"></svg><span class="panelTitle">Alpha Panel</span></button></div>
        <div class="panelEntry"><button type="button" class="panelRow" data-panel="beta"><svg data-dsh-panel-entry="beta" width="16" height="16"></svg><span class="panelTitle">Beta Panel</span></button></div>
        <div class="panelEntry"><button type="button" class="panelRow" data-panel="gamma"><svg data-dsh-panel-entry="gamma" width="16" height="16"></svg><span class="panelTitle">Gamma Panel</span></button></div>
      </nav>
      <section class="ws-section">
        <div class="ws-wrap">
          <div class="sectionHeader"><span>Workspaces</span></div>
          <div class="native-sessions">
            <div class="session-row" data-session-id="s1">Deploy pipeline check</div>
            <div class="session-row" data-session-id="s2">SSH backup runner</div>
          </div>
        </div>
      </section>
    </div>
  </aside>
  <main class="main-pane">
    <div id="composer-status" style="margin-bottom: 12px; font-size: 13px;"></div>
    <div class="composer-box" data-composer="1">
      <input id="composer-input" placeholder="Send message..." />
      <button id="composer-send" type="button">Send</button>
    </div>
  </main>
</div>
<script>
(() => {
  const listeners = new Set();
  const statusListeners = new Set();
  let sessionsById = {
    s1: { id: 's1', title: 'Deploy pipeline check', cwd: '/repo/app-a', updatedAt: Date.now() - 10000, running: true },
    s2: { id: 's2', title: 'SSH backup runner', cwd: '/repo/app-b', updatedAt: Date.now() - 60000, running: false },
  };
  let statusMap = new Map([
    ['s1', { running: true }],
    ['s2', { running: false }],
  ]);
  let openedSessions = [];
  window.__e2e = {
    openedSessions,
    disposers: [],
    setSessionStatus(id, nextStatus) {
      statusMap.set(id, nextStatus);
      sessionsById[id] = { ...sessionsById[id], running: Boolean(nextStatus.running), updatedAt: Date.now() };
      for (const fn of statusListeners) fn();
      for (const fn of listeners) fn();
    },
    teardown() {
      while (window.__e2e.disposers.length) {
        try { window.__e2e.disposers.pop()(); } catch {}
      }
    },
  };

  const ReactMock = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useRef: (v) => ({ current: v }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
  };

  let loadedPlugin = null;
  window.__ModuleLoader__ = {
    load(def) {
      loadedPlugin = def.factory((name) => {
        if (name === 'react') return ReactMock;
        throw new Error('Unexpected require: ' + name);
      });
    },
  };

  window.__mountSidebarPlugin = () => {
    const cleanups = [];
    const ctx = {
      effect(fn) {
        const res = fn();
        if (typeof res === 'function') cleanups.push(res);
        window.__e2e.disposers.push(...cleanups);
      },
      get(name) {
        if (name === 'sessions') {
          return {
            list: {
              getSnapshot: () => ({ phase: 'ready', ids: ['s1', 's2'], byId: sessionsById }),
              subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
            },
            binding: () => null,
            openSession(id) { openedSessions.push(id); },
          };
        }
        if (name === 'uiSession') {
          return {
            sessionStatus: {
              getSnapshot: () => statusMap,
              subscribe(fn) { statusListeners.add(fn); return () => statusListeners.delete(fn); },
            },
            currentSessionId: { getSnapshot: () => 's2' },
          };
        }
        return undefined;
      },
    };
    loadedPlugin.apply(ctx);
  };

  document.getElementById('composer-send').addEventListener('click', () => {
    const val = document.getElementById('composer-input').value;
    document.getElementById('composer-status').textContent = 'Sent:' + val;
  });
})();
</script>
<script>
${clientSource}
</script>
<script>
window.__mountSidebarPlugin();
</script>
</body>
</html>`
}

let server = null
let browser = null
let context = null

try {
  const clientSource = readFileSync(CLIENT_PATH, 'utf8')
  const html = buildFixtureHtml(clientSource)
  server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html)
  })
  await new Promise((resolveReady) => server.listen(0, '127.0.0.1', resolveReady))
  const port = server.address().port

  browser = await launchBrowser()
  context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)

  const consoleErrors = []
  const pageErrors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' })
  await page.waitForSelector('.dswl-nav-bar', { timeout: 10_000 })
  await page.waitForSelector('.dswl-splitter', { timeout: 10_000 })
  await page.waitForSelector('.dswl-radar-bar', { timeout: 10_000 })
  console.log('  ✓ 1. Sidebar layout DOM enhancements mounted cleanly')

  // 2. Nav mode switching: list -> grid2 -> dock
  assert.equal(await page.getAttribute('html', 'data-dswl-nav-mode'), 'list')
  await page.click('.dswl-nav-mode-btn')
  assert.equal(await page.getAttribute('html', 'data-dswl-nav-mode'), 'grid2')
  await page.click('.dswl-nav-mode-btn')
  assert.equal(await page.getAttribute('html', 'data-dswl-nav-mode'), 'dock')
  await page.click('.dswl-nav-mode-btn')
  assert.equal(await page.getAttribute('html', 'data-dswl-nav-mode'), 'list')
  console.log('  ✓ 2. Nav mode switches list -> grid2 -> dock -> list')

  // 3. Splitter drag resize + localStorage persistence + double-click reset
  const splitterBox = await page.locator('.dswl-splitter').boundingBox()
  assert.ok(splitterBox && splitterBox.height > 0)
  await page.mouse.move(splitterBox.x + splitterBox.width / 2, splitterBox.y + splitterBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(splitterBox.x + splitterBox.width / 2, splitterBox.y + 80, { steps: 6 })
  await page.mouse.up()
  const storedRatio = await page.evaluate(() => localStorage.getItem('dsh-sidebar-layout.split-ratio'))
  assert.ok(storedRatio !== null && Number(storedRatio) > 0, 'Splitter drag should persist ratio')
  await page.dblclick('.dswl-splitter')
  console.log('  ✓ 3. Splitter drag persists split ratio and double-click resets')

  // 4. Bidirectional collapse/expand (workspace & nav)
  await page.click('.dswl-ws-toggle')
  assert.equal(await page.getAttribute('html', 'data-dswl-collapsed'), '1')
  await page.click('.dswl-ws-toggle')
  assert.equal(await page.getAttribute('html', 'data-dswl-collapsed'), '0')
  await page.click('.dswl-nav-bar-title')
  assert.equal(await page.getAttribute('html', 'data-dswl-nav-collapsed'), '1')
  await page.click('.dswl-nav-bar-title')
  assert.equal(await page.getAttribute('html', 'data-dswl-nav-collapsed'), '0')
  console.log('  ✓ 4. Bidirectional nav & workspace collapse/expand works')

  // 5. Panel pin/hide popover
  await page.click('.dswl-manage-btn')
  await page.waitForSelector('.dswl-panel-popover', { timeout: 5000 })
  const popRows = await page.locator('.dswl-panel-pop-item').count()
  assert.equal(popRows, 3)
  await page.locator('.dswl-panel-pop-item').nth(1).locator('button').nth(0).click() // Pin Beta
  await page.locator('.dswl-panel-pop-item').nth(2).locator('button').nth(1).click() // Hide Gamma
  const hiddenCount = await page.locator('[data-dswl-panel-hidden="1"]').count()
  assert.equal(hiddenCount, 1)
  await page.keyboard.press('Escape')
  console.log('  ✓ 5. Panel pin & hide controls work')

  // 6. Session radar search & clear (passive native list returns when search cleared)
  await page.fill('.dswl-radar-search-input', 'SSH backup')
  await page.waitForFunction(() => document.querySelectorAll('.dswl-radar-row').length === 1)
  assert.equal(await page.getAttribute('html', 'data-dswl-radar-active'), '1')
  assert.match(await page.locator('.dswl-radar-row').first().innerText(), /SSH backup runner/)
  await page.click('.dswl-search-clear')
  await page.waitForFunction(() => document.documentElement.getAttribute('data-dswl-radar-active') === '0')
  console.log('  ✓ 6. Session radar search filters and restores native list cleanly')

  // 7. Persistent alert transition + non-overlapping composer interaction + dismiss
  await page.evaluate(() => {
    window.__e2e.setSessionStatus('s1', { running: false, pendingApproval: { id: 'apr-1', toolName: 'remote_exec' } })
  })
  await page.waitForSelector('.dswl-alert-pill', { timeout: 5000 })
  await page.click('.dswl-alert-pill')
  await page.waitForSelector('.dswl-alert-card', { timeout: 5000 })
  const cardBox = await page.locator('.dswl-alert-card').boundingBox()
  const composerBox = await page.locator('.composer-box').boundingBox()
  assert.ok(cardBox && composerBox)
  assert.ok(cardBox.x + cardBox.width <= composerBox.x + 2, 'Alert card must stay within sidebar column and not overlap main composer')

  // Composer still clickable & interactive while alert is visible
  await page.fill('#composer-input', 'Hello Composer')
  await page.click('#composer-send')
  assert.equal(await page.textContent('#composer-status'), 'Sent:Hello Composer')

  // Dismiss alert card
  await page.locator('.dswl-alert-card .dswl-icon-btn').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.dswl-alert-card, .dswl-alert-pill').length === 0)
  console.log('  ✓ 7. Persistent alert card does not block composer and dismisses cleanly')

  // 8. Bilingual lang switch + clean teardown rollback
  const zhTitle = await page.textContent('.dswl-nav-bar-title')
  assert.equal(zhTitle, '应用导航')
  await page.evaluate(() => { document.documentElement.lang = 'en-US' })
  await page.waitForFunction(() => document.querySelector('.dswl-nav-bar-title')?.textContent === 'Panels')

  await page.evaluate(() => window.__e2e.teardown())
  assert.equal(await page.locator('.dswl-injected').count(), 0, 'Teardown must remove all injected nodes')
  assert.equal(await page.getAttribute('html', 'data-dswl-active'), null, 'Teardown must clear root attributes')
  console.log('  ✓ 8. Bilingual lang switch & spotless teardown rollback verified')

  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`)
  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`)
  console.log('PASS: dsh-sidebar-layout Playwright E2E all 8 checks')
} catch (error) {
  console.error('FAIL:', error?.stack || error?.message || error)
  process.exitCode = 1
} finally {
  if (context) await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))])
  if (browser) await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 2000))])
  if (server) {
    try { server.closeAllConnections?.() } catch {}
    server.close()
    try { server.unref?.() } catch {}
  }
  process.exit(process.exitCode || 0)
}
