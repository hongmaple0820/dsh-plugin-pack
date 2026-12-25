/**
 * 平台侧插件说明文档（Claude Code / Codex / ZCode / Antigravity / DSH 等插件市场读取的 README）
 * 单一来源：由 adapters.js 的 sync-marketplace / exportRepoMarketplace 调用生成。
 * 生成物必须提交入库（plugins/<name>/README.md、README.zh-CN.md 与 assets/preview-*.svg）；
 * scripts/docs-health.mjs 会把仓库文件与重新生成结果逐字节比对，防止文档与版本脱节。
 *
 * 约定：
 * - README.md 为英文默认（面向国际插件市场），README.zh-CN.md 为简体中文，顶部互相切换。
 * - 每篇固定包含：插件阐述、亮点、预览图、工具与界面、快速上手教程、多平台安装、
 *   配置与数据、自检排查、国际化、Star 支持（顶部徽章 + 顶部号召 + 独立小节，中英成对）、
 *   社区（作者/协议/官网/赞赏/社群）。
 * - 版本号来自 packages/<slug>/package.json（经 bundle.version 传入），禁止在文案里写死。
 */

const REPO_URL = 'https://github.com/hongmaple0820/dsh-plugin-pack'
const HOMEPAGE_URL = 'https://hongmaple0820.github.io/dsh-plugin-pack/'
const ISSUES_URL = `${REPO_URL}/issues`
const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`
const LICENSE_NAME = 'DSH Plugin Pack Community License v2.0'
const AUTHOR_URL = 'https://scale-os.hongmaple.top/'
const QR_URL = 'https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png'
const NPM_BASE = 'https://www.npmjs.com/package/'

const TOOL_COUNTS = {
  aihot: { core: 5, full: 8 },
  remote: { core: 8, full: 17 },
  wxmp: { core: 5, full: 21 },
  cicd: { core: 6, full: 37 },
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function table(headers, rows) {
  const head = `| ${headers.join(' | ')} |`
  const sep = `| ${headers.map(() => '---').join(' | ')} |`
  const body = rows.map((row) => `| ${row.join(' | ')} |`).join('\n')
  return [head, sep, body].join('\n')
}

/* ------------------------------------------------------------------ *
 * 预览图（自包含 SVG，随插件目录分发，离线可用）
 * ------------------------------------------------------------------ */

function renderPreviewSvg(pluginId, lang, version, info) {
  const accent = info.accent[0]
  const accent2 = info.accent[1]
  const p = info.preview[lang]
  const tabs = info.tabs[lang]
  const isAll = pluginId === 'pack-all'
  const glyph = info.glyph
  const gid = `g-${pluginId}`
  const langPill = lang === 'en' ? 'EN · 中文' : '中文 · EN'
  const daemonLabel = lang === 'en' ? 'Shared local daemon' : '共享本地 Daemon'
  const addr = '127.0.0.1:47320'

  const tabRows = tabs.slice(0, 9).map((label, i) => {
    const y = 132 + i * 32
    const active = i === 0
    return [
      active
        ? `<rect x="36" y="${y - 19}" width="196" height="28" rx="8" fill="${accent}" fill-opacity="0.24"/>`
        : '',
      active ? `<rect x="36" y="${y - 14}" width="3" height="18" rx="1.5" fill="${accent2}"/>` : '',
      `<text x="50" y="${y}" font-size="12.5" font-weight="${active ? 700 : 500}" fill="${active ? '#ffffff' : '#94a3b8'}">${esc(label)}</text>`,
    ].filter(Boolean).join('')
  }).join('\n  ')

  let mainBody = ''
  if (isAll) {
    const tiles = p.cards.slice(0, 4).map((card, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const x = 284 + col * 340
      const y = 170 + row * 152
      return [
        `<rect x="${x}" y="${y}" width="320" height="136" rx="14" fill="#ffffff" fill-opacity="0.05" stroke="#ffffff" stroke-opacity="0.1"/>`,
        `<rect x="${x}" y="${y}" width="320" height="4" rx="2" fill="url(#${gid})" fill-opacity="0.9"/>`,
        `<text x="${x + 18}" y="${y + 34}" font-size="15" font-weight="700" fill="#f8fafc">${esc(card[0])}</text>`,
        `<text x="${x + 18}" y="${y + 60}" font-size="12" fill="${accent2}">${esc(card[1])}</text>`,
        `<text x="${x + 18}" y="${y + 84}" font-size="11.5" fill="#94a3b8">${esc(card[2])}</text>`,
      ].join('')
    }).join('\n  ')
    mainBody = `${tiles}\n  <rect x="284" y="488" width="660" height="38" rx="10" fill="#ffffff" fill-opacity="0.05" stroke="#ffffff" stroke-opacity="0.08"/>
  <text x="300" y="512" font-size="12" fill="#cbd5e1">${esc(p.footnote || '')}</text>`
  } else {
    mainBody = p.cards.slice(0, 3).map((card, i) => {
      const y = 170 + i * 116
      return [
        `<rect x="284" y="${y}" width="668" height="100" rx="14" fill="#ffffff" fill-opacity="0.05" stroke="#ffffff" stroke-opacity="0.1"/>`,
        `<rect x="284" y="${y + 16}" width="4" height="68" rx="2" fill="url(#${gid})"/>`,
        `<text x="304" y="${y + 32}" font-size="15" font-weight="700" fill="#f8fafc">${esc(card[0])}</text>`,
        `<text x="304" y="${y + 56}" font-size="12.5" fill="#cbd5e1">${esc(card[1])}</text>`,
        `<text x="304" y="${y + 78}" font-size="12" fill="#94a3b8">${esc(card[2])}</text>`,
      ].join('')
    }).join('\n  ')
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 560" width="1000" height="560" role="img" aria-label="${esc(p.panelTitle)}" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">
  <title>${esc(p.panelTitle)}</title>
  <defs>
    <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${accent}"/>
      <stop offset="1" stop-color="${accent2}"/>
    </linearGradient>
    <linearGradient id="bg-${pluginId}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1220"/>
      <stop offset="0.55" stop-color="#111c33"/>
      <stop offset="1" stop-color="#0e1729"/>
    </linearGradient>
    <radialGradient id="glow-${pluginId}" cx="0.85" cy="0.1" r="0.7">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.35"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1000" height="560" rx="24" fill="url(#bg-${pluginId})"/>
  <rect width="1000" height="560" rx="24" fill="url(#glow-${pluginId})"/>
  <rect x="0.75" y="0.75" width="998.5" height="558.5" rx="23.25" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1.5"/>

  <!-- top bar -->
  <rect x="28" y="18" width="42" height="42" rx="12" fill="url(#${gid})"/>
  <text x="49" y="45" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(glyph)}</text>
  <text x="84" y="36" font-size="18" font-weight="700" fill="#f8fafc" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(p.topTitle)}</text>
  <text x="84" y="56" font-size="11.5" fill="#94a3b8" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(info.name)} · v${esc(version)} · MCP Apps ui://dsh-agent-pack/${esc(info.panelId)}</text>
  <rect x="780" y="24" width="192" height="30" rx="15" fill="#ffffff" fill-opacity="0.08" stroke="#ffffff" stroke-opacity="0.12"/>
  <circle cx="800" cy="39" r="4" fill="${accent2}"/>
  <text x="812" y="43" font-size="12" fill="#e2e8f0" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(langPill)}</text>

  <!-- sidebar -->
  <rect x="24" y="88" width="216" height="448" rx="18" fill="#ffffff" fill-opacity="0.04" stroke="#ffffff" stroke-opacity="0.09"/>
  <text x="40" y="114" font-size="10.5" letter-spacing="1.2" fill="#64748b" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(p.sidebarTitle)}</text>
  ${tabRows}
  <line x1="40" y1="466" x2="224" y2="466" stroke="#ffffff" stroke-opacity="0.08"/>
  <text x="40" y="488" font-size="11" fill="#94a3b8" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(daemonLabel)}</text>
  <text x="40" y="508" font-size="11" fill="#64748b" font-family="Segoe UI, monospace">${addr}</text>

  <!-- main panel -->
  <rect x="256" y="88" width="720" height="448" rx="18" fill="#ffffff" fill-opacity="0.03" stroke="#ffffff" stroke-opacity="0.09"/>
  <text x="284" y="126" font-size="19" font-weight="700" fill="#f8fafc" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(p.panelTitle)}</text>
  <text x="284" y="148" font-size="12" fill="#94a3b8" font-family="Segoe UI, PingFang SC, Microsoft YaHei, sans-serif">${esc(p.subtitle)}</text>
  ${mainBody}
</svg>
`
}

/* ------------------------------------------------------------------ *
 * 文档内容（英文 / 简体中文）
 * ------------------------------------------------------------------ */

