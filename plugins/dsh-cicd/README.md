# Local-First CI/CD (`dsh-cicd` v3.2.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-3.2.2-d97706.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#internationalization) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#tools--ui)

**Lightweight local-first CI/CD with pipe.yml workflows, remote runners, five release strategies, one-click rollback, RBAC and tamper-proof audit.**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [Live Docs Website](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Docs](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-cicd) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-cicd) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star](https://github.com/hongmaple0820/dsh-plugin-pack)

> **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **Upstream:** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) (published artifacts free, including commercial use; commercial source licensing requires a paid license) · **Commercial licensing:** 2496155694@qq.com
> **Website / Docs:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **Issues:** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ Star dsh-cicd if it saves you time** — [one click on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) helps more developers find it and shows us what to keep building. Free, and nothing is locked behind it.

![Local-First CI/CD interface preview](assets/preview-en.svg)

*Interface preview illustration — the live panel follows your host theme and language.*

## What it does

**@hongmaple0820/dsh-cicd** is a local-first CI/CD plugin: it reads `pipe.yml` from your repos, runs build steps locally or on registered remote runners, deploys to single or multi-host targets with five strategies, and records every decision in a local SQLite database (`node:sqlite`, no native compile). 37 tools and 50 routes cover projects, pipelines, artifacts, approvals, RBAC, secrets, audit and DORA metrics.

- **pipe.yml v1 & v2 DAG** — Multi-stage pipelines and job graphs with matrix builds, a sandboxed expression evaluator that never calls `eval`, and a three-pane editor with live preview.
- **Local & remote Runner v2** — Build on the local host or on registered remote runners over a pull protocol with join tokens, idempotent journaling and optional self-signed TLS.
- **Artifacts & read-only registries** — Content-addressed artifact store plus read-only OCI (`/v2`), Maven/npm and PyPI registries for reproducible builds.
- **Safe releases, zero-downtime options** — Five strategies (serial, parallel, rolling, canary, blue-green) with multi-host fan-out, health checks, automatic rollback, deploy locks and runtime presets.
- **Environments, approvals & RBAC** — dev / staging / prod promotion paths with prod guards, block approvals, four roles, scrypt accounts, API tokens and hash-chained audit events.
- **Reproducible toolchains & secrets** — Checksum-verified Temurin / Maven / Gradle / Node / Go toolchains, whitelisted built-in actions, build cache and AES-256-GCM encrypted secrets.

## Tools & UI

Tool profile: core profile exposes 6 tools; the `full` profile unlocks all 37 tools across authoring, releases, runners, governance and storage.

### Core tools (default `core` profile)

| Tool | What it does |
| --- | --- |
| `cicd_projects` | List CI/CD projects and their pipe.yml status. |
| `cicd_plan` | Parse pipe.yml and return the normalized plan / DAG preview. |
| `cicd_run` | Trigger a pipeline run (supports `dryRun`, `stage`, `confirm`, `runner`, `approvalId`). |
| `cicd_status` | Inspect run state, stages and step progress. |
| `cicd_logs` | Read run logs by step or line range. |
| `cicd_releases` | List release history, optionally filtered by host. |

### Additional tools (enable with `full` profile)

- **Authoring & projects (6):** `cicd_project_meta` · `cicd_project_create` · `cicd_pipe_save` · `cicd_validate` · `cicd_templates` · `cicd_onboarding`
- **Runtime & observability (4):** `cicd_cancel` · `cicd_dora` · `cicd_metrics` · `cicd_triggers`
- **Releases & approvals (9):** `cicd_targets` · `cicd_rollback` · `cicd_environments` · `cicd_approve` · `cicd_promotions` · `cicd_registry` · `cicd_artifacts` · `cicd_locks` · `cicd_notify_ledger`
- **Runners & build cache (3):** `cicd_runners` · `cicd_toolchain` · `cicd_cache_stats`
- **Identity & governance (6):** `cicd_auth` · `cicd_users` · `cicd_tokens` · `cicd_rbac` · `cicd_secrets` · `cicd_audit`
- **Storage (3):** `cicd_storage` · `cicd_database` · `cicd_database_switch`

Workbench: projects, three-pane pipe.yml editor, runs with live WebSocket logs and a virtualized log viewer, releases, environments, approvals, runners, secrets, RBAC, audit and a `⌘K` command palette. In-host side panel: `ui://dsh-agent-pack/cicd`. 50 routes (33 exact + prefix routes for webhooks, OCI, Maven/npm and PyPI + live log upgrade).

## Quick Start

1. **Write a pipe.yml in your repo** — Minimal example:

   ```yaml
   version: 1
   name: demo
   targets:
     prod:
       hosts: [app01]
       path: /opt/demo
       runtime: node
       app: demo
   stages:
     - id: build
       steps:
         - run: npm ci
         - run: npm test
     - id: release
       needs: [build]
       steps:
         - deploy:
             target: prod
   ```

2. **Register the project** — Add it under `projects` in the plugin config, or simply open a directory containing `pipe.yml`; a project in the current working directory is auto-registered.
3. **Plan and run with your agent** — Try these prompts:

   - `List my CI/CD projects and inspect the latest pipeline runs.`
   - `Plan the demo pipeline and show me the stages before running it.`
   - `Run the build stage for demo with dryRun first, then approve the production release.`
   - `Roll back demo to the previous release.`

