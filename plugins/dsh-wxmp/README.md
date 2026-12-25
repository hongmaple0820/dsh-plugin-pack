# WeChat MP Radar (`dsh-wxmp` v1.2.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-1.2.2-059669.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#internationalization) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#tools--ui)

**Track WeChat Official Account articles, subscribe via login-free albums, surface hot topics and generate daily briefings — archived locally.**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [Live Docs Website](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Docs](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-wxmp) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star](https://github.com/hongmaple0820/dsh-plugin-pack)

> **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **Upstream:** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) (published artifacts free, including commercial use; commercial source licensing requires a paid license) · **Commercial licensing:** 2496155694@qq.com
> **Website / Docs:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **Issues:** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ Star dsh-wxmp if it saves you time** — [one click on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) helps more developers find it and shows us what to keep building. Free, and nothing is locked behind it.

![WeChat MP Radar interface preview](assets/preview-en.svg)

*Interface preview illustration — the live panel follows your host theme and language.*

## What it does

**@hongmaple0820/dsh-wxmp** is a WeChat Official Account radar for your agent: 21 structured `wxmp_*` tools plus a 5-tab workbench covering discovery → subscription → reading → analysis → push → archive. It sidesteps the iOS/PC `200013` rate-limit loop with login-free album subscriptions, aggregates 11 public hot-article sources, converts articles into clean Markdown and exports to 7 formats.

- **Login-free album subscriptions** — Subscribe public `mp.weixin.qq.com/mp/appmsgalbum` album pages directly — no QR login and no `200013` rate-limit loop. Paste any article link to detect its account and albums.
- **11-source hot radar & watch keywords** — Aggregate public hot-article sources, cluster topics across accounts, spot headline slots and track keyword hits with unread badges and daily briefings.
- **Read full articles offline** — Resolve anti-hotlink images through an SSRF-guarded proxy, convert article HTML to clean Markdown and browse archived articles locally.
- **Multi-account pool & WeRead fallback** — Rotate multiple account credentials with cooldown isolation per account; optionally fall back to WeRead cookies when an account is rate-limited.
- **Export, RSS & push** — Export HTML, Markdown ZIP, JSON, DOCX, PDF, XLSX or EPUB; serve RSS 2.0 / OPML / CSV; push to Feishu, WeCom, DingTalk or any webhook.
- **Storage you already have** — Prefers the DSH Storage Domain, falls back to better-sqlite3, then in-memory; new columns auto-migrate so legacy data keeps working.

## Tools & UI

Tool profile: core profile exposes 5 tools; the `full` profile unlocks all 21 tools (account search, sync/poll, RSS, hot clusters, radar, exports, blacklist and more).

### Core tools (default `core` profile)

| Tool | What it does |
| --- | --- |
| `wxmp_discover_hot` | Discover trending public articles live without QR login. |
| `wxmp_read_article` | Parse one WeChat article into full-text Markdown plus album metadata. |
| `wxmp_list_subscriptions` | List subscribed accounts and album sources. |
| `wxmp_local_articles` | Query locally archived articles by keyword, category and page. |
| `wxmp_daily_briefing` | Generate today's hot briefing and field summaries. |

### Additional tools (enable with `full` profile)

| Tool | What it does |
| --- | --- |
| `wxmp_login_status` | Check account login status and the credential pool summary. |
| `wxmp_search_accounts` | Search Official Accounts by keyword. |
| `wxmp_list_articles` | Fetch an account's article list or summary online. |
| `wxmp_subscribe` | Subscribe to an account with an optional category. |
| `wxmp_unsubscribe` | Unsubscribe from an account. |
| `wxmp_sync` | Trigger an incremental sync manually and deliver webhooks. |
| `wxmp_poll` | Trigger one immediate background poll cycle. |
| `wxmp_get_rss_url` | Get RSS 2.0 URLs for an account or the aggregated feed. |
| `wxmp_fetch_history` | Inspect historical publish batches for an account. |
| `wxmp_hot_articles` | Compute cross-account hot clusters from local archives. |
| `wxmp_watch_radar` | Manage tracked keywords and unread hits. |
| `wxmp_ai_digest` | Produce a structured digest tailored for AI clients. |
| `wxmp_subscribe_album` | Subscribe a public WeChat album page without login. |
| `wxmp_account_info` | Query account verification and stats. |
| `wxmp_blacklist` | Manage the rate-limit / invalid-account blacklist. |
| `wxmp_export_account` | Prepare a 7-format offline export link for an account. |

Workbench tabs (5): Articles · Hot · Subscriptions · Tools · System — with reader drawer, hot clusters, subscription manager, export links and webhook settings. In-host side panel: `ui://dsh-agent-pack/wxmp`. 32 routes.

## Quick Start

1. **Install and connect** — Add the marketplace in Claude Code, Codex, ZCode or Antigravity, or start the standalone server:

   ```bash
   npx -y @hongmaple0820/dsh-wxmp --profile=core
   ```

2. **Subscribe by album link (no QR login)** — Paste a public album link and ask your agent to subscribe:

   ```bash
   Subscribe to this WeChat album link without QR login: <album-url>
   ```

