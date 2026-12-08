# DSH Plugin Pack (`v1.0.0`)

**[English](README.md) · [简体中文](README.zh-CN.md)** · **[Live Docs Website](https://hongmaple0820.github.io/dsh-plugin-pack/)** · **[Contributing](../CONTRIBUTING.md)**

> \[ **Free for noncommercial use** \] · \[ **Derivative works allowed** \] · \[ **Attribution & upstream link required** \] · \[ **Commercial use: contact the author for a paid license — [2496155694@qq.com](mailto:2496155694@qq.com)** \] · [Full license](../LICENSE)

[![License](https://img.shields.io/badge/License-Community%20v1.0%20(Noncommercial)-10b981.svg)](../LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![i18n](https://img.shields.io/badge/i18n-en%20%7C%20zh-0ea5e9.svg)](#4-unified-internationalization-en--zh)
[![Docs Site](https://img.shields.io/badge/Website-GitHub%20Pages-6366f1.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-f59e0b.svg)](../CONTRIBUTING.md)

Six production-ready, zero-dependency native plugin bundles for **DeepSeek Harness (DSH)** published on npm under **`@hongmaple0820/dsh-*`**, with built-in **bilingual (`en` / `zh`) internationalization** and a zero-build static documentation site at [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/).

---

## 1. Plugin Catalog

| Package (npm) | Version | Core Capabilities | Surface | i18n & Locales | Docs |
|---|---|---|---|---|---|
| [`@hongmaple0820/dsh-wxmp`](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) | `v1.1.0` | WeChat Official Account Radar: login-free album subscriptions, WeRead fallback, hot rankings, full-article extraction, 7 export formats, RSS 2.0 & webhooks (standalone `npx` multi-agent ready) | 21 tools · 32 routes | `dsh.wxmp.lang` · [en](../packages/dsh-wxmp/locale/en.json) / [zh](../packages/dsh-wxmp/locale/zh.json) | [README](../packages/dsh-wxmp/README.md) |
| [`@hongmaple0820/dsh-remote`](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) | `v2.9.0` | Remote Ops Workbench: SSH exec, 10-host cluster exec, SFTP browser/editor, 8KB chunked transfer, local tunnels, multi-tab PTY, clientless browser noVNC desktop, RDP/VNC launcher (standalone `npx` multi-agent ready) | 13 tools · 36 routes | `dsh.remote.lang` · [en](../packages/dsh-remote/locale/en.json) / [zh](../packages/dsh-remote/locale/zh.json) | [README](../packages/dsh-remote/README.md) |
| [`@hongmaple0820/dsh-cicd`](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) | `v3.1.0` | Local-First Lightweight CI/CD: `pipe.yml` DAG & 3-column live preview, local/cloud Runner v2, CAS artifact & read-only package registries, 5 deploy strategies, rollback, RBAC & hash-chained audit (standalone `npx` multi-agent ready) | 37 tools · 50 routes | `dsh.cicd.lang` · [en](../packages/dsh-cicd/locale/en.json) / [zh](../packages/dsh-cicd/locale/zh.json) | [README](../packages/dsh-cicd/README.md) |
| [`@hongmaple0820/dsh-aihot`](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) | `v2.2.0` | AIHot News & Model Tracker: daily AI feed, hot topics, weekly/monthly digests, inline reader, free-token directory, model quota reset calendars & leaderboards (standalone `npx` multi-agent ready) | 8 tools · 12 routes | `dsh.aihot.lang` · [en](../packages/dsh-aihot/locale/en.json) / [zh](../packages/dsh-aihot/locale/zh.json) | [README](../packages/dsh-aihot/README.md) |
| [`@hongmaple0820/dsh-sidebar-layout`](https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout) | `v2.1.0` | Sidebar mission control & session radar: split-drag resizing, panel pin/hide, unread/archive/workspace filters, date & workspace grouping with real dates, composer-safe alert pill with instant approval & quick reply | Client overlay | Auto `<html lang>` (`MutationObserver`) · [en](../packages/dsh-sidebar-layout/locale/en.json) / [zh](../packages/dsh-sidebar-layout/locale/zh.json) | [README](../packages/dsh-sidebar-layout/README.md) |
| [`@hongmaple0820/dsh-user-data-backup`](https://www.npmjs.com/package/@hongmaple0820/dsh-user-data-backup) | `v1.0.0` | User Data Backup & Cloud Sync: verified profile snapshots, automatic credential redaction, SHA-256 verification, scheduled WebDAV / S3 / GitHub sync & safe one-use restore | 2 tools · Settings UI | `ctx.locale` / Settings toggle · [en](../packages/dsh-user-data-backup/locale/en.json) / [zh](../packages/dsh-user-data-backup/locale/zh.json) | [README](../packages/dsh-user-data-backup/README.md) |
| [`@hongmaple0820/dsh-agent-pack`](https://www.npmjs.com/package/@hongmaple0820/dsh-agent-pack) | `v0.1.0` | **Multi-Agent Universal Runtime & Visual Workbench**: single local daemon, MCP Hub (Streamable HTTP + stdio bridge), MCP Apps (`ui://`), install/uninstall/update/auto-update & zero-build Web Workbench for **Antigravity, Claude Code, Codex, ZCode** & DSH | Runtime · 4 meta tools · Web UI | `EN / 中文` toggle + `<html lang>` sync | [README](../packages/dsh-agent-pack/README.md) |

---

## 2. Installation & Quick Start

> **Requirements**: Node.js `>= 22`, DeepSeek Harness (DSH).

### Option A: Install from npm (Recommended)

```bash
npm install \
  @hongmaple0820/dsh-wxmp@1.1.0 \
  @hongmaple0820/dsh-remote@2.9.0 \
  @hongmaple0820/dsh-cicd@3.1.0 \
  @hongmaple0820/dsh-aihot@2.2.0 \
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

### Option C: Standalone Multi-Agent Runtime (Antigravity / Claude Code / Codex / ZCode)

Run any of the 4 core plugins directly via **`npx`** (no DSH required), or install the unified hub **`@hongmaple0820/dsh-agent-pack`** — all invocations automatically share a single local daemon, SQLite store, and visual Web Workbench:

```bash
# Single-plugin out-of-the-box MCP server
claude mcp add dsh-remote -- npx -y @hongmaple0820/dsh-remote
claude mcp add dsh-aihot  -- npx -y @hongmaple0820/dsh-aihot

# Open the full interactive visual Workbench directly for any plugin
npx -y @hongmaple0820/dsh-remote open
npx -y @hongmaple0820/dsh-aihot open

# Or install the unified runtime (Plugin Store, auto-update, 4-host setup)
npm install -g @hongmaple0820/dsh-agent-pack@0.1.0
dsh-agent-pack start --open
```

See [`packages/dsh-agent-pack/README.md`](../packages/dsh-agent-pack/README.md) and [`docs/proposals/multi-agent-platform.md`](../docs/proposals/multi-agent-platform.md) for details.

---

## 3. Static Documentation Website

- **Live Website (GitHub Pages)**: [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)
- **Source**: [`docs/index.html`](../docs/index.html) / [`docs/site.css`](../docs/site.css) / [`docs/site.js`](../docs/site.js) (zero build step, English-default with live `中文 / EN` toggle, Dark/Light themes, interactive `cordis.patch.yml` & `npm install` config builder, and in-page plugin documentation drawer).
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

> **Free for noncommercial use · Derivative works allowed · Attribution & upstream notice required · Commercial use requires a paid license from the author**

This project is licensed under the **[DSH Plugin Pack Community License v1.0](../LICENSE)** — built on the PolyForm Noncommercial License 1.0.0, plus additional terms covering attribution, commercial licensing, and prohibited uses.

| You may | You must | You may not |
| :--- | :--- | :--- |
| ✅ Download, run, and modify the source for free | 📌 Keep the `LICENSE` file and all copyright notices | ❌ Generate any direct or indirect commercial benefit (selling, subscriptions, ad monetization, production deployment by a company…) |
| ✅ Build derivative works, including closed-source forks | 📌 Prominently credit the original author and upstream repository in your README **and** in your UI / release notes | ❌ Bundle this project or a derivative into a paid product |
| ✅ Use it for personal study, research, teaching, and nonprofit purposes | 📌 Ship the full license text (or its permanent URL) with every derivative | ❌ Use it for any illegal, infringing, or public-order-violating purpose |
| ✅ Share it publicly in non-profit demos and community events | 📌 Never imply the original author endorses your derivative | ❌ Use "DSH Plugin Pack" / "hongmaple" / "hongmaple" as your own trademark or product name |

### Required attribution notice

Every redistributed copy and derivative must display the following notice both at the top of its documentation and in its UI or release notes:

```text
This project is a derivative of DSH Plugin Pack (@hongmaple0820/dsh-*)
Original author: 鸿枫 (hongmaple)
Upstream repository: https://github.com/hongmaple0820/dsh-plugin-pack
Licensed under the DSH Plugin Pack Community License v1.0 — see the LICENSE file
```

### Commercial licensing

**Any commercial use requires the author's prior written authorization and a paid license fee.** Unauthorized commercial use is a breach of this license and the author reserves all legal remedies.

License applications should state: the using entity, intended use case, deployment model, expected revenue scale, and license term.

- Email: **[2496155694@qq.com](mailto:2496155694@qq.com)** (subject line: `"DSH Plugin Pack Commercial License"`)
- WeChat: **`mapleCx330`**
- QQ: **`2496155694`**
- Author Website: **[https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/)**
- Project Docs Website: **[https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)**
- Upstream issues: **[https://github.com/hongmaple0820/dsh-plugin-pack/issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues)**
- Gitee mirror: **[https://gitee.com/hongmaple/dsh-plugin-pack](https://gitee.com/hongmaple/dsh-plugin-pack)**

### Disclaimer

This software is provided **"AS IS"**, without warranty or condition of any kind, express or implied. **You assume all risk** for using, modifying, deploying, or distributing it. The author is not liable for any direct or indirect damages — including device damage, data loss, business interruption, or lost profits — arising from its use. To the maximum extent permitted by applicable law, the author's total liability is zero.

---

## 8. Author & Sponsorship

**Author:** 鸿枫 (hongmaple) · Author Website: [https://scale-os.hongmaple.top/](https://scale-os.hongmaple.top/) · Project Docs: [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/) · Email: [2496155694@qq.com](mailto:2496155694@qq.com)

DSH Plugin Pack ships **6 production-grade, zero-extra-dependency DSH extensions** with full bilingual UI and 480+ automated checks. If these plugins saved you time or boosted your workflow, a voluntary sponsorship is warmly appreciated to fund ongoing maintenance and new plugins.

> Sponsorship is entirely voluntary and does not affect any noncommercial rights granted by the license.

<p align="center">
  <img src="../docs/assets/wxPay.jpg" alt="Sponsor via WeChat Pay" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="../docs/assets/zfb.jpg" alt="Sponsor via Alipay" width="220" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="../docs/assets/wxmp.png" alt="WeChat Official Account: 鸿枫技术栈" width="220" />
</p>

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
| Author Website | https://scale-os.hongmaple.top/ |
| Project Docs Site | https://hongmaple0820.github.io/dsh-plugin-pack/ |
| GitHub Upstream | https://github.com/hongmaple0820/dsh-plugin-pack |
| Gitee Mirror | https://gitee.com/hongmaple/dsh-plugin-pack |
