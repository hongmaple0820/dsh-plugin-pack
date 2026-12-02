# Local-First CI/CD (`dsh-cicd` v3.1.0)

Local-First CI/CD Pipelines — Plan, run, inspect logs, approve and rollback local/remote CI/CD pipelines with pipe.yml and zero-downtime release strategies.

## Native Multi-Agent Installation
- **Claude Code**: `claude plugin marketplace add hongmaple0820/dsh-plugin-pack` then `claude plugin install dsh-cicd@dsh-plugin-pack`
- **Codex**: `codex plugin marketplace add hongmaple0820/dsh-plugin-pack`
- **Antigravity (`agy`)**: import this directory or repository (`.antigravity-plugin/plugin.json` + `mcp_config.json`)
- **ZCode**: Settings -> Plugins -> Add marketplace (`hongmaple0820/dsh-plugin-pack`)

## Standalone CLI
```bash
npx -y @hongmaple0820/dsh-cicd --profile=core
```
