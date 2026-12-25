# Remote SSH, SFTP & noVNC (`dsh-remote` v2.11.2)

[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack) [![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community) [![version](https://img.shields.io/badge/version-2.11.2-0284c7.svg)](#) [![license](https://img.shields.io/badge/license-Community%20v2.0-10b981.svg)](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/) [![i18n](https://img.shields.io/badge/i18n-English%20%7C%20%E4%B8%AD%E6%96%87-0ea5e9.svg)](#internationalization) [![MCP Apps](https://img.shields.io/badge/MCP%20Apps-Antigravity%20%C2%B7%20ZCode%20%C2%B7%20Codex-8b5cf6.svg)](#tools--ui)

**SSH exec, SFTP files, tunnels, multi-tab PTY terminals and browser noVNC desktops — one remote operations workbench for your agent.**

**[English](README.md) · [简体中文](README.zh-CN.md)** · [Live Docs Website](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Docs](https://hongmaple0820.github.io/dsh-plugin-pack/#doc/pkg-dsh-remote) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md) · [npm](https://www.npmjs.com/package/@hongmaple0820/dsh-remote) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · [⭐ Star](https://github.com/hongmaple0820/dsh-plugin-pack)

> **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **Upstream:** [github.com/hongmaple0820/dsh-plugin-pack](https://github.com/hongmaple0820/dsh-plugin-pack)
> **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) (published artifacts free, including commercial use; commercial source licensing requires a paid license) · **Commercial licensing:** 2496155694@qq.com
> **Website / Docs:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **Issues:** <https://github.com/hongmaple0820/dsh-plugin-pack/issues>

> **⭐ Star dsh-remote if it saves you time** — [one click on GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) helps more developers find it and shows us what to keep building. Free, and nothing is locked behind it.

![Remote SSH, SFTP & noVNC interface preview](assets/preview-en.svg)

*Interface preview illustration — the live panel follows your host theme and language.*

## What it does

**@hongmaple0820/dsh-remote** turns remote operations into structured `remote_*` tools and a full host workbench. Manage SSH / telnet / RDP / VNC hosts, import `~/.ssh/config`, run single or 10-host cluster commands, browse and edit SFTP files, open local tunnels, drive persistent PTY shells and launch client-free noVNC desktops — all without leaving your agent.

- **Hosts that just work** — Add hosts in the panel or import `~/.ssh/config` in one call; credentials come from config, environment variables or private keys and are never returned to the model.
- **Single & cluster exec** — Run commands on one host or up to 10 in parallel — each with its own exit code, stdout/stderr budget and independent failure handling.
- **Full SFTP workbench** — Browse, search, chmod/chown, mkdir, rename, delete, preview and edit text files inline (≤ 256 KB), with 8 KB chunked upload/download for binaries.
- **Tunnels & interactive PTY** — Local port forwarding managed from the panel, plus persistent `xterm-256color` shells with multi-tab keep-alive.
- **Client-free noVNC desktop** — Open a remote VNC desktop in the browser over the shared daemon; RDP/VNC hosts can also hand off to local clients.
- **Reach beyond one hop** — Jump-host chains for private networks, per-host protocol awareness (ssh / telnet / rdp / vnc) and a warm connection pool with keepalive.

## Tools & UI

Tool profile: core profile exposes 8 tools; the `full` profile unlocks all 17 tools (cluster exec, tunnels, PTY shells, host delete, mkdir).

### Core tools (default `core` profile)

| Tool | What it does |
| --- | --- |
| `remote_hosts` | List hosts (alias, user@host:port, auth mode, availability) plus active pools, tunnels and shells. |
| `remote_host_save` | Create or update a host definition. |
| `remote_host_test` | Test connectivity and authentication for a host. |
| `remote_import_ssh_config` | Import hosts from `~/.ssh/config`. |
| `remote_exec` | Run one command on a host; returns stdout/stderr/exitCode with bounded output. |
| `remote_ls` | List a remote directory over SFTP. |
| `remote_download` | Read a remote text file over SFTP (≤ 64 KB, truncation marked). |
| `remote_upload` | Write a remote file over SFTP from text `content` or a local `localPath` (binary-safe). |

### Additional tools (enable with `full` profile)

| Tool | What it does |
| --- | --- |
| `remote_host_delete` | Remove a host definition. |
| `remote_cluster_exec` | Run the same command on up to 10 hosts in parallel; one failure does not block the rest. |
| `remote_mkdir` | Create a remote directory over SFTP (parents included). |
| `remote_tunnel_open` | Open a local forward `127.0.0.1:localPort → remoteHost:remotePort`. |
| `remote_tunnel_close` | Close a tunnel by id. |
| `remote_tunnel_list` | List active tunnels. |
| `remote_shell_open` | Open a persistent PTY shell (`xterm-256color`, default 120×40). |
| `remote_shell_send` | Write input to a PTY and read back output (bounded). |
| `remote_shell_close` | Close a shell session while keeping the SSH connection pooled. |

Workbench: host list with protocol capability matrix, SFTP browser/editor, multi-tab terminal, tunnel manager and desktop launcher. In-host side panel: `ui://dsh-agent-pack/remote`. 36 HTTP/WS routes including PTY and noVNC WebSockets.

## Quick Start

1. **Install and connect** — Add the marketplace in Claude Code, Codex, ZCode or Antigravity, or start the standalone server:

   ```bash
   npx -y @hongmaple0820/dsh-remote --profile=core
   ```

2. **Add hosts or import your SSH config** — Ask your agent to import existing hosts:

   ```bash
   Import my ~/.ssh/config and list the hosts you found.
   ```

3. **Work through natural language** — Try these prompts:

   - `List my configured SSH hosts and check server health.`
   - `Run df -h on all prod hosts and summarize disk usage.`
   - `Open an interactive shell on app01 and show the last 50 lines of the app log.`
   - `Upload my local build output to /opt/demo on app01 over SFTP.`

4. **Open the full workbench for heavy tasks** — For multi-tab terminals, noVNC desktops or chunked uploads, open the panel in your browser:

   ```bash
   npx -y @hongmaple0820/dsh-agent-pack open --panel=remote
   ```

## Installation

### Requirements

- **Node.js >= 22** — the runtime uses built-in `node:http` and `node:sqlite`, so there is no native build toolchain to compile.
- No DSH installation required — every bundle runs through `npx` and shares one local daemon (`127.0.0.1:47320`).
- Optional: DeepSeek Harness (DSH) if you want the native DSH plugin packages.

### 1. Claude Code

Add this repository as a marketplace and install the bundle:

```bash
claude plugin marketplace add hongmaple0820/dsh-plugin-pack
claude plugin install dsh-remote@dsh-plugin-pack
```

### 2. Codex

Add the marketplace, then enable **dsh-remote** from the plugin picker:

```bash
codex plugin marketplace add hongmaple0820/dsh-plugin-pack
```

### 3. Antigravity (`agy`)

Import `hongmaple0820/dsh-plugin-pack` (or this `plugins/dsh-remote` folder) and enable **Remote SSH, SFTP & noVNC** — the bundle ships `.antigravity-plugin/plugin.json`, `mcp_config.json` and the MCP Apps panel.

### 4. ZCode

Open **Settings → Plugins → Add marketplace**, enter `hongmaple0820/dsh-plugin-pack`, then enable **Remote SSH, SFTP & noVNC**.

### 5. One-click multi-host (recommended)

Preview the exact host config files first, then apply. From a local clone use `node packages/dsh-agent-pack/bin/daemon.mjs connect ...` which installs repository-first; pass `--mode=portable` to force `npx`.

```bash
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-remote --dry-run
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-remote
```

### 6. Standalone CLI / MCP stdio

Run the plugin directly as an MCP stdio server, or open its visual workbench:

```bash
npx -y @hongmaple0820/dsh-remote --profile=core
npx -y @hongmaple0820/dsh-remote open
```

> Native DSH plugin: install `@hongmaple0820/dsh-remote` and enable it in your profile's `cordis.patch.yml`, or let `connect dsh --bundle=dsh-remote` maintain it for you.

## Configuration & Data

| Setting | Default | Notes |
| --- | --- | --- |
| `config.hosts` | — | Host map: `host`, `port`, `user`, `privateKeyPath`, `passwordEnv`, `env`, `group`, `tags`. |
| `defaultTimeoutSec` | `60` | Default command timeout; each tool call can override within 1–600 s. |
| `DSH_REMOTE_HOSTS` | — | Optional extra host list provided through the environment. |
| `passwordEnv` | — | Name of the environment variable holding a host password; secrets never enter model context. |
| Language preference | `localStorage['dsh.remote.lang']` | Manual UI language choice; otherwise follows the host `<html lang>`. |
| Data directory | `~/.dsh-agent-pack/data/plugins/remote/` | Local host cache and state owned by the shared daemon. |

```yaml
- insert:
    - id: dsh-remote
      name: '@hongmaple0820/dsh-remote'
      config:
        hosts:
          app01:
            host: 10.0.0.11
            port: 22
            user: deploy
            privateKeyPath: ~/.ssh/deploy_key
          win01:
            host: 10.0.0.12
            port: 22
            user: appuser
            passwordEnv: DSH_WIN01_PASSWORD
        defaultTimeoutSec: 60
```

## Verification & Troubleshooting

Health checks:

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
npx -y @hongmaple0820/dsh-agent-pack open --panel=remote
```

- **Connection denied** — verify user, key path or `passwordEnv` with `remote_host_test`; private keys must exist on the daemon host.
- **Command timed out** — raise `defaultTimeoutSec` or pass a larger `timeoutSec` (1–600) per call.
- **noVNC panel is blank** — confirm the host is reachable from the daemon and its protocol is `vnc` or `rdp`; check `npx -y @hongmaple0820/dsh-agent-pack doctor`.
- **Terminal does not stream** — make sure only one daemon runs per home directory (`npx -y @hongmaple0820/dsh-agent-pack status`).

## Internationalization

The plugin ships complete `zh` / `en` UI dictionaries (`locale/zh.json`, `locale/en.json`), follows the host `<html lang>` through a `MutationObserver`, remembers manual choices in `localStorage['dsh.remote.lang']` and exposes an instant `EN / 中文` switch in the panel header. This platform guide is available in **English** and **[简体中文](README.zh-CN.md)**.

## ⭐ Star this project

**Star:** If dsh-remote saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using dsh-remote — every Star, issue and idea counts.

## Community

- **Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
- **License:** [DSH Plugin Pack Community License v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE) — published artifacts are free to use, including commercial use; commercial use of the source code requires a paid license.
- **Knowledge base:** [Live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) · [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [Changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)
- **Source & feedback:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · [Issues](https://github.com/hongmaple0820/dsh-plugin-pack/issues) · **Commercial licensing:** 2496155694@qq.com
- **Sponsor:** WeChat Pay / Alipay QR codes are available in the Community section of the [website](https://hongmaple0820.github.io/dsh-plugin-pack/).
- **More products:** <https://scale-os.hongmaple.top/>
- **Community:** WeChat `mapleCx330` · QQ `2496155694` · QQ Group `628043364` (technical exchange only) · X [@hongmaple0820](https://x.com/hongmaple0820) · Bilibili <https://space.bilibili.com/435181713> · WeChat Official Account 「鸿枫技术栈」

![WeChat Official Account 「鸿枫技术栈」](https://raw.githubusercontent.com/hongmaple0820/dsh-plugin-pack/main/docs/assets/wxmp.png)
