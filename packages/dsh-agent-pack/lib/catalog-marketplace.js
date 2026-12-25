/**
 * 单一源 → 多 Agent 平台市场清单 + 双语展示文档生成器（零第三方依赖）。
 *
 * 源头：`<repo>/catalog/source.json` —— 作者、Star、图片、教程、双语描述只在这里维护。
 * 产物（由 source.platforms 决定）：
 *   - marketplace.json                      （根 / ZCode 通用清单）
 *   - .claude-plugin/marketplace.json       （Claude Code 市场）
 *   - .claude-plugin/plugin.json            （Claude Code 单插件元数据）
 *   - .antigravity-plugin/marketplace.json  （Antigravity 市场）
 *   - catalog/LISTING.md / LISTING.en.md    （双语展示文档）
 *
 * 被两处复用，保证同一套文案不会各写一份：
 *   1. scripts/sync-marketplace.mjs（npm run marketplace:sync / marketplace:check）
 *   2. adapters.js 的 exportRepoMarketplace（sync-marketplace 命令与 release.mjs）
 *      —— 当仓库存在 catalog/source.json 时，用它覆盖旧模板生成的清单，避免发版把
 *         双语市场文案冲回简陋英文版、导致 marketplace:check 失败。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export function buildCatalogFiles(root) {
  const src = JSON.parse(readFileSync(join(root, 'catalog', 'source.json'), 'utf8'))
  const P = src.pack
  const plugins = src.plugins || []
  const platforms = src.platforms || []
  const lang = (pair) => `${pair.zh} / ${pair.en}`
  const repoUrl = P.links.repo
  const homepage = P.links.homepage
  const catId = (p) => p.category.id

  function rawUrl(file) {
    if (/^https?:\/\//.test(file)) return file
    const m = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/)
    if (!m) return file
    return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/main/${file.replace(/^\.\//, '')}`
  }
  const screenshots = (P.screenshots || []).map((s) => ({ ...s, url: rawUrl(s.file) }))

  function rootMarketplace() {
    return {
      name: P.id,
      description: lang(P.tagline),
      author: P.author.name,
      homepage,
      repository: repoUrl,
      license: P.license.label,
      keywords: P.keywords,
      plugins: plugins.map((p) => ({
        name: p.name,
        version: p.version,
        description: lang(p.tagline),
        category: catId(p),
        author: P.author.name,
        homepage,
        keywords: [p.category.id, p.name, ...(p.npm ? [p.npm] : [])],
        source: { source: 'directory', path: `./plugins/${p.name}` },
      })),
    }
  }

  function claudeMarketplace() {
    return {
      name: P.id,
      owner: { name: 'hongmaple', displayName: P.author.name, email: P.author.email, url: P.author.website },
      description: lang(P.description),
      homepage,
      repository: repoUrl,
      license: P.license.label,
      keywords: P.keywords,
      plugins: plugins.map((p) => ({
        name: p.name,
        source: `./plugins/${p.name}`,
        description: lang(p.description),
        version: p.version,
        category: catId(p),
        author: { name: 'hongmaple', email: P.author.email },
        homepage,
        repository: p.links?.npm || repoUrl,
        keywords: [p.category.id, p.name],
      })),
    }
  }

  function claudePlugin() {
    // 单插件元数据：若有多个插件，第一个作为主 entry（对齐原 plugin.json 结构）。
    // source.pluginMeta 可覆盖平台专有字段（如 scale-engine 的 provides 清单）。
    const p = plugins[0]
    const meta = src.pluginMeta || {}
    return {
      id: P.id,
      name: P.name.en,
      version: p ? p.version : '0.0.0',
      description: P.tagline.en,
      author: P.author.name,
      repo: repoUrl,
      license: meta.license || 'MIT',
      homepage,
      entrypoints: meta.entrypoints || undefined,
      provides: meta.provides || { agents: [], skills: [], workflows: [], detectors: [] },
      compatibleWith: meta.compatibleWith || ['claude-code', 'codex', 'opencode', 'cursor', 'gemini'],
      keywords: P.keywords,
      i18n: { zh: { name: P.name.zh, description: P.tagline.zh }, en: { name: P.name.en, description: P.tagline.en } },
    }
  }

  function antigravityMarketplace() {
    return {
      name: P.id,
      displayName: P.name.en,
      description: lang(P.tagline),
      owner: { name: 'hongmaple', displayName: P.author.name, email: P.author.email },
      homepage,
      repository: repoUrl,
      license: P.license.label,
      keywords: P.keywords,
      plugins: plugins.map((p) => ({
        name: p.name,
        displayName: p.displayName.en,
        version: p.version,
        description: lang(p.tagline),
        category: p.category.en,
        source: `./plugins/${p.name}`,
      })),
    }
  }

  const BUILDERS = {
    'marketplace.json': rootMarketplace,
    '.claude-plugin/marketplace.json': claudeMarketplace,
    '.claude-plugin/plugin.json': claudePlugin,
    '.antigravity-plugin/marketplace.json': antigravityMarketplace,
  }

  function badge(label, message, color) {
    const enc = (s) => encodeURIComponent(String(s).replace(/-/g, '--').replace(/_/g, '__').replace(/ /g, '_'))
    return `https://img.shields.io/badge/${enc(label)}-${enc(message)}-${color}.svg`
  }

  // LISTING 位于 catalog/ 下：仓库内相对链接需加 ../ 前缀，绝对 URL 原样保留。
  function docLink(ref) {
    if (/^(https?:|mailto:|#)/i.test(ref)) return ref
    return `../${ref.replace(/^\.\//, '')}`
  }

  function listingDoc(locale) {
    const t = (pair) => (locale === 'zh' ? pair.zh : pair.en)
    const L = locale === 'zh'
    const lines = []
    lines.push(`# ${t(P.name)}`)
    lines.push('')
    lines.push(`> ${t(P.tagline)}`)
    lines.push('')
    lines.push(`**${L ? '作者' : 'Author'}：** ${P.author.name} · [${P.author.website}](${P.author.website}) · ${P.author.email}`)
    lines.push('')
    lines.push(`[${L ? '简体中文' : 'English'}](${L ? 'LISTING.md' : 'LISTING.en.md'}) · [${L ? '在线文档' : 'Docs'}](${P.links.docs}) · [${L ? '使用教程' : 'Tutorials'}](${P.links.tutorials}) · [GitHub](${repoUrl})`)
    lines.push('')
    lines.push(`[![License](${badge('License', P.license.label.split('（')[0], '10b981')})](${P.license.url})`)
    lines.push(`[![i18n](${badge('i18n', 'zh | en', '0ea5e9')})](${P.links.docs})`)
    lines.push(`[![Node.js](${badge('Node.js', '>= 22', '339933')})](https://nodejs.org/)`)
    lines.push(`[![Star](${badge('GitHub Star', P.id, 'f59e0b')})](${P.star.repo}/stargazers)`)
    lines.push('')
    lines.push(`## ${L ? '这是什么' : 'What it is'}`)
    lines.push('')
    lines.push(t(P.description))
    lines.push('')
    lines.push(`## ${L ? '为什么用它' : 'Why use it'}`)
    lines.push('')
    for (const h of t(P.highlights)) lines.push(`- ${h}`)
    lines.push('')
    if (screenshots.length) {
      lines.push(`## ${L ? '界面预览' : 'Screenshots'}`)
      lines.push('')
      for (const s of screenshots) {
        lines.push(`<p align="center"><img src="${s.url}" alt="${t(s.alt)}" width="720"/></p>`)
        lines.push('')
        lines.push(`<sub>${t(s.alt)}</sub>`)
        lines.push('')
      }
    }
    lines.push(`## ${L ? '插件一览' : 'Plugins'}`)
    lines.push('')
    for (const p of plugins) {
      lines.push(`### ${t(p.displayName)} \`${p.name}\``)
      lines.push('')
      lines.push(`> ${t(p.tagline)}`)
      lines.push('')
      lines.push(t(p.description))
      lines.push('')
      lines.push(`- **${L ? '能力' : 'Features'}**：${t(p.features).join(' · ')}`)
      lines.push(`- **${L ? '规模' : 'Scale'}**：${t(p.stats)}`)
      lines.push(`- **${L ? '分类' : 'Category'}**：${t(p.category)}`)
      lines.push(`- **npm**：\`${p.npm}\` · [${L ? '文档' : 'README'}](${docLink(p.links.readme)})`)
      lines.push('')
      if (p.screenshots?.length) {
        for (const s of p.screenshots) {
          lines.push(`<img src="${rawUrl(s.file)}" alt="${t(s.alt)}" width="360"/>`)
          lines.push('')
        }
      }
    }
    lines.push(`## ${L ? '快速开始' : 'Quick start'}`)
    lines.push('')
    lines.push(`1. ${L ? '要求' : 'Requirements'}：${P.requirements.join(' / ')}`)
    lines.push(`2. ${L ? '安装' : 'Install'}：\`npm i ${plugins[0]?.npm}\` ${L ? '（或按需安装单个插件）' : '(or install individual plugins)'}`)
    lines.push(`3. ${L ? '按' : 'Follow the'} [${L ? '教程' : 'tutorials'}](${P.links.tutorials}) ${L ? '接入你的 Agent 宿主。' : 'to wire up your agent host.'}`)
    lines.push('')
    lines.push(`## ${L ? '社区 / Community' : 'Community'}`)
    lines.push('')
    lines.push(`- **${L ? '开源协议' : 'License'}**：[${P.license.label}](${P.license.url})`)
    lines.push(`- **${L ? '知识库' : 'Docs'}**：[${P.links.docs}](${P.links.docs})`)
    lines.push(`- **${L ? '问题反馈' : 'Issues'}**：[${P.links.issues}](${P.links.issues})`)
    lines.push(`- **${L ? '微信公众号' : 'WeChat Official'}**：${P.author.wechatOfficial} · **${L ? '微信' : 'WeChat'}**：${P.author.wechat} · **QQ**：${P.author.qq}（${L ? '群' : 'Group'} ${P.author.qqGroup}，${L ? '仅限技术交流' : 'tech talks only'}）`)
    lines.push(`- **Bilibili**：${P.author.bilibili} · **X**：${P.author.x}`)
    lines.push('')
    lines.push(`> ⭐ **${t(P.star.message)}**`)
    lines.push('')
    lines.push(`> [⭐ Star ${P.id} on GitHub](${P.star.repo}/stargazers)`)
    lines.push('')
    const issuesGoodFirst = `${P.links.issues}?q=is%3Aissue+label%3A%22good+first+issue%22`
    const issuesNew = `${P.links.issues}/new`
    const roadmapUrl = `${P.star.repo}/blob/main/ROADMAP.md`
    const changelogUrl = `${P.star.repo}/blob/main/CHANGELOG.md`
    const communityUrl = `${P.links.homepage}#community`
    const sponsorUrl = `${P.links.homepage}#sponsor`
    lines.push(`### ${L ? '为什么值得 Star' : "Why it's worth a Star"}`)
    lines.push('')
    if (L) {
      lines.push('- **让更多开发者搜到它** —— GitHub 搜索与推荐看 Star 数，一次点击会让下一个需要它的人更容易发现')
      lines.push(`- **告诉作者值得继续做** —— Star 是最直接的「有用」信号，新功能围绕真实需求迭代（[路线图](${roadmapUrl}) 公开）`)
      lines.push('- **免费且不解锁任何功能** —— 点 Star 不花钱，也不解锁任何东西')
    } else {
      lines.push('- **Help more developers find it** — GitHub search and recommendations weigh Stars, so one click makes it easier for the next developer who needs it to discover it')
      lines.push(`- **Tell the author it's worth continuing** — a Star is the clearest signal that it's useful, and new work follows real demand (the [Roadmap](${roadmapUrl}) is public)`)
      lines.push('- **Free, and it unlocks nothing** — starring costs nothing and unlocks nothing')
    }
    lines.push('')
    lines.push(`### ${L ? 'Star 之后顺手三件事' : 'Three things to do after starring'}`)
    lines.push('')
    if (L) {
      lines.push(`- **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏 [CHANGELOG.md](${changelogUrl})`)
      lines.push(`- **参与进来** —— 在 [Issues](${issuesGoodFirst}) 里筛 \`good first issue\`，或[开一条 Issue](${issuesNew}) 说需求`)
      lines.push(`- **分享出去** —— 把[在线文档](${P.links.docs})转给同事或群友，或到[官网社区](${communityUrl})看看[赞赏 / 赞助说明](${sponsorUrl})（完全自愿、不解锁功能）`)
    } else {
      lines.push(`- **Follow new releases** — choose **Watch → Custom → Releases only** on the repo, or bookmark [CHANGELOG.md](${changelogUrl})`)
      lines.push(`- **Get involved** — filter [Issues](${issuesGoodFirst}) for \`good first issue\`, or [open an issue](${issuesNew}) about what you need`)
      lines.push(`- **Pass it on** — send the [docs site](${P.links.docs}) to a teammate or your group chat, or check the [community section](${communityUrl}) for the [voluntary sponsor options](${sponsorUrl}) (always optional, never unlocks features)`)
    }
    lines.push('')
    return lines.join('\n')
  }

  const files = {}
  for (const rel of platforms) {
    const build = BUILDERS[rel]
    if (!build) throw new Error(`未知平台载体：${rel}（位于 source.platforms）`)
    files[rel] = `${JSON.stringify(build(), null, 2)}\n`
  }
  files['catalog/LISTING.md'] = listingDoc('zh')
  files['catalog/LISTING.en.md'] = listingDoc('en')
  return { files }
}

/**
 * 写盘或校验 catalog 产物。
 * @returns {{ ok: boolean, results: Array<{ file: string, ok: boolean }> }}
 */
export function syncCatalogMarketplace({ root, checkOnly = false }) {
  const { files } = buildCatalogFiles(root)
  const results = []
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, rel)
    if (checkOnly) {
      const current = existsSync(abs) ? readFileSync(abs, 'utf8') : ''
      results.push({ file: rel, ok: current === content })
    } else {
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, content, 'utf8')
      results.push({ file: rel, ok: true })
    }
  }
  return { ok: results.every((r) => r.ok), results }
}
