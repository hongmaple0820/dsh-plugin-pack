# 更新日志 · Changelog

> 本项目所有值得记录的变更都写在这里。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号与根 `package.json` 对齐。
> All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions align with the root `package.json`.

**项目 / Project:** DSH Plugin Pack（`@hongmaple0820/dsh-*`）
**当前版本 / Current version:** `1.0.0` · **最后更新 / Last updated:** 2026-12-17
**路线图 / Roadmap:** [`ROADMAP.md`](ROADMAP.md) · **官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/#changelog>

---

## Unreleased - 2026-12-17

### 修复 / Fixed
- **干净 CI 检出挂载失败与发版顺序修复**：`dsh-user-data-backup@1.1.2` 将宿主 peer 依赖 `@deepseek-ai/dsh-session/types` 的 `SESSION_FORMAT_VERSION` 改为惰性动态解析，未安装宿主依赖的干净检出（如 GitHub Actions）也能正常挂载，缺少宿主时仅会话导出返回既有的不可用提示；`.github/workflows/release.yml` 在 `windows-latest` 显式检查每一步 `$LASTEXITCODE`，避免 PowerShell 掩盖原生命令失败；`scripts/release.mjs` 恢复 R12 CI-First 顺序（推 Tag 触发 CI → 等待并核验 Release 资产 → 最后发布 npm），避免 CI 失败前已发出问题包，并让 Release 资产核验自动携带 `gh auth token` / `GITHUB_TOKEN`，避免匿名 GitHub API 限流（HTTP 403）中断发版；`release-and-deploy.ps1` 改用哈希表 splatting 传递命名参数，修复 PowerShell 数组 splatting 导致 `release.ps1 -Mode` 校验失败的问题，并纳入 `docs:health` 防回归门禁。
- **Cloudflare Pages 项目缺失导致自定义域名 403**：账号内原本没有 `dsh-plugin-pack` 项目（CI 因 Secrets 为空从未成功部署），`dsh.hongmaple.top` 的 CNAME 指向不存在的项目返回 HTTP 403。已用 Cloudflare CLI 以 `production_branch=main` 创建 `dsh-plugin-pack` 项目（子域 `dsh-plugin-pack.pages.dev`）；`scripts/setup-secrets.mjs` 现优先复用当前终端已有的 `CLOUDFLARE_API_TOKEN` 环境变量（不回显、不经 argv），无需重复粘贴 Token，便于一条命令完成 Secrets 写入并触发 CI 部署。

