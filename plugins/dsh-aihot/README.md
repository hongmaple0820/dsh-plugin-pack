# AIHot News Radar (`dsh-aihot` v2.4.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-2.4.2-4f46e5.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#internationalization) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#tools--ui)

**AIHot news, daily/weekly/monthly digests, free-token offers and model quota reset calendars — natively inside your agent.**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [Live Docs Website](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Docs](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-aihot) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star](https://github.com/hongmaple0820/dsh-plugin-pack)

> **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **Upstream:** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) (published artifacts free, including commercial use; commercial source licensing requires a paid license) · **Commercial licensing:** 2496155694@qq.com
> **Website / Docs:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **Issues:** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ Star dsh-aihot if it saves you time** — [one click on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) helps more developers find it and shows us what to keep building. Free, and nothing is locked behind it.

![AIHot News Radar interface preview](assets/preview-en.svg)

*Interface preview illustration — the live panel follows your host theme and language.*

## What it does

**@hongmaple0820/dsh-aihot** brings [AIHot](https://aihot.news) into your agent as 8 structured `aihot_*` tools plus a 9-tab bilingual workbench. Ask in plain language for today's AI news, the timeline behind a headline, the weekly digest, free-token perks or model reset dates — answers come back as clean Markdown without leaving the conversation.

- **AI news without the noise** — Curated latest, hot and search results across 6 categories; daily, weekly and monthly digests; story timelines ("来龙去脉") behind every headline.
- **Free-token offers & reset calendar** — Perks and deals directory, community leaderboards, plus quota reset calendars for Codex, Antigravity, Claude and Grok.
- **Read inline, keep favorites** — A full-text reader inside the panel with favorites and local export — no tab hopping, no copy-paste.
- **Resilient local cache** — A disk-backed SWR cache keeps recent issues readable when upstream is slow or rate-limited, and cuts repeated requests.
- **No API key, local-first** — Anonymous read-only upstream calls go through the shared local daemon — no account, no key, and all state stays on your machine.
- **Bilingual 9-tab workbench** — Featured, Hot, Daily, Perks, Favorites, Leaderboard, Deals, Reset Calendar and Integrations — with instant EN / 中文 switching.

## Tools & UI

Tool profile: core profile exposes 5 token-lean tools; the `full` profile adds daily, weekly and monthly digests (8 tools total).

### Core tools (default `core` profile)

| Tool | What it does |
| --- | --- |
| `aihot_latest` | Latest AI news for a 24h or 7d window, optional category filter, up to 30 items. |
| `aihot_search` | Keyword search across recent AI news (7d window by default). |
| `aihot_hot` | Current hot topics list. |
| `aihot_story` | Timeline of a story (`publicId`) with related coverage. |
| `aihot_resets` | Model quota reset calendar for `codex`, `antigravity`, `claude` or `grok-bot`. |

### Additional tools (enable with `full` profile)

| Tool | What it does |
| --- | --- |
| `aihot_daily` | Daily digest for a date (`YYYY-MM-DD`; latest issue when omitted). |
| `aihot_weekly` | Weekly digest for an ISO week (latest issue when omitted). |
| `aihot_monthly` | Monthly digest for a month (`YYYY-MM`; latest issue when omitted). |

Workbench tabs (9): Featured · Hot · Daily · Perks · Favorites · Leaderboard · Deals · Reset Calendar · Integrations. In-host side panel: `ui://dsh-agent-pack/aihot` (Antigravity `aux_pane`, ZCode UI Plugins, Codex Desktop). 12 HTTP routes.

## Quick Start

1. **Install and connect** — Add the marketplace in Claude Code, Codex, ZCode or Antigravity (see Installation below), or start the standalone server:

   ```bash
   npx -y @hongmaple0820/dsh-aihot --profile=core
   ```

2. **Open the visual workbench** — Start the shared daemon and open the AIHot panel in your browser:

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=aihot
   ```

3. **Ask your agent** — Try these prompts in plain language:

   - `Show today's top AI news and model reset schedule.`
   - `Search AI news about open-weight models from the last 7 days.`
   - `Give me the latest weekly AI digest and list this month's free token offers.`

4. **Switch to the full toolset when needed** — The default `core` profile exposes 5 tools to save context. Enable the remaining digests at runtime:

   ```bash
   agent_pack_toggle_plugin { "pluginId": "aihot", "toolProfile": "full" }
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
claude plugin install dsh-aihot@dsh-plugin-pack
```

### 2. Codex

Add the marketplace, then enable **dsh-aihot** from the plugin picker:

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

Import `hongmaple0820/dsh-plugin-pack` (or this `plugins/dsh-aihot` folder) and enable **AIHot News Radar** — the bundle ships `.antigravity-plugin/plugin.json`, `mcp_config.json` and the MCP Apps panel.

### 4. ZCode

Open **Settings → Plugins → Add marketplace**, enter `hongmaple0820/dsh-plugin-pack`, then enable **AIHot News Radar**.

### 5. One-click multi-host (recommended)

Preview the exact host config files first, then apply. From a local clone use `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` which installs repository-first; pass `--mode=portable` to force `npx`.

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-aihot --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-aihot
```

### 6. Standalone CLI / MCP stdio

Run the plugin directly as an MCP stdio server, or open its visual workbench:

```bash
npx -y @hongmaple0820/dsh-aihot --profile=core
npx -y @hongmaple0820/dsh-aihot open
```

> Native DSH plugin: install `@hongmaple0820/dsh-aihot` and enable it in your profile's `cordis.patch.yml`, or let `connect dsh --bundle=dsh-aihot` maintain it for you.

## Configuration & Data

| Setting | Default | Notes |
| --- | --- | --- |
| `timeoutMs` | `8000` | Upstream request timeout in milliseconds. |
| `cacheTtlMs` | `120000` | In-process response cache TTL; 60–300 s is recommended. |
| `lang` preference | `localStorage['dsh.aihot.lang']` | Manual UI language choice; otherwise follows the host `<html lang>`. |
| Data directory | `~/.dsh-agent-pack/data/plugins/aihot/` | Local cache and state owned by the shared daemon. |

```yaml
- insert:
    - id: dsh-aihot
      name: '@hongmaple0820/dsh-aihot'
      config:
        timeoutMs: 8000
        cacheTtlMs: 120000
```

## Verification & Troubleshooting

Health checks:

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=aihot
```

- **Empty or slow results** — upstream may be rate-limiting; recent data is served from the SWR cache. Raise `timeoutMs` or retry later.
- **Panel does not open** — check the shared daemon with `npx -y @hongmaple0820/dsh-agent-pack status` and `npx -y @hongmaple0820/dsh-agent-pack doctor`.
- **Language does not switch** — click `EN / 中文` in the panel header; the choice is stored per plugin in `localStorage`.

## Internationalization

The plugin ships complete `zh` / `en` UI dictionaries (`locale/zh.json`, `locale/en.json`), follows the host `<html lang>` through a `MutationObserver`, remembers manual choices in `localStorage['dsh.aihot.lang']` and exposes an instant `EN / 中文` switch in the panel header. This platform guide is available in **English** and **[简体中文](README.zh-CN.md)**.

## ⭐ Star this project

**Star:** If dsh-aihot saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using dsh-aihot — every Star, issue and idea counts.

## Community

- **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) — published artifacts are free to use, including commercial use; commercial use of the source code requires a paid license.
- **Knowledge base:** [Live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **Source & feedback:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **Commercial licensing:** 2496155694@qq.com
- **Sponsor:** WeChat Pay / Alipay QR codes are available in the Community section of the [website](https://hongmaple0820.github.io/dsh-plugin-pack/).
- **More products:** <https://scale-os.hongmaple.top/>
- **Community:** WeChat `mapleCx330` · QQ `2496155694` · QQ Group `628043364` (technical exchange only) · X [@hongmaple0820](https://x.com/hongmaple0820) · Bilibili <https://space.bilibili.com/435181713> · WeChat Official Account 「鸿枫技术栈」

![WeChat Official Account 「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
