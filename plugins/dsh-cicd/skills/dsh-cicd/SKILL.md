---
name: dsh-cicd
description: Plan, run, inspect logs, approve and rollback local/remote CI/CD pipelines with pipe.yml and zero-downtime release strategies.
---

# Local-First CI/CD Pipelines (本地优先轻量 CI/CD 流水线)

This skill connects to the shared `@hongmaple0820/dsh-agent-pack` local daemon via MCP (single daemon shared across Antigravity, Claude Code, Codex, and ZCode).

## Core Tools
`cicd_projects, cicd_plan, cicd_run, cicd_status, cicd_logs, cicd_releases`

## Interactive Visual Panels
- **In-Host Side Panel (MCP Apps `ui://dsh-agent-pack/cicd`)**: Supported natively in Antigravity (`aux_pane`), ZCode UI Plugins, and Codex Desktop.
- **Full Visual Workbench**: When the user needs heavy interactive features (multi-tab PTY terminal, noVNC remote desktop, SFTP chunk upload, WeChat QR login, or live WebSocket CI/CD logs), call `agent_pack_open_panel` with `{ "pluginId": "cicd" }` to get a one-time authenticated browser link.

## Switching Tool Budget
To minimize context token usage, this plugin defaults to `core` mode. If advanced tools are needed, call `agent_pack_toggle_plugin` with `{ "pluginId": "cicd", "toolProfile": "full" }`.

## Standalone CLI / MCP Command
```bash
npx -y @hongmaple0820/dsh-cicd --profile=core
```