3. **Discover hot articles and briefings** — Try these prompts:

   - `Discover today's trending WeChat articles about AI.`
   - `Read this article link and save a Markdown copy: <article-url>.`
   - `Generate today's WeChat briefing and highlight articles I have not read.`
   - `Get the RSS URL for my AI subscriptions.`

4. **Open the workbench for exports, RSS and webhooks** — Manage subscriptions, export in 7 formats, copy RSS links or configure webhooks in the panel:

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=wxmp
   ```

## Installation

### Requirements

- **Node.js >= 22** — the runtime uses built-in `node:http` and `node:sqlite`, so there is no native build toolchain to compile.
- No DSH installation required — every bundle runs through `npx` and shares one local daemon (`127.0.0.1:47320`).
- Optional: DeepSeek Harness (DSH) if you want the native DSH plugin packages.

### 1. Claude Code

Add this repository as a marketplace and install the bundle:

```bash
claude plugin marketplace add hongmaple0820/dsh-plugin-pack
claude plugin install dsh-wxmp@dsh-plugin-pack
```

### 2. Codex

Add the marketplace, then enable **dsh-wxmp** from the plugin picker:

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

Import `hongmaple0820/dsh-plugin-pack` (or this `plugins/dsh-wxmp` folder) and enable **WeChat MP Radar** — the bundle ships `.antigravity-plugin/plugin.json`, `mcp_config.json` and the MCP Apps panel.

### 4. ZCode

Open **Settings → Plugins → Add marketplace**, enter `hongmaple0820/dsh-plugin-pack`, then enable **WeChat MP Radar**.

### 5. One-click multi-host (recommended)

Preview the exact host config files first, then apply. From a local clone use `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` which installs repository-first; pass `--mode=portable` to force `npx`.

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-wxmp --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-wxmp
```

### 6. Standalone CLI / MCP stdio

Run the plugin directly as an MCP stdio server, or open its visual workbench:

```bash
npx -y @hongmaple0820/dsh-wxmp --profile=core
npx -y @hongmaple0820/dsh-wxmp open
```

> Native DSH plugin: install `@hongmaple0820/dsh-wxmp` and enable it in your profile's `cordis.patch.yml`, or let `connect dsh --bundle=dsh-wxmp` maintain it for you.

## Configuration & Data

| Setting | Default | Notes |
| --- | --- | --- |
| `pollIntervalMs` | `600000` | Background polling interval (10 minutes). |
| `pollLimit` | `10` | Articles fetched per subscription per cycle. |
| `timeoutMs` | `15000` | Upstream request timeout in milliseconds. |
| `rateLimitGlobalPerMin` | `10` | Global requests-per-minute budget to reduce rate-limit risk. |
| `articleIntervalMs` | `3000` | Delay between article fetches. |
| `cacheTtlMs` | `60000` | Response cache TTL. |
| `webhooks` | `[]` | Webhook targets (Feishu, WeCom, DingTalk or generic). |
| Language preference | `localStorage['dsh.wxmp.lang']` | Manual UI language choice; otherwise follows the host `<html lang>`. |
| Data directory | `~/.dsh-agent-pack/data/plugins/wxmp/` | Local archive and state owned by the shared daemon. |

```yaml
timeoutMs: 15000
rateLimitGlobalPerMin: 10
articleIntervalMs: 3000
cacheTtlMs: 60000
pollIntervalMs: 600000
pollLimit: 10
webhooks: []
```

## Verification & Troubleshooting

Health checks:

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=wxmp
```

- **Hit `200013` while scanning** — prefer album direct sync (no login) and optionally configure WeRead fallback; the multi-account pool isolates cooled-down accounts. Large backfills take time by design.
- **Hot list is empty** — public sources may be temporarily unreachable; retry from the Hot tab or call `wxmp_discover_hot`.
- **Images do not render** — article images go through the built-in SSRF-safe proxy; make sure the daemon is reachable and not blocked by a local proxy.
- **Data disappears after restart** — the in-memory fallback loses state; install the optional better-sqlite3 backend or use the DSH Storage Domain for persistence.
- **Webhook not arriving** — verify the URL in the System tab and check retry logs; delivery failures never stop polling.

## Internationalization

The plugin ships complete `zh` / `en` UI dictionaries (`locale/zh.json`, `locale/en.json`), follows the host `<html lang>` through a `MutationObserver`, remembers manual choices in `localStorage['dsh.wxmp.lang']` and exposes an instant `EN / 中文` switch in the panel header. This platform guide is available in **English** and **[简体中文](README.zh-CN.md)**.

## ⭐ Star this project

**Star:** If dsh-wxmp saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using dsh-wxmp — every Star, issue and idea counts.

## Community

- **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) — published artifacts are free to use, including commercial use; commercial use of the source code requires a paid license.
- **Knowledge base:** [Live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **Source & feedback:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **Commercial licensing:** 2496155694@qq.com
- **Sponsor:** WeChat Pay / Alipay QR codes are available in the Community section of the [website](https://hongmaple0820.github.io/dsh-plugin-pack/).
- **More products:** <https://scale-os.hongmaple.top/>
- **Community:** WeChat `mapleCx330` · QQ `2496155694` · QQ Group `628043364` (technical exchange only) · X [@hongmaple0820](https://x.com/hongmaple0820) · Bilibili <https://space.bilibili.com/435181713> · WeChat Official Account 「鸿枫技术栈」

![WeChat Official Account 「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
