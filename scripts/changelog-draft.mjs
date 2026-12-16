#!/usr/bin/env node
/**
 * 更新日志自动化（零第三方依赖）：
 *  - 从 git 提交记录（Conventional Commits）生成 CHANGELOG 草稿
 *  - `--write` 将草稿插入 CHANGELOG.md 并同步头部版本 / 日期
 *  - `--check` 发版前只读校验：根版本号 = package.json = docs/releases.js = CHANGELOG 标题，
 *    且每个子包版本号合法
 *
 * 用法:
 *   node scripts/changelog-draft.mjs [--version 1.1.0] [--date YYYY-MM-DD] [--from <ref>] [--to <ref>] [--last N]
 *   node scripts/changelog-draft.mjs --write
 *   node scripts/changelog-draft.mjs --check
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(HERE, '..')
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const SECTIONS = [
  { key: 'added', title: '### 新增 / Added' },
  { key: 'changed', title: '### 变更 / Changed' },
  { key: 'fixed', title: '### 修复 / Fixed' },
]

export function isValidVersion(version) {
  return typeof version === 'string' && SEMVER.test(version)
}

export function isValidDate(date) {
  return typeof date === 'string' && DATE.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
}

export function todayUtc(now = new Date()) {
  return now.toISOString().slice(0, 10)
}

/**
 * Map a Conventional Commit subject to a CHANGELOG section.
 * feat -> added, fix / revert -> fixed, everything else -> changed.
 */
export function classifyCommit(subject) {
  const line = String(subject || '').trim()
  const m = /^([A-Za-z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/.exec(line)
  if (!m) return { section: 'changed', scope: '', text: line }
  const type = m[1].toLowerCase()
  const scope = (m[2] || '').trim()
  const text = m[4].trim()
  let section = 'changed'
  if (type === 'feat') section = 'added'
  else if (type === 'fix' || type === 'revert') section = 'fixed'
  return { section, scope, text }
}

export function renderDraft(commits, { version, date }) {
  if (!isValidVersion(version)) throw new Error(`非法版本号: ${version}`)
  if (!isValidDate(date)) throw new Error(`非法日期（需 YYYY-MM-DD）: ${date}`)
  const groups = { added: [], changed: [], fixed: [] }
  const seen = new Set()
  for (const commit of commits) {
    const subject = typeof commit === 'string' ? commit : commit.subject
    const info = classifyCommit(subject)
    const line = info.scope ? `- **${info.scope}**: ${info.text}` : `- ${info.text}`
    const dedupeKey = `${info.section}\u0000${line}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    groups[info.section].push(line)
  }
  const parts = [`## ${version} - ${date}`, '']
  for (const { key, title } of SECTIONS) {
    if (!groups[key].length) continue
    parts.push(title, ...groups[key], '')
  }
  if (parts.length === 2) parts.push('### 变更 / Changed', '- 本次发版无新增提交记录（请手动补充）。', '')
  return `${parts.join('\n').trim()}\n`
}

export function parseArgs(argv = []) {
  const opts = { version: '', date: todayUtc(), from: '', to: 'HEAD', last: 0, write: false, check: false, force: false, json: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`参数 ${a} 缺少取值`)
      return argv[++i]
    }
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--version') opts.version = next()
    else if (a.startsWith('--version=')) opts.version = a.slice(10)
    else if (a === '--date') opts.date = next()
    else if (a.startsWith('--date=')) opts.date = a.slice(7)
    else if (a === '--from') opts.from = next()
    else if (a.startsWith('--from=')) opts.from = a.slice(7)
    else if (a === '--to') opts.to = next()
    else if (a.startsWith('--to=')) opts.to = a.slice(5)
    else if (a === '--last') opts.last = Number(next())
    else if (a.startsWith('--last=')) opts.last = Number(a.slice(7))
    else if (a === '--write') opts.write = true
    else if (a === '--check') opts.check = true
    else if (a === '--force') opts.force = true
    else if (a === '--json') opts.json = true
    else throw new Error(`未知参数: ${a}`)
  }
  if (opts.last && (!Number.isInteger(opts.last) || opts.last < 1)) throw new Error('--last 必须为正整数')
  if (opts.write && opts.check) throw new Error('--write 与 --check 不能同时使用')
  return opts
}

function git(root, args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim()
  } catch {
    return ''
  }
}