### 新增 / Added
- **官网顶部导航折叠 + 二级菜单 + 全断点自适应**：顶层从 12 项平铺收敛为 5 项直达（概览 / 插件目录 / 安装配置 / 教程 / 文档中心）加一个「更多」下拉（知识库 / 常见问题 / 路线图 / 更新日志 / 社区 / 留言 / 参与共建），桌面用 `aria-expanded` + `aria-haspopup` 的标准下拉，支持 `↑` `↓` `Home` `End` 键盘遍历与点击外部收起；`<= 1120px` 收起为汉堡按钮 `#navToggle`，面板以两列 grid 一次铺开全部 12 个入口（`.nav-more` / `.nav-more-menu` 用 `display: contents` 复用同一套 DOM，不复制导航、不会漏项），`max-height` 加内部滚动，`Esc` 按「导航 → 搜索 → 阅读器 → 抽屉 → 灯箱」的优先级链消费。窄屏彻底移除了此前「横向滚动条把菜单项藏到屏幕外」的方案，并在 `<= 640px` / `<= 430px` 分档让出版面（隐藏品牌名、GitHub 文字、主题文案，最后收版本号），保证搜索、汉堡与主题入口在 390px 下依然可达且零横向溢出。`docs:health` 新增 `nav` 门禁（DOM 契约、顶层不得超过 6 项、窄屏不得出现 `overflow-x: auto/scroll`、样式与交互逻辑契约）与 2 项负向自测。
- **官网全站搜索（`Ctrl` / `⌘ + K`）**：页头新增搜索按钮与命令面板式浮层，输入即搜并支持 `↑` `↓` 选择、`Enter` 跳转、`Esc` 关闭；结果按「文档 / 插件 / 页面章节 / 教程 / FAQ / 路线图 / 更新日志 / 赞助商」分组，每组按相关度排序、命中词高亮，点击文档结果直接走 `#doc/<slug>` 深链并定位到小节锚点，点击插件结果直接打开详情抽屉。索引由 `scripts/docs-pages.mjs` 在构建期按 `h2` / `h3` 切块生成 `docs/search-index.js`（19 篇 / 343 块），仅在首次打开搜索时才按需注入，不拖慢首屏；`docs:health` 新增 `search` 门禁（DOM 契约、快捷键与按需加载逻辑、样式、索引结构、**索引版本必须与文档清单版本一致**）与 2 项负向自测，改完 md 忘记跑 `npm run docs:pages` 会直接被拦下。
- **自定义域名一键挂载 `scripts/bind-domain.mjs`**：Token 只从环境变量 `CLOUDFLARE_API_TOKEN` 读取（不经命令行参数、不回显），调用 Cloudflare API 幂等绑定 Pages 自定义域名 `dsh.hongmaple.top` → `dsh-plugin-pack.pages.dev`、自动识别 Account ID、自动创建/修正 DNS CNAME（Proxied、ttl 1，遇非 CNAME 记录为防误覆盖而跳过），并执行 HTTPS 200 验收（带重试）；`--verify-only` 可脱离 Token 单独验收；`--dry-run` 只打印计划。新增 `domain:bind` / `domain:dry` / `domain:verify` npm scripts 与零依赖单测 `bind-domain.test.mjs`（9 项），`docs:health` 新增 `bind-domain` 门禁与负向自测。Cloudflare 端部署改为统一触发 CI 工作流（不再依赖本机 `cf`/`wrangler` CLI，修复 Windows `spawnSync cf ENOENT`）。
- **R12 CI-First 发版防线与双托管部署（GitHub Pages + Cloudflare Pages 自定义域名）**：发版流程顺序反转为「先推 Tag 触发 CI → 默认等待云端绿灯（`waitCi` 默认开启，缺 `gh` CLI 拒绝盲发 npm，仅 `--no-wait-ci` 应急跳过）→ 拉取 Release 的 `SHA256SUMS.txt` 核验 `REQUIRED_RELEASE_ASSETS` 全量资产（缺项 / HTTP 404 阻断发 npm，仅 `--skip-release-verify` 应急跳过）→ 最后发 npm」，`release.ps1` 暴露 `-NoWaitCi` / `-SkipReleaseVerify`；新增双托管部署脚本 `deploy-site.mjs` + `deploy-site.ps1` / `.sh` / `.cmd`（`--target github-pages|cloudflare|both`、`--domain` 专指 Cloudflare 主站、`--pages-domain` 单独写 GitHub Pages CNAME、`--dry-run`、`cf`/`wrangler` 自动选择、HTTPS 200 核验），新增 `.github/workflows/deploy-cloudflare-pages.yml`（缺 Secrets 直接失败退出、域名绑定、HTTPS 200 核验）与 `scripts/setup-secrets.mjs` / `.cmd`（GCM admin 校验 + 隐藏输入 Token + 自动取 Account ID + PyNaCl 加密写两项 Secrets + 自动触发部署 + `--dry-run`），并提供一键 `release-and-deploy.ps1` / `.cmd`；`docs:health` 新增 `dual-deploy` 门禁与负向自测，新增 `deploy:github` / `deploy:cloudflare` / `deploy:both` / `deploy:dry` / `secrets:dry` npm scripts 与零依赖单测 `deploy-site.test.mjs` / `setup-secrets.test.mjs`。向用户交付的脚本执行命令一律使用真实绝对路径。
- **官网快速上到顶 / 快速下到底**：页面右下角新增固定悬浮的「顶部 / 底部」按钮（`#quickJump` / `#jumpTop` / `#jumpBottom`），点击平滑滚动直达页面首尾；到达边界自动弱化，尊重 `prefers-reduced-motion`，支持键盘聚焦与中英双语 `aria-label` / `title`，移动端仅显示图标、打印时隐藏，并纳入 `docs:health` 门禁与负向自测。
- **`dsh-remote` 与 `dsh-cicd` 配置叠加层（Layer Overlay）与双轨写路由**：`cordis.patch.yml` 中的 `dsh-remote` 内联 `config.hosts` 与 `dsh-cicd` 的 `runners.joinToken` 改为只读基线 + 本地可写叠加层（支持新增、覆盖、软隐藏 `_deleted`、一键重置恢复基线及一键迁出为独立文件），面板与 Agent 均可直接闭环写入；`dsh-remote` 支持 `POST` JSON 优先与 GET-only 宿主 `405` 自动回退双轨传输，新增 6 个工具至 23 个（含 SFTP 写入/文件操作/检索、远程桌面代理、Host 叠加层重置/迁出与集群并发执行 `remote_cluster_exec`）。
- **`dsh-agent-pack` Agent-First 全栈能力**：MCP Hub 新增 `agent_pack_discover_tools` / `agent_pack_call_tool`（保持 `core` 档轻量上下文）、7 个内置 Prompts（覆盖 `remote_*`、`agent_pack_health_check`、`cicd_ship_check`、`wxmp_daily_digest`、`aihot_briefing`）、`structuredContent` 与含 `code`/`retryable`/`fixHint`/`suggestedNextTool` 的自愈错误契约；Daemon 新增 `/api/agent-pack/events` SSE 事件总线实现 Agent 调用与浏览器 Workbench 实时同步；CLI 新增非交互 `tools --json` / `call --json` / `doctor --json`，并为 5 个业务/运维插件补齐 `SKILL.md`。
- **`dsh-user-data-backup` 工具扩展**：新增只读恢复快照列表工具 `backup_recoveries` 与云端目标连通性验证工具 `backup_remote_test`（共 4 个 Agent 工具，绝不泄露密钥），并补全 `REMOTE_NOT_CONFIGURED` 自愈错误提示。
- **零新增依赖端到端实测体系（`npm run test:e2e:all`）**：新增本地 TCP/SSH 夹具（`test/harness/ssh-fixture.mjs`）与 AgentPack/DSH-Patch 双宿主夹具（`test/harness/dual-host.mjs`），配套 4 套无头 Edge Playwright + MCP + CLI E2E（`remote-agent` / `remote-workbench` / `sidebar-layout` / `pack-all`）。
- 官网新增「更新路线图（`#roadmap`）」与「更新日志（`#changelog`）」章节并进入顶部导航；版本、路线图与日志数据集中在 `docs/releases.js` 单一数据源，当前版本通过 `[data-version]` 与 `package.json` 绑定。
- 官网路线图支持按状态筛选（全部 / 已发布 / 进行中 / 计划中），中英双语，空列自动隐藏；复用 `docs/releases.js` 的 `status` 字段，无新增数据源。
- `dsh-agent-pack` 交互式 CLI 新增品牌横幅（版本、作者「鸿枫 / hongmaple」、作者官网、项目官网、开源协议）与分步向导：`setup` / `connect` 支持编号选择宿主、插件包、安装模式，带默认项标记、计划摘要与结果总结。
- `dsh-agent-pack` 新增 `--json` 统一契约：非 TTY、`--yes` 或 `--json` 下 stdout 仅输出可直接 `JSON.parse` 的纯 JSON，不输出横幅、动画或提问。
- 新增 `update` 交互式确认（展示当前版本 → 最新版本与同步内容）、`uninstall` / `uninstall-all` 交互式卸载预览（默认保留个人记忆数据，清除数据需二次确认）。
- 仓库根新增 `ROADMAP.md` 与 `CHANGELOG.md`（中英双语），三份 README 增加路线图、更新日志与官网锚点入口。
- 官网新增「站内文档中心（`#docs`）」：把 `docs/TUTORIALS.md`、`docs/FAQ.md`、三份 README、7 份插件 `packages/*/README.md`、`CHANGELOG.md`、`ROADMAP.md`、`LICENSE`、`docs/RELEASE.md`、`CONTRIBUTING*.md`、`docs/SPEC.md` 共 19 篇文档预渲染为 `docs/pages/*.js`（按需加载，首屏不打包全部文档），站内全屏阅读器支持 `#doc/<slug>` 深链、侧栏目录、源文件路径、GitHub 原文链接、代码块复制与图片灯箱。
- 插件卡片新增「站内阅读」按钮、抽屉内 README 改为站内打开，教程卡片直达对应章节；各章节按钮、贡献区、社区协议区与页脚 LICENSE 全部改为站内阅读，不再跳转 GitHub。
- 官网新增「在线留言（`#guestbook`）」：读取仓库真实 GitHub Issues（标题前缀 `[Guestbook]`，自动排除 PR）并支持加载中 / 空 / 失败三态；发布走预填 GitHub new-issue，不使用任何本地假数据。
- **官网右下角悬浮 HUD 改为混合访问统计**：Vercount 与自建计数 Worker 两套都保留、分工互不覆盖——PV / UV / 本页浏览由 Vercount 提供（`vercount_value_*`），在线人数由自建多站点共享计数 Worker（`stats.hongmaple.top`，独立部署的小服务，静态站仍是纯静态）提供，另加 GitHub Star 数；Worker 侧 `GET /api/stats` 纯读、`POST /api/hit` 上报在线、`heartbeat` 驱动 `/api/ping` 续在线，逐项校验 `r.ok` / `j.ok` / `j.site`；本地预览只读、预渲染与无头浏览器不计入 Worker、同标签页会话只 hit 一次并走 60s 缓存、POST 失败退化纯 GET、两边都失败才显示 `—`，在线 0 人时指示灯置灰停动画；不采集留言内容；可折叠并记住偏好、窄屏默认收起、打印隐藏；`docs:health` 新增 `VERCOUNT_CONTRACT` 门禁与 2 项负向自测，防止 Worker 覆盖 Vercount 数字或 Vercount 占位被删。
- **官网求 Star 引导升级**：页头 GitHub 按钮改为金色常驻 Star  pill（窄屏保留 ★ 图标与实时数量），Hero 主 CTA 新增金色 `★ Star on GitHub` 按钮并附温和提示文案，社区区新增 Star 号召条（大号实时 Star 数 + 按钮），HUD Star 行与页脚也可直达仓库；所有 `[data-star-count]` 由同一 `fetchStars()`（shields 主源 + GitHub API 兜底）实时渲染，失败统一显示 `—` 不写死；`docs:health` 新增 `STAR_CTA` 门禁（入口数量、仓库链接与 `target="_blank" rel="noopener"`、DOM / 样式 / i18n / 渲染逻辑）与 2 项负向自测。
- **插件包说明文档求 Star 引流升级**：7 个 npm 包 README（随 npm 包发布）与 5 个插件包平台说明文档（`plugins/<name>/README*.md`，由 `packages/dsh-agent-pack/lib/plugin-docs.js` 单一来源生成）统一新增温和求 Star 引导：顶部金色 Star 与绿色 Community 徽章（直达官网 `#community`）、顶部求 Star 号召块、双语星标入口，以及独立的「⭐ Star 支持 / ⭐ Star this project」小节，内含「Star 之后还能顺手做这 3 件事」有序清单（① 在 Issues 里筛 `good first issue` 或直接开一条 Issue ② Watch → Custom → Releases only + 收藏更新日志 ③ 转发在线文档，并延伸至官网社区 `#community` 与自愿赞赏 `#sponsor`）；5 个插件包的 `plugin.json` 及 `.claude-plugin` / `.codex-plugin` / `.antigravity-plugin` / `.zcode-plugin` 与 4 个宿主 marketplace 的 `description` 统一补一句「Free & open source — if it helps, a Star on GitHub keeps updates coming.」；所有文案明示「Star 免费、不解锁任何功能」；`docs:health` 强化 `PLUGIN_DOC_STAR` 与 `PKG_README_STAR`（新增 Community 徽章、3 步清单链接断言）并新增 `PLUGIN_DESC_STAR`（校验 `plugin.json` description 求 Star 句），`--self-test` 负向用例增至 27 项。
- 新增 `scripts/docs-pages.mjs`（文档预渲染）与 `scripts/docs-health.mjs`（文档健康门禁）：校验语法、i18n 键对齐、DOM 契约、CLI 命令与源码一致、Node 版本、文档哈希与 `releases.current` 同步、`CHANGELOG.md` 标题格式，并支持 `--self-test` 负向验证；已接入 `release:check`、`prerelease`、`build` 与 GitHub Pages 工作流。
- 教程新增本地优先运行链路 SVG 图（`docs/assets/install-flow.svg`），并补齐前置条件、命令、预期结果与回滚说明。
- `doctor` 体检增强：新增插件数据目录读写权限检查、Daemon 端口占用探测、已连接宿主的配置备份检查（`*.dsh-backup.*`，`--fix` 可补建）；更新源连通性改为默认探测并支持 `--offline` 跳过；`--fix` 仍只修复缺失目录、陈旧锁、旧数据迁移与缺失备份，不覆盖个人数据。
- 新增 `scripts/changelog-draft.mjs`（更新日志自动化）：从 Conventional Commits 生成 Keep a Changelog 草稿，`--write` 写入 `CHANGELOG.md` 并同步头部版本/日期，`--check` 发版前校验根 `package.json`、`docs/releases.js` 与 `CHANGELOG.md` 版本一致且子包版本号合法；接入 `release.mjs`、`release:check`、`prerelease` 与 npm scripts（`changelog:draft` / `changelog:write` / `changelog:check`）。
- 原生宿主安装可观测性与按宿主回滚：`platform-status` / `update-platforms` 新增结构化漂移明细（`driftDetails`）与可执行修复建议（`remediationHints`），覆盖缺失回执、SHA-256 不匹配、版本漂移、源码清单变化与本地桥接路径失效；`connect` / `update-platforms` 写入前按宿主保存回滚快照（`<homeDir>/rollbacks/<hostId>.json`），新增 `dsh-agent-pack rollback-platform` CLI、`/api/agent-pack/platforms/rollback(s)` 接口与 Web 工作台单宿主修复/回滚预览（严格保留个人数据）。
- 离线安装体验升级：新增 `scripts/offline-setup.mjs` 断网引导向导，离线整包（`scripts/pack-offline.mjs`）内嵌覆盖包内全部文件的 `BUNDLE-SHA256SUMS.txt` 与一键脚本 `install-offline.cmd` / `install-offline.sh`，支持零网络 SHA-256 完整性校验、篡改拦截、14 宿主本地目录接入与 `doctor --offline` 体检。
- Orca 与 Magpie 原生内置面板全面升级为 4 插件交互工作台：从 `lib/mcp-apps.js` 抽离传输无关的共享面板内核（`buildInteractivePanelHtml`），覆盖 `aihot` / `remote` / `wxmp` / `cicd` 全套业务 Tab 与参数骨架化「工具调试」；`dsh-pack-all` 自动提供顶部「概览 + 4 插件」一级切换栏与独立子状态记忆，单插件分包直达对应业务视图。
- **官网赞助页与顶部赞助商轮播横幅**：新增 `docs/partners.js` 作为赞助商单一数据源（zh/en 文案、UTM 外链、合规披露），首页顶部渲染可关闭的赞助商轮播横幅（多条目自动轮播、圆点切换、悬停/聚焦暂停、`localStorage` 记忆关闭、尊重 `prefers-reduced-motion`），新增 `#sponsor` 赞助页（本期赞助说明 + 「适合 / 不必买」对比 + 披露），页头新增「赞助」入口与页脚链接；所有赞助外链统一 `rel="sponsored noopener"` 并明确标注「赞助」，不做纯广告位、不接受用赞助换功能取舍。`docs:health` 新增 `SPONSOR` / `SPONSOR_DOM` / `SPONSOR_STYLE` 门禁与两条负向自测。
- **Web 工作台开机启动动画与骨架屏**：`index.html` 内联静态首屏（React 未加载即可绘制：轨道环 + `AP` 徽标 + 进度条 + 四阶段步骤 + 跳过按钮 + 骨架块）与 React 启动层共用 `window.__DSH_BOOT_STARTED_AT__` 同一时钟，总时长 5.2s（`BOOT_MIN_MS`），进度按 28% / 58% / 82% / 100% 分段映射「运行时 → Daemon → 插件清单 → 面板资源」；支持蓝色「跳过动画」按钮与 `Esc` 跳过（`__DSH_BOOT_SKIPPED__`），并用 sessionStorage（`dsh.agentPack.booted.*`）记住已看过的启动，复访最小等待降为 220ms，避免每次进工作台重复等 5 秒；所有插件面板统一由 `PanelGate` 承载骨架屏到内容的过渡（覆盖层 360ms 淡出 + 内容 `is-behind` → `is-live` 上移淡入，首次 560ms / 复访 220ms），主题令牌与 `prefers-reduced-motion` 降级齐备，标记与动画契约（`function BootScreen`、`BOOT_MIN_MS`、`function PanelGate`、`id="bootSplash"`、`id="bootSkip"`、`.ap-boot` / `.ap-sk` / `.ap-panel-cover`）纳入 `test/multi-agent.mjs` 门禁。
- Orca v2 `trusted-worker` 新增 `dsh.tools` RPC、`dsh.status({ autoStart })` 与进程内 MCP Session 复用（HTTP 404 自动重连），去掉 `daemon-client.mjs` 硬编码的 `?profile=core`，动态跟随各插件 `core` / `full` 工具集切换并实时响应 `dsh.update` 推送。
- Daemon 新增 Magpie 专用隔离面板路由 `/magpie-panel/*`：采用零内联脚本与全相对路径（同时兼容桌面直连 `127.0.0.1:47320` 与 Magpie Web `/_magpie/plugin/<token>/_magpie/service/` 反代），通过单次消耗 `bootNonce`、分包作用域短效 `panelToken`（`timingSafeEqual` 校验）、严格 4 接口白名单与 `Origin` / CORS 围栏（HTML 与 `boot.js` 零 `ACAO`、绝不暴露长期 `daemon.token`）保障沙箱安全；Magpie 插件侧升级为薄跳转页 `page/index.html` + `page/loader.js`（已纳入 SHA-256 漂移检测与 `update-platforms` 自愈）。
- **顶层 README 与双语展示文档补强求 Star 引导**：`README.md`、`.github/README.md`、`.github/README.zh-CN.md` 顶部新增金色 `Star-` / `Community-` 徽章与「为什么值得 Star」三条理由（搜索推荐看 Star 数 / Star 是「值得做下去」的信号且路线图公开 / 免费且不解锁任何功能）+「Star 之后顺手三件事」（Watch → Custom → Releases only 或收藏 CHANGELOG / 筛 `good first issue` 或开 Issue / 分享在线文档与官网社区赞赏说明），Star 链接直达 `stargazers`；`catalog-marketplace.js` 生成的 `catalog/LISTING.md` / `LISTING.en.md` 结尾同步产出同一块；`docs-health` 新增 `README_STAR` / `LISTING_STAR` 门禁与 3 条负向自测（`topReadmeStar` / `topReadmeWatch` / `listingStar`）。

