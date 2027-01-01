#!/usr/bin/env node
/**
 * 文档健康门禁：命令与版本对齐源码、双语 i18n 完整、DOM 契约齐全、
 * 预渲染页面与仓库原文同源、发版版本与官网一致。零第三方依赖。
 */
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { resolveBundles } from '../packages/dsh-agent-pack/lib/adapters.js'
import { buildPluginDocFiles } from '../packages/dsh-agent-pack/lib/plugin-docs.js'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const selfTest = process.argv.includes('--self-test')
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex')
// Match docs-pages.mjs: hash and parse LF-normalised content regardless of checkout EOL.
const normalizeEol = (text) => text.replace(/\r\n/g, '\n')
const read = (root, rel) => (existsSync(join(root, rel)) ? normalizeEol(readFileSync(join(root, rel), 'utf8')) : '')
const matches = (text, re) => Array.from(text.matchAll(re))

const WATCHED = [
  'package.json', 'CHANGELOG.md', 'ROADMAP.md', 'README.md', 'LICENSE',
  '.github/README.md', '.github/README.zh-CN.md', 'CONTRIBUTING.md', 'CONTRIBUTING.zh-CN.md',
  'catalog/LISTING.md', 'catalog/LISTING.en.md',
  'docs/index.html', 'docs/site.js', 'docs/site.css', 'docs/guides.js', 'docs/releases.js', 'docs/partners.js',
  'docs/TUTORIALS.md', 'docs/FAQ.md', 'docs/RELEASE.md', 'docs/SPEC.md',
  'docs/docs-manifest.js', 'docs/search-index.js', 'packages/dsh-agent-pack/bin/daemon.mjs',
  'scripts/deploy-site.mjs', 'scripts/setup-secrets.mjs', 'scripts/bind-domain.mjs', 'scripts/release.mjs',
  'release.ps1', 'release-and-deploy.ps1', '.github/workflows/deploy-cloudflare-pages.yml', '.github/workflows/pages.yml',
  ...readdirSync(join(ROOT, 'packages'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(ROOT, 'packages', e.name, 'package.json')))
    .flatMap((e) => [`packages/${e.name}/package.json`, `packages/${e.name}/README.md`]),
]

const REQUIRED_IDS = [
  'docsModal', 'drawerTitle', 'qrLightbox', 'tutorialsGrid', 'faqList', 'roadmapGrid', 'roadmapFilter', 'changelogList',
  'docsGrid', 'docReader', 'docReaderNav', 'docReaderTitle', 'docReaderSource', 'docReaderBody',
  'docReaderGithub', 'docReaderClose',
  'guestbook', 'guestForm', 'guestNick', 'guestSubject', 'guestMessage', 'guestSubmit', 'guestError',
  'guestNotice', 'guestRefresh', 'guestStatus', 'guestList',
  'siteHud', 'siteHudToggle', 'siteHudBody', 'pulseStatus', 'hud-telemetry',
  'vercount_value_site_pv', 'vercount_value_site_uv', 'vercount_value_page_pv',
  'hud-telemetry-online', 'hud-telemetry-stars',
  'siteEntries', 'quickJump', 'jumpTop', 'jumpBottom',
]

const REQUIRED_ANCHORS = ['#tutorials', '#faq', '#roadmap', '#changelog', '#docs', '#guestbook']

function evalWindow(root, rel) {
  const sandbox = { window: {} }
  const file = join(root, rel)
  if (!existsSync(file)) return {}
  vm.runInNewContext(readFileSync(file, 'utf8'), sandbox, { filename: file })
  return sandbox.window
}

function loadCtx(root) {
  const files = {}
  for (const rel of WATCHED) files[rel] = read(root, rel)
  const manifest = evalWindow(root, 'docs/docs-manifest.js').DSH_DOCS_MANIFEST || { docs: [] }
  // Doc sources can live outside WATCHED (e.g. packages/*/README.md): load every manifest source.
  for (const doc of manifest.docs || []) {
    if (doc.file && files[doc.file] === undefined) files[doc.file] = read(root, doc.file)
  }
  const pages = {}
  for (const doc of manifest.docs || []) {
    pages[doc.slug] = evalWindow(root, `docs/pages/${doc.slug}.js`).DSH_DOC_PAGES?.[doc.slug]
  }
  // 平台插件文档（plugins/<name>/README* 与预览图）也并入内存文件表，便于 --self-test 注入篡改验证。
  try {
    for (const bundle of resolveBundles()) {
      for (const rel of Object.keys(buildPluginDocFiles(bundle).files)) {
        const full = `plugins/${bundle.name}/${rel}`
        if (files[full] === undefined) files[full] = read(root, full)
      }
      // 宿主清单里的 description 来自 adapters.js resolveBundles()：一并装载，支持负向注入自测。
      for (const rel of ['plugin.json', '.claude-plugin/plugin.json']) {
        const full = `plugins/${bundle.name}/${rel}`
        if (files[full] === undefined) files[full] = read(root, full)
      }
    }
  } catch {
    // 生成器异常由 validate() 明确报错，这里只负责装载。
  }
  return { root, files, manifest, pages }
}

function dictKeys(src, lang) {
  const ui = src.indexOf('const UI = {')
  if (ui < 0) return new Set()
  const start = src.indexOf(`\n    ${lang}: {`, ui)
  if (start < 0) return new Set()
  const open = src.indexOf('{', start)
  let depth = 0
  let end = open
  for (; end < src.length; end += 1) {
    if (src[end] === '{') depth += 1
    if (src[end] === '}') { depth -= 1; if (depth === 0) break }
  }
  return new Set(matches(src.slice(start, end), /^ {6}([A-Za-z][A-Za-z0-9]*):/gm).map((m) => m[1]))
}

function cliCommands(daemon) {
  const cmds = new Set()
  const help = /const HELP_TEXT = `([\s\S]*?)`\n/.exec(daemon)
  if (help) {
    for (const line of help[1].split('\n')) {
      const m = /^\s{2}dsh-agent-pack ([a-z][a-z-]*)/.exec(line)
      if (m) cmds.add(m[1])
    }
  }
  for (const m of daemon.matchAll(/cmd === '([a-z][a-z-]+)'/g)) cmds.add(m[1])
  return cmds
}