const LABELS = {
  en: {
    author: 'Author',
    upstream: 'Upstream',
    license: 'License',
    website: 'Website',
    issues: 'Issues',
    commercial: 'Commercial licensing',
    navDocs: 'Docs',
    navTutorials: 'Tutorials',
    navFaq: 'FAQ',
    navChangelog: 'Changelog',
    navNpm: 'npm',
    navWebsite: 'Live Docs Website',
    navStar: '⭐ Star',
    previewAlt: 'interface preview',
    previewCaption: 'Interface preview illustration — the live panel follows your host theme and language.',
    what: 'What it does',
    tools: 'Tools & UI',
    coreTools: 'Core tools (default `core` profile)',
    extraTools: 'Additional tools (enable with `full` profile)',
    toolsNotePrefix: 'Tool profile:',
    quickstart: 'Quick Start',
    install: 'Installation',
    requirements: 'Requirements',
    req1: '**Node.js >= 22** — the runtime uses built-in `node:http` and `node:sqlite`, so there is no native build toolchain to compile.',
    req2: 'No DSH installation required — every bundle runs through `npx` and shares one local daemon (`127.0.0.1:47320`).',
    req3: 'Optional: DeepSeek Harness (DSH) if you want the native DSH plugin packages.',
    platformClaude: 'Claude Code',
    platformCodex: 'Codex',
    platformAgy: 'Antigravity (`agy`)',
    platformZcode: 'ZCode',
    platformMulti: 'One-click multi-host (recommended)',
    platformStandalone: 'Standalone CLI / MCP stdio',
    installClaudeText: 'Add this repository as a marketplace and install the bundle:',
    installCodexText: 'Add the marketplace, then enable **${name}** from the plugin picker:',
    installAgyText: 'Import `hongmaple0820/dsh-plugin-pack` (or this `plugins/${name}` folder) and enable **${displayName}** — the bundle ships `.antigravity-plugin/plugin.json`, `mcp_config.json` and the MCP Apps panel.',
    installZcodeText: 'Open **Settings → Plugins → Add marketplace**, enter `hongmaple0820/dsh-plugin-pack`, then enable **${displayName}**.',
    installMultiText: 'Preview the exact host config files first, then apply. From a local clone use `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` which installs repository-first; pass `--mode=portable` to force `npx`.',
    installStandaloneText: 'Run the plugin directly as an MCP stdio server, or open its visual workbench:',
    installDshText: 'Native DSH plugin: install `${npmPackage}` and enable it in your profile\'s `cordis.patch.yml`, or let `connect dsh --bundle=${name}` maintain it for you.',
    config: 'Configuration & Data',
    configTable: ['Setting', 'Default', 'Notes'],
    verify: 'Verification & Troubleshooting',
    verifyCmds: 'Health checks:',
    i18n: 'Internationalization',
    i18nText: 'The plugin ships complete `zh` / `en` UI dictionaries (`locale/zh.json`, `locale/en.json`), follows the host `<html lang>` through a `MutationObserver`, remembers manual choices in `localStorage[\'${langKey}\']` and exposes an instant `EN / 中文` switch in the panel header. This platform guide is available in **English** and **[简体中文](README.zh-CN.md)**.',
    community: 'Community',
    commAuthor: '**Author:** 鸿枫 / [hongmaple](' + AUTHOR_URL + ')',
    commLicense: `**License:** [${LICENSE_NAME}](${LICENSE_URL}) — published artifacts are free to use, including commercial use; commercial use of the source code requires a paid license.`,
    commDocs: `**Knowledge base:** [Live docs](${HOMEPAGE_URL}) · [Tutorials](${HOMEPAGE_URL}#tutorials) · [FAQ](${HOMEPAGE_URL}#faq) · [Changelog](${REPO_URL}/blob/main/CHANGELOG.md)`,
    commSource: `**Source & feedback:** [GitHub](${REPO_URL}) · [Issues](${ISSUES_URL}) · **Commercial licensing:** 2496155694@qq.com`,
    commSponsor: `**Sponsor:** WeChat Pay / Alipay QR codes are available in the Community section of the [website](${HOMEPAGE_URL}).`,
    commMore: '**More products:** <' + AUTHOR_URL + '>',
    commChannels: '**Community:** WeChat `mapleCx330` · QQ `2496155694` · QQ Group `628043364` (technical exchange only) · X [@hongmaple0820](https://x.com/hongmaple0820) · Bilibili <https://space.bilibili.com/435181713> · WeChat Official Account 「鸿枫技术栈」',
    commQrAlt: 'WeChat Official Account 「鸿枫技术栈」',
    starHeading: '⭐ Star this project',
    starBanner: `**⭐ Star ${'${name}'} if it saves you time** — [one click on GitHub](${REPO_URL}) helps more developers find it and shows us what to keep building. Free, and nothing is locked behind it.`,
    star: `**Star:** If ${'${name}'} saves you time, a [Star on the repository](${REPO_URL}) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.`,
    starNext: 'After starring, three small things you can do next:',
    starStepIssue: `**Pick up something to work on** — filter [open issues by \`good first issue\`](${ISSUES_URL}?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](${ISSUES_URL}/new) about what you want it to do; real use cases shape the next release.`,
    starStepWatch: `**Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](${REPO_URL}/blob/main/CHANGELOG.md); new versions land there first.`,
    starStepPass: `**Pass the support on** — send the [live docs](${HOMEPAGE_URL}) to a teammate or your group chat; for more, the [community section](${HOMEPAGE_URL}#community) covers the [voluntary sponsor / tip options](${HOMEPAGE_URL}#sponsor) — always optional, never unlocks features and never changes the license.`,
    starThanks: `Thank you for using ${'${name}'} — every Star, issue and idea counts.`,
  },
  zh: {
    author: '作者',
    upstream: '上游仓库',
    license: '协议',
    website: '官网',
    issues: '问题反馈',
    commercial: '商业授权',
    navDocs: '站内文档',
    navTutorials: '教程',
    navFaq: '常见问题',
    navChangelog: '更新日志',
    navNpm: 'npm',
    navWebsite: '在线文档官网',
    navStar: '⭐ Star 支持',
    previewAlt: '界面预览',
    previewCaption: '界面预览示意图 —— 实际面板会跟随宿主主题与语言自适应。',
    what: '插件阐述',
    tools: '工具与界面',
    coreTools: '核心工具（默认 `core` 档位）',
    extraTools: '进阶工具（切换 `full` 档位后可用）',
    toolsNotePrefix: '工具档位：',
    quickstart: '快速上手',
    install: '安装方式',
    requirements: '运行前提',
    req1: '**Node.js >= 22** —— 运行时直接使用内置 `node:http` 与 `node:sqlite`，不需要原生编译工具链。',
    req2: '无需提前安装 DSH —— 所有插件包通过 `npx` 即可运行，并共享同一个本地 Daemon（`127.0.0.1:47320`）。',
    req3: '可选：安装 DeepSeek Harness (DSH) 后可同时使用 DSH 原生插件包。',
    platformClaude: 'Claude Code',
    platformCodex: 'Codex',
    platformAgy: 'Antigravity (`agy`)',
    platformZcode: 'ZCode',
    platformMulti: '一次接入多宿主（推荐）',
    platformStandalone: '独立 CLI / MCP stdio',
    installClaudeText: '先添加插件市场，再安装插件包：',
    installCodexText: '添加插件市场后，在插件列表启用 **${name}**：',
    installAgyText: '导入 `hongmaple0820/dsh-plugin-pack`（或本 `plugins/${name}` 目录）并启用 **${displayName}** —— 包内已带 `.antigravity-plugin/plugin.json`、`mcp_config.json` 与 MCP Apps 面板。',
    installZcodeText: '打开 **设置 → 插件 → 添加市场**，填入 `hongmaple0820/dsh-plugin-pack`，然后启用 **${displayName}**。',
    installMultiText: '建议先用 `--dry-run` 预览会改写哪些宿主配置，再正式执行。本地克隆仓库时使用 `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` 会优先本地目录安装；传 `--mode=portable` 可强制走 `npx`。',
    installStandaloneText: '直接以 MCP stdio 服务启动插件，或打开它的可视化工作台：',
    installDshText: 'DSH 原生插件：安装 `${npmPackage}` 并在 profile 的 `cordis.patch.yml` 中启用，或交给 `connect dsh --bundle=${name}` 自动维护。',
    config: '配置与数据',
    configTable: ['配置项', '默认值', '说明'],
    verify: '自检与排查',
    verifyCmds: '常用自检命令：',
    i18n: '国际化',
    i18nText: '插件内置完整 `zh` / `en` 界面词典（`locale/zh.json`、`locale/en.json`），通过 `MutationObserver` 跟随宿主 `<html lang>`，手动选择持久化在 `localStorage[\'${langKey}\']`，面板顶栏提供一键 `EN / 中文` 切换。本文档同时提供 **[English](README.md)** 与 **简体中文** 两个版本。',
    community: '社区',
    commAuthor: '**作者：** 鸿枫 / [hongmaple](' + AUTHOR_URL + ')',
    commLicense: `**协议：** [${LICENSE_NAME}](${LICENSE_URL})（使用发布的制品免费，含商业使用；源码商用需付费授权）`,
    commDocs: `**知识库：** [在线文档](${HOMEPAGE_URL}) · [教程](${HOMEPAGE_URL}#tutorials) · [常见问题](${HOMEPAGE_URL}#faq) · [更新日志](${REPO_URL}/blob/main/CHANGELOG.md)`,
    commSource: `**源码与反馈：** [GitHub](${REPO_URL}) · [问题反馈](${ISSUES_URL}) · **商业授权：** 2496155694@qq.com`,
    commSponsor: `**赞赏：** 微信 / 支付宝赞赏码见[官网](${HOMEPAGE_URL})的社区区块。`,
    commMore: '**更多产品：** <' + AUTHOR_URL + '>',
    commChannels: '**社群：** 微信 `mapleCx330` · QQ `2496155694` · QQ 群 `628043364`（仅限技术交流） · X [@hongmaple0820](https://x.com/hongmaple0820) · B 站 <https://space.bilibili.com/435181713> · 微信公众号「鸿枫技术栈」',
    commQrAlt: '微信公众号「鸿枫技术栈」',
    starHeading: '⭐ Star 支持',
    starBanner: `**⭐ 如果 ${'${name}'} 帮你省了时间，点个 Star 吧** —— [在 GitHub 点一下](${REPO_URL})，让更多开发者发现它，也告诉我们下一步该继续做什么。免费，且不解锁任何功能。`,
    star: `**Star 支持：** 如果 ${'${name}'} 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](${REPO_URL})——它让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。点 Star 免费、不解锁任何功能，纯粹是一句「值得做下去」的认可。`,
    starNext: 'Star 之后，还能顺手做这三件事：',
    starStepIssue: `**认领一个问题** —— 在 [Issues 里筛 \`good first issue\`](${ISSUES_URL}?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](${ISSUES_URL}/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。`,
    starStepWatch: `**订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](${REPO_URL}/blob/main/CHANGELOG.md)，新版本发布第一时间知道。`,
    starStepPass: `**把支持传下去** —— 把[在线文档](${HOMEPAGE_URL})转给同事或群友；想更进一步，[官网社区](${HOMEPAGE_URL}#community)里有[赞赏 / 赞助说明](${HOMEPAGE_URL}#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。`,
    starThanks: `感谢使用 ${'${name}'} —— 每一个 Star、Issue 和建议都算数。`,
  },
}