### 变更 / Changed
- `release.mjs` 在各发版模式启动前自动执行版本一致性校验（`package.json` / `docs/releases.js` / `CHANGELOG.md` / 子包版本号），不一致直接中断并列出原因；`docs/RELEASE.md` 补充「更新日志自动化」章节。
- 发布面对齐：7 个子包 `package.json` 补齐 `license` / `author` / `bugs` / `repository` 并随包附带 `LICENSE`；子包 README 当前版本声明与 `package.json` 对齐，统一追加作者 / 协议 / 官网 / 社区页脚；`docs:health` 新增子包元数据与 `LICENSE` 文件门禁（含负向自检）。
- 站内文档中心扩充至 19 篇：7 份插件 README 纳入预渲染与按需加载，README 内的 GitHub blob 绝对链接（如 `LICENSE`）在站内阅读时改写为 `#doc/<slug>`；修复链接内徽章图片被绑定灯箱导致的点击冲突。
- 修正教程、FAQ、官网与三份 README 中的宿主数量为真实值：14 个宿主（8 个原生插件平台 + 6 个 MCP 连接器）。
- `CHANGELOG.md` 条目标题统一为 `## <version> - YYYY-MM-DD`，便于发版脚本与站内更新日志提取。
- `dsh-agent-pack` 交互式流程支持 `NO_COLOR`、文本状态符号（`[x]` / `>` / `✓` / `!`）与 `Ctrl+C` 取消提示（退出码 130）。
- 升级 Orca `panel/index.html` 与 Magpie `page/index.html` 渲染实现，彻底移除原有模板中的 `innerHTML` 拼接，统一采用纯 DOM `textContent` 安全渲染与沙箱剪贴板降级。

