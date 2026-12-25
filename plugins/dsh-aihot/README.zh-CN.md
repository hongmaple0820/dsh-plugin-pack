# AIHot 热点资讯雷达 (`dsh-aihot` v2.4.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-2.4.2-4f46e5.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#国际化) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#工具与界面)

**AIHot 最新/热门资讯、日/周/月期刊、免费额度福利与大模型重置日历，直接在 Agent 里用完。**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [在线文档官网](https://hongmaple0820.github.io/dsh-plugin-pack/) · [站内文档](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-aihot) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star 支持](https://github.com/hongmaple0820/dsh-plugin-pack)

> **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **上游仓库：** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **商业授权：** 2496155694@qq.com
> **官网 / 文档：** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **问题反馈：** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ 如果 dsh-aihot 帮你省了时间，点个 Star 吧** —— [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack)，让更多开发者发现它，也告诉我们下一步该继续做什么。免费，且不解锁任何功能。

![AIHot 热点资讯雷达 界面预览](assets/preview-zh.svg)

*界面预览示意图 —— 实际面板会跟随宿主主题与语言自适应。*

## 插件阐述

**@hongmaple0820/dsh-aihot** 把 [AIHot](https://aihot.news) 接进你的 Agent：8 个结构化 `aihot_*` 工具 + 9 标签页中英双语工作台。用自然语言问今天 AI 圈有什么热点、某条头条的来龙去脉、本周期刊、免费 token 福利或模型额度重置日期，直接返回整理好的 Markdown，不用跳转网页。

- **资讯精选，不堆噪音** — 最新、热门与关键词搜索覆盖 6 大分类；日 / 周 / 月期刊；每条头条背后都有来龙去脉时间线。
- **免费额度与重置日历** — 福利 / 羊毛目录、社区排行榜，以及 Codex、Antigravity、Claude、Grok 的额度重置日历。
- **内嵌全文阅读与收藏** — 面板内直接读全文，支持收藏与本地导出，不跳转、不复制粘贴。
- **磁盘级 SWR 容灾缓存** — 上游变慢或限流时仍能读到最近内容，同时减少重复请求。
- **免 API Key，本地优先** — 匿名只读访问，经共享本地 Daemon 代理；不需要账号与密钥，数据留在本机。
- **9 标签页双语工作台** — 精选、热点、日报、福利、收藏、排行榜、羊毛、重置日历与接入页，顶栏一键 EN / 中文。

## 工具与界面

工具档位： 默认 `core` 档位暴露 5 个省 token 的核心工具；`full` 档位追加日 / 周 / 月摘要，共 8 个工具。

### 核心工具（默认 `core` 档位）

| 工具 | 作用 |
| --- | --- |
| `aihot_latest` | 最新 AI 资讯：支持 24h / 7d 窗口、可选分类过滤，最多 30 条。 |
| `aihot_search` | 关键词检索近期 AI 资讯（默认 7d 窗口）。 |
| `aihot_hot` | 当前热点话题列表。 |
| `aihot_story` | 某条资讯的来龙去脉时间线（`publicId`）与相关报道。 |
| `aihot_resets` | 模型额度重置日历：`codex` / `antigravity` / `claude` / `grok-bot`。 |

### 进阶工具（切换 `full` 档位后可用）

| 工具 | 作用 |
| --- | --- |
| `aihot_daily` | 指定日期的每日摘要（`YYYY-MM-DD`，省略取最新一期）。 |
| `aihot_weekly` | 指定 ISO 周的每周摘要（省略取最新一期）。 |
| `aihot_monthly` | 指定月份的每月摘要（`YYYY-MM`，省略取最新一期）。 |

工作台 9 个标签页：精选 · 热点 · 日报 · 福利 · 收藏 · 排行榜 · 羊毛 · 重置日历 · 接入。宿主内嵌侧栏：`ui://dsh-agent-pack/aihot`（Antigravity `aux_pane`、ZCode UI 插件、Codex Desktop）。12 条 HTTP 路由。

## 快速上手

1. **安装并接入** — 在 Claude Code、Codex、ZCode 或 Antigravity 添加插件市场（见下方安装方式），或直接启动独立服务：

   ```bash
   npx -y @hongmaple0820/dsh-aihot --profile=core
   ```

2. **打开可视化工作台** — 启动共享 Daemon 并在浏览器打开 AIHot 面板：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=aihot
   ```

3. **直接用自然语言提问** — 在 Agent 里可以这样说：

   - `今天 AI 圈有什么热点？顺便看看模型重置日历。`
   - `搜一下最近 7 天关于开源模型的 AI 资讯。`
   - `给我最新一期 AI 周报，再列出这个月的免费 token 福利。`

4. **需要时切换完整工具集** — 默认 `core` 档位只暴露 5 个工具以节省上下文；需要日 / 周 / 月摘要时在运行期切换：

   ```bash
   agent_pack_toggle_plugin { "pluginId": "aihot", "toolProfile": "full" }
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
claude plugin install dsh-aihot@dsh-plugin-pack
```

### 2. Codex

添加插件市场后，在插件列表启用 **dsh-aihot**：

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

导入 `hongmaple0820/dsh-plugin-pack`（或本 `plugins/dsh-aihot` 目录）并启用 **AIHot 热点资讯雷达** —— 包内已带 `.antigravity-plugin/plugin.json`、`mcp_config.json` 与 MCP Apps 面板。

### 4. ZCode

打开 **设置 → 插件 → 添加市场**，填入 `hongmaple0820/dsh-plugin-pack`，然后启用 **AIHot 热点资讯雷达**。

### 5. 一次接入多宿主（推荐）

建议先用 `--dry-run` 预览会改写哪些宿主配置，再正式执行。本地克隆仓库时使用 `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` 会优先本地目录安装；传 `--mode=portable` 可强制走 `npx`。

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-aihot --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-aihot
```

### 6. 独立 CLI / MCP stdio

直接以 MCP stdio 服务启动插件，或打开它的可视化工作台：

```bash
npx -y @hongmaple0820/dsh-aihot --profile=core
npx -y @hongmaple0820/dsh-aihot open
```

> DSH 原生插件：安装 `@hongmaple0820/dsh-aihot` 并在 profile 的 `cordis.patch.yml` 中启用，或交给 `connect dsh --bundle=dsh-aihot` 自动维护。

## 配置与数据

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `timeoutMs` | `8000` | 上游请求超时（毫秒）。 |
| `cacheTtlMs` | `120000` | 进程内响应缓存时长，建议 60–300 秒。 |
| 语言偏好 | `localStorage['dsh.aihot.lang']` | 手动切换的界面语言；未设置时跟随宿主 `<html lang>`。 |
| 数据目录 | `~/.dsh-agent-pack/data/plugins/aihot/` | 共享 Daemon 管理的本地缓存与状态。 |

```yaml
- insert:
    - id: dsh-aihot
      name: '@hongmaple0820/dsh-aihot'
      config:
        timeoutMs: 8000
        cacheTtlMs: 120000
```

## 自检与排查

常用自检命令：

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=aihot
```

- **结果为空或变慢** —— 上游可能正在限流，最近内容会从 SWR 缓存返回；可调大 `timeoutMs` 或稍后重试。
- **面板打不开** —— 用 `npx -y @hongmaple0820/dsh-agent-pack status` 与 `npx -y @hongmaple0820/dsh-agent-pack doctor` 检查共享 Daemon。
- **语言没切换** —— 点面板顶栏 `EN / 中文`；选择按插件保存在 `localStorage`。

## 国际化

插件内置完整 `zh` / `en` 界面词典（`locale/zh.json`、`locale/en.json`），通过 `MutationObserver` 跟随宿主 `<html lang>`，手动选择持久化在 `localStorage['dsh.aihot.lang']`，面板顶栏提供一键 `EN / 中文` 切换。本文档同时提供 **[English](README.md)** 与 **简体中文** 两个版本。

## ⭐ Star 支持

**Star 支持：** 如果 dsh-aihot 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](https://github.com/hongmaple0820/dsh-plugin-pack)——它让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。点 Star 免费、不解锁任何功能，纯粹是一句「值得做下去」的认可。

Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

> 感谢使用 dsh-aihot —— 每一个 Star、Issue 和建议都算数。

## 社区

- **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权）
- **知识库：** [在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **源码与反馈：** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **商业授权：** 2496155694@qq.com
- **赞赏：** 微信 / 支付宝赞赏码见[官网](https://hongmaple0820.github.io/dsh-plugin-pack/)的社区区块。
- **更多产品：** <https://scale-os.hongmaple.top/>
- **社群：** 微信 `mapleCx330` · QQ `2496155694` · QQ 群 `628043364`（仅限技术交流） · X [@hongmaple0820](https://x.com/hongmaple0820) · B 站 <https://space.bilibili.com/435181713> · 微信公众号「鸿枫技术栈」

![微信公众号「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