const DOCS = {
  aihot: {
    name: 'dsh-aihot',
    npmPackage: '@hongmaple0820/dsh-aihot',
    panelId: 'aihot',
    langKey: 'dsh.aihot.lang',
    accent: ['#4f46e5', '#8b5cf6'],
    accent2: '#a78bfa',
    glyph: 'AI',
    tabs: {
      en: ['Featured', 'Hot', 'Daily', 'Perks', 'Favorites', 'Leaderboard', 'Deals', 'Reset Calendar', 'Integrations'],
      zh: ['精选', '热点', '日报', '福利', '收藏', '排行榜', '羊毛', '重置日历', '接入'],
    },
    preview: {
      en: {
        topTitle: 'AIHot News Radar',
        sidebarTitle: 'AIHOT WORKBENCH',
        panelTitle: 'AI news, without the noise',
        subtitle: 'One inline reader for feeds, digests, offers and model reset schedules',
        cards: [
          ['Curated feed & story timelines', 'Latest + hot across 6 categories', 'Read the full text inline — no tab hopping'],
          ['Digests & reset calendars', 'Daily · weekly · monthly digests', 'Codex / Claude / Antigravity / Grok resets'],
          ['Free-token offers & leaderboards', 'Perks, deals and community favorites', 'Disk-backed SWR cache for upstream resilience'],
        ],
      },
      zh: {
        topTitle: 'AIHot 热点资讯雷达',
        sidebarTitle: 'AIHOT 工作台',
        panelTitle: '把 AI 资讯读成一张工作台',
        subtitle: '资讯、期刊、免费额度与模型重置，一个面板看完',
        cards: [
          ['精选资讯与来龙去脉', '最新 / 热门覆盖 6 大分类', '正文免跳转，内嵌完整阅读'],
          ['日报周报与重置日历', '日 / 周 / 月期刊随时回看', 'Codex / Claude / Antigravity / Grok 额度重置'],
          ['免费额度与排行榜', '福利、羊毛与社区收藏榜单', '磁盘级 SWR 缓存，上游抖动也能读'],
        ],
      },
    },
    en: {
      displayName: 'AIHot News Radar',
      tagline: 'AIHot news, daily/weekly/monthly digests, free-token offers and model quota reset calendars — natively inside your agent.',
      lead: '**${npmPackage}** brings [AIHot](https://aihot.news) into your agent as 8 structured `aihot_*` tools plus a 9-tab bilingual workbench. Ask in plain language for today\'s AI news, the timeline behind a headline, the weekly digest, free-token perks or model reset dates — answers come back as clean Markdown without leaving the conversation.',
      highlights: [
        ['AI news without the noise', 'Curated latest, hot and search results across 6 categories; daily, weekly and monthly digests; story timelines ("来龙去脉") behind every headline.'],
        ['Free-token offers & reset calendar', 'Perks and deals directory, community leaderboards, plus quota reset calendars for Codex, Antigravity, Claude and Grok.'],
        ['Read inline, keep favorites', 'A full-text reader inside the panel with favorites and local export — no tab hopping, no copy-paste.'],
        ['Resilient local cache', 'A disk-backed SWR cache keeps recent issues readable when upstream is slow or rate-limited, and cuts repeated requests.'],
        ['No API key, local-first', 'Anonymous read-only upstream calls go through the shared local daemon — no account, no key, and all state stays on your machine.'],
        ['Bilingual 9-tab workbench', 'Featured, Hot, Daily, Perks, Favorites, Leaderboard, Deals, Reset Calendar and Integrations — with instant EN / 中文 switching.'],
      ],
      toolsNote: 'core profile exposes 5 token-lean tools; the `full` profile adds daily, weekly and monthly digests (8 tools total).',
      coreTools: [
        ['aihot_latest', 'Latest AI news for a 24h or 7d window, optional category filter, up to 30 items.'],
        ['aihot_search', 'Keyword search across recent AI news (7d window by default).'],
        ['aihot_hot', 'Current hot topics list.'],
        ['aihot_story', 'Timeline of a story (`publicId`) with related coverage.'],
        ['aihot_resets', 'Model quota reset calendar for `codex`, `antigravity`, `claude` or `grok-bot`.'],
      ],
      extraTools: [
        ['aihot_daily', 'Daily digest for a date (`YYYY-MM-DD`; latest issue when omitted).'],
        ['aihot_weekly', 'Weekly digest for an ISO week (latest issue when omitted).'],
        ['aihot_monthly', 'Monthly digest for a month (`YYYY-MM`; latest issue when omitted).'],
      ],
      uiLine: 'Workbench tabs (9): Featured · Hot · Daily · Perks · Favorites · Leaderboard · Deals · Reset Calendar · Integrations. In-host side panel: `ui://dsh-agent-pack/aihot` (Antigravity `aux_pane`, ZCode UI Plugins, Codex Desktop). 12 HTTP routes.',
      quickstart: [
        ['Install and connect', 'Add the marketplace in Claude Code, Codex, ZCode or Antigravity (see Installation below), or start the standalone server:', 'npx -y @hongmaple0820/dsh-aihot --profile=core'],
        ['Open the visual workbench', 'Start the shared daemon and open the AIHot panel in your browser:', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=aihot'],
        ['Ask your agent', 'Try these prompts in plain language:'],
        ['Switch to the full toolset when needed', 'The default `core` profile exposes 5 tools to save context. Enable the remaining digests at runtime:', 'agent_pack_toggle_plugin { "pluginId": "aihot", "toolProfile": "full" }'],
      ],
      prompts: [
        'Show today\'s top AI news and model reset schedule.',
        'Search AI news about open-weight models from the last 7 days.',
        'Give me the latest weekly AI digest and list this month\'s free token offers.',
      ],
      configRows: [
        ['`timeoutMs`', '`8000`', 'Upstream request timeout in milliseconds.'],
        ['`cacheTtlMs`', '`120000`', 'In-process response cache TTL; 60–300 s is recommended.'],
        ['`lang` preference', '`localStorage[\'dsh.aihot.lang\']`', 'Manual UI language choice; otherwise follows the host `<html lang>`.'],
        ['Data directory', '`~/.dsh-agent-pack/data/plugins/aihot/`', 'Local cache and state owned by the shared daemon.'],
      ],
      configCode: `- insert:
    - id: dsh-aihot
      name: '@hongmaple0820/dsh-aihot'
      config:
        timeoutMs: 8000
        cacheTtlMs: 120000`,
      troubleshoot: [
        '**Empty or slow results** — upstream may be rate-limiting; recent data is served from the SWR cache. Raise `timeoutMs` or retry later.',
        '**Panel does not open** — check the shared daemon with `npx -y @hongmaple0820/dsh-agent-pack status` and `npx -y @hongmaple0820/dsh-agent-pack doctor`.',
        '**Language does not switch** — click `EN / 中文` in the panel header; the choice is stored per plugin in `localStorage`.',
      ],
    },
    zh: {
      displayName: 'AIHot 热点资讯雷达',
      tagline: 'AIHot 最新/热门资讯、日/周/月期刊、免费额度福利与大模型重置日历，直接在 Agent 里用完。',
      lead: '**${npmPackage}** 把 [AIHot](https://aihot.news) 接进你的 Agent：8 个结构化 `aihot_*` 工具 + 9 标签页中英双语工作台。用自然语言问今天 AI 圈有什么热点、某条头条的来龙去脉、本周期刊、免费 token 福利或模型额度重置日期，直接返回整理好的 Markdown，不用跳转网页。',
      highlights: [
        ['资讯精选，不堆噪音', '最新、热门与关键词搜索覆盖 6 大分类；日 / 周 / 月期刊；每条头条背后都有来龙去脉时间线。'],
        ['免费额度与重置日历', '福利 / 羊毛目录、社区排行榜，以及 Codex、Antigravity、Claude、Grok 的额度重置日历。'],
        ['内嵌全文阅读与收藏', '面板内直接读全文，支持收藏与本地导出，不跳转、不复制粘贴。'],
        ['磁盘级 SWR 容灾缓存', '上游变慢或限流时仍能读到最近内容，同时减少重复请求。'],
        ['免 API Key，本地优先', '匿名只读访问，经共享本地 Daemon 代理；不需要账号与密钥，数据留在本机。'],
        ['9 标签页双语工作台', '精选、热点、日报、福利、收藏、排行榜、羊毛、重置日历与接入页，顶栏一键 EN / 中文。'],
      ],
      toolsNote: '默认 `core` 档位暴露 5 个省 token 的核心工具；`full` 档位追加日 / 周 / 月摘要，共 8 个工具。',
      coreTools: [
        ['aihot_latest', '最新 AI 资讯：支持 24h / 7d 窗口、可选分类过滤，最多 30 条。'],
        ['aihot_search', '关键词检索近期 AI 资讯（默认 7d 窗口）。'],
        ['aihot_hot', '当前热点话题列表。'],
        ['aihot_story', '某条资讯的来龙去脉时间线（`publicId`）与相关报道。'],
        ['aihot_resets', '模型额度重置日历：`codex` / `antigravity` / `claude` / `grok-bot`。'],
      ],
      extraTools: [
        ['aihot_daily', '指定日期的每日摘要（`YYYY-MM-DD`，省略取最新一期）。'],
        ['aihot_weekly', '指定 ISO 周的每周摘要（省略取最新一期）。'],
        ['aihot_monthly', '指定月份的每月摘要（`YYYY-MM`，省略取最新一期）。'],
      ],
      uiLine: '工作台 9 个标签页：精选 · 热点 · 日报 · 福利 · 收藏 · 排行榜 · 羊毛 · 重置日历 · 接入。宿主内嵌侧栏：`ui://dsh-agent-pack/aihot`（Antigravity `aux_pane`、ZCode UI 插件、Codex Desktop）。12 条 HTTP 路由。',
      quickstart: [
        ['安装并接入', '在 Claude Code、Codex、ZCode 或 Antigravity 添加插件市场（见下方安装方式），或直接启动独立服务：', 'npx -y @hongmaple0820/dsh-aihot --profile=core'],
        ['打开可视化工作台', '启动共享 Daemon 并在浏览器打开 AIHot 面板：', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=aihot'],
        ['直接用自然语言提问', '在 Agent 里可以这样说：'],
        ['需要时切换完整工具集', '默认 `core` 档位只暴露 5 个工具以节省上下文；需要日 / 周 / 月摘要时在运行期切换：', 'agent_pack_toggle_plugin { "pluginId": "aihot", "toolProfile": "full" }'],
      ],
      prompts: [
        '今天 AI 圈有什么热点？顺便看看模型重置日历。',
        '搜一下最近 7 天关于开源模型的 AI 资讯。',
        '给我最新一期 AI 周报，再列出这个月的免费 token 福利。',
      ],
      configRows: [
        ['`timeoutMs`', '`8000`', '上游请求超时（毫秒）。'],
        ['`cacheTtlMs`', '`120000`', '进程内响应缓存时长，建议 60–300 秒。'],
        ['语言偏好', '`localStorage[\'dsh.aihot.lang\']`', '手动切换的界面语言；未设置时跟随宿主 `<html lang>`。'],
        ['数据目录', '`~/.dsh-agent-pack/data/plugins/aihot/`', '共享 Daemon 管理的本地缓存与状态。'],
      ],
      configCode: `- insert:
    - id: dsh-aihot
      name: '@hongmaple0820/dsh-aihot'
      config:
        timeoutMs: 8000
        cacheTtlMs: 120000`,
      troubleshoot: [
        '**结果为空或变慢** —— 上游可能正在限流，最近内容会从 SWR 缓存返回；可调大 `timeoutMs` 或稍后重试。',
        '**面板打不开** —— 用 `npx -y @hongmaple0820/dsh-agent-pack status` 与 `npx -y @hongmaple0820/dsh-agent-pack doctor` 检查共享 Daemon。',
        '**语言没切换** —— 点面板顶栏 `EN / 中文`；选择按插件保存在 `localStorage`。',
      ],
    },
  },

  remote: {
    name: 'dsh-remote',
    npmPackage: '@hongmaple0820/dsh-remote',
    panelId: 'remote',
    langKey: 'dsh.remote.lang',
    accent: ['#0284c7', '#14b8a6'],
    accent2: '#5eead4',
    glyph: 'SSH',
    tabs: {
      en: ['Hosts', 'Files', 'Terminal', 'Tunnels', 'Desktop'],
      zh: ['主机', '文件', '终端', '隧道', '桌面'],
    },
    preview: {
      en: {
        topTitle: 'Remote SSH, SFTP & noVNC',
        sidebarTitle: 'REMOTE WORKBENCH',
        panelTitle: 'One agent, every remote machine',
        subtitle: 'SSH exec, SFTP, tunnels, multi-tab PTY terminals and client-free noVNC',
        cards: [
          ['Hosts & cluster exec', 'Import ~/.ssh/config in one step', 'Run one command on up to 10 hosts in parallel'],
          ['SFTP browser & editor', 'Browse, rename, chmod and edit inline', '8 KB chunked upload and download'],
          ['Tunnels, PTY & noVNC desktop', 'Local port forwards · multi-tab terminals', 'Browser desktop without installing a client'],
        ],
      },
      zh: {
        topTitle: '远程 SSH / SFTP / noVNC',
        sidebarTitle: '远程运维工作台',
        panelTitle: '一个 Agent，管好所有远程机器',
        subtitle: 'SSH 执行、SFTP、隧道、多标签 PTY 终端与免客户端 noVNC',
        cards: [
          ['主机与多机巡检', '一键导入 ~/.ssh/config', '最多 10 台并发执行，单台失败不拖累其它'],
          ['SFTP 浏览与在线编辑', '浏览、重命名、权限、就地编辑', '8KB 分块上传下载，二进制安全'],
          ['隧道、终端与 noVNC 桌面', '本地端口转发 · 多标签 PTY', '浏览器直连桌面，免装客户端'],
        ],
      },
    },
    en: {
      displayName: 'Remote SSH, SFTP & noVNC',
      tagline: 'SSH exec, SFTP files, tunnels, multi-tab PTY terminals and browser noVNC desktops — one remote operations workbench for your agent.',
      lead: '**${npmPackage}** turns remote operations into structured `remote_*` tools and a full host workbench. Manage SSH / telnet / RDP / VNC hosts, import `~/.ssh/config`, run single or 10-host cluster commands, browse and edit SFTP files, open local tunnels, drive persistent PTY shells and launch client-free noVNC desktops — all without leaving your agent.',
      highlights: [
        ['Hosts that just work', 'Add hosts in the panel or import `~/.ssh/config` in one call; credentials come from config, environment variables or private keys and are never returned to the model.'],
        ['Single & cluster exec', 'Run commands on one host or up to 10 in parallel — each with its own exit code, stdout/stderr budget and independent failure handling.'],
        ['Full SFTP workbench', 'Browse, search, chmod/chown, mkdir, rename, delete, preview and edit text files inline (≤ 256 KB), with 8 KB chunked upload/download for binaries.'],
        ['Tunnels & interactive PTY', 'Local port forwarding managed from the panel, plus persistent `xterm-256color` shells with multi-tab keep-alive.'],
        ['Client-free noVNC desktop', 'Open a remote VNC desktop in the browser over the shared daemon; RDP/VNC hosts can also hand off to local clients.'],
        ['Reach beyond one hop', 'Jump-host chains for private networks, per-host protocol awareness (ssh / telnet / rdp / vnc) and a warm connection pool with keepalive.'],
      ],
      toolsNote: 'core profile exposes 8 tools; the `full` profile unlocks all 17 tools (cluster exec, tunnels, PTY shells, host delete, mkdir).',
      coreTools: [
        ['remote_hosts', 'List hosts (alias, user@host:port, auth mode, availability) plus active pools, tunnels and shells.'],
        ['remote_host_save', 'Create or update a host definition.'],
        ['remote_host_test', 'Test connectivity and authentication for a host.'],
        ['remote_import_ssh_config', 'Import hosts from `~/.ssh/config`.'],
        ['remote_exec', 'Run one command on a host; returns stdout/stderr/exitCode with bounded output.'],
        ['remote_ls', 'List a remote directory over SFTP.'],
        ['remote_download', 'Read a remote text file over SFTP (≤ 64 KB, truncation marked).'],
        ['remote_upload', 'Write a remote file over SFTP from text `content` or a local `localPath` (binary-safe).'],
      ],
      extraTools: [
        ['remote_host_delete', 'Remove a host definition.'],
        ['remote_cluster_exec', 'Run the same command on up to 10 hosts in parallel; one failure does not block the rest.'],
        ['remote_mkdir', 'Create a remote directory over SFTP (parents included).'],
        ['remote_tunnel_open', 'Open a local forward `127.0.0.1:localPort → remoteHost:remotePort`.'],
        ['remote_tunnel_close', 'Close a tunnel by id.'],
        ['remote_tunnel_list', 'List active tunnels.'],
        ['remote_shell_open', 'Open a persistent PTY shell (`xterm-256color`, default 120×40).'],
        ['remote_shell_send', 'Write input to a PTY and read back output (bounded).'],
        ['remote_shell_close', 'Close a shell session while keeping the SSH connection pooled.'],
      ],
      uiLine: 'Workbench: host list with protocol capability matrix, SFTP browser/editor, multi-tab terminal, tunnel manager and desktop launcher. In-host side panel: `ui://dsh-agent-pack/remote`. 36 HTTP/WS routes including PTY and noVNC WebSockets.',
      quickstart: [
        ['Install and connect', 'Add the marketplace in Claude Code, Codex, ZCode or Antigravity, or start the standalone server:', 'npx -y @hongmaple0820/dsh-remote --profile=core'],
        ['Add hosts or import your SSH config', 'Ask your agent to import existing hosts:', 'Import my ~/.ssh/config and list the hosts you found.'],
        ['Work through natural language', 'Try these prompts:'],
        ['Open the full workbench for heavy tasks', 'For multi-tab terminals, noVNC desktops or chunked uploads, open the panel in your browser:', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=remote'],
      ],
      prompts: [
        'List my configured SSH hosts and check server health.',
        'Run df -h on all prod hosts and summarize disk usage.',
        'Open an interactive shell on app01 and show the last 50 lines of the app log.',
        'Upload my local build output to /opt/demo on app01 over SFTP.',
      ],
      configRows: [
        ['`config.hosts`', '—', 'Host map: `host`, `port`, `user`, `privateKeyPath`, `passwordEnv`, `env`, `group`, `tags`.'],
        ['`defaultTimeoutSec`', '`60`', 'Default command timeout; each tool call can override within 1–600 s.'],
        ['`DSH_REMOTE_HOSTS`', '—', 'Optional extra host list provided through the environment.'],
        ['`passwordEnv`', '—', 'Name of the environment variable holding a host password; secrets never enter model context.'],
        ['Language preference', '`localStorage[\'dsh.remote.lang\']`', 'Manual UI language choice; otherwise follows the host `<html lang>`.'],
        ['Data directory', '`~/.dsh-agent-pack/data/plugins/remote/`', 'Local host cache and state owned by the shared daemon.'],
      ],
      configCode: `- insert:
    - id: dsh-remote
      name: '@hongmaple0820/dsh-remote'
      config:
        hosts:
          app01:
            host: 10.0.0.11
            port: 22
            user: deploy
            privateKeyPath: ~/.ssh/deploy_key
          win01:
            host: 10.0.0.12
            port: 22
            user: appuser
            passwordEnv: DSH_WIN01_PASSWORD
        defaultTimeoutSec: 60`,
      troubleshoot: [
        '**Connection denied** — verify user, key path or `passwordEnv` with `remote_host_test`; private keys must exist on the daemon host.',
        '**Command timed out** — raise `defaultTimeoutSec` or pass a larger `timeoutSec` (1–600) per call.',
        '**noVNC panel is blank** — confirm the host is reachable from the daemon and its protocol is `vnc` or `rdp`; check `npx -y @hongmaple0820/dsh-agent-pack doctor`.',
        '**Terminal does not stream** — make sure only one daemon runs per home directory (`npx -y @hongmaple0820/dsh-agent-pack status`).',
      ],
    },
    zh: {
      displayName: '远程 SSH / SFTP / noVNC',
      tagline: 'SSH 执行、SFTP 文件、隧道、多标签 PTY 终端与浏览器 noVNC 桌面 —— 给 Agent 一套完整的远程运维工作台。',
      lead: '**${npmPackage}** 把远程运维做成结构化的 `remote_*` 工具与完整主机工作台。管理 SSH / telnet / RDP / VNC 主机，导入 `~/.ssh/config`，单机或 10 台并发执行命令，浏览和在线编辑 SFTP 文件，管理本地隧道，驱动持久 PTY 终端，并在浏览器里打开免客户端 noVNC 桌面 —— 全程不用离开 Agent。',
      highlights: [
        ['主机接入不折腾', '在面板里新建主机，或一次调用导入 `~/.ssh/config`；凭据来自配置、环境变量或私钥，永不回传给模型。'],
        ['单机与多机并发', '在 1 台或最多 10 台主机上并发执行命令，每台独立返回 exitCode、stdout/stderr 与失败原因。'],
        ['完整 SFTP 工作台', '浏览、搜索、chmod/chown、建目录、重命名、删除、文本预览与就地编辑（≤ 256KB），8KB 分块上传下载二进制安全。'],
        ['隧道与交互式 PTY', '面板内管理本地端口转发；支持持久 `xterm-256color` Shell 与多标签保活。'],
        ['免客户端 noVNC 桌面', '通过共享 Daemon 在浏览器打开远程 VNC 桌面；RDP / VNC 主机也可交给本机客户端接管。'],
        ['跳板机与多跳链路', '支持私有网络跳板链、按主机识别协议（ssh / telnet / rdp / vnc），连接池按主机复用并保持 keepalive。'],
      ],
      toolsNote: '默认 `core` 档位暴露 8 个工具；`full` 档位解锁全部 17 个工具（多机并发、隧道、PTY、删除主机、建目录）。',
      coreTools: [
        ['remote_hosts', '列出主机（别名、user@host:port、认证方式、可用性）与当前连接池、隧道、Shell 会话。'],
        ['remote_host_save', '新建或更新主机配置。'],
        ['remote_host_test', '测试主机连通性与认证。'],
        ['remote_import_ssh_config', '从 `~/.ssh/config` 导入主机。'],
        ['remote_exec', '单机执行一条命令，返回 stdout/stderr/exitCode，输出自动截断。'],
        ['remote_ls', 'SFTP 列目录。'],
        ['remote_download', 'SFTP 读取远端文本文件（≤ 64KB，超长会标注截断）。'],
        ['remote_upload', 'SFTP 写入远端文件：文本 `content` 或本机 `localPath`（二进制安全）。'],
      ],
      extraTools: [
        ['remote_host_delete', '删除主机配置。'],
        ['remote_cluster_exec', '最多 10 台并发执行同一命令，单台失败不影响其它主机。'],
        ['remote_mkdir', 'SFTP 递归创建远端目录。'],
        ['remote_tunnel_open', '建立本地转发 `127.0.0.1:localPort → remoteHost:remotePort`。'],
        ['remote_tunnel_close', '按 id 关闭隧道。'],
        ['remote_tunnel_list', '列出当前活动隧道。'],
        ['remote_shell_open', '打开持久 PTY Shell（`xterm-256color`，默认 120×40）。'],
        ['remote_shell_send', '向 PTY 写入输入并读回输出（有上限）。'],
        ['remote_shell_close', '关闭 Shell 会话，SSH 连接保留在连接池中。'],
      ],
      uiLine: '工作台：主机列表与协议能力矩阵、SFTP 浏览/编辑器、多标签终端、隧道管理与桌面启动器。宿主内嵌侧栏：`ui://dsh-agent-pack/remote`。36 条 HTTP/WS 路由，包含 PTY 与 noVNC WebSocket。',
      quickstart: [
        ['安装并接入', '在 Claude Code、Codex、ZCode 或 Antigravity 添加插件市场，或直接启动独立服务：', 'npx -y @hongmaple0820/dsh-remote --profile=core'],
        ['添加主机或导入 SSH 配置', '直接让 Agent 导入已有主机：', '把我 ~/.ssh/config 里的主机导入进来，并列出结果。'],
        ['用自然语言完成日常运维', '可以直接这样说：'],
        ['重任务切到完整工作台', '多标签终端、noVNC 桌面、分块传输等重交互操作，在浏览器打开面板：', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=remote'],
      ],
      prompts: [
        '列出我配置的 SSH 主机，并检查服务器健康状态。',
        '在所有 prod 主机上执行 df -h，汇总磁盘占用。',
        '在 app01 上打开交互式 Shell，看看应用日志最后 50 行。',
        '把本地构建产物通过 SFTP 上传到 app01 的 /opt/demo。',
      ],
      configRows: [
        ['`config.hosts`', '—', '主机表：`host`、`port`、`user`、`privateKeyPath`、`passwordEnv`、`env`、`group`、`tags`。'],
        ['`defaultTimeoutSec`', '`60`', '默认命令超时；单次工具调用可在 1–600 秒内覆盖。'],
        ['`DSH_REMOTE_HOSTS`', '—', '可选：通过环境变量追加主机列表。'],
        ['`passwordEnv`', '—', '保存主机密码的环境变量名；密码不会进入模型上下文。'],
        ['语言偏好', '`localStorage[\'dsh.remote.lang\']`', '手动切换的界面语言；未设置时跟随宿主 `<html lang>`。'],
        ['数据目录', '`~/.dsh-agent-pack/data/plugins/remote/`', '共享 Daemon 管理的本地主机缓存与状态。'],
      ],
      configCode: `- insert:
    - id: dsh-remote
      name: '@hongmaple0820/dsh-remote'
      config:
        hosts:
          app01:
            host: 10.0.0.11
            port: 22
            user: deploy
            privateKeyPath: ~/.ssh/deploy_key
          win01:
            host: 10.0.0.12
            port: 22
            user: appuser
            passwordEnv: DSH_WIN01_PASSWORD
        defaultTimeoutSec: 60`,
      troubleshoot: [
        '**连接被拒绝** —— 用 `remote_host_test` 检查用户名、私钥路径或 `passwordEnv`；私钥必须存在于 Daemon 所在机器。',
        '**命令超时** —— 调大 `defaultTimeoutSec` 或单次调用的 `timeoutSec`（1–600）。',
        '**noVNC 面板空白** —— 确认 Daemon 能访问该主机且协议为 `vnc` 或 `rdp`；运行 `npx -y @hongmaple0820/dsh-agent-pack doctor` 检查。',
        '**终端无输出流** —— 确认每个 home 目录只有一个 Daemon 在跑（`npx -y @hongmaple0820/dsh-agent-pack status`）。',
      ],
    },
  },

  wxmp: {
    name: 'dsh-wxmp',
    npmPackage: '@hongmaple0820/dsh-wxmp',
    panelId: 'wxmp',
    langKey: 'dsh.wxmp.lang',
    accent: ['#059669', '#65a30d'],
    accent2: '#a3e635',
    glyph: 'MP',
    tabs: {
      en: ['Articles', 'Hot', 'Subscriptions', 'Tools', 'System'],
      zh: ['文章', '热点', '订阅', '工具', '系统'],
    },
    preview: {
      en: {
        topTitle: 'WeChat MP Radar',
        sidebarTitle: 'WECHAT MP WORKBENCH',
        panelTitle: 'WeChat articles, archived on your side',
        subtitle: 'Login-free album subscriptions, 11-source hot radar and daily briefings',
        cards: [
          ['Login-free album sync', 'Subscribe public albums without QR login', 'Avoids 200013 rate limits by design'],
          ['Hot radar & watch keywords', '11 public sources · topic clusters · alerts', 'Daily briefing with AI digest'],
          ['Read, export & push', 'Full-text Markdown reader + 7 export formats', 'RSS 2.0, OPML, Feishu / WeCom / Webhooks'],
        ],
      },
      zh: {
        topTitle: '微信公众号追踪与热点雷达',
        sidebarTitle: '微信公众号工作台',
        panelTitle: '公众号文章，归档在自己手里',
        subtitle: '免登录合集订阅、11 路热文雷达与每日早报',
        cards: [
          ['免登录合集直连', '公开合集页订阅，不扫码也稳定', '绕开 200013 频控的采集设计'],
          ['全网热点与追踪词雷达', '11 路公开源 · 话题簇共振 · 告警', '每日早报 + AI 结构化摘要'],
          ['阅读、导出与推送', '全文 Markdown 阅读 + 7 种导出格式', 'RSS 2.0、OPML、飞书 / 企微 / Webhook'],
        ],
      },
    },
    en: {
      displayName: 'WeChat MP Radar',
      tagline: 'Track WeChat Official Account articles, subscribe via login-free albums, surface hot topics and generate daily briefings — archived locally.',
      lead: '**${npmPackage}** is a WeChat Official Account radar for your agent: 21 structured `wxmp_*` tools plus a 5-tab workbench covering discovery → subscription → reading → analysis → push → archive. It sidesteps the iOS/PC `200013` rate-limit loop with login-free album subscriptions, aggregates 11 public hot-article sources, converts articles into clean Markdown and exports to 7 formats.',
      highlights: [
        ['Login-free album subscriptions', 'Subscribe public `mp.weixin.qq.com/mp/appmsgalbum` album pages directly — no QR login and no `200013` rate-limit loop. Paste any article link to detect its account and albums.'],
        ['11-source hot radar & watch keywords', 'Aggregate public hot-article sources, cluster topics across accounts, spot headline slots and track keyword hits with unread badges and daily briefings.'],
        ['Read full articles offline', 'Resolve anti-hotlink images through an SSRF-guarded proxy, convert article HTML to clean Markdown and browse archived articles locally.'],
        ['Multi-account pool & WeRead fallback', 'Rotate multiple account credentials with cooldown isolation per account; optionally fall back to WeRead cookies when an account is rate-limited.'],
        ['Export, RSS & push', 'Export HTML, Markdown ZIP, JSON, DOCX, PDF, XLSX or EPUB; serve RSS 2.0 / OPML / CSV; push to Feishu, WeCom, DingTalk or any webhook.'],
        ['Storage you already have', 'Prefers the DSH Storage Domain, falls back to better-sqlite3, then in-memory; new columns auto-migrate so legacy data keeps working.'],
      ],
      toolsNote: 'core profile exposes 5 tools; the `full` profile unlocks all 21 tools (account search, sync/poll, RSS, hot clusters, radar, exports, blacklist and more).',
      coreTools: [
        ['wxmp_discover_hot', 'Discover trending public articles live without QR login.'],
        ['wxmp_read_article', 'Parse one WeChat article into full-text Markdown plus album metadata.'],
        ['wxmp_list_subscriptions', 'List subscribed accounts and album sources.'],
        ['wxmp_local_articles', 'Query locally archived articles by keyword, category and page.'],
        ['wxmp_daily_briefing', 'Generate today\'s hot briefing and field summaries.'],
      ],
      extraTools: [
        ['wxmp_login_status', 'Check account login status and the credential pool summary.'],
        ['wxmp_search_accounts', 'Search Official Accounts by keyword.'],
        ['wxmp_list_articles', 'Fetch an account\'s article list or summary online.'],
        ['wxmp_subscribe', 'Subscribe to an account with an optional category.'],
        ['wxmp_unsubscribe', 'Unsubscribe from an account.'],
        ['wxmp_sync', 'Trigger an incremental sync manually and deliver webhooks.'],
        ['wxmp_poll', 'Trigger one immediate background poll cycle.'],
        ['wxmp_get_rss_url', 'Get RSS 2.0 URLs for an account or the aggregated feed.'],
        ['wxmp_fetch_history', 'Inspect historical publish batches for an account.'],
        ['wxmp_hot_articles', 'Compute cross-account hot clusters from local archives.'],
        ['wxmp_watch_radar', 'Manage tracked keywords and unread hits.'],
        ['wxmp_ai_digest', 'Produce a structured digest tailored for AI clients.'],
        ['wxmp_subscribe_album', 'Subscribe a public WeChat album page without login.'],
        ['wxmp_account_info', 'Query account verification and stats.'],
        ['wxmp_blacklist', 'Manage the rate-limit / invalid-account blacklist.'],
        ['wxmp_export_account', 'Prepare a 7-format offline export link for an account.'],
      ],
      uiLine: 'Workbench tabs (5): Articles · Hot · Subscriptions · Tools · System — with reader drawer, hot clusters, subscription manager, export links and webhook settings. In-host side panel: `ui://dsh-agent-pack/wxmp`. 32 routes.',
      quickstart: [
        ['Install and connect', 'Add the marketplace in Claude Code, Codex, ZCode or Antigravity, or start the standalone server:', 'npx -y @hongmaple0820/dsh-wxmp --profile=core'],
        ['Subscribe by album link (no QR login)', 'Paste a public album link and ask your agent to subscribe:', 'Subscribe to this WeChat album link without QR login: <album-url>'],
        ['Discover hot articles and briefings', 'Try these prompts:'],
        ['Open the workbench for exports, RSS and webhooks', 'Manage subscriptions, export in 7 formats, copy RSS links or configure webhooks in the panel:', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=wxmp'],
      ],
      prompts: [
        'Discover today\'s trending WeChat articles about AI.',
        'Read this article link and save a Markdown copy: <article-url>.',
        'Generate today\'s WeChat briefing and highlight articles I have not read.',
        'Get the RSS URL for my AI subscriptions.',
      ],
      configRows: [
        ['`pollIntervalMs`', '`600000`', 'Background polling interval (10 minutes).'],
        ['`pollLimit`', '`10`', 'Articles fetched per subscription per cycle.'],
        ['`timeoutMs`', '`15000`', 'Upstream request timeout in milliseconds.'],
        ['`rateLimitGlobalPerMin`', '`10`', 'Global requests-per-minute budget to reduce rate-limit risk.'],
        ['`articleIntervalMs`', '`3000`', 'Delay between article fetches.'],
        ['`cacheTtlMs`', '`60000`', 'Response cache TTL.'],
        ['`webhooks`', '`[]`', 'Webhook targets (Feishu, WeCom, DingTalk or generic).'],
        ['Language preference', '`localStorage[\'dsh.wxmp.lang\']`', 'Manual UI language choice; otherwise follows the host `<html lang>`.'],
        ['Data directory', '`~/.dsh-agent-pack/data/plugins/wxmp/`', 'Local archive and state owned by the shared daemon.'],
      ],
      configCode: `timeoutMs: 15000
rateLimitGlobalPerMin: 10
articleIntervalMs: 3000
cacheTtlMs: 60000
pollIntervalMs: 600000
pollLimit: 10
webhooks: []`,
      troubleshoot: [
        '**Hit `200013` while scanning** — prefer album direct sync (no login) and optionally configure WeRead fallback; the multi-account pool isolates cooled-down accounts. Large backfills take time by design.',
        '**Hot list is empty** — public sources may be temporarily unreachable; retry from the Hot tab or call `wxmp_discover_hot`.',
        '**Images do not render** — article images go through the built-in SSRF-safe proxy; make sure the daemon is reachable and not blocked by a local proxy.',
        '**Data disappears after restart** — the in-memory fallback loses state; install the optional better-sqlite3 backend or use the DSH Storage Domain for persistence.',
        '**Webhook not arriving** — verify the URL in the System tab and check retry logs; delivery failures never stop polling.',
      ],
    },
    zh: {
      displayName: '微信公众号追踪与热点雷达',
      tagline: '追踪微信公众号文章、免登录合集订阅、全网热文发现与每日早报 —— 所有内容归档在本地。',
      lead: '**${npmPackage}** 是把微信公众号变成 Agent 能力的雷达：21 个结构化 `wxmp_*` 工具 + 5 标签页工作台，覆盖发现 → 订阅 → 阅读 → 分析 → 推送 → 归档完整链路。用免登录合集订阅绕开 `200013` 频控，聚合 11 路公开热文源，把文章解析成干净的 Markdown，并支持 7 种格式导出。',
      highlights: [
        ['免登录合集订阅', '直接订阅微信公开合集页 `mp.weixin.qq.com/mp/appmsgalbum`，无需扫码、不撞 `200013` 频控；粘贴任意文章链接即可识别所属公众号与合集并一键升级订阅。'],
        ['11 路热文雷达与追踪词', '聚合公开热文源，跨号话题簇共振分析，识别头条位；支持追踪词、未读角标与每日早报。'],
        ['全文离线阅读', '内置带 SSRF 白名单校验的图片代理，还原防盗链图片；正文 HTML 转干净 Markdown，本地归档随时检索。'],
        ['多账号凭证池与微信读书备选', '多公众号凭证轮换、单号频控冷却隔离；受限时可配置微信读书 Cookie 作为备选通道。'],
        ['导出、RSS 与推送', '支持 HTML、Markdown ZIP、JSON、DOCX、PDF、XLSX、EPUB 7 种导出；提供 RSS 2.0 / OPML / CSV；可推送飞书、企微、钉钉或任意 Webhook。'],
        ['复用你已有的存储', '优先 DSH Storage Domain，其次 better-sqlite3，最后自动降级内存；新增字段自动迁移，兼容旧数据。'],
      ],
      toolsNote: '默认 `core` 档位暴露 5 个工具；`full` 档位解锁全部 21 个工具（账号搜索、同步/轮询、RSS、热点簇、追踪词、导出与黑名单等）。',
      coreTools: [
        ['wxmp_discover_hot', '免扫码实时聚合公开源，发现全网当前热文。'],
        ['wxmp_read_article', '抓取并解析单篇微信文章全文 Markdown 与合集元数据。'],
        ['wxmp_list_subscriptions', '列出已订阅公众号与合集源。'],
        ['wxmp_local_articles', '按关键词、分类与分页查询本地归档文章。'],
        ['wxmp_daily_briefing', '生成今日热点早报与领域总结。'],
      ],
      extraTools: [
        ['wxmp_login_status', '查询当前登录凭证与多账号池概要。'],
        ['wxmp_search_accounts', '按关键词搜索公众号。'],
        ['wxmp_list_articles', '在线拉取指定公众号文章列表或摘要。'],
        ['wxmp_subscribe', '订阅公众号（可指定分类）。'],
        ['wxmp_unsubscribe', '取消订阅公众号。'],
        ['wxmp_sync', '手动触发增量同步并投递 Webhook。'],
        ['wxmp_poll', '无参触发一次即时后台轮询。'],
        ['wxmp_get_rss_url', '获取公众号或聚合 RSS 2.0 链接与轮询状态。'],
        ['wxmp_fetch_history', '查看公众号历史发文批次。'],
        ['wxmp_hot_articles', '基于本地归档计算跨号热点共振排行与话题簇。'],
        ['wxmp_watch_radar', '管理关注追踪词与未读命中。'],
        ['wxmp_ai_digest', '生成面向 AI 客户端的结构化图文摘要。'],
        ['wxmp_subscribe_album', '免登录订阅微信公开合集页。'],
        ['wxmp_account_info', '查询公众号主体认证与统计信息。'],
        ['wxmp_blacklist', '管理频控 / 无效账号黑名单。'],
        ['wxmp_export_account', '为指定公众号生成 7 格式离线导出链接。'],
      ],
      uiLine: '工作台 5 个标签页：文章 · 热点 · 订阅 · 工具 · 系统 —— 含侧滑阅读抽屉、热点话题簇、订阅管理、导出链接与 Webhook 配置。宿主内嵌侧栏：`ui://dsh-agent-pack/wxmp`。32 条路由。',
      quickstart: [
        ['安装并接入', '在 Claude Code、Codex、ZCode 或 Antigravity 添加插件市场，或直接启动独立服务：', 'npx -y @hongmaple0820/dsh-wxmp --profile=core'],
        ['用合集链接免登录订阅', '粘贴公开合集链接并让 Agent 订阅：', '免登录订阅这个微信合集链接：<album-url>'],
        ['发现热文与生成早报', '可以直接这样说：'],
        ['导出、RSS 与 Webhook 在面板里完成', '管理订阅、7 格式导出、复制 RSS 链接或配置 Webhook：', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=wxmp'],
      ],
      prompts: [
        '发现今天 AI 领域正在起量的微信公众号热文。',
        '读取这个文章链接，并保存一份 Markdown 归档：<article-url>。',
        '生成今天的公众号早报，并标出我还没读过的文章。',
        '把我的 AI 订阅生成一个聚合 RSS 链接。',
      ],
      configRows: [
        ['`pollIntervalMs`', '`600000`', '后台轮询间隔（10 分钟）。'],
        ['`pollLimit`', '`10`', '每轮每个订阅拉取的文章上限。'],
        ['`timeoutMs`', '`15000`', '上游请求超时（毫秒）。'],
        ['`rateLimitGlobalPerMin`', '`10`', '全局每分钟请求预算，降低频控风险。'],
        ['`articleIntervalMs`', '`3000`', '抓取单篇文章之间的间隔。'],
        ['`cacheTtlMs`', '`60000`', '响应缓存时长。'],
        ['`webhooks`', '`[]`', 'Webhook 目标（飞书 / 企微 / 钉钉 / 通用）。'],
        ['语言偏好', '`localStorage[\'dsh.wxmp.lang\']`', '手动切换的界面语言；未设置时跟随宿主 `<html lang>`。'],
        ['数据目录', '`~/.dsh-agent-pack/data/plugins/wxmp/`', '共享 Daemon 管理的本地归档与状态。'],
      ],
      configCode: `timeoutMs: 15000
rateLimitGlobalPerMin: 10
articleIntervalMs: 3000
cacheTtlMs: 60000
pollIntervalMs: 600000
pollLimit: 10
webhooks: []`,
      troubleshoot: [
        '**扫码/抓取遇到 `200013`** —— 优先用合集直连（免登录），可选配置微信读书备选通道；多账号池会隔离冷却中的账号。大批量补抓本身需要时间。',
        '**热点列表为空** —— 公开源可能暂时不可达；在热点页重试或调用 `wxmp_discover_hot`。',
        '**图片不显示** —— 文章图片走内置 SSRF 安全代理；确认 Daemon 可访问且未被本机代理拦截。',
        '**重启后数据消失** —— 内存兜底存储不持久；安装可选的 better-sqlite3 后端或使用 DSH Storage Domain。',
        '**Webhook 收不到** —— 在系统页核对 URL 与重试日志；推送失败不会中断轮询。',
      ],
    },
  },

  cicd: {
    name: 'dsh-cicd',
    npmPackage: '@hongmaple0820/dsh-cicd',
    panelId: 'cicd',
    langKey: 'dsh.cicd.lang',
    accent: ['#d97706', '#ef4444'],
    accent2: '#fbbf24',
    glyph: 'CI',
    tabs: {
      en: ['Projects', 'Pipeline', 'Runs', 'Releases', 'Environments', 'Runners', 'Secrets', 'Audit'],
      zh: ['项目', '流水线', '运行', '发布', '环境', '构建主机', '密钥', '审计'],
    },
    preview: {
      en: {
        topTitle: 'Local-First CI/CD',
        sidebarTitle: 'CI/CD WORKBENCH',
        panelTitle: 'Local-first CI/CD, audited end to end',
        subtitle: 'pipe.yml pipelines, remote runners, five release strategies and rollback',
        cards: [
          ['pipe.yml v1 / v2 DAG', 'Three-pane editor with live preview', 'Sandboxed expressions — never eval'],
          ['Local & remote Runner v2', 'Pull protocol with join-token auth', 'CAS artifacts + OCI / Maven / npm / PyPI'],
          ['Safe releases & governance', '5 strategies · health checks · rollback', 'Approvals, RBAC, encrypted secrets, hash-chain audit'],
        ],
      },
      zh: {
        topTitle: '本地优先轻量 CI/CD',
        sidebarTitle: 'CI/CD 工作台',
        panelTitle: '本地优先的持续交付，每一步可审计',
        subtitle: 'pipe.yml 流水线、远端 Runner、五种发布策略与一键回滚',
        cards: [
          ['pipe.yml v1 / v2 流水线', '三栏编辑器 + 实时预览', '表达式沙箱求值，不做 eval'],
          ['本地与远端 Runner v2', '拉取式协议 + join token 鉴权', 'CAS 制品库 + OCI / Maven / npm / PyPI'],
          ['安全发布与治理', '5 种策略 · 健康检查 · 自动回滚', '审批、RBAC、加密密钥与哈希链审计'],
        ],
      },
    },
    en: {
      displayName: 'Local-First CI/CD',
      tagline: 'Lightweight local-first CI/CD with pipe.yml workflows, remote runners, five release strategies, one-click rollback, RBAC and tamper-proof audit.',
      lead: '**${npmPackage}** is a local-first CI/CD plugin: it reads `pipe.yml` from your repos, runs build steps locally or on registered remote runners, deploys to single or multi-host targets with five strategies, and records every decision in a local SQLite database (`node:sqlite`, no native compile). 37 tools and 50 routes cover projects, pipelines, artifacts, approvals, RBAC, secrets, audit and DORA metrics.',
      highlights: [
        ['pipe.yml v1 & v2 DAG', 'Multi-stage pipelines and job graphs with matrix builds, a sandboxed expression evaluator that never calls `eval`, and a three-pane editor with live preview.'],
        ['Local & remote Runner v2', 'Build on the local host or on registered remote runners over a pull protocol with join tokens, idempotent journaling and optional self-signed TLS.'],
        ['Artifacts & read-only registries', 'Content-addressed artifact store plus read-only OCI (`/v2`), Maven/npm and PyPI registries for reproducible builds.'],
        ['Safe releases, zero-downtime options', 'Five strategies (serial, parallel, rolling, canary, blue-green) with multi-host fan-out, health checks, automatic rollback, deploy locks and runtime presets.'],
        ['Environments, approvals & RBAC', 'dev / staging / prod promotion paths with prod guards, block approvals, four roles, scrypt accounts, API tokens and hash-chained audit events.'],
        ['Reproducible toolchains & secrets', 'Checksum-verified Temurin / Maven / Gradle / Node / Go toolchains, whitelisted built-in actions, build cache and AES-256-GCM encrypted secrets.'],
      ],
      toolsNote: 'core profile exposes 6 tools; the `full` profile unlocks all 37 tools across authoring, releases, runners, governance and storage.',
      coreTools: [
        ['cicd_projects', 'List CI/CD projects and their pipe.yml status.'],
        ['cicd_plan', 'Parse pipe.yml and return the normalized plan / DAG preview.'],
        ['cicd_run', 'Trigger a pipeline run (supports `dryRun`, `stage`, `confirm`, `runner`, `approvalId`).'],
        ['cicd_status', 'Inspect run state, stages and step progress.'],
        ['cicd_logs', 'Read run logs by step or line range.'],
        ['cicd_releases', 'List release history, optionally filtered by host.'],
      ],
      extraGroups: [
        ['Authoring & projects (6)', '`cicd_project_meta` · `cicd_project_create` · `cicd_pipe_save` · `cicd_validate` · `cicd_templates` · `cicd_onboarding`'],
        ['Runtime & observability (4)', '`cicd_cancel` · `cicd_dora` · `cicd_metrics` · `cicd_triggers`'],
        ['Releases & approvals (9)', '`cicd_targets` · `cicd_rollback` · `cicd_environments` · `cicd_approve` · `cicd_promotions` · `cicd_registry` · `cicd_artifacts` · `cicd_locks` · `cicd_notify_ledger`'],
        ['Runners & build cache (3)', '`cicd_runners` · `cicd_toolchain` · `cicd_cache_stats`'],
        ['Identity & governance (6)', '`cicd_auth` · `cicd_users` · `cicd_tokens` · `cicd_rbac` · `cicd_secrets` · `cicd_audit`'],
        ['Storage (3)', '`cicd_storage` · `cicd_database` · `cicd_database_switch`'],
      ],
      uiLine: 'Workbench: projects, three-pane pipe.yml editor, runs with live WebSocket logs and a virtualized log viewer, releases, environments, approvals, runners, secrets, RBAC, audit and a `⌘K` command palette. In-host side panel: `ui://dsh-agent-pack/cicd`. 50 routes (33 exact + prefix routes for webhooks, OCI, Maven/npm and PyPI + live log upgrade).',
      quickstart: [
        ['Write a pipe.yml in your repo', 'Minimal example:', `version: 1
name: demo
targets:
  prod:
    hosts: [app01]
    path: /opt/demo
    runtime: node
    app: demo
stages:
  - id: build
    steps:
      - run: npm ci
      - run: npm test
  - id: release
    needs: [build]
    steps:
      - deploy:
          target: prod`],
        ['Register the project', 'Add it under `projects` in the plugin config, or simply open a directory containing `pipe.yml`; a project in the current working directory is auto-registered.'],
        ['Plan and run with your agent', 'Try these prompts:'],
        ['Approve production and roll back safely', 'Production releases can stop at an approval gate; rollback reuses each host\'s previous release:'],
        ['Open the workbench for the visual editor', 'Launch the shared daemon and jump into the CI/CD panel:', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=cicd'],
      ],
      prompts: [
        'List my CI/CD projects and inspect the latest pipeline runs.',
        'Plan the demo pipeline and show me the stages before running it.',
        'Run the build stage for demo with dryRun first, then approve the production release.',
        'Roll back demo to the previous release.',
      ],
      configRows: [
        ['`workDir`', '`~/.dsh-cicd`', 'Run records, logs, artifacts and the SQLite database.'],
        ['`remoteBase`', '`5174`', 'Port of `dsh-remote` used for SSH deploys; defaults to `webServer.port`.'],
        ['`defaultTarget`', '`prod`', 'Default deploy target when a step omits one.'],
        ['`stepTimeoutSec`', '`600`', 'Per-step timeout.'],
        ['`maxLogBytes`', '`262144`', 'Log bytes kept per run.'],
        ['`projects`', '`[]`', 'Project list (`id`, `name`, `path`, `pipe`, `env`); auto-registers cwd when `pipe.yml` exists.'],
        ['`notify.webhooks`', '`[]`', 'Run / rollback notifications signed with HMAC-SHA256.'],
        ['`scheduler`', '`{ enabled: true, tickSec: 20, pollSec: 60, allowProd: false }`', 'In-process cron and git push polling scheduler.'],
        ['Language preference', '`localStorage[\'dsh.cicd.lang\']`', 'Manual UI language choice; otherwise follows the host `<html lang>`.'],
        ['Data locations', '`~/.dsh-agent-pack/data/plugins/cicd/` + `workDir`', 'Shared daemon state plus run data in `workDir`.'],
      ],
      configCode: `# config.yaml (plugins.'@hongmaple0820/dsh-cicd')
workDir: ~/.dsh-cicd
remoteBase: 5174
defaultTarget: prod
stepTimeoutSec: 600
maxLogBytes: 262144
projects:
  - id: demo
    name: Demo
    path: /srv/demo
    pipe: /srv/demo/pipe.yml
    env: {}
notify:
  webhooks:
    - url: https://hooks.example.com/cicd
      secret: change-me
      events: [run.success, run.failed, rollback.success]
scheduler:
  enabled: true
  tickSec: 20
  pollSec: 60
  allowProd: false`,
      troubleshoot: [
        '**Production run stops at "pending approval"** — expected; approve it in the panel or via `cicd_approve`, or pass `confirm=prod` explicitly.',
        '**Remote runner shows offline** — runners are online based on a 3× heartbeat window; re-register with a fresh join token after revoking an old one.',
        '**Secrets cannot be decrypted** — verify `DSH_CICD_SECRET_KEY` / `DSH_CICD_SECRET_KEY_FILE` or the `secrets.key` permissions (0600); use `cicd_secrets action=stats` to diagnose.',
        '**Audit verification fails** — `cicd_audit action=verify` reports the first broken link (`prev_hash` or `hash`); never edit audit rows directly.',
        '**Port or daemon conflict** — check the shared daemon with `npx -y @hongmaple0820/dsh-agent-pack status` and `npx -y @hongmaple0820/dsh-agent-pack doctor`.',
      ],
    },
    zh: {
      displayName: '本地优先轻量 CI/CD',
      tagline: '本地优先的轻量 CI/CD：pipe.yml 流水线、远端 Runner、五种发布策略、一键回滚、RBAC 与防篡改审计。',
      lead: '**${npmPackage}** 是本地优先的 CI/CD 插件：读取仓库里的 `pipe.yml`，构建步骤在本机或已注册的远端 Runner 执行，支持单机与多主机五种发布策略，所有运行与判定记录写入本地 SQLite（`node:sqlite`，免原生编译）。37 个工具、50 条路由覆盖项目、流水线、制品、审批、RBAC、密钥、审计与 DORA 指标。',
      highlights: [
        ['pipe.yml v1 / v2 DAG', '多阶段流水线与 job 图，支持 matrix 构建；表达式由手写求值器处理，绝不调用 `eval`；三栏编辑器带实时预览。'],
        ['本地与远端 Runner v2', '可在本机构建，也可交给已注册的远端 Runner：拉取式协议、join token 鉴权、幂等 journal 续跑与可选自签 TLS。'],
        ['制品库与只读包仓库', '内容寻址（CAS）制品库，外加只读 OCI（`/v2`）、Maven/npm 与 PyPI 仓库，保证构建可复现。'],
        ['安全发布与零停机策略', '五种策略（串行、并行、滚动、灰度、蓝绿），支持多主机 fan-out、健康检查、自动回滚、部署锁与 runtime 预设。'],
        ['环境、审批与 RBAC', 'dev / staging / prod 晋级路径与生产护栏、阻塞式审批、四种角色、scrypt 账号、API Token 与哈希链审计。'],
        ['可复现工具链与密钥加密', '带校验和的 Temurin / Maven / Gradle / Node / Go 工具链、白名单内置 action、构建缓存与 AES-256-GCM 落盘加密密钥。'],
      ],
      toolsNote: '默认 `core` 档位暴露 6 个工具；`full` 档位解锁全部 37 个工具，覆盖编排、发布、Runner、治理与存储。',
      coreTools: [
        ['cicd_projects', '列出 CI/CD 项目及其 pipe.yml 状态。'],
        ['cicd_plan', '解析 pipe.yml 并返回归一化执行计划 / DAG 预览。'],
        ['cicd_run', '触发流水线运行（支持 `dryRun`、`stage`、`confirm`、`runner`、`approvalId`）。'],
        ['cicd_status', '查看运行状态、阶段与步骤进度。'],
        ['cicd_logs', '按步骤或行范围读取运行日志。'],
        ['cicd_releases', '查看发布记录，可按主机过滤。'],
      ],
      extraGroups: [
        ['项目编排（6）', '`cicd_project_meta` · `cicd_project_create` · `cicd_pipe_save` · `cicd_validate` · `cicd_templates` · `cicd_onboarding`'],
        ['运行与可观测（4）', '`cicd_cancel` · `cicd_dora` · `cicd_metrics` · `cicd_triggers`'],
        ['发布与审批（9）', '`cicd_targets` · `cicd_rollback` · `cicd_environments` · `cicd_approve` · `cicd_promotions` · `cicd_registry` · `cicd_artifacts` · `cicd_locks` · `cicd_notify_ledger`'],
        ['Runner 与缓存（3）', '`cicd_runners` · `cicd_toolchain` · `cicd_cache_stats`'],
        ['身份与治理（6）', '`cicd_auth` · `cicd_users` · `cicd_tokens` · `cicd_rbac` · `cicd_secrets` · `cicd_audit`'],
        ['存储（3）', '`cicd_storage` · `cicd_database` · `cicd_database_switch`'],
      ],
      uiLine: '工作台：项目列表、三栏 pipe.yml 编辑器、运行详情（WebSocket 实时日志 + 虚拟滚动日志面板）、发布、环境、审批、构建主机、密钥、RBAC、审计与 `⌘K` 命令面板。宿主内嵌侧栏：`ui://dsh-agent-pack/cicd`。50 条路由（33 条精确路由 + webhook / OCI / Maven-npm / PyPI 前缀路由 + 实时日志 upgrade）。',
      quickstart: [
        ['在仓库里写一份 pipe.yml', '最小示例：', `version: 1
name: demo
targets:
  prod:
    hosts: [app01]
    path: /opt/demo
    runtime: node
    app: demo
stages:
  - id: build
    steps:
      - run: npm ci
      - run: npm test
  - id: release
    needs: [build]
    steps:
      - deploy:
          target: prod`],
        ['注册项目', '在插件配置的 `projects` 中添加，或直接打开包含 `pipe.yml` 的目录；当前工作目录里的 `pipe.yml` 会自动注册为项目。'],
        ['让 Agent 规划并运行', '可以直接这样说：'],
        ['生产审批与安全回滚', '生产发布会停在审批闸门；回滚复用每台主机各自的 previous 版本：'],
        ['用可视化编辑器调试', '启动共享 Daemon 并打开 CI/CD 面板：', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=cicd'],
      ],
      prompts: [
        '列出我的 CI/CD 项目，看看最近几次流水线运行。',
        '先给我看一下 demo 流水线的执行计划，不要真的跑。',
        '先 dryRun 跑 demo 的 build 阶段，通过后审批生产发布。',
        '把 demo 回滚到上一个发布版本。',
      ],
      configRows: [
        ['`workDir`', '`~/.dsh-cicd`', '运行记录、日志、制品与 SQLite 数据库目录。'],
        ['`remoteBase`', '`5174`', 'SSH 发布复用的 dsh-remote 端口；省略时取 `webServer.port`。'],
        ['`defaultTarget`', '`prod`', '步骤未指定时的默认发布目标。'],
        ['`stepTimeoutSec`', '`600`', '单步超时。'],
        ['`maxLogBytes`', '`262144`', '单次运行保留的日志字节数上限。'],
        ['`projects`', '`[]`', '项目列表（`id`、`name`、`path`、`pipe`、`env`）；当前目录存在 `pipe.yml` 时自动注册。'],
        ['`notify.webhooks`', '`[]`', '运行 / 回滚通知，带 HMAC-SHA256 签名。'],
        ['`scheduler`', '`{ enabled: true, tickSec: 20, pollSec: 60, allowProd: false }`', '进程内 cron 与 git push 轮询调度器。'],
        ['语言偏好', '`localStorage[\'dsh.cicd.lang\']`', '手动切换的界面语言；未设置时跟随宿主 `<html lang>`。'],
        ['数据位置', '`~/.dsh-agent-pack/data/plugins/cicd/` + `workDir`', '共享 Daemon 状态，加上 `workDir` 中的运行数据。'],
      ],
      configCode: `# config.yaml（plugins.'@hongmaple0820/dsh-cicd'）
workDir: ~/.dsh-cicd
remoteBase: 5174
defaultTarget: prod
stepTimeoutSec: 600
maxLogBytes: 262144
projects:
  - id: demo
    name: Demo
    path: /srv/demo
    pipe: /srv/demo/pipe.yml
    env: {}
notify:
  webhooks:
    - url: https://hooks.example.com/cicd
      secret: change-me
      events: [run.success, run.failed, rollback.success]
scheduler:
  enabled: true
  tickSec: 20
  pollSec: 60
  allowProd: false`,
      troubleshoot: [
        '**生产运行停在「待审批」** —— 这是预期行为；在面板或通过 `cicd_approve` 审批，或显式传 `confirm=prod`。',
        '**远端 Runner 显示离线** —— 在线状态按 3 个心跳窗口推算；吊销旧令牌后需用新 join token 重新注册。',
        '**密钥解不开** —— 检查 `DSH_CICD_SECRET_KEY` / `DSH_CICD_SECRET_KEY_FILE` 或 `secrets.key` 权限（0600）；可用 `cicd_secrets action=stats` 诊断。',
        '**审计校验失败** —— `cicd_audit action=verify` 会指出第一处断裂（`prev_hash` 或 `hash`）；不要直接改审计表。',
        '**端口或 Daemon 冲突** —— 用 `npx -y @hongmaple0820/dsh-agent-pack status` 与 `npx -y @hongmaple0820/dsh-agent-pack doctor` 检查共享 Daemon。',
      ],
    },
  },

  'pack-all': {
    name: 'dsh-pack-all',
    npmPackage: '@hongmaple0820/dsh-agent-pack',
    panelId: 'plugins',
    langKey: 'dsh-agent-pack.workbench.lang',
    accent: ['#7c3aed', '#f59e0b'],
    accent2: '#fbbf24',
    glyph: 'ALL',
    tabs: {
      en: ['Plugins', 'Hosts', 'Workbench', 'Doctor', 'Updates'],
      zh: ['插件', '宿主', '工作台', '体检', '更新'],
    },
    preview: {
      en: {
        topTitle: 'DSH Agent Pack (All-in-One)',
        sidebarTitle: 'AGENT PACK WORKBENCH',
        panelTitle: 'One daemon. Four plugins. 14 hosts.',
        subtitle: 'Install once, share state and a visual workbench across every agent host',
        cards: [
          ['AIHot News Radar', '8 tools · 9 tabs', 'AI news, digests, offers & model resets'],
          ['Remote SSH, SFTP & noVNC', '17 tools · host workbench', 'SSH, SFTP, tunnels, PTY & browser desktop'],
          ['WeChat MP Radar', '21 tools · 5 tabs', 'Login-free albums, hot radar & briefings'],
          ['Local-First CI/CD', '37 tools · pipelines UI', 'pipe.yml, runners, strategies & audit'],
        ],
        footnote: '24 core tools + 4 meta tools by default · 83 tools in full profile',
      },
      zh: {
        topTitle: 'DSH Agent Pack 全合一',
        sidebarTitle: 'AGENT PACK 工作台',
        panelTitle: '一个常驻 Daemon，四款插件，14 个宿主',
        subtitle: '装一次，所有 Agent 宿主共享状态与可视化工作台',
        cards: [
          ['AI 热点资讯雷达', '8 工具 · 9 标签页', 'AI 资讯、期刊、免费额度与重置日历'],
          ['远程 SSH / SFTP / noVNC', '17 工具 · 主机工作台', 'SSH、SFTP、隧道、PTY 与浏览器桌面'],
          ['微信公众号雷达', '21 工具 · 5 标签页', '免登录合集、热文发现与每日早报'],
          ['本地优先 CI/CD', '37 工具 · 流水线面板', 'pipe.yml、Runner、发布策略与审计'],
        ],
        footnote: '默认 24 个核心工具 + 4 个元工具 · 完整档位 83 个工具',
      },
    },
    en: {
      displayName: 'DSH Agent Pack (All-in-One)',
      tagline: 'One local daemon, four plugins and 14 agent hosts — shared state, MCP Hub, MCP Apps panels and a visual Web Workbench.',
      lead: '**${npmPackage}** is the all-in-one bundle: it wraps **AIHot News Radar**, **Remote SSH, SFTP & noVNC**, **WeChat MP Radar** and **Local-First CI/CD** into one runtime. Install it once to serve **Claude Code, Codex, ZCode, Antigravity, DSH, Magpie, Orca and OpenCode** as native plugins, plus **WorkBuddy, Claude Desktop, Cursor, Windsurf, Gemini CLI and Cline** as MCP connectors — all sharing a single local daemon, data store and Web Workbench.',
      highlights: [
        ['One daemon, shared state', 'Every plugin shares one local daemon (`127.0.0.1:47320`) and data directory — no SQLite lock contention, no duplicate SSH/noVNC pools, no competing WeChat pollers.'],
        ['MCP Hub for every host', 'Streamable HTTP MCP endpoint, SSE live refresh, self-healing stdio bridge and per-plugin circuit breakers.'],
        ['Bespoke MCP Apps panels', 'Dedicated interactive views at `ui://dsh-agent-pack/{aihot,remote,wxmp,cicd}` for Antigravity `aux_pane`, ZCode UI Plugins and Codex Desktop.'],
        ['14-host one-click setup', '8 native plugin platforms (Claude Code, Codex, ZCode, Antigravity, DSH, Magpie, Orca, OpenCode) plus 6 MCP connector hosts (WorkBuddy, Claude Desktop, Cursor, Windsurf, Gemini CLI, Cline), local-first with atomic config backups.'],
        ['Plugin Store & safe lifecycle', 'Install, update, rollback and uninstall plugins with per-host config backups; uninstall preserves personal data unless you explicitly purge it.'],
        ['Doctor & offline bundles', '`doctor` checks Node, permissions, stale locks, port contention and registry reachability; checksum-verified offline bundles cover air-gapped installs.'],
        ['Token-lean by default', 'The `core` profile exposes 24 core plugin tools plus 4 meta tools (28 total) instead of all 83; switch any plugin to `full` or `workbench-only` at runtime.'],
      ],
      toolsNote: 'core profile exposes 24 plugin core tools + 4 meta tools; full profile unlocks all 83 plugin tools. Meta tools are always available.',
      coreTools: [
        ['agent_pack_status', 'Inspect daemon status, workbench URL, enabled plugins, tool profiles and health.'],
        ['agent_pack_toggle_plugin', 'Enable or disable a plugin, or switch its `toolProfile` (`core` | `full` | `workbench-only`).'],
        ['agent_pack_open_panel', 'Mint a one-time authenticated URL for a Workbench panel (`plugins`, `remote`, `aihot`, `wxmp`, `cicd`).'],
        ['agent_pack_check_updates', 'Check installed plugins for available updates.'],
      ],
      extraTools: null,
      bundleTable: [
        ['AIHot News Radar', '8 tools (5 core) · 12 routes · 9 tabs', 'AI news, digests, free-token offers and model reset calendars'],
        ['Remote SSH, SFTP & noVNC', '17 tools (8 core) · 36 routes', 'SSH / SFTP workbench, 10-host cluster exec, tunnels, PTY and noVNC desktop'],
        ['WeChat MP Radar', '21 tools (5 core) · 32 routes · 5 tabs', 'Login-free album subscriptions, 11-source hot radar, briefings, exports and webhooks'],
        ['Local-First CI/CD', '37 tools (6 core) · 50 routes', 'pipe.yml pipelines, remote Runner v2, five release strategies, rollback, RBAC and audit'],
      ],
      uiLine: 'Workbench: one authenticated local Web UI at `http://127.0.0.1:47320` hosting the Plugin Store, host manager, doctor and all four plugin panels. MCP Apps surfaces: `ui://dsh-agent-pack/aihot`, `remote`, `wxmp`, `cicd`.',
      quickstart: [
        ['Start the shared daemon', 'Launch the daemon and open the Web Workbench, or inspect status first:', `npx -y @hongmaple0820/dsh-agent-pack start --open`],
        ['Connect your agent hosts', 'Preview the exact config files first, then connect every detected host (or pass explicit host ids such as `claude-code,codex,zcode,antigravity,dsh,workbuddy`):', `npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all`],
        ['Use any plugin from the same daemon', 'Ask your agent across plugins — the shared daemon keeps state consistent:'],
        ['Open a specific panel when you need visuals', 'Mint a one-time authenticated link to a panel:', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=remote'],
        ['Keep everything healthy', 'Run diagnostics, check for updates and apply them:', `npx -y @hongmaple0820/dsh-agent-pack doctor --fix
npx -y @hongmaple0820/dsh-agent-pack check-updates
npx -y @hongmaple0820/dsh-agent-pack update --all`],
      ],
      prompts: [
        'Check DSH Agent Pack status and list available plugins.',
        'Show today\'s AI news, then check the load on my servers.',
        'Generate today\'s WeChat briefing and list my CI/CD projects.',
      ],
      configRows: [
        ['Home directory', '`~/.dsh-agent-pack` (`DSH_AGENT_PACK_HOME`)', 'Daemon state, plugin data, locks and configs; preserved on uninstall.'],
        ['Daemon port', '`47320` (`--port=`)', 'Listens on `127.0.0.1` only; panel URLs are one-time authenticated.'],
        ['Tool profiles', '`core`', 'Default 24 + 4 meta tools; switch to `full` (83 tools) or `workbench-only` per plugin.'],
        ['Host configs', '`~/.claude`, `~/.codex`, `~/.zcode`, `~/.gemini/antigravity`, `~/.dsh`, `~/.workbuddy/mcp.json`…', 'Atomic writes with automatic backups before changes.'],
        ['Offline install', '`npm run pack:offline`', 'Checksum-verified air-gapped bundles with a setup wizard.'],
        ['Language', '`EN / 中文` toggle + `<html lang>`', 'Workbench follows the host language and remembers manual switches.'],
      ],
      configCode: `# Usually not needed — defaults are portable
dsh-agent-pack connect auto --bundle=dsh-pack-all
# Force npx bundles instead of local repository paths
dsh-agent-pack connect auto --bundle=dsh-pack-all --mode=portable
# Interactive wizard: hosts -> bundle -> mode -> open workbench
dsh-agent-pack setup`,
      troubleshoot: [
        '**Port occupied** — `npx -y @hongmaple0820/dsh-agent-pack stop`, then start again; `doctor` also reports occupancy.',
        '**A host was not detected** — run `npx -y @hongmaple0820/dsh-agent-pack platform-status` and connect it explicitly, e.g. `connect workbuddy --bundle=dsh-pack-all`.',
        '**Update fails or you are offline** — run `npx -y @hongmaple0820/dsh-agent-pack doctor --offline` and install from the offline bundle.',
        '**Data concerns** — uninstall keeps personal data by default; `--purge-data` requires explicit confirmation.',
        '**Repair drifted host configs** — `npx -y @hongmaple0820/dsh-agent-pack doctor --fix` repairs permissions, stale locks, port conflicts and host backups.',
      ],
    },
    zh: {
      displayName: 'DSH Agent Pack 全合一',
      tagline: '一个本地 Daemon、四款插件与 14 个 Agent 宿主 —— 共享状态、MCP Hub、MCP Apps 面板与可视化 Web 工作台。',
      lead: '**${npmPackage}** 是全合一插件包：把 **AI 热点资讯雷达**、**远程 SSH / SFTP / noVNC**、**微信公众号雷达** 与 **本地优先 CI/CD** 打包成统一运行时。安装一次，即可作为原生插件服务 **Claude Code、Codex、ZCode、Antigravity、DSH、Magpie、Orca、OpenCode**，并作为 MCP 连接器接入 **WorkBuddy、Claude Desktop、Cursor、Windsurf、Gemini CLI、Cline** —— 所有宿主共享同一个本地 Daemon、数据存储与 Web 工作台。',
      highlights: [
        ['一个 Daemon，共享状态', '所有插件共用同一个本地 Daemon（`127.0.0.1:47320`）与数据目录，避免 SQLite 锁竞争、重复 SSH/noVNC 连接池与公众号轮询冲突。'],
        ['面向所有宿主的 MCP Hub', 'Streamable HTTP MCP 端点、SSE 实时刷新、stdio 自愈桥与按插件隔离的熔断器。'],
        ['专属 MCP Apps 面板', '为 `aihot` / `remote` / `wxmp` / `cicd` 提供专属交互视图 `ui://dsh-agent-pack/<id>`，支持 Antigravity `aux_pane`、ZCode UI 插件与 Codex Desktop。'],
        ['14 个宿主一键接入', '8 个原生插件平台（Claude Code、Codex、ZCode、Antigravity、DSH、Magpie、Orca、OpenCode）+ 6 个 MCP 连接器宿主（WorkBuddy、Claude Desktop、Cursor、Windsurf、Gemini CLI、Cline），本地目录优先并原子备份原配置。'],
        ['插件商店与安全生命周期', '插件安装 / 更新 / 回滚 / 卸载自动备份宿主配置；卸载默认保留个人数据，只有显式 `--purge-data` 才会清理。'],
        ['体检与离线整包', '`doctor` 检查 Node、权限、陈旧锁、端口占用与更新源连通性；带校验和的离线整包支持断网环境安装。'],
        ['默认省 token', '默认 `core` 档位只暴露 24 个插件核心工具 + 4 个元工具（共 28 个），而不是全部 83 个；运行期可按插件切换到 `full` 或 `workbench-only`。'],
      ],
      toolsNote: '默认 `core` 档位暴露 24 个插件核心工具 + 4 个元工具；`full` 档位解锁全部 83 个插件工具。元工具始终可用。',
      coreTools: [
        ['agent_pack_status', '查看 Daemon 状态、工作台地址、已启用插件、工具档位与健康状况。'],
        ['agent_pack_toggle_plugin', '启用 / 停用插件，或切换其 `toolProfile`（`core` / `full` / `workbench-only`）。'],
        ['agent_pack_open_panel', '为工作台面板（`plugins`、`remote`、`aihot`、`wxmp`、`cicd`）生成一次性鉴权链接。'],
        ['agent_pack_check_updates', '检查已安装插件是否有可用更新。'],
      ],
      extraTools: null,
      bundleTable: [
        ['AI 热点资讯雷达', '8 工具（5 核心）· 12 路由 · 9 标签页', 'AI 资讯、日/周/月期刊、免费额度与大模型重置日历'],
        ['远程 SSH / SFTP / noVNC', '17 工具（8 核心）· 36 路由', 'SSH / SFTP 工作台、10 台并发巡检、隧道、PTY 与 noVNC 桌面'],
        ['微信公众号雷达', '21 工具（5 核心）· 32 路由 · 5 标签页', '免登录合集订阅、11 路热文雷达、每日早报、7 格式导出与 Webhook'],
        ['本地优先 CI/CD', '37 工具（6 核心）· 50 路由', 'pipe.yml 流水线、远端 Runner v2、五种发布策略、回滚、RBAC 与审计'],
      ],
      uiLine: '工作台：`http://127.0.0.1:47320` 上的本地鉴权 Web UI，集成插件商店、宿主管理、体检与四个插件面板。MCP Apps 视图：`ui://dsh-agent-pack/aihot`、`remote`、`wxmp`、`cicd`。',
      quickstart: [
        ['启动共享 Daemon', '启动 Daemon 并打开 Web 工作台，或先查看状态：', `npx -y @hongmaple0820/dsh-agent-pack start --open`],
        ['接入 Agent 宿主', '先用 `--dry-run` 预览会改写哪些配置，再一键接入所有已检测到的宿主（也可显式指定宿主，如 `claude-code,codex,zcode,antigravity,dsh,workbuddy`）：', `npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all`],
        ['在同一个 Daemon 上使用四个插件', '所有插件共享状态，可以直接在 Agent 里跨插件提问：'],
        ['需要界面时打开指定面板', '生成一次性鉴权链接打开对应面板：', 'npx -y @hongmaple0820/dsh-agent-pack open --panel=remote'],
        ['保持健康与更新', '运行体检、检查更新并应用：', `npx -y @hongmaple0820/dsh-agent-pack doctor --fix
npx -y @hongmaple0820/dsh-agent-pack check-updates
npx -y @hongmaple0820/dsh-agent-pack update --all`],
      ],
      prompts: [
        '查看 DSH Agent Pack 状态，并列出可用插件。',
        '先看今天的 AI 热点，再帮我检查服务器负载。',
        '生成今天的公众号早报，并列出我的 CI/CD 项目。',
      ],
      configRows: [
        ['主目录', '`~/.dsh-agent-pack`（`DSH_AGENT_PACK_HOME`）', 'Daemon 状态、插件数据、锁与配置；卸载默认保留。'],
        ['Daemon 端口', '`47320`（`--port=`）', '只监听 `127.0.0.1`；面板链接使用一次性鉴权。'],
        ['工具档位', '`core`', '默认 24 + 4 个元工具；可按插件切换 `full`（83 工具）或 `workbench-only`。'],
        ['宿主配置', '`~/.claude`、`~/.codex`、`~/.zcode`、`~/.gemini/antigravity`、`~/.dsh`、`~/.workbuddy/mcp.json` 等', '原子写入，修改前自动备份。'],
        ['离线安装', '`npm run pack:offline`', '带校验和的离线整包与安装向导。'],
        ['语言', '`EN / 中文` 切换 + `<html lang>`', '工作台跟随宿主语言，并记住手动切换结果。'],
      ],
      configCode: `# 通常不需要额外配置 —— 默认值即可移植使用
dsh-agent-pack connect auto --bundle=dsh-pack-all
# 强制使用 npx 便携包而不是本地仓库路径
dsh-agent-pack connect auto --bundle=dsh-pack-all --mode=portable
# 交互向导：宿主 -> 插件包 -> 模式 -> 打开工作台
dsh-agent-pack setup`,
      troubleshoot: [
        '**端口被占用** —— 执行 `npx -y @hongmaple0820/dsh-agent-pack stop` 后再启动；`doctor` 也会报告端口占用。',
        '**宿主没被检测到** —— 运行 `npx -y @hongmaple0820/dsh-agent-pack platform-status`，并显式接入，如 `connect workbuddy --bundle=dsh-pack-all`。',
        '**更新失败或断网** —— 运行 `npx -y @hongmaple0820/dsh-agent-pack doctor --offline`，并使用离线整包安装。',
        '**担心数据安全** —— 卸载默认保留个人数据；`--purge-data` 需要显式确认。',
        '**宿主配置漂移修复** —— `npx -y @hongmaple0820/dsh-agent-pack doctor --fix` 修复权限、陈旧锁、端口冲突与宿主备份。',
      ],
    },
  },
}

/* ------------------------------------------------------------------ *
 * README 渲染
 * ------------------------------------------------------------------ */

function renderReadme(bundle, lang, pluginId, info) {
  const L = LABELS[lang]
  const c = info[lang]
  const version = bundle.version
  const langLine = `**[English](README.md) · [简体中文](README.zh-CN.md)**`
  const docsLink = pluginId === 'pack-all'
    ? `${HOMEPAGE_URL}#doc/pkg-dsh-agent-pack`
    : `${HOMEPAGE_URL}#doc/pkg-${info.name}`
  const npmUrl = `${NPM_BASE}${info.npmPackage}`
  const fill = (text) => text
    .replaceAll('${npmPackage}', info.npmPackage)
    .replaceAll('${name}', bundle.name)
    .replaceAll('${langKey}', info.langKey)

  const lines = []
  const starBadge = `[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](${REPO_URL})`
  const communityBadge = `[![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](${HOMEPAGE_URL}#community)`
  lines.push(`# ${c.displayName} (\`${bundle.name}\` v${version})`)
  lines.push('')
  lines.push(`${starBadge} ${communityBadge} [![version](https://img.shields.io/badge/version-${encodeURIComponent(version)}-${info.accent[0].slice(1)}.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](${LICENSE_URL}) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#${lang === 'en' ? 'internationalization' : '国际化'}) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#${lang === 'en' ? 'tools--ui' : '工具与界面'})`)
  lines.push('')
  lines.push(`**${c.tagline}**`)
  lines.push('')
  lines.push(`${langLine} · [${L.navWebsite}](${HOMEPAGE_URL}) · [${L.navDocs}](${docsLink}) · [${L.navTutorials}](${HOMEPAGE_URL}#tutorials) · [${L.navFaq}](${HOMEPAGE_URL}#faq) · [${L.navChangelog}](${REPO_URL}/blob/main/CHANGELOG.md) · [${L.navNpm}](${npmUrl}) · [${L.issues}](${ISSUES_URL}) · [${L.navStar}](${REPO_URL})`)
  lines.push('')
  // 作者与协议摘要块（顶部）
  const topMeta = lang === 'en'
    ? [
        `> **Author:** 鸿枫 / [hongmaple](${AUTHOR_URL}) · **Upstream:** [github.com/hongmaple0820/dsh-plugin-pack](${REPO_URL})`,
        `> **License:** [${LICENSE_NAME}](${LICENSE_URL}) (published artifacts free, including commercial use; commercial source licensing requires a paid license) · **Commercial licensing:** 2496155694@qq.com`,
        `> **Website / Docs:** <${HOMEPAGE_URL}> · **Issues:** <${ISSUES_URL}>`,
      ]
    : [
        `> **作者：** 鸿枫 / [hongmaple](${AUTHOR_URL}) · **上游仓库：** [github.com/hongmaple0820/dsh-plugin-pack](${REPO_URL})`,
        `> **协议：** [${LICENSE_NAME}](${LICENSE_URL})（使用发布的制品免费，含商业使用；源码商用需付费授权） · **商业授权：** 2496155694@qq.com`,
        `> **官网 / 文档：** <${HOMEPAGE_URL}> · **问题反馈：** <${ISSUES_URL}>`,
      ]
  lines.push(...topMeta)
  lines.push('')
  lines.push(`> ${fill(L.starBanner)}`)
  lines.push('')
  lines.push(`![${c.displayName} ${L.previewAlt}](assets/preview-${lang}.svg)`)
  lines.push('')
  lines.push(`*${L.previewCaption}*`)
  lines.push('')

  // 插件阐述
  lines.push(`## ${L.what}`)
  lines.push('')
  lines.push(fill(c.lead))
  lines.push('')
  for (const [title, desc] of c.highlights) lines.push(`- **${fill(title)}** — ${fill(desc)}`)
  lines.push('')

  // 工具与界面
  lines.push(`## ${L.tools}`)
  lines.push('')
  lines.push(`${L.toolsNotePrefix} ${fill(c.toolsNote)}`)
  lines.push('')
  if (c.bundleTable) {
    const headers = lang === 'en'
      ? ['Bundle in this pack', 'Surface', 'What you get']
      : ['包内插件', '能力面', '你能得到什么']
    lines.push(table(headers, c.bundleTable.map((row) => row.map((cell) => fill(cell)))))
    lines.push('')
  }
  if (c.coreTools && c.coreTools.length) {
    lines.push(`### ${L.coreTools}`)
    lines.push('')
    lines.push(table(lang === 'en' ? ['Tool', 'What it does'] : ['工具', '作用'], c.coreTools.map(([n, d]) => [`\`${n}\``, fill(d)])))
    lines.push('')
  }
  if (c.extraTools && c.extraTools.length) {
    lines.push(`### ${L.extraTools}`)
    lines.push('')
    lines.push(table(lang === 'en' ? ['Tool', 'What it does'] : ['工具', '作用'], c.extraTools.map(([n, d]) => [`\`${n}\``, fill(d)])))
    lines.push('')
  }
  if (c.extraGroups && c.extraGroups.length) {
    lines.push(`### ${L.extraTools}`)
    lines.push('')
    for (const [group, names] of c.extraGroups) lines.push(`- **${group}:** ${names}`)
    lines.push('')
  }
  lines.push(fill(c.uiLine))
  lines.push('')

  // 快速上手
  lines.push(`## ${L.quickstart}`)
  lines.push('')
  c.quickstart.forEach((step, i) => {
    const [title, text, code] = step
    lines.push(`${i + 1}. **${fill(title)}**${text ? ` — ${fill(text)}` : ''}`)
    if (code) {
      lines.push('')
      lines.push('   ```' + (code.includes('\n') && /^(version:|workDir:|timeoutMs:)/.test(code) ? 'yaml' : 'bash'))
      for (const codeLine of code.split('\n')) lines.push(`   ${codeLine}`)
      lines.push('   ```')
      lines.push('')
    }
    if (i === 2 && c.prompts) {
      lines.push('')
      for (const prompt of c.prompts) lines.push(`   - \`${prompt}\``)
      lines.push('')
    }
  })
  if (!lines[lines.length - 1]) lines.pop()
  lines.push('')

  // 安装方式
  lines.push(`## ${L.install}`)
  lines.push('')
  lines.push(`### ${L.requirements}`)
  lines.push('')
  lines.push(`- ${L.req1}`)
  lines.push(`- ${L.req2}`)
  lines.push(`- ${L.req3}`)
  lines.push('')
  lines.push(`### 1. ${L.platformClaude}`)
  lines.push('')
  lines.push(L.installClaudeText.replaceAll('${name}', bundle.name))
  lines.push('')
  lines.push('```bash')
  lines.push('claude plugin marketplace add hongmaple0820/dsh-plugin-pack')
  lines.push(`claude plugin install ${bundle.name}@dsh-plugin-pack`)
  lines.push('```')
  lines.push('')
  lines.push(`### 2. ${L.platformCodex}`)
  lines.push('')
  lines.push(L.installCodexText.replaceAll('${name}', bundle.name))
  lines.push('')
  lines.push('```bash')
  lines.push('codex plugin marketplace add hongmaple0820/dsh-plugin-pack')
  lines.push('```')
  lines.push('')
  lines.push(`### 3. ${L.platformAgy}`)
  lines.push('')
  lines.push(L.installAgyText.replaceAll('${displayName}', c.displayName).replaceAll('${name}', bundle.name))
  lines.push('')
  lines.push(`### 4. ${L.platformZcode}`)
  lines.push('')
  lines.push(L.installZcodeText.replaceAll('${displayName}', c.displayName))
  lines.push('')
  lines.push(`### 5. ${L.platformMulti}`)
  lines.push('')
  lines.push(L.installMultiText)
  lines.push('')
  lines.push('```bash')
  lines.push(`npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=${bundle.name} --dry-run`)
  lines.push(`npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=${bundle.name}`)
  lines.push('```')
  lines.push('')
  if (bundle.isAll) {
    lines.push('```bash')
    lines.push(`npm install -g @hongmaple0820/dsh-agent-pack@${version}`)
    lines.push('dsh-agent-pack start --open')
    lines.push('```')
    lines.push('')
  }
  lines.push(`### 6. ${L.platformStandalone}`)
  lines.push('')
  lines.push(L.installStandaloneText)
  lines.push('')
  const standaloneCmd = bundle.isAll
    ? 'npx -y -p @hongmaple0820/dsh-agent-pack dsh-agent-pack-mcp --profile=core --bootstrap'
    : `npx -y ${info.npmPackage} --profile=core`
  lines.push('```bash')
  lines.push(standaloneCmd)
  if (bundle.isAll) {
    lines.push('npx -y @hongmaple0820/dsh-agent-pack open --panel=plugins')
  } else {
    lines.push(`npx -y ${info.npmPackage} open`)
  }
  lines.push('```')
  lines.push('')
  lines.push(`> ${L.installDshText.replaceAll('${npmPackage}', info.npmPackage).replaceAll('${name}', bundle.name)}`)
  lines.push('')

  // 配置与数据
  lines.push(`## ${L.config}`)
  lines.push('')
  lines.push(table(L.configTable, c.configRows.map((row) => row.map((cell) => fill(cell)))))
  lines.push('')
  if (c.configCode) {
    lines.push('```yaml')
    for (const codeLine of c.configCode.split('\n')) lines.push(codeLine)
    lines.push('```')
    lines.push('')
  }

  // 自检与排查
  lines.push(`## ${L.verify}`)
  lines.push('')
  lines.push(L.verifyCmds)
  lines.push('')
  lines.push('```bash')
  const panelId = info.panelId
  lines.push('npx -y @hongmaple0820/dsh-agent-pack status')
  lines.push('npx -y @hongmaple0820/dsh-agent-pack doctor')
  lines.push(`npx -y @hongmaple0820/dsh-agent-pack open --panel=${panelId}`)
  lines.push('```')
  lines.push('')
  for (const item of c.troubleshoot) lines.push(`- ${fill(item)}`)
  lines.push('')

  // 国际化
  lines.push(`## ${L.i18n}`)
  lines.push('')
  lines.push(fill(L.i18nText))
  lines.push('')

  // Star 支持（独立小节，放在社区之前，避免被埋在末尾 bullet 里）
  lines.push(`## ${L.starHeading}`)
  lines.push('')
  lines.push(fill(L.star))
  lines.push('')
  lines.push(L.starNext)
  lines.push('')
  lines.push(`1. ${L.starStepIssue}`)
  lines.push(`2. ${L.starStepWatch}`)
  lines.push(`3. ${L.starStepPass}`)
  lines.push('')
  lines.push(`> ${fill(L.starThanks)}`)
  lines.push('')

  // 社区
  lines.push(`## ${L.community}`)
  lines.push('')
  lines.push(`- ${L.commAuthor}`)
  lines.push(`- ${L.commLicense}`)
  lines.push(`- ${L.commDocs}`)
  lines.push(`- ${L.commSource}`)
  lines.push(`- ${L.commSponsor}`)
  lines.push(`- ${L.commMore}`)
  lines.push(`- ${L.commChannels}`)
  lines.push('')
  lines.push(`![${L.commQrAlt}](${QR_URL})`)
  lines.push('')
  return lines.join('\n')
}

/**
 * 生成某个插件包的平台说明文档与静态资源。
 * @returns {{ files: Record<string, string> }}
 */
export function buildPluginDocFiles(bundle) {
  const pluginId = bundle.isAll ? 'pack-all' : bundle.skills[0].id
  const info = DOCS[pluginId]
  if (!info) throw new Error(`未知插件文档：${pluginId}`)
  const files = {}
  for (const lang of ['en', 'zh']) {
    files[`README${lang === 'zh' ? '.zh-CN' : ''}.md`] = renderReadme(bundle, lang, pluginId, info)
    files[`assets/preview-${lang}.svg`] = renderPreviewSvg(pluginId, lang, bundle.version, info)
  }
  return { files }
}

export { DOCS, TOOL_COUNTS }
