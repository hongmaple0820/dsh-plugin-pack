# Multi-Agent 插件化与可视化面板架构提案（v1.0）

> **文档状态**：Approved for Phase 1 PoC（2026-12-02 决策已拍板）  
> **创建日期**：2026-12-02  
> **适用仓库**：`dsh-plugin-pack`（`@hongmaple0820/dsh-*`）  
> **独立运行时包名**：`@hongmaple0820/dsh-agent-pack`（`packages/dsh-agent-pack`）  
> **首要落地宿主（P0/P1）**：**Antigravity (`agy`)** · **Claude Code** · **Codex** · **ZCode**（100% 向后兼容 **DSH 原版**）  
> **预留扩展宿主（P2）**：VS Code · WorkBuddy · OpenCode

> **一句话结论**  
> 现有 4 款核心功能插件（`dsh-aihot`、`dsh-wxmp`、`dsh-remote`、`dsh-cicd`）天然具备「**工具契约 + HTTP/WS 路由 + 零构建 React UI**」三段式解耦结构。我们**不需要重写业务逻辑或 22,000+ 行前端代码**，只需构建一层**单一本地常驻微内核 Daemon（`agent-pack-daemon`）+ 通用 Web Shell + 多宿主薄打包层（Plugin Manifest + MCP Apps）**，即可一次开发、同时支持 **Antigravity、Claude Code、Codex、ZCode** 与 **DSH**，并实现动态插件化管理与完整可视化面板。

---

## 1. 背景与目标

### 1.1 痛点与动因
当前 `dsh-plugin-pack` 的 6 款插件（共 81 个 AI 工具、130+ HTTP/WS 路由、5 套完整可视化面板）绑定在 DeepSeek Harness（DSH / Cordis）运行时中。用户在日常开发中往往并行使用多个 AI Agent 宿主——尤其是 **Antigravity (`agy`)**、**Claude Code**、**Codex** 和 **ZCode**——希望获得：
1. **跨 Agent 复用**：同一个远程主机列表、同一套 CI/CD 流水线与构建日志、同一个微信公众号订阅库和 AI 资讯源，在任意 Agent 中随时调用且状态互通。
2. **真正的插件化**：按需启用/禁用插件、动态加载本地或 npm 插件包、控制暴露给模型的工具数量（避免 79 个工具一次性吃爆上下文 Token）。
3. **统一可视化面板**：不仅能通过文本工具调用，还要支持「**宿主内嵌交互面板（MCP Apps）+ 全功能独立 Web 工作台（支持 noVNC / PTY / SFTP 分块上传 / 实时日志 WS）**」两级体验。
4. **零破坏兼容**：现有 `@hongmaple0820/dsh-*` 在 DSH 中继续原样运行，不维护两套分叉业务代码。

### 1.2 核心非目标（明确不做）
- ❌ 不为每个 Agent 单独重写一套业务插件逻辑或 UI 组件库。
- ❌ 不让每个 Agent 各自通过 `stdio` 启动独立的重状态后端进程（会导致 SQLite 锁冲突、微信限频多实例打架、SSH/noVNC 无法共享）。
- ❌ 不在第一阶段把 `dsh-sidebar-layout` 强行移植成其他宿主的 DOM 补丁（宿主前端 DOM 各不相同，维护成本极高）。

---

## 2. 现有代码库资产与宿主耦合审计

以下结论全部基于当前仓库源码实测（对照 `test/mount.mjs` 与各包入口）：

### 2.1 现有插件分层评估

| 分层 | 包名 | 资产规模 | 对 DSH Host 的真实耦合 | 跨 Agent 策略 |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1<br>（直接挂载，零重写）** | `dsh-aihot` | 8 工具 · 12 路由 · `client.js` (2,941 行) | `ctx.tools` + `ctx.get('webServer')`；无持久化状态 | **P0 首发验证包**，直接挂入 Universal Runtime |
| | `dsh-wxmp` | 21 工具 · 32 路由 · `client.js` (6,738 行) | `ctx.tools` + `webServer` + 可选 `storage` 域（`lib/store.js:40-51` 缺失时试 `better-sqlite3` 后退内存）+ 可选 `timer` | **P0 直接挂载**；Universal Runtime 用 Node 22 内置 `node:sqlite` 提供 `storage` 域，实现零改动持久化 |
| | `dsh-remote` | 13 工具 · 36 路由 + WS (`vnc-ws`) · `client.js` (4,764 行) | `ctx.tools` + `webServer` + `webServer.registerUpgrade`（`index.js:2948-2959`） | **P0 直接挂载**；Daemon HTTP 服务实现 `registerUpgrade` 即可支持 noVNC 与 PTY |
| | `dsh-cicd` | 37 工具 · 50 路由 + WS (`log-ws`) + Runner v2 `handler` · `client.js` (7,792 行) | `ctx.tools` + `webServer`（含 `port` / `handler` / `registerUpgrade`）+ Node 22 原生 `node:sqlite`；调 `dsh-remote` 走 `http://127.0.0.1:${port}/api/plugins/remote/*`（`index.js:2237`） | **P0 直接挂载**；同一 Daemon 端口下，`dsh-cicd` 与 `dsh-remote` 天然互通；前端对 `sessions`/`layout`/`betterSidebar` 的注入均已做可选降级（`client.js:7733-7769`） |
| **Tier 2<br>（抽象升级）** | `dsh-user-data-backup` | 2 工具 · 设置页 | 强依赖 `@deepseek-ai/dsh-session/types`、`@deepseek-ai/dsh-client-ui-primitives`、`ctx.settings`、`ctx.agents`（`src/host.js:2-8,96-98`） | **P2 演进**：抽离「Agent Profile Adapter」，升级为**多 Agent 配置与 Skills 云同步管家**（支持 DSH / Claude Code / Codex / Antigravity / ZCode 目录快照与脱敏） |
| **Tier 3<br>（宿主专属）** | `dsh-sidebar-layout` | 纯前端 DOM 增强 (`client.js` 3,385 行) | 依赖 DSH Web 侧栏 DOM 与 `ctx.sessions`/`uiSession`/`uiWorkspace`/`layout` | **保留在 DSH**；其多视图导航、状态徽标与暗亮设计语言沉淀为通用 Web Shell 壳 |

