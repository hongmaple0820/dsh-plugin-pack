# DSH Agent Pack (All-in-One) (`dsh-pack-all` v0.4.1)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-0.4.1-7c3aed.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#internationalization) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#tools--ui)

**One local daemon, four plugins and 14 agent hosts — shared state, MCP Hub, MCP Apps panels and a visual Web Workbench.**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [Live Docs Website](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Docs](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-agent-pack) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-agent-pack) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star](https://github.com/hongmaple0820/dsh-plugin-pack)

> **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **Upstream:** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) (published artifacts free, including commercial use; commercial source licensing requires a paid license) · **Commercial licensing:** 2496155694@qq.com
> **Website / Docs:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **Issues:** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ Star dsh-pack-all if it saves you time** — [one click on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) helps more developers find it and shows us what to keep building. Free, and nothing is locked behind it.

![DSH Agent Pack (All-in-One) interface preview](assets/preview-en.svg)

*Interface preview illustration — the live panel follows your host theme and language.*

## What it does

**@hongmaple0820/dsh-agent-pack** is the all-in-one bundle: it wraps **AIHot News Radar**, **Remote SSH, SFTP & noVNC**, **WeChat MP Radar** and **Local-First CI/CD** into one runtime. Install it once to serve **Claude Code, Codex, ZCode, Antigravity, DSH, Magpie, Orca and OpenCode** as native plugins, plus **WorkBuddy, Claude Desktop, Cursor, Windsurf, Gemini CLI and Cline** as MCP connectors — all sharing a single local daemon, data store and Web Workbench.

- **One daemon, shared state** — Every plugin shares one local daemon (`127.0.0.1:47320`) and data directory — no SQLite lock contention, no duplicate SSH/noVNC pools, no competing WeChat pollers.
- **MCP Hub for every host** — Streamable HTTP MCP endpoint, SSE live refresh, self-healing stdio bridge and per-plugin circuit breakers.
- **Bespoke MCP Apps panels** — Dedicated interactive views at `ui://dsh-agent-pack/{aihot,remote,wxmp,cicd}` for Antigravity `aux_pane`, ZCode UI Plugins and Codex Desktop.
- **14-host one-click setup** — 8 native plugin platforms (Claude Code, Codex, ZCode, Antigravity, DSH, Magpie, Orca, OpenCode) plus 6 MCP connector hosts (WorkBuddy, Claude Desktop, Cursor, Windsurf, Gemini CLI, Cline), local-first with atomic config backups.
- **Plugin Store & safe lifecycle** — Install, update, rollback and uninstall plugins with per-host config backups; uninstall preserves personal data unless you explicitly purge it.
- **Doctor & offline bundles** — `doctor` checks Node, permissions, stale locks, port contention and registry reachability; checksum-verified offline bundles cover air-gapped installs.
- **Token-lean by default** — The `core` profile exposes 24 core plugin tools plus 4 meta tools (28 total) instead of all 83; switch any plugin to `full` or `workbench-only` at runtime.

## Tools & UI

Tool profile: core profile exposes 24 plugin core tools + 4 meta tools; full profile unlocks all 83 plugin tools. Meta tools are always available.

| Bundle in this pack | Surface | What you get |
| --- | --- | --- |
| AIHot News Radar | 8 tools (5 core) · 12 routes · 9 tabs | AI news, digests, free-token offers and model reset calendars |
| Remote SSH, SFTP & noVNC | 17 tools (8 core) · 36 routes | SSH / SFTP workbench, 10-host cluster exec, tunnels, PTY and noVNC desktop |
| WeChat MP Radar | 21 tools (5 core) · 32 routes · 5 tabs | Login-free album subscriptions, 11-source hot radar, briefings, exports and webhooks |
| Local-First CI/CD | 37 tools (6 core) · 50 routes | pipe.yml pipelines, remote Runner v2, five release strategies, rollback, RBAC and audit |

### Core tools (default `core` profile)

| Tool | What it does |
| --- | --- |
| `agent_pack_status` | Inspect daemon status, workbench URL, enabled plugins, tool profiles and health. |
| `agent_pack_toggle_plugin` | Enable or disable a plugin, or switch its `toolProfile` (`core` | `full` | `workbench-only`). |
| `agent_pack_open_panel` | Mint a one-time authenticated URL for a Workbench panel (`plugins`, `remote`, `aihot`, `wxmp`, `cicd`). |
| `agent_pack_check_updates` | Check installed plugins for available updates. |

Workbench: one authenticated local Web UI at `http://127.0.0.1:47320` hosting the Plugin Store, host manager, doctor and all four plugin panels. MCP Apps surfaces: `ui://dsh-agent-pack/aihot`, `remote`, `wxmp`, `cicd`.

## Quick Start

1. **Start the shared daemon** — Launch the daemon and open the Web Workbench, or inspect status first:

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack start --open
   ```

2. **Connect your agent hosts** — Preview the exact config files first, then connect every detected host (or pass explicit host ids such as `claude-code,codex,zcode,antigravity,dsh,workbuddy`):

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
   npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all
   ```

3. **Use any plugin from the same daemon** — Ask your agent across plugins — the shared daemon keeps state consistent:

   - `Check DSH Agent Pack status and list available plugins.`
   - `Show today's AI news, then check the load on my servers.`
   - `Generate today's WeChat briefing and list my CI/CD projects.`

