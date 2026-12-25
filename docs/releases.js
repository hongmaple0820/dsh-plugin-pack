/*
 * Single source of truth for the public product version, roadmap and changelog.
 * Keep this file in sync with ROADMAP.md, CHANGELOG.md and package.json:
 *  - `current` must equal the root package.json `version`.
 *  - Every roadmap/changelog item carries both `zh` and `en` copy with identical keys.
 *  - Status markers are text-based so they never rely on color alone.
 */
window.DSH_RELEASES = {
  product: 'DSH Plugin Pack',
  current: '1.0.0',
  lastUpdated: '2026-12-17',
  roadmap: {
    now: [
      {
        id: 'v1-artifacts',
        status: 'released',
        zh: {
          title: '双轨协议与 6 款原生 DSH 插件',
          desc: 'Community License v2.0（制品免费含商用）+ 6 款零额外运行时依赖插件 + 多 Agent 统一运行时 1.0.0 已发布。',
        },
        en: {
          title: 'Dual-track license & 6 native DSH plugins',
          desc: 'Community License v2.0 (artifacts free, commercial use included) + six zero-extra-dependency plugins + the multi-agent runtime shipped in 1.0.0.',
        },
      },
      {
        id: 'interactive-cli',
        status: 'released',
        zh: {
          title: '交互式 CLI 体验升级',
          desc: '无参数入口、setup / connect / install / update / uninstall 统一品牌横幅、分步向导、计划摘要与结果总结；非 TTY 与 --json 保持纯 JSON。',
        },
        en: {
          title: 'Interactive CLI experience upgrade',
          desc: 'Branded banner, numbered wizard, plan summary and result recap for the no-arg entry plus setup / connect / install / update / uninstall; pure JSON stays intact for non-TTY and --json.',
        },
      },
      {
        id: 'site-roadmap',
        status: 'released',
        zh: {
          title: '官网路线图与更新日志',
          desc: '官网新增 #roadmap 与 #changelog 章节，版本、路线图与日志数据集中在 docs/releases.js，当前版本与 package.json 绑定。',
        },
        en: {
          title: 'Website roadmap & changelog',
          desc: 'New #roadmap and #changelog sections driven by docs/releases.js as the single data source, with the current version bound to package.json.',
        },
      },
      {
        id: 'site-docs-hub',
        status: 'released',
        zh: {
          title: '站内文档中心、在线留言与访问统计',
          desc: '19 篇仓库文档预渲染为 docs/pages/*.js 并按需加载，官网 #docs 章节与插件卡片支持站内阅读、侧栏目录与 #doc/<slug> 深链；#guestbook 基于真实 GitHub Issues 留言；右下角悬浮 HUD 采用混合计数（Vercount 提供 PV / UV / 本页浏览，自建多站点共享计数 Worker 提供在线人数，另附 GitHub Star）；docs:health 门禁接入发版流程。',
        },
        en: {
          title: 'In-site docs center, guestbook & visit stats',
          desc: '19 repository documents pre-rendered into docs/pages/*.js and lazy-loaded, readable in-site from the #docs section and plugin cards with a sidebar TOC and #doc/<slug> deep links; #guestbook backed by real GitHub Issues; hybrid visit stats in the floating bottom-right HUD (PV / UV / page views from Vercount, online from a self-hosted multi-site counting Worker, plus GitHub stars); docs:health wired into the release gate.',
        },
      },
      {
        id: 'changelog-automation',
        status: 'released',
        zh: {
          title: '更新日志自动化',
          desc: 'scripts/changelog-draft.mjs 从 Conventional Commits 生成 Keep a Changelog 草稿，--write 写入 CHANGELOG.md 并同步头部版本/日期，--check 在发版前校验根 package.json、docs/releases.js 与 CHANGELOG.md 版本一致且子包版本号合法；已接入 release.mjs、release:check 与 prerelease。',
        },
        en: {
          title: 'Changelog automation',
          desc: 'scripts/changelog-draft.mjs drafts Keep a Changelog entries from Conventional Commits; --write inserts the draft into CHANGELOG.md and syncs the header version/date, while --check verifies root package.json, docs/releases.js and CHANGELOG.md agree and sub-package versions are valid before release; wired into release.mjs, release:check and prerelease.',
        },
      },
      {
        id: 'doctor-self-heal',
        status: 'released',
        zh: {
          title: '一键自检与修复',
          desc: 'doctor 覆盖 Node.js 版本与内置 node:sqlite、插件数据目录读写权限、Daemon 锁与端口占用、已连接宿主的配置备份（*.dsh-backup.*，--fix 可补建）与更新源连通性（默认探测，--offline 跳过）；--fix 仅修复缺失目录、陈旧锁、旧数据迁移与缺失备份，不覆盖个人数据。',
        },
        en: {
          title: 'One-command doctor & self-healing',
          desc: 'doctor covers Node.js version and built-in node:sqlite, plugin data directory permissions, daemon lock and port occupancy, config backups for connected hosts (*.dsh-backup.*, created by --fix) and update-source reachability (probed by default, --offline skips it); --fix only repairs missing directories, stale locks, legacy data migration and missing backups, never overwriting personal data.',
        },
      },
      {
        id: 'docs-alignment',
        status: 'released',
        zh: {
          title: '文档与发布面持续对齐',
          desc: '三份 README、官网与 npm 包页面保持同一套作者、协议、安装与社区信息；7 个子包 package.json 补齐 license / author / bugs / repository 并随包附带 LICENSE，子包 README 版本声明与 package.json 对齐并统一作者 / 协议 / 社区页脚，docs:health 增加子包元数据门禁。',
        },
        en: {
          title: 'Docs & release surface alignment',
          desc: 'All three READMEs, the website and npm package pages keep one consistent set of author, license, install and community facts; all 7 sub-packages declare license / author / bugs / repository, ship a LICENSE file, align their README version claims with package.json and share one author / license / community footer, enforced by a docs:health package-metadata gate.',
        },
      },
      {
        id: 'host-observability',
        status: 'released',
        zh: {
          title: '原生宿主安装可观测性',
          desc: 'platform-status / update-platforms 输出结构化漂移原因（缺失回执、SHA-256 不匹配、版本落后、源码变更、本地路径失效）与可执行修复建议；connect / update-platforms 按宿主保存回滚快照，支持 rollback-platform CLI、Daemon API 与 Web 工作台单宿主修复及回滚预览（保留个人数据）。',
        },
        en: {
          title: 'Native host install observability',
          desc: 'platform-status / update-platforms emit structured drift diagnostics (missing receipt, SHA-256 mismatch, version drift, manifest change, broken local bridge path) with actionable fix commands; connect / update-platforms save per-host rollback snapshots wired to the rollback-platform CLI, Daemon API and Web Workbench preview while preserving personal data.',
        },
      },
      {
        id: 'offline-install',
        status: 'released',
        zh: {
          title: '离线安装体验',
          desc: '离线整包内嵌 BUNDLE-SHA256SUMS.txt 全量文件校验和与断网引导脚本（offline-setup.mjs、install-offline.cmd / install-offline.sh），支持零网络 SHA-256 完整性校验、篡改拦截、14 宿主本地目录接入与 doctor --offline 体检。',
        },
        en: {
          title: 'Offline install experience',
          desc: 'Offline bundles ship a full BUNDLE-SHA256SUMS.txt manifest plus air-gapped guided installers (offline-setup.mjs, install-offline.cmd / install-offline.sh) supporting zero-network SHA-256 verification, tamper rejection, 14-host local wiring and offline doctor checks.',
        },
      },
    ],
    next: [],
    later: [
      {
        id: 'more-hosts',
        status: 'planned',
        zh: {
          title: '更多原生插件平台适配',
          desc: '跟进主流 Agent 宿主的插件规范变化，保持单一 Daemon 与共享 SQLite 架构。',
        },
        en: {
          title: 'More native plugin hosts',
          desc: 'Track plugin-spec changes across major agent hosts while keeping the single-daemon and shared-SQLite architecture.',
        },
      },
      {
        id: 'plugin-sandbox',
        status: 'planned',
        zh: {
          title: '插件权限与安全沙箱',
          desc: '为第三方插件提供能力声明、最小权限与审计日志。',
        },
        en: {
          title: 'Plugin permissions & sandbox',
          desc: 'Capability declarations, least privilege and audit logs for third-party plugins.',
        },
      },
      {
        id: 'roadmap-visual',
        status: 'planned',
        zh: {
          title: '可视化路线图筛选与同步',
          desc: '官网已支持按状态筛选路线图条目（已上线）；剩余部分为与 GitHub Milestones 建立只读同步。',
        },
        en: {
          title: 'Filterable roadmap & milestone sync',
          desc: 'Status filtering on the site is live; the remaining piece is mirroring GitHub Milestones read-only.',
        },
      },
    ],
  },
  changelog: [
    {
      version: 'Unreleased',
      date: '2026-12-15',
      zh: {
        tag: '进行中',
        added: [
          '官网顶部导航折叠 + 二级菜单 + 全断点自适应：顶层由 12 项收敛为 5 项直达（概览 / 插件目录 / 安装配置 / 教程 / 文档中心）加「更多」下拉（知识库 / 常见问题 / 路线图 / 更新日志 / 社区 / 留言 / 参与共建），支持 ↑ ↓ Home End 键盘遍历、点击外部收起；<= 1120px 收起为汉堡按钮，两列 grid 一次铺开全部 12 个入口（二级菜单用 display: contents 复用同一套 DOM，不复制导航也不会漏项），Esc 按「导航 → 搜索 → 阅读器 → 抽屉 → 灯箱」优先级消费；<= 640px 与 <= 430px 分档让出品牌名 / GitHub 文字 / 主题文案 / 版本号，390px 下零横向溢出。docs:health 新增 nav 门禁与 2 项负向自测。',
          '官网新增全站搜索（Ctrl / ⌘ + K）：页头搜索按钮 + 命令面板式浮层，输入即搜，↑ ↓ 选择、Enter 跳转、Esc 关闭；结果按「文档 / 插件 / 页面章节 / 教程 / FAQ / 路线图 / 更新日志 / 赞助商」分组并高亮命中词，文档直达 #doc/<slug> 小节锚点、插件直接打开详情抽屉。索引由 docs-pages.mjs 在构建期按 h2/h3 切块生成 docs/search-index.js（19 篇 / 343 块），首次打开搜索才按需注入；docs:health 新增 search 门禁与负向自测，索引版本与文档清单版本不一致即失败。',
          '官网新增「更新路线图（#roadmap）」与「更新日志（#changelog）」章节并进入顶部导航；版本、路线图与日志数据集中在 docs/releases.js，当前版本通过 [data-version] 与 package.json 绑定。',
          '官网路线图支持按状态筛选（全部 / 已发布 / 进行中 / 计划中），中英双语，空列自动隐藏；复用 docs/releases.js 的 status 字段，无新增数据源。',
          'dsh-agent-pack 交互式 CLI 新增品牌横幅（版本、作者「鸿枫 / hongmaple」、作者官网、项目官网、开源协议）与分步向导：setup / connect 支持编号选择宿主、插件包、安装模式，带默认项标记、计划摘要与结果总结。',
          'dsh-agent-pack 新增 --json 统一契约：非 TTY、--yes 或 --json 下 stdout 仅输出可直接 JSON.parse 的纯 JSON，不输出横幅、动画或提问。',
          '新增 update 交互式确认（展示当前版本 → 最新版本与同步内容）、uninstall / uninstall-all 交互式卸载预览（默认保留个人记忆数据，清除数据需二次确认）。',
          '仓库根新增 ROADMAP.md 与 CHANGELOG.md（中英双语），三份 README 增加路线图、更新日志与官网锚点入口。',
          '官网新增「站内文档中心（#docs）」：19 篇仓库文档（教程、FAQ、三份 README、7 份插件 README、更新日志、路线图、协议、发版指南、贡献指南、技术规范）预渲染为 docs/pages/*.js 并按需加载，站内阅读器支持 #doc/<slug> 深链、侧栏目录、源文件路径、GitHub 原文链接、代码块复制与图片灯箱。',
          '插件卡片新增站内阅读入口、教程卡片直达对应章节；各章节按钮、贡献区、社区协议区与页脚 LICENSE 全部站内打开，不再跳转 GitHub。',
          '官网新增「在线留言（#guestbook）」：读取真实 GitHub Issues（标题前缀 [Guestbook]，自动排除 PR）并支持加载中 / 空 / 失败三态；发布走预填 GitHub new-issue，不使用本地假数据。',
          '官网右下角悬浮 HUD 改为混合访问统计：PV / UV / 本页浏览由 Vercount 计数（vercount_value_*），在线人数由自建多站点共享计数 Worker（stats.hongmaple.top，独立部署的小服务，静态站仍是纯静态）提供，另加 GitHub Star 数；Worker 侧 GET /api/stats 纯读、POST /api/hit 上报在线、heartbeat 驱动 /api/ping 续在线并校验 r.ok / j.ok / j.site；本地预览只读、预渲染与无头浏览器不计入 Worker、同标签页会话只 hit 一次并走 60s 缓存、POST 失败退化纯 GET、两边都失败才显示 —，在线 0 人时指示灯置灰停动画；不采集留言内容，两套统计互不覆盖。',
          '新增 scripts/docs-pages.mjs（文档预渲染）与 scripts/docs-health.mjs（文档健康门禁）：校验语法、i18n 键对齐、DOM 契约、CLI 命令与源码一致、Node 版本、文档哈希与版本同步、CHANGELOG 标题格式，支持 --self-test 负向验证，并接入 release:check / prerelease / build 与 Pages 工作流。',
          '教程新增本地优先运行链路 SVG 图（docs/assets/install-flow.svg），并补齐前置条件、命令、预期结果与回滚说明。',
          '新增 scripts/changelog-draft.mjs（更新日志自动化）：从 Conventional Commits 生成 Keep a Changelog 草稿，--write 写入 CHANGELOG.md 并同步头部版本/日期，--check 发版前校验根 package.json、docs/releases.js 与 CHANGELOG.md 版本一致且子包版本号合法；接入 release.mjs、release:check、prerelease 与 npm scripts（changelog:draft / changelog:write / changelog:check）。',
          'doctor 增强：新增插件数据目录读写权限检查、Daemon 端口占用探测、已连接宿主的配置备份检查（*.dsh-backup.*，--fix 可补建）；更新源连通性改为默认探测并支持 --offline 跳过；--fix 仍只修复缺失目录、陈旧锁、旧数据迁移与缺失备份，不覆盖个人数据。',
          '原生宿主安装可观测性与按宿主回滚：platform-status / update-platforms 输出结构化漂移明细（driftDetails）与修复建议（remediationHints），connect / update-platforms 保存按宿主回滚快照，新增 rollback-platform CLI、Daemon API 与 Web 工作台单宿主回滚预览（保留个人数据）。',
          '离线安装体验升级：新增 scripts/offline-setup.mjs 断网安装向导，离线整包内嵌 BUNDLE-SHA256SUMS.txt 与 install-offline.cmd / install-offline.sh，支持零网络 SHA-256 自检、篡改拦截、14 宿主本地接入与 doctor --offline 体检。',
          'Web 工作台新增开机启动动画与骨架屏：静态首屏（React 未加载即绘制）与 React 启动层共用同一启动时钟，总时长 5.2s，进度分段显示运行时 / Daemon / 插件清单 / 面板资源四阶段，支持「跳过动画」按钮与 Esc 跳过，sessionStorage 记忆已看过的启动，复访不再重复等待；所有插件面板统一切换经 PanelGate 骨架屏（首次 560ms / 复访 220ms）淡入，尊重 prefers-reduced-motion，标记与动画契约纳入 test/multi-agent.mjs 门禁。',
          '官网新增「赞助页（#sponsor）」与顶部赞助商轮播横幅：docs/partners.js 作为赞助商单一数据源（zh/en 文案、UTM 外链、披露），横幅支持多条目自动轮播、圆点切换、悬停暂停、一键关闭并记忆、尊重 prefers-reduced-motion；赞助页给出「适合 / 不必买」对比与合规披露，页头新增「赞助」入口；所有外链统一 rel="sponsored noopener" 并标注「赞助」，docs:health 新增赞助商门禁与负向自测。',
          '插件包说明文档求 Star 引流升级：7 份 npm 包 README 与 5 份插件包平台说明文档（plugins/<name>/README*.md，由 plugin-docs.js 单一来源生成）统一加入顶部金色 Star 与绿色 Community 徽章（直达官网 #community）、顶部求 Star 号召、双语星标入口与独立 Star 小节，内含「Star 之后还能顺手做这 3 件事」有序清单（筛 good first issue / 直接开 Issue、Watch → Custom → Releases only + 更新日志、分享在线文档并延伸至官网社区 #community 与自愿赞赏 #sponsor），并明示 Star 免费、不解锁任何功能；5 个插件包的 plugin.json 及各宿主 plugin.json、4 个宿主 marketplace 的 description 补一句「Free & open source — if it helps, a Star on GitHub keeps updates coming.」；docs:health 强化 PLUGIN_DOC_STAR 与 PKG_README_STAR 并新增 PLUGIN_DESC_STAR 门禁，负向自测增至 27 项。',
        ],
        changed: [
          '发布面对齐：7 个子包 package.json 补齐 license / author / bugs / repository 并随包附带 LICENSE；子包 README 当前版本声明与 package.json 对齐，统一追加作者 / 协议 / 官网 / 社区页脚；docs:health 新增子包元数据与 LICENSE 文件门禁（含负向自检）。',
          '站内文档中心扩充至 19 篇：7 份插件 README 纳入预渲染与按需加载，README 内的 GitHub blob 绝对链接（如 LICENSE）在站内阅读时改写为 #doc/<slug>；修复链接内徽章图片被绑定灯箱导致的点击冲突。',
          '修正教程、FAQ、官网与三份 README 中的宿主数量为真实值：14 个宿主（8 个原生插件平台 + 6 个 MCP 连接器）。',
          'CHANGELOG.md 条目标题统一为 ## <version> - YYYY-MM-DD，便于发版脚本与站内更新日志提取。',
          'dsh-agent-pack 交互式流程支持 NO_COLOR、文本状态符号（[x] / > / ✓ / !）与 Ctrl+C 取消提示（退出码 130）。',
        ],
        fixed: [
          '修复官网顶部导航与文档中缺少路线图 / 更新日志入口的问题。',
          '修复窄屏下顶部导航入口不可达的老问题：不再用「横向滚动 + 隐藏」把菜单项推到屏幕外，改为 <= 1120px 收起为汉堡面板、两列一次铺开全部 12 个入口；桌面顶层同时收敛为 6 项并加「更多」二级菜单，任意宽度下所有入口都能点到。',
          '修复站内阅读器 Markdown 链接含行内代码时显示占位符的问题。',
          '修复插件卡片「查看文档」同时触发抽屉与阅读器导致文档打不开的问题，改为卡片快速查看 + 站内阅读完整 README。',
          '修复 Markdown 中 LICENSE 链接仍跳转 GitHub、含括号的徽章图片解析错位、阅读器内锚点链接关闭阅读器的问题。',
          '修复 doctor 的 host-backups 检查将 Orca 插件根目录（~/.orca/plugins）误报为缺失备份的问题：改为校验各已安装分包下的 orca-plugin.json，并在 checkHostBackups 与 backupFileIfExists 中统一过滤目录等非文件条目；同时修正 --fix 下存在未修复项时状态被掩盖为 ok 的缺陷。',
        ],
      },
      en: {
        tag: 'In progress',
        added: [
          'The website top navigation collapses into a two-level menu and adapts across every breakpoint: the desktop bar keeps five direct links (Overview / Plugins / Install / Tutorials / Docs) plus a "More" dropdown (Knowledge / FAQ / Roadmap / Changelog / Community / Guestbook / Contribute) with ↑ ↓ Home End keyboard traversal and click-outside dismissal. Below 1121px it collapses into a hamburger button whose panel lays out all 12 entries in a two-column grid (the submenu reuses the same DOM via display: contents, so nothing is duplicated or lost), and Esc is consumed in the order nav → search → doc reader → drawer → lightbox. At 640px and 430px the brand name, GitHub label, theme label and version pill step aside, leaving zero horizontal overflow at 390px. docs:health gains a nav gate with two negative self-tests.',
          'The website gains site-wide search (Ctrl / ⌘ + K): a header button opens a command-palette overlay that searches as you type, with ↑ ↓ to move, Enter to open and Esc to close. Results are grouped by Docs / Plugins / Sections / Tutorials / FAQ / Roadmap / Changelog / Sponsor with query terms highlighted; doc hits deep-link to #doc/<slug> section anchors and plugin hits open the detail drawer. docs-pages.mjs builds docs/search-index.js at build time by chunking each page on h2/h3 (19 docs / 343 chunks), injected on demand the first time search opens. docs:health gains a search gate with negative self-tests, and it fails when the index version drifts from the docs manifest version.',
          'The website gains Roadmap (#roadmap) and Changelog (#changelog) sections linked from the top navigation; versions, roadmap and log data live in docs/releases.js and the current version binds to package.json via [data-version].',
          'The roadmap can be filtered by status (All / Released / In progress / Planned) in both languages, with empty columns hidden; it reuses the status field in docs/releases.js with no new data source.',
          'The dsh-agent-pack interactive CLI now shows a branded banner (version, author 鸿枫 / hongmaple, author site, project site, license) and a numbered wizard: setup / connect let you pick hosts, plugin bundle and install mode by number with default markers, a plan summary and a result recap.',
          'dsh-agent-pack adopts a unified --json contract: on non-TTY, --yes or --json, stdout is pure parseable JSON with no banner, animation or prompts.',
          'update now confirms interactively (current version → latest version and what will be synced); uninstall / uninstall-all preview removals and preserved personal data, keeping data by default and requiring double confirmation to purge.',
          'ROADMAP.md and CHANGELOG.md added at the repository root (bilingual); all three READMEs link to the roadmap, changelog and website anchors.',
          'The website gains an in-site docs center (#docs): 19 repository documents (tutorials, FAQ, all three READMEs, the 7 plugin READMEs, changelog, roadmap, license, release guide, contributing guides, spec) are pre-rendered into docs/pages/*.js and lazy-loaded, readable in an in-site reader with #doc/<slug> deep links, a sidebar TOC, source path, GitHub source link, code copy buttons and an image lightbox.',
          'Plugin cards gain an in-site read button and tutorial cards jump straight to their section; every section button, the contribute and license blocks and the footer LICENSE now open in-site instead of jumping to GitHub.',
          'The website gains a guestbook (#guestbook) backed by real GitHub Issues (title prefix [Guestbook], PRs excluded) with loading / empty / failure states; posting opens a prefilled GitHub new-issue form, with no local fake data.',
          'The bottom-right floating HUD now uses hybrid visit stats: PV / UV / page views come from Vercount (vercount_value_*), online comes from a self-hosted multi-site counting Worker (stats.hongmaple.top, a separately deployed small service; the site stays fully static), plus the GitHub star count. Worker-side GET /api/stats is read-only, POST /api/hit reports presence, heartbeat drives /api/ping to refresh it, and responses are validated for r.ok / j.ok / j.site. Local previews stay read-only, prerendering and headless browsers are not counted by the Worker, each tab session hits once and otherwise uses a 60s cache, a failed POST falls back to one read-only GET, and values show — only when both sources fail; the online indicator turns grey and stops animating at zero. Guestbook content is never collected, and the two sources never overwrite each other.',
          'Added scripts/docs-pages.mjs (docs pre-render) and scripts/docs-health.mjs (docs health gate): checks syntax, i18n key parity, DOM contract, CLI commands against source, Node version, doc hashes and version sync, CHANGELOG heading format, with --self-test negative checks, wired into release:check / prerelease / build and the Pages workflow.',
          'The tutorial gains a local-first runtime flow SVG (docs/assets/install-flow.svg) plus prerequisites, commands, expected results and rollback notes.',
          'Added scripts/changelog-draft.mjs (changelog automation): drafts Keep a Changelog entries from Conventional Commits, --write inserts them into CHANGELOG.md and syncs the header version/date, and --check verifies root package.json, docs/releases.js and CHANGELOG.md agree with valid sub-package versions before release; wired into release.mjs, release:check, prerelease and npm scripts (changelog:draft / changelog:write / changelog:check).',
          'doctor enhancements: plugin data directory read/write permission checks, daemon port occupancy probing and host config backup checks for connected hosts (*.dsh-backup.*, created by --fix); update-source reachability is now probed by default with --offline to skip it; --fix still only repairs missing directories, stale locks, legacy data migration and missing backups without overwriting personal data.',
          'Native host install observability & per-host rollback: platform-status / update-platforms emit structured driftDetails and remediationHints (covering missing receipts, SHA-256 mismatch, version drift, manifest changes and broken local bridge paths); connect / update-platforms record per-host rollback snapshots wired to rollback-platform CLI, Daemon API and Web Workbench preview while preserving personal data.',
          'Offline install experience: added scripts/offline-setup.mjs air-gapped wizard and embedded BUNDLE-SHA256SUMS.txt plus install-offline.cmd / install-offline.sh in offline bundles for zero-network SHA-256 integrity checks, tamper rejection, 14-host local wiring and offline doctor verification.',
          'The web Workbench gains a boot sequence with skeleton screens: a static first paint (drawn before React loads) and the React boot layer share a single startup clock, run 5.2s with four staged progress labels (runtime / daemon / plugin manifest / panel assets), expose a Skip button and the Esc key, and remember the run in sessionStorage so repeat visits do not wait again; every plugin panel now fades in through a PanelGate skeleton (560ms first visit / 220ms repeat), respects prefers-reduced-motion, and the markup plus animation contract is enforced by test/multi-agent.mjs.',
          'The website gains a sponsor page (#sponsor) and a top sponsor carousel banner: docs/partners.js is the single data source (zh/en copy, UTM links, disclosure); the banner supports multi-item rotation, dot switching, pause on hover, one-click dismiss with memory, and respects prefers-reduced-motion; the sponsor page states a fits / skip-it comparison plus an affiliate disclosure, the header gains a Sponsor entry, every sponsor link uses rel="sponsored noopener" and is labelled as sponsored, and docs:health adds a sponsor gate with negative self-tests.',
          'Plugin package docs now make starring easier to act on: all 7 npm package READMEs and the 5 platform plugin docs (plugins/<name>/README*.md, generated from the single source plugin-docs.js) share a gold Star badge and a green Community badge (linking straight to the site #community) at the top, a top-of-file Star call to action, bilingual Star entry points and a dedicated Star section with a three-step "after starring" checklist (filter good first issue or open an issue; Watch → Custom → Releases only plus the changelog; share the live docs and follow through to the site #community and the voluntary #sponsor options), with an honest note that starring is free and unlocks nothing. Every plugin.json plus the .claude-plugin / .codex-plugin / .antigravity-plugin / .zcode-plugin manifests and the 4 host marketplaces now end their description with "Free & open source — if it helps, a Star on GitHub keeps updates coming."; docs:health tightens PLUGIN_DOC_STAR and PKG_README_STAR, adds a PLUGIN_DESC_STAR gate, and brings negative self-tests to 27.',
        ],
        changed: [
          'Release-surface alignment: all 7 sub-package package.json files declare license / author / bugs / repository and ship a LICENSE file; sub-package README version claims match package.json and share one author / license / website / community footer; docs:health gains a package-metadata and LICENSE gate with a negative self-test.',
          'The in-site docs center grows to 19 documents: all 7 plugin READMEs are pre-rendered and lazy-loaded, absolute GitHub blob links inside them (such as LICENSE) are rewritten to #doc/<slug> when read in-site, and badge images wrapped in links no longer trigger the lightbox.',
          'Corrected the host count across the tutorial, FAQ, website and all three READMEs to the real value: 14 hosts (8 native plugin platforms + 6 MCP connectors).',
          'CHANGELOG.md headings unified to ## <version> - YYYY-MM-DD so the release script and in-site changelog can extract them.',
          'dsh-agent-pack interactive flows respect NO_COLOR, use text status markers ([x] / > / ✓ / !) and print a clear Ctrl+C cancellation notice (exit code 130).',
        ],
        fixed: [
          'Fixed the missing roadmap / changelog entry points in the website navigation and docs.',
          'Fixed top navigation entries being unreachable on narrow screens: instead of hiding links behind a horizontal scroll strip, the nav collapses into a hamburger panel below 1121px that lays out all 12 entries in two columns, while the desktop bar is trimmed to six items plus a "More" submenu so every entry stays clickable at any width.',
          'Fixed placeholder text appearing for Markdown links containing inline code inside the in-site reader.',
          'Fixed plugin card "Read docs" firing both the drawer and a reader for an unregistered slug; cards now offer Quick view plus in-site README.',
          'Fixed LICENSE links still jumping to GitHub, badge images with parentheses parsing incorrectly, and in-document anchor links closing the reader.',
          'Fixed doctor host-backups falsely flagging Orca’s plugins root directory (~/.orca/plugins) as a missing backup: now checks each installed bundle’s orca-plugin.json, guards checkHostBackups and backupFileIfExists against non-file/directory paths, and stops masking remaining unfixed entries as ok under --fix.',
        ],
      },
    },
    {
      version: '1.0.0',
      date: '2026-12-02',
      zh: {
        tag: '稳定版',
        added: [
          '发布 6 款零额外第三方运行时依赖的 DeepSeek Harness 原生插件：@hongmaple0820/dsh-wxmp、dsh-remote、dsh-cicd、dsh-aihot、dsh-sidebar-layout、dsh-user-data-backup，内置中英双语与零构建静态官网。',
          '新增 @hongmaple0820/dsh-agent-pack 多 Agent 统一运行时：单一本地常驻 Daemon、MCP Hub、stdio 自愈桥与离线 Web 工作台。',
          '发布 DSH Plugin Pack Community License v2.0：制品（npm 包、Release 离线包、静态官网）任何用途免费含商用；源码商业使用需付费书面授权。',
        ],
        changed: [
          '全量包迁移到 @hongmaple0820/dsh-* 公共 npm 作用域，统一官网与 README 的品牌、作者与协议说明。',
        ],
        fixed: [
          '统一各插件 cordis.patch.yml、i18n 词典与离线打包校验流程，修复跨平台路径与安装清单不一致问题。',
        ],
      },
      en: {
        tag: 'Stable',
        added: [
          'Released six zero-extra-runtime-dependency native DeepSeek Harness plugins: @hongmaple0820/dsh-wxmp, dsh-remote, dsh-cicd, dsh-aihot, dsh-sidebar-layout and dsh-user-data-backup, with bilingual zh/en locales and a zero-build static website.',
          'Added @hongmaple0820/dsh-agent-pack, the unified multi-agent runtime: a single local daemon, MCP Hub, self-healing stdio bridge and offline Web Workbench.',
          'Published DSH Plugin Pack Community License v2.0: artifacts (npm packages, Release bundles, static site) are free for any purpose including commercial use; commercial use of the source code requires a paid written license.',
        ],
        changed: [
          'Migrated all packages to the public @hongmaple0820/dsh-* npm scope and unified brand, author and license copy across the website and READMEs.',
        ],
        fixed: [
          'Unified cordis.patch.yml, i18n dictionaries and offline packaging verification across plugins; fixed cross-platform path and install-manifest mismatches.',
        ],
      },
    },
  ],
}
