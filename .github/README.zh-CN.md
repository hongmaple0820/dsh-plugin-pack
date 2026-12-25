# DSH Plugin Pack (`v1.0.0`)

> **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **上游仓库：** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **许可证：** [DSH Plugin Pack 社区许可协议 v2.0](../LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权）
> **官网 / 文档：** <https://dsh.hongmaple.top/>（Cloudflare 主站）· **备用镜像：** <https://hongmaple0820.github.io/dsh-plugin-pack/>（GitHub Pages）· **问题反馈：** <https://github.com/hongmaple0820/dsh-plugin-pack/issues> · **商业授权：** 2496155694@qq.com

**[简体中文](README.zh-CN.md) · [English](README.md)** · **[在线静态官网](https://dsh.hongmaple.top/)** · **[备用镜像](https://hongmaple0820.github.io/dsh-plugin-pack/)** · **[教程](../docs/TUTORIALS.md)** · **[常见问题](../docs/FAQ.md)** · **[更新日志](../CHANGELOG.md)** · **[路线图](../ROADMAP.md)** · **[参与开源](../CONTRIBUTING.zh-CN.md)**

[![License](https://img.shields.io/badge/License-Community%20v2.0%20(制品免费)-10b981.svg)](../LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![i18n](https://img.shields.io/badge/i18n-en%20%7C%20zh-0ea5e9.svg)](#4-统一国际化设计)
[![Docs Site](https://img.shields.io/badge/Website-Cloudflare%20Pages-6366f1.svg)](https://dsh.hongmaple.top/)
[![Mirror](https://img.shields.io/badge/Mirror-GitHub%20Pages-181717.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-f59e0b.svg)](../CONTRIBUTING.zh-CN.md)
[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers)
[![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://dsh.hongmaple.top/#community)

> **⭐ 如果 DSH Plugin Pack 帮你省了时间，请去仓库点个 Star —— [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers)，让更多开发者发现它，也是作者持续维护的最大动力。**
>
> **为什么值得 Star：** ① **让更多开发者搜到它** —— GitHub 搜索与推荐看 Star 数，一次点击会让下一个需要它的人更容易发现；② **告诉作者值得继续做** —— Star 是最直接的「有用」信号，新功能围绕真实需求迭代（[路线图](../ROADMAP.md) 公开）；③ **免费且不解锁任何功能** —— 点 Star 不花钱，也不解锁任何东西，纯粹是一句「值得做下去」的认可。
>
> **Star 之后顺手三件事：** 在仓库点 **Watch → Custom → Releases only** 订阅新版本（或收藏 [CHANGELOG.md](../CHANGELOG.md)）· 到 [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 挑一个 `good first issue` 或[开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说需求 · 把[在线文档](https://dsh.hongmaple.top/)转给同事或群友，或到[官网社区](https://dsh.hongmaple.top/#community)看看[赞赏 / 赞助说明](https://dsh.hongmaple.top/#sponsor)（完全自愿、不解锁功能）。

面向 **DeepSeek Harness (DSH)** 的 6 款开箱即用原生扩展插件套件（零额外第三方运行时依赖），全部已发布至 npm 公共作用域 **`@hongmaple0820/dsh-*`**，完整支持**中英双语国际化（`en` / `zh`）**，并通过 Cloudflare 主站 [https://dsh.hongmaple.top/](https://dsh.hongmaple.top/) 与 GitHub Pages 备用镜像 [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/) 双入口提供零构建双语静态官网；两站内容同源、互为备份，任一不可达时切换另一入口即可。

---

## 1. 插件总览

| 插件包名（npm） | 版本 | 核心能力 | 工具 / 路由 | 语言包与切换 | 详细文档 |
|---|---|---|---|---|---|
| [`@hongmaple0820/dsh-wxmp`](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) | `v1.1.1` | 微信公众号热点追踪与分析雷达：免登录合集订阅、微信读书降级防频控、热文发现、全文解析、7 种格式导出、RSS 2.0 与 Webhook 推送（支持 `npx` 独立多 Agent 启动） | 21 工具 · 32 路由 | `dsh.wxmp.lang` · [zh](../packages/dsh-wxmp/locale/zh.json) / [en](../packages/dsh-wxmp/locale/en.json) | [README](../packages/dsh-wxmp/README.md) |
| [`@hongmaple0820/dsh-remote`](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) | `v2.10.0` | 远程运维工作台：SSH 执行、10 台并发巡检、`~/.ssh/config` 导入、SFTP 文件浏览与在线编辑、8KB 分块上传下载、本地端口转发、WebSocket/多标签 PTY 终端、免客户端 noVNC 桌面、RDP/VNC 拉起（支持 `npx` 独立多 Agent 启动） | 17 工具 · 36 路由 | `dsh.remote.lang` · [zh](../packages/dsh-remote/locale/zh.json) / [en](../packages/dsh-remote/locale/en.json) | [README](../packages/dsh-remote/README.md) |
| [`@hongmaple0820/dsh-cicd`](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) | `v3.1.1` | 本地优先轻量 CI/CD：`pipe.yml` 编排与三栏实时预览、本地/云端 Runner v2 构建、CAS 制品库与只读包仓库、5 种发布策略、一键回滚、RBAC 与防篡改哈希链审计（支持 `npx` 独立多 Agent 启动） | 37 工具 · 50 路由 | `dsh.cicd.lang` · [zh](../packages/dsh-cicd/locale/zh.json) / [en](../packages/dsh-cicd/locale/en.json) | [README](../packages/dsh-cicd/README.md) |
| [`@hongmaple0820/dsh-aihot`](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) | `v2.3.0` | AI 热点与模型动态中心：AIHot 最新/热门/专题/深度/周报月报、正文免跳出阅读、磁盘级 SWR 容灾缓存、免费额度卡册、大模型重置日历与排行榜（支持 `npx` 独立多 Agent 启动） | 8 工具 · 12 路由 | `dsh.aihot.lang` · [zh](../packages/dsh-aihot/locale/zh.json) / [en](../packages/dsh-aihot/locale/en.json) | [README](../packages/dsh-aihot/README.md) |
| [`@hongmaple0820/dsh-sidebar-layout`](https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout) | `v2.1.0` | 左侧栏调度台与会话雷达：可拖拽分割、面板置顶隐藏、未读/归档/工作区筛选、按日期或工作区分组（显示真实日期）、输入区安全的提醒胶囊（一键审批与快捷回复） | 纯前端扩展 | 自动同步 `<html lang>`（`MutationObserver`） · [zh](../packages/dsh-sidebar-layout/locale/zh.json) / [en](../packages/dsh-sidebar-layout/locale/en.json) | [README](../packages/dsh-sidebar-layout/README.md) |
| [`@hongmaple0820/dsh-user-data-backup`](https://www.npmjs.com/package/@hongmaple0820/dsh-user-data-backup) | `v1.0.0` | 用户数据备份与云同步管家：profile 快照导出、自动脱敏凭据、SHA-256 校验、WebDAV / S3 / GitHub 云同步与一次性安全恢复 | 2 工具 · 设置页 | `ctx.locale` / 设置页切换 · [zh](../packages/dsh-user-data-backup/locale/zh.json) / [en](../packages/dsh-user-data-backup/locale/en.json) | [README](../packages/dsh-user-data-backup/README.md) |
| [`@hongmaple0820/dsh-agent-pack`](https://www.npmjs.com/package/@hongmaple0820/dsh-agent-pack) | `v0.3.0` | **多 Agent 统一插件运行时与可视化工作台**：单一常驻 Daemon + MCP Hub（Streamable HTTP / SSE 实时刷新 / stdio 自愈桥 / 插件熔断）+ 14 宿主一键接入（8 平台原生插件 + 6 宿主 MCP 连接器，本地目录优先）+ `doctor` 自愈体检 + 离线 Web 工作台，一次挂载服务 **Claude Code、Codex、ZCode、Antigravity、DSH** 与 **WorkBuddy、Cursor、Windsurf** 等 | 运行时 · 4 元工具 · Web 工作台 | 顶栏 `EN / 中文` 切换与 `<html lang>` 联动 | [README](../packages/dsh-agent-pack/README.md) |

---

## 2. 安装与快速使用

> **运行前提**：Node.js `>= 22`，已安装 DeepSeek Harness (DSH)。

### 方式 A：通过 npm 正式包安装（推荐）

```bash
npm install \
  @hongmaple0820/dsh-wxmp@1.1.1 \
  @hongmaple0820/dsh-remote@2.10.0 \
  @hongmaple0820/dsh-cicd@3.1.1 \
  @hongmaple0820/dsh-aihot@2.3.0 \
  @hongmaple0820/dsh-sidebar-layout@2.1.0 \
  @hongmaple0820/dsh-user-data-backup@1.0.0
```

在 DSH profile 的 `cordis.patch.yml` 中启用对应插件（重启 DSH 生效）：

```yaml
- insert:
    - id: dsh-wxmp
      name: '@hongmaple0820/dsh-wxmp'
    - id: dsh-remote
      name: '@hongmaple0820/dsh-remote'
    - id: dsh-cicd
      name: '@hongmaple0820/dsh-cicd'
    - id: dsh-aihot
      name: '@hongmaple0820/dsh-aihot'
    - id: dsh-sidebar-layout
      name: '@hongmaple0820/dsh-sidebar-layout'
    - id: local-user-data-backup
      name: '@hongmaple0820/dsh-user-data-backup'
```

### 方式 B：从源码本地路径加载（开发与提交 PR）

```bash
git clone https://github.com/hongmaple0820/dsh-plugin-pack.git
```

```yaml
plugins:
  - name: '@hongmaple0820/dsh-wxmp'
    path: '<path-to-repo>/packages/dsh-wxmp'
  - name: '@hongmaple0820/dsh-remote'
    path: '<path-to-repo>/packages/dsh-remote'
  - name: '@hongmaple0820/dsh-cicd'
    path: '<path-to-repo>/packages/dsh-cicd'
  - name: '@hongmaple0820/dsh-aihot'
    path: '<path-to-repo>/packages/dsh-aihot'
  - name: '@hongmaple0820/dsh-sidebar-layout'
    path: '<path-to-repo>/packages/dsh-sidebar-layout'
  - name: '@hongmaple0820/dsh-user-data-backup'
    path: '<path-to-repo>/packages/dsh-user-data-backup'
```

### 方式 C：多 Agent 安装（5 平台原生插件 + WorkBuddy MCP，本地目录优先）

无需提前安装 DSH！支持 **8 大原生插件平台**（**Claude Code、Codex、ZCode、Antigravity、DSH、Magpie、Orca、OpenCode**；其中前 5 个支持单插件 `dsh-aihot / dsh-remote / dsh-wxmp / dsh-cicd` 与全家桶 `dsh-pack-all`）及 **WorkBuddy** 等 6 个 MCP 连接器宿主（自动备份原配置后原子写入）；在本地克隆仓库内执行 `connect` 时**默认优先使用本地/仓库目录安装**（也可显式指定 `--mode=portable` 切换 `npx` 便携模式）：

```bash
# 0. 本地/仓库目录优先一键安装（8 大原生插件平台 + WorkBuddy MCP，建议先 --dry-run 预览）
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all --dry-run
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all
# 仅装单个插件（可选 dsh-aihot / dsh-remote / dsh-wxmp / dsh-cicd）
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-remote
```

本仓库根目录同时内建便携版原生插件市场清单（`.claude-plugin/marketplace.json`、`.agents/plugins/marketplace.json`、`.antigravity-plugin/marketplace.json`、`marketplace.json`）及 `plugins/` 下 5 套通用插件包，内嵌 **MCP Apps (`ui://`) 专属交互面板** 与 **共享本地 Web 工作台**：

```bash
# 1. Claude Code 原生插件市场一键安装
claude plugin marketplace add hongmaple0820/dsh-plugin-pack
claude plugin install dsh-pack-all@dsh-plugin-pack
# 或按需只装单个插件：dsh-aihot / dsh-remote / dsh-wxmp / dsh-cicd

# 2. Codex 原生插件市场一键安装（读取 .agents/plugins/marketplace.json）
codex plugin marketplace add hongmaple0820/dsh-plugin-pack

# 3. Antigravity (agy)：导入本仓库或 plugins/<name>（含 .antigravity-plugin/plugin.json + mcp_config.json + aux_pane UI）
# 4. ZCode：Settings -> Plugins -> Add marketplace（读取根目录 marketplace.json + .zcode-plugin/plugin.json）
# 5. DSH：自动维护 ~/.dsh/cordis.patch.yml 与 ~/.dsh/local-bundles/
# 6. WorkBuddy：通过 MCP 连接器接入 ~/.workbuddy/mcp.json（支持本地目录优先或 --mode=portable）
```

也可直接通过 `npx` 单插件独立运行或打开浏览器完整工作台（所有插件自动共用同一个本地常驻 Daemon 与 SQLite）：

```bash
# 单插件开箱即用（作为 MCP Server 接入任意宿主）
npx -y @hongmaple0820/dsh-remote
npx -y @hongmaple0820/dsh-aihot

# 直接打开任意单插件的浏览器完整可视化工作台（支持 noVNC / PTY / SFTP / 微信扫码 / 实时 CI/CD 日志）
npx -y @hongmaple0820/dsh-remote open
npx -y @hongmaple0820/dsh-aihot open

# 或全局安装统一底座（含插件商店、自动更新、14 宿主一键接入与 doctor 体检）
npm install -g @hongmaple0820/dsh-agent-pack@0.3.0
dsh-agent-pack start --open
```

详细架构与打包规范见 [`packages/dsh-agent-pack/README.md`](../packages/dsh-agent-pack/README.md) 与 [`docs/proposals/multi-agent-platform.md`](../docs/proposals/multi-agent-platform.md)。

工作台自带 **开机启动动画（5.2s，可按「跳过动画」或 `Esc` 跳过）** 与 **面板骨架屏过渡**：静态首屏在 React 加载前即绘制，所有插件面板切换都经骨架屏淡入，已看过的启动会被记住、复访不再重复等待，并尊重系统 `prefers-reduced-motion`。

---

## 3. 静态官网与在线文档

- **在线官网（Cloudflare 主站，自定义域名）**：[https://dsh.hongmaple.top/](https://dsh.hongmaple.top/)
- **备用镜像（GitHub Pages）**：[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)
- **双站说明**：两站由同一套 `docs/` 静态资源发布，内容同源；官网页脚同时展示两个入口，任一托管方异常时仍可从另一个入口访问。部署与域名细节见 [`docs/RELEASE.md`](../docs/RELEASE.md) 第 11 节。
- **源码位置**：[`docs/index.html`](../docs/index.html)、[`docs/site.css`](../docs/site.css)、[`docs/site.js`](../docs/site.js)（零构建、默认英文支持一键切换中文、暗/亮主题、交互式安装配置生成器与页内插件文档抽屉）。
- **更新路线图**：[官网 #roadmap](https://dsh.hongmaple.top/#roadmap) · [`ROADMAP.md`](../ROADMAP.md)
- **更新日志**：[官网 #changelog](https://dsh.hongmaple.top/#changelog) · [`CHANGELOG.md`](../CHANGELOG.md)
- **站内搜索**：页头搜索按钮或 `Ctrl` / `⌘ + K` 唤起命令面板（`↑` `↓` 选择、`Enter` 打开、`Esc` 关闭），一次检索文档正文、插件、章节、教程、FAQ、路线图、更新日志与赞助页；文档结果直达对应小节。索引由 [`scripts/docs-pages.mjs`](../scripts/docs-pages.mjs) 在构建期生成 `docs/search-index.js`，首次打开搜索才按需加载。
- **数据来源**：版本、路线图与更新日志集中在 [`docs/releases.js`](../docs/releases.js)，当前版本通过 `[data-version]` 与 `package.json` 绑定。
- **教程**：[官网 #tutorials](https://dsh.hongmaple.top/#tutorials) · [`docs/TUTORIALS.md`](../docs/TUTORIALS.md)（5 分钟上手 / 14 宿主接入 / 安装更新卸载 / 体检离线）。
- **常见问题 FAQ**：[官网 #faq](https://dsh.hongmaple.top/#faq) · [`docs/FAQ.md`](../docs/FAQ.md)（协议、Node 版本、更新与卸载安全、离线等）。
- **本地预览**：直接打开 `docs/index.html`，或执行 `npx serve docs`。

---

## 4. 统一国际化设计

- **零外部 i18n 运行时依赖**：全包内置 `locale/en.json`、`locale/zh.json` 与前端双语词典。
- **自动同步 + 独立覆盖**：前端监听 `document.documentElement[lang]`（`MutationObserver`），整页插件顶栏及备份设置另提供一键 `EN / 中文` 切换。
- **平台默认语言适配**：GitHub 默认展示 `.github/README.md`（英文），Gitee 等国内平台默认展示根目录 `README.md`（简体中文），两端均支持顶部一键切换中英文。

---

## 5. 全量验证与一键发版

```bash
npm test
npm run test:multi-agent
npm run test:release
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```

**一键双轨发版（npm 浏览器一键授权 + GitHub 云端离线整包 Release）**：

```powershell
.\release.ps1                 # 默认：发 npm + 推 main 与标签触发 GitHub 离线整包 Release
.\release.ps1 -Mode verify    # 只读核对 npm 上各包的最新版本与待发布版本（不发布、不推 Git）
.\release.ps1 -Mode npm-only -Packages dsh-sidebar-layout   # 只发单个包到 npm
```

也可直接双击 [`release.cmd`](../release.cmd)，或在 macOS / Linux 执行 `./release.sh`。完整模式说明、授权步骤、发布后核对与故障排查见 [`docs/RELEASE.md`](../docs/RELEASE.md)。

---

## 6. 参与开源共建

欢迎社区开发者修复缺陷、补充翻译、优化体验或贡献全新 DSH 插件！请阅读 [简体中文贡献指南](../CONTRIBUTING.zh-CN.md)（[English Contributing Guide](../CONTRIBUTING.md)）并发起 [Pull Request](https://github.com/hongmaple0820/dsh-plugin-pack/pulls)。

---

## 7. 开源协议

本项目依据 **[DSH Plugin Pack 社区许可协议 v2.0](../LICENSE)** 授权。核心是一句话：**用我们发布的制品是免费的，改我们的源码去赚钱才需要付费授权。**

### ✅ 免费 —— 使用制品，无需任何授权

npm 包（`@hongmaple0820/dsh-*`）、GitHub Release 离线包、插件包与静态官网，**拿去做任何事都免费**，包括：

- **公司内部使用** —— 开发与生产环境、任意规模、任意席位与机器，无需申请；
- **部署进你自有的商业产品或服务** —— 销售、订阅、按量计费、广告变现都可以；制品只是依赖，你的产品完全属于你；
- **交付收费客户项目** —— 为付费客户安装与配置插件并收取服务费；
- **付费培训、课程与技术支持**（不得冒充作者或官方渠道）；
- **个人、教学、科研与非营利组织的任何使用**。

没有传染性、不要求开源、不收版税。你的产品、你的代码、你的数据完全属于你。

### 💼 付费 —— 使用源码进行商业活动

以下情形需事先取得作者书面签署的商业源码授权：

- 为商业目的 **fork 或改造源码**（含私有内部定制版）；
- **再分发改造后的源码**，或把闭源改造版当作自有产品发布（换皮、改名、重打包）；
- 基于源码提供 **收费托管、代管、打包或白标服务**；
- 把源码的实质性部分 **并进另一款产品**（而非作为依赖使用）。

### 📌 两种情形都适用

- **强制署名** —— 保留 `LICENSE` 与随附的第三方声明，并在至少两处显著位置注明原作者与上游仓库；把未修改的制品当作依赖使用时，一处署名即可。
- **不得售卖以「替代 DSH Plugin Pack」为主要目的的竞品。**

> 商业源码授权请联系 **[2496155694@qq.com](mailto:2496155694@qq.com)**（微信号 `mapleCx330` / QQ `2496155694`），说明主体、用途、部署形态、预期营收与期限。QQ 群 `628043364` 仅供技术交流，商业授权请走邮箱或官网。

版权所有 (c) 2026 鸿枫 (hongmaple)。第三方组件（如 `noVNC`）各自适用其原始许可，不受上述源码授权约束。

---

## 8. 社区

> 本项目把「作者、知识库、产品、赞赏、社群」这一块统一称为 **社区 / Community**——官网导航、章节标题、文档与对外沟通一律用这个名称（协议条款本身见第 7 节）。

**作者：** 鸿枫（hongmaple） · 作者官网：[https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/) · 项目官网（主站）：[https://dsh.hongmaple.top/](https://dsh.hongmaple.top/) · 备用镜像：[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/) · 邮箱：[2496155694@qq.com](mailto:2496155694@qq.com)

DSH Plugin Pack 提供了 **6 款零额外第三方运行依赖的生产级 DSH 插件**，内置完整中英双语与 480+ 项自动化校验。如果这套工具为你节省了时间或提升了效率，欢迎自愿赞赏支持持续迭代与社区维护。

> 赞赏完全自愿，不影响你依许可证享有的任何权利（制品使用本就免费）。

<p align="center">
  <img src="../docs/assets/wxPay.jpg" alt="微信赞赏" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="../docs/assets/zfb.jpg" alt="支付宝赞赏" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="../docs/assets/wxmp.png" alt="微信公众号：鸿枫技术栈" width="220" />
</p>

### 赞助商（本期 / This release's sponsor）

> 赞助位用于支付多宿主测试与日常维护。只放与本项目工具链真正相关、并且我自己会用的东西；赞助不改变代码与许可证，也不捆绑任何功能。

**[OpenDesign Router · Go 计划](https://go.open-design.ai/?utm_source=affiliate&utm_medium=creator&utm_campaign=affiliate_evergreen&utm_content=aff_097&ref=899f3749b63f4190961a5d37396e860a)** —— 一个 Key 打 100+ 多模态模型（语言 / 图像 / 视频 / 音频），团队不按席位收费；配置支持 CC Switch / Magpie 导入，也能直接喂给 Claude Code、Codex、Cursor、OpenCode 这类编码 Agent。

- **适合：** 同时驱动多个 Agent、需要多种模型、想用一张账单管住团队模型预算。
- **不必买：** 只固定用一个模型、已有自建网关，或单纯想先跑通插件——本项目插件零额外运行时依赖，不接任何付费 API 也能启动。
- **披露：** 以上链接含推广码，通过它购买不会让你多花钱，我们可能获得少量返佣用于项目维护；价格与权益以对方官网为准，我们不对其性能背书。

完整说明（含披露与「适合 / 不必买」对比）：[官网赞助页 · 主站](https://dsh.hongmaple.top/#sponsor) · [镜像](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)

### 知识星球：枫琳agent社群

> **社群名称：** 枫琳agent社群（星主：夏韵鸿枫 / 鸿枫） · **年费：** `¥99/年` · **加入链接：** [https://t.zsxq.com/6T5Eq](https://t.zsxq.com/6T5Eq)

- **四大核心权益：**
  - 专属技能包和配置模板
  - 深度实战案例拆解
  - 社区专家 1v1 答疑
  - 新功能优先体验权
- **边界说明：** 知识星球为个人/开发者进阶学习社群，**不等同于商业授权**；商业授权须走邮箱（[2496155694@qq.com](mailto:2496155694@qq.com)）或官网单独签约。

<p align="center">
  <img src="../docs/assets/zsxq.jpg" alt="知识星球：枫琳agent社群" width="220" />
</p>

### 📚 知识库（公开）

**Agent OS 知识与工程化治理** —— 一份持续更新的公开知识库：Agent OS 蓝图、落地实践、记忆与上下文策略、评测方法、开源项目推荐与模型排行。

> 📌 打开知识库：[https://my.feishu.cn/wiki/CtlXw9ZXQiDWf6kg8oVcBocfnWb](https://my.feishu.cn/wiki/CtlXw9ZXQiDWf6kg8oVcBocfnWb)

### 🧩 更多产品

更多开源产品、组件与工具，请前往作者官网查看：**[https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/)**

- [Memloom](https://github.com/hongmaple0820/memloom) · 分层认知与程序性记忆 OS
- [枫击 MapleStrike](https://github.com/hongmaple0820/maple-strike) · 零外部素材的浏览器战术游戏
- [Magpie Plugin Pack](https://github.com/hongmaple0820/magpie-plugin-pack) · 多宿主通用插件套件

**交流反馈：**

| 渠道 | 地址 |
|---|---|
| QQ 群 | `628043364`（技术交流、问题反馈；**商业授权请走邮箱、官网或联系作者微信/QQ**） |
| 作者微信 | `mapleCx330` |
| 作者 QQ | `2496155694` |
| 邮箱 | [2496155694@qq.com](mailto:2496155694@qq.com) |
| 微信公众号 | `鸿枫技术栈`（见上方二维码） |
| X (Twitter) | https://x.com/hongmaple0820 |
| B站 | https://space.bilibili.com/435181713 |
| 作者官网（更多产品） | https://scale-os.hongmaple.top/ |
| 项目官网（Cloudflare 主站） | https://dsh.hongmaple.top/ |
| 项目官网备用镜像（GitHub Pages） | https://hongmaple0820.github.io/dsh-plugin-pack/ |
| 公开知识库 | https://my.feishu.cn/wiki/CtlXw9ZXQiDWf6kg8oVcBocfnWb |
| GitHub 上游 | https://github.com/hongmaple0820/dsh-plugin-pack |
| Gitee 镜像 | https://gitee.com/hongmaple/dsh-plugin-pack |

---

## 📖 教程与常见问题

- **教程（Tutorials）**：[`docs/TUTORIALS.md`](../docs/TUTORIALS.md) · [官网教程](https://dsh.hongmaple.top/#tutorials)
- **常见问题（FAQ）**：[`docs/FAQ.md`](../docs/FAQ.md) · [官网 FAQ](https://dsh.hongmaple.top/#faq)
- **站内文档中心**：[官网文档中心](https://dsh.hongmaple.top/#docs)（教程、FAQ、三份 README、7 份插件 README、更新日志、路线图、协议等 19 篇文档在线预览，插件卡片与章节按钮同样站内打开，支持 `#doc/<slug>` 深链与侧栏目录）
- **在线留言与访问统计**：[官网留言板](https://dsh.hongmaple.top/#guestbook)（基于 GitHub Issues，标题前缀 `[Guestbook]`）· 访问统计采用混合计数：PV / UV / 本页浏览由 Vercount 提供，在线人数由自建多站点共享计数 Worker 提供，另附 GitHub Star（不采集留言内容）

教程按真实场景给出可复制命令；FAQ 覆盖协议与商用边界、Node 版本、宿主接入、更新、卸载数据保留与离线使用。官网文档由 `scripts/docs-pages.mjs` 从仓库 `.md` 与 `LICENSE` 预渲染，`scripts/docs-health.mjs` 校验哈希与发版同步，发版时自动更新。

---

## 🗺️ 更新日志与路线图

- **更新路线图（Roadmap）**：[`ROADMAP.md`](../ROADMAP.md) · [官网路线图](https://dsh.hongmaple.top/#roadmap)
- **更新日志（Changelog）**：[`CHANGELOG.md`](../CHANGELOG.md) · [官网更新日志](https://dsh.hongmaple.top/#changelog)

路线图按 `Now / Next / Later` 分阶段，代表方向而非承诺；已完成项一律回写 `CHANGELOG.md`（遵循 Keep a Changelog，版本号与 `package.json` 对齐）。

---

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=hongmaple0820/dsh-plugin-pack&type=Date)](https://star-history.com/#hongmaple0820/dsh-plugin-pack&Date)

---

<p align="center">
  <sub>DSH Plugin Pack · 由 鸿枫 (hongmaple) 构建 · <a href="https://github.com/hongmaple0820/dsh-plugin-pack">GitHub</a> · <a href="https://dsh.hongmaple.top/">官网主站</a> · <a href="https://hongmaple0820.github.io/dsh-plugin-pack/">官网镜像</a> · <a href="https://my.feishu.cn/wiki/CtlXw9ZXQiDWf6kg8oVcBocfnWb">知识库</a> · <a href="https://t.zsxq.com/6T5Eq">知识星球</a></sub>
</p>
