import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PKG_DIR = path.resolve(__dirname, '..')

function flattenKeys(obj, prefix = '') {
  const out = []
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...flattenKeys(v, key))
    } else {
      out.push(key)
    }
  }
  return out.sort()
}

function loadClientModule(initialLang = 'zh-CN') {
  const src = fs.readFileSync(path.join(PKG_DIR, 'client.js'), 'utf8')
  let captured = null
  const React = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useRef: (val) => ({ current: val }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
  }
  const storage = new Map()
  const sandboxDoc = {
    documentElement: { lang: initialLang },
    querySelector: () => null,
    createElement: () => ({ id: '', dataset: {}, textContent: '', remove: () => {} }),
    head: { appendChild: () => {} },
  }
  const loaderWin = {
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    location: { origin: 'http://127.0.0.1:17173', hash: '' },
    __ModuleLoader__: {
      load(def) {
        captured = def
      },
    },
  }
  new Function('window', 'document', 'navigator', src)(loaderWin, sandboxDoc, { language: initialLang })
  assert.ok(captured && typeof captured.factory === 'function', 'client.js must register ModuleLoader factory')
  const mod = captured.factory((name) => {
    if (name === 'react') return React
    throw new Error('Unexpected require: ' + name)
  })
  return { mod, sandboxDoc, storage }
}

test('dsh-cicd package manifest v3.1.0 and files exist', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@hongmaple0820/dsh-cicd')
  assert.equal(pkg.version, '3.1.0')
  assert.deepEqual(Object.keys(pkg.dependencies || {}), ['@hongmaple0820/dsh-agent-pack'])
  assert.equal(pkg.bin?.['dsh-cicd'], 'bin/mcp.mjs')
  for (const entry of ['index.js', 'client.js', 'lib', 'bin/runner.mjs', 'cordis.patch.yml', 'locale/*.json', 'icon.svg', 'README.md']) {
    assert.ok(pkg.files.includes(entry), `package.json files missing ${entry}`)
  }
  assert.ok(fs.existsSync(path.join(PKG_DIR, 'locale', 'zh.json')))
  assert.ok(fs.existsSync(path.join(PKG_DIR, 'locale', 'en.json')))
  assert.ok(fs.existsSync(path.join(PKG_DIR, 'README.md')))
})

test('locale/zh.json and locale/en.json have 100% key parity and bilingual labels', () => {
  const zh = JSON.parse(fs.readFileSync(path.join(PKG_DIR, 'locale', 'zh.json'), 'utf8'))
  const en = JSON.parse(fs.readFileSync(path.join(PKG_DIR, 'locale', 'en.json'), 'utf8'))
  assert.deepEqual(flattenKeys(zh), flattenKeys(en))
  assert.equal(zh.meta.title, '流水线')
  assert.equal(en.meta.title, 'Pipelines')
})

function stripJsComments(source) {
  let out = ''
  let quote = null
  let esc = false
  let inLineComment = false
  let inBlockComment = false
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i]
    const next = source[i + 1]
    if (inLineComment) {
      if (ch === '\n') { inLineComment = false; out += ch }
      continue
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') { inBlockComment = false; i += 1 }
      continue
    }
    if (quote) {
      out += ch
      if (esc) { esc = false; continue }
      if (ch === '\\') { esc = true; continue }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '/' && next === '/') { inLineComment = true; i += 1; continue }
    if (ch === '/' && next === '*') { inBlockComment = true; i += 1; continue }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch
    out += ch
  }
  return out
}

