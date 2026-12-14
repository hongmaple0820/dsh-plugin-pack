# DSH Agent Pack (All-in-One) (`dsh-pack-all` v0.2.0)

All-in-one DSH Agent Pack bundle (AIHot, Remote SSH/noVNC, WeChat MP, CI/CD) sharing a single local daemon and Web Workbench.

## Native Multi-Agent Installation
- **Claude Code**: `claude plugin marketplace add hongmaple0820/dsh-plugin-pack` then `claude plugin install dsh-pack-all@dsh-plugin-pack`
- **Codex**: `codex plugin marketplace add hongmaple0820/dsh-plugin-pack`
- **Antigravity (`agy`)**: import this directory or repository (`.antigravity-plugin/plugin.json` + `mcp_config.json`)
- **ZCode**: Settings -> Plugins -> Add marketplace (`hongmaple0820/dsh-plugin-pack`)

## Standalone CLI
```bash
npx -y -p @hongmaple0820/dsh-agent-pack dsh-agent-pack-mcp --profile=core --bootstrap
```