### 修复 / Fixed
- 修复官网顶部导航与文档中缺少路线图 / 更新日志入口的问题。
- 修复窄屏（`<= 980px`）下顶部导航锚点被隐藏、无法跳转的问题：改为第二行横向滚动。
- 修复站内阅读器 Markdown 链接含行内代码时显示占位符的问题。
- 修复插件卡片「查看文档」同时触发抽屉与阅读器（指向未登记 slug）导致文档打不开的问题，改为卡片「快速查看」开抽屉、「站内阅读」开完整 README。
- 修复 Markdown 中指向 `LICENSE` 的链接仍跳转 GitHub 的问题，统一映射到 `#doc/license`。
- 修复含括号的徽章图片（如 shields.io `...(制品免费)-10b981.svg`）解析错位、显示乱码链接文本的问题。
- 修复阅读器内文档锚点链接（`#section`）会导致阅读器被关闭的问题，改为在阅读器内部滚动定位。
- 修复 `doctor` 的 `host-backups` 检查将 Orca 插件根目录（`~/.orca/plugins`）误报为缺失备份的问题：改为校验各已安装分包下的 `orca-plugin.json`，并在 `checkHostBackups` 与 `backupFileIfExists` 中统一过滤非文件/目录路径；同时修正 `--fix` 下存在未修复项时状态被掩盖为 `ok` 的缺陷。
- 修复 `dsh-remote` 编辑已配置密码的 `patch` 主机时密码留空被误拒为 400 的问题；修复 Workbench 缺失 `/favicon.ico` 产生的控制台 404 报错。
- 修复 `dsh-aihot` 全部 HTTP JSON 与 SSR 路由未传递 `cacheDir` / `onStaleFallback` 导致上游瞬断直接报 502 的缺陷，现统一降级返回 `stale: true` 本地缓存副本并在界面提示与重试。
- 修复 `dsh-sidebar-layout` 在宽屏分栏下错误抬升左下角提醒栈高度的水平重叠判定，以及动态切换 `<html lang>` 时导航标题与搜索占位词未即时刷新的问题。
- 修复 DSH 严格 Cordis 运行时下 `dsh-remote`（`2.11.1`）、`dsh-wxmp`（`1.2.1`）、`dsh-aihot`（`2.4.1`）与 `dsh-cicd`（`3.2.1`）直接访问 `ctx.dataDir` 等未声明 `inject` 属性导致激活失败并报 `Error: cannot get property "dataDir" without inject` 的问题（统一通过 `readCtxProp` 优先 `ctx.get(...)` 安全读取，并在 `test/mount.mjs` 增加严格 Cordis Proxy 校验），同时补齐 `dsh-wxmp` 缺失的 `homedir` 导入及 `storage`/`timer`/`setInterval`/`webServer` 安全读取。
- 彻底消除 `readCtxProp` 在 Cordis 环境（具备 `ctx.get` 与 `ctx.inject`）对未注入属性 `ctx[key]` 的 `try/catch` 回退触碰，防止触发 Cordis `reflect.ts` Proxy 陷阱并由 `test/mount.mjs` 执行零违规访问断言（`dsh-remote@2.11.2`、`dsh-wxmp@1.2.2`、`dsh-aihot@2.4.2`、`dsh-cicd@3.2.2`、`dsh-agent-pack@0.4.1`）；同步修复 `dsh-wxmp` 自动定时轮询 `ctx.effect` 立即执行取消定时器的问题，以及 `dsh-user-data-backup@1.1.1` 的 `backup_remote_test` 单类型 `oneOf` 可空输出 Schema。

