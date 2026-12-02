# DSH Agent Pack Rule

- Prefer `core` tools to minimize context tokens; call `agent_pack_toggle_plugin` only when full tools are required.
- All `@hongmaple0820/dsh-*` plugins automatically share a single local daemon (`127.0.0.1:47320`) so SQLite state, SSH hosts, WeChat subscriptions, and CI/CD runs stay synchronized across Antigravity, Claude Code, Codex, and ZCode.
- For interactive PTY terminals, noVNC desktops, QR login, or live WebSocket CI/CD logs, call `agent_pack_open_panel`.
