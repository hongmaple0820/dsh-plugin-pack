---
name: dsh-remote
description: Manage remote SSH hosts, run single/cluster commands, browse/edit SFTP files, open tunnels, and launch visual PTY/noVNC panels.
---

# Remote SSH, SFTP, Tunnels & Desktop (远程运维与 SSH/SFTP/noVNC)

This skill connects to the shared `@hongmaple0820/dsh-agent-pack` local daemon via MCP (single daemon shared across Antigravity, Claude Code, Codex, and ZCode).

## Core Tools
`remote_hosts, remote_host_save, remote_host_test, remote_import_ssh_config, remote_exec, remote_ls, remote_download, remote_upload`

## Interactive Visual Panels
- **In-Host Side Panel (MCP Apps `ui://dsh-agent-pack/remote`)**: Supported natively in Antigravity (`aux_pane`), ZCode UI Plugins, and Codex Desktop.
- **Full Visual Workbench**: When the user needs heavy interactive features (multi-tab PTY terminal, noVNC remote desktop, SFTP chunk upload, WeChat QR login, or live WebSocket CI/CD logs), call `agent_pack_open_panel` with `{ "pluginId": "remote" }` to get a one-time authenticated browser link.

## Switching Tool Budget
To minimize context token usage, this plugin defaults to `core` mode. If advanced tools are needed, call `agent_pack_toggle_plugin` with `{ "pluginId": "remote", "toolProfile": "full" }`.

## Standalone CLI / MCP Command
```bash
npx -y @hongmaple0820/dsh-remote --profile=core
```
