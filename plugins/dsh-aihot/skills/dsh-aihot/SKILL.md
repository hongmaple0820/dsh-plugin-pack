---
name: dsh-aihot
description: Query AIHot latest/hot AI news, daily/weekly/monthly digests, free token offers and model reset calendars.
---

# AIHot News & Reset Calendar (AI 热点资讯雷达)

This skill connects to the shared `@hongmaple0820/dsh-agent-pack` local daemon via MCP (single daemon shared across Antigravity, Claude Code, Codex, and ZCode).

## Core Tools
`aihot_latest, aihot_search, aihot_hot, aihot_story, aihot_resets`

## Interactive Visual Panels
- **In-Host Side Panel (MCP Apps `ui://dsh-agent-pack/aihot`)**: Supported natively in Antigravity (`aux_pane`), ZCode UI Plugins, and Codex Desktop.
- **Full Visual Workbench**: When the user needs heavy interactive features (multi-tab PTY terminal, noVNC remote desktop, SFTP chunk upload, WeChat QR login, or live WebSocket CI/CD logs), call `agent_pack_open_panel` with `{ "pluginId": "aihot" }` to get a one-time authenticated browser link.

## Switching Tool Budget
To minimize context token usage, this plugin defaults to `core` mode. If advanced tools are needed, call `agent_pack_toggle_plugin` with `{ "pluginId": "aihot", "toolProfile": "full" }`.

## Standalone CLI / MCP Command
```bash
npx -y @hongmaple0820/dsh-aihot --profile=core
```