### 2.2 现有 Host 契约（实测全集）
所有 Tier 1 插件（`dsh-aihot`、`dsh-wxmp`、`dsh-remote`、`dsh-cicd`）只消费以下 6 个宿主能力：

1. **`ctx.tools.register(def)`**
   - `def = { name, description, parameters (JSON Schema), output: { schema, render(args, value) }, execute(args, { signal }) }`
   - 返回 disposer（函数或 `{ dispose() }`）。
2. **`ctx.get('webServer')`**
   - `port: number`、`getOrigin(): string`
   - `register({ kind: 'exact' | 'prefix', path, auth?, resource?(Request) -> Promise<Response>, handler?(IncomingMessage, ServerResponse) })`
   - `registerUpgrade({ path, handler(IncomingMessage, Duplex, Buffer) })`
3. **`ctx.get('profileContext')`**
   - `{ home: string, dir: string, name: string }`（插件数据落盘根目录）
4. **`ctx.get('storage')`**（仅 `dsh-wxmp` 可选使用，`lib/store.js:59-155`）
   - `storage.open(spec)` 或 `storage.domain.open(spec)` → `Promise<Domain>`
   - `domain.table(tableName)` → `{ entries(): Iterable<[string, any]>, put(k, v): Promise<void>, delete(k): Promise<void> }`
   - `domain.close(): Promise<void>`
5. **`ctx.get('timer')`**（仅 `dsh-wxmp` 可选定时轮询）
6. **生命周期与日志**：`ctx.inject(deps, fn)`、`ctx.effect(fn)`、`ctx.on(...)`、`ctx.logger`

### 2.3 现有 Client 契约（实测全集）
所有 Tier 1 插件的 `client.js`（共 22,235 行）遵循完全统一的零构建前端协议：
1. 模块加载器：`window.__ModuleLoader__.load({ id, factory(require) })`
2. 运行时依赖：仅 `require('react')` 与 `require('react-dom')`，不使用 JSX 编译器、不依赖 DSH 私有组件库。
3. 视图挂载：`ctx.slots.inject('sidebar.panellist', ...)` 与 `ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, PanelPage))`。
4. 样式与语言：颜色全部引用 `--dsw-alias-*` / `--dsw-radius-*` / `--ds-font-family-code` CSS 变量；语言监听 `document.documentElement.lang`（`MutationObserver`）+ `localStorage` 独立覆盖。
5. 数据通道：同源 HTTP（`/api/plugins/<name>/*`）与同源 WebSocket（`/api/plugins/remote/vnc-ws`、`/api/plugins/cicd/log-ws`）。

---

## 3. 目标宿主生态与集成规格（围绕 4 大主力宿主）

2026 年主流 Agent 生态已在三个标准上形成交集：
- **工具层**：Model Context Protocol（MCP：`Streamable HTTP` + `stdio`）
- **交互面板层**：**MCP Apps**（`SEP-1865` / `io.modelcontextprotocol/ui`，`ui://` 沙箱 iframe + `postMessage` JSON-RPC 2.0，SDK `@modelcontextprotocol/ext-apps`）
- **分发打包层**：声明式 Plugin Marketplace（将 MCP Server + Skills + Rules/Hooks + UI 清单打包为一站式安装包）

### 3.1 四大优先宿主（用户当前持有）精确适配表

