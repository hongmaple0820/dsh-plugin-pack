# `@hongmaple0820/dsh-agent-pack`

Multi-Agent universal plugin runtime, MCP Hub (`Streamable HTTP` + `stdio` bridge), bespoke **MCP Apps (`ui://`, SEP-1865)** side panels, native marketplace generator, and zero-build visual Web Workbench for **Antigravity (`agy`)**, **Claude Code**, **Codex**, **ZCode**, and **DSH**.

- **Zero external runtime dependencies** (pure Node.js `>= 22`, built-in `node:http` + `node:sqlite`)
- **Single local daemon** (`127.0.0.1:47320` by default) shared across all Agents — eliminates SQLite lock contention, WeChat rate-limit collisions, and fragmented SSH/noVNC pools
- **Zero-rewrite plugin compatibility**: mounts existing `@hongmaple0820/dsh-aihot`, `dsh-remote`, `dsh-wxmp`, and `dsh-cicd` unmodified (79 tools, 130+ HTTP/WS routes, 4 full visual panels)
- **Bespoke MCP Apps (`ui://dsh-agent-pack/<id>`)**: dedicated SEP-1865 interactive views for `aihot`, `remote`, `wxmp`, and `cicd` (with `ui/initialize`, `ui/open-link`, and Antigravity `aux_pane` metadata), plus one-click launch into the full local Web Workbench
- **Token-lean by default**: `core` tool profile exposes 21 high-frequency tools (+ 4 meta tools) instead of dumping all 79 schemas; switch per plugin to `full` or `workbench-only` at runtime

## Native Multi-Agent Plugin Installation

The repository root ships zero-conflict native marketplace indexes for all 4 hosts pointing to portable `npx` plugin bundles in `plugins/`:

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
dsh-agent-pack install @hongmaple0820/dsh-aihot [--registry=https://registry.npmmirror.com]
dsh-agent-pack install /path/to/my-plugin --local
dsh-agent-pack uninstall <pluginId> [--purge-data]
dsh-agent-pack check-updates
dsh-agent-pack update [<pluginId> | --all]
dsh-agent-pack stop
dsh-agent-pack export-adapters [--out=dist/adapters] [--mode=portable|local]
dsh-agent-pack sync-marketplace [--out=.] [--mode=portable|local]
```