test('client.js EN_DICT covers every static CJK UI string and has zero untranslated UI entries', () => {
  const src = fs.readFileSync(path.join(PKG_DIR, 'client.js'), 'utf8')
  const noComments = stripJsComments(src)
  const { mod, sandboxDoc } = loadClientModule('en-US')
  assert.ok(mod.internals && mod.internals.EN_DICT, 'internals.EN_DICT must be exported')
  const { EN_DICT, translateUiText } = mod.internals

  // Check EN_DICT keys cover every extracted static CJK UI literal (excluding EN_DICT & EN_PATTERNS section itself)
  const dictStart = src.indexOf('const EN_DICT =')
  const wrapEnd = src.indexOf('const STYLE_ID =')
  assert.ok(dictStart > 0 && wrapEnd > dictStart)
  const appCodeOnly = stripJsComments(src.slice(0, dictStart) + '\n' + src.slice(wrapEnd))
  const literals = new Set()
  for (const m of appCodeOnly.matchAll(/(['"])((?:\\.|(?!\1)[^\\\n])*[\u4e00-\u9fff](?:\\.|(?!\1)[^\\\n])*)\1/g)) {
    literals.add(m[2])
  }
  assert.ok(literals.size >= 800, `Expected full UI string catalog, got ${literals.size}`)

  // Activate en mode inside translateUiText via EN_DICT direct test & rendered h() check
  sandboxDoc.documentElement.lang = 'en-US'
  const ALLOWED_BILINGUAL = new Set(['中文', 'Switch Language (中文 / English)', '切换语言（中文 / English）'])
  for (const lit of literals) {
    if (ALLOWED_BILINGUAL.has(lit) || lit.includes('${')) continue
    assert.ok(Object.prototype.hasOwnProperty.call(EN_DICT, lit), `Missing EN_DICT entry for: ${lit}`)
    assert.equal(/[\u4e00-\u9fff]/.test(EN_DICT[lit]), false, `EN_DICT translation still contains CJK for: ${lit}`)
  }
  assert.ok(EN_DICT['数据来自 Host 的 /api/plugins/cicd/*；命令在 Host 本机执行，部署经 dsh-remote 的 SSH 通道送达目标机。'])
  assert.equal(typeof translateUiText, 'function')
  assert.ok(noComments.includes('MutationObserver'))
})

test('apply() registers localized sidebar & betterSidebar labels reflecting <html lang> and localStorage override', () => {
  const { mod, sandboxDoc, storage } = loadClientModule('zh-CN')
  const registered = []
  const bsTabs = []
  const fakeCtx = {
    effect: (fn) => fn(),
    inject: (deps, cb) => {
      if (Array.isArray(deps) && deps.includes('betterSidebar')) {
        cb({
          betterSidebar: { registerTab: (tab) => { bsTabs.push(tab); return () => {} } },
          effect: (fn) => fn(),
        })
      }
    },
    slots: {
      inject: (_name, fn) => fn(),
      register: (meta) => {
        registered.push(meta)
        return () => {}
      },
    },
  }
  mod.apply(fakeCtx)
  const sidebarEntry = registered.find((r) => r.name === 'sidebar.panellist' && r.id === 'cicd')
  assert.ok(sidebarEntry && typeof sidebarEntry.label === 'function')
  assert.equal(bsTabs.length, 1)

  sandboxDoc.documentElement.lang = 'zh-CN'
  assert.equal(sidebarEntry.label(), '流水线')
  assert.equal(bsTabs[0].title(), '流水线')

  sandboxDoc.documentElement.lang = 'en-US'
  assert.equal(sidebarEntry.label(), 'Pipelines')
  assert.equal(bsTabs[0].title(), 'Pipelines')

  storage.set('dsh.cicd.lang', 'zh')
  assert.equal(sidebarEntry.label(), '流水线')
})

test('README documents v3.0.0, i18n support, and clean installation paths', () => {
  const readme = fs.readFileSync(path.join(PKG_DIR, 'README.md'), 'utf8')
  assert.match(readme, /v3\.0\.0/)
  assert.match(readme, /<path-to-repo>\/packages\/dsh-cicd/)
  assert.match(readme, /## Internationalization/)
  assert.match(readme, /## 国际化（中英双语）/)
  assert.equal(/(?:^|[^\w])(?:[EF]:[\\/]|file:\/\/\/[A-Z]:)/i.test(readme), false, 'README must not contain personal repo drive paths')
})