| 维度 | Antigravity (`agy`) | Claude Code | Codex | ZCode |
| :--- | :--- | :--- | :--- | :--- |
| **优先级** | **P0** | **P0** | **P0** | **P1** |
| **插件清单格式** | `plugin.json` + `mcp_config.json` + `skills/*/SKILL.md` + `rules/` + `hooks.json` | `.claude-plugin/plugin.json` + `.claude-plugin/marketplace.json` + `.mcp.json` + `skills/` | Codex Plugin 目录（`Skills` + `Apps` + `MCP` 配置，支持本地/Git 仓库市场） | ZCode Plugin 包（`Skills` + `/` Commands + Hooks + MCP Server + UI Plugin） |
| **安装 / 调试方式** | `agy plugin install` / Customizations → Marketplace / 本地插件目录 | `claude plugin marketplace add <repo>` → `claude plugin install` / `/plugin` 面板 | `codex plugin marketplace add` / Codex Desktop App 插件目录 | ZCode Plugin Marketplace（本地/私有/社区插件） |
| **MCP 接入方式** | 优先 **Streamable HTTP** 直连本地 Daemon；兜底 `stdio` 代理桥 | 优先 **Streamable HTTP** 或 `stdio` 代理桥（`.mcp.json`） | Streamable HTTP / `stdio` 代理桥 | 内置 MCP Server（`stdio` 代理桥或 HTTP） |
| **宿主内嵌可视化面板** | **最强**：原生支持标准 MCP Apps（对话内嵌）+ `com.google.antigravity/ui` 扩展（侧栏 `aux_pane`、整页 `global`、文件视图 `file`） | 终端 CLI 靠 `/plugin` + `workbench_open` 拉起完整 Web 工作台；Claude Desktop / IDE 侧支持 MCP Apps 卡片 | Codex Desktop App 原生支持 **MCP Apps** 交互面板与侧栏视图 | **原生 UI Plugins**：基于 `@modelcontextprotocol/ext-apps` 直接在对话旁侧栏/画布渲染交互面板 |
| **重交互能力（noVNC / PTY / 大文件分块）** | 面板右上角一键跳转独立 Web Workbench（或整页 `global` 视图内桥接） | 一键打开本地 Web Workbench（`http://127.0.0.1:<port>/#/...`） | 一键打开本地 Web Workbench | 轻量面板走 MCP Apps 侧栏，重交互一键跳转本地 Web Workbench |

### 3.2 预留扩展宿主（P2，架构天然兼容）
- **VS Code**：薄壳 VSIX 扩展（`ActivityBar WebviewView` + `WebviewPanel` 全页加载通用 Web Shell，映射 `--vscode-*` 到 `--dsw-alias-*` + `McpServerDefinitionProvider` 自动注册 Daemon MCP）。
- **WorkBuddy**：复用 Claude/通用 Plugin 清单结构 + MCP Apps 对话内 Widget。
- **OpenCode (v2.2+)**：单 npm 包桥接 `server`（连 Daemon）+ `gui`（挂 Web Shell 面板）。

---

## 4. 总体架构设计

### 4.1 核心原则：Single Local Daemon（单权威内核）

> **核心不变量 #1**：同一台机器上，无论同时打开多少个 Agent（Antigravity + Claude Code + Codex + ZCode），永远只有 **1 个权威本地 Daemon 实例** 持有 SQLite 锁、SSH 连接池、微信限频器与定时调度器。

