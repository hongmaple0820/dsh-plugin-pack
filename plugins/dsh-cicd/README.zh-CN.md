# 本地优先轻量 CI/CD (`dsh-cicd` v3.2.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-3.2.2-d97706.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#国际化) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#工具与界面)

**本地优先的轻量 CI/CD：pipe.yml 流水线、远端 Runner、五种发布策略、一键回滚、RBAC 与防篡改审计。**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [在线文档官网](https://hongmaple0820.github.io/dsh-plugin-pack/) · [站内文档](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-cicd) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star 支持](https://github.com/hongmaple0820/dsh-plugin-pack)

> **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **上游仓库：** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **商业授权：** 2496155694@qq.com
> **官网 / 文档：** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **问题反馈：** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ 如果 dsh-cicd 帮你省了时间，点个 Star 吧** —— [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack)，让更多开发者发现它，也告诉我们下一步该继续做什么。免费，且不解锁任何功能。

![本地优先轻量 CI/CD 界面预览](assets/preview-zh.svg)

*界面预览示意图 —— 实际面板会跟随宿主主题与语言自适应。*

## 插件阐述

**@hongmaple0820/dsh-cicd** 是本地优先的 CI/CD 插件：读取仓库里的 `pipe.yml`，构建步骤在本机或已注册的远端 Runner 执行，支持单机与多主机五种发布策略，所有运行与判定记录写入本地 SQLite（`node:sqlite`，免原生编译）。37 个工具、50 条路由覆盖项目、流水线、制品、审批、RBAC、密钥、审计与 DORA 指标。

- **pipe.yml v1 / v2 DAG** — 多阶段流水线与 job 图，支持 matrix 构建；表达式由手写求值器处理，绝不调用 `eval`；三栏编辑器带实时预览。
- **本地与远端 Runner v2** — 可在本机构建，也可交给已注册的远端 Runner：拉取式协议、join token 鉴权、幂等 journal 续跑与可选自签 TLS。
- **制品库与只读包仓库** — 内容寻址（CAS）制品库，外加只读 OCI（`/v2`）、Maven/npm 与 PyPI 仓库，保证构建可复现。
- **安全发布与零停机策略** — 五种策略（串行、并行、滚动、灰度、蓝绿），支持多主机 fan-out、健康检查、自动回滚、部署锁与 runtime 预设。
- **环境、审批与 RBAC** — dev / staging / prod 晋级路径与生产护栏、阻塞式审批、四种角色、scrypt 账号、API Token 与哈希链审计。
- **可复现工具链与密钥加密** — 带校验和的 Temurin / Maven / Gradle / Node / Go 工具链、白名单内置 action、构建缓存与 AES-256-GCM 落盘加密密钥。

## 工具与界面

工具档位： 默认 `core` 档位暴露 6 个工具；`full` 档位解锁全部 37 个工具，覆盖编排、发布、Runner、治理与存储。

### 核心工具（默认 `core` 档位）

| 工具 | 作用 |
| --- | --- |
| `cicd_projects` | 列出 CI/CD 项目及其 pipe.yml 状态。 |
| `cicd_plan` | 解析 pipe.yml 并返回归一化执行计划 / DAG 预览。 |
| `cicd_run` | 触发流水线运行（支持 `dryRun`、`stage`、`confirm`、`runner`、`approvalId`）。 |
| `cicd_status` | 查看运行状态、阶段与步骤进度。 |
| `cicd_logs` | 按步骤或行范围读取运行日志。 |
| `cicd_releases` | 查看发布记录，可按主机过滤。 |

### 进阶工具（切换 `full` 档位后可用）

- **项目编排（6）:** `cicd_project_meta` · `cicd_project_create` · `cicd_pipe_save` · `cicd_validate` · `cicd_templates` · `cicd_onboarding`
- **运行与可观测（4）:** `cicd_cancel` · `cicd_dora` · `cicd_metrics` · `cicd_triggers`
- **发布与审批（9）:** `cicd_targets` · `cicd_rollback` · `cicd_environments` · `cicd_approve` · `cicd_promotions` · `cicd_registry` · `cicd_artifacts` · `cicd_locks` · `cicd_notify_ledger`
- **Runner 与缓存（3）:** `cicd_runners` · `cicd_toolchain` · `cicd_cache_stats`
- **身份与治理（6）:** `cicd_auth` · `cicd_users` · `cicd_tokens` · `cicd_rbac` · `cicd_secrets` · `cicd_audit`
- **存储（3）:** `cicd_storage` · `cicd_database` · `cicd_database_switch`

工作台：项目列表、三栏 pipe.yml 编辑器、运行详情（WebSocket 实时日志 + 虚拟滚动日志面板）、发布、环境、审批、构建主机、密钥、RBAC、审计与 `⌘K` 命令面板。宿主内嵌侧栏：`ui://dsh-agent-pack/cicd`。50 条路由（33 条精确路由 + webhook / OCI / Maven-npm / PyPI 前缀路由 + 实时日志 upgrade）。

## 快速上手

1. **在仓库里写一份 pipe.yml** — 最小示例：

   ```yaml
   version: 1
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
             target: prod
   ```

2. **注册项目** — 在插件配置的 `projects` 中添加，或直接打开包含 `pipe.yml` 的目录；当前工作目录里的 `pipe.yml` 会自动注册为项目。
3. **让 Agent 规划并运行** — 可以直接这样说：

   - `列出我的 CI/CD 项目，看看最近几次流水线运行。`
   - `先给我看一下 demo 流水线的执行计划，不要真的跑。`
   - `先 dryRun 跑 demo 的 build 阶段，通过后审批生产发布。`
   - `把 demo 回滚到上一个发布版本。`

4. **生产审批与安全回滚** — 生产发布会停在审批闸门；回滚复用每台主机各自的 previous 版本：
5. **用可视化编辑器调试** — 启动共享 Daemon 并打开 CI/CD 面板：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=cicd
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
claude plugin install dsh-cicd@dsh-plugin-pack
```

### 2. Codex

添加插件市场后，在插件列表启用 **dsh-cicd**：

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

导入 `hongmaple0820/dsh-plugin-pack`（或本 `plugins/dsh-cicd` 目录）并启用 **本地优先轻量 CI/CD** —— 包内已带 `.antigravity-plugin/plugin.json`、`mcp_config.json` 与 MCP Apps 面板。

### 4. ZCode

打开 **设置 → 插件 → 添加市场**，填入 `hongmaple0820/dsh-plugin-pack`，然后启用 **本地优先轻量 CI/CD**。

### 5. 一次接入多宿主（推荐）

建议先用 `--dry-run` 预览会改写哪些宿主配置，再正式执行。本地克隆仓库时使用 `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` 会优先本地目录安装；传 `--mode=portable` 可强制走 `npx`。

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-cicd --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-cicd
```

### 6. 独立 CLI / MCP stdio

直接以 MCP stdio 服务启动插件，或打开它的可视化工作台：

```bash
npx -y @hongmaple0820/dsh-cicd --profile=core
npx -y @hongmaple0820/dsh-cicd open
```

> DSH 原生插件：安装 `@hongmaple0820/dsh-cicd` 并在 profile 的 `cordis.patch.yml` 中启用，或交给 `connect dsh --bundle=dsh-cicd` 自动维护。

## 配置与数据

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `workDir` | `~/.dsh-cicd` | 运行记录、日志、制品与 SQLite 数据库目录。 |
| `remoteBase` | `5174` | SSH 发布复用的 dsh-remote 端口；省略时取 `webServer.port`。 |
| `defaultTarget` | `prod` | 步骤未指定时的默认发布目标。 |
| `stepTimeoutSec` | `600` | 单步超时。 |
| `maxLogBytes` | `262144` | 单次运行保留的日志字节数上限。 |
| `projects` | `[]` | 项目列表（`id`、`name`、`path`、`pipe`、`env`）；当前目录存在 `pipe.yml` 时自动注册。 |
| `notify.webhooks` | `[]` | 运行 / 回滚通知，带 HMAC-SHA256 签名。 |
| `scheduler` | `{ enabled: true, tickSec: 20, pollSec: 60, allowProd: false }` | 进程内 cron 与 git push 轮询调度器。 |
| 语言偏好 | `localStorage['dsh.cicd.lang']` | 手动切换的界面语言；未设置时跟随宿主 `<html lang>`。 |
| 数据位置 | `~/.dsh-agent-pack/data/plugins/cicd/` + `workDir` | 共享 Daemon 状态，加上 `workDir` 中的运行数据。 |

```yaml
# config.yaml（plugins.'@hongmaple0820/dsh-cicd'）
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
  allowProd: false
```

## 自检与排查

常用自检命令：

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=cicd
```

- **生产运行停在「待审批」** —— 这是预期行为；在面板或通过 `cicd_approve` 审批，或显式传 `confirm=prod`。
- **远端 Runner 显示离线** —— 在线状态按 3 个心跳窗口推算；吊销旧令牌后需用新 join token 重新注册。
- **密钥解不开** —— 检查 `DSH_CICD_SECRET_KEY` / `DSH_CICD_SECRET_KEY_FILE` 或 `secrets.key` 权限（0600）；可用 `cicd_secrets action=stats` 诊断。
- **审计校验失败** —— `cicd_audit action=verify` 会指出第一处断裂（`prev_hash` 或 `hash`）；不要直接改审计表。
- **端口或 Daemon 冲突** —— 用 `npx -y @hongmaple0820/dsh-agent-pack status` 与 `npx -y @hongmaple0820/dsh-agent-pack doctor` 检查共享 Daemon。

## 国际化

插件内置完整 `zh` / `en` 界面词典（`locale/zh.json`、`locale/en.json`），通过 `MutationObserver` 跟随宿主 `<html lang>`，手动选择持久化在 `localStorage['dsh.cicd.lang']`，面板顶栏提供一键 `EN / 中文` 切换。本文档同时提供 **[English](README.md)** 与 **简体中文** 两个版本。

## ⭐ Star 支持

**Star 支持：** 如果 dsh-cicd 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](https://github.com/hongmaple0820/dsh-plugin-pack)——它让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。点 Star 免费、不解锁任何功能，纯粹是一句「值得做下去」的认可。

Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

> 感谢使用 dsh-cicd —— 每一个 Star、Issue 和建议都算数。

## 社区

- **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权）
- **知识库：** [在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **源码与反馈：** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **商业授权：** 2496155694@qq.com
- **赞赏：** 微信 / 支付宝赞赏码见[官网](https://hongmaple0820.github.io/dsh-plugin-pack/)的社区区块。
- **更多产品：** <https://scale-os.hongmaple.top/>
- **社群：** 微信 `mapleCx330` · QQ `2496155694` · QQ 群 `628043364`（仅限技术交流） · X [@hongmaple0820](https://x.com/hongmaple0820) · B 站 <https://space.bilibili.com/435181713> · 微信公众号「鸿枫技术栈」

![微信公众号「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
