# DSH Multi-Agent Plugin Pack

> One install gives DeepSeek Harness four pairs of eyes: news, remote ops, WeChat MP and CI/CD.

**Author：** 鸿枫 / hongmaple · [https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/) · 2496155694@qq.com

[English](LISTING.en.md) · [Docs](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Tutorials](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/docs/TUTORIALS.md) · [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack)

[![License](https://img.shields.io/badge/License-DSH_Plugin_Pack_%E7%A4%BE%E5%8C%BA%E8%AE%B8%E5%8F%AF%E5%8D%8F%E8%AE%AE_v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)
[![i18n](https://img.shields.io/badge/i18n-zh_%7C_en-0ea5e9.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D_22-339933.svg)](https://nodejs.org/)
[![Star](https://img.shields.io/badge/GitHub_Star-dsh--plugin--pack-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers)

## What it is

DSH Plugin Pack is a ready-to-use extension suite for DeepSeek Harness (DSH): four single plugins (AIHot news, Remote SSH/noVNC, WeChat MP radar, local-first CI/CD) plus one all-in-one runtime, all sharing a single local daemon and Web workbench. Zero extra third-party runtime dependencies, published under the npm scope @hongmaple0820/dsh-*, with full zh/en bilingual support. Track AI news, operate remote servers, subscribe to WeChat articles or run local-first delivery — all from your agent in plain language.

## Why use it

- Four single plugins plus one all-in-one bundle — install what you need
- One shared local daemon and Web workbench; MCP and native plugin channels
- Complete zh/en internationalization with hot language switching
- Zero extra third-party runtime dependencies; released artifacts free for commercial use
- One-click access from 14 major agent hosts (Claude Code, Codex, Cursor, Antigravity, WorkBuddy, and more)

## Screenshots

<p align="center"><img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png" alt="DSH WeChat MP radar workbench" width="720"/></p>

<sub>DSH WeChat MP radar workbench</sub>

<p align="center"><img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/install-flow.svg" alt="Install and onboarding flow" width="720"/></p>

<sub>Install and onboarding flow</sub>

## Plugins

### AIHot News Radar `dsh-aihot`

> Latest, trending, deep-dive and digest reports — the whole AI scene in one place.

AIHot aggregates the latest and trending AI news, curated deep-dives, weekly and monthly digests, with in-place full-text reading and disk-level SWR resilience caching. It also ships a free-token offer book and a model reset calendar with leaderboards. Ask your agent 'what's hot in AI today' and you're done.

- **Features**：Latest / hot / topic / deep-dive news and digests · In-place full-text reading with SWR resilient cache · Free-token offers and model reset calendar
- **Scale**：8 tools · 12 routes
- **Category**：Productivity
- **npm**：`@hongmaple0820/dsh-aihot` · [README](../packages/dsh-aihot/README.md)

### Remote SSH, SFTP & noVNC `dsh-remote`

> SSH, SFTP, tunnels and desktop — manage remote machines from one agent.

Remote brings ops into your agent: SSH execution and 10-host parallel inspection, ~/.ssh/config import, SFTP browsing and inline editing, 8KB chunked transfer, local port forwarding, WebSocket multi-tab PTY terminals and a client-free noVNC desktop. 'Check the load on that server' becomes a single sentence.

- **Features**：SSH execution and cluster parallel inspection · SFTP browsing, inline editing and chunked transfer · Multi-tab PTY and client-free noVNC desktop
- **Scale**：17 tools · 36 routes
- **Category**：Developer Tools
- **npm**：`@hongmaple0820/dsh-remote` · [README](../packages/dsh-remote/README.md)

<img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png" alt="Remote workbench preview" width="360"/>

### WeChat MP Tracker & Hot Radar `dsh-wxmp`

> Login-free album subscriptions, hot article discovery and daily briefings in one place.

WeChat MP tracks WeChat Official Account articles: login-free album subscriptions, hot article discovery, full-text Markdown parsing with seven export formats, plus RSS 2.0 and Webhook push. Want a daily briefing of great articles in your field? Let it handle that.

- **Features**：Login-free album subscriptions and hot article discovery · Full-text Markdown parsing and seven export formats · RSS 2.0 and Webhook push
- **Scale**：21 tools · 32 routes
- **Category**：Productivity
- **npm**：`@hongmaple0820/dsh-wxmp` · [README](../packages/dsh-wxmp/README.md)

<img src="https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png" alt="WeChat MP hot-article panel" width="360"/>

### Local-First CI/CD Pipelines `dsh-cicd`

> Write pipe.yml to run local pipelines — with approvals, rollback and audit built in.

A local-first, lightweight CI/CD: pipe.yml orchestration with three-pane live preview, local/cloud Runner v2 builds, a CAS artifact store, five release strategies, one-click rollback, and RBAC with tamper-proof hash-chain audit. Built for small teams and personal projects that don't want to be locked into heavy CI.

- **Features**：pipe.yml orchestration and three-pane live preview · CAS artifact store and five release strategies · One-click rollback with RBAC hash-chain audit
- **Scale**：37 tools · 50 routes
- **Category**：Developer Tools
- **npm**：`@hongmaple0820/dsh-cicd` · [README](../packages/dsh-cicd/README.md)

### DSH Agent Pack (All-in-One) `dsh-pack-all`

> One resident daemon wiring four plugins and 14 hosts together.

The all-in-one bundle wraps all four plugins into a unified runtime and visual workbench: a single resident daemon plus MCP Hub (Streamable HTTP, live SSE, self-healing stdio bridge, plugin circuit breaker), one-click access to 14 hosts, a doctor self-healing check and an offline Web workbench. Mount once and serve Claude Code, Codex, ZCode, Antigravity, DSH, WorkBuddy, Cursor, Windsurf and more.

- **Features**：Single daemon and MCP Hub with four transport channels · One-click access to 14 major hosts · Doctor self-healing checks and an offline Web workbench
- **Scale**：Runtime · 4 meta tools · Web workbench
- **Category**：Developer Tools
- **npm**：`@hongmaple0820/dsh-agent-pack` · [README](../packages/dsh-agent-pack/README.md)

## Quick start

1. Requirements：Node.js >= 22 / DeepSeek Harness (DSH) 或兼容宿主 / a compatible host
2. Install：`npm i @hongmaple0820/dsh-aihot` (or install individual plugins)
3. Follow the [tutorials](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/docs/TUTORIALS.md) to wire up your agent host.

## Community

- **License**：[DSH Plugin Pack 社区许可协议 v2.0（制品免费·含商用）](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)
- **Docs**：[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)
- **Issues**：[https://github.com/hongmaple0820/dsh-plugin-pack/issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues)
- **WeChat Official**：鸿枫技术栈 · **WeChat**：mapleCx330 · **QQ**：2496155694（Group 628043364，tech talks only）
- **Bilibili**：https://space.bilibili.com/435181713 · **X**：https://x.com/hongmaple0820

> ⭐ **If these plugins saved you time, a Star ⭐ on the repo is the biggest motivation to keep maintaining them.**

> [⭐ Star dsh-plugin-pack on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers)

### Why it's worth a Star

- **Help more developers find it** — GitHub search and recommendations weigh Stars, so one click makes it easier for the next developer who needs it to discover it
- **Tell the author it's worth continuing** — a Star is the clearest signal that it's useful, and new work follows real demand (the [Roadmap](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/ROADMAP.md) is public)
- **Free, and it unlocks nothing** — starring costs nothing and unlocks nothing

### Three things to do after starring

- **Follow new releases** — choose **Watch → Custom → Releases only** on the repo, or bookmark [CHANGELOG.md](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **Get involved** — filter [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) for `good first issue`, or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you need
- **Pass it on** — send the [docs site](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat, or check the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) for the [voluntary sponsor options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) (always optional, never unlocks features)
