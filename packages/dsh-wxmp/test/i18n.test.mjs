/**
 * v1.0.0 国际化与发版完整性测试：
 * 1. 验证 package.json 版本与 files 清单完整、零多余运行时依赖；
 * 2. 验证 locale/zh.json 与 locale/en.json 嵌套键结构与 DSH meta 约定完全一致；
 * 3. 在沙盒加载 client.js 并验证 I18N.zh 与 I18N.en 100% 键对等且函数/字符串类型一致；
 * 4. 校验 client.js 全部 t('...') 调用点在双语字典中均存在；
 * 5. 验证 translateReasonTag / translateTrendTag / translateTopicCountLabel / translateBlNote 真实后端标签转换；
 * 6. 验证 detectHostLang() / loadLangPref() / getActiveLang() 边界逻辑。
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

function loadClientExports(docLang = 'zh-CN', navLang = 'zh-CN') {
  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  const start = src.indexOf('function detectHostLang()')
  const end = src.indexOf('const TABS = [')
  assert.ok(start > 0 && end > start, '应在 client.js 中定位到 i18n 模块片段')
  const snippet = src.slice(start, end)
  const store = new Map()
  const sandbox = {
    STORAGE_LANG_KEY: 'dsh.wxmp.lang',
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
  vm.runInNewContext(
    `${snippet}\nresult = { I18N, detectHostLang, loadLangPref, getActiveLang, translateReasonTag, translateTrendTag, translateTopicCountLabel, translateBlNote, PACK_EN };`,
    sandbox,
  )
  return { ...sandbox.result, storage: store }
}

test('package.json v1.1.0：版本、files 清单文件存在性、exports 与零第三方依赖', () => {
  const pkg = JSON.parse(readFileSync(join(PKG_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@hongmaple0820/dsh-wxmp')
  assert.equal(pkg.version, '1.1.0')
  assert.deepEqual(Object.keys(pkg.dependencies || {}), ['@hongmaple0820/dsh-agent-pack'])
  assert.equal(pkg.bin?.['dsh-wxmp'], 'bin/mcp.mjs')
  assert.ok(pkg.description.includes('21 个 Agent 工具'))
  assert.ok(Array.isArray(pkg.files) && pkg.files.length >= 6)
  for (const rel of pkg.files) {
    if (rel.includes('*')) continue
    assert.ok(existsSync(join(PKG_DIR, rel)), `files 清单条目不存在: ${rel}`)
  }
  assert.ok(existsSync(join(PKG_DIR, 'locale', 'zh.json')))
  assert.ok(existsSync(join(PKG_DIR, 'locale', 'en.json')))
})

test('locale/zh.json 与 locale/en.json 键完全对等并符合 DSH meta 约定', () => {
  const zh = JSON.parse(readFileSync(join(PKG_DIR, 'locale', 'zh.json'), 'utf8'))
  const en = JSON.parse(readFileSync(join(PKG_DIR, 'locale', 'en.json'), 'utf8'))
  assert.ok(typeof zh.meta?.title === 'string' && zh.meta.title.length > 0)
  assert.ok(typeof en.meta?.title === 'string' && en.meta.title.length > 0)
  assert.ok(typeof zh.meta?.description === 'string' && zh.meta.description.length > 0)
  assert.ok(typeof en.meta?.description === 'string' && en.meta.description.length > 0)
  assert.deepEqual(flattenKeys(zh), flattenKeys(en))
  for (const key of ['panel.name', 'tab.articles', 'tab.hot', 'tab.subs', 'tab.tools', 'tab.system']) {
    assert.ok(typeof zh[key] === 'string' && zh[key].trim().length > 0, `zh 缺少 ${key}`)
    assert.ok(typeof en[key] === 'string' && en[key].trim().length > 0, `en 缺少 ${key}`)
  }
})

test('client.js I18N.zh 与 I18N.en 100% 键与类型对等且覆盖全部 t() 调用点', () => {
  const { I18N } = loadClientExports()
  const zhKeys = Object.keys(I18N.zh).sort()
  const enKeys = Object.keys(I18N.en).sort()
  assert.deepEqual(zhKeys, enKeys, 'I18N.zh 与 I18N.en 键集合必须完全一致')
  assert.ok(zhKeys.length >= 250, `预期丰富双语词条，当前仅 ${zhKeys.length}`)
  for (const k of zhKeys) {
    const zv = I18N.zh[k]
    const ev = I18N.en[k]
    assert.equal(typeof zv, typeof ev, `词条 ${k} 在 zh/en 中类型不一致`)
    if (typeof zv === 'string') {
      assert.ok(zv.trim().length > 0, `I18N.zh.${k} 不得为空`)
      assert.ok(ev.trim().length > 0, `I18N.en.${k} 不得为空`)
    } else if (typeof zv === 'function') {
      const sampleArgs = [3, 2, 1, 0, 'test']
      const zs = zv(...sampleArgs)
      const es = ev(...sampleArgs)
      assert.equal(typeof zs, 'string')
      assert.equal(typeof es, 'string')
      assert.ok(zs.length > 0 && es.length > 0)
    }
  }

  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  const usedKeys = new Set()
  for (const m of src.matchAll(/\bt\(\s*'([A-Za-z0-9_]+)'/g)) {
    usedKeys.add(m[1])
  }
  assert.ok(usedKeys.size >= 200, `扫描到 t() 键数量过少: ${usedKeys.size}`)
  for (const k of usedKeys) {
    assert.ok(k in I18N.zh, `client.js 引用了未定义的 I18N.zh 键: ${k}`)
    assert.ok(k in I18N.en, `client.js 引用了未定义的 I18N.en 键: ${k}`)
  }
})

test('translateReasonTag / translateTrendTag / translateTopicCountLabel / translateBlNote 映射真实后端输出', () => {
  const { translateReasonTag, translateTrendTag, translateTopicCountLabel, translateBlNote, PACK_EN } = loadClientExports()
  const samples = [
    '头条',
    '头条位',
    '24h新发',
    '近3天',
    '含完整摘要',
    '3平台共议·AI Agent',
    '4个号同议 · OpenAI',
    '高频话题 · LLM',
    '深度长文 5.2k字',
    '热度 98.5万',
    '热度 评论:2 点赞:11',
    '全网热榜 #1',
    '热度飙升 ↑12',
  ]
  for (const s of samples) {
    const en = translateReasonTag(s, 'en')
    assert.ok(en && en !== s, `reason tag "${s}" 应转为英文`)
    assert.doesNotMatch(en, /[\u4e00-\u9fff]/, `reason tag "${s}" 转译后不应残留中文: ${en}`)
    assert.equal(translateReasonTag(s, 'zh'), s)
  }

  assert.equal(translateTrendTag('新上榜', 'en'), 'New')
  assert.equal(translateTrendTag('持续霸榜', 'en'), 'Steady')
  assert.equal(translateTrendTag('飙升 ↑4', 'en'), 'Up ↑4')
  assert.equal(translateTrendTag('回落 ↓2', 'en'), 'Down ↓2')
  assert.equal(translateTrendTag('新上榜', 'zh'), '新上榜')

  assert.equal(translateTopicCountLabel('3平台·5条', 'en'), '3 platforms · 5')
  assert.equal(translateTopicCountLabel('2号·4篇', 'en'), '2 accounts · 4')
  assert.equal(translateBlNote('手动添加', 'en'), 'Manually added')
  assert.match(translateBlNote('在订阅页手动加入黑名单（暂停轮询）', 'en'), /Manually blacklisted/)
  assert.equal(Object.keys(PACK_EN).length, 5)
})

test('detectHostLang / loadLangPref / getActiveLang 遵循宿主语言及边界值回退', () => {
  const zhEnv = loadClientExports('zh-CN', 'en-US')
  assert.equal(zhEnv.loadLangPref(), 'auto')
  assert.equal(zhEnv.detectHostLang(), 'zh')
  assert.equal(zhEnv.getActiveLang(), 'zh')
  zhEnv.storage.set('dsh.wxmp.lang', 'en')
  assert.equal(zhEnv.loadLangPref(), 'en')
  assert.equal(zhEnv.getActiveLang(), 'en')
  zhEnv.storage.set('dsh.wxmp.lang', 'invalid-lang')
  assert.equal(zhEnv.loadLangPref(), 'auto')
  assert.equal(zhEnv.getActiveLang(), 'zh')

  const enEnv = loadClientExports('en-US', 'zh-CN')
  assert.equal(enEnv.detectHostLang(), 'en')
  assert.equal(enEnv.getActiveLang(), 'en')
  enEnv.storage.set('dsh.wxmp.lang', 'zh')
  assert.equal(enEnv.getActiveLang(), 'zh')
  enEnv.storage.set('dsh.wxmp.lang', 'auto')
  assert.equal(enEnv.getActiveLang(), 'en')
})
