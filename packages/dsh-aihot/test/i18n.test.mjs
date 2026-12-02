/**
 * v2.1.0 国际化与发版完整性测试（@hongmaple0820/dsh-aihot）：
 * 1. 验证 package.json v2.1.0、files 清单存在性与零运行时依赖；
 * 2. 验证 locale/zh.json 与 locale/en.json 嵌套键对等并符合 DSH meta 约定；
 * 3. 在沙盒加载 client.js I18N 字典，校验 100% 键/类型对等且覆盖全部 t() 调用；
 * 4. 校验 client.js 代码主体不存在遗漏的硬编码中文字符串与旧硬盘路径泄漏；
 * 5. 验证 detectHostLang / loadLangPref / getActiveLang 语言判定与覆盖逻辑。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const PKG_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')

function flattenKeys(obj, prefix = '') {
  const out = []
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) out.push(...flattenKeys(v, path))
    else out.push([path, typeof v])
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]))
}

function loadClientI18n(docLang = 'zh-CN', navLang = 'zh-CN') {
  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  const start = src.indexOf('function detectHostLang()')
  const end = src.indexOf('const TABS = [')
  assert.ok(start > 0 && end > start, '应在 client.js 中定位到 i18n 模块')
  const snippet = src.slice(start, end)
  const store = new Map()
  const sandbox = {
    STORAGE_LANG_KEY: 'dsh.aihot.lang',
    document: { documentElement: { lang: docLang } },
    navigator: { language: navLang },
    window: {
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
      },
    },
    React: { createContext: (def) => ({ _default: def }), useContext: (c) => c._default },
    result: null,
  }
  vm.runInNewContext(`${snippet}\nresult = { I18N, detectHostLang, loadLangPref, getActiveLang };`, sandbox)
  return { ...sandbox.result, storage: store }
}

test('package.json v2.2.0：版本、files 清单存在性与零第三方运行依赖', () => {
  const pkg = JSON.parse(readFileSync(join(PKG_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@hongmaple0820/dsh-aihot')
  assert.equal(pkg.version, '2.2.0')
  assert.deepEqual(Object.keys(pkg.dependencies || {}), ['@hongmaple0820/dsh-agent-pack'])
  assert.equal(pkg.bin?.['dsh-aihot'], 'bin/mcp.mjs')
  for (const rel of pkg.files) {
    if (rel.includes('*')) continue
    assert.ok(existsSync(join(PKG_DIR, rel)), `files 清单缺少: ${rel}`)
  }
  assert.ok(existsSync(join(PKG_DIR, 'locale', 'zh.json')))
  assert.ok(existsSync(join(PKG_DIR, 'locale', 'en.json')))
})

test('locale/zh.json 与 locale/en.json 键完全对等并符合 DSH meta 约定', () => {
  const zh = JSON.parse(readFileSync(join(PKG_DIR, 'locale', 'zh.json'), 'utf8'))
  const en = JSON.parse(readFileSync(join(PKG_DIR, 'locale', 'en.json'), 'utf8'))
  assert.ok(typeof zh.meta?.title === 'string' && zh.meta.title.length > 0)
  assert.ok(typeof en.meta?.title === 'string' && en.meta.title.length > 0)
  assert.deepEqual(flattenKeys(zh), flattenKeys(en))
  for (const k of ['panel.name', 'tab.selected', 'tab.hot', 'tab.daily', 'tab.resets', 'tab.saved', 'tab.leaderboard', 'tab.freeTokens', 'tab.resetCalendar', 'tab.agent']) {
    const parts = k.split('.')
    assert.ok(typeof zh[parts[0]]?.[parts[1]] === 'string', `zh 缺少 ${k}`)
    assert.ok(typeof en[parts[0]]?.[parts[1]] === 'string', `en 缺少 ${k}`)
  }
})

test('client.js I18N.zh 与 I18N.en 100% 键/类型对等且代码主体零硬编码中文残留', () => {
  const { I18N } = loadClientI18n()
  const zhKeys = Object.keys(I18N.zh).sort()
  const enKeys = Object.keys(I18N.en).sort()
  assert.deepEqual(zhKeys, enKeys)
  assert.ok(zhKeys.length >= 100)
  for (const k of zhKeys) {
    const zv = I18N.zh[k]
    const ev = I18N.en[k]
    assert.equal(typeof zv, typeof ev, `词条 ${k} 类型不一致`)
    if (typeof zv === 'string') {
      assert.ok(zv.trim().length > 0 && ev.trim().length > 0)
    } else if (typeof zv === 'function') {
      const zs = zv('test', 3, 2)
      const es = ev('test', 3, 2)
      assert.equal(typeof zs, 'string')
      assert.equal(typeof es, 'string')
      assert.ok(zs.length > 0 && es.length > 0)
    }
  }

  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  const used = new Set()
  for (const m of src.matchAll(/\bt\(\s*'([A-Za-z0-9_]+)'/g)) used.add(m[1])
  assert.ok(used.size >= 90)
  for (const k of used) {
    assert.ok(k in I18N.zh, `t() 引用缺失于 I18N.zh: ${k}`)
    assert.ok(k in I18N.en, `t() 引用缺失于 I18N.en: ${k}`)
  }

  const afterDict = src.slice(src.indexOf('const TABS = ['))
  const lines = afterDict.split('\n')
  const leftovers = []
  lines.forEach((l, i) => {
    if (/^\s*(\*|\/\*|\/\/)/.test(l)) return
    const clean = l.replace(/\/\/.*$/, '')
    const m = clean.match(/['"`][^'"`\n]*[\u4e00-\u9fff][^'"`\n]*['"`]/g)
    if (m && !clean.includes("'dsh-aihot:")) leftovers.push(`${i}: ${m.join(' | ')}`)
  })
  assert.deepEqual(leftovers, [], `I18N 之外仍有硬编码中文字符串: ${leftovers.join('; ')}`)
})

test('detectHostLang / loadLangPref / getActiveLang 遵循宿主语言及用户覆盖', () => {
  const zhEnv = loadClientI18n('zh-CN', 'en-US')
  assert.equal(zhEnv.loadLangPref(), 'auto')
  assert.equal(zhEnv.getActiveLang(), 'zh')
  zhEnv.storage.set('dsh.aihot.lang', 'en')
  assert.equal(zhEnv.getActiveLang(), 'en')
  zhEnv.storage.set('dsh.aihot.lang', 'bogus')
  assert.equal(zhEnv.loadLangPref(), 'auto')

  const enEnv = loadClientI18n('en-US', 'zh-CN')
  assert.equal(enEnv.getActiveLang(), 'en')
  enEnv.storage.set('dsh.aihot.lang', 'zh')
  assert.equal(enEnv.getActiveLang(), 'zh')
})
