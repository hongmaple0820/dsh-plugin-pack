# `@hongmaple0820/dsh-agent-pack`

Multi-Agent universal plugin runtime, MCP Hub (`Streamable HTTP` + `stdio` bridge), bespoke **MCP Apps (`ui://`, SEP-1865)** side panels, native marketplace generator, and zero-build visual Web Workbench for **Claude Code**, **Codex**, **ZCode**, **Antigravity (`agy`)**, **DSH** (native plugins), and **WorkBuddy** / other MCP clients (MCP connectors).

- **Zero external runtime dependencies** (pure Node.js `>= 22`, built-in `node:http` + `node:sqlite`)
- **Single local daemon** (`127.0.0.1:47320` by default) shared across all Agents — eliminates SQLite lock contention, WeChat rate-limit collisions, and fragmented SSH/noVNC pools
- **Zero-rewrite plugin compatibility**: mounts existing `@hongmaple0820/dsh-aihot`, `dsh-remote`, `dsh-wxmp`, and `dsh-cicd` unmodified (83 tools, 130+ HTTP/WS routes, 4 full visual panels)
- **Bespoke MCP Apps (`ui://dsh-agent-pack/<id>`)**: dedicated SEP-1865 interactive views for `aihot`, `remote`, `wxmp`, and `cicd` (with `ui/initialize`, `ui/open-link`, and Antigravity `aux_pane` metadata), plus one-click launch into the full local Web Workbench
- **Token-lean by default**: `core` tool profile exposes 24 high-frequency tools (+ 4 meta tools = 28 total) instead of dumping all 83 schemas; switch per plugin to `full` or `workbench-only` at runtime
- **12-host installer (local/repo-first)**: installs native plugin bundles (single plugin or `dsh-pack-all`) for **Claude Code, Codex, ZCode, Antigravity, DSH** and configures MCP connectors for **WorkBuddy** (`~/.workbuddy/mcp.json`), Claude Desktop, Cursor, Windsurf, Gemini CLI, Cline, and OpenCode — prioritizing local/repository directories by default with atomic config backups

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack)
[![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community)

> **⭐ Enjoying this pack? [A Star on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) helps more developers find it** — free, and nothing is locked behind it.

## Multi-Agent Installation (5 Native Plugin Platforms + WorkBuddy MCP)

### 1. Local / Repository Directory First (Recommended for Local Dev & Instant Setup)

From a local clone of `dsh-plugin-pack`, `connect` defaults to `mode=auto` (resolves to `local`, wiring the local `stdio-bridge.mjs` and local DSH package directories; pass `--mode=portable` to force `npx`):

```bash
# Preview exact target files without modifying disk
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all --dry-run

# Install all-in-one bundle (dsh-pack-all) across the 5 native plugin platforms + WorkBuddy MCP
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all

# Or install a single plugin bundle (dsh-aihot | dsh-remote | dsh-wxmp | dsh-cicd)
node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-remote

# Auto-detect and connect all hosts present on this machine (or switch to portable npx mode)
dsh-agent-pack connect auto --bundle=dsh-pack-all
dsh-agent-pack connect workbuddy --bundle=dsh-pack-all --mode=portable
```

### 2. Remote / Portable Native Plugin Marketplaces

The repository root ships zero-conflict native marketplace indexes pointing to portable `npx` plugin bundles in `plugins/`:

- **Claude Code** (`.claude-plugin/marketplace.json`):
  ```bash
  claude plugin marketplace add hongmaple0820/dsh-plugin-pack
  claude plugin install dsh-pack-all@dsh-plugin-pack
  # Or single plugins: dsh-aihot | dsh-remote | dsh-wxmp | dsh-cicd
  ```
- **Codex** (`.agents/plugins/marketplace.json`):
  ```bash
  codex plugin marketplace add hongmaple0820/dsh-plugin-pack
  ```
- **Antigravity (`agy`)** (`.antigravity-plugin/marketplace.json` + `plugins/<name>/.antigravity-plugin/plugin.json` + `mcp_config.json`): import the repo or any single plugin bundle under `plugins/`.
- **ZCode** (`marketplace.json` + `plugins/<name>/.zcode-plugin/plugin.json`): **Settings → Plugins → Add marketplace** using this repo URL or local clone path (includes MCP Apps `ui://dsh-agent-pack/<id>` side panels).
- **DSH** (`~/.dsh/cordis.patch.yml` + `~/.dsh/local-bundles/`): native Cordis plugin entries (local package paths in `local` mode, `@hongmaple0820/dsh-*` in `portable` mode).
- **WorkBuddy** (`~/.workbuddy/mcp.json`): connected as a `stdio` MCP connector sharing the same local daemon.

## Standalone `npx` Usage

```bash
# Single plugin as an MCP stdio server (auto-shares the single local daemon)
npx -y @hongmaple0820/dsh-remote
npx -y @hongmaple0820/dsh-aihot

# Open any plugin's full visual Web Workbench in your browser
npx -y @hongmaple0820/dsh-remote open

# Start the unified daemon & visual Workbench directly
npx -y @hongmaple0820/dsh-agent-pack start --open
```

## CLI Commands

```bash
dsh-agent-pack start [--port=47320] [--open]
dsh-agent-pack status
dsh-agent-pack open [--panel=remote]
dsh-agent-pack doctor [--fix] [--network|--offline] [--json]
dsh-agent-pack                         # TTY: branded interactive menu; non-TTY: start daemon
dsh-agent-pack setup                   # Interactive wizard: hosts → bundle → mode → open workbench
dsh-agent-pack connect [auto|all|<host1,host2>] [--bundle=dsh-pack-all|dsh-remote|dsh-aihot|dsh-wxmp|dsh-cicd] [--mode=auto|local|portable] [--repo-dir=<dir>] [--path=<dir>] [--dry-run] [--json] [--yes]
dsh-agent-pack disconnect [all|<host1,host2>] [--bundle=dsh-pack-all|...] [--dry-run]
dsh-agent-pack platform-status [--json]
dsh-agent-pack update-platforms [all|<host1,host2>] [--force] [--dry-run] [--json] [--yes]
dsh-agent-pack rollback-platform [<hostId>] [--list] [--backup=<id>] [--dry-run] [--json] [--yes]
dsh-agent-pack bootstrap [--plugins=aihot,remote,wxmp,cicd] [--registry=https://registry.npmmirror.com]
dsh-agent-pack install @hongmaple0820/dsh-aihot [--registry=https://registry.npmmirror.com]
dsh-agent-pack install /path/to/my-plugin --local
dsh-agent-pack uninstall <pluginId> [--purge-data] [--dry-run] [--json] [--yes]
dsh-agent-pack uninstall-all [--purge-data] [--dry-run] [--json] [--yes]
dsh-agent-pack check-updates
dsh-agent-pack update [<pluginId> | --all] [--check-only] [--auto] [--json] [--yes]
dsh-agent-pack stop
dsh-agent-pack export-adapters [--out=dist/adapters] [--mode=portable|local]
dsh-agent-pack sync-marketplace [--out=.] [--mode=portable|local]
```

### Interactive contract

Every interactive flow (`setup`, `connect`, `install`, `update`, `uninstall`, `uninstall-all`, `update-platforms`, `rollback-platform`, the no-arg menu) starts with a branded banner showing the version, author 鸿枫 / hongmaple, author/project websites and the Community License v2.0. Steps are numbered (`[2/4]`), defaults are marked `(默认)` / `[x]`, Enter accepts the default, and a plan summary is confirmed before anything is written. Results list successes, skipped items, warnings and the next commands.

- `--check-only` checks versions without applying updates; `--auto` applies updates without asking.
- `--dry-run` previews installs/uninstalls without writing to disk.
- `--yes` / `--json` / non-TTY stdin or stdout: no banner, no prompts, stdout is pure JSON for scripts.
- Uninstall preserves personal data by default; purging data requires a second interactive confirmation or explicit `--purge-data --yes` in non-interactive mode.
- `NO_COLOR` and `TERM=dumb` switch to text-only markers (`[x]`, `>`, `✓`, `!`, `✗`); Ctrl+C cancels with exit code 130.

---

## ⭐ Star this project · 求个 Star 支持

**Star:** If `@hongmaple0820/dsh-agent-pack` saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using `@hongmaple0820/dsh-agent-pack` — every Star, issue and idea counts.

**中文：** Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

---

**作者 / Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **协议 / License:** [DSH Plugin Pack 社区许可协议 v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **商业授权 / Commercial licensing:** 2496155694@qq.com

**社区 / Community:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · QQ 群 `628043364`（仅限技术交流，商业授权请走邮箱、官网或联系作者微信/QQ）· 微信 `mapleCx330` · QQ `2496155694` · 微信公众号「鸿枫技术栈」· X [@hongmaple0820](https://x.com/hongmaple0820) · B站 <https://space.bilibili.com/435181713>