```text
  Antigravity (agy)        Claude Code           Codex                 ZCode
  ┌───────────────┐     ┌───────────────┐   ┌───────────────┐    ┌───────────────┐
  │ plugin.json   │     │ .claude-plugin│   │ codex plugin  │    │ zcode plugin  │
  │ + aux_pane UI │     │ + .mcp.json   │   │ + SKILL.md    │    │ + MCP Apps UI │
  └───────┬───────┘     └───────┬───────┘   └───────┬───────┘    └───────┬───────┘
          │ Streamable HTTP     │ stdio-bridge      │ HTTP/stdio         │ stdio-bridge
          │ 或 stdio-bridge     │ (自动拉起 Daemon)  │                    │
          └─────────────────────┴─────────┬─────────┴────────────────────┘
                                          ▼
  ┌──────────────────────────────────────────────────────────────────────────────┐
  │                 @hongmaple0820/agent-pack-daemon (127.0.0.1:47320)           │
  │                                                                              │
  │  ┌────────────────────┐  ┌────────────────────────┐  ┌────────────────────┐  │
  │  │  Plugin Manager    │  │    MCP Hub & Router    │  │  Web & WS Gateway  │  │
  │  │  • 动态发现/启停    │  │  • /mcp (聚合入口)      │  │  • /api/plugins/*  │  │
  │  │  • 配置热重载       │  │  • /mcp/:pluginId      │  │  • WS Upgrade 路由  │  │
  │  │  • 依赖拓扑加载     │  │  • core/full 工具档位   │  │  • Token 鉴权中间件 │  │
  │  │  • 生命周期隔离     │  │  • ui:// MCP Apps 资源 │  │  • Web Workbench 壳│  │
  │  └─────────┬──────────┘  └───────────┬────────────┘  └─────────┬──────────┘  │
  │            │                         │                         │             │
  │            ▼                         ▼                         ▼             │
  │  ┌────────────────────────────────────────────────────────────────────────┐  │
  │  │                    UniversalCtx (DSH / Cordis 兼容垫片)                 │  │
  │  │  tools │ webServer (+upgrade) │ storage (node:sqlite) │ profileContext │  │
  │  └───────────────────────────────────┬────────────────────────────────────┘  │
  │                                      │ 原样 import('.../index.js').apply(ctx) │
  │        ┌──────────────────┬──────────┴──────────┬──────────────────┐         │
  │        ▼                  ▼                     ▼                  ▼         │
  │   [dsh-aihot]        [dsh-wxmp]            [dsh-remote]       [dsh-cicd]     │
  │   (8 tools/12 API)   (21 tools/32 API)     (13 tools/36 API)  (37 tools/50)  │
  └──────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 关键不变量（Architecture Invariants）
1. **单实例防重入**：Daemon 启动时在 `~/.agent-pack/daemon.lock` 写入 `{ pid, port, token, startedAt }`；`stdio-bridge` 启动时先检查锁与 `/healthz`，若已在运行则直接复用，若未运行则以 detached 模式拉起 Daemon 再转发 JSON-RPC。
2. **零侵入兼容 DSH**：现有 `packages/dsh-*/index.js` 与 `packages/dsh-*/client.js` 保持 DSH 契约不变，仍通过 `node test/mount.mjs` 全部校验；任何跨 Agent 增强只做**加法**。
3. **工具预算可控**：默认不把 79 个工具一次性暴露给模型，必须支持「按插件分路挂载」与「`core` / `full` 工具档位」。
4. **回环安全优先**：Daemon 严格监听 `127.0.0.1`（禁止 `0.0.0.0`），写操作、MCP 端点与非同源 WebSocket 全部受 `sessionToken` 或 Origin 白名单保护。
5. **插件故障隔离**：单个插件 `apply()` 抛错或路由异常不得拖垮 Daemon 与其他已加载插件（`PluginHost` 捕获并标记该插件状态为 `error`，可在管理面板查看堆栈与重载）。

---

## 5. 核心模块详细设计

### 5.1 `UniversalCtx`（DSH/Cordis 兼容运行时）

封装在 `packages/agent-pack-daemon/lib/universal-ctx.js`，完整实现 §2.2 审计出的宿主接口：

| 服务 | 实现细节 | 依赖 |
| :--- | :--- | :--- |
| `tools` | 收集每个插件注册的 `{ name, description, parameters, output, execute }`，按 `pluginId` 分组索引，支持卸载时精确清理并触发 MCP `notifications/tools/list_changed` | 无（纯内存 Registry） |
| `webServer` | 基于 `node:http` 实现：`port`、`getOrigin()`、`register(route)`（自动把 Node `IncomingMessage` 转为标准 Web `Request` 喂给 `route.resource`，把返回的 Web `Response` 写回 `ServerResponse`；`route.handler` 直接透传原始 `req, res`）、`registerUpgrade({ path, handler })` | Node 22 内置 `node:http` |
| `storage` | 基于 Node 22 原生 `node:sqlite`（`DatabaseSync`）实现 DSH `DomainFacility`：每个 domain 对应 `~/.agent-pack/data/storage-<domain>.sqlite3`，单表 `kv(tbl TEXT, k TEXT, v TEXT, PRIMARY KEY(tbl, k))`，完整实现 `open(spec)`、`domain.table(name).entries()/put()/delete()`、`domain.close()` | Node 22 内置 `node:sqlite` |
| `profileContext` | 返回 `{ home: dataRoot, dir: join(dataRoot, 'profiles', 'default'), name: 'default' }`（支持环境变量 `AGENT_PACK_HOME` 覆盖，默认 `~/.agent-pack`） | Node `node:path` |
| `inject / effect` | 复用简化版依赖就绪通知机制（比 `test/mount.mjs` 增加服务就绪广播与卸载时逆序 `dispose` 清理），保证延迟注入 `webServer`/`storage` 的插件行为与 DSH 100% 一致 | 零外部依赖 |

> **实测收益**：有了 `node:sqlite` 的 `storage` 域实现后，`dsh-wxmp/lib/store.js` 不改一行代码即可在非 DSH 环境下获得完整持久化能力；`dsh-cicd` 与 `dsh-remote` 挂在同一 `webServer.port` 下，`dsh-cicd` 发起部署自动发现 `http://127.0.0.1:<port>/api/plugins/remote/*`，零配置打通。

### 5.2 插件化体系与清单规范（Plugin Registry & Manifest）

为了让这套框架不仅跑官方 4 款插件，也能**动态接入社区/自研第三方插件**：

#### 5.2.1 `package.json` 扩展字段 `"agentPack"`（与 `"dsh"` 共存）
```json
{
  "name": "@hongmaple0820/dsh-remote",
  "version": "2.8.0",
  "agentPack": {
    "id": "remote",
    "category": "ops",
    "routePrefix": "/api/plugins/remote",
    "capabilities": ["tools", "http", "ws", "panel", "mcpApp"],
    "toolProfiles": {
      "core": ["remote_hosts_list", "remote_exec", "remote_sftp_list", "remote_sftp_read"],
      "full": "*"
    },
    "mcpApp": {
      "resourceUri": "ui://agent-pack/remote",
      "preferredSurface": "aux_pane",
      "entry": "./mcp-app.html"
    }
  }
}
```
- **向后兼容**：如果某个旧版 `dsh-*` 包没有写 `"agentPack"` 字段，Daemon 根据 `package.json` 的 `dsh` 字段和包名自动推导默认配置（默认 `toolProfiles.full = "*"`），开箱即用。

#### 5.2.2 本地插件配置 `~/.agent-pack/plugins.json`
```json
{
  "port": 47320,
  "theme": "auto",
  "lang": "zh",
  "plugins": [
    { "id": "aihot",  "source": "@hongmaple0820/dsh-aihot",  "enabled": true,  "toolProfile": "core", "config": {} },
    { "id": "wxmp",   "source": "@hongmaple0820/dsh-wxmp",   "enabled": true,  "toolProfile": "core", "config": {} },
    { "id": "remote", "source": "@hongmaple0820/dsh-remote", "enabled": true,  "toolProfile": "full", "config": {} },
    { "id": "cicd",   "source": "@hongmaple0820/dsh-cicd",   "enabled": false, "toolProfile": "core", "config": {} }
  ]
}
```
支持三种 `source`：
1. Workspace 相对路径（开发模式）；
2. 本地绝对目录路径（私有插件）；
3. npm 包名（通过管理面板或 CLI 安装至 `~/.agent-pack/node_modules`）。

