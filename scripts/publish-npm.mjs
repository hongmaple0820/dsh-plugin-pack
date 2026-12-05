#!/usr/bin/env node
/**
 * 安全封装：`npm run publish:npm` 只能是「仅发 npm」。
 * 禁止通过命令行参数覆盖为 --mode github / split（那会推送 main 与打标签）
 * 或注入 --skip-tests / --allow-dirty 绕过测试与工作区检查。
 */
import { runRelease } from './release.mjs'

const FORBIDDEN = ['--mode', '--mode=', '--skip-tests', '--allow-dirty']
const offending = process.argv.slice(2).filter((a) => FORBIDDEN.some((f) => a === f || a.startsWith(f)))
if (offending.length > 0) {
  console.error(
    `[publish:npm] 拒绝执行：该入口只允许发布 npm，不接受这些参数: ${offending.join(', ')}\n` +
      '如需完整双轨发版或纯 GitHub 离线分发，请改用：\n' +
      '  .\\release.ps1 -Mode split   （npm + GitHub 双轨）\n' +
      '  .\\release.ps1 -Mode github  （纯 GitHub 离线整包）\n' +
      '  node scripts/release.mjs --help',
  )
  process.exit(1)
}

// --mode npm-only 放在最后，确保不会被后续参数覆盖；不强制跳过测试与脏检查。
runRelease([...process.argv.slice(2), '--mode', 'npm-only']).catch((err) => {
  console.error('\n✗ 发布中断:', err?.message || err)
  process.exit(1)
})