---

## 1.0.0 - 2026-12-02

### 新增 / Added
- 发布 6 款零额外第三方运行时依赖的 DeepSeek Harness 原生插件：`@hongmaple0820/dsh-wxmp`、`dsh-remote`、`dsh-cicd`、`dsh-aihot`、`dsh-sidebar-layout`、`dsh-user-data-backup`，内置中英双语（`en` / `zh`）与零构建静态官网。
- 新增 `@hongmaple0820/dsh-agent-pack` 多 Agent 统一运行时：单一本地常驻 Daemon、MCP Hub、stdio 自愈桥与离线 Web 工作台。
- 发布 DSH Plugin Pack Community License v2.0：制品（npm 包、Release 离线包、静态官网）任何用途免费含商用；源码商业使用需付费书面授权。

### 变更 / Changed
- 全量包迁移到 `@hongmaple0820/dsh-*` 公共 npm 作用域，统一官网与 README 的品牌、作者与协议说明。

### 修复 / Fixed
- 统一各插件 `cordis.patch.yml`、i18n 词典与离线打包校验流程，修复跨平台路径与安装清单不一致问题。

---

相关链接 / Links：[路线图 ROADMAP](ROADMAP.md) · [官网更新日志](https://hongmaple0820.github.io/dsh-plugin-pack/#changelog) · [官网路线图](https://hongmaple0820.github.io/dsh-plugin-pack/#roadmap) · [发版指南](docs/RELEASE.md)
