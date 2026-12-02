# DSH Plugin Pack (`v1.0.0`)

<p align="center">
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a> · <a href="https://hongmaple0820.github.io/dsh-plugin-pack/">Live Docs Website</a> · <a href="./CONTRIBUTING.md">Contributing</a>
</p>

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![i18n](https://img.shields.io/badge/i18n-en%20%7C%20zh-0ea5e9.svg)](#unified-internationalization-en--zh)
[![Docs Site](https://img.shields.io/badge/Website-GitHub%20Pages-6366f1.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-f59e0b.svg)](./CONTRIBUTING.md)

Six production-ready, zero-dependency native plugin bundles for **DeepSeek Harness (DSH)** published on npm under **`@hongmaple0820/dsh-*`**, with built-in **bilingual (`en` / `zh`) internationalization** and a zero-build static documentation site in [`docs/`](./docs/).

---

## 1. Plugin Catalog

| Package (npm) | Version | Core Capabilities | Surface | i18n & Locales | Docs |
|---|---|---|---|---|---|
| [`@hongmaple0820/dsh-wxmp`](https://www.npmjs.com/package/@hongmaple0820/dsh-wxmp) | `v1.0.0` | WeChat Official Account Radar: login-free album subscriptions, WeRead fallback, hot rankings, full-article extraction, 7 export formats, RSS 2.0 & webhooks | 21 tools · 32 routes | `dsh.wxmp.lang` · [en](./packages/dsh-wxmp/locale/en.json) / [zh](./packages/dsh-wxmp/locale/zh.json) | [README](./packages/dsh-wxmp/README.md) |
| [`@hongmaple0820/dsh-remote`](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) | `v2.8.0` | Remote Ops Workbench: SSH exec, 10-host cluster exec, SFTP browser/editor, 8KB chunked transfer, local tunnels, multi-tab PTY, clientless browser noVNC desktop, RDP/VNC launcher | 13 tools · 36 routes | `dsh.remote.lang` · [en](./packages/dsh-remote/locale/en.json) / [zh](./packages/dsh-remote/locale/zh.json) | [README](./packages/dsh-remote/README.md) |
| [`@hongmaple0820/dsh-cicd`](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) | `v3.0.0` | Local-First Lightweight CI/CD: `pipe.yml` DAG & 3-column live preview, local/cloud Runner v2, CAS artifact & read-only package registries, 5 deploy strategies, rollback, RBAC & hash-chained audit | 37 tools · 50 routes | `dsh.cicd.lang` · [en](./packages/dsh-cicd/locale/en.json) / [zh](./packages/dsh-cicd/locale/zh.json) | [README](./packages/dsh-cicd/README.md) |
| [`@hongmaple0820/dsh-aihot`](https://www.npmjs.com/package/@hongmaple0820/dsh-aihot) | `v2.1.0` | AIHot News & Model Tracker: daily AI feed, hot topics, weekly/monthly digests, inline reader, free-token directory, model quota reset calendars & leaderboards | 8 tools · 12 routes | `dsh.aihot.lang` · [en](./packages/dsh-aihot/locale/en.json) / [zh](./packages/dsh-aihot/locale/zh.json) | [README](./packages/dsh-aihot/README.md) |
| [`@hongmaple0820/dsh-sidebar-layout`](https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout) | `v2.0.0` | Sidebar & Session Radar: 4-section collapsible navigation, priority alert stack, quick approval/reply, split-drag resizing & panel pinning | Client overlay | Auto `<html lang>` (`MutationObserver`) · [en](./packages/dsh-sidebar-layout/locale/en.json) / [zh](./packages/dsh-sidebar-layout/locale/zh.json) | [README](./packages/dsh-sidebar-layout/README.md) |
| [`@hongmaple0820/dsh-user-data-backup`](https://www.npmjs.com/package/@hongmaple0820/dsh-user-data-backup) | `v1.0.0` | User Data Backup & Cloud Sync: verified profile snapshots, automatic credential redaction, SHA-256 verification, scheduled WebDAV / S3 / GitHub sync & safe one-use restore | 2 tools · Settings UI | `ctx.locale` / Settings toggle · [en](./packages/dsh-user-data-backup/locale/en.json) / [zh](./packages/dsh-user-data-backup/locale/zh.json) | [README](./packages/dsh-user-data-backup/README.md) |

---

## 2. Installation & Quick Start

> **Requirements**: Node.js `>= 22`, DeepSeek Harness (DSH).

### Option A: Install from npm (Recommended)

Install any combination of plugins in your DSH profile directory:

```bash
npm install \
  @hongmaple0820/dsh-wxmp@1.0.0 \
  @hongmaple0820/dsh-remote@2.8.0 \
  @hongmaple0820/dsh-cicd@3.0.0 \
  @hongmaple0820/dsh-aihot@2.1.0 \
  @hongmaple0820/dsh-sidebar-layout@2.0.0 \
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

Point `plugins` in `cordis.patch.yml` to local paths (replace `<path-to-repo>`):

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

### Quick Usage Tips

- **WeChat Radar (`dsh-wxmp`)**: Open the WeChat sidebar panel. Start with login-free Album subscriptions or curated packs, or export hot articles directly to Markdown/PDF.
- **Remote Ops (`dsh-remote`)**: Open Remote Hosts to add SSH/Telnet/RDP/VNC hosts. Prefer `passwordEnv` or SSH keys so plaintext passwords never touch disk.
- **CI/CD (`dsh-cicd`)**: Open Pipelines and follow the built-in 4-step Onboarding checklist to attach a local folder or Git repo using any of the 9 built-in templates.
- **AIHot (`dsh-aihot`)**: Open AIHot for daily tech news, free-token cards, and model quota reset calendars, or invoke `aihot_*` tools directly in chat.
- **Sidebar Layout (`dsh-sidebar-layout`)**: Automatically upgrades the sidebar navigation with a priority session radar (`approval > question > error > running`).
- **Data Backup (`dsh-user-data-backup`)**: Open **Settings → Data Management** to export secret-redacted snapshots or schedule WebDAV / S3 / GitHub cloud backups.

---

## 3. Static Documentation Website (GitHub Pages)

This repository includes a zero-build, English-default bilingual static website in [`docs/`](./docs/) with Dark/Light themes, an interactive install config builder, and an in-page documentation drawer for all 6 plugins:

- Site files: [`docs/index.html`](./docs/index.html), [`docs/site.css`](./docs/site.css), [`docs/site.js`](./docs/site.js), [`docs/.nojekyll`](./docs/.nojekyll)
- Auto-deploy workflow: [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) (with `enablement: true`)
- Live URL: [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)
- Local preview: open `docs/index.html` directly in your browser, or run `npx serve docs`.

---

## 4. Unified Internationalization (`en` / `zh`)

- **Zero external i18n runtime dependencies**: Every bundle ships official `locale/en.json`, `locale/zh.json`, and in-plugin dictionaries.
- **Live host sync + manual override**: Watches `document.documentElement[lang]` via `MutationObserver`, with topbar `EN / 中文` switchers on full-page plugins and Settings toggle on backup.
- **Dynamic sidebar labels**: All `sidebar.panellist` (and optional `betterSidebar`) labels evaluate dynamically against the active language.

---

## 5. Verification Commands

```bash
# Root mount gate (manifests, locales, icons, patches, tool contracts & routes)
npm test

# Individual plugin smoke & i18n suites
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```

---

## 6. Open Source & Contributing

Licensed under the [MIT License](./LICENSE). Community contributions are warmly welcome!

- Report bugs or propose features via [GitHub Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues)
- Read [CONTRIBUTING.md](./CONTRIBUTING.md) ([简体中文贡献指南](./CONTRIBUTING.zh-CN.md)) and submit a [Pull Request](https://github.com/hongmaple0820/dsh-plugin-pack/pulls)
- Maintainers can run `npm run publish:npm` ([`scripts/publish-npm.mjs`](./scripts/publish-npm.mjs)) for idempotent npm publishing.
