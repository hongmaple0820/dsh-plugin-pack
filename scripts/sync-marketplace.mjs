#!/usr/bin/env node
/**
 * 单一源 → 多 agent 平台清单 + 双语展示文档生成器（零第三方依赖，三项目共用）。
 *
 * 源头：catalog/source.json —— 作者、star、图片、教程、双语描述只在这里维护。
 * 产物：由 source.platforms 决定，可含
 *   - marketplace.json                （根 / ZCode 通用清单）
 *   - .claude-plugin/marketplace.json （Claude Code 市场）
 *   - .claude-plugin/plugin.json      （Claude Code 单插件元数据）
 *   - .antigravity-plugin/marketplace.json（Antigravity 市场）
 *   - catalog/LISTING.md / LISTING.en.md（双语展示文档，面向商店 / 社区帖）
 *
 * `npm run marketplace:sync` 写盘；`npm run marketplace:check` 逐字校验产物与源一致，
 * 任何平台清单被手工改过都会失败，从机制上根治"多份清单各自漂移、不更新不同步"。
 *
 * 生成逻辑位于 packages/dsh-agent-pack/lib/catalog-marketplace.js，与
 * adapters.js 的 exportRepoMarketplace 共用同一份实现。
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { syncCatalogMarketplace } from '../packages/dsh-agent-pack/lib/catalog-marketplace.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const checkOnly = process.argv.includes('--check')

let result
try {
  result = syncCatalogMarketplace({ root: ROOT, checkOnly })
} catch (err) {
  console.error(err.message)
  process.exit(1)
}

let failed = false
for (const r of result.results) {
  if (checkOnly) {
    if (!r.ok) {
      console.error(`✗ ${r.file} 与 catalog/source.json 不一致，请运行 npm run marketplace:sync`)
      failed = true
    } else {
      console.log(`✓ ${r.file}`)
    }
  } else {
    console.log(`→ ${r.file}`)
  }
}

if (checkOnly) {
  if (failed) process.exit(1)
  console.log(`平台清单与展示文档均与源一致（${result.results.length} 个产物）`)
} else {
  console.log(`已生成 ${result.results.length} 个产物（源：catalog/source.json）`)
}
