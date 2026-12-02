# DSH Plugin Pack (`v1.0.0`)

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![i18n](https://img.shields.io/badge/i18n-zh%20%7C%20en-0ea5e9.svg)](#统一国际化设计)
[![Docs Site](https://img.shields.io/badge/Website-GitHub%20Pages-6366f1.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-f59e0b.svg)](./CONTRIBUTING.md)

> **Language**: [中文文档](#中文文档) · [English Documentation](#english-documentation) · **静态官网 / Live Docs**: [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)（源码位于 [`docs/index.html`](./docs/index.html)，开箱支持 GitHub Pages 托管与本地直开预览）

面向 **DeepSeek Harness (DSH)** 的 6 款开箱即用原生扩展插件套件（零额外第三方运行时依赖），全部已发布至 npm 公共作用域 **`@hongmaple0820/dsh-*`**，并完整支持**中英双语国际化（`zh` / `en`）**。

---

## 中文文档

### 1. 插件总览

| 插件包名（npm） | 版本 | 核心能力 | 工具 / 路由 | 语言包与切换 | 详细文档 |
|---|---|---|---|---|---|
| [`@hongmaple0820/dsh-wxmp`](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) | `v1.0.0` | 微信公众号热点追踪与分析雷达：免登录合集订阅、微信读书降级防频控、热文发现、全文解析、7 种格式导出、RSS 2.0 与 Webhook 推送 | 21 工具 · 32 路由 | `dsh.wxmp.lang` · [zh](./packages/dsh-wxmp/locale/zh.json) / [en](./packages/dsh-wxmp/locale/en.json) | [README](./packages/dsh-wxmp/README.md) |
| [`@hongmaple0820/dsh-remote`](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) | `v2.8.0` | 远程运维工作台：SSH 执行、10 台并发巡检、SFTP 文件浏览与在线编辑、8KB 分块上传下载、本地端口转发、多标签 PTY 终端、免客户端 noVNC 桌面、RDP/VNC 拉起 | 13 工具 · 36 路由 | `dsh.remote.lang` · [zh](./packages/dsh-remote/locale/zh.json) / [en](./packages/dsh-remote/locale/en.json) | [README](./packages/dsh-remote/README.md) |
| [`@hongmaple0820/dsh-cicd`](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) | `v3.0.0` | 本地优先轻量 CI/CD：`pipe.yml` 编排与三栏实时预览、本地/云端 Runner v2 构建、CAS 制品库与只读包仓库、5 种发布策略、一键回滚、RBAC 与防篡改哈希链审计 | 37 工具 · 50 路由 | `dsh.cicd.lang` · [zh](./packages/dsh-cicd/locale/zh.json) / [en](./packages/dsh-cicd/locale/en.json) | [README](./packages/dsh-cicd/README.md) |
| [`@hongmaple0820/dsh-aihot`](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) | `v2.1.0` | AI 热点与模型动态中心：AIHot 最新/热门/专题/深度/周报月报、正文免跳出阅读、免费额度卡册、大模型重置日历与排行榜 | 8 工具 · 12 路由 | `dsh.aihot.lang` · [zh](./packages/dsh-aihot/locale/zh.json) / [en](./packages/dsh-aihot/locale/en.json) | [README](./packages/dsh-aihot/README.md) |
| [`@hongmaple0820/dsh-sidebar-layout`](https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout) | `v2.0.0` | 左侧栏重构与会话雷达：四区折叠导航、多会话状态优先级置顶、审批/提问弹窗提醒、快捷回复、分割线拖拽与悬浮切换 | 纯前端扩展 | 自动同步 `<html lang>`（`MutationObserver`） · [zh](./packages/dsh-sidebar-layout/locale/zh.json) / [en](./packages/dsh-sidebar-layout/locale/en.json) | [README](./packages/dsh-sidebar-layout/README.md) |
| [`@hongmaple0820/dsh-user-data-backup`](https://www.npmjs.com/package/@hongmaple0820/dsh-user-data-backup) | `v1.0.0` | 用户数据备份与云同步管家：profile 快照导出、自动脱敏凭据、SHA-256 校验、WebDAV / S3 / GitHub 云同步与一次性安全恢复 | 2 工具 · 设置页 | `ctx.locale` / 设置页切换 · [zh](./packages/dsh-user-data-backup/locale/zh.json) / [en](./packages/dsh-user-data-backup/locale/en.json) | [README](./packages/dsh-user-data-backup/README.md) |

---

### 2. 安装与快速使用

> **运行前提**：Node.js `>= 22`，已安装 DeepSeek Harness (DSH)。

#### 方式 A：通过 npm 正式包安装（推荐普通用户）

在你的 DSH profile 目录中安装所需插件包（可按需单选或全装）：

```bash
npm install \
  @hongmaple0820/dsh-wxmp@1.0.0 \
  @hongmaple0820/dsh-remote@2.8.0 \
  @hongmaple0820/dsh-cicd@3.0.0 \
  @hongmaple0820/dsh-aihot@2.1.0 \
  @hongmaple0820/dsh-sidebar-layout@2.0.0 \
  @hongmaple0820/dsh-user-data-backup@1.0.0
```

然后在 DSH profile 的 `cordis.patch.yml` 中启用对应插件（重启 DSH 即生效）：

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

#### 方式 B：从源码本地路径加载（适合二次开发与提交 PR）

```bash
git clone https://github.com/hongmaple0820/dsh-plugin-pack.git
```

在 DSH `cordis.patch.yml` 的 `plugins` 中直接指向本地包目录（将 `<path-to-repo>` 替换为本地克隆路径）：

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

#### 各插件上手要点

- **公众号热点雷达（`dsh-wxmp`）**：打开左侧栏「公众号」，推荐先用「合集订阅」或「行业精选包」免登录追踪，也可以在「热文雷达」一键导出 Markdown/PDF。
- **远程主机（`dsh-remote`）**：打开左侧栏「远程主机」，支持在界面中直接新增 SSH/Telnet/RDP/VNC 主机，密码建议采用 `passwordEnv` 环境变量，避免明文落盘。
- **CI/CD 流水线（`dsh-cicd`）**：打开左侧栏「流水线」，跟随内置 4 步「起步引导」导入本地目录或 Git 仓库，选择 9 种内置模板之一生成 `pipe.yml` 即可干跑与部署（发布能力自动复用 `dsh-remote`）。
- **AI 热点（`dsh-aihot`）**：打开左侧栏「AI 热点」，即可浏览每日快讯、热榜、免费额度与模型重置日历，并在对话中直接让 Agent 调用 `aihot_*` 工具。
- **侧栏布局（`dsh-sidebar-layout`）**：启用后自动接管左侧导航与会话状态雷达，待审批/报错会话将优先置顶。
- **数据备份（`dsh-user-data-backup`）**：进入 DSH「设置 → 数据管理」，即可一键导出脱敏备份 ZIP 或配置 WebDAV / S3 / GitHub 定时云同步。

---

### 3. 静态官网与在线文档预览（GitHub Pages）

本仓库内置一套零构建、双语、支持暗/亮色切换与交互式配置生成器的静态官网，位于 [`docs/`](./docs/)：

- [`docs/index.html`](./docs/index.html) / [`docs/site.css`](./docs/site.css) / [`docs/site.js`](./docs/site.js) / [`docs/.nojekyll`](./docs/.nojekyll)
- 已预置 GitHub Actions 自动部署工作流：[`.github/workflows/pages.yml`](./.github/workflows/pages.yml)

**如何启用线上预览（GitHub Pages）**：
1. 打开 GitHub 仓库 → **Settings → Pages**；
2. **Source** 选择 **GitHub Actions**（推荐，推送 `main` 后自动部署）或选择 **Deploy from a branch (`main` / `/docs`)**；
3. 稍等约 30 秒即可通过 `https://hongmaple0820.github.io/dsh-plugin-pack/` 访问。

**本地直接预览官网**：
- 直接双击打开 `docs/index.html`，或在仓库根目录运行：
  ```bash
  npx serve docs
  ```

---

### 4. 统一国际化设计

- **零外部 i18n 依赖**：全包内置 `locale/zh.json`、`locale/en.json` 与前端双语词典，不增加任何第三方依赖体积。
- **自动同步 + 独立覆盖**：前端自动监听 `document.documentElement[lang]` 与 `navigator.language`（`MutationObserver`）；整页插件顶栏及备份设置另提供即时 `EN / 中文` 切换控件并持久化保存。
- **动态侧栏导航**：注册到 `sidebar.panellist`（及可选 `betterSidebar`）的标题均按当前语言动态求值。

---

### 5. 全量验证命令

```bash
# 根目录挂载闸门（检查 manifest、locale、icon、patch、工具契约与路由规范）
npm test

# 各插件完整测试与 i18n 回归验证
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```

---

### 6. 参与开源共建（欢迎 PR & Issue）

本项目采用 [MIT License](./LICENSE) 开源，非常欢迎社区开发者参与共建！

- 发现 Bug 或有新功能想法？欢迎提交 [GitHub Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues)
- 想直接改代码、补充翻译或贡献全新的 DSH 插件？请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md) 并发起 [Pull Request](https://github.com/hongmaple0820/dsh-plugin-pack/pulls)
- 发布维护者可使用内置断点续发脚本 [`scripts/publish-npm.mjs`](./scripts/publish-npm.mjs) 一键同步发布至 npm。

---

## English Documentation

Six production-ready, zero-dependency plugin bundles for **DeepSeek Harness (DSH)** published under `@hongmaple0820/dsh-*`, featuring full **bilingual (`zh` / `en`) internationalization**, a zero-build static documentation website in [`docs/`](./docs/), and an open-source contributor workflow.

### Plugin Catalog

| Package (npm) | Version | Capabilities | Surface | i18n / Locales | Docs |
|---|---|---|---|---|---|
| [`@hongmaple0820/dsh-wxmp`](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) | `v1.0.0` | WeChat Official Account Radar: login-free album feeds, WeRead fallback, hot rankings, full-article extraction, 7 export formats, RSS 2.0 & webhooks | 21 tools · 32 routes | `dsh.wxmp.lang` · [zh](./packages/dsh-wxmp/locale/zh.json) / [en](./packages/dsh-wxmp/locale/en.json) | [README](./packages/dsh-wxmp/README.md) |
| [`@hongmaple0820/dsh-remote`](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) | `v2.8.0` | Remote Ops Workbench: SSH exec, 10-host cluster exec, SFTP browser/editor, 8KB chunked transfer, local tunnels, multi-tab PTY, browser noVNC desktop, RDP/VNC launcher | 13 tools · 36 routes | `dsh.remote.lang` · [zh](./packages/dsh-remote/locale/zh.json) / [en](./packages/dsh-remote/locale/en.json) | [README](./packages/dsh-remote/README.md) |
| [`@hongmaple0820/dsh-cicd`](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) | `v3.0.0` | Local-First CI/CD: `pipe.yml` DAG & 3-column live preview, local & cloud Runner v2, CAS artifact & package registries, 5 deploy strategies, rollback, RBAC & hash-chained audit | 37 tools · 50 routes | `dsh.cicd.lang` · [zh](./packages/dsh-cicd/locale/zh.json) / [en](./packages/dsh-cicd/locale/en.json) | [README](./packages/dsh-cicd/README.md) |
| [`@hongmaple0820/dsh-aihot`](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) | `v2.1.0` | Daily Tech & AI Hot Feed: AIHot news, hot topics, weekly/monthly digests, inline reader, free-token cards, model reset calendars & leaderboards | 8 tools · 12 routes | `dsh.aihot.lang` · [zh](./packages/dsh-aihot/locale/zh.json) / [en](./packages/dsh-aihot/locale/en.json) | [README](./packages/dsh-aihot/README.md) |
| [`@hongmaple0820/dsh-sidebar-layout`](https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout) | `v2.0.0` | Sidebar & Session Radar: 4-section collapsible navigation, priority alert stack, quick approval/reply, split-drag resizing & panel pinning | Client overlay | Auto `<html lang>` (`MutationObserver`) · [zh](./packages/dsh-sidebar-layout/locale/zh.json) / [en](./packages/dsh-sidebar-layout/locale/en.json) | [README](./packages/dsh-sidebar-layout/README.md) |
| [`@hongmaple0820/dsh-user-data-backup`](https://www.npmjs.com/package/@hongmaple0820/dsh-user-data-backup) | `v1.0.0` | User Data Backup & Cloud Sync: verified profile snapshots, automatic secret redaction, scheduled WebDAV / S3 / GitHub backups & safe one-use restore | 2 tools · Settings | `ctx.locale` / Settings toggle · [zh](./packages/dsh-user-data-backup/locale/zh.json) / [en](./packages/dsh-user-data-backup/locale/en.json) | [README](./packages/dsh-user-data-backup/README.md) |

### Quick Install

```bash
npm install \
  @hongmaple0820/dsh-wxmp@1.0.0 \
  @hongmaple0820/dsh-remote@2.8.0 \
  @hongmaple0820/dsh-cicd@3.0.0 \
  @hongmaple0820/dsh-aihot@2.1.0 \
  @hongmaple0820/dsh-sidebar-layout@2.0.0 \
  @hongmaple0820/dsh-user-data-backup@1.0.0
```

Then enable the desired plugins in your DSH profile's `cordis.patch.yml` (or use the interactive config builder on our [static docs site](https://hongmaple0820.github.io/dsh-plugin-pack/)).

### Static Documentation Website (GitHub Pages)

The repository ships a zero-build bilingual static site in [`docs/`](./docs/) with dark/light themes, an interactive `cordis.patch.yml` & `npm install` config builder, and an in-page documentation drawer for all 6 plugins. Enable **Settings → Pages → GitHub Actions** (or **Deploy from branch `main` / `/docs`**) to publish directly from this repo, or open `docs/index.html` locally.

### Contributing & License

Contributions, bug reports, translations, and new DSH plugins are welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) and open a [Pull Request](https://github.com/hongmaple0820/dsh-plugin-pack/pulls). Released under the [MIT License](./LICENSE).