4. **Approve production and roll back safely** — Production releases can stop at an approval gate; rollback reuses each host's previous release:
5. **Open the workbench for the visual editor** — Launch the shared daemon and jump into the CI/CD panel:

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=cicd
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
claude plugin install dsh-cicd@dsh-plugin-pack
```

### 2. Codex

Add the marketplace, then enable **dsh-cicd** from the plugin picker:

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

Import `hongmaple0820/dsh-plugin-pack` (or this `plugins/dsh-cicd` folder) and enable **Local-First CI/CD** — the bundle ships `.antigravity-plugin/plugin.json`, `mcp_config.json` and the MCP Apps panel.

### 4. ZCode

Open **Settings → Plugins → Add marketplace**, enter `hongmaple0820/dsh-plugin-pack`, then enable **Local-First CI/CD**.

### 5. One-click multi-host (recommended)

Preview the exact host config files first, then apply. From a local clone use `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` which installs repository-first; pass `--mode=portable` to force `npx`.

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-cicd --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-cicd
```

### 6. Standalone CLI / MCP stdio

Run the plugin directly as an MCP stdio server, or open its visual workbench:

```bash
npx -y @hongmaple0820/dsh-cicd --profile=core
npx -y @hongmaple0820/dsh-cicd open
```

> Native DSH plugin: install `@hongmaple0820/dsh-cicd` and enable it in your profile's `cordis.patch.yml`, or let `connect dsh --bundle=dsh-cicd` maintain it for you.

## Configuration & Data

| Setting | Default | Notes |
| --- | --- | --- |
| `workDir` | `~/.dsh-cicd` | Run records, logs, artifacts and the SQLite database. |
| `remoteBase` | `5174` | Port of `dsh-remote` used for SSH deploys; defaults to `webServer.port`. |
| `defaultTarget` | `prod` | Default deploy target when a step omits one. |
| `stepTimeoutSec` | `600` | Per-step timeout. |
| `maxLogBytes` | `262144` | Log bytes kept per run. |
| `projects` | `[]` | Project list (`id`, `name`, `path`, `pipe`, `env`); auto-registers cwd when `pipe.yml` exists. |
| `notify.webhooks` | `[]` | Run / rollback notifications signed with HMAC-SHA256. |
| `scheduler` | `{ enabled: true, tickSec: 20, pollSec: 60, allowProd: false }` | In-process cron and git push polling scheduler. |
| Language preference | `localStorage['dsh.cicd.lang']` | Manual UI language choice; otherwise follows the host `<html lang>`. |
| Data locations | `~/.dsh-agent-pack/data/plugins/cicd/` + `workDir` | Shared daemon state plus run data in `workDir`. |

```yaml
# config.yaml (plugins.'@hongmaple0820/dsh-cicd')
workDir: ~/.dsh-cicd
remoteBase: 5174
defaultTarget: prod
stepTimeoutSec: 600
maxLogBytes: 262144
projects:
  - id: demo
    name: Demo
    path: /srv/demo
    pipe: /srv/demo/pipe.yml
    env: {}
notify:
  webhooks:
    - url: https://hooks.example.com/cicd
      secret: change-me
      events: [run.success, run.failed, rollback.success]
scheduler:
  enabled: true
  tickSec: 20
  pollSec: 60
  allowProd: false
```

## Verification & Troubleshooting

Health checks:

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=cicd
```

- **Production run stops at "pending approval"** — expected; approve it in the panel or via `cicd_approve`, or pass `confirm=prod` explicitly.
- **Remote runner shows offline** — runners are online based on a 3× heartbeat window; re-register with a fresh join token after revoking an old one.
- **Secrets cannot be decrypted** — verify `DSH_CICD_SECRET_KEY` / `DSH_CICD_SECRET_KEY_FILE` or the `secrets.key` permissions (0600); use `cicd_secrets action=stats` to diagnose.
- **Audit verification fails** — `cicd_audit action=verify` reports the first broken link (`prev_hash` or `hash`); never edit audit rows directly.
- **Port or daemon conflict** — check the shared daemon with `npx -y @hongmaple0820/dsh-agent-pack status` and `npx -y @hongmaple0820/dsh-agent-pack doctor`.

## Internationalization

The plugin ships complete `zh` / `en` UI dictionaries (`locale/zh.json`, `locale/en.json`), follows the host `<html lang>` through a `MutationObserver`, remembers manual choices in `localStorage['dsh.cicd.lang']` and exposes an instant `EN / 中文` switch in the panel header. This platform guide is available in **English** and **[简体中文](README.zh-CN.md)**.

## ⭐ Star this project

**Star:** If dsh-cicd saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using dsh-cicd — every Star, issue and idea counts.

## Community

- **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) — published artifacts are free to use, including commercial use; commercial use of the source code requires a paid license.
- **Knowledge base:** [Live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **Source & feedback:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **Commercial licensing:** 2496155694@qq.com
- **Sponsor:** WeChat Pay / Alipay QR codes are available in the Community section of the [website](https://hongmaple0820.github.io/dsh-plugin-pack/).
- **More products:** <https://scale-os.hongmaple.top/>
- **Community:** WeChat `mapleCx330` · QQ `2496155694` · QQ Group `628043364` (technical exchange only) · X [@hongmaple0820](https://x.com/hongmaple0820) · Bilibili <https://space.bilibili.com/435181713> · WeChat Official Account 「鸿枫技术栈」

![WeChat Official Account 「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
