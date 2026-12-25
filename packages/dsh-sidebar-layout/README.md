# @hongmaple0820/dsh-sidebar-layout

> **v2.1.1** · DSH 侧栏调度台：空间布局引擎 + 会话状态雷达 + 输入区安全提醒胶囊  
> **Sidebar Mission Control for DSH: Split Layout Engine + Session Radar + Composer-Safe Alerts**

[![version](https://img.shields.io/badge/version-2.1.1-blue.svg)](#)
[![deps](https://img.shields.io/badge/dependencies-0-blue.svg)](#)
[![i18n](https://img.shields.io/badge/i18n-中文%20%2F%20English-informational.svg)](#国际化支持--internationalization)
[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack)
[![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community)

[English Overview](#english-overview) · [快速安装](#快速安装) · [v2.1.0 改动](#v210-改了什么) · [核心能力](#核心能力) · [与其他插件共存](#与其他插件共存) · [插件 API](#插件-api) · [测试验证](#测试验证) · [⭐ Star](https://github.com/hongmaple0820/dsh-plugin-pack)

> **⭐ 觉得好用就点个 Star：** [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack)，让更多开发者发现这个插件 —— 免费，且不解锁任何功能。

---

独立的 DSH 纯客户端侧栏增强插件（Host 侧 `apply()` 零依赖、零侵入），把左侧栏升级为面向多会话并发的**空间布局引擎 + 会话状态雷达 + 提醒胶囊**。

## 快速安装

在 DSH 目录执行（将 `<path-to-repo>` 替换为本地仓库实际路径）：

```bash
pnpm dsh plugin install <path-to-repo>/packages/dsh-sidebar-layout
```

## v2.1.0 改了什么

v2.0 有三个实质问题，2.1.0 逐条修掉：

| 问题 | 根因 | 2.1.0 修法 |
| :--- | :--- | :--- |
| **遮挡底部输入区 / 停止按钮错位 / 影响其他插件** | 对 `[data-sidebar-scrollport]` 与 `[class*="regionArea"]` 直接下 `display/overflow/flex: … !important`；提醒栈 `position: fixed` 压在侧栏右侧的输入区上 | 删掉所有改写宿主 `display` / `overflow` 的规则；全部 CSS 收进 `:root[data-dswl-active="1"]` 与 `[data-dswl-owns="1"]` / `[data-dswl-region="1"]` 自有节点；提醒栈改成**贴合侧栏列宽**并按 `--dswl-composer-h` 让开输入区 |
| **筛选不准、无已读未读、无归档、无工作区、日期视图看不到日期** | 计数与筛选只有状态维度；分组头只渲染「今天/昨天」文案，从不显示具体日期 | 新增未读/已读、未归档/已归档、工作区三个维度；日期分组头显示真实日期（`今天 · 12-05`、`近 7 天 · 11-29 ~ 12-05`），`近 7 天` / `更早` 下再按天拆子组 |
| **状态显示不清晰、文字过多、与主题插件打架** | 每行挂文字状态标签；`!important` 直接隐藏宿主 `listArea` | 图标化：状态字形（盾牌/气泡/叹号/环形/勾）+ 未读小圆点 + hover tooltip；文字标签只留在提醒卡片里；隐藏 `listArea` 只在雷达**真正激活**时发生 |

## 核心能力

### 1. 空间与导航布局引擎
- **分开滚动 + 滚动边界透明羽化**：导航区按真实滚动位置用 CSS `mask-image` 做顶部/底部渐隐（适配任意浅/深色主题）；导航区绑 `wheel` 防滚轮接力。
- **可拖拽水平分隔条**：6px 热区，hover/拖拽高亮为主题色胶囊条；
  - 百分比记忆（`localStorage['dsh-sidebar-layout.split-ratio']`），窗口缩放不崩；
  - 上下边缘吸附折叠；双击重置；支持 `ArrowUp` / `ArrowDown` 微调、`Enter` 重置。
- **导航区「列表 ↔ 紧凑双列 ↔ 图标 Dock」切换**：`Alt+D` 循环；Dock 自动补 `title` 提示。
- **面板置顶与隐藏收纳**：顶角图钉按钮弹出面板管理器，支持置顶与隐藏（不破坏宿主 `PanelMoreMenu`）。
- **双向折叠 + 会话计数**：工作区折叠按钮旁实时显示总会话数，有待处理项时显示 `!N`。
- **紧凑密度 + 全局快捷键**（输入框 / 终端内自动跳过）：
  - `Alt+1…9` 直达第 1~9 个可见面板 · `Alt+W` 折叠工作区 · `Alt+N` 折叠导航区
  - `Alt+D` 切换导航布局 · `Alt+/` 聚焦搜索框
  - `Alt+V` 切换列表视图（平铺 / 日期 / 工作区）· `Alt+U` 切换已读筛选 · `Alt+A` 切换未归档/已归档

### 2. 会话状态雷达
通过渐进增强接入 `ctx.sessions` 与 `ctx.uiSession`；**默认保持宿主原生列表**，只有你搜索、点筛选胶囊或切换视图时才接管，随时可点「切回原生」。

- **双源全文搜索**：标题 / 工作目录 / 状态详情本地过滤，260ms 去抖调用 `ctx.sessions.search` 检索正文并展示命中片段。
- **状态筛选（带实时计数）**：全部 · 需处理（待审批+待回复+异常）· 运行中 · 完成 · 异常 · 空闲。
- **已读 / 未读**：分段图标按钮 `全部 / 未读 / 已读`。判定规则：审批类（待审批/待回复/异常）恒为未读；运行中恒为已读；其余按「打开时间 vs `updatedAt`」比较，无打开记录时回落宿主 `completionUnread`。行内可右键菜单标记已读/未读。
- **未归档 / 已归档**：默认只看未归档；归档为本地视图层（`localStorage`），不改宿主数据，随时可取消归档。
- **三种视图**（`Alt+V` 循环）：
  - `平铺`：单列，按变更时间或状态优先排序；
  - `按日期`：`活跃/待处理` → `今天 · 12-05` → `昨天 · 12-04` → `近 7 天 · 11-29 ~ 12-05` → `更早`，并在 `近 7 天` / `更早` 内**再按真实日期拆子组**；组头可折叠并记忆；
  - `按工作区`：按 `cwd` 分组成项目，组头显示项目名 + 完整路径，按最近活动排序，无工作区会话置末。
- **真实可用排序**：`变更时间`（`updatedAt` 降序）/ `状态优先`（待审批 > 待回复 > 异常 > 运行中 > 已完成 > 空闲）/ `原生列表`。
- **图标化行**：状态字形 + 未读点 + 标题 + 相对时间；第二行只在有内容（命中片段 / 详情 / 工作区名）时出现。

### 3. 输入区安全的提醒胶囊（`shell.overlay`）
- 挂载于官方 `shell.overlay`（无 `slots` 时回落独立浮层），**宽度上限 = 侧栏宽度**，`bottom` 自动叠加 `--dswl-composer-h`，因此**永远压不到主区底部输入框与停止按钮**。
- **三档显示模式**（导航栏铃铛循环切换）：`胶囊`（默认，单颗汇总 chip，点击展开）· `卡片`（最多 3 张，可展开到 8 张）· `关闭`。
- **四类状态跃迁触发**：待审批（卡内直接`允许一次`/`拒绝`）、待回复（单题选项直接提交或自定义回答）、异常（报错摘要 + 一键跳转 + 快捷回复）、任务完成（卡内直接追问并回车发送）。
- 冷启动不轰炸历史完成态；正在查看目标会话时不重复打扰；审批卡在外部被处理后自动从栈中剔除。

## 与其他插件共存

这是 2.1.0 的重点。**同一份侧栏常有两三个插件同时改 DOM，冲突必须可预判。**

| 机制 | 说明 |
| :--- | :--- |
| **自有节点作用域** | 所有布局规则只命中 `[data-sidebar-scrollport][data-dswl-owns="1"]` 与 `[data-dswl-region="1"]`。插件不把这两个属性写到别人的节点上，卸载时一并移除。 |
| **不接管宿主 display** | 插件从不声明宿主 `scrollport` / `regionArea` 的 `display` / `overflow`，宿主滚动交接件（`scroll-handoff.ts`）行为不变。 |
| **全局规则集中门控** | 所有 `:root` 级规则挂在 `:root[data-dswl-active="1"]` 下；`disable()` 全部部件后该属性变 `0`，CSS 立即零副作用。 |
| **列表接管按需** | 只在搜索 / 筛选 / 非平铺视图激活时才隐藏原生 `listArea`；否则原生列表照常渲染，主题插件美化仍旧生效。 |
| **局部样式变量** | 颜色一律取 `--dsw-alias-*` / `--dsw-radius-*` / `--dsw-focus-ring-*` token，不写死色值，自动跟随宿主深浅色与主题插件。 |

### 插件 API

```js
// 其他插件或用户控制台可直接调用
window.dshSidebarLayout.disable('layout')   // 让出侧栏布局（分隔条/折叠/滚动增强）
window.dshSidebarLayout.disable('list')     // 让出会话列表（别的插件想接管列表时）
window.dshSidebarLayout.disable('alerts')   // 关掉提醒胶囊
window.dshSidebarLayout.enable('layout')    // 恢复
window.dshSidebarLayout.isEnabled('list')   // -> boolean
window.dshSidebarLayout.setAlertsMode('pill' | 'cards' | 'off')
window.dshSidebarLayout.setView('flat' | 'date' | 'workspace')
window.dshSidebarLayout.refresh()           // 强制重新同步 DOM
```

**推荐协作流程**：如果安装了一个想整体接管会话列表的主题插件，先调用 `disable('list')`；它想自己接管侧栏布局就再调 `disable('layout')`。两侧都关掉后，本插件只剩提醒胶囊，且胶囊仍在侧栏列内、不会压住输入区。

## 国际化支持 / Internationalization

- **插件元数据**：[locale/zh.json](./locale/zh.json) 与 [locale/en.json](./locale/en.json) 提供标准 DSH `meta.title` / `meta.description`。
- **界面双语自适应**：内置 `I18N.zh` / `I18N.en` 全量词典（v2.1.0 约 79 个词条，覆盖布局控件、三种视图、已读/归档筛选、状态字形 tooltip、提醒三档模式），自动探测 `<html lang>` 与 `navigator.language`，并用 `MutationObserver` 实时响应宿主切换。

## 工程设计 & 已知边界

- **渐进增强，绝不阻塞基础能力**：`dsh.client.inject` 保持 `[]`，通过 `ctx.inject([...])` 懒绑定；服务未就绪时布局与分隔条仍 100% 工作。
- **双层收敛 `MutationObserver`**：定位到侧栏容器后只观察侧栏子树，避免流式输出引发高频扫描。
- **100% 可回滚卸载**：disposer 清除注入样式、DOM、`data-dswl-*` 属性、内联 `order`、所有事件监听、Observer、定时器、`shell.overlay` 注册与 `window.dshSidebarLayout`。
- **仅作用于展开态**：`[data-sidebar-scrollport]` 在 rail 态不存在，规则天然不干扰收起态。
- **归档是本地视图**：宿主没有归档 API，本插件的「已归档」只写 `localStorage['dsh-sidebar-layout.archive-marks']`，不修改任何会话数据。
- **已读标记同样是本地层**：真正的宿主未读态仍由 `completionUnread` 决定；本插件只在其上叠加「用户已查看」的时间戳。

## 文件结构

| 文件 | 作用 |
| :--- | :--- |
| `index.js` | Host 占位入口（`inject = []`） |
| `client.js` | 客户端完整实现（布局引擎 + 会话雷达 + `shell.overlay` 提醒 + 共存 API + 双语 i18n） |
| `lib/radar-core.js` | 纯函数核心（状态归一化、未读判定、筛选排序、日期/工作区分组、日期标签、提醒状态机、分隔条计算、面板排序） |
| `test/smoke.mjs` | 纯逻辑单测 + `client.js` 沙盒端到端 + **CSS 作用域回归**（防再次压坏输入区） |
| `test/i18n.test.mjs` | 国际化、词条对等与版本一致性 |
| `cordis.patch.yml` | Bundle 插入补丁 |
| `locale/{zh,en}.json` / `icon.svg` | 插件双语元信息与图标 |

## 测试验证

```powershell
node --check packages/dsh-sidebar-layout/index.js
node --check packages/dsh-sidebar-layout/client.js
node --check packages/dsh-sidebar-layout/lib/radar-core.js

node packages/dsh-sidebar-layout/test/smoke.mjs
node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
```

---

## ⭐ Star 支持

**Star 支持：** 如果 `@hongmaple0820/dsh-sidebar-layout` 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](https://github.com/hongmaple0820/dsh-plugin-pack) —— 点 Star 免费、不解锁任何功能，只是让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。

Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

> 感谢使用 `@hongmaple0820/dsh-sidebar-layout` —— 每一个 Star、Issue 和建议都算数。

---

## English Overview

`@hongmaple0820/dsh-sidebar-layout` **v2.1.1** is a zero-dependency client-side DSH sidebar mission control plugin.

- **Layout engine**: independent nav/workspace scrolling with feathered fade masks, draggable splitter (ratio persistence, snap-to-collapse, keyboard nudge), List / 2-Col / Icon Dock switcher (`Alt+D`), panel pinning/hiding, compact density, `Alt+1..9`, `Alt+W`, `Alt+N`, `Alt+/`.
- **Session radar**: local + full-text debounced search; status pills (`All`, `Action`, `Running`, `Done`, `Error`, `Idle`); **read / unread** segmented filter (`All`, `Unread`, `Read`); **inbox / archived** segmented filter; three views (`Flat`, `Date`, `Workspace`) cycled with `Alt+V`; date headers show **real dates** (`Today · Dec 5`, `Last 7 days · Nov 29 – Dec 5`) with per-day sub-groups; workspace view groups by `cwd` with project name and full path. `Alt+U` / `Alt+A` toggle read and archive filters.
- **Composer-safe alerts (`shell.overlay`)**: width bounded to the sidebar column and offset by the measured composer height, so it can never cover the input box or the stop button. Three display modes (`pill` default, `cards`, `off`) cycled from the nav bell. Inline approve/reject, single-question answers, error summaries, and quick-reply prompts.
- **Coexistence**: every layout rule is scoped to `[data-dswl-owns="1"]` / `[data-dswl-region="1"]`; global rules are gated behind `:root[data-dswl-active="1"]`; the native `listArea` is hidden only while the radar is actually active. `window.dshSidebarLayout.disable('layout' | 'list' | 'alerts')` lets other plugins take over cleanly.
- **Full bilingual i18n (`zh` / `en`)**: 79 entries, automatic `<html lang>` + `navigator.language` detection, and a live `MutationObserver` on `<html lang>`.

---

### ⭐ Star this project

**Star:** If `@hongmaple0820/dsh-sidebar-layout` saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using `@hongmaple0820/dsh-sidebar-layout` — every Star, issue and idea counts.

---

**作者 / Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **协议 / License:** [DSH Plugin Pack 社区许可协议 v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **商业授权 / Commercial licensing:** 2496155694@qq.com

**社区 / Community:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · QQ 群 `628043364`（仅限技术交流，商业授权请走邮箱、官网或联系作者微信/QQ）· 微信 `mapleCx330` · QQ `2496155694` · 微信公众号「鸿枫技术栈」· X [@hongmaple0820](https://x.com/hongmaple0820) · B站 <https://space.bilibili.com/435181713>