### 5.3 MCP Hub 与上下文 Token 优化设计

针对「79 个工具一次性暴露消耗 15k–25k tokens」的问题，设计三层治理机制：

1. **按需分路 MCP 端点**：
   - 聚合端点：`http://127.0.0.1:47320/mcp`（仅暴露 `enabled: true` 插件且按其 `toolProfile` 过滤后的工具）
   - 单插件端点：`http://127.0.0.1:47320/mcp/aihot`、`/mcp/wxmp`、`/mcp/remote`、`/mcp/cicd`（允许用户在不同 Agent 或不同项目里只挂载需要的插件，如在写文章的工作区只挂 `wxmp` + `aihot`）
2. **工具档位（`core` / `full` / `workbench-only`）**：
   - `core`：每插件仅暴露 3–6 个最高频工具（4 个插件全开总计约 **18 个工具**，token 占用 < 3k）。
   - `full`：暴露全部 79 个工具。
   - `workbench-only`：不向模型暴露细粒度工具，仅保留 `workbench_open` + 可视化面板（纯 UI 使用场景，0 额外上下文开销）。
3. **内置元工具（Meta Tools，常驻 3 个）**：
   - `agent_pack_status`：查看 Daemon 端口、已安装插件启停状态、健康状态。
   - `agent_pack_toggle_plugin`：动态启停某个插件或切换 `core`/`full` 档位（触发 MCP `tools/list_changed` 热更新，无需重启 Agent）。
   - `agent_pack_open_panel`：打开或返回指定插件的完整可视化面板深链（如 `http://127.0.0.1:47320/#/cicd/projects/demo`），在支持 MCP Apps 的宿主中同时携带 `_meta.ui.resourceUri` 触发内嵌面板渲染。

### 5.4 `stdio-bridge`（零配置单实例透明桥）

很多用户习惯在 `.mcp.json` / `mcp_config.json` 中配一条 `command: npx -y @hongmaple0820/agent-pack-mcp` 命令，不希望手工启动后台服务。

`agent-pack-mcp`（极薄的 `stdio-bridge` CLI，约 120 行）执行流程：
1. 读取 `~/.agent-pack/daemon.lock`，向 `http://127.0.0.1:<port>/healthz` 发 300ms 超时探活。
2. 若未运行：以 `spawn(process.execPath, [daemonEntry], { detached: true, stdio: 'ignore' })` + `unref()` 自动拉起常驻 Daemon，轮询等待就绪（≤ 3s）。
3. 将标准输入/输出的 MCP JSON-RPC 帧透传至 Daemon 的 `/mcp`（或通过 `--plugins=aihot,remote` 指定子集），附带本地 `sessionToken`。
4. 当 Agent 退出关闭 `stdin` 时，仅退出桥接进程；Daemon 保持后台常驻（可配置空闲自动休眠或常驻托盘）。

---

## 6. 两级可视化面板架构

### 6.1 Level 1：通用独立 Web Workbench（100% 满血复用现有 4 套面板）

Daemon 在 `http://127.0.0.1:47320/` 直接托管零构建的 **Universal Web Shell**（无需 Vite/Webpack 运行时，仅打包静态 React 18 UMD 与 ~200 行壳脚本）：

1. **宿主垫片（`shell-loader.js`）**：
   - 提供 `window.__ModuleLoader__`，维护模块表 `{ react, 'react-dom' }`。
   - 构造最小前端 `ctx`：`ctx.slots.inject / register`、`ctx.effect`、`ctx.inject`（对 `sessions`/`layout`/`betterSidebar` 等 DSH 专属服务安全忽略）。
   - 动态加载 `/plugins/:id/client.js`，自动收集每个插件注册的 `sidebar.panellist`（图标+标题）与 `main`（主页面组件）。
2. **外壳布局（借鉴 `dsh-sidebar-layout` 精简重构）**：
   - **左侧导航栏**：插件列表（AI 资讯 / 公众号 / 远程主机 / 流水线 / …）+ 内置「**插件中心 & Agent 接入**」管理页。
   - **内置「插件中心 & Agent 接入」页**（核心亮点）：
     - 实时启停插件、切换 `core`/`full` 工具档位、编辑插件 JSON 配置、查看插件运行日志与健康状态；
     - **一键接入向导**：自动生成并一键复制/写入 **Antigravity**、**Claude Code**、**Codex**、**ZCode** 四大宿主的 MCP 与插件安装配置，附带连接测试按钮。
   - **顶栏全局控制**：暗/亮主题切换、中/英双语切换（同步修改 `<html lang>`，触发所有插件现有 `MutationObserver` 自动切语言）。
3. **设计 Token 兼容层（`theme-tokens.css`）**：
   - 定义完整一套 `--dsw-alias-*`、`--dsw-radius-*`、`--ds-font-family-code` 暗/亮双色变量（与 DSH 视觉体系 1:1 对齐）。
   - 当未来运行在 VS Code Webview 中时，只需加载一份 20 行的覆盖 CSS 将 `--dsw-alias-*` 映射到 `--vscode-*` 即可原生融肤。

