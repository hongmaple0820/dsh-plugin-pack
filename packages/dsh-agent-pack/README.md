# `@hongmaple0820/dsh-agent-pack`

Multi-Agent universal plugin runtime, MCP Hub (`Streamable HTTP` + `stdio` bridge), MCP Apps (`ui://`), and zero-build visual Web Workbench for **Antigravity (`agy`)**, **Claude Code**, **Codex**, **ZCode**, and **DSH**.

- **Zero external runtime dependencies** (pure Node.js `>= 22`, built-in `node:http` + `node:sqlite`)
- **Single local daemon** (`127.0.0.1:47320` by default) shared across all Agents — eliminates SQLite lock contention, WeChat rate-limit collisions, and fragmented SSH/noVNC pools
- **Zero-rewrite plugin compatibility**: mounts existing `@hongmaple0820/dsh-aihot`, `dsh-remote`, `dsh-wxmp`, and `dsh-cicd` unmodified (79 tools, 130+ HTTP/WS routes, 4 full visual panels)
- **Token-lean by default**: `core` tool profile exposes 21 high-frequency tools (+ 3 meta tools) instead of dumping all 79 schemas; switch per plugin to `full` or `workbench-only` at runtime

## Quick Start

```bash
# 1. Start the shared local daemon and open the visual Web Workbench
npm run agent-pack:start

# 2. Export 20 installable host bundles (4 single plugins + 1 all-in-one x 4 hosts)
npm run agent-pack:export

# 3. Run full regression & end-to-end verification
npm run test:all
```

## Connecting Your Agents

All 4 hosts connect via the transparent `stdio-bridge.mjs` (which auto-starts or reuses the single local daemon):

- **Antigravity (`agy`)**: import from `dist/adapters/antigravity/` (`dsh-aihot`, `dsh-remote`, `dsh-wxmp`, `dsh-cicd`, or `dsh-pack-all`), or copy the JSON from the Workbench **Plugins & Agent Setup** page.
- **Claude Code**:
  ```bash
  claude mcp add dsh-agent-pack -- node "<repo>/packages/dsh-agent-pack/bin/stdio-bridge.mjs" --profile=core
  ```
  Or register the local marketplace in `dist/adapters/claude-code/.claude-plugin/marketplace.json`.
- **Codex**: add the generated `[mcp_servers.dsh-agent-pack]` block from Workbench to `~/.codex/config.toml`, or use `dist/adapters/codex/`.
- **ZCode**: import from `dist/adapters/zcode/` (includes MCP Apps `ui://dsh-agent-pack/<id>` side panels).

## CLI Commands

```bash
node packages/dsh-agent-pack/bin/daemon.mjs start [--port=47320] [--open]
node packages/dsh-agent-pack/bin/daemon.mjs status
node packages/dsh-agent-pack/bin/daemon.mjs open [--panel=remote]
node packages/dsh-agent-pack/bin/daemon.mjs install @hongmaple0820/dsh-aihot [--registry=https://registry.npmmirror.com]
node packages/dsh-agent-pack/bin/daemon.mjs install /path/to/my-plugin --local
node packages/dsh-agent-pack/bin/daemon.mjs uninstall <pluginId> [--purge-data]
node packages/dsh-agent-pack/bin/daemon.mjs check-updates
node packages/dsh-agent-pack/bin/daemon.mjs update [<pluginId> | --all]
node packages/dsh-agent-pack/bin/daemon.mjs stop
node packages/dsh-agent-pack/bin/daemon.mjs export-adapters [--out=dist/adapters]
```
