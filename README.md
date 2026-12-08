# DSH Plugin Pack (`v1.0.0`)

**[简体中文](README.md) · [English](.github/README.md)** · **[在线静态官网](https://hongmaple0820.github.io/dsh-plugin-pack/)** · **[参与开源](CONTRIBUTING.zh-CN.md)**

> \[ **非商业使用免费** \] · \[ **允许二次开发** \] · \[ **须保留署名与上游仓库** \] · \[ **商用请联系作者付费授权：[2496155694@qq.com](mailto:2496155694@qq.com)** \] · [协议全文](LICENSE)

[![License](https://img.shields.io/badge/License-Community%20v1.0%20(非商用免费)-10b981.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![i18n](https://img.shields.io/badge/i18n-en%20%7C%20zh-0ea5e9.svg)](#4-统一国际化设计)
[![Docs Site](https://img.shields.io/badge/Website-GitHub%20Pages-6366f1.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-f59e0b.svg)](CONTRIBUTING.zh-CN.md)

面向 **DeepSeek Harness (DSH)** 的 6 款开箱即用原生扩展插件套件（零额外第三方运行时依赖），全部已发布至 npm 公共作用域 **`@hongmaple0820/dsh-*`**，完整支持**中英双语国际化（`en` / `zh`）**，并在 [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/) 提供零构建双语静态官网。

---

## 1. 插件总览

| 插件包名（npm） | 版本 | 核心能力 | 工具 / 路由 | 语言包与切换 | 详细文档 |
|---|---|---|---|---|---|
| [`@hongmaple0820/dsh-wxmp`](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) | `v1.1.0` | 微信公众号热点追踪与分析雷达：免登录合集订阅、微信读书降级防频控、热文发现、全文解析、7 种格式导出、RSS 2.0 与 Webhook 推送（支持 `npx` 独立多 Agent 启动） | 21 工具 · 32 路由 | `dsh.wxmp.lang` · [zh](packages/dsh-wxmp/locale/zh.json) / [en](packages/dsh-wxmp/locale/en.json) | [README](packages/dsh-wxmp/README.md) |
| [`@hongmaple0820/dsh-remote`](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) | `v2.9.0` | 远程运维工作台：SSH 执行、10 台并发巡检、SFTP 文件浏览与在线编辑、8KB 分块上传下载、本地端口转发、多标签 PTY 终端、免客户端 noVNC 桌面、RDP/VNC 拉起（支持 `npx` 独立多 Agent 启动） | 13 工具 · 36 路由 | `dsh.remote.lang` · [zh](packages/dsh-remote/locale/zh.json) / [en](packages/dsh-remote/locale/en.json) | [README](packages/dsh-remote/README.md) |
| [`@hongmaple0820/dsh-cicd`](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) | `v3.1.0` | 本地优先轻量 CI/CD：`pipe.yml` 编排与三栏实时预览、本地/云端 Runner v2 构建、CAS 制品库与只读包仓库、5 种发布策略、一键回滚、RBAC 与防篡改哈希链审计（支持 `npx` 独立多 Agent 启动） | 37 工具 · 50 路由 | `dsh.cicd.lang` · [zh](packages/dsh-cicd/locale/zh.json) / [en](packages/dsh-cicd/locale/en.json) | [README](packages/dsh-cicd/README.md) |
| [`@hongmaple0820/dsh-aihot`](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) | `v2.2.0` | AI 热点与模型动态中心：AIHot 最新/热门/专题/深度/周报月报、正文免跳出阅读、免费额度卡册、大模型重置日历与排行榜（支持 `npx` 独立多 Agent 启动） | 8 工具 · 12 路由 | `dsh.aihot.lang` · [zh](packages/dsh-aihot/locale/zh.json) / [en](packages/dsh-aihot/locale/en.json) | [README](packages/dsh-aihot/README.md) |
| [`@hongmaple0820/dsh-sidebar-layout`](https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout) | `v2.1.0` | 左侧栏调度台与会话雷达：可拖拽分割、面板置顶隐藏、未读/归档/工作区筛选、按日期或工作区分组（显示真实日期）、输入区安全的提醒胶囊（一键审批与快捷回复） | 纯前端扩展 | 自动同步 `<html lang>`（`MutationObserver`） · [zh](packages/dsh-sidebar-layout/locale/zh.json) / [en](packages/dsh-sidebar-layout/locale/en.json) | [README](packages/dsh-sidebar-layout/README.md) |
| [`@hongmaple0820/dsh-user-data-backup`](https://www.npmjs.com/package/@hongmaple0820/dsh-user-data-backup) | `v1.0.0` | 用户数据备份与云同步管家：profile 快照导出、自动脱敏凭据、SHA-256 校验、WebDAV / S3 / GitHub 云同步与一次性安全恢复 | 2 工具 · 设置页 | `ctx.locale` / 设置页切换 · [zh](packages/dsh-user-data-backup/locale/zh.json) / [en](packages/dsh-user-data-backup/locale/en.json) | [README](packages/dsh-user-data-backup/README.md) |
| [`@hongmaple0820/dsh-agent-pack`](https://www.npmjs.com/package/@hongmaple0820/dsh-agent-pack) | `v0.1.0` | **多 Agent 统一插件运行时与可视化工作台**：单一常驻 Daemon + MCP Hub（Streamable HTTP / stdio 桥）+ MCP Apps（`ui://`）+ 安装/卸载/更新/自动更新 + 零构建 Web 工作台，一次挂载服务 **Antigravity、Claude Code、Codex、ZCode** 与 DSH | 运行时 · 4 元工具 · Web 工作台 | 顶栏 `EN / 中文` 切换与 `<html lang>` 联动 | [README](packages/dsh-agent-pack/README.md) |

---

## 2. 安装与快速使用

> **运行前提**：Node.js `>= 22`，已安装 DeepSeek Harness (DSH)。

### 方式 A：通过 npm 正式包安装（推荐）

```bash
npm install \
  @hongmaple0820/dsh-wxmp@1.1.0 \
  @hongmaple0820/dsh-remote@2.9.0 \
  @hongmaple0820/dsh-cicd@3.1.0 \
  @hongmaple0820/dsh-aihot@2.2.0 \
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

### 方式 C：以「原生插件」安装到 Antigravity / Claude Code / Codex / ZCode

无需安装 DSH！本仓库根目录已内建 **4 大 Agent 平台的原生插件市场清单**（`.claude-plugin/marketplace.json`、`.agents/plugins/marketplace.json`、`.antigravity-plugin/marketplace.json`、`marketplace.json`）及 `plugins/` 下 5 套通用插件包（4 个单插件 + 1 个全家桶 `dsh-pack-all`），同时内嵌 **MCP Apps (`ui://`) 专属交互面板** 与 **共享本地 Web 工作台**：

```bash
# 1. Claude Code 原生插件市场一键安装
claude plugin marketplace add hongmaple0820/dsh-plugin-pack
claude plugin install dsh-pack-all@dsh-plugin-pack
# 或按需只装单个插件：dsh-aihot / dsh-remote / dsh-wxmp / dsh-cicd

# 2. Codex 原生插件市场一键安装（读取 .agents/plugins/marketplace.json）
codex plugin marketplace add hongmaple0820/dsh-plugin-pack

# 3. Antigravity (agy)：导入本仓库或 plugins/<name>（含 .antigravity-plugin/plugin.json + mcp_config.json + aux_pane UI）
# 4. ZCode：Settings -> Plugins -> Add marketplace（读取根目录 marketplace.json + .zcode-plugin/plugin.json）
```

也可直接通过 `npx` 单插件独立运行或打开浏览器完整工作台（所有插件自动共用同一个本地常驻 Daemon 与 SQLite）：

```bash
# 单插件开箱即用（作为 MCP Server 接入任意宿主）
npx -y @hongmaple0820/dsh-remote
npx -y @hongmaple0820/dsh-aihot

# 直接打开任意单插件的浏览器完整可视化工作台（支持 noVNC / PTY / SFTP / 微信扫码 / 实时 CI/CD 日志）
npx -y @hongmaple0820/dsh-remote open
npx -y @hongmaple0820/dsh-aihot open

# 或全局安装统一底座（含插件商店、自动更新与 4 大宿主一键接入）
npm install -g @hongmaple0820/dsh-agent-pack@0.1.0
dsh-agent-pack start --open
```

详细架构与打包规范见 [`packages/dsh-agent-pack/README.md`](packages/dsh-agent-pack/README.md) 与 [`docs/proposals/multi-agent-platform.md`](docs/proposals/multi-agent-platform.md)。

---

## 3. 静态官网与在线文档

- **在线官网（GitHub Pages）**：[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)
- **源码位置**：[`docs/index.html`](docs/index.html)、[`docs/site.css`](docs/site.css)、[`docs/site.js`](docs/site.js)（零构建、默认英文支持一键切换中文、暗/亮主题、交互式安装配置生成器与页内插件文档抽屉）。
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

也可直接双击 [`release.cmd`](release.cmd)，或在 macOS / Linux 执行 `./release.sh`。完整模式说明、授权步骤、发布后核对与故障排查见 [`docs/RELEASE.md`](docs/RELEASE.md)。

---

## 6. 参与开源共建

欢迎社区开发者修复缺陷、补充翻译、优化体验或贡献全新 DSH 插件！请阅读 [简体中文贡献指南](CONTRIBUTING.zh-CN.md)（[English Contributing Guide](CONTRIBUTING.md)）并发起 [Pull Request](https://github.com/hongmaple0820/dsh-plugin-pack/pulls)。

---

## 7. 许可证

> **免费非商用 · 允许二次开发 · 必须保留署名与上游 · 商用需联系作者付费授权**

本项目采用 **[《DSH Plugin Pack 社区许可协议 v1.0》](LICENSE)**（基础文本为 PolyForm Noncommercial License 1.0.0，叠加署名与商用授权附加条款）。

| 你可以 | 你必须 | 你不可以 |
| :--- | :--- | :--- |
| ✅ 免费下载、运行、修改源码 | 📌 保留 `LICENSE` 文件与版权声明 | ❌ 任何直接或间接商业收益（售卖、订阅、广告变现、公司生产部署等） |
| ✅ 基于源码二次开发（含闭源修改） | 📌 在 README 与界面/发行说明中显著标注原作者与上游仓库 | ❌ 将本项目或其衍生品打包进付费产品 |
| ✅ 用于个人学习、研究、教学、非营利场景 | 📌 衍生产品附带本协议全文或永久链接 | ❌ 用于任何违法、侵权或违背公序良俗的用途 |
| ✅ 非盈利性的公开演示与社区分享 | 📌 不得暗示原作者为你的衍生品背书 | ❌ 使用「DSH Plugin Pack」「hongmaple」作为你的商标或产品名 |

### 署名与上游声明（强制）

任何二次分发与衍生作品，请在说明文档首部与程序界面/发行说明中显著注明：

```text
本项目基于 DSH Plugin Pack (@hongmaple0820/dsh-*) 二次开发
原作者：鸿枫（hongmaple）
上游仓库：https://github.com/hongmaple0820/dsh-plugin-pack
本项目遵循《DSH Plugin Pack 社区许可协议 v1.0》：见 LICENSE 文件
```

### 商业授权

**任何商业用途必须事先取得作者的书面授权并支付授权费用。** 未获授权的商业使用均属违约，作者保留追究法律责任的权利。

授权申请请说明：使用主体 / 使用场景 / 部署形态 / 预期营收规模 / 授权期限。

- 邮箱：**[2496155694@qq.com](mailto:2496155694@qq.com)**（主题请注明「DSH Plugin Pack 商业授权」）
- 微信号：**`mapleCx330`**
- QQ 号：**`2496155694`**
- 作者官网：**[https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/)**
- 项目官网：**[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)**
- 上游仓库 Issues：**[https://github.com/hongmaple0820/dsh-plugin-pack/issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues)**
- Gitee 镜像：**[https://gitee.com/hongmaple/dsh-plugin-pack](https://gitee.com/hongmaple/dsh-plugin-pack)**

### 免责声明

本项目按 **「现状」（AS IS）** 提供，不附带任何明示或默示担保。使用、修改、部署、分发本项目的**全部风险由使用者自行承担**；因使用本项目导致的任何直接或间接损失，作者不承担任何责任，且无义务提供更新、维护或技术支持。在适用法律允许的最大范围内，作者的赔偿责任上限为零。

---

## 8. 作者与打赏支持

**作者：** 鸿枫（hongmaple） · 作者官网：[https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/) · 项目官网：[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/) · 邮箱：[2496155694@qq.com](mailto:2496155694@qq.com)

DSH Plugin Pack 提供了 **6 款零额外第三方运行依赖的生产级 DSH 插件**，内置完整中英双语与 480+ 项自动化校验。如果这套工具为你节省了时间或提升了效率，欢迎自愿赞赏支持持续迭代与社区维护。

> 赞赏完全自愿，不影响你依许可证享有的任何非商业使用权。

<p align="center">
  <img src="docs/assets/wxPay.jpg" alt="微信赞赏" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="docs/assets/zfb.jpg" alt="支付宝赞赏" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="docs/assets/wxmp.png" alt="微信公众号：鸿枫技术栈" width="220" />
</p>

### 知识星球：枫琳agent社群

> **社群名称：** 枫琳agent社群（星主：夏韵鸿枫 / 鸿枫） · **年费：** `¥99/年` · **加入链接：** [https://t.zsxq.com/6T5Eq](https://t.zsxq.com/6T5Eq)

- **四大核心权益：**
  - 专属技能包和配置模板
  - 深度实战案例拆解
  - 社区专家 1v1 答疑
  - 新功能优先体验权
- **边界说明：** 知识星球为个人/开发者进阶学习社群，**不等同于商业授权**；商业授权须走邮箱（[2496155694@qq.com](mailto:2496155694@qq.com)）或官网单独签约。

<p align="center">
  <img src="docs/assets/zsxq.jpg" alt="知识星球：枫琳agent社群" width="220" />
</p>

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
| 作者官网 | https://scale-os.hongmaple.top/ |
| 项目官网 | https://hongmaple0820.github.io/dsh-plugin-pack/ |
| GitHub 上游 | https://github.com/hongmaple0820/dsh-plugin-pack |
| Gitee 镜像 | https://gitee.com/hongmaple/dsh-plugin-pack |