### 6.2 Level 2：MCP Apps 宿主内嵌交互面板（适配 Antigravity / ZCode / Codex / Claude）

#### 关键技术约束与应对
MCP Apps（`SEP-1865`）的 `ui://` 资源运行在宿主严格管控的**沙箱 iframe**中：
- ✅ 允许：通过 `@modelcontextprotocol/ext-apps`（`App` 实例）向宿主发 `postMessage` JSON-RPC 2.0，调用 `app.callServerTool(name, args)` 与 `app.updateModelContext(...)`、接收 `ontoolresult` 推送、读取宿主主题（light/dark）。
- ❌ 受限：默认 CSP 禁止直接 `fetch("http://127.0.0.1:47320/...")` 或直连 WebSocket（`noVNC`、`log-ws`）。

#### 分层设计策略
为每个 Tier 1 插件提供 1 个轻量单文件 **MCP App HTML**（通过 MCP `resources/read` 的 `ui://agent-pack/<id>` 提供，单文件自包含 JS/CSS，无外链 CDN）：

| 插件 | MCP App 内嵌视图（走 `callServerTool` 代理） | 跳转独立 Web Workbench 场景 |
| :--- | :--- | :--- |
| **`aihot`** | 精选/热点/重置日历卡片流 + 分类筛选 + 一键把选中文章注入当前对话上下文（`updateModelContext`） | 完整 9-Tab 阅读与本地收藏库 |
| **`wxmp`** | 热点榜/订阅文章列表 + 文章 Markdown 速览 + 一键交给 Agent 总结/改写 | 微信扫码登录、凭证池、Webhook 与 7 格式批量导出 |
| **`remote`** | 主机健康卡片 + 快捷命令执行回显 + 隧道状态总览 | 多标签 PTY 交互终端、SFTP 8KB 分块上传、noVNC 远程桌面 |
| **`cicd`** | 流水线最新运行矩阵 + 步骤状态时间线 + **待审批发布一键批准/拒绝** | 实时 WS 日志流、三栏 `pipe.yml` 实时编辑器、RBAC 与审计链 |

> **Antigravity (`agy`) 专属增强**：在工具 `_meta` 中同时声明标准 `io.modelcontextprotocol/ui` 与 Antigravity 扩展 `com.google.antigravity/ui`（如 `surface: "aux_pane"` 用于常驻右侧工作台面板，`surface: "global"` 用于整页总览），让非 Antigravity 宿主自动忽略扩展字段并优雅回落到标准对话内嵌卡片。

---

## 7. 四大主力宿主的打包与分发规范

仓库新增统一构建脚本 `scripts/build-agent-bundles.mjs`，从同一份源码自动生成各宿主原生插件包目录（置于 `dist/adapters/`，可分别推送至对应 Marketplace 仓库或本地直接加载）：

### 7.1 Antigravity (`agy`) 插件包
```text
dist/adapters/antigravity/
├── plugin.json                 # 插件元数据、版本、作者、分类
├── mcp_config.json             # 指向 agent-pack-mcp（或 Streamable HTTP）
├── rules/
│   └── agent-pack.md           # 教导 agy 何时调用哪类插件、避免越权写生产主机
└── skills/
    ├── aihot-radar/SKILL.md
    ├── wxmp-research/SKILL.md
    ├── remote-ops/SKILL.md
    └── cicd-release/SKILL.md
```
- **面板形态**：在 Antigravity 侧栏（`aux_pane`）直接展示 MCP Apps 面板，并支持在对话流内嵌渲染结果卡片。

### 7.2 Claude Code 插件与自定义 Marketplace
```text
dist/adapters/claude-code/
├── .claude-plugin/
│   ├── marketplace.json        # 支持 `claude plugin marketplace add hongmaple0820/dsh-plugin-pack`
│   └── plugin.json             # 主插件包元数据（亦可拆分为 4 个独立子插件按需装）
├── .mcp.json                   # 启动 agent-pack-mcp 桥接至本地单实例 Daemon
└── skills/                     # `/dsh-pack:remote`, `/dsh-pack:cicd`, `/dsh-pack:aihot`, `/dsh-pack:wxmp`
```
- **用户体验**：支持将 4 个插件在 `marketplace.json` 中拆成独立条目（`dsh-aihot`、`dsh-wxmp`、`dsh-remote`、`dsh-cicd`）+ 1 个全家桶元包（`dsh-pack-all`），在 `/plugin` 交互面板里清晰展示各自的上下文开销，用户按需勾选，底层全部自动复用同一个本地 Daemon！

### 7.3 Codex 插件包
```text
dist/adapters/codex/
├── marketplace.json / plugin manifest   # 适配 `codex plugin marketplace add`
├── mcp.json                             # 连接本地 Daemon MCP Hub
└── skills/                              # 工作流 SOP + 面板调用指令
```
- **面板形态**：在 Codex Desktop App 中通过 MCP Apps 渲染操作卡片与审批面板；命令行 Codex CLI 通过 `agent_pack_open_panel` 直接在浏览器打开对应工作台页面。

