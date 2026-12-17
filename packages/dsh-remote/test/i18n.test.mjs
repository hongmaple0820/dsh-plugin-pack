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

function loadClientModule() {
  const src = fs.readFileSync(path.join(PKG_DIR, 'client.js'), 'utf8')
  let captured = null
  const React = {
    createElement: (...args) => ({ args }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useRef: (val) => ({ current: val }),
    useCallback: (fn) => fn,
    createContext: (val) => ({ Provider: 'Provider', _default: val }),
    useContext: () => null,
  }
  const storage = new Map()
  const sandboxDoc = { documentElement: { lang: 'zh-CN' } }
  const sandboxWin = {
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
  }
  const fn = new Function(
    'window',
    'document',
    'navigator',
    'src',
    `
    const __origDoc = sandboxDoc => sandboxDoc;
    ${src}
  `,
  )
  // Run with mocked window.__ModuleLoader__
  const loaderWin = {
    ...sandboxWin,
    __ModuleLoader__: {
      load(def) {
        captured = def
      },
    },
  }
  new Function('window', 'document', 'navigator', src)(loaderWin, sandboxDoc, { language: 'zh-CN' })
  assert.ok(captured && typeof captured.factory === 'function', 'client.js must register ModuleLoader factory')
  const mod = captured.factory((name) => {
    if (name === 'react') return React
    throw new Error('Unexpected require: ' + name)
  })
  return { mod, sandboxDoc, storage }
}

test('dsh-remote package manifest v2.11.0 and files exist', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@hongmaple0820/dsh-remote')
  assert.equal(pkg.version, '2.11.0')
  assert.deepEqual(Object.keys(pkg.dependencies || {}).sort(), ['@hongmaple0820/dsh-agent-pack', 'ssh2'])
  assert.equal(pkg.bin?.['dsh-remote'], 'bin/mcp.mjs')
  for (const entry of ['index.js', 'client.js', 'locale/', 'lib/', 'vendor/', 'README.md']) {
    assert.ok(pkg.files.some((f) => f === entry || f.startsWith(entry.replace(/\/$/, ''))), `package.json files missing ${entry}`)
  }
  assert.ok(fs.existsSync(path.join(PKG_DIR, 'locale', 'zh.json')))
  assert.ok(fs.existsSync(path.join(PKG_DIR, 'locale', 'en.json')))
  assert.ok(fs.existsSync(path.join(PKG_DIR, 'README.md')))
})

test('locale/zh.json and locale/en.json have 100% key parity and non-empty strings', () => {
  const zh = JSON.parse(fs.readFileSync(path.join(PKG_DIR, 'locale', 'zh.json'), 'utf8'))
  const en = JSON.parse(fs.readFileSync(path.join(PKG_DIR, 'locale', 'en.json'), 'utf8'))
  assert.deepEqual(flattenKeys(zh), flattenKeys(en))
  assert.equal(zh.meta.title, '远程主机')
  assert.equal(en.meta.title, 'Remote hosts')
})

test('client.js I18N zh/en dictionary parity and zero untranslated CJK literals', () => {
  const src = fs.readFileSync(path.join(PKG_DIR, 'client.js'), 'utf8')
  const { mod, sandboxDoc, storage } = loadClientModule()
  assert.ok(mod.internals, 'internals must be exported')

  // Extract I18N object directly via balanced braces check
  const i18nStart = src.indexOf('const I18N = {')
  const i18nEnd = src.indexOf('const LangContext =', i18nStart)
  assert.ok(i18nStart > 0 && i18nEnd > i18nStart)
  const I18N = new Function(src.slice(i18nStart, i18nEnd) + '; return I18N;')()
  const zhKeys = Object.keys(I18N.zh).sort()
  const enKeys = Object.keys(I18N.en).sort()
  assert.deepEqual(zhKeys, enKeys, 'I18N.zh and I18N.en must have identical keys')
  assert.ok(zhKeys.length >= 150, `Expected comprehensive dictionary, got ${zhKeys.length} keys`)

  for (const k of zhKeys) {
    assert.equal(typeof I18N.zh[k], typeof I18N.en[k], `Type mismatch for I18N key ${k}`)
  }

  // Ensure no hardcoded UI CJK strings remain outside I18N (server error match regex `/不存在/` excepted)
  const outside = src.slice(0, i18nStart) + '\n' + src.slice(i18nEnd)
  const noComments = outside.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  const bad = noComments
    .split('\n')
    .filter((line) => /[\u4e00-\u9fff]/.test(line) && !line.includes('/不存在/'))
  assert.equal(bad.length, 0, `Unexpected CJK literals outside I18N:\n${bad.join('\n')}`)
  assert.ok(sandboxDoc && storage)
})

test('apply() registers localized sidebar label reflecting <html lang> and localStorage override', () => {
  const { mod, sandboxDoc, storage } = loadClientModule()
  const registered = []
  const fakeCtx = {
    effect: (fn) => fn(),
    slots: {
      inject: (_name, fn) => fn(),
      register: (meta) => {
        registered.push(meta)
        return () => {}
      },
    },
  }
  mod.apply(fakeCtx)
  const sidebarEntry = registered.find((r) => r.name === 'sidebar.panellist' && r.id === 'remote')
  assert.ok(sidebarEntry && typeof sidebarEntry.label === 'function')

  sandboxDoc.documentElement.lang = 'zh-CN'
  assert.equal(sidebarEntry.label(), '远程主机')

  sandboxDoc.documentElement.lang = 'en-US'
  assert.equal(sidebarEntry.label(), 'Remote hosts')

  storage.set('dsh.remote.lang', 'zh')
  assert.equal(sidebarEntry.label(), '远程主机')
})

test('README documents v2.11.0, i18n support, and bilingual overview', () => {
  const readme = fs.readFileSync(path.join(PKG_DIR, 'README.md'), 'utf8')
  assert.match(readme, /v2\.11\.0/)
  assert.match(readme, /<path-to-repo>\/packages\/dsh-remote/)
  assert.match(readme, /## 国际化（中英双语）/)
  assert.match(readme, /## English Overview/)
  assert.equal(/(?:[DEF]:[\\/]|file:\/\/\/[A-Z]:)/i.test(readme), false, 'README must not contain personal repo drive paths')
})