function validate(ctx, opts = {}) {
  const errors = []
  const fail = (code, msg) => errors.push({ code, msg })
  const f = ctx.files
  const html = f['docs/index.html']
  const site = f['docs/site.js']
  const pkg = JSON.parse(f['package.json'] || '{}')

  // 语法：浏览器端与生成物都要能被 Node 直接解析。
  // 负向自测只篡改内存里的文件副本，磁盘语法不可能变化，因此跳过每个文件一次的子进程校验（否则 13 遍要跑几分钟）。
  if (!opts.skipSyntax) {
    for (const rel of ['docs/site.js', 'docs/guides.js', 'docs/releases.js', 'docs/docs-manifest.js', ...matches(f['docs/docs-manifest.js'] || '', /"slug": "([a-z0-9-]+)"/g).map((m) => `docs/pages/${m[1]}.js`)]) {
      if (!existsSync(join(ctx.root, rel))) { fail('SYNTAX', `缺少文件 ${rel}`); continue }
      const r = spawnSync(process.execPath, ['--check', join(ctx.root, rel)], { encoding: 'utf8' })
      if (r.status !== 0) fail('SYNTAX', `${rel}: ${(r.stderr || '').split('\n')[0]}`)
    }
  }

  // i18n：两侧键集合完全相等，HTML 内所有 data-i18n* 引用都能解析。
  const zh = dictKeys(site, 'zh')
  const en = dictKeys(site, 'en')
  const onlyZh = [...zh].filter((k) => !en.has(k))
  const onlyEn = [...en].filter((k) => !zh.has(k))
  if (onlyZh.length || onlyEn.length) fail('I18N', `单侧键 onlyZh=${onlyZh.join(',') || '-'} onlyEn=${onlyEn.join(',') || '-'}`)
  if (zh.size < 100) fail('I18N', `字典过小 zh=${zh.size} en=${en.size}`)
  const i18nRefs = matches(html, /data-i18n(?:-[a-z-]+)?="([^"]+)"/g).map((m) => m[1])
  const missing = i18nRefs.filter((k) => !zh.has(k) || !en.has(k))
  if (missing.length) fail('I18N_REF', `HTML 引用缺键: ${[...new Set(missing)].join(',')}`)

  // DOM：无重复 id，新增阅读器 / 留言 / 统计契约齐全，锚点进导航与页脚。
  const ids = matches(html, /\sid="([^"]+)"/g).map((m) => m[1])
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (dup.length) fail('DOM_DUP', `重复 id: ${[...new Set(dup)].join(',')}`)
  const missingIds = REQUIRED_IDS.filter((id) => !ids.includes(id))
  if (missingIds.length) fail('DOM_ID', `缺少 id: ${missingIds.join(',')}`)
  const nav = /<nav class="nav-links"[\s\S]*?<\/nav>/.exec(html)?.[0] || ''
  const footer = /<footer class="site-footer"[\s\S]*?<\/footer>/.exec(html)?.[0] || ''
  for (const a of REQUIRED_ANCHORS) {
    if (!html.includes(`id="${a.slice(1)}"`)) fail('DOM_ANCHOR', `缺少章节 ${a}`)
    if (!nav.includes(`href="${a}"`)) fail('DOM_NAV', `导航缺少 ${a}`)
    if (!footer.includes(`href="${a}"`)) fail('DOM_FOOTER', `页脚缺少 ${a}`)
  }

  // 命令与 Node 版本：文档只能写 CLI 真实注册的命令。
  const known = cliCommands(f['packages/dsh-agent-pack/bin/daemon.mjs'])
  const docFiles = ['README.md', '.github/README.md', '.github/README.zh-CN.md', 'docs/TUTORIALS.md', 'docs/FAQ.md', 'docs/guides.js', 'docs/index.html']
  const used = new Map()
  for (const rel of docFiles) {
    for (const m of matches(f[rel] || '', /(?:@hongmaple0820\/)?dsh-agent-pack\s+([a-z][a-z-]*)/g)) {
      const cmd = m[1]
      if (known.has(cmd)) continue
      used.set(cmd, rel)
    }
  }
  if (used.size) fail('CLI_COMMAND', `未注册命令: ${[...used].map(([c, r]) => `${c} (${r})`).join(', ')}`)
  const nodeMajors = new Set()
  for (const rel of Object.keys(f).filter((p) => p.endsWith('package.json'))) {
    let p = {}
    try { p = JSON.parse(f[rel]) } catch { continue }
    const v = /(\d+)/.exec(p.engines?.node || '')
    if (v) nodeMajors.add(v[1])
  }
  const docMajors = new Set()
  for (const rel of docFiles) {
    for (const m of matches(f[rel] || '', /Node(?:\.js)?\s*(?:≥|>=)\s*(\d+)/g)) docMajors.add(m[1])
  }
  if (nodeMajors.size !== 1 || docMajors.size !== 1 || [...nodeMajors][0] !== [...docMajors][0]) {
    fail('NODE_VERSION', `engines=${[...nodeMajors].join(',') || '-'} docs=${[...docMajors].join(',') || '-'}`)
  }

  // 发版同步：版本号单一来源、CHANGELOG 标题格式、清单与页面内容哈希。
  const current = /current:\s*'([^']+)'/.exec(f['docs/releases.js'] || '')?.[1] || ''
  if (!current || current !== pkg.version) fail('SITE_VERSION', `releases.current=${current || '-'} package.json=${pkg.version}`)
  const headings = matches(f['CHANGELOG.md'] || '', /^## (\d+\.\d+\.\d+) - \d{4}-\d{2}-\d{2}$/gm).map((m) => m[1])
  if (!headings.length) fail('CHANGELOG_FORMAT', '缺少 `## <version> - YYYY-MM-DD` 标题')
  if (/^## \[/m.test(f['CHANGELOG.md'] || '')) fail('CHANGELOG_FORMAT', 'CHANGELOG 标题不能带方括号，发版脚本按 `## <version> -` 提取')
  if (!headings.includes(pkg.version)) fail('CHANGELOG_VERSION', `CHANGELOG 缺少当前版本 ${pkg.version}`)
  if (!/<span[^>]*data-version><\/span>/.test(html)) fail('VERSION_BINDING', 'HTML 缺少 [data-version] 占位符')
  if (html.includes(`v${pkg.version}`)) fail('VERSION_HARDCODE', `HTML 出现硬编码根版本号 v${pkg.version}`)

  const manifestDocs = Array.isArray(ctx.manifest.docs) ? ctx.manifest.docs : []
  if (manifestDocs.length < 6) fail('MANIFEST', `清单条目过少: ${manifestDocs.length}`)
  for (const doc of manifestDocs) {
    const raw = f[doc.file]
    if (typeof raw !== 'string' || !raw) { fail('DOC_SOURCE', `清单来源不存在: ${doc.file}`); continue }
    if (sha256(raw) !== doc.sha256) fail('DOC_STALE', `${doc.file} 已改动但未运行 docs:pages`)
    const page = ctx.pages[doc.slug]
    if (!page) fail('PAGE_MISSING', `缺少页面数据 ${doc.slug}`)
    else if (page.sha256 !== doc.sha256 || page.source !== doc.file) fail('PAGE_STALE', `${doc.slug} 页面数据与清单不一致`)
  }
  const slugs = new Set(manifestDocs.map((d) => d.slug))
  const pageFiles = existsSync(join(ctx.root, 'docs/pages')) ? readdirSync(join(ctx.root, 'docs/pages')).filter((n) => n.endsWith('.js')).map((n) => n.slice(0, -3)) : []
  const orphans = pageFiles.filter((s) => !slugs.has(s))
  if (orphans.length) fail('PAGE_ORPHAN', `过期页面残留: ${orphans.join(',')}`)
  for (const m of matches(html, /data-open-doc="([^"]+)"/g)) {
    if (!slugs.has(m[1])) fail('DOC_SLUG', `data-open-doc 指向未登记文档: ${m[1]}`)
  }
  if (!site.includes('#doc/')) fail('DOC_DEEPLINK', 'site.js 缺少 #doc/<slug> 深链处理')

  // 发布面：每个子包都要能独立上 npm（协议、作者、问题反馈、协议文件齐全）。
  const pkgDirs = readdirSync(join(ctx.root, 'packages'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(ctx.root, 'packages', e.name, 'package.json')))
    .map((e) => e.name)
  for (const name of pkgDirs) {
    let meta = {}
    try { meta = JSON.parse(f[`packages/${name}/package.json`] || '{}') } catch { fail('PKG_META', `packages/${name}/package.json 无法解析`); continue }
    const missingMeta = ['license', 'author', 'bugs', 'repository'].filter((k) => !meta[k] || (k === 'bugs' && !meta.bugs?.url))
    if (missingMeta.length) fail('PKG_META', `packages/${name}/package.json 缺字段: ${missingMeta.join(',')}`)
    if (!existsSync(join(ctx.root, 'packages', name, 'LICENSE'))) fail('PKG_LICENSE', `packages/${name}/LICENSE 缺失`)
  }

  // npm 包 README（随 npm 发布，用户搜到包先看到它）：顶部金色 Star 徽章 + 顶部号召 + 独立 Star 小节 +
  // 中英双语 + 「免费且不解锁功能」的诚实说明；防止只留一句埋没在末尾的弱引导。
  for (const name of pkgDirs) {
    const rel = `packages/${name}/README.md`
    const text = f[rel] || ''
    if (!text) { fail('PKG_README', `缺少 ${rel}`); continue }
    const head = text.split('\n').slice(0, 30).join('\n')
    if (!/img\.shields\.io\/badge\/Star-/.test(head)) fail('PKG_README_STAR', `${rel} 顶部缺少金色 Star 徽章`)
    if (!/\*\*⭐/.test(head)) fail('PKG_README_STAR', `${rel} 顶部缺少求 Star 号召`)
    if (!/\[[^\]]*Star[^\]]*\]\(https:\/\/github\.com\/hongmaple0820\/dsh-plugin-pack\)/.test(text)) fail('PKG_README_STAR', `${rel} 缺少指向仓库的 Star 链接`)
    if (!/^#{2,3} ⭐ Star/m.test(text)) fail('PKG_README_STAR', `${rel} 缺少独立 Star 小节`)
    if (!text.includes('Star 支持') || !text.includes('Star this project')) fail('PKG_README_STAR', `${rel} Star 引导缺少中英双语`)
    if (!text.includes('不解锁') || !text.includes('unlocks nothing')) fail('PKG_README_STAR', `${rel} 缺少「Star 免费、不解锁功能」的诚实说明`)
    if (!/img\.shields\.io\/badge\/Community-/.test(head)) fail('PKG_README_STAR', `${rel} 顶部缺少 Community 徽章`)
    if (!text.includes('?q=is%3Aissue+label%3A%22good+first+issue%22') || !text.includes('/issues/new')) fail('PKG_README_STAR', `${rel} 缺少 Star 后第 1 步（筛 good first issue / 开 Issue）`)
    if (!text.includes('Releases only') || !text.includes('CHANGELOG.md')) fail('PKG_README_STAR', `${rel} 缺少 Star 后第 2 步（Watch → Releases only / 更新日志）`)
    if (!text.includes('#community') || !text.includes('#sponsor')) fail('PKG_README_STAR', `${rel} 缺少 Star 后第 3 步（分享 + 官网社区 / 赞赏）`)
  }

  // 顶层 README（仓库首页 / .github 镜像）：第一屏就要有金色 Star 徽章 + 顶部号召 + 三条理由 +
  // Star 后三件事；防止只有文末 Star History，引导太弱。
  for (const rel of ['README.md', '.github/README.md', '.github/README.zh-CN.md']) {
    const text = f[rel] || ''
    if (!text) { fail('README_STAR', `缺少 ${rel}`); continue }
    const head = text.split('\n').slice(0, 64).join('\n')
    if (!/img\.shields\.io\/badge\/Star-/.test(head)) fail('README_STAR', `${rel} 顶部缺少金色 Star 徽章`)
    if (!/img\.shields\.io\/badge\/Community-/.test(head)) fail('README_STAR', `${rel} 顶部缺少 Community 徽章`)
    if (!/\*\*⭐/.test(head)) fail('README_STAR', `${rel} 顶部缺少求 Star 号召`)
    if (!head.includes('/stargazers')) fail('README_STAR', `${rel} 顶部缺少直达 stargazers 的 Star 链接`)
    if (!/为什么值得 Star|Why it's worth a Star/.test(head)) fail('README_STAR', `${rel} 顶部缺少「为什么值得 Star」理由块`)
    if (!/Star 之后顺手三件事|Three things to do after starring/.test(head)) fail('README_STAR', `${rel} 顶部缺少「Star 之后顺手三件事」行动块`)
    if (!head.includes('Releases only')) fail('README_STAR', `${rel} 顶部三件事缺少 Releases only 订阅指引`)
    if (!head.includes('good first issue')) fail('README_STAR', `${rel} 顶部三件事缺少 good first issue 入口`)
    if (!head.includes('CHANGELOG.md') || !/ROADMAP\.md/.test(head)) fail('README_STAR', `${rel} 顶部理由块缺少路线图 / 更新日志链接`)
    if (!text.includes('#community') || !text.includes('#sponsor')) fail('README_STAR', `${rel} 缺少官网社区 / 赞赏入口`)
  }

  // 双语展示文档结尾：Star 号召 + 理由块 + 三件事（与 README / 官网口径一致）
  for (const rel of ['catalog/LISTING.md', 'catalog/LISTING.en.md']) {
    const text = f[rel] || ''
    if (!text) { fail('LISTING_STAR', `缺少 ${rel}`); continue }
    const tail = text.split('\n').slice(-30).join('\n')
    if (!tail.includes('/stargazers')) fail('LISTING_STAR', `${rel} 结尾缺少直达 stargazers 的 Star 链接`)
    if (!/为什么值得 Star|Why it's worth a Star/.test(tail)) fail('LISTING_STAR', `${rel} 结尾缺少「为什么值得 Star」理由块`)
    if (!/Star 之后顺手三件事|Three things to do after starring/.test(tail)) fail('LISTING_STAR', `${rel} 结尾缺少「Star 之后顺手三件事」行动块`)
    if (!tail.includes('Releases only')) fail('LISTING_STAR', `${rel} 结尾三件事缺少 Releases only 订阅指引`)
    if (!tail.includes('good first issue')) fail('LISTING_STAR', `${rel} 结尾三件事缺少 good first issue 入口`)
  }

  // 平台侧插件说明文档（plugins/<name>/）：与生成器逐字节一致，且必备国际化互链、预览图、
  // 作者署名、协议与温和 Star 引导；防止发版后忘记 sync-marketplace 导致文档过期或退化成英文简版。
  let pluginBundles = []
  try { pluginBundles = resolveBundles() } catch (err) { fail('PLUGIN_DOC', `无法解析插件包列表: ${err.message}`) }
  for (const bundle of pluginBundles) {
    const dirRel = `plugins/${bundle.name}`
    let expected = {}
    try { expected = buildPluginDocFiles(bundle).files } catch (err) { fail('PLUGIN_DOC', `${dirRel}: ${err.message}`); continue }
    for (const [rel, content] of Object.entries(expected)) {
      const relPath = `${dirRel}/${rel}`
      const actual = normalizeEol(f[relPath] || '')
      if (!actual) fail('PLUGIN_DOC_MISSING', `缺少 ${relPath}（请运行 npm run sync:marketplace）`)
      else if (actual !== normalizeEol(content)) fail('PLUGIN_DOC_STALE', `${relPath} 与 plugin-docs.js 生成结果不一致（请运行 npm run sync:marketplace）`)
    }
    for (const name of ['README.md', 'README.zh-CN.md']) {
      const text = f[`${dirRel}/${name}`] || ''
      if (!text) continue
      if (!/\]\(assets\/preview-(?:en|zh)\.svg\)/.test(text)) fail('PLUGIN_DOC_IMAGE', `${dirRel}/${name} 缺少预览图引用`)
      if (!/鸿枫 \/ \[hongmaple\]\(/.test(text)) fail('PLUGIN_DOC_AUTHOR', `${dirRel}/${name} 缺少作者署名 鸿枫 / hongmaple`)
      if (!/DSH Plugin Pack Community License v2\.0/.test(text)) fail('PLUGIN_DOC_LICENSE', `${dirRel}/${name} 缺少协议信息`)
      // 求 Star 引导：顶部金色徽章 + 顶部号召 + 独立 Star 小节 + 指向仓库的 Star 链接 +
      // 「免费且不解锁功能」的诚实说明；防止退化成末尾一句不显眼的 bullet。
      const head = text.split('\n').slice(0, 24).join('\n')
      if (!/\*\*Star/.test(text) || !/\[[^\]]*Star[^\]]*\]\(https:\/\/github\.com\/hongmaple0820\/dsh-plugin-pack\)/.test(text)) {
        fail('PLUGIN_DOC_STAR', `${dirRel}/${name} 缺少温和 Star 引导`)
      }
      if (!/img\.shields\.io\/badge\/Star-/.test(head)) fail('PLUGIN_DOC_STAR', `${dirRel}/${name} 顶部缺少金色 Star 徽章`)
      if (!/\*\*⭐/.test(head)) fail('PLUGIN_DOC_STAR', `${dirRel}/${name} 顶部缺少求 Star 号召`)
      if (!/^## ⭐ Star/m.test(text)) fail('PLUGIN_DOC_STAR', `${dirRel}/${name} 缺少独立 Star 小节`)
      if (name === 'README.md' ? !text.includes('unlocks nothing') : !text.includes('不解锁')) {
        fail('PLUGIN_DOC_STAR', `${dirRel}/${name} 缺少「Star 免费、不解锁功能」的诚实说明`)
      }
      if (!/img\.shields\.io\/badge\/Community-/.test(head)) fail('PLUGIN_DOC_STAR', `${dirRel}/${name} 顶部缺少 Community 徽章`)
      if (!text.includes('good+first+issue') || !text.includes('Releases only') || !text.includes('#sponsor')) {
        fail('PLUGIN_DOC_STAR', `${dirRel}/${name} 缺少 Star 后 3 步清单（good first issue / Watch Releases only / 官网社区与赞赏）`)
      }
      if (!/\[English\]\(README\.md\)/.test(text) || !/\[简体中文\]\(README\.zh-CN\.md\)/.test(text)) {
        fail('PLUGIN_DOC_I18N', `${dirRel}/${name} 缺少双语互链`)
      }
    }
    // plugin.json（及宿主适配清单）description 必须带「免费开源，欢迎 Star」引导句，与 adapters.js 同源。
    for (const pj of ['plugin.json', '.claude-plugin/plugin.json']) {
      const relPj = `${dirRel}/${pj}`
      let desc = ''
      try { desc = JSON.parse(f[relPj] || '{}').description || '' } catch { /* 解析失败由下方断言报错 */ }
      if (!/Star on GitHub/.test(desc)) fail('PLUGIN_DESC_STAR', `${relPj} description 缺少「免费开源，欢迎 Star」引导句（请运行 npm run sync:marketplace）`)
    }
  }

  // 留言与统计：真实契约存在；HUD 为混合计数——Vercount 负责 PV / UV / 本页浏览，
  // 自建多站点共享计数 Worker（stats.hongmaple.top）只提供在线人数，两者互不覆盖。
  if (!site.includes('[Guestbook]')) fail('GUESTBOOK_FILTER', 'site.js 缺少 [Guestbook] 标题前缀筛选')
  if (!site.includes('issues/new')) fail('GUESTBOOK_PUBLISH', 'site.js 缺少 GitHub 预填 new-issue 链接')
  for (const token of [
    "TELEMETRY_API = 'https://stats.hongmaple.top'",
    "TELEMETRY_SITE = 'dsh-plugin-pack'",
    'TELEMETRY_TIMEOUT_MS = 12000',
    "'/api/stats'", "'/api/hit'", '/api/ping?site=', '?site=${encodeURIComponent(TELEMETRY_SITE)}', 'encodeURIComponent(TELEMETRY_SITE)',
    'j.ok !== true', 'j.site !== TELEMETRY_SITE',
    'function isLocalPreview', 'document.prerendering', 'navigator.webdriver',
    'sessionStorage.getItem(TELEMETRY_HIT_KEY)', 'TELEMETRY_CACHE_TTL_MS',
    'onlineCapped', 'heartbeat', 'stargazers_count', 'img.shields.io/github/stars/',
  ]) {
    if (!site.includes(token)) fail('TELEMETRY_CONTRACT', `site.js 缺少第一方在线计数契约：${token}`)
  }
  // 除 Vercount 外，禁止其它第三方计数脚本（busuanzi / 百度统计 / GA）回流。
  if (/busuanzi|hm\.baidu\.com|google-analytics|googletagmanager/i.test(`${html}\n${site}`)) {
    fail('TELEMETRY_THIRD_PARTY', '禁止 busuanzi / 百度统计 / GA 等其它第三方计数脚本回流')
  }
  // 混合计数契约：Vercount 的三项占位必须存在且由 initPulse 加载；Worker 只写在线人数，不覆盖 Vercount 数字。
  for (const id of ['vercount_value_site_pv', 'vercount_value_site_uv', 'vercount_value_page_pv']) {
    if (!html.includes(`id="${id}"`)) fail('VERCOUNT_CONTRACT', `index.html 缺少 Vercount 计数占位 id="${id}"`)
    if (!site.includes(`'${id}'`)) fail('VERCOUNT_CONTRACT', `site.js 缺少 Vercount 计数契约：${id}`)
  }
  for (const token of [
    "VERCOUNT_API = 'https://events.vercount.one/api/v2/log'",
    'VERCOUNT_IDS', 'function initPulse', 'initPulse()', 'function fetchVercount', 'function paintVercount',
    'visitorCountData', 'vercount_uv_', 'isNewUv',
  ]) {
    if (!site.includes(token)) fail('VERCOUNT_CONTRACT', `site.js 缺少 Vercount 计数契约：${token}`)
  }
  const paintTelemetrySrc = /function paintTelemetry\(snap, status\)\s*\{[\s\S]*?\n  \}/.exec(site)?.[0] || ''
  if (!paintTelemetrySrc || !paintTelemetrySrc.includes('hud-telemetry-online') || !paintTelemetrySrc.includes('snap.online')) {
    fail('VERCOUNT_CONTRACT', 'paintTelemetry 必须只渲染 Worker 的在线人数')
  }
  if (/vercount_value_|hud-telemetry-pv|hud-telemetry-uv/.test(paintTelemetrySrc)) {
    fail('VERCOUNT_CONTRACT', 'paintTelemetry 不得覆盖 Vercount 负责的 PV / UV / 本页数字')
  }

  // 统计 HUD：Vercount 三格（PV / UV / 本页）+ 在线（Worker）+ Star，只在右下角悬浮 HUD，不再落回页脚；
  // 固定悬浮、可折叠、打印隐藏。
  const footHtml = /<footer[\s\S]*?<\/footer>/.exec(html)?.[0] || ''
  if (/id="siteHud"|hud-telemetry/.test(footHtml)) fail('HUD_FOOTER', '页面统计不应再出现在页脚，应只在右下角 HUD 展示')
  for (const id of ['siteHud', 'siteHudToggle', 'siteHudBody', 'pulseStatus', 'hud-telemetry', 'vercount_value_site_pv', 'vercount_value_site_uv', 'vercount_value_page_pv', 'hud-telemetry-online', 'hud-telemetry-stars']) {
    if (!html.includes(`id="${id}"`)) fail('HUD_DOM', `index.html 缺少 id="${id}"`)
  }
  if (!/aria-controls="siteHudBody"/.test(html) || !/aria-expanded="true"/.test(html)) {
    fail('HUD_DOM', 'HUD 折叠按钮缺少 aria-controls / aria-expanded 初始态')
  }
  if (!/data-state="loading"/.test(html) || !/data-online="idle"/.test(html)) {
    fail('HUD_DOM', 'HUD 缺少 data-state="loading" / data-online="idle" 初始态')
  }
  for (const key of ['hudOnline', 'hudPage', 'hudStars']) {
    if (!html.includes(`data-i18n="${key}"`)) fail('HUD_DOM', `index.html 缺少 data-i18n="${key}"`)
  }
  const hudCss = f['docs/site.css'] || ''
  if (!/\.site-hud\s*\{[^}]*position:\s*fixed/.test(hudCss)) fail('HUD_STYLE', 'docs/site.css 的 .site-hud 必须是 fixed 悬浮')
  if (!/\.site-hud\.is-collapsed\s+\.site-hud-body\s*\{\s*display:\s*none/.test(hudCss)) {
    fail('HUD_STYLE', 'docs/site.css 缺少 HUD 折叠态样式 .site-hud.is-collapsed .site-hud-body')
  }
  if (!/\.site-hud\s*\{\s*display:\s*none/.test(hudCss)) fail('HUD_STYLE', '打印时未隐藏 .site-hud')
  if (!/tabular-nums/.test(hudCss)) fail('HUD_STYLE', 'docs/site.css 缺少 tabular-nums 等宽数字')
  if (!/\.site-hud\[data-online='idle'\]/.test(hudCss)) fail('HUD_STYLE', 'docs/site.css 缺少在线 0 人时指示灯置灰停动画的 data-online="idle" 样式')
  for (const token of ['function initHud', 'STORAGE_HUD', 'is-collapsed', "'siteHud'", 'function initTelemetry', 'dataset.state', 'dataset.online', 'function paintTelemetry', 'function fetchStars']) {
    if (!site.includes(token)) fail('HUD_LOGIC', `site.js 缺少 HUD / 统计逻辑：${token}`)
  }
  for (const key of ['hudTitle', 'hudToggleAria', 'hudOnline', 'hudPage', 'hudStars', 'hudReadonly', 'pulseNote', 'hudStarsAria']) {
    if (!site.includes(`${key}:`)) fail('HUD_I18N', `site.js 缺少 HUD 双语文案键: ${key}`)
  }

  // Star 引导门禁：求 Star 入口要明显（页头常驻 + Hero 主按钮 + 社区号召条 + HUD / 页脚），
  // 链接必须指向仓库并带新窗口安全属性；Star 数只能由 fetchStars 实时渲染，失败统一显示 —。
  const starLinks = matches(html, /<a\b[^>]*class="[^"]*(?:btn-star|icon-btn-star|site-hud-starlink|footer-star-link)[^"]*"[^>]*>/g)
  if (starLinks.length < 4) fail('STAR_CTA', `求 Star 入口过少（${starLinks.length} 处），至少保留页头 / Hero / 社区 / 页脚四处`)
  for (const [tag] of starLinks) {
    if (!tag.includes('href="https://github.com/hongmaple0820/dsh-plugin-pack"')) {
      fail('STAR_CTA', 'Star 入口链接必须指向 GitHub 仓库')
    }
    if (!/target="_blank"/.test(tag) || !/rel="noopener"/.test(tag)) {
      fail('STAR_CTA', 'Star 入口缺少 target="_blank" rel="noopener"')
    }
  }
  for (const id of ['heroStarBtn', 'starBand', 'bandStarBtn']) {
    if (!html.includes(`id="${id}"`)) fail('STAR_CTA', `index.html 缺少 id="${id}"`)
  }
  if (matches(html, /data-star-count\b/g).length < 4) {
    fail('STAR_CTA', 'index.html 缺少实时 Star 数占位 data-star-count（至少 4 处）')
  }
  for (const key of ['starLabel', 'starCta', 'starAria', 'starHint', 'starBandTag', 'starBandTitle', 'starBandDesc', 'starBandCountLabel', 'starBandBtn', 'footerStar', 'hudStarsAria']) {
    if (!site.includes(`${key}:`)) fail('STAR_CTA_I18N', `site.js 缺少 Star 引导双语文案键: ${key}`)
  }
  for (const cls of ['.btn-star', '.star-band', '.star-band-title', '.star-count', '.icon-btn-star', '.hero-star-hint', '.site-hud-starlink', '.footer-star-link']) {
    if (!hudCss.includes(cls)) fail('STAR_CTA_STYLE', `docs/site.css 缺少 ${cls}`)
  }
  if (/\.icon-btn-star\s*\{[^}]*display:\s*none/.test(hudCss)) {
    fail('STAR_CTA_STYLE', '页头 Star 入口不得在响应式里被隐藏')
  }
  const paintStarsSrc = /function paintStars\(n\)\s*\{[\s\S]*?\n  \}/.exec(site)?.[0] || ''
  if (!paintStarsSrc || !paintStarsSrc.includes("'—'") || !paintStarsSrc.includes('[data-star-count]')) {
    fail('STAR_CTA_LOGIC', 'paintStars 必须把真实 Star 数渲染到所有 data-star-count，并在失败时显示 —')
  }

  // 快速上到顶 / 快速下到底：固定悬浮按钮、键盘可达、双语标签、减动效兼容与打印隐藏。
  for (const id of ['quickJump', 'jumpTop', 'jumpBottom']) {
    if (!html.includes(`id="${id}"`)) fail('QUICK_JUMP_DOM', `index.html 缺少 id="${id}"`)
  }
  for (const key of ['jumpTop', 'jumpBottom']) {
    if (!html.includes(`data-i18n="${key}"`)) fail('QUICK_JUMP_I18N', `index.html 缺少 data-i18n="${key}"`)
  }
  for (const token of ['jumpTopAria', 'jumpBottomAria', 'prefers-reduced-motion: reduce', 'window.scrollTo']) {
    if (!site.includes(token)) fail('QUICK_JUMP_LOGIC', `site.js 缺少快速跳转逻辑：${token}`)
  }
  if (!site.includes("scrollToEdge('top')") || !site.includes("scrollToEdge('bottom')")) {
    fail('QUICK_JUMP_BIND', 'site.js 未绑定顶部 / 底部按钮事件')
  }
  const css = f['docs/site.css'] || ''
  for (const cls of ['.quick-jump', '.quick-jump-btn', '.quick-jump-btn.is-at-edge']) {
    if (!css.includes(cls)) fail('QUICK_JUMP_STYLE', `docs/site.css 缺少 ${cls}`)
  }
  if (!/@media print\s*\{[\s\S]*?\.quick-jump\s*\{\s*display:\s*none/i.test(css)) {
    fail('QUICK_JUMP_PRINT', 'docs/site.css 缺少打印时隐藏 .quick-jump')
  }

  // 发布面 R12 双托管部署：GitHub Pages + Cloudflare / 自定义域名 + Secrets + CI-First 发版防线。
  validateDualDeploy(f, pkg, fail)
  validateBindDomain(f, pkg, fail)
  validateSiteEntries(f, fail)
  validateSponsors(f, fail)
  validateSearch(f, ctx.manifest, fail)
  validateNav(f, fail)

  return errors
}

/**
 * 导航门禁：顶层项收敛 + 窄屏不再靠横向滚动藏菜单。
 * 用户明确反馈过「菜单都挤在一起」「屏幕缩小菜单看不到」，这两条是回归红线。
 */
export function validateNav(f, fail) {
  const html = f['docs/index.html'] || ''
  const site = f['docs/site.js'] || ''
  const css = f['docs/site.css'] || ''
  const nav = /<nav class="nav-links"[\s\S]*?<\/nav>/.exec(html)?.[0] || ''
  if (!nav) { fail('NAV', 'index.html 缺少 .nav-links 导航'); return }
  for (const id of ['navToggle', 'navMoreBtn', 'navMoreMenu']) {
    if (!html.includes(`id="${id}"`)) fail('NAV_DOM', `index.html 缺少 id="${id}"`)
  }
  if (!html.includes('id="navLinks"')) fail('NAV_DOM', '导航缺少 id="navLinks"')
  if (!/aria-controls="navLinks"/.test(html)) fail('NAV_DOM', '#navToggle 缺少 aria-controls="navLinks"')
  if (!/aria-controls="navMoreMenu"/.test(html) || !/aria-haspopup="true"/.test(html)) {
    fail('NAV_DOM', '#navMoreBtn 缺少 aria-controls / aria-haspopup')
  }

  // 顶层（不含「更多」子菜单）不得超过 6 项，超了就会挤成一行。
  const submenu = /<div[^>]*id="navMoreMenu"[\s\S]*?<\/div>/.exec(nav)?.[0] || ''
  const topLevel = matches(nav.replace(submenu, ''), /<a\s[^>]*href="#[^"]+"/g).length
  if (topLevel > 6) fail('NAV_TOPLEVEL', `顶层导航项 ${topLevel} 个，超过 6 项应移入「更多」`)
  if (!submenu) fail('NAV_SUBMENU', '「更多」二级菜单为空')

  for (const cls of ['.nav-more', '.nav-more-btn', '.nav-more-menu', '.nav-toggle', '.nav-links.is-open']) {
    if (!css.includes(cls)) fail('NAV_STYLE', `docs/site.css 缺少 ${cls}`)
  }
  const compact = css.indexOf('@media (max-width: 1120px)')
  if (compact < 0) fail('NAV_STYLE', 'docs/site.css 缺少 1120px 折叠断点')
  else {
    const block = css.slice(compact, compact + css.slice(compact).indexOf('\n}\n') + 1)
    if (/\.nav-links\s*\{[^}]*overflow-x\s*:\s*(auto|scroll)/.test(block)) {
      fail('NAV_SCROLL', '窄屏导航又退回横向滚动，会把菜单项藏到屏幕外')
    }
    if (!/\.nav-toggle\s*\{\s*display:\s*inline-flex/.test(block)) fail('NAV_TOGGLE', '窄屏未显示汉堡按钮')
    if (!/\.nav-links\.is-open\s*\{\s*display:\s*grid/.test(block)) fail('NAV_TOGGLE', '窄屏菜单缺少展开态样式')
  }
  for (const token of ['initNav', "'aria-expanded'", 'navEscapeHandler', "'ArrowDown'", 'is-open']) {
    if (!site.includes(token)) fail('NAV_LOGIC', `site.js 缺少导航逻辑: ${token}`)
  }
}

/**
 * 全站搜索门禁：面板 / 快捷键 / 索引同版本 / 样式契约。
 * 关键是索引版本必须等于文档清单版本——改完 md 忘记 npm run docs:pages 会在这里失败，
 * 否则线上搜索会静默返回旧正文，比 404 更难发现。
 */
export function validateSearch(f, manifest, fail) {
  const html = f['docs/index.html'] || ''
  const site = f['docs/site.js'] || ''
  const css = f['docs/site.css'] || ''
  for (const id of ['searchOpen', 'searchModal', 'searchTitle', 'searchInput', 'searchClose', 'searchStatus', 'searchResults']) {
    if (!html.includes(`id="${id}"`)) fail('SEARCH_DOM', `index.html 缺少 id="${id}"`)
  }
  if (!/role="combobox"/.test(html)) fail('SEARCH_DOM', '搜索输入框缺少 role="combobox"')
  if (!/role="listbox"/.test(html)) fail('SEARCH_DOM', '搜索结果缺少 role="listbox"')
  for (const token of [
    'searchEnsureIndex', 'searchOpenPanel', 'searchDebounced', 'searchActivate', 'searchHighlightActive',
    "'ArrowDown'", "'ArrowUp'", 'metaKey', './search-index.js?v=', 'searchRefreshIfOpen',
  ]) {
    if (!site.includes(token)) fail('SEARCH_LOGIC', `site.js 缺少搜索逻辑: ${token}`)
  }
  for (const cls of ['.search-modal', '.search-panel', '.search-field', '.search-item', '.search-item.is-active', '.search-item-snippet', '.search-empty', '.search-foot']) {
    if (!css.includes(cls)) fail('SEARCH_STYLE', `docs/site.css 缺少 ${cls}`)
  }
  if (!/@media print\s*\{[\s\S]*?\.search-modal[\s\S]*?display:\s*none/i.test(css)) {
    fail('SEARCH_PRINT', 'docs/site.css 缺少打印时隐藏 .search-modal')
  }

  const src = f['docs/search-index.js'] || ''
  if (!src) { fail('SEARCH_INDEX', '缺少 docs/search-index.js（请运行 npm run docs:pages）'); return }
  const index = parseSearchIndex(src)
  if (!index) { fail('SEARCH_INDEX', 'docs/search-index.js 无法执行或缺少 window.DSH_SEARCH_INDEX'); return }
  if (index.generatedBy !== 'npm run docs:pages') fail('SEARCH_INDEX', `索引 generatedBy 异常: ${index.generatedBy || '-'}`)
  if (!manifest?.version || index.version !== manifest.version) {
    fail('SEARCH_INDEX_STALE', `索引版本 ${index.version || '-'} ≠ 文档清单版本 ${manifest?.version || '-'}（请运行 npm run docs:pages）`)
  }
  const docs = Array.isArray(index.docs) ? index.docs : []
  if (docs.length < 6) fail('SEARCH_INDEX', `索引文档过少: ${docs.length}`)
  const known = new Set((manifest?.docs || []).map((d) => d.slug))
  for (const doc of docs) {
    const label = doc?.slug || '(no slug)'
    if (!doc?.slug || !doc?.title) { fail('SEARCH_INDEX', `索引条目缺少 slug/title: ${label}`); continue }
    if (!known.has(doc.slug)) fail('SEARCH_INDEX_ORPHAN', `索引里有未登记文档: ${doc.slug}`)
    const chunks = Array.isArray(doc.chunks) ? doc.chunks : []
    if (!chunks.length) { fail('SEARCH_INDEX', `${label} 没有任何可检索分块`); continue }
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i]
      const hasHeading = typeof chunk?.h === 'string' && !!chunk.h.trim()
      const hasText = typeof chunk?.t === 'string' && !!chunk.t.trim()
      // 只有图片 / 空白的小节正文为空，靠标题仍可命中，但两块都空就是切分逻辑坏了。
      if (!hasHeading && !hasText) { fail('SEARCH_INDEX', `${label} 第 ${i + 1} 块既无标题也无正文`); break }
      // 首块是标题前的导语，锚点允许为空（打开文档顶部）；其余分块必须能定位到小节。
      if (typeof chunk?.a !== 'string') { fail('SEARCH_INDEX', `${label} 的分块缺少锚点字段 a`); break }
      if (!chunk.a && i > 0) { fail('SEARCH_INDEX', `${label} 第 ${i + 1} 块缺少锚点`); break }
    }
  }
}

let searchIndexCache = null

function parseSearchIndex(src) {
  if (searchIndexCache && searchIndexCache.src === src) return searchIndexCache.data
  let data = null
  try {
    const sandbox = { window: {} }
    vm.runInNewContext(src, sandbox, { filename: 'docs/search-index.js' })
    data = sandbox.window.DSH_SEARCH_INDEX || null
  } catch {
    data = null
  }
  searchIndexCache = { src, data }
  return data
}

/**
 * 赞助商门禁：数据源单一、zh/en 文案对齐、外链必须披露 rel="sponsored"、横幅可关闭。
 * 不做「不许出现赞助商」的洁癖限制，但要求赞助内容可控、可关、且不伪装成正文推荐。
 */
export function validateSponsors(f, fail) {
  const html = f['docs/index.html'] || ''
  const site = f['docs/site.js'] || ''
  const css = f['docs/site.css'] || ''
  const src = f['docs/partners.js']
  if (!src) { fail('SPONSOR', '缺少 docs/partners.js 赞助商数据源'); return }
  if (!/partners\.js\?v=/.test(html)) fail('SPONSOR', 'index.html 未加载 partners.js')

  let data = {}
  try {
    const sandbox = { window: {} }
    vm.runInNewContext(src, sandbox, { filename: 'docs/partners.js' })
    data = sandbox.window.DSH_PARTNERS || {}
  } catch (error) {
    fail('SPONSOR', `partners.js 无法执行: ${error.message}`)
    return
  }
  const items = Array.isArray(data.items) ? data.items : []
  if (!items.length) fail('SPONSOR', 'partners.js 没有任何赞助商条目')
  if (!data.disclosure?.zh || !data.disclosure?.en) fail('SPONSOR', 'partners.js 缺少 zh/en 披露文案 disclosure')

  const ids = new Set()
  for (const item of items) {
    const label = item?.id || '(no id)'
    if (!item?.id) fail('SPONSOR', '赞助商条目缺少 id')
    else if (ids.has(item.id)) fail('SPONSOR', `赞助商 id 重复: ${item.id}`)
    else ids.add(item.id)
    if (!/^https:\/\//.test(item?.url || '')) fail('SPONSOR', `${label} 的 url 必须是 https 外链`)
    if (!item?.mark) fail('SPONSOR', `${label} 缺少文字标记 mark`)
    const zhKeys = Object.keys(item?.zh || {}).sort()
    const enKeys = Object.keys(item?.en || {}).sort()
    if (!zhKeys.length || zhKeys.join(',') !== enKeys.join(',')) {
      fail('SPONSOR', `${label} 的 zh/en 文案键不一致 zh=${zhKeys.join(',') || '-'} en=${enKeys.join(',') || '-'}`)
    }
    for (const key of ['name', 'tagline', 'cta']) {
      if (!item?.zh?.[key] || !item?.en?.[key]) fail('SPONSOR', `${label} 缺少文案 ${key}`)
    }
    if (!Array.isArray(item?.zh?.why) || item.zh.why.length < 2) fail('SPONSOR', `${label} 的推荐理由 why 至少 2 条`)
  }

  for (const token of ['rel="sponsored noopener"', 'partnerDismissed', 'renderPartnerStrip', 'renderSponsors', 'prefers-reduced-motion: reduce']) {
    if (!site.includes(token)) fail('SPONSOR', `site.js 缺少赞助契约: ${token}`)
  }
  for (const id of ['partnerStrip', 'partnerTrack', 'partnerDots', 'partnerClose', 'sponsor', 'sponsorList', 'sponsorDisclosure']) {
    if (!html.includes(`id="${id}"`)) fail('SPONSOR_DOM', `index.html 缺少 id="${id}"`)
  }
  if (!html.includes('href="#sponsor"')) fail('SPONSOR_DOM', 'index.html 缺少赞助页入口 #sponsor')
  for (const cls of ['.partner-strip', '.partner-slide', '.partner-pill', '.partner-card', '.partner-disclosure']) {
    if (!css.includes(cls)) fail('SPONSOR_STYLE', `docs/site.css 缺少 ${cls}`)
  }
}

/** R12 双托管部署门禁（可在负向自测中复用）。 */
export function validateDualDeploy(f, pkg, fail) {
  const need = (text, needles, label) => {
    for (const needle of needles) if (!text.includes(needle)) fail('DUAL_DEPLOY', `${label} 缺少契约: ${needle}`)
  }
  const deploySite = f['scripts/deploy-site.mjs'] || ''
  const setupSecrets = f['scripts/setup-secrets.mjs'] || ''
  const cfWorkflow = f['.github/workflows/deploy-cloudflare-pages.yml'] || ''
  const releaseScript = f['scripts/release.mjs'] || ''
  const releasePs1 = f['release.ps1'] || ''
  const releaseAndDeployPs1 = f['release-and-deploy.ps1'] || ''
  const pagesWorkflow = f['.github/workflows/pages.yml'] || ''

  for (const [name, text] of Object.entries({ deploySite, setupSecrets, cfWorkflow, releaseScript, releasePs1, pagesWorkflow })) {
    if (!text) fail('DUAL_DEPLOY', `缺少部署契约文件: ${name}`)
  }
  need(deploySite, ['github-pages', 'cloudflare', 'both', '--dry-run', '--domain', '--pages-domain', 'CNAME', 'detectCloudflareTool', 'cf', 'wrangler', 'verifyHttps200'], 'deploy-site.mjs')
  need(setupSecrets, ['--dry-run', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'admin', 'SealedBox'], 'setup-secrets.mjs')
  need(cfWorkflow, ['wrangler-action@v3', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'pages deploy docs --project-name=dsh-plugin-pack', 'pages/projects/dsh-plugin-pack/domains', 'exit 1'], 'deploy-cloudflare-pages.yml')
  need(releaseScript, ['waitCi', 'verifyGithubReleaseAssets', 'SHA256SUMS.txt', '--no-wait-ci', '--skip-release-verify', 'REQUIRED_RELEASE_ASSETS'], 'release.mjs')
  need(releasePs1, ['NoWaitCi', 'SkipReleaseVerify'], 'release.ps1')
  need(releaseAndDeployPs1, ['@{', '@releaseArgs', '@deployArgs', 'ReleaseMode'], 'release-and-deploy.ps1')
  // PowerShell 数组 splatting 按位置传参，会把 '-Mode' 当成 $Mode 的值；命名参数必须用哈希表。
  if (/\$(releaseArgs|deployArgs)\s*=\s*@\(/.test(releaseAndDeployPs1)) {
    fail('DUAL_DEPLOY', 'release-and-deploy.ps1 必须使用哈希表 splatting 传递命名参数（数组 splatting 会导致 -Mode 参数校验失败）')
  }
  for (const script of ['deploy:github', 'deploy:cloudflare', 'deploy:both', 'deploy:dry', 'secrets:dry']) {
    if (!Object.prototype.hasOwnProperty.call(pkg.scripts || {}, script)) fail('DUAL_DEPLOY', `package.json 缺少脚本: ${script}`)
  }
  for (const rel of [
    'deploy-site.ps1', 'deploy-site.sh', 'deploy-site.cmd', 'release-and-deploy.ps1', 'release-and-deploy.cmd',
    'scripts/release-both.cmd', 'scripts/setup-secrets.cmd', 'scripts/setup-secrets.test.mjs', 'scripts/deploy-site.test.mjs',
  ]) {
    if (!existsSync(join(ROOT, rel))) fail('DUAL_DEPLOY', `缺少文件: ${rel}`)
  }
}

/** 双站入口门禁：文档与官网页脚都必须同时给出 Cloudflare 主站与 GitHub Pages 镜像。 */
export function validateSiteEntries(f, fail) {
  const PRIMARY = 'https://dsh.hongmaple.top/'
  const MIRROR = 'https://hongmaple0820.github.io/dsh-plugin-pack/'
  const html = f['docs/index.html'] || ''
  const footer = /<footer class="site-footer"[\s\S]*?<\/footer>/.exec(html)?.[0] || ''
  for (const entry of [PRIMARY, MIRROR]) {
    if (!footer.includes(`href="${entry}"`)) fail('SITE_ENTRIES', `页脚缺少站点入口: ${entry}`)
  }
  if (!footer.includes('id="siteEntries"')) fail('SITE_ENTRIES', '页脚缺少 #siteEntries 双站入口区块')
  const site = f['docs/site.js'] || ''
  for (const key of ['footerSiteLabel', 'footerPrimarySite', 'footerMirrorSite']) {
    if (!site.includes(`${key}:`)) fail('SITE_ENTRIES', `site.js 缺少 i18n 键: ${key}`)
  }
  // 所有对外文档统一口径：主站 + 镜像并列，避免单点失联。
  for (const rel of [
    'README.md', '.github/README.md', '.github/README.zh-CN.md',
    'docs/RELEASE.md', 'docs/FAQ.md', 'docs/guides.js',
  ]) {
    const text = f[rel] || ''
    for (const entry of [PRIMARY, MIRROR]) {
      if (!text.includes(entry)) fail('SITE_ENTRIES', `${rel} 缺少站点入口: ${entry}`)
    }
  }
}

/** 域名挂载门禁：Token 只从环境变量读、幂等绑定 + CNAME + verify-only。 */
export function validateBindDomain(f, pkg, fail) {
  const text = f['scripts/bind-domain.mjs'] || ''
  if (!text) { fail('BIND_DOMAIN', '缺少 scripts/bind-domain.mjs'); return }
  const need = (needle) => { if (!text.includes(needle)) fail('BIND_DOMAIN', `bind-domain.mjs 缺少契约: ${needle}`) }
  for (const needle of [
    'CLOUDFLARE_API_TOKEN', 'process.env', 'verify-only', '--domain', 'dsh.hongmaple.top',
    'pages/projects', '/domains', 'dns_records', 'proxied: true', 'verifyHttps', 'inferApexZone',
  ]) need(needle)
  for (const script of ['domain:bind', 'domain:dry', 'domain:verify']) {
    if (!Object.prototype.hasOwnProperty.call(pkg.scripts || {}, script)) fail('BIND_DOMAIN', `package.json 缺少脚本: ${script}`)
  }
  if (!existsSync(join(ROOT, 'scripts/bind-domain.test.mjs'))) fail('BIND_DOMAIN', '缺少 scripts/bind-domain.test.mjs')
}

function report(errors) {
  if (!errors.length) { console.log('docs:health OK — syntax / i18n / dom / cli / release-sync / pkg-meta / docs-manifest / search / nav / hud / star-cta / readme-star / pkg-readme-star / listing-star / plugin-desc-star'); return }
  for (const e of errors) console.error(`✗ ${e.code}: ${e.msg}`)
  console.error(`docs:health FAILED — ${errors.length} error(s)`)
}

function negativeCheck() {
  const a = loadCtx(ROOT)
  // 基线只装载一次，每个用例只替换被篡改的那一个文件（浅拷贝），避免 13 次读盘/求值。
  const tamper = (rel, patch) => ({ ...a, files: { ...a.files, [rel]: patch } })
  const run = (ctx) => validate(ctx, { skipSyntax: true })
  const badVersion = tamper('docs/releases.js', a.files['docs/releases.js'].replace(/current: '[^']+'/, "current: '0.0.1'"))
  const badCommand = tamper('docs/TUTORIALS.md', a.files['docs/TUTORIALS.md'].replace('dsh-agent-pack doctor', 'dsh-agent-pack frobnicate'))
  const badMeta = tamper('packages/dsh-aihot/package.json', a.files['packages/dsh-aihot/package.json'].replace(/\n\s*"license":\s*"[^"]+",?/, '\n'))
  const badPluginDoc = tamper('plugins/dsh-aihot/README.md', '# Outdated plugin doc\n')
  const badQuickJump = tamper('docs/index.html', a.files['docs/index.html'].replace('id="jumpBottom"', 'id="jumpBottomRemoved"'))
  const badDualDeploy = tamper('scripts/deploy-site.mjs', a.files['scripts/deploy-site.mjs'].replaceAll('--pages-domain', '--mirror-domain'))
  const badBindDomain = tamper('scripts/bind-domain.mjs', a.files['scripts/bind-domain.mjs'].replaceAll('proxied: true', 'proxied: false'))
  const badSiteEntries = tamper('docs/index.html', a.files['docs/index.html'].replace('href="https://dsh.hongmaple.top/"', 'href="https://example.invalid/"'))
  const badSponsor = tamper('docs/partners.js', a.files['docs/partners.js'].replace("cta: '看看 Go 计划 ↗',", ''))
  const badSponsorRel = tamper('docs/site.js', a.files['docs/site.js'].replaceAll('rel="sponsored noopener"', 'rel="noopener"'))
  const badSearchDom = tamper('docs/index.html', a.files['docs/index.html'].replace('id="searchInput"', 'id="searchInputRemoved"'))
  const badSearchIndex = tamper('docs/search-index.js', a.files['docs/search-index.js'].replace('"version":"', '"version":"stale-'))
  const badNavDom = tamper('docs/index.html', a.files['docs/index.html'].replace('id="navToggle"', 'id="navToggleRemoved"'))
  const badNavScroll = tamper('docs/site.css', a.files['docs/site.css'].replace('.nav-links.is-open { display: grid; }', '.nav-links { overflow-x: auto; }\n  .nav-links.is-open { display: grid; }'))
  const badHudDom = tamper('docs/index.html', a.files['docs/index.html'].replace('id="siteHudToggle"', 'id="siteHudToggleRemoved"'))
  const badHudFooter = tamper('docs/index.html', a.files['docs/index.html'].replace('</footer>', '<div id="siteHud"><span id="hud-telemetry-pv">—</span></div>\n  </footer>'))
  const badTelemetryThirdParty = tamper('docs/site.js', a.files['docs/site.js'].replace('function initHud()', 'const BAD_STATS = "https://busuanzi.ibruce.info/busuanzi.pure.mini.js";\n  function initHud()'))
  const badHudMetric = tamper('docs/index.html', a.files['docs/index.html'].replace('id="hud-telemetry-online"', 'id="hudTelemetryOnlineRemoved"'))
  const badVercountSpan = tamper('docs/index.html', a.files['docs/index.html'].replace('id="vercount_value_site_pv"', 'id="vercountRemoved"'))
  const badWorkerOverwrite = tamper('docs/site.js', a.files['docs/site.js'].replace('  function paintTelemetry(snap, status) {', '  function paintTelemetry(snap, status) {\n    const pvBad = document.getElementById(\'vercount_value_site_pv\'); if (pvBad) pvBad.textContent = snap.pv;'))
  const v = run(badVersion).some((e) => e.code === 'SITE_VERSION')
  const c = run(badCommand).some((e) => e.code === 'CLI_COMMAND')
  const m = run(badMeta).some((e) => e.code === 'PKG_META')
  const pd = run(badPluginDoc).some((e) => e.code === 'PLUGIN_DOC_STALE' || e.code === 'PLUGIN_DOC_IMAGE')
  const qj = run(badQuickJump).some((e) => e.code === 'QUICK_JUMP_DOM')
  const dd = run(badDualDeploy).some((e) => e.code === 'DUAL_DEPLOY')
  const bd = run(badBindDomain).some((e) => e.code === 'BIND_DOMAIN')
  const se = run(badSiteEntries).some((e) => e.code === 'SITE_ENTRIES')
  const sp = run(badSponsor).some((e) => e.code === 'SPONSOR')
  const spr = run(badSponsorRel).some((e) => e.code === 'SPONSOR')
  const sd = run(badSearchDom).some((e) => e.code === 'SEARCH_DOM')
  const si = run(badSearchIndex).some((e) => e.code === 'SEARCH_INDEX_STALE')
  const nd = run(badNavDom).some((e) => e.code === 'NAV_DOM')
  const ns = run(badNavScroll).some((e) => e.code === 'NAV_SCROLL')
  const hd = run(badHudDom).some((e) => e.code === 'HUD_DOM')
  const hf = run(badHudFooter).some((e) => e.code === 'HUD_FOOTER')
  const ht = run(badTelemetryThirdParty).some((e) => e.code === 'TELEMETRY_THIRD_PARTY')
  const hm = run(badHudMetric).some((e) => e.code === 'HUD_DOM')
  const bv = run(badVercountSpan).some((e) => e.code === 'VERCOUNT_CONTRACT')
  const bw = run(badWorkerOverwrite).some((e) => e.code === 'VERCOUNT_CONTRACT')
  const badStarDom = tamper('docs/index.html', a.files['docs/index.html'].replace('id="heroStarBtn"', 'id="heroStarBtnRemoved"'))
  const badStarLink = tamper('docs/index.html', a.files['docs/index.html'].replace('id="heroStarBtn" href="https://github.com/hongmaple0820/dsh-plugin-pack"', 'id="heroStarBtn" href="https://example.invalid/star"'))
  const scd = run(badStarDom).some((e) => e.code === 'STAR_CTA')
  const scl = run(badStarLink).some((e) => e.code === 'STAR_CTA')
  const badPluginStar = tamper('plugins/dsh-aihot/README.md', a.files['plugins/dsh-aihot/README.md'].replaceAll('⭐', ''))
  const badPkgReadmeStar = tamper('packages/dsh-aihot/README.md', a.files['packages/dsh-aihot/README.md'].replaceAll('⭐', ''))
  const ps = run(badPluginStar).some((e) => e.code === 'PLUGIN_DOC_STAR')
  const prs = run(badPkgReadmeStar).some((e) => e.code === 'PKG_README_STAR')
  const badPluginStep = tamper('plugins/dsh-aihot/README.md', a.files['plugins/dsh-aihot/README.md'].replaceAll('Releases only', 'Releases'))
  const badPkgCommunity = tamper('packages/dsh-aihot/README.md', a.files['packages/dsh-aihot/README.md'].replaceAll('badge/Community-', 'badge/CommunityX-'))
  const badPluginDesc = tamper('plugins/dsh-aihot/plugin.json', a.files['plugins/dsh-aihot/plugin.json'].replace(/ Star on GitHub[^"]*/, ''))
  const pst = run(badPluginStep).some((e) => e.code === 'PLUGIN_DOC_STAR')
  const pcm = run(badPkgCommunity).some((e) => e.code === 'PKG_README_STAR')
  const pds = run(badPluginDesc).some((e) => e.code === 'PLUGIN_DESC_STAR')
  const badTopReadmeStar = tamper('README.md', a.files['README.md'].replaceAll('为什么值得 Star', '点个星'))
  const badTopReadmeWatch = tamper('.github/README.md', a.files['.github/README.md'].replaceAll('Releases only', 'Releases'))
  const badListingStar = tamper('catalog/LISTING.en.md', a.files['catalog/LISTING.en.md'].replaceAll("Why it's worth a Star", 'Star it'))
  const rts = run(badTopReadmeStar).some((e) => e.code === 'README_STAR')
  const rtw = run(badTopReadmeWatch).some((e) => e.code === 'README_STAR')
  const lts = run(badListingStar).some((e) => e.code === 'LISTING_STAR')
  console.log(`docs:health negative — version=${v ? 'DETECTED' : 'MISSED'} command=${c ? 'DETECTED' : 'MISSED'} pkgMeta=${m ? 'DETECTED' : 'MISSED'} pluginDoc=${pd ? 'DETECTED' : 'MISSED'} quickJump=${qj ? 'DETECTED' : 'MISSED'} dualDeploy=${dd ? 'DETECTED' : 'MISSED'} bindDomain=${bd ? 'DETECTED' : 'MISSED'} siteEntries=${se ? 'DETECTED' : 'MISSED'} sponsor=${sp ? 'DETECTED' : 'MISSED'} sponsorRel=${spr ? 'DETECTED' : 'MISSED'} searchDom=${sd ? 'DETECTED' : 'MISSED'} searchIndex=${si ? 'DETECTED' : 'MISSED'} navDom=${nd ? 'DETECTED' : 'MISSED'} navScroll=${ns ? 'DETECTED' : 'MISSED'} hudDom=${hd ? 'DETECTED' : 'MISSED'} hudFooter=${hf ? 'DETECTED' : 'MISSED'} telemetryThirdParty=${ht ? 'DETECTED' : 'MISSED'} hudMetric=${hm ? 'DETECTED' : 'MISSED'} vercountSpan=${bv ? 'DETECTED' : 'MISSED'} workerOverwrite=${bw ? 'DETECTED' : 'MISSED'} starCtaDom=${scd ? 'DETECTED' : 'MISSED'} starCtaLink=${scl ? 'DETECTED' : 'MISSED'} pluginStar=${ps ? 'DETECTED' : 'MISSED'} pkgReadmeStar=${prs ? 'DETECTED' : 'MISSED'} pluginStep=${pst ? 'DETECTED' : 'MISSED'} pkgCommunity=${pcm ? 'DETECTED' : 'MISSED'} pluginDesc=${pds ? 'DETECTED' : 'MISSED'} topReadmeStar=${rts ? 'DETECTED' : 'MISSED'} topReadmeWatch=${rtw ? 'DETECTED' : 'MISSED'} listingStar=${lts ? 'DETECTED' : 'MISSED'}`)
  return v && c && m && pd && qj && dd && bd && se && sp && spr && sd && si && nd && ns && hd && hf && ht && hm && bv && bw && scd && scl && ps && prs && pst && pcm && pds && rts && rtw && lts
}

const errors = validate(loadCtx(ROOT))
report(errors)
if (errors.length) process.exitCode = 1
if (selfTest && !errors.length && !negativeCheck()) process.exitCode = 1