### 7.4 ZCode UI Plugin 包
```text
dist/adapters/zcode/
├── plugin.json                 # ZCode 插件清单（Skills + Commands + MCP + UI）
├── mcp.json                    # 绑定本地 Daemon（含 `ui://` 资源）
└── skills/                     # 对应 `/` 快捷指令与领域知识
```
- **面板形态**：利用 ZCode 原生支持基于 `@modelcontextprotocol/ext-apps` 的侧栏 UI Plugin 能力，用户在左侧对话、右侧直接操作 `aihot` / `wxmp` / `remote` / `cicd` 交互画布，选中内容可一键回传对话上下文。

---

## 8. 安全模型（本地多宿主共存边界）

由于 `dsh-remote`（SSH 执行）与 `dsh-cicd`（本地命令与生产发布）具备高权限本地/远程执行能力，脱离 DSH 独立运行后必须建立同等甚至更严的安全边界：

1. **网络边界**：Daemon 仅绑定 `127.0.0.1`（绝不监听 `0.0.0.0`），拒绝非法 `Host` 头（防 DNS Rebinding 攻击）。
2. **双层鉴权**：
   - Daemon 启动生成 32-byte 随机 `sessionToken`，以 `0600` 权限写入 `~/.agent-pack/daemon.lock`。
   - **MCP 端点**：要求 `Authorization: Bearer <token>`（`stdio-bridge` 自动读取锁文件注入）。
   - **Web Workbench**：首次打开支持通过一次性启动链接 `/auth?t=<oneTimeToken>` 种下 `HttpOnly; SameSite=Strict` Session Cookie；此后同源页面与同源 WebSocket（`vnc-ws`、`log-ws`）自动带 Cookie 通过校验，保留原有 `x-dsh-remote-exec` / `x-dsh-cicd` 自定义写操作头校验。
   - **例外路由保留**：`dsh-cicd` 的 Runner v2（`/api/plugins/cicd/runner/v2`）与 Inbound Webhook 沿用其原生 Bearer Token / HMAC 验签机制（`auth: 'anonymous'` 透传给插件自验）。
3. **高危工具保护**：
   - `dsh-remote` 与 `dsh-cicd` 在 `core` 档位下默认将破坏性工具（生产发布、删除主机、写远程文件）标注 MCP Tool Annotations（`destructiveHint: true`、`readOnlyHint: false`），触发 Antigravity / Claude Code / Codex / ZCode 宿主自带的人工审批确认弹窗。
4. **WebSocket 同源策略兼容**：
   - 浏览器直连 `http://127.0.0.1:<port>` 时，`Origin` 与 `Host` 严格同源，现有 `dsh-remote` 和 `dsh-cicd` 的 `refuseUpgrade` 校验无需修改即可放行。
   - 未来接入 VS Code Webview（`vscode-webview://`）时，由扩展侧代理或携带一次性签名 token 进行显式白名单放行。

---

## 9. 仓库目录规划（演进结构）

在不破坏现有 `packages/dsh-*` 发布路径的前提下，新增以下目录：

```text
dsh-plugin-pack/
├── packages/
│   ├── dsh-aihot/                 # 保持原样，向后兼容 DSH（仅增可选 package.json#agentPack + mcp-app）
│   ├── dsh-wxmp/                  # 保持原样
│   ├── dsh-remote/                # 保持原样
│   ├── dsh-cicd/                  # 保持原样
│   ├── dsh-sidebar-layout/        # 保持原样（DSH 专属）
│   ├── dsh-user-data-backup/      # 保持原样（P2 抽离多 Agent Adapter）
│   ├── agent-pack-daemon/         # [新增] 微内核常驻 Daemon + UniversalCtx + MCP Hub + Web Shell
│   │   ├── bin/daemon.mjs
│   │   ├── bin/stdio-bridge.mjs   # 给只认 stdio 的宿主透明连接单实例 Daemon
│   │   ├── lib/universal-ctx.js   # tools + webServer(+upgrade) + node:sqlite storage + profileContext
│   │   ├── lib/plugin-manager.js  # 动态发现、启停、热重载、故障隔离
│   │   ├── lib/mcp-hub.js         # Streamable HTTP + 分路挂载 + core/full 档位 + ui:// 资源注册
│   │   ├── lib/auth.js            # sessionToken / Cookie / 防 DNS Rebinding
│   │   └── web/                   # 通用零构建 Web Workbench 壳 + 插件管理 & 一键接入向导
│   └── agent-pack-mcp-apps/       # [新增] 4 个插件的轻量单文件 MCP Apps (`ui://`) 交互视图
├── adapters/                      # [新增] 四大宿主清单模板（Antigravity / Claude Code / Codex / ZCode）
├── scripts/
│   ├── publish-npm.mjs            # 现有 npm 发布脚本
│   └── build-agent-bundles.mjs    # [新增] 一键生成各宿主插件包与 marketplace.json
└── test/
    ├── mount.mjs                  # 现有 DSH 挂载闸门（保持 100% 通过）
    └── multi-agent.mjs            # [新增] Daemon 挂载、MCP 工具调用、WS 转发、Storage 持久化自动化验收
