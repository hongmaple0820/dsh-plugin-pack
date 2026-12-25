# 远程 SSH / SFTP / noVNC (`dsh-remote` v2.11.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-2.11.2-0284c7.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#国际化) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#工具与界面)

**SSH 执行、SFTP 文件、隧道、多标签 PTY 终端与浏览器 noVNC 桌面 —— 给 Agent 一套完整的远程运维工作台。**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [在线文档官网](https://hongmaple0820.github.io/dsh-plugin-pack/) · [站内文档](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-remote) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star 支持](https://github.com/hongmaple0820/dsh-plugin-pack)

> **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **上游仓库：** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **商业授权：** 2496155694@qq.com
> **官网 / 文档：** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **问题反馈：** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ 如果 dsh-remote 帮你省了时间，点个 Star 吧** —— [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack)，让更多开发者发现它，也告诉我们下一步该继续做什么。免费，且不解锁任何功能。

![远程 SSH / SFTP / noVNC 界面预览](assets/preview-zh.svg)

*界面预览示意图 —— 实际面板会跟随宿主主题与语言自适应。*

## 插件阐述

**@hongmaple0820/dsh-remote** 把远程运维做成结构化的 `remote_*` 工具与完整主机工作台。管理 SSH / telnet / RDP / VNC 主机，导入 `~/.ssh/config`，单机或 10 台并发执行命令，浏览和在线编辑 SFTP 文件，管理本地隧道，驱动持久 PTY 终端，并在浏览器里打开免客户端 noVNC 桌面 —— 全程不用离开 Agent。

- **主机接入不折腾** — 在面板里新建主机，或一次调用导入 `~/.ssh/config`；凭据来自配置、环境变量或私钥，永不回传给模型。
- **单机与多机并发** — 在 1 台或最多 10 台主机上并发执行命令，每台独立返回 exitCode、stdout/stderr 与失败原因。
- **完整 SFTP 工作台** — 浏览、搜索、chmod/chown、建目录、重命名、删除、文本预览与就地编辑（≤ 256KB），8KB 分块上传下载二进制安全。
- **隧道与交互式 PTY** — 面板内管理本地端口转发；支持持久 `xterm-256color` Shell 与多标签保活。
- **免客户端 noVNC 桌面** — 通过共享 Daemon 在浏览器打开远程 VNC 桌面；RDP / VNC 主机也可交给本机客户端接管。
- **跳板机与多跳链路** — 支持私有网络跳板链、按主机识别协议（ssh / telnet / rdp / vnc），连接池按主机复用并保持 keepalive。

## 工具与界面

工具档位： 默认 `core` 档位暴露 8 个工具；`full` 档位解锁全部 17 个工具（多机并发、隧道、PTY、删除主机、建目录）。

### 核心工具（默认 `core` 档位）

| 工具 | 作用 |
| --- | --- |
| `remote_hosts` | 列出主机（别名、user@host:port、认证方式、可用性）与当前连接池、隧道、Shell 会话。 |
| `remote_host_save` | 新建或更新主机配置。 |
| `remote_host_test` | 测试主机连通性与认证。 |
| `remote_import_ssh_config` | 从 `~/.ssh/config` 导入主机。 |
| `remote_exec` | 单机执行一条命令，返回 stdout/stderr/exitCode，输出自动截断。 |
| `remote_ls` | SFTP 列目录。 |
| `remote_download` | SFTP 读取远端文本文件（≤ 64KB，超长会标注截断）。 |
| `remote_upload` | SFTP 写入远端文件：文本 `content` 或本机 `localPath`（二进制安全）。 |

### 进阶工具（切换 `full` 档位后可用）

| 工具 | 作用 |
| --- | --- |
| `remote_host_delete` | 删除主机配置。 |
| `remote_cluster_exec` | 最多 10 台并发执行同一命令，单台失败不影响其它主机。 |
| `remote_mkdir` | SFTP 递归创建远端目录。 |
| `remote_tunnel_open` | 建立本地转发 `127.0.0.1:localPort → remoteHost:remotePort`。 |
| `remote_tunnel_close` | 按 id 关闭隧道。 |
| `remote_tunnel_list` | 列出当前活动隧道。 |
| `remote_shell_open` | 打开持久 PTY Shell（`xterm-256color`，默认 120×40）。 |
| `remote_shell_send` | 向 PTY 写入输入并读回输出（有上限）。 |
| `remote_shell_close` | 关闭 Shell 会话，SSH 连接保留在连接池中。 |

工作台：主机列表与协议能力矩阵、SFTP 浏览/编辑器、多标签终端、隧道管理与桌面启动器。宿主内嵌侧栏：`ui://dsh-agent-pack/remote`。36 条 HTTP/WS 路由，包含 PTY 与 noVNC WebSocket。

## 快速上手

1. **安装并接入** — 在 Claude Code、Codex、ZCode 或 Antigravity 添加插件市场，或直接启动独立服务：

   ```bash
   npx -y @hongmaple0820/dsh-remote --profile=core
   ```

2. **添加主机或导入 SSH 配置** — 直接让 Agent 导入已有主机：

   ```bash
   把我 ~/.ssh/config 里的主机导入进来，并列出结果。
   ```

3. **用自然语言完成日常运维** — 可以直接这样说：

   - `列出我配置的 SSH 主机，并检查服务器健康状态。`
   - `在所有 prod 主机上执行 df -h，汇总磁盘占用。`
   - `在 app01 上打开交互式 Shell，看看应用日志最后 50 行。`
   - `把本地构建产物通过 SFTP 上传到 app01 的 /opt/demo。`

4. **重任务切到完整工作台** — 多标签终端、noVNC 桌面、分块传输等重交互操作，在浏览器打开面板：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=remote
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
claude plugin install dsh-remote@dsh-plugin-pack
```

### 2. Codex

添加插件市场后，在插件列表启用 **dsh-remote**：

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

导入 `hongmaple0820/dsh-plugin-pack`（或本 `plugins/dsh-remote` 目录）并启用 **远程 SSH / SFTP / noVNC** —— 包内已带 `.antigravity-plugin/plugin.json`、`mcp_config.json` 与 MCP Apps 面板。

### 4. ZCode

打开 **设置 → 插件 → 添加市场**，填入 `hongmaple0820/dsh-plugin-pack`，然后启用 **远程 SSH / SFTP / noVNC**。

### 5. 一次接入多宿主（推荐）

建议先用 `--dry-run` 预览会改写哪些宿主配置，再正式执行。本地克隆仓库时使用 `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` 会优先本地目录安装；传 `--mode=portable` 可强制走 `npx`。

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-remote --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-remote
```

### 6. 独立 CLI / MCP stdio

直接以 MCP stdio 服务启动插件，或打开它的可视化工作台：

```bash
npx -y @hongmaple0820/dsh-remote --profile=core
npx -y @hongmaple0820/dsh-remote open
```

> DSH 原生插件：安装 `@hongmaple0820/dsh-remote` 并在 profile 的 `cordis.patch.yml` 中启用，或交给 `connect dsh --bundle=dsh-remote` 自动维护。

## 配置与数据

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `config.hosts` | — | 主机表：`host`、`port`、`user`、`privateKeyPath`、`passwordEnv`、`env`、`group`、`tags`。 |
| `defaultTimeoutSec` | `60` | 默认命令超时；单次工具调用可在 1–600 秒内覆盖。 |
| `DSH_REMOTE_HOSTS` | — | 可选：通过环境变量追加主机列表。 |
| `passwordEnv` | — | 保存主机密码的环境变量名；密码不会进入模型上下文。 |
| 语言偏好 | `localStorage['dsh.remote.lang']` | 手动切换的界面语言；未设置时跟随宿主 `<html lang>`。 |
| 数据目录 | `~/.dsh-agent-pack/data/plugins/remote/` | 共享 Daemon 管理的本地主机缓存与状态。 |

```yaml
- insert:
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
        defaultTimeoutSec: 60
```

## 自检与排查

常用自检命令：

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=remote
```

- **连接被拒绝** —— 用 `remote_host_test` 检查用户名、私钥路径或 `passwordEnv`；私钥必须存在于 Daemon 所在机器。
- **命令超时** —— 调大 `defaultTimeoutSec` 或单次调用的 `timeoutSec`（1–600）。
- **noVNC 面板空白** —— 确认 Daemon 能访问该主机且协议为 `vnc` 或 `rdp`；运行 `npx -y @hongmaple0820/dsh-agent-pack doctor` 检查。
- **终端无输出流** —— 确认每个 home 目录只有一个 Daemon 在跑（`npx -y @hongmaple0820/dsh-agent-pack status`）。

## 国际化

插件内置完整 `zh` / `en` 界面词典（`locale/zh.json`、`locale/en.json`），通过 `MutationObserver` 跟随宿主 `<html lang>`，手动选择持久化在 `localStorage['dsh.remote.lang']`，面板顶栏提供一键 `EN / 中文` 切换。本文档同时提供 **[English](README.md)** 与 **简体中文** 两个版本。

## ⭐ Star 支持

**Star 支持：** 如果 dsh-remote 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](https://github.com/hongmaple0820/dsh-plugin-pack)——它让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。点 Star 免费、不解锁任何功能，纯粹是一句「值得做下去」的认可。

Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

> 感谢使用 dsh-remote —— 每一个 Star、Issue 和建议都算数。

## 社区

- **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权）
- **知识库：** [在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **源码与反馈：** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **商业授权：** 2496155694@qq.com
- **赞赏：** 微信 / 支付宝赞赏码见[官网](https://hongmaple0820.github.io/dsh-plugin-pack/)的社区区块。
- **更多产品：** <https://scale-os.hongmaple.top/>
- **社群：** 微信 `mapleCx330` · QQ `2496155694` · QQ 群 `628043364`（仅限技术交流） · X [@hongmaple0820](https://x.com/hongmaple0820) · B 站 <https://space.bilibili.com/435181713> · 微信公众号「鸿枫技术栈」

![微信公众号「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
