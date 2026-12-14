# Remote SSH, SFTP & noVNC (`dsh-remote` v2.10.0)

Remote SSH, SFTP, Tunnels & Desktop — Manage remote SSH hosts, run single/cluster commands, browse/edit SFTP files, open tunnels, and launch visual PTY/noVNC panels.

## Native Multi-Agent Installation
- **Claude Code**: `claude plugin marketplace add hongmaple0820/dsh-plugin-pack` then `claude plugin install dsh-remote@dsh-plugin-pack`
- **Codex**: `codex plugin marketplace add hongmaple0820/dsh-plugin-pack`
- **Antigravity (`agy`)**: import this directory or repository (`.antigravity-plugin/plugin.json` + `mcp_config.json`)
- **ZCode**: Settings -> Plugins -> Add marketplace (`hongmaple0820/dsh-plugin-pack`)

## Standalone CLI
```bash
npx -y @hongmaple0820/dsh-remote --profile=core
```
