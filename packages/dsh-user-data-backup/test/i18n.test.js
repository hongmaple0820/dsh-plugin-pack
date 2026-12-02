/**
 * v1.0.0 国际化与发版完整性测试（@hongmaple0820/dsh-user-data-backup）：
 * 1. 验证 package.json 版本、files/构建产物存在性与零额外非 dev 运行时依赖；
 * 2. 验证 locale/zh.json 与 locale/en.json 键完全对等并符合 DSH meta 约定；
 * 3. 验证 src/client.js + remote-client.js + browser-preferences-client.js 的 en/zh 字典 100% 键对等且覆盖全部 t() 调用。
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

test('package.json v1.0.0：构建产物与清单文件齐全', () => {
  const pkg = JSON.parse(readFileSync(join(PKG_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@hongmaple0820/dsh-user-data-backup')
  assert.equal(pkg.version, '1.0.0')
  assert.equal(pkg.dependencies, undefined)
  assert.ok(existsSync(join(PKG_DIR, 'lib', 'client.js')))
  assert.ok(existsSync(join(PKG_DIR, 'lib', 'host.js')))
  assert.ok(existsSync(join(PKG_DIR, 'locale', 'zh.json')))
  assert.ok(existsSync(join(PKG_DIR, 'locale', 'en.json')))
  for (const rel of pkg.files) {
    if (rel.includes('*')) continue
    assert.ok(existsSync(join(PKG_DIR, rel)), `files 清单缺少: ${rel}`)
  }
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

test('src/*-client.js en/zh 字典 100% 键对等且覆盖全部 t() 调用点', () => {
  const c1 = readFileSync(join(PKG_DIR, 'src', 'client.js'), 'utf8')
  const c2 = readFileSync(join(PKG_DIR, 'src', 'remote-client.js'), 'utf8')
  const c3 = readFileSync(join(PKG_DIR, 'src', 'browser-preferences-client.js'), 'utf8')

  const s3 = c3.slice(c3.indexOf('export const browserCopy ='), c3.indexOf('const viewCopy =')).replace('export const browserCopy =', 'const browserCopy =')
  const s2Start = c2.indexOf('export const remoteCopy =')
  const s2End = c2.indexOf('\n}\n', s2Start) + 3
  const s2 = c2.slice(s2Start, s2End).replace('export const remoteCopy =', 'const remoteCopy =')
  const s1 = c1.slice(c1.indexOf('const copy = {'), c1.indexOf('export const inject ='))

  const sb = { res: null }
  vm.runInNewContext(`${s3}\n${s2}\n${s1}\nres = { copy };`, sb)

  const enKeys = Object.keys(sb.res.copy.en).sort()
  const zhKeys = Object.keys(sb.res.copy.zh).sort()
  assert.deepEqual(enKeys, zhKeys, 'copy.en 与 copy.zh 键集合必须完全一致')
  assert.ok(enKeys.length >= 150)

  for (const k of enKeys) {
    assert.equal(typeof sb.res.copy.en[k], 'string')
    assert.equal(typeof sb.res.copy.zh[k], 'string')
    assert.ok(sb.res.copy.en[k].trim().length > 0, `copy.en.${k} 为空`)
    assert.ok(sb.res.copy.zh[k].trim().length > 0, `copy.zh.${k} 为空`)
  }

  for (const src of [c1, c2, c3]) {
    for (const m of src.matchAll(/\bt\(\s*'([A-Za-z0-9_]+)'/g)) {
      assert.ok(m[1] in sb.res.copy.en, `缺失 copy.en.${m[1]}`)
      assert.ok(m[1] in sb.res.copy.zh, `缺失 copy.zh.${m[1]}`)
    }
  }
})
