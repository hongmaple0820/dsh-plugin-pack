---
name: dsh-wxmp
description: Discover trending WeChat MP articles, subscribe via login-free albums, read full Markdown articles, and generate daily briefings.
---

# WeChat MP Tracker & Hot Radar (微信公众号追踪与热点雷达)

This skill connects to the shared `@hongmaple0820/dsh-agent-pack` local daemon via MCP (single daemon shared across Antigravity, Claude Code, Codex, and ZCode).

## Core Tools
`wxmp_discover_hot, wxmp_read_article, wxmp_list_subscriptions, wxmp_local_articles, wxmp_daily_briefing`

## Interactive Visual Panels
- **In-Host Side Panel (MCP Apps `ui://dsh-agent-pack/wxmp`)**: Supported natively in Antigravity (`aux_pane`), ZCode UI Plugins, and Codex Desktop.
- **Full Visual Workbench**: When the user needs heavy interactive features (multi-tab PTY terminal, noVNC remote desktop, SFTP chunk upload, WeChat QR login, or live WebSocket CI/CD logs), call `agent_pack_open_panel` with `{ "pluginId": "wxmp" }` to get a one-time authenticated browser link.

## Switching Tool Budget
To minimize context token usage, this plugin defaults to `core` mode. If advanced tools are needed, call `agent_pack_toggle_plugin` with `{ "pluginId": "wxmp", "toolProfile": "full" }`.

## Standalone CLI / MCP Command
```bash
npx -y @hongmaple0820/dsh-wxmp --profile=core
```
