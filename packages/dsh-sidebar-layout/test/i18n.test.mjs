/**
 * v2.0.0 国际化与发版完整性测试（@hongmaple0820/dsh-sidebar-layout）：
 * 1. 验证 package.json 版本、files 清单存在性与零运行时依赖；
 * 2. 验证 locale/zh.json 与 locale/en.json 键完全对等并符合 DSH meta 约定；
 * 3. 在沙盒加载 client.js I18N 字典与 getLang/tr，校验 100% 键/类型对等及全部 tr() 调用点。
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
  const start = src.indexOf('const I18N = {')
  const end = src.indexOf('/* ── SVG Icons')
  assert.ok(start > 0 && end > start, '应在 client.js 中定位到 I18N 与 getLang/tr 片段')
  const snippet = src.slice(start, end)
  const sandbox = {
    document: { documentElement: { lang: docLang } },
    navigator: { language: navLang },
    result: null,
  }
  vm.runInNewContext(`${snippet}\nresult = { I18N, getLang, tr };`, sandbox)
  return sandbox.result
}

test('package.json v2.1.0：版本、files 清单存在性与零运行依赖', () => {
  const pkg = JSON.parse(readFileSync(join(PKG_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@hongmaple0820/dsh-sidebar-layout')
  assert.equal(pkg.version, '2.1.0')
  assert.equal(pkg.dependencies, undefined)
  assert.ok(Array.isArray(pkg.files) && pkg.files.length >= 6)
  for (const rel of pkg.files) {
    if (rel.includes('*')) continue
    assert.ok(existsSync(join(PKG_DIR, rel)), `files 清单缺少文件: ${rel}`)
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
})

test('client.js I18N.zh 与 I18N.en 100% 键/类型对等并覆盖全部 tr() 调用点', () => {
  const { I18N } = loadClientI18n()
  const zhKeys = Object.keys(I18N.zh).sort()
  const enKeys = Object.keys(I18N.en).sort()
  assert.deepEqual(zhKeys, enKeys)
  assert.ok(zhKeys.length >= 60)
  for (const k of zhKeys) {
    const zv = I18N.zh[k]
    const ev = I18N.en[k]
    assert.equal(typeof zv, typeof ev, `词条 ${k} 类型不一致`)
    if (typeof zv === 'string') {
      assert.ok(zv.trim().length > 0 && ev.trim().length > 0)
    } else if (typeof zv === 'function') {
      assert.equal(typeof zv(5), 'string')
      assert.equal(typeof ev(5), 'string')
    }
  }

  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  const used = new Set()
  for (const m of src.matchAll(/\btr\(\s*'([A-Za-z0-9_]+)'/g)) used.add(m[1])
  assert.ok(used.size >= 50)
  for (const k of used) {
    assert.ok(k in I18N.zh, `tr() 引用缺失于 I18N.zh: ${k}`)
    assert.ok(k in I18N.en, `tr() 引用缺失于 I18N.en: ${k}`)
  }
})

test('getLang 与 tr 根据宿主 document.documentElement.lang 准确切换中英文', () => {
  const zhEnv = loadClientI18n('zh-CN', 'en-US')
  assert.equal(zhEnv.getLang(), 'zh')
  assert.equal(zhEnv.tr('expandNav'), '展开导航菜单')

  const enEnv = loadClientI18n('en-US', 'zh-CN')
  assert.equal(enEnv.getLang(), 'en')
  assert.equal(enEnv.tr('expandNav'), 'Expand navigation')
  assert.equal(enEnv.tr('hiddenCount', 3), '3 hidden')
})


test('v2.1.0 新增词条覆盖未读/归档/工作区/提醒模式且中英对等', () => {
  const { I18N } = loadClientI18n()
  const required = [
    'filterUnread', 'filterRead', 'filterIdle',
    'archiveInbox', 'archiveArchived', 'archiveAll',
    'viewFlat', 'viewDate', 'viewWorkspace', 'viewCycleTitle',
    'readFilterTitle', 'archiveFilterTitle',
    'markRead', 'markUnread', 'archiveAction', 'unarchiveAction', 'workspaceNone',
    'alertsModeTitle', 'alertsPill', 'alertsCards', 'alertsOff',
  ]
  for (const key of required) {
    assert.ok(key in I18N.zh, `I18N.zh 缺少新词条: ${key}`)
    assert.ok(key in I18N.en, `I18N.en 缺少新词条: ${key}`)
    assert.ok(String(I18N.zh[key]).trim().length > 0)
    assert.ok(String(I18N.en[key]).trim().length > 0)
  }
  assert.notEqual(I18N.zh.viewDate, I18N.zh.viewWorkspace)
  assert.notEqual(I18N.zh.filterUnread, I18N.zh.filterRead)
})

test('版本一致性：package.json / client.js publicApi / README 声明同一版本', () => {
  const pkg = JSON.parse(readFileSync(join(PKG_DIR, 'package.json'), 'utf8'))
  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  assert.equal(pkg.version, '2.1.0')
  assert.ok(src.includes("version: '2.1.0'"), 'client.js publicApi should declare the same version')
  const readme = readFileSync(join(PKG_DIR, 'README.md'), 'utf8')
  assert.ok(readme.includes('2.1.0'), 'README must describe v2.1.0')
})