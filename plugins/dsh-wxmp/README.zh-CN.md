# 微信公众号追踪与热点雷达 (`dsh-wxmp` v1.2.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-1.2.2-059669.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#国际化) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#工具与界面)

**追踪微信公众号文章、免登录合集订阅、全网热文发现与每日早报 —— 所有内容归档在本地。**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [在线文档官网](https://hongmaple0820.github.io/dsh-plugin-pack/) · [站内文档](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-wxmp) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star 支持](https://github.com/hongmaple0820/dsh-plugin-pack)

> **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **上游仓库：** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **商业授权：** 2496155694@qq.com
> **官网 / 文档：** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **问题反馈：** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ 如果 dsh-wxmp 帮你省了时间，点个 Star 吧** —— [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack)，让更多开发者发现它，也告诉我们下一步该继续做什么。免费，且不解锁任何功能。

![微信公众号追踪与热点雷达 界面预览](assets/preview-zh.svg)

*界面预览示意图 —— 实际面板会跟随宿主主题与语言自适应。*

## 插件阐述

**@hongmaple0820/dsh-wxmp** 是把微信公众号变成 Agent 能力的雷达：21 个结构化 `wxmp_*` 工具 + 5 标签页工作台，覆盖发现 → 订阅 → 阅读 → 分析 → 推送 → 归档完整链路。用免登录合集订阅绕开 `200013` 频控，聚合 11 路公开热文源，把文章解析成干净的 Markdown，并支持 7 种格式导出。

- **免登录合集订阅** — 直接订阅微信公开合集页 `mp.weixin.qq.com/mp/appmsgalbum`，无需扫码、不撞 `200013` 频控；粘贴任意文章链接即可识别所属公众号与合集并一键升级订阅。
- **11 路热文雷达与追踪词** — 聚合公开热文源，跨号话题簇共振分析，识别头条位；支持追踪词、未读角标与每日早报。
- **全文离线阅读** — 内置带 SSRF 白名单校验的图片代理，还原防盗链图片；正文 HTML 转干净 Markdown，本地归档随时检索。
- **多账号凭证池与微信读书备选** — 多公众号凭证轮换、单号频控冷却隔离；受限时可配置微信读书 Cookie 作为备选通道。
- **导出、RSS 与推送** — 支持 HTML、Markdown ZIP、JSON、DOCX、PDF、XLSX、EPUB 7 种导出；提供 RSS 2.0 / OPML / CSV；可推送飞书、企微、钉钉或任意 Webhook。
- **复用你已有的存储** — 优先 DSH Storage Domain，其次 better-sqlite3，最后自动降级内存；新增字段自动迁移，兼容旧数据。

## 工具与界面

工具档位： 默认 `core` 档位暴露 5 个工具；`full` 档位解锁全部 21 个工具（账号搜索、同步/轮询、RSS、热点簇、追踪词、导出与黑名单等）。

### 核心工具（默认 `core` 档位）

| 工具 | 作用 |
| --- | --- |
| `wxmp_discover_hot` | 免扫码实时聚合公开源，发现全网当前热文。 |
| `wxmp_read_article` | 抓取并解析单篇微信文章全文 Markdown 与合集元数据。 |
| `wxmp_list_subscriptions` | 列出已订阅公众号与合集源。 |
| `wxmp_local_articles` | 按关键词、分类与分页查询本地归档文章。 |
| `wxmp_daily_briefing` | 生成今日热点早报与领域总结。 |

### 进阶工具（切换 `full` 档位后可用）

| 工具 | 作用 |
| --- | --- |
| `wxmp_login_status` | 查询当前登录凭证与多账号池概要。 |
| `wxmp_search_accounts` | 按关键词搜索公众号。 |
| `wxmp_list_articles` | 在线拉取指定公众号文章列表或摘要。 |
| `wxmp_subscribe` | 订阅公众号（可指定分类）。 |
| `wxmp_unsubscribe` | 取消订阅公众号。 |
| `wxmp_sync` | 手动触发增量同步并投递 Webhook。 |
| `wxmp_poll` | 无参触发一次即时后台轮询。 |
| `wxmp_get_rss_url` | 获取公众号或聚合 RSS 2.0 链接与轮询状态。 |
| `wxmp_fetch_history` | 查看公众号历史发文批次。 |
| `wxmp_hot_articles` | 基于本地归档计算跨号热点共振排行与话题簇。 |
| `wxmp_watch_radar` | 管理关注追踪词与未读命中。 |
| `wxmp_ai_digest` | 生成面向 AI 客户端的结构化图文摘要。 |
| `wxmp_subscribe_album` | 免登录订阅微信公开合集页。 |
| `wxmp_account_info` | 查询公众号主体认证与统计信息。 |
| `wxmp_blacklist` | 管理频控 / 无效账号黑名单。 |
| `wxmp_export_account` | 为指定公众号生成 7 格式离线导出链接。 |

工作台 5 个标签页：文章 · 热点 · 订阅 · 工具 · 系统 —— 含侧滑阅读抽屉、热点话题簇、订阅管理、导出链接与 Webhook 配置。宿主内嵌侧栏：`ui://dsh-agent-pack/wxmp`。32 条路由。

## 快速上手

1. **安装并接入** — 在 Claude Code、Codex、ZCode 或 Antigravity 添加插件市场，或直接启动独立服务：

   ```bash
   npx -y @hongmaple0820/dsh-wxmp --profile=core
   ```

2. **用合集链接免登录订阅** — 粘贴公开合集链接并让 Agent 订阅：

   ```bash
   免登录订阅这个微信合集链接：<album-url>
   ```

3. **发现热文与生成早报** — 可以直接这样说：

   - `发现今天 AI 领域正在起量的微信公众号热文。`
   - `读取这个文章链接，并保存一份 Markdown 归档：<article-url>。`
   - `生成今天的公众号早报，并标出我还没读过的文章。`
   - `把我的 AI 订阅生成一个聚合 RSS 链接。`

4. **导出、RSS 与 Webhook 在面板里完成** — 管理订阅、7 格式导出、复制 RSS 链接或配置 Webhook：

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=wxmp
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
claude plugin install dsh-wxmp@dsh-plugin-pack
```

### 2. Codex

添加插件市场后，在插件列表启用 **dsh-wxmp**：

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

导入 `hongmaple0820/dsh-plugin-pack`（或本 `plugins/dsh-wxmp` 目录）并启用 **微信公众号追踪与热点雷达** —— 包内已带 `.antigravity-plugin/plugin.json`、`mcp_config.json` 与 MCP Apps 面板。

### 4. ZCode

打开 **设置 → 插件 → 添加市场**，填入 `hongmaple0820/dsh-plugin-pack`，然后启用 **微信公众号追踪与热点雷达**。

### 5. 一次接入多宿主（推荐）

建议先用 `--dry-run` 预览会改写哪些宿主配置，再正式执行。本地克隆仓库时使用 `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` 会优先本地目录安装；传 `--mode=portable` 可强制走 `npx`。

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-wxmp --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-wxmp
```

### 6. 独立 CLI / MCP stdio

直接以 MCP stdio 服务启动插件，或打开它的可视化工作台：

```bash
npx -y @hongmaple0820/dsh-wxmp --profile=core
npx -y @hongmaple0820/dsh-wxmp open
```

> DSH 原生插件：安装 `@hongmaple0820/dsh-wxmp` 并在 profile 的 `cordis.patch.yml` 中启用，或交给 `connect dsh --bundle=dsh-wxmp` 自动维护。

## 配置与数据

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `pollIntervalMs` | `600000` | 后台轮询间隔（10 分钟）。 |
| `pollLimit` | `10` | 每轮每个订阅拉取的文章上限。 |
| `timeoutMs` | `15000` | 上游请求超时（毫秒）。 |
| `rateLimitGlobalPerMin` | `10` | 全局每分钟请求预算，降低频控风险。 |
| `articleIntervalMs` | `3000` | 抓取单篇文章之间的间隔。 |
| `cacheTtlMs` | `60000` | 响应缓存时长。 |
| `webhooks` | `[]` | Webhook 目标（飞书 / 企微 / 钉钉 / 通用）。 |
| 语言偏好 | `localStorage['dsh.wxmp.lang']` | 手动切换的界面语言；未设置时跟随宿主 `<html lang>`。 |
| 数据目录 | `~/.dsh-agent-pack/data/plugins/wxmp/` | 共享 Daemon 管理的本地归档与状态。 |

```yaml
timeoutMs: 15000
rateLimitGlobalPerMin: 10
articleIntervalMs: 3000
cacheTtlMs: 60000
pollIntervalMs: 600000
pollLimit: 10
webhooks: []
```

## 自检与排查

常用自检命令：

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=wxmp
```

- **扫码/抓取遇到 `200013`** —— 优先用合集直连（免登录），可选配置微信读书备选通道；多账号池会隔离冷却中的账号。大批量补抓本身需要时间。
- **热点列表为空** —— 公开源可能暂时不可达；在热点页重试或调用 `wxmp_discover_hot`。
- **图片不显示** —— 文章图片走内置 SSRF 安全代理；确认 Daemon 可访问且未被本机代理拦截。
- **重启后数据消失** —— 内存兜底存储不持久；安装可选的 better-sqlite3 后端或使用 DSH Storage Domain。
- **Webhook 收不到** —— 在系统页核对 URL 与重试日志；推送失败不会中断轮询。

## 国际化

插件内置完整 `zh` / `en` 界面词典（`locale/zh.json`、`locale/en.json`），通过 `MutationObserver` 跟随宿主 `<html lang>`，手动选择持久化在 `localStorage['dsh.wxmp.lang']`，面板顶栏提供一键 `EN / 中文` 切换。本文档同时提供 **[English](README.md)** 与 **简体中文** 两个版本。

## ⭐ Star 支持

**Star 支持：** 如果 dsh-wxmp 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](https://github.com/hongmaple0820/dsh-plugin-pack)——它让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。点 Star 免费、不解锁任何功能，纯粹是一句「值得做下去」的认可。

Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

> 感谢使用 dsh-wxmp —— 每一个 Star、Issue 和建议都算数。

## 社区

- **作者：** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **协议：** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权）
- **知识库：** [在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/) · [教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **源码与反馈：** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [问题反馈](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **商业授权：** 2496155694@qq.com
- **赞赏：** 微信 / 支付宝赞赏码见[官网](https://hongmaple0820.github.io/dsh-plugin-pack/)的社区区块。
- **更多产品：** <https://scale-os.hongmaple.top/>
- **社群：** 微信 `mapleCx330` · QQ `2496155694` · QQ 群 `628043364`（仅限技术交流） · X [@hongmaple0820](https://x.com/hongmaple0820) · B 站 <https://space.bilibili.com/435181713> · 微信公众号「鸿枫技术栈」

![微信公众号「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