export function latestTag(root = REPO_ROOT) {
  return git(root, ['describe', '--tags', '--abbrev=0']) || ''
}

export function collectCommits({ root = REPO_ROOT, from = '', to = 'HEAD', last = 0 } = {}) {
  let range = to
  if (last) {
    range = `${to}~${last}..${to}`
  } else if (from) {
    range = `${from}..${to}`
  } else {
    const tag = latestTag(root)
    range = tag ? `${tag}..${to}` : to
  }
  const raw = git(root, ['log', '--no-merges', '--reverse', '--format=%h%x09%s', range])
  if (!raw) return []
  return raw.split(/\r?\n/).filter(Boolean).map((line) => {
    const idx = line.indexOf('\t')
    return idx < 0 ? { sha: line, subject: line } : { sha: line.slice(0, idx), subject: line.slice(idx + 1) }
  })
}

export function readPackageVersion(root = REPO_ROOT) {
  const file = join(root, 'package.json')
  if (!existsSync(file)) return ''
  try {
    return JSON.parse(readFileSync(file, 'utf8')).version || ''
  } catch {
    return ''
  }
}

export function insertDraft(changelog, draft, { version, date, force = false } = {}) {
  const eol = changelog.includes('\r\n') ? '\r\n' : '\n'
  const text = changelog.replace(/\r\n/g, '\n')
  const headingRe = new RegExp(`^## ${version.replace(/\./g, '\\.')} - \\d{4}-\\d{2}-\\d{2}$`, 'm')
  if (!force && headingRe.test(text)) throw new Error(`CHANGELOG.md 已存在 ${version} 的标题；如需重写请加 --force`)
  const block = `${draft.trim()}\n\n---\n\n`
  const firstReleased = /^## \d+\.\d+\.\d+ - \d{4}-\d{2}-\d{2}$/m.exec(text)
  let next
  if (firstReleased) {
    next = `${text.slice(0, firstReleased.index)}${block}${text.slice(firstReleased.index)}`
  } else {
    next = `${text.trimEnd()}\n\n---\n\n${block.trimEnd()}\n`
  }
  const headerRe = /(\*\*当前版本 \/ Current version:\*\* `)[^`]+(` · \*\*最后更新 \/ Last updated:\*\* )\d{4}-\d{2}-\d{2}/
  if (headerRe.test(next)) next = next.replace(headerRe, `$1${version}$2${date}`)
  return eol === '\r\n' ? next.replace(/\n/g, '\r\n') : next
}

export function validateReleaseMeta(root = REPO_ROOT) {
  const errors = []
  const pkgVersion = readPackageVersion(root)
  if (!isValidVersion(pkgVersion)) errors.push(`package.json 版本号非法: ${pkgVersion || '(缺失)'}`)

  const releasesFile = join(root, 'docs', 'releases.js')
  const releases = existsSync(releasesFile) ? readFileSync(releasesFile, 'utf8') : ''
  const current = /current:\s*'([^']+)'/.exec(releases)?.[1] || ''
  if (!current) errors.push('docs/releases.js 缺少 current 字段')
  else if (current !== pkgVersion) errors.push(`docs/releases.js current=${current} 与 package.json=${pkgVersion} 不一致`)

  const changelogFile = join(root, 'CHANGELOG.md')
  const changelog = existsSync(changelogFile) ? readFileSync(changelogFile, 'utf8').replace(/\r\n/g, '\n') : ''
  if (!changelog) errors.push('CHANGELOG.md 缺失')
  else {
    if (/^## \[/m.test(changelog)) errors.push('CHANGELOG.md 标题不能带方括号，应为 `## <version> - YYYY-MM-DD`')
    if (pkgVersion) {
      const escaped = pkgVersion.replace(/\./g, '\\.')
      const hasHeading = new RegExp(`^## ${escaped} - \\d{4}-\\d{2}-\\d{2}$`, 'm').test(changelog)
      if (!hasHeading) errors.push(`CHANGELOG.md 缺少当前版本标题 \`## ${pkgVersion} - YYYY-MM-DD\`（可先运行 node scripts/changelog-draft.mjs --write）`)
      const hasEntry = new RegExp(`version:\\s*'${escaped}'`).test(releases)
      if (!hasEntry) errors.push(`docs/releases.js changelog 缺少 ${pkgVersion} 条目`)
    }
  }

  const pkgDir = join(root, 'packages')
  if (existsSync(pkgDir)) {
    for (const entry of readdirSync(pkgDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const file = join(pkgDir, entry.name, 'package.json')
      if (!existsSync(file)) continue
      try {
        const meta = JSON.parse(readFileSync(file, 'utf8'))
        if (!isValidVersion(meta.version)) errors.push(`packages/${entry.name}/package.json 版本号非法: ${meta.version || '(缺失)'}`)
      } catch {
        errors.push(`packages/${entry.name}/package.json 无法解析`)
      }
    }
  }
  return { ok: errors.length === 0, version: pkgVersion, errors }
}

function printHelp() {
  console.log(`
更新日志自动化：从 git 提交记录生成 CHANGELOG 草稿，并在发版前校验版本一致性。

用法:
  node scripts/changelog-draft.mjs [选项]        打印草稿到 stdout
  node scripts/changelog-draft.mjs --write       写入 CHANGELOG.md（同步头部版本与日期）
  node scripts/changelog-draft.mjs --check       发版前只读校验（版本号 / releases.js / CHANGELOG）

选项:
  --version <semver>  目标版本（默认读取根 package.json；必须与其一致）
  --date <YYYY-MM-DD> 发布日期（默认 UTC 当天）
  --from <ref>        起始提交（默认最近一个 git tag；没有 tag 则取全部历史）
  --to <ref>          结束提交（默认 HEAD）
  --last <n>          只取最近 n 条提交（优先于 --from）
  --force             允许覆盖已存在的同版本标题（仅 --write）
  --json              以 JSON 输出（草稿或校验结果）
`.trim())
}

export function runChangelogCli(argv = process.argv.slice(2), root = REPO_ROOT) {
  const opts = parseArgs(argv)
  if (opts.help) {
    printHelp()
    return { ok: true, help: true }
  }
  if (opts.check) {
    const res = validateReleaseMeta(root)
    if (opts.json) console.log(JSON.stringify(res, null, 2))
    else if (res.ok) console.log(`changelog:check OK — version=${res.version} package.json / docs/releases.js / CHANGELOG.md 对齐`)
    else for (const e of res.errors) console.error(`✗ ${e}`)
    if (!res.ok) process.exitCode = 1
    return res
  }

  const pkgVersion = readPackageVersion(root)
  const version = opts.version || pkgVersion
  if (!isValidVersion(version)) throw new Error(`非法版本号: ${version || '(空)'}`)
  if (pkgVersion && version !== pkgVersion) {
    throw new Error(`--version=${version} 与根 package.json=${pkgVersion} 不一致；请先同步版本号再生成/写入 CHANGELOG`)
  }
  if (!isValidDate(opts.date)) throw new Error(`非法日期（需 YYYY-MM-DD）: ${opts.date}`)

  const commits = collectCommits({ root, from: opts.from, to: opts.to, last: opts.last })
  const draft = renderDraft(commits, { version, date: opts.date })
  if (opts.json) {
    console.log(JSON.stringify({ version, date: opts.date, commits: commits.length, draft }, null, 2))
  } else if (opts.write) {
    const file = join(root, 'CHANGELOG.md')
    if (!existsSync(file)) throw new Error('CHANGELOG.md 不存在')
    const next = insertDraft(readFileSync(file, 'utf8'), draft, { version, date: opts.date, force: opts.force })
    writeFileSync(file, next, 'utf8')
    console.log(`changelog:write OK — ${commits.length} commit(s) -> CHANGELOG.md ${version} (${opts.date})`)
  } else {
    console.log(draft.trimEnd())
  }
  return { ok: true, version, date: opts.date, commits: commits.length, draft }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runChangelogCli()
  } catch (err) {
    console.error(`✗ ${err?.message || err}`)
    process.exit(1)
  }
}
