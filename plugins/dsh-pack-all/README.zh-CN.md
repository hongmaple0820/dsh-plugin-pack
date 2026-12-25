# DSH Agent Pack 全合一 (`dsh-pack-all` v0.4.1)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-0.4.1-7c3aed.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#国际化) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#工具与界面)

**一个本地 Daemon、四款插件与 14 个 Agent 宿主 —— 共享状态、MCP Hub、MCP Apps 面板与可视化 Web 工作台。**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [在线文档官网](https://hongmaple0820.github.io/dsh-plugin-pack/) · [站内文档](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-agent-pack) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-agent-pack) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star 支持](https://github.com/hongmaple0820/dsh-plugin-pack)

> **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **上游仓库：** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **商业授权：** 2496155694@qq.com
> **官网 / 文档：** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **问题反馈：** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ 如果 dsh-pack-all 帮你省了时间，点个 Star 吧** —— [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack)，让更多开发者发现它，也告诉我们下一步该继续做什么。免费，且不解锁任何功能。

![DSH Agent Pack 全合一 界面预览](assets/preview-zh.svg)

*界面预览示意图 —— 实际面板会跟随宿主主题与语言自适应。*

## 插件阐述

**@hongmaple0820/dsh-agent-pack** 是全合一插件包：把 **AI 热点资讯雷达**、**远程 SSH / SFTP / noVNC**、**微信公众号雷达** 与 **本地优先 CI/CD** 打包成统一运行时。安装一次，即可作为原生插件服务 **Claude Code、Codex、ZCode、Antigravity、DSH、Magpie、Orca、OpenCode**，并作为 MCP 连接器接入 **WorkBuddy、Claude Desktop、Cursor、Windsurf、Gemini CLI、Cline** —— 所有宿主共享同一个本地 Daemon、数据存储与 Web 工作台。

- **一个 Daemon，共享状态** — 所有插件共用同一个本地 Daemon（`127.0.0.1:47320`）与数据目录，避免 SQLite 锁竞争、重复 SSH/noVNC 连接池与公众号轮询冲突。
- **面向所有宿主的 MCP Hub** — Streamable HTTP MCP 端点、SSE 实时刷新、stdio 自愈桥与按插件隔离的熔断器。
- **专属 MCP Apps 面板** — 为 `aihot` / `remote` / `wxmp` / `cicd` 提供专属交互视图 `ui://dsh-agent-pack/<id>`，支持 Antigravity `aux_pane`、ZCode UI 插件与 Codex Desktop。
- **14 个宿主一键接入** — 8 个原生插件平台（Claude Code、Codex、ZCode、Antigravity、DSH、Magpie、Orca、OpenCode）+ 6 个 MCP 连接器宿主（WorkBuddy、Claude Desktop、Cursor、Windsurf、Gemini CLI、Cline），本地目录优先并原子备份原配置。
- **插件商店与安全生命周期** — 插件安装 / 更新 / 回滚 / 卸载自动备份宿主配置；卸载默认保留个人数据，只有显式 `--purge-data` 才会清理。
- **体检与离线整包** — `doctor` 检查 Node、权限、陈旧锁、端口占用与更新源连通性；带校验和的离线整包支持断网环境安装。
- **默认省 token** — 默认 `core` 档位只暴露 24 个插件核心工具 + 4 个元工具（共 28 个），而不是全部 83 个；运行期可按插件切换到 `full` 或 `workbench-only`。

## 工具与界面

工具档位： 默认 `core` 档位暴露 24 个插件核心工具 + 4 个元工具；`full` 档位解锁全部 83 个插件工具。元工具始终可用。

| 包内插件 | 能力面 | 你能得到什么 |
| --- | --- | --- |
| AI 热点资讯雷达 | 8 工具（5 核心）· 12 路由 · 9 标签页 | AI 资讯、日/周/月期刊、免费额度与大模型重置日历 |
| 远程 SSH / SFTP / noVNC | 17 工具（8 核心）· 36 路由 | SSH / SFTP 工作台、10 台并发巡检、隧道、PTY 与 noVNC 桌面 |
| 微信公众号雷达 | 21 工具（5 核心）· 32 路由 · 5 标签页 | 免登录合集订阅、11 路热文雷达、每日早报、7 格式导出与 Webhook |
| 本地优先 CI/CD | 37 工具（6 核心）· 50 路由 | pipe.yml 流水线、远端 Runner v2、五种发布策略、回滚、RBAC 与审计 |

### 核心工具（默认 `core` 档位）

| 工具 | 作用 |
| --- | --- |
| `agent_pack_status` | 查看 Daemon 状态、工作台地址、已启用插件、工具档位与健康状况。 |
| `agent_pack_toggle_plugin` | 启用 / 停用插件，或切换其 `toolProfile`（`core` / `full` / `workbench-only`）。 |
| `agent_pack_open_panel` | 为工作台面板（`plugins`、`remote`、`aihot`、`wxmp`、`cicd`）生成一次性鉴权链接。 |
| `agent_pack_check_updates` | 检查已安装插件是否有可用更新。 |

工作台：`http://127.0.0.1:47320` 上的本地鉴权 Web UI，集成插件商店、宿主管理、体检与四个插件面板。MCP Apps 视图：`ui://dsh-agent-pack/aihot`、`remote`、`wxmp`、`cicd`。

## 快速上手

1. **启动共享 Daemon** — 启动 Daemon 并打开 Web 工作台，或先查看状态：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack start --open
   ```

2. **接入 Agent 宿主** — 先用 `--dry-run` 预览会改写哪些配置，再一键接入所有已检测到的宿主（也可显式指定宿主，如 `claude-code,codex,zcode,antigravity,dsh,workbuddy`）：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
   npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all
   ```

3. **在同一个 Daemon 上使用四个插件** — 所有插件共享状态，可以直接在 Agent 里跨插件提问：

   - `查看 DSH Agent Pack 状态，并列出可用插件。`
   - `先看今天的 AI 热点，再帮我检查服务器负载。`
   - `生成今天的公众号早报，并列出我的 CI/CD 项目。`

4. **需要界面时打开指定面板** — 生成一次性鉴权链接打开对应面板：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=remote
   ```

5. **保持健康与更新** — 运行体检、检查更新并应用：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack doctor --fix
   npx -y @hongmaple0820/dsh-agent-pack check-updates
   npx -y @hongmaple0820/dsh-agent-pack update --all
   ```

## 安装方式

### 运行前提

- **Node.js >= 22** —— 运行时直接使用内置 `node:http` 与 `node:sqlite`，不需要原生编译工具链。
- 无需提前安装 DSH —— 所有插件包通过 `npx` 即可运行，并共享同一个本地 Daemon（`127.0.0.1:47320`）。
- 可选：安装 DeepSeek Harness (DSH) 后可同时使用 DSH 原生插件包。

### 1. Claude Code

先添加插件市场，再安装插件包：

```bash
claude plugin marketplace add hongmaple0820/dsh-plugin-pack
claude plugin install dsh-pack-all@dsh-plugin-pack
```

### 2. Codex

添加插件市场后，在插件列表启用 **dsh-pack-all**：

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

导入 `hongmaple0820/dsh-plugin-pack`（或本 `plugins/dsh-pack-all` 目录）并启用 **DSH Agent Pack 全合一** —— 包内已带 `.antigravity-plugin/plugin.json`、`mcp_config.json` 与 MCP Apps 面板。

### 4. ZCode

打开 **设置 → 插件 → 添加市场**，填入 `hongmaple0820/dsh-plugin-pack`，然后启用 **DSH Agent Pack 全合一**。

### 5. 一次接入多宿主（推荐）

建议先用 `--dry-run` 预览会改写哪些宿主配置，再正式执行。本地克隆仓库时使用 `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` 会优先本地目录安装；传 `--mode=portable` 可强制走 `npx`。

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all
```

```bash
npm install -g @hongmaple0820/dsh-agent-pack@0.4.1
dsh-agent-pack start --open
```

### 6. 独立 CLI / MCP stdio

直接以 MCP stdio 服务启动插件，或打开它的可视化工作台：

```bash
npx -y -p @hongmaple0820/dsh-agent-pack dsh-agent-pack-mcp --profile=core --bootstrap
npx -y @hongmaple0820/dsh-agent-pack open --panel=plugins
```

> DSH 原生插件：安装 `@hongmaple0820/dsh-agent-pack` 并在 profile 的 `cordis.patch.yml` 中启用，或交给 `connect dsh --bundle=dsh-pack-all` 自动维护。

## 配置与数据

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| 主目录 | `~/.dsh-agent-pack`（`DSH_AGENT_PACK_HOME`） | Daemon 状态、插件数据、锁与配置；卸载默认保留。 |
| Daemon 端口 | `47320`（`--port=`） | 只监听 `127.0.0.1`；面板链接使用一次性鉴权。 |
| 工具档位 | `core` | 默认 24 + 4 个元工具；可按插件切换 `full`（83 工具）或 `workbench-only`。 |
| 宿主配置 | `~/.claude`、`~/.codex`、`~/.zcode`、`~/.gemini/antigravity`、`~/.dsh`、`~/.workbuddy/mcp.json` 等 | 原子写入，修改前自动备份。 |
| 离线安装 | `npm run pack:offline` | 带校验和的离线整包与安装向导。 |
| 语言 | `EN / 中文` 切换 + `<html lang>` | 工作台跟随宿主语言，并记住手动切换结果。 |

```yaml
# 通常不需要额外配置 —— 默认值即可移植使用
dsh-agent-pack connect auto --bundle=dsh-pack-all
# 强制使用 npx 便携包而不是本地仓库路径
dsh-agent-pack connect auto --bundle=dsh-pack-all --mode=portable
# 交互向导：宿主 -> 插件包 -> 模式 -> 打开工作台
dsh-agent-pack setup
```

## 自检与排查

常用自检命令：

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=plugins
```

- **端口被占用** —— 执行 `npx -y @hongmaple0820/dsh-agent-pack stop` 后再启动；`doctor` 也会报告端口占用。
- **宿主没被检测到** —— 运行 `npx -y @hongmaple0820/dsh-agent-pack platform-status`，并显式接入，如 `connect workbuddy --bundle=dsh-pack-all`。
- **更新失败或断网** —— 运行 `npx -y @hongmaple0820/dsh-agent-pack doctor --offline`，并使用离线整包安装。
- **担心数据安全** —— 卸载默认保留个人数据；`--purge-data` 需要显式确认。
- **宿主配置漂移修复** —— `npx -y @hongmaple0820/dsh-agent-pack doctor --fix` 修复权限、陈旧锁、端口冲突与宿主备份。

## 国际化

插件内置完整 `zh` / `en` 界面词典（`locale/zh.json`、`locale/en.json`），通过 `MutationObserver` 跟随宿主 `<html lang>`，手动选择持久化在 `localStorage['dsh-agent-pack.workbench.lang']`，面板顶栏提供一键 `EN / 中文` 切换。本文档同时提供 **[English](README.md)** 与 **简体中文** 两个版本。

## ⭐ Star 支持

**Star 支持：** 如果 dsh-pack-all 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](https://github.com/hongmaple0820/dsh-plugin-pack)——它让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。点 Star 免费、不解锁任何功能，纯粹是一句「值得做下去」的认可。

Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

> 感谢使用 dsh-pack-all —— 每一个 Star、Issue 和建议都算数。

## 社区

- **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权）
- **知识库：** [在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **源码与反馈：** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **商业授权：** 2496155694@qq.com
- **赞赏：** 微信 / 支付宝赞赏码见[官网](https://hongmaple0820.github.io/dsh-plugin-pack/)的社区区块。
- **更多产品：** <https://scale-os.hongmaple.top/>
- **社群：** 微信 `mapleCx330` · QQ `2496155694` · QQ 群 `628043364`（仅限技术交流） · X [@hongmaple0820](https://x.com/hongmaple0820) · B 站 <https://space.bilibili.com/435181713> · 微信公众号「鸿枫技术栈」

![微信公众号「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
