---
name: dsh-remote
description: Manage SSH/Telnet/RDP/VNC hosts, execute remote or cluster commands, transfer/edit SFTP files, manage local tunnels, PTY shells, and embedded VNC desktops via `@hongmaple0820/dsh-remote`.
---

# `@hongmaple0820/dsh-remote` Agent Workflow Guide

## 1. Host Discovery & Layer Overlay Rules
- Always start with `remote_hosts` to see effective hosts, `origin` (`patch` | `override` | `file`), `ready` status, `groups`, active `tunnels`, and `shells`.
- **Never tell users to edit `cordis.patch.yml` just to add, edit, or hide a host.** `config.hosts` is only the baseline layer; `remote_host_save` writes to the local overlay (`hosts.json`), `remote_host_delete` hides a `patch` host via tombstone (or deletes a `file` host), `remote_host_reset` restores a `patch` host (`alias` or `"*"`), and `remote_host_adopt` copies `patch` hosts into `hosts.json`.
- Prefer `auth: "password-env"` or `auth: "key"` over inline `password`. Passwords are never echoed back by any tool or HTTP route.

## 2. Recommended Operation Flows
- **Verify before heavy ops**: `remote_hosts` → `remote_host_test` (checks auth + latency) → proceed.
- **One-shot vs interactive**:
  - Use `remote_exec` for stateless commands (64KB stdout / 16KB stderr cap).
  - Use `remote_cluster_exec` to inspect up to 10 hosts concurrently.
  - Use `remote_shell_open` → `remote_shell_send` → `remote_shell_close` when working with REPLs, prompts, or persistent directory/env state.
- **Files over SFTP**:
  - `remote_ls` to list, `remote_download` to read text prefix, `remote_write` for UTF-8 text writes (`overwrite` | `append` | `create`), `remote_upload` for binary/local files, `remote_file_op` for `stat` / `rename` / `delete` / `chmod` / `chown`, `remote_file_search` to find files by name.
- **Tunnels & Desktop**:
  - `remote_tunnel_open` / `remote_tunnel_list` / `remote_tunnel_close` for loopback forwarding.
  - `remote_desktop` (`status` | `start` | `stop`) for VNC desktop management.

## 3. Non-Interactive CLI (`--json`)
When operating from a terminal without MCP:
```bash
npx -y @hongmaple0820/dsh-remote tools --json
npx -y @hongmaple0820/dsh-remote call remote_hosts --json '{}'
npx -y @hongmaple0820/dsh-remote call remote_host_test --json '{"host":"prod"}'
```
