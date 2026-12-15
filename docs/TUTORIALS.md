# 教程 · Tutorials

> 面向真实使用场景的逐步操作手册。所有命令均来自本仓库已实现的 CLI，示例可直接复制执行。
> Step-by-step guides for real workflows. Every command below maps to a implemented CLI in this repository.

**作者 / Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **项目官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials> · **更新日志 / Changelog:** [`CHANGELOG.md`](../CHANGELOG.md) · **路线图 / Roadmap:** [`ROADMAP.md`](../ROADMAP.md)

---

## 目录 / Contents

1. [5 分钟单插件上手 / Single plugin in 5 minutes](#1)
2. [一次接入 12 个 Agent 宿主 / Connect 12 Agent hosts](#2)
3. [插件安装、更新与安全卸载 / Install, update & safe uninstall](#3)
4. [体检、漂移修复与离线分发 / Doctor, drift healing & offline bundles](#4)

---

<a id="1"></a>

## 1. 5 分钟单插件上手 / Single plugin in 5 minutes

### 中文

**前置条件**：Node.js ≥ 22。无需提前安装 DSH，也无需克隆仓库。

```bash
# 以 MCP stdio 方式启动单个插件（供 Claude Code / Codex / WorkBuddy 等宿主接入）
npx -y @hongmaple0820/dsh-remote

# 直接打开该插件的完整可视化工作台
npx -y @hongmaple0820/dsh-remote open
```

启动后会自动共用本地唯一的 `dsh-agent-pack` Daemon（默认 `http://127.0.0.1:47320`），插件数据落在 `~/.dsh-agent-pack/data/`。想查看状态：

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
```

### English

**Prerequisites**: Node.js ≥ 22. Neither DSH nor a local clone is required.

```bash
# Start one plugin as an MCP stdio server (for Claude Code / Codex / WorkBuddy hosts)
npx -y @hongmaple0820/dsh-remote

# Open that plugin's full visual Workbench
npx -y @hongmaple0820/dsh-remote open
```

All plugins share one local `dsh-agent-pack` daemon (`http://127.0.0.1:47320` by default); personal data stays in `~/.dsh-agent-pack/data/`. Inspect it with:

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
```

---

<a id="2"></a>

## 2. 一次接入 12 个 Agent 宿主 / Connect 12 Agent hosts

### 中文

**方式 A：交互式向导（推荐）**。在终端直接执行（无参数即进入带品牌横幅的菜单，选择「接入宿主向导」；也可直接 `setup`）：

```bash
npx -y @hongmaple0820/dsh-agent-pack setup
```

向导依次询问：① 要接入的宿主（自动勾选已检测到的宿主，可用编号调整，`a` 全选，回车确认默认）；② 插件包（`dsh-pack-all` 为默认）；③ 安装模式（`auto` 默认，本地/仓库目录优先）；④ 完成后是否打开 Web 工作台。执行前会打印计划摘要，确认后才写入；写入前自动备份原配置。

**方式 B：脚本化 / 非 TTY**。显式指定宿主并加 `--json`，stdout 为纯 JSON：

```bash
npx -y @hongmaple0820/dsh-agent-pack connect \
  claude-code,codex,zcode,antigravity,dsh,workbuddy \
  --bundle=dsh-pack-all --mode=auto --json

# 只想预览会影响哪些文件，不写盘
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
```

支持 5 个原生插件平台（Claude Code / Codex / ZCode / Antigravity / DSH）与 7 个 MCP 连接器宿主（WorkBuddy / Claude Desktop / Cursor / Windsurf / Gemini CLI / Cline / OpenCode）。`mode=auto` 在本地克隆仓库内优先使用本地目录，否则用 `npx` 便携模式；可显式传 `--mode=local` 或 `--mode=portable`。

### English

**Option A: interactive wizard (recommended)**. Run with no arguments for the branded menu and pick *Connect hosts*, or go straight to `setup`:

```bash
npx -y @hongmaple0820/dsh-agent-pack setup
```

The wizard asks: ① hosts (detected hosts pre-checked; type numbers or `a`, Enter accepts defaults); ② bundle (`dsh-pack-all` by default); ③ install mode (`auto` = local/repo-first); ④ whether to open the Web Workbench afterwards. A plan summary is shown before any write, and existing configs are backed up automatically.

**Option B: scripted / non-TTY**. Pass `--json` for pure JSON on stdout:

```bash
npx -y @hongmaple0820/dsh-agent-pack connect \
  claude-code,codex,zcode,antigravity,dsh,workbuddy \
  --bundle=dsh-pack-all --mode=auto --json

# Preview target files without touching disk
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
```

Five native plugin platforms (Claude Code, Codex, ZCode, Antigravity, DSH) and seven MCP connector hosts are supported. `mode=auto` prefers local directories inside a clone and falls back to portable `npx`; override with `--mode=local` / `--mode=portable`.

---

<a id="3"></a>

## 3. 插件安装、更新与安全卸载 / Install, update & safe uninstall

### 中文

先启动本地 Daemon（交互安装会自动拉起，脚本化安装需要显式启动）：

```bash
npx -y @hongmaple0820/dsh-agent-pack start --open
```

交互式安装单个插件（选择 npm 或本地目录、工具暴露级别，确认后安装）：

```bash
npx -y @hongmaple0820/dsh-agent-pack install
# 或直接给出目标
npx -y @hongmaple0820/dsh-agent-pack install @hongmaple0820/dsh-aihot
npx -y @hongmaple0820/dsh-agent-pack install ./packages/dsh-aihot --local
```

更新前先看差异，再决定是否应用：

```bash
npx -y @hongmaple0820/dsh-agent-pack update --check-only --json   # 只检查，纯 JSON
npx -y @hongmaple0820/dsh-agent-pack update                        # TTY 下确认后更新
npx -y @hongmaple0820/dsh-agent-pack update --auto --json          # 脚本化自动更新
```

卸载默认保留个人记忆数据；交互模式下清除数据需要**两次**确认，非 TTY 下必须显式 `--purge-data --yes`：

```bash
npx -y @hongmaple0820/dsh-agent-pack uninstall aihot --dry-run            # 只预览
npx -y @hongmaple0820/dsh-agent-pack uninstall aihot                      # 交互卸载，保留数据
npx -y @hongmaple0820/dsh-agent-pack uninstall aihot --purge-data --yes   # 非 TTY 清除数据
npx -y @hongmaple0820/dsh-agent-pack uninstall-all                        # 全量卸载，默认保留数据
```

### English

Start the local daemon first (interactive install starts it for you; scripted install needs it running):

```bash
npx -y @hongmaple0820/dsh-agent-pack start --open
```

Install a plugin interactively (pick npm or a local directory, tool profile, then confirm):

```bash
npx -y @hongmaple0820/dsh-agent-pack install
# Or pass the target directly
npx -y @hongmaple0820/dsh-agent-pack install @hongmaple0820/dsh-aihot
npx -y @hongmaple0820/dsh-agent-pack install ./packages/dsh-aihot --local
```

Check before applying updates:

```bash
npx -y @hongmaple0820/dsh-agent-pack update --check-only --json   # check only, pure JSON
npx -y @hongmaple0820/dsh-agent-pack update                        # TTY: confirm then apply
npx -y @hongmaple0820/dsh-agent-pack update --auto --json          # scripted auto-update
```

Uninstall preserves personal data by default. Purging needs **two** confirmations in TTY, or explicit `--purge-data --yes` in scripts:

```bash
npx -y @hongmaple0820/dsh-agent-pack uninstall aihot --dry-run            # preview only
npx -y @hongmaple0820/dsh-agent-pack uninstall aihot                      # interactive, keep data
npx -y @hongmaple0820/dsh-agent-pack uninstall aihot --purge-data --yes   # non-TTY purge
npx -y @hongmaple0820/dsh-agent-pack uninstall-all                        # remove all hosts, keep data
```

---

<a id="4"></a>

## 4. 体检、漂移修复与离线分发 / Doctor, drift healing & offline bundles

### 中文

```bash
# 体检并自动修复可修复项（Node / 宿主配置 / 陈旧锁 / 旧数据迁移）
npx -y @hongmaple0820/dsh-agent-pack doctor --fix

# 查看 14 个宿主的接入与 SHA-256 漂移状态
npx -y @hongmaple0820/dsh-agent-pack platform-status

# 仅刷新漂移或过期的宿主插件包（保留用户配置与个人数据）
npx -y @hongmaple0820/dsh-agent-pack update-platforms --json
```

需要离线分发时，按 [`docs/RELEASE.md`](RELEASE.md) 的 `pack` 模式生成 `dist/offline/` 离线整包与 `SHA256SUMS.txt`，在目标机器校验后解压使用。

### English

```bash
# Run diagnostics and auto-repair what is safe to repair
npx -y @hongmaple0820/dsh-agent-pack doctor --fix

# Inspect 14 hosts and their SHA-256 drift state
npx -y @hongmaple0820/dsh-agent-pack platform-status

# Refresh drifted / outdated host bundles only (user config and data preserved)
npx -y @hongmaple0820/dsh-agent-pack update-platforms --json
```

For air-gapped distribution, use the `pack` mode in [`docs/RELEASE.md`](RELEASE.md) to produce `dist/offline/` bundles and `SHA256SUMS.txt`, verify the checksums on the target machine, then unpack.

---

更多入口 / More links：[官网教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题 FAQ](FAQ.md) · [官网 FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [发版指南 RELEASE](RELEASE.md) · [协议 LICENSE](../LICENSE)
