# @hongmaple0820/dsh-sidebar-layout

> **v2.0.0** · DSH 侧栏调度台：空间布局引擎 + 会话状态雷达 + 持久化行动提醒栈  
> **Sidebar Mission Control for DSH: Split Layout Engine + Session Radar + Persistent Action Alerts**

[![version](https://img.shields.io/badge/version-2.0.0-blue.svg)](#)
[![deps](https://img.shields.io/badge/dependencies-0-blue.svg)](#)
[![i18n](https://img.shields.io/badge/i18n-中文%20%2F%20English-informational.svg)](#国际化支持--internationalization)

[English Overview](#english-overview) · [快速安装](#快速安装) · [核心能力](#核心能力) · [国际化支持](#国际化支持--internationalization) · [文件结构](#文件结构) · [测试验证](#测试验证)

---

独立的 DSH 纯客户端侧栏增强插件（Host 侧 `apply()` 零依赖、零侵入），把左侧栏升级为面向多会话并发的**空间布局引擎 + 会话状态雷达 + 左下角持久化行动提醒栈**。

## 快速安装

在 DSH 目录执行（将 `<path-to-repo>` 替换为本地仓库实际路径）：

```bash
pnpm dsh plugin install <path-to-repo>/packages/dsh-sidebar-layout
```

## 国际化支持 / Internationalization

- **插件元数据**：[locale/zh.json](./locale/zh.json) 与 [locale/en.json](./locale/en.json) 完整提供标准 DSH `meta.title` 与 `meta.description`。
- **界面双语自适应**：内置 `I18N.zh` 与 `I18N.en` 全量文案词典（共 67 个词条，覆盖布局控件、排序/筛选标签、相对时间、会话状态、弹窗提示与按钮），自动探测宿主 `<html lang>` 及 `navigator.language`，并挂载 `<html lang>` 属性 `MutationObserver` 实时响应宿主中英文切换。

## 核心能力

### 1. 空间与导航布局引擎
- **分开滚动 + 滚动边界透明羽化**：`[data-sidebar-scrollport]` 改为独立双滚动列，导航区绑 `wheel` 防滚轮接力，并按真实滚动位置用 CSS `mask-image` 给出顶部/底部透明渐隐提示（自动适配任意浅/深色主题）。
- **可拖拽水平分隔条**：导航区与工作区之间提供 6px 热区（hover/拖拽高亮 2px 主题色胶囊条）：
  - **百分比记忆**（存 `localStorage['dsh-sidebar-layout.split-ratio']`），窗口缩放不崩；
  - **上下边缘吸附折叠**：拖到顶部阈值自动折叠导航区，拖到底部阈值自动折叠工作区；
  - **双击重置**默认自适应比例；支持焦点 `ArrowUp` / `ArrowDown` 键盘微调、`Enter` 重置。
- **导航区「列表 ↔ 紧凑双列 ↔ 图标 Dock」一键切换**：插件较多时切到图标 Dock（自动补全原生 `title` 提示），释放 70%+ 纵向空间给会话。
- **面板置顶与隐藏收纳**：导航顶角图钉按钮弹出轻量化面板管理，支持按需置顶常用面板（CSS `order` 提权）与隐藏低频面板（不破坏宿主自带的 `PanelMoreMenu`）。
- **双向折叠 + 会话计数**：
  - 工作区折叠按钮旁实时显示 `总会话数`（有待处理项时高亮显示 `!N`）；
  - 导航区也支持一键折叠，专注会话时让工作区占满侧栏。
- **紧凑密度 + 全局安全快捷键**（输入框/终端内自动跳过）：
  - `Alt+1` ~ `Alt+9`：直达第 1~9 个可见导航面板
  - `Alt+W`：折叠/展开工作区
  - `Alt+N`：折叠/展开导航区
  - `Alt+D`：循环切换导航布局（列表 / 双列 / Dock）
  - `Alt+/`：聚焦会话搜索框（工作区折叠时自动展开）

### 2. 会话状态雷达（搜索 · 状态筛选 · 变更时间排序 · 日期视图优化）
通过渐进增强接入官方 `ctx.sessions` 与 `ctx.uiSession` 服务，平时默认保持原生工作区完整体验，一旦搜索、点击状态胶囊、切换排序或开启日期视图，即无缝切入高精度雷达列表（随时可一键「切回原生」）：
- **双源全文搜索**：输入瞬间按标题/工作目录/状态详情本地过滤，260ms 去抖调用 `ctx.sessions.search(query, signal)` 检索消息正文并展示命中片段 `snippet`。
- **按会话状态筛选**（带实时等宽计数）：`全部` | `需处理`（待审批 + 待回复 + 异常）| `运行中` | `完成`（后台运行完成未读）| `异常`。
- **真实可用排序**：`变更时间`（按权威 `updatedAt` 毫秒时间戳降序，最新变化立刻置顶）/ `状态优先`（待审批 > 待回复 > 异常 > 运行中 > 已完成 > 空闲）/ `原生列表`。
- **按日期分组视图优化**：
  - 分组：`活跃 / 待处理`（可开关「穿透置顶」，防止旧日期的活跃/待审批会话被折叠埋没）→ `今天` → `昨天` → `近 7 天` → `更早`；
  - 支持单组折叠记忆、组头显示总数与待处理/运行中徽标、每行右侧展示相对变更时间（每 30s 自动刷新）。

### 3. 左下角持久化状态提醒栈（`shell.overlay`）
- 挂载于官方 `shell.overlay` 槽位（无 `slots` 时自动回落独立浮层），并通过 `ResizeObserver` 实时贴合左侧栏右缘，不遮挡侧栏；
- **四类状态跃迁触发**（冷启动不轰炸历史完成态，正在当前窗口查看目标会话时不重复打扰）：
  - **待审批（琥珀色）**：卡片内直接点 **`允许一次` / `拒绝`**（直调 `PendingApproval.answer()`）或一键跳转；
  - **待回复 / 提问（蓝色）**：单题选项可直接点击提交，或直接填自定义回答（直调 `PendingQuestion.answer()`）；多题则提示跳转完整回答；
  - **异常（红色）**：展示报错摘要 + 一键跳转排查 + 快捷回复；
  - **任务完成（绿色）**：支持在卡片内直接输入追问并回车发送（经 `ctx.sessions.using(..., ref => binding.session.prompt(...))` 后台发送，无需切走当前会话）。
- **必须人为关闭**：永不自动消失；最多同时展开 3 张，超出合并为「还有 N 条待处理提醒」可展开，并提供「全部关闭」与导航栏「静音免打扰」开关。

## 工程设计 & 已知边界
- **渐进增强，绝不阻塞基础能力**：`package.json` 的 `dsh.client.inject` 保持 `[]`，通过 `ctx.inject(['sessions', 'uiSession'], ...)` 等按需懒绑定；即使个别服务暂未就绪，布局与分隔条仍 100% 正常工作。
- **双层收敛 `MutationObserver`**：定位到侧栏容器后只观察侧栏子树，不再深度监听 `document.body`，避免 AI 流式输出引发高频扫描。
- **100% 可回滚卸载**：`ctx.effect` disposer 会清除所有注入样式、DOM 节点、`data-dswl-*` 属性、内联 `order`、`wheel`/`scroll`/`keydown`/`storage` 监听、Observer 与定时器和 `shell.overlay` 注册。
- **仅作用于展开态**：`[data-sidebar-scrollport]` 在 rail 态不存在，布局规则天然不干扰收起态。
- **独立插件**：不读写或依赖本机其他第三方侧栏插件的配置与 DOM。

## 文件结构

| 文件 | 作用 |
| :--- | :--- |
| `index.js` | Host 占位入口（`inject = []`） |
| `client.js` | 客户端完整实现（布局引擎 + 会话雷达 + `shell.overlay` 持久化提醒栈 + 双语 i18n） |
| `lib/radar-core.js` | 纯函数核心模块（状态归一化、排序筛选、日期分组、提醒跃迁状态机、分隔条计算、面板排序） |
| `test/smoke.mjs` | 纯逻辑单元测试 + `client.js` 沙盒端到端生命周期验证 |
| `test/i18n.test.mjs` | v2.0.0 国际化与发版完整性测试 |
| `cordis.patch.yml` | Bundle 插入补丁 |
| `locale/{zh,en}.json` / `icon.svg` | 插件双语元信息与图标 |

## 测试验证

```powershell
# 1. 语法检查
node --check packages/dsh-sidebar-layout/index.js
node --check packages/dsh-sidebar-layout/client.js
node --check packages/dsh-sidebar-layout/lib/radar-core.js

# 2. 运行集成测试与国际化校验
node packages/dsh-sidebar-layout/test/smoke.mjs
node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
```

---

## English Overview

`@hongmaple0820/dsh-sidebar-layout` **v2.0.0** is a zero-dependency client-side DSH sidebar mission control plugin with a resizable split layout engine, session radar, and persistent bottom-left action alert stack.

- **Layout Engine**: Independent nav/workspace scrollports with feathered fade masks, draggable splitter with snap-to-collapse & ratio persistence, List / 2-Col Compact / Icon Dock switcher (`Alt+D`), panel pinning/hiding, compact density, and keyboard shortcuts (`Alt+1..9`, `Alt+W`, `Alt+N`, `Alt+/`).
- **Session Radar**: Local + full-text debounced session search, status filter chips (`All`, `Action`, `Running`, `Done`, `Error`), sorting (`Updated`, `Status`, `Native`), and date grouping (`Active & Action Needed`, `Today`, `Yesterday`, `Last 7 days`, `Earlier`).
- **Persistent Alerts (`shell.overlay`)**: Surfaces approvals (one-click `Allow once` / `Reject`), questions (inline answer or direct reply), errors, and completions with inline quick-reply prompts.
- **Full Bilingual i18n (`zh` / `en`)**: Includes [locale/zh.json](./locale/zh.json) and [locale/en.json](./locale/en.json), automatic `<html lang>` + `navigator.language` detection, and a live `MutationObserver` on `<html lang>`.