4. **Open a specific panel when you need visuals** — Mint a one-time authenticated link to a panel:

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=remote
   ```

5. **Keep everything healthy** — Run diagnostics, check for updates and apply them:

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack doctor --fix
   npx -y @hongmaple0820/dsh-agent-pack check-updates
   npx -y @hongmaple0820/dsh-agent-pack update --all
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
claude plugin install dsh-pack-all@dsh-plugin-pack
```

### 2. Codex

Add the marketplace, then enable **dsh-pack-all** from the plugin picker:

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

Import `hongmaple0820/dsh-plugin-pack` (or this `plugins/dsh-pack-all` folder) and enable **DSH Agent Pack (All-in-One)** — the bundle ships `.antigravity-plugin/plugin.json`, `mcp_config.json` and the MCP Apps panel.

### 4. ZCode

Open **Settings → Plugins → Add marketplace**, enter `hongmaple0820/dsh-plugin-pack`, then enable **DSH Agent Pack (All-in-One)**.

### 5. One-click multi-host (recommended)

Preview the exact host config files first, then apply. From a local clone use `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` which installs repository-first; pass `--mode=portable` to force `npx`.

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all
```

```bash
npm install -g @hongmaple0820/dsh-agent-pack@0.4.1
dsh-agent-pack start --open
```

### 6. Standalone CLI / MCP stdio

Run the plugin directly as an MCP stdio server, or open its visual workbench:

```bash
npx -y -p @hongmaple0820/dsh-agent-pack dsh-agent-pack-mcp --profile=core --bootstrap
npx -y @hongmaple0820/dsh-agent-pack open --panel=plugins
```

> Native DSH plugin: install `@hongmaple0820/dsh-agent-pack` and enable it in your profile's `cordis.patch.yml`, or let `connect dsh --bundle=dsh-pack-all` maintain it for you.

## Configuration & Data

| Setting | Default | Notes |
| --- | --- | --- |
| Home directory | `~/.dsh-agent-pack` (`DSH_AGENT_PACK_HOME`) | Daemon state, plugin data, locks and configs; preserved on uninstall. |
| Daemon port | `47320` (`--port=`) | Listens on `127.0.0.1` only; panel URLs are one-time authenticated. |
| Tool profiles | `core` | Default 24 + 4 meta tools; switch to `full` (83 tools) or `workbench-only` per plugin. |
| Host configs | `~/.claude`, `~/.codex`, `~/.zcode`, `~/.gemini/antigravity`, `~/.dsh`, `~/.workbuddy/mcp.json`… | Atomic writes with automatic backups before changes. |
| Offline install | `npm run pack:offline` | Checksum-verified air-gapped bundles with a setup wizard. |
| Language | `EN / 中文` toggle + `<html lang>` | Workbench follows the host language and remembers manual switches. |

```yaml
# Usually not needed — defaults are portable
dsh-agent-pack connect auto --bundle=dsh-pack-all
# Force npx bundles instead of local repository paths
dsh-agent-pack connect auto --bundle=dsh-pack-all --mode=portable
# Interactive wizard: hosts -> bundle -> mode -> open workbench
dsh-agent-pack setup
```

## Verification & Troubleshooting

Health checks:

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=plugins
```

- **Port occupied** — `npx -y @hongmaple0820/dsh-agent-pack stop`, then start again; `doctor` also reports occupancy.
- **A host was not detected** — run `npx -y @hongmaple0820/dsh-agent-pack platform-status` and connect it explicitly, e.g. `connect workbuddy --bundle=dsh-pack-all`.
- **Update fails or you are offline** — run `npx -y @hongmaple0820/dsh-agent-pack doctor --offline` and install from the offline bundle.
- **Data concerns** — uninstall keeps personal data by default; `--purge-data` requires explicit confirmation.
- **Repair drifted host configs** — `npx -y @hongmaple0820/dsh-agent-pack doctor --fix` repairs permissions, stale locks, port conflicts and host backups.

## Internationalization

The plugin ships complete `zh` / `en` UI dictionaries (`locale/zh.json`, `locale/en.json`), follows the host `<html lang>` through a `MutationObserver`, remembers manual choices in `localStorage['dsh-agent-pack.workbench.lang']` and exposes an instant `EN / 中文` switch in the panel header. This platform guide is available in **English** and **[简体中文](README.zh-CN.md)**.

## ⭐ Star this project

**Star:** If dsh-pack-all saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using dsh-pack-all — every Star, issue and idea counts.

## Community

- **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) — published artifacts are free to use, including commercial use; commercial use of the source code requires a paid license.
- **Knowledge base:** [Live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **Source & feedback:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **Commercial licensing:** 2496155694@qq.com
- **Sponsor:** WeChat Pay / Alipay QR codes are available in the Community section of the [website](https://hongmaple0820.github.io/dsh-plugin-pack/).
- **More products:** <https://scale-os.hongmaple.top/>
- **Community:** WeChat `mapleCx330` · QQ `2496155694` · QQ Group `628043364` (technical exchange only) · X [@hongmaple0820](https://x.com/hongmaple0820) · Bilibili <https://space.bilibili.com/435181713> · WeChat Official Account 「鸿枫技术栈」

![WeChat Official Account 「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
