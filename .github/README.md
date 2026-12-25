# DSH Plugin Pack (`v1.0.0`)

> **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **Upstream:** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **License:** [DSH Plugin Pack Community License v2.0](../LICENSE) (published artifacts free, including commercial use; commercial use of the source code requires a paid license)
> **Website / Docs:** <https://dsh.hongmaple.top/> (Cloudflare main site) · **Mirror:** <https://hongmaple0820.github.io/dsh-plugin-pack/> (GitHub Pages) · **Issues:** <https://github.com/hongmaple0820/dsh-plugin-pack/issues> · **Commercial licensing:** 2496155694@qq.com

**[English](README.md) · [简体中文](README.zh-CN.md)** · **[Live Docs Website](https://dsh.hongmaple.top/)** · **[Mirror](https://hongmaple0820.github.io/dsh-plugin-pack/)** · **[Tutorials](../docs/TUTORIALS.md)** · **[FAQ](../docs/FAQ.md)** · **[Changelog](../CHANGELOG.md)** · **[Roadmap](../ROADMAP.md)** · **[Contributing](../CONTRIBUTING.md)**

[![License](https://img.shields.io/badge/License-Community%20v2.0%20(Artifacts%20free)-10b981.svg)](../LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![i18n](https://img.shields.io/badge/i18n-en%20%7C%20zh-0ea5e9.svg)](#4-unified-internationalization-en--zh)
[![Docs Site](https://img.shields.io/badge/Website-Cloudflare%20Pages-6366f1.svg)](https://dsh.hongmaple.top/)
[![Mirror](https://img.shields.io/badge/Mirror-GitHub%20Pages-181717.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-f59e0b.svg)](../CONTRIBUTING.md)
[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers)
[![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://dsh.hongmaple.top/#community)

> **⭐ If DSH Plugin Pack saves you time, please Star the repo — [one click on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack/stargazers) helps more developers find it and is the author's biggest motivation to keep maintaining it.**
>
> **Why it's worth a Star:** ① **Help more developers find it** — GitHub search and recommendations weigh Stars, so one click makes it easier for the next developer who needs it to discover it; ② **Tell the author it's worth continuing** — a Star is the clearest signal that it's useful, and new work follows real demand (the [Roadmap](../ROADMAP.md) is public); ③ **Free, and it unlocks nothing** — starring costs nothing and unlocks nothing; it's simply a nod that the project is worth keeping alive.
>
> **Three things to do after starring:** choose **Watch → Custom → Releases only** on the repo to follow new releases (or bookmark [CHANGELOG.md](../CHANGELOG.md)) · pick a `good first issue` in [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you need · pass the [docs site](https://dsh.hongmaple.top/) on to a teammate or your group chat, or check the [community section](https://dsh.hongmaple.top/#community) for the [voluntary sponsor options](https://dsh.hongmaple.top/#sponsor) (always optional, never unlocks features).

Six production-ready, zero-dependency native plugin bundles for **DeepSeek Harness (DSH)** published on npm under **`@hongmaple0820/dsh-*`**, with built-in **bilingual (`en` / `zh`) internationalization** and a zero-build static documentation site on two interchangeable entries: the Cloudflare main site at [https://dsh.hongmaple.top/](https://dsh.hongmaple.top/) and the GitHub Pages mirror at [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/). Both serve the same `docs/` sources — if one host is unreachable, switch to the other.

---

## 1. Plugin Catalog

| Package (npm) | Version | Core Capabilities | Surface | i18n & Locales | Docs |
|---|---|---|---|---|---|
| [`@hongmaple0820/dsh-wxmp`](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) | `v1.1.1` | WeChat Official Account Radar: login-free album subscriptions, WeRead fallback, hot rankings, full-article extraction, 7 export formats, RSS 2.0 & webhooks (standalone `npx` multi-agent ready) | 21 tools · 32 routes | `dsh.wxmp.lang` · [en](../packages/dsh-wxmp/locale/en.json) / [zh](../packages/dsh-wxmp/locale/zh.json) | [README](../packages/dsh-wxmp/README.md) |
| [`@hongmaple0820/dsh-remote`](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) | `v2.10.0` | Remote Ops Workbench: SSH exec, 10-host cluster exec, `~/.ssh/config` import, SFTP browser/editor, 8KB chunked transfer, local tunnels, WebSocket/multi-tab PTY, clientless browser noVNC desktop, RDP/VNC launcher (standalone `npx` multi-agent ready) | 17 tools · 36 routes | `dsh.remote.lang` · [en](../packages/dsh-remote/locale/en.json) / [zh](../packages/dsh-remote/locale/zh.json) | [README](../packages/dsh-remote/README.md) |
| [`@hongmaple0820/dsh-cicd`](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) | `v3.1.1` | Local-First Lightweight CI/CD: `pipe.yml` DAG & 3-column live preview, local/cloud Runner v2, CAS artifact & read-only package registries, 5 deploy strategies, rollback, RBAC & hash-chained audit (standalone `npx` multi-agent ready) | 37 tools · 50 routes | `dsh.cicd.lang` · [en](../packages/dsh-cicd/locale/en.json) / [zh](../packages/dsh-cicd/locale/zh.json) | [README](../packages/dsh-cicd/README.md) |
| [`@hongmaple0820/dsh-aihot`](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) | `v2.3.0` | AIHot News & Model Tracker: daily AI feed, hot topics, weekly/monthly digests, inline reader, disk-backed SWR cache, free-token directory, model quota reset calendars & leaderboards (standalone `npx` multi-agent ready) | 8 tools · 12 routes | `dsh.aihot.lang` · [en](../packages/dsh-aihot/locale/en.json) / [zh](../packages/dsh-aihot/locale/zh.json) | [README](../packages/dsh-aihot/README.md) |
| [`@hongmaple0820/dsh-sidebar-layout`](https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout) | `v2.1.0` | Sidebar mission control & session radar: split-drag resizing, panel pin/hide, unread/archive/workspace filters, date & workspace grouping with real dates, composer-safe alert pill with instant approval & quick reply | Client overlay | Auto `<html lang>` (`MutationObserver`) · [en](../packages/dsh-sidebar-layout/locale/en.json) / [zh](../packages/dsh-sidebar-layout/locale/zh.json) | [README](../packages/dsh-sidebar-layout/README.md) |
| [`@hongmaple0820/dsh-user-data-backup`](https://www.npmjs.com/package/@hongmaple0820/dsh-user-data-backup) | `v1.0.0` | User Data Backup & Cloud Sync: verified profile snapshots, automatic credential redaction, SHA-256 verification, scheduled WebDAV / S3 / GitHub sync & safe one-use restore | 2 tools · Settings UI | `ctx.locale` / Settings toggle · [en](../packages/dsh-user-data-backup/locale/en.json) / [zh](../packages/dsh-user-data-backup/locale/zh.json) | [README](../packages/dsh-user-data-backup/README.md) |
| [`@hongmaple0820/dsh-agent-pack`](https://www.npmjs.com/package/@hongmaple0820/dsh-agent-pack) | `v0.3.0` | **Multi-Agent Universal Runtime & Visual Workbench**: single local daemon, MCP Hub (Streamable HTTP + SSE live push + self-healing stdio bridge + circuit breaker), 14-host 1-click setup (8 native plugin platforms + 6 MCP connectors, local-first), `doctor` diagnostics & offline Web Workbench for **Claude Code, Codex, ZCode, Antigravity, DSH** & **WorkBuddy, Cursor, Windsurf** | Runtime · 4 meta tools · Web UI | `EN / 中文` toggle + `<html lang>` sync | [README](../packages/dsh-agent-pack/README.md) |

---

## 2. Installation & Quick Start

> **Requirements**: Node.js `>= 22`, DeepSeek Harness (DSH).

### Option A: Install from npm (Recommended)

```bash
npm install \
  @hongmaple0820/dsh-wxmp@1.1.1 \
  @hongmaple0820/dsh-remote@2.10.0 \
  @hongmaple0820/dsh-cicd@3.1.1 \
  @hongmaple0820/dsh-aihot@2.3.0 \
  @hongmaple0820/dsh-sidebar-layout@2.1.0 \
  @hongmaple0820/dsh-user-data-backup@1.0.0
```

Enable them in your DSH profile's `cordis.patch.yml` (then restart DSH):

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

### Option B: Load from Local Source (Development / PRs)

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

### Option C: Multi-Agent Setup (5 Native Plugin Platforms + WorkBuddy MCP, Local-First)

No prior DSH installation required! Install natively across **5 plugin platforms** (**Claude Code, Codex, ZCode, Antigravity, DSH** — supporting both single plugins `dsh-aihot / dsh-remote / dsh-wxmp / dsh-cicd` and the all-in-one bundle `dsh-pack-all`) plus **WorkBuddy** and 6 other MCP connector hosts (with automatic config backups and atomic writes). Running `connect` from a local clone **prioritizes local/repository directory installation by default** (pass `--mode=portable` to switch to `npx`):

```bash
# 0. Local / repository-first 1-click install (5 native plugin platforms + WorkBuddy MCP; preview with --dry-run first)
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all --dry-run
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all
# Or install a single plugin bundle (dsh-aihot | dsh-remote | dsh-wxmp | dsh-cicd)
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-remote
```

The repository root also ships portable native marketplace manifests (`.claude-plugin/marketplace.json`, `.agents/plugins/marketplace.json`, `.antigravity-plugin/marketplace.json`, `marketplace.json`) and 5 universal plugin bundles under `plugins/` with embedded **MCP Apps (`ui://`)** panels and a shared local Web Workbench:

```bash
# 1. Claude Code native marketplace
claude plugin marketplace add hongmaple0820/dsh-plugin-pack
claude plugin install dsh-pack-all@dsh-plugin-pack
# Or single plugins: dsh-aihot | dsh-remote | dsh-wxmp | dsh-cicd

# 2. Codex native marketplace (.agents/plugins/marketplace.json)
codex plugin marketplace add hongmaple0820/dsh-plugin-pack

# 3. Antigravity (agy): import this repo or plugins/<name> (.antigravity-plugin/plugin.json + mcp_config.json + aux_pane UI)
# 4. ZCode: Settings -> Plugins -> Add marketplace (root marketplace.json + .zcode-plugin/plugin.json)
# 5. DSH: managed native entries in ~/.dsh/cordis.patch.yml + ~/.dsh/local-bundles/
# 6. WorkBuddy: stdio MCP connector in ~/.workbuddy/mcp.json (local-first or --mode=portable)
```

You can also run any single plugin directly via **`npx`** or install the unified runtime globally — all invocations automatically share one local daemon, SQLite store, and visual Web Workbench:

```bash
# Single-plugin out-of-the-box MCP server
npx -y @hongmaple0820/dsh-remote
npx -y @hongmaple0820/dsh-aihot

# Open the full interactive visual Workbench directly for any plugin
npx -y @hongmaple0820/dsh-remote open
npx -y @hongmaple0820/dsh-aihot open

# Or install the unified runtime (Plugin Store, auto-update, 14-host setup, doctor)
npm install -g @hongmaple0820/dsh-agent-pack@0.3.0
dsh-agent-pack start --open
```

See [`packages/dsh-agent-pack/README.md`](../packages/dsh-agent-pack/README.md) and [`docs/proposals/multi-agent-platform.md`](../docs/proposals/multi-agent-platform.md) for details.

The Workbench ships a **boot sequence (5.2s, skippable via the Skip button or `Esc`)** and **skeleton transitions**: the static first paint renders before React loads, every plugin panel fades in through a skeleton screen, a completed boot is remembered so repeat visits never wait again, and it honours the system `prefers-reduced-motion` setting.

---

## 3. Static Documentation Website

- **Live Website (Cloudflare Pages, custom domain)**: [https://dsh.hongmaple.top/](https://dsh.hongmaple.top/)
- **Mirror (GitHub Pages)**: [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)
- **Dual-host note**: both entries are published from the same `docs/` sources. The site footer lists both so users can switch if one host is down; see [`docs/RELEASE.md`](../docs/RELEASE.md) section 11 for deployment and domain details.
- **Source**: [`docs/index.html`](../docs/index.html) / [`docs/site.css`](../docs/site.css) / [`docs/site.js`](../docs/site.js) (zero build step, English-default with live `中文 / EN` toggle, Dark/Light themes, interactive `cordis.patch.yml` & `npm install` config builder, and in-page plugin documentation drawer).
- **Roadmap**: [Website #roadmap](https://dsh.hongmaple.top/#roadmap) · [`ROADMAP.md`](../ROADMAP.md)
- **Changelog**: [Website #changelog](https://dsh.hongmaple.top/#changelog) · [`CHANGELOG.md`](../CHANGELOG.md)
- **Site search**: the header button or `Ctrl` / `⌘ + K` opens a command palette (`↑` `↓` to move, `Enter` to open, `Esc` to close) that searches doc bodies, plugins, sections, tutorials, FAQ, roadmap, changelog and the sponsor page at once; doc hits jump straight to the matching section. The index is generated at build time by [`scripts/docs-pages.mjs`](../scripts/docs-pages.mjs) into `docs/search-index.js` and only loads the first time search opens.
- **Data source**: versions, roadmap and changelog entries live in [`docs/releases.js`](../docs/releases.js); the current version binds to `package.json` via `[data-version]`.
- **Tutorials**: [Website #tutorials](https://dsh.hongmaple.top/#tutorials) · [`docs/TUTORIALS.md`](../docs/TUTORIALS.md) (5-minute start / 14 hosts / lifecycle / doctor & offline).
- **FAQ**: [Website #faq](https://dsh.hongmaple.top/#faq) · [`docs/FAQ.md`](../docs/FAQ.md) (license, Node versions, updates, uninstall safety, offline use).
- **Local Preview**: open `docs/index.html` directly or run `npx serve docs`.

---

## 4. Unified Internationalization (`en` / `zh`)

- **Zero external i18n dependencies**: Every bundle ships official `locale/en.json`, `locale/zh.json`, and in-plugin bilingual dictionaries.
- **Host sync + manual override**: Watches `document.documentElement[lang]` via `MutationObserver`, with topbar `EN / 中文` switchers on full-page plugins and Settings toggle on backup.
- **Platform-aware docs**: GitHub renders `.github/README.md` (English default); Gitee and domestic Git mirrors render root `README.md` (Simplified Chinese default), with one-click switching between languages on both.

---

## 5. Verification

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

### One-command release

```powershell
.\release.ps1                 # default: publish to npm + push main & tag (GitHub offline Release)
.\release.ps1 -Mode verify    # read-only: compare local versions against npmjs (no publish, no git)
.\release.ps1 -Mode npm-only -Packages dsh-sidebar-layout   # publish a single package to npm
```

Or just double-click `release.cmd`. The script opens the npm browser authorization page for you — you only click **Authorize**. Full mode table, authorization notes, post-release checks and troubleshooting: [docs/RELEASE.md](../docs/RELEASE.md).

---

## 6. Contributing

Bug fixes, translations, documentation improvements, and new DSH plugins are warmly welcome! Please read [CONTRIBUTING.md](../CONTRIBUTING.md) ([简体中文贡献指南](../CONTRIBUTING.zh-CN.md)) and submit a [Pull Request](https://github.com/hongmaple0820/dsh-plugin-pack/pulls).

---

## 7. License

This project is licensed under the **[DSH Plugin Pack Community License v2.0](../LICENSE)**. In one sentence: **using what we publish is free; changing our source code to make money is what requires a paid license.**

### ✅ Free — using the artifacts, no license needed

The npm packages (`@hongmaple0820/dsh-*`), GitHub Release bundles, plugin bundles and the static docs website — **use them for anything, free**, including:

- **Internal use by any company** — development and production, any scale, any number of seats or machines, no application required;
- **Deployment as part of your own commercial product or service** — sold, subscribed, metered, ad-supported or given away; the artifact is just a dependency, your product remains entirely yours;
- **Delivery of paid client projects, consulting and contract work** — you may install and configure these plugins for a paying client and charge for that work;
- **Paid training, courses and support** (provided you do not misrepresent yourself as the author or an official channel);
- **Personal, teaching, research and nonprofit use**.

No copyleft, no source disclosure, no royalty. Your product, code and data stay yours.

### 💼 Paid — commercial use of the source code

A paid, written commercial source license from the author is required when you:

- **fork or modify the Source Code for a Commercial Purpose**, including private internal forks used in a commercial product or service;
- **redistribute modified Source Code**, or ship a closed-source rebrand / re-skin / renamed build as your own product;
- offer a **paid hosted, managed, packaged or white-labelled service** built on the Source Code;
- **incorporate a substantial portion of the Source Code** into another product rather than consuming it as a dependency.

### 📌 Applies to both

- **Mandatory attribution** — keep the `LICENSE` and bundled third-party notices, and credit the original author and upstream repository in at least two prominent places. Using an unmodified artifact as a dependency needs only a single credit.
- **No product whose main purpose is to replace DSH Plugin Pack.**

> For a commercial source license, contact **[2496155694@qq.com](mailto:2496155694@qq.com)** (WeChat `mapleCx330` / QQ `2496155694`) with your entity, intended use, deployment model, expected revenue and term. The QQ group `628043364` is for technical discussion only.

Copyright (c) 2026 鸿枫 (hongmaple). Bundled third-party components (such as `noVNC`) remain under their own licenses and are not subject to the commercial source-license terms.

---

## 8. Community

> This project refers to "author, knowledge base, products, sponsorship and the community" as one block — **Community**. Site navigation, section titles, docs and any external comms use that single name (the license terms themselves live in §7).

**Author:** 鸿枫 (hongmaple) · Author Website: [https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/) · Project Docs (main): [https://dsh.hongmaple.top/](https://dsh.hongmaple.top/) · Mirror: [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/) · Email: [2496155694@qq.com](mailto:2496155694@qq.com)

DSH Plugin Pack ships **6 production-grade, zero-extra-dependency DSH extensions** with full bilingual UI and 480+ automated checks. If these plugins saved you time or boosted your workflow, a voluntary sponsorship is warmly appreciated to fund ongoing maintenance and new plugins.

> Sponsorship is entirely voluntary and does not affect any rights granted by the license — artifact use is free.

<p align="center">
  <img src="../docs/assets/wxPay.jpg" alt="Sponsor via WeChat Pay" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="../docs/assets/zfb.jpg" alt="Sponsor via Alipay" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="../docs/assets/wxmp.png" alt="WeChat Official Account: 鸿枫技术栈" width="220" />
</p>

### Sponsor (this release)

> The sponsor slot pays for multi-host testing and maintenance. It only features tools that genuinely fit this project's toolchain — and that I would use myself. Sponsorship changes neither the code nor the license, and bundles no feature.

**[OpenDesign Router · Go plan](https://go.open-design.ai/?utm_source=affiliate&utm_medium=creator&utm_campaign=affiliate_evergreen&utm_content=aff_097&ref=899f3749b63f4190961a5d37396e860a)** — one key for 100+ multimodal models (language, image, video, audio) with no per-seat pricing; configs import through CC Switch / Magpie and drop straight into coding agents such as Claude Code, Codex, Cursor and OpenCode.

- **Fits:** you drive several agents at once, need more than one model family, and want a single invoice for the team's model budget.
- **Skip it:** you standardise on one model, already run your own gateway, or just want to get the plugins running — they have zero extra runtime dependencies and start without any paid API.
- **Disclosure:** the links above carry an affiliate code. Buying through them never costs you more; we may receive a small commission that funds maintenance. Pricing and terms are set by the vendor, and we do not vouch for their performance.

Full write-up (disclosure plus the fits / skip-it comparison): [Sponsor page · main site](https://dsh.hongmaple.top/#sponsor) · [mirror](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)

### Knowledge Planet: 枫琳agent社群

> **Community:** 枫琳agent社群 (Host: 夏韵鸿枫 / 鸿枫) · **Annual Fee:** `¥99/year` · **Join Link:** [https://t.zsxq.com/6T5Eq](https://t.zsxq.com/6T5Eq)

- **Four Core Benefits:**
  - Exclusive skill packs & config templates
  - Deep real-world case study breakdowns
  - 1v1 Q&A with community experts
  - Early access to new features
- **Scope Notice:** Knowledge Planet is a personal/developer learning community and **does not grant a commercial license**; commercial licensing must be contracted separately via email ([2496155694@qq.com](mailto:2496155694@qq.com)) or the author's website.

<p align="center">
  <img src="../docs/assets/zsxq.jpg" alt="Knowledge Planet: 枫琳agent社群" width="220" />
</p>

### 📚 Knowledge Base (public)

**Agent OS Knowledge & Engineering Governance** — a continuously updated public wiki: Agent OS blueprints, delivery practice, memory and context strategy, evaluation, open-source picks and model benchmarks. Engineering practice from this project is distilled there as well.

> 📌 Open the knowledge base: <https://my.feishu.cn/wiki/CtlXw9ZXQiDWf6kg8oVcBocfnWb>

### 🧩 More products

More open-source products, components and tools — see the author's website: **[https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/)**

- [Memloom](https://github.com/hongmaple0820/memloom) — tiered cognitive & procedural memory OS
- [MapleStrike](https://github.com/hongmaple0820/maple-strike) — browser tactical game with zero external assets
- [Magpie Plugin Pack](https://github.com/hongmaple0820/magpie-plugin-pack) — universal multi-host plugin suite

**Community & Contact:**

| Channel | Link |
|---|---|
| QQ Group | `628043364` (technical discussion & feedback; **for commercial licensing use email, website, WeChat, or QQ**) |
| WeChat | `mapleCx330` |
| QQ | `2496155694` |
| Email | [2496155694@qq.com](mailto:2496155694@qq.com) |
| WeChat Official Account | `鸿枫技术栈` (QR code above) |
| X (Twitter) | https://x.com/hongmaple0820 |
| Bilibili | https://space.bilibili.com/435181713 |
| Author Website (more products) | https://scale-os.hongmaple.top/ |
| Project Docs Site (Cloudflare main) | https://dsh.hongmaple.top/ |
| Project Docs Mirror (GitHub Pages) | https://hongmaple0820.github.io/dsh-plugin-pack/ |
| Public Knowledge Base | https://my.feishu.cn/wiki/CtlXw9ZXQiDWf6kg8oVcBocfnWb |
| GitHub Upstream | https://github.com/hongmaple0820/dsh-plugin-pack |
| Gitee Mirror | https://gitee.com/hongmaple/dsh-plugin-pack |

---

## 📖 Tutorials & FAQ

- **Tutorials**: [`docs/TUTORIALS.md`](../docs/TUTORIALS.md) · [Website tutorials](https://dsh.hongmaple.top/#tutorials)
- **FAQ**: [`docs/FAQ.md`](../docs/FAQ.md) · [Website FAQ](https://dsh.hongmaple.top/#faq)
- **In-site docs center**: [Website docs](https://dsh.hongmaple.top/#docs) (19 documents — tutorials, FAQ, all three READMEs, the 7 plugin READMEs, changelog, roadmap, license — rendered in-site with `#doc/<slug>` deep links and a sidebar table of contents; plugin cards and section buttons open in-site too)
- **Guestbook & visit stats**: [Website guestbook](https://dsh.hongmaple.top/#guestbook) (backed by GitHub Issues with a `[Guestbook]` title prefix) · hybrid visit stats: PV / UV / page views from Vercount, online from a self-hosted multi-site counting Worker, plus GitHub stars (no guestbook content collected)

Step-by-step guides carry copyable commands for real workflows; the FAQ covers licensing boundaries, Node versions, host setup, updates, uninstall data safety and offline use. The website docs are pre-rendered from the repo's `.md` files and `LICENSE` by `scripts/docs-pages.mjs`, and `scripts/docs-health.mjs` verifies their hashes and release sync on every release.

---

## 🗺️ Changelog & Roadmap

- **Roadmap**: [`ROADMAP.md`](../ROADMAP.md) · [Website roadmap](https://dsh.hongmaple.top/#roadmap)
- **Changelog**: [`CHANGELOG.md`](../CHANGELOG.md) · [Website changelog](https://dsh.hongmaple.top/#changelog)

The roadmap is grouped into `Now / Next / Later` and expresses direction, not a commitment; completed items are always written back to `CHANGELOG.md` (Keep a Changelog format, versions aligned with `package.json`).

---

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=hongmaple0820/dsh-plugin-pack&type=Date)](https://star-history.com/#hongmaple0820/dsh-plugin-pack&Date)

---

<p align="center">
  <sub>DSH Plugin Pack · Built by 鸿枫 (hongmaple) · <a href="https://github.com/hongmaple0820/dsh-plugin-pack">GitHub</a> · <a href="https://dsh.hongmaple.top/">Website (main)</a> · <a href="https://hongmaple0820.github.io/dsh-plugin-pack/">Website mirror</a> · <a href="https://my.feishu.cn/wiki/CtlXw9ZXQiDWf6kg8oVcBocfnWb">Knowledge Base</a> · <a href="https://t.zsxq.com/6T5Eq">Knowledge Planet</a></sub>
</p>