```

---

## 10. 实施路线图与验收判据

### Phase 1（Week 1–2）：微内核 Daemon + 通用 Web 工作台（P0 MVP）
**目标**：零修改业务代码，同时在 **Antigravity、Claude Code、Codex、ZCode** 上跑通 MCP 工具 + 完整浏览器可视化面板。
- 实现 `agent-pack-daemon`（`UniversalCtx`、`node:sqlite` storage 域、HTTP/WS 网关、防重入锁、安全鉴权）。
- 实现 `stdio-bridge` CLI 与 `/mcp`、`/mcp/:pluginId` Streamable HTTP 端点，支持 `core`/`full` 工具档位。
- 实现通用零构建 Web Shell（挂载 `dsh-aihot`、`dsh-wxmp`、`dsh-remote`、`dsh-cicd` 全部 4 个 `client.js` + 插件开关页 + 4 大宿主一键接入向导）。
- **验收闸门**：
  1. `node test/mount.mjs` 原有 DSH 检查 100% 全绿；
  2. `node test/multi-agent.mjs` 验证 4 个插件在 Daemon 下注册全部 79 工具、130+ 路由，`dsh-wxmp` 重启后订阅数据经 `node:sqlite` 持久不丢，`dsh-cicd` 与 `dsh-remote` 同端口互通；
  3. 浏览器打开 `http://127.0.0.1:47320/`，4 个插件面板（含暗/亮主题、中/英切换、noVNC/PTY、CI/CD 实时 WS 日志）全部正常渲染与交互；
  4. **Antigravity + Claude Code + Codex + ZCode** 四个客户端同时接入同一 Daemon，并发调工具无锁冲突。

### Phase 2（Week 3–4）：MCP Apps 内嵌面板 + 4 大宿主插件市场打包（P1）
**目标**：从“手动配 MCP”升级为“插件市场一键安装 + 宿主原生内嵌交互面板”。
- 构建 `agent-pack-mcp-apps`（基于 `@modelcontextprotocol/ext-apps`，先完成 `aihot` 与 `remote` 的 `ui://` 卡片，再补齐 `wxmp` 与 `cicd` 审批/状态卡片）。
- 为 Antigravity 声明 `com.google.antigravity/ui`（`aux_pane` / `global`）元数据，实测侧栏与对话内嵌渲染。
- 完成 `scripts/build-agent-bundles.mjs`，输出 **Antigravity、Claude Code（含 `marketplace.json`）、Codex、ZCode** 四套原生插件包与全套 `SKILL.md`。
- **验收闸门**：
  1. 在 Antigravity 中完成本地插件导入并在侧栏渲染 `aihot` / `remote` 面板；
  2. 在 Claude Code 中通过 `/plugin` 从本地/Git 市场按需安装单插件（如仅装 `dsh-remote`）并验证上下文开销可控；
  3. 在 Codex Desktop App 与 ZCode 中验证插件加载与 MCP Apps 面板回传上下文闭环。

### Phase 3（Week 5+）：生态扩展（P2，按需推进）
- **VS Code 薄壳扩展**：VSIX 自动托管 Daemon + 左侧 ActivityBar Webview（`--vscode-*` 自动融肤）+ Copilot MCP 自动注册。
- **WorkBuddy / OpenCode (v2.2+) 适配包**：复用统一 Daemon 与 Web Shell。
- **`dsh-user-data-backup` 多 Agent 升级**：抽象 `ProfileAdapter`，一键脱敏备份与云同步 Antigravity / Claude Code / Codex / ZCode / DSH 的配置与 Skills。

---

## 11. 风险登记与缓解措施

| 风险 | 影响 | 缓解措施 |
| :--- | :--- | :--- |
| 各宿主 MCP Apps 对 CSP / iframe 尺寸 / `callServerTool` 行为存在细微差异 | 内嵌卡片在某宿主白屏或按钮无响应 | 严格遵循 `SEP-1865` 最小标准子集；内嵌视图降级为纯文本 Markdown 总结 + 附带本地 Web Workbench 链接，保证永不阻断工作流 |
| 插件前端 `client.js` 未来新增对 DSH 私有服务的调用 | 在通用 Web Shell 中报 `TypeError` | 把 `test/multi-agent.mjs` 纳入仓库主验收命令，与 `test/mount.mjs` 并列作为 CI 必过闸门 |
| Windows 下 detached 常驻后台进程残留或端口冲突 | 升级版本后旧 Daemon 占端口 | 锁文件记录 `version` 字段；`stdio-bridge` 发现旧版本 Daemon 时先发优雅 `/admin/shutdown` 再拉起新版；端口占用自动漂移并在 `daemon.lock` 公布实际端口 |
| 工具过多导致模型选错工具或费用暴增 | 对话变慢、准确率下降 | 默认启用 `core` 工具档位 + 按插件分路端点 + `SKILL.md` 路由提示 |

---

## 12. 已确认决策项（2026-12-02）

1. **包命名与品牌**：✅ 独立运行时包沿用 **`@hongmaple0820/dsh-agent-pack`**（路径 `packages/dsh-agent-pack`），坚持零外部运行时依赖（纯 Node >= 22）。
2. **Claude Code / Codex / ZCode 市场拆分粒度**：✅ 采用「**4 个单插件包 + 1 个全家桶**」同时提供，所有安装包底层统一复用同一个本地 Daemon 实例。
3. **Phase 1 PoC 验证顺序**：✅ 先实现 `@hongmaple0820/dsh-agent-pack` 微内核 + Web Workbench + `stdio-bridge` + 四大宿主配置生成器，重点以 `dsh-aihot` + `dsh-remote` 为双代表在 **Antigravity + Claude Code** 上实测验证，同时支持一键启用 `dsh-wxmp` 与 `dsh-cicd`。
