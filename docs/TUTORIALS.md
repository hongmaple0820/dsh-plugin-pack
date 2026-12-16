# 教程 · Tutorials

> 面向真实使用场景的逐步操作手册。所有命令均来自本仓库已实现的 CLI，示例可直接复制执行。
> Step-by-step guides for real workflows. Every command below maps to a CLI that actually exists in this repository.

**作者 / Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **项目官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials> · **更新日志 / Changelog:** [`CHANGELOG.md`](../CHANGELOG.md) · **路线图 / Roadmap:** [`ROADMAP.md`](../ROADMAP.md)

---

## 目录 / Contents

1. [5 分钟单插件上手 / Single plugin in 5 minutes](#1)
2. [一次接入 14 个 Agent 宿主 / Connect 14 Agent hosts](#2)
3. [插件安装、更新与安全卸载 / Install, update & safe uninstall](#3)
4. [体检、漂移修复与离线分发 / Doctor, drift healing & offline bundles](#4)

---

## 运行链路 / How the pieces fit

![本地优先运行链路](assets/install-flow.svg)

```text
CLI / npx  ──MCP stdio──▶  the local daemon (127.0.0.1:47320)
     │                            │                     │
     │                      Streamable HTTP / SSE   14 个宿主适配器
     │                            │                     │
     └──────────────────────▶  ~/.dsh-agent-pack/data/  ◀── 用户数据始终留在本机
```

图上三件事：CLI 只负责发起动作；常驻 Daemon 统一承载插件与宿主通信；个人数据只写本机目录。
The diagram shows three things: the CLI only starts actions, one local daemon carries all plugin/host traffic, and personal data never leaves the machine.

---

<a id="1"></a>

## 1. 5 分钟单插件上手 / Single plugin in 5 minutes

### 中文

**前置条件**：Node.js ≥ 22；无需提前安装 DSH，也无需克隆仓库。`npx -y` 会直接拉取已发布制品。

```bash
# 以 MCP stdio 方式启动单个插件（供 Claude Code / Codex / WorkBuddy 等宿主接入）
npx -y @hongmaple0820/dsh-remote

# 直接打开该插件的完整可视化工作台（另开一个终端执行）
npx -y @hongmaple0820/dsh-remote open
```

**预期结果**：第一条命令stdout 保持安静，只走 JSON-RPC 协议；第二条命令打开本地 Web 工作台，终端显示监听地址。所有插件共用唯一 Daemon（默认 `http://127.0.0.1:47320`），数据落在 `~/.dsh-agent-pack/data/`。

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
```

**注意事项 / 回滚**：MCP stdio 模式下不要向 stdout 打印任何内容，否则宿主会断开连接；需要排查时用 `doctor --json`，结果走纯 JSON。若端口被占用，用 `npx -y @hongmaple0820/dsh-agent-pack stop` 结束旧 Daemon 后重跑；这不会删除数据。

### English

**Prerequisites**: Node.js ≥ 22. Neither DSH nor a local clone is required; `npx -y` fetches the published artifact.

```bash
# Start one plugin as an MCP stdio server (for Claude Code / Codex / WorkBuddy hosts)
npx -y @hongmaple0820/dsh-remote

# Open that plugin's full visual Workbench (run in a second terminal)
npx -y @hongmaple0820/dsh-remote open
```

**Expected result**: the first command keeps stdout silent (JSON-RPC only); the second opens the local Web Workbench and prints its listen address. All plugins share one daemon (`http://127.0.0.1:47320` by default); data stays in `~/.dsh-agent-pack/data/`.

```bash
npx -y @hongmaple0820/dsh-agent-pack status
npx -y @hongmaple0820/dsh-agent-pack doctor
```

**Notes / rollback**: never print to stdout in MCP stdio mode or the host will drop the connection; use `doctor --json` for machine-readable diagnostics. If the port is busy, run `npx -y @hongmaple0820/dsh-agent-pack stop` and retry — no data is removed.

---

<a id="2"></a>

## 2. 一次接入 14 个 Agent 宿主 / Connect 14 Agent hosts

### 中文

**前置条件**：Node.js ≥ 22；对目标宿主配置目录有写权限。命令会先备份原配置再写入。

**方式 A：交互式向导（推荐）**。在终端直接执行（无参数即进入带品牌横幅的菜单，选择「接入宿主向导」；也可直接 `setup`）：

```bash
npx -y @hongmaple0820/dsh-agent-pack setup
```

向导依次询问：① 要接入的宿主（自动勾选已检测到的宿主，可用编号调整，`a` 全选，回车确认默认）；② 插件包（`dsh-pack-all` 为默认）；③ 安装模式（`auto` 默认，本地/仓库目录优先）；④ 完成后是否打开 Web 工作台。执行前会打印计划摘要，确认后才写入。

**方式 B：脚本化 / 非 TTY**。显式指定宿主并加 `--json`，stdout 为纯 JSON：

```bash
npx -y @hongmaple0820/dsh-agent-pack connect \
  claude-code,codex,zcode,antigravity,dsh,workbuddy \
  --bundle=dsh-pack-all --mode=auto --json

# 只想预览会影响哪些文件，不写盘
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
```

**预期结果**：`--dry-run` 只输出即将写入的文件清单，磁盘不变；正式执行后每个宿主的配置里出现指向本地 Daemon 的 MCP 条目，终端给出成功 / 跳过 / 警告汇总。

支持 8 个原生插件平台（Claude Code / Codex / ZCode / Antigravity / DSH / Magpie / Orca / OpenCode）与 6 个 MCP 连接器宿主（WorkBuddy / Claude Desktop / Cursor / Windsurf / Gemini CLI / Cline），合计 14 个。`mode=auto` 在本地克隆仓库内优先使用本地目录，否则用 `npx` 便携模式；可显式传 `--mode=local` 或 `--mode=portable`。

**注意事项 / 回滚**：若只想撤销接入，用 `disconnect all --bundle=dsh-pack-all --dry-run` 预览，再去掉 `--dry-run` 执行；原配置备份保留在宿主配置目录，可手工恢复。

### English

**Prerequisites**: Node.js ≥ 22 and write access to the host config directories. Existing configs are backed up before any write.

**Option A: interactive wizard (recommended)**. Run with no arguments for the branded menu and pick *Connect hosts*, or go straight to `setup`:

```bash
npx -y @hongmaple0820/dsh-agent-pack setup
```

The wizard asks: ① hosts (detected hosts pre-checked; type numbers or `a`, Enter accepts defaults); ② bundle (`dsh-pack-all` by default); ③ install mode (`auto` = local/repo-first); ④ whether to open the Web Workbench afterwards. A plan summary is shown before any write.

**Option B: scripted / non-TTY**. Pass `--json` for pure JSON on stdout:

```bash
npx -y @hongmaple0820/dsh-agent-pack connect \
  claude-code,codex,zcode,antigravity,dsh,workbuddy \
  --bundle=dsh-pack-all --mode=auto --json

# Preview target files without touching disk
npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --dry-run
```

**Expected result**: `--dry-run` prints only the target file list and changes nothing; a real run adds a local-daemon MCP entry to each host config and ends with a success / skipped / warning summary.

Eight native plugin platforms (Claude Code, Codex, ZCode, Antigravity, DSH, Magpie, Orca, OpenCode) and six MCP connector hosts (WorkBuddy, Claude Desktop, Cursor, Windsurf, Gemini CLI, Cline) are supported — 14 in total. `mode=auto` prefers local directories inside a clone and falls back to portable `npx`; override with `--mode=local` / `--mode=portable`.

**Notes / rollback**: to undo, preview with `disconnect all --bundle=dsh-pack-all --dry-run`, then drop `--dry-run` to apply. Original configs stay as backups in each host config directory and can be restored manually.

---

<a id="3"></a>

## 3. 插件安装、更新与安全卸载 / Install, update & safe uninstall

### 中文

**前置条件**：Node.js ≥ 22；交互安装会自动拉起 Daemon，脚本化安装需要显式启动。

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

**预期结果**：安装 / 更新 / 卸载结束都会打印结果总结（成功项、跳过项、警告、下一步命令），非 TTY 下输出可直接 `JSON.parse`。`~/.dsh-agent-pack/data/` 在普通卸载后仍然存在。

**注意事项 / 回滚**：更新采用隔离版本槽，挂载失败自动回退到旧版本；误卸载后重新执行 `install` 即可恢复插件，数据目录无需重建。`--purge-data` 不可逆，执行前先备份数据目录。

### English

**Prerequisites**: Node.js ≥ 22. Interactive install starts the daemon for you; scripted install needs it running.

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

**Expected result**: every flow ends with a summary (succeeded / skipped / warnings / next command); in non-TTY mode stdout is directly parseable JSON. `~/.dsh-agent-pack/data/` still exists after a normal uninstall.

**Notes / rollback**: updates install into an isolated slot and roll back automatically if mounting fails. After an accidental uninstall, re-run `install` — the data directory does not need rebuilding. `--purge-data` is irreversible; back up the data directory first.

---

<a id="4"></a>

## 4. 体检、漂移修复与离线分发 / Doctor, drift healing & offline bundles

### 中文

**前置条件**：Node.js ≥ 22；`doctor --fix` 只修复可安全修复项，不会覆盖个人数据。

```bash
# 体检并自动修复可修复项（Node / 数据目录权限 / 陈旧锁 / 端口占用 / 宿主配置备份 / 更新源连通性）
npx -y @hongmaple0820/dsh-agent-pack doctor --fix

# 断网环境跳过更新源探测
npx -y @hongmaple0820/dsh-agent-pack doctor --offline

# 查看 14 个宿主的接入与 SHA-256 漂移状态
npx -y @hongmaple0820/dsh-agent-pack platform-status

# 仅刷新漂移或过期的宿主插件包（保留用户配置与个人数据）
npx -y @hongmaple0820/dsh-agent-pack update-platforms --json
```

**预期结果**：`doctor` 逐项列出检查结论——Node.js 版本与内置 `node:sqlite`、插件数据目录读写权限、Daemon 锁与端口占用、已连接宿主的配置备份（`*.dsh-backup.*`）、更新源连通性（默认探测，`--offline` 跳过）；`--fix` 只修复缺失目录、陈旧锁、旧数据迁移与缺失的宿主配置备份，不覆盖个人数据；`platform-status` 给出每个宿主的接入状态与 SHA-256 是否漂移；`update-platforms` 只重写漂移项并在结束时汇总。

需要离线分发时，按 [`docs/RELEASE.md`](RELEASE.md) 的 `pack` 模式生成 `dist/offline/` 离线整包与 `SHA256SUMS.txt`，在目标机器校验后解压使用。

**注意事项 / 回滚**：`update-platforms --dry-run` 可先看将重写哪些宿主；若刷新后宿主行为异常，用 `connect <host> --mode=local` 重新指向本地目录，或从宿主的备份配置恢复。

### English

**Prerequisites**: Node.js ≥ 22. `doctor --fix` repairs only safe items and never overwrites personal data.

```bash
# Run diagnostics and auto-repair what is safe to repair
npx -y @hongmaple0820/dsh-agent-pack doctor --fix

# Skip the update-source probe when offline
npx -y @hongmaple0820/dsh-agent-pack doctor --offline

# Inspect 14 hosts and their SHA-256 drift state
npx -y @hongmaple0820/dsh-agent-pack platform-status

# Refresh drifted / outdated host bundles only (user config and data preserved)
npx -y @hongmaple0820/dsh-agent-pack update-platforms --json
```

**Expected result**: `doctor` lists every check — Node.js version & built-in `node:sqlite`, plugin data directory read/write permissions, daemon lock & port occupancy, config backups for connected hosts (`*.dsh-backup.*`) and update-source reachability (probed by default, skipped with `--offline`); `--fix` only repairs missing directories, stale locks, legacy data migration and missing host config backups, never overwriting personal data; `platform-status` reports each host's connection state and SHA-256 drift; `update-platforms` rewrites only drifted entries and ends with a summary.

For air-gapped distribution, use the `pack` mode in [`docs/RELEASE.md`](RELEASE.md) to produce `dist/offline/` bundles and `SHA256SUMS.txt`, verify the checksums on the target machine, then unpack.

**Notes / rollback**: run `update-platforms --dry-run` first to see which hosts would be rewritten. If a refreshed host misbehaves, run `connect <host> --mode=local` to point it back at the local directory, or restore from the host's backed-up config.

---

更多入口 / More links：[官网站内文档中心](https://hongmaple0820.github.io/dsh-plugin-pack/#docs) · [官网教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) · [常见问题 FAQ](FAQ.md) · [官网 FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq) · [发版指南 RELEASE](RELEASE.md) · [协议 LICENSE](../LICENSE)
