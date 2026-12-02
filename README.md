# DSH Plugin Pack (`v1.0.0`)

> **Language**: [中文](#中文文档) · [English](#english-documentation)

面向 **DeepSeek Harness (DSH)** 的 6 款开箱即用原生扩展插件包（零额外第三方运行依赖），全部支持**中英双语国际化（`zh` / `en`）**：自动跟随 DSH 宿主语言（`<html lang>` / `navigator.language` + `MutationObserver`），并在各整页插件与备份设置中提供独立切换与本地持久化。

---

## 中文文档

### 插件总览

| 插件 | 版本 | 能力简介 | 语言包 / 切换机制 | 文档 |
|---|---|---|---|---|
| `@local/dsh-wxmp` | `v1.0.0` | 微信公众号热点追踪与分析雷达：热文榜 / 搜文章 / 搜公众号 / 订阅源 / 合集监控 / 原文解析 / Markdown 导出 / 趋势雷达 | `dsh.wxmp.lang` · [zh](./packages/dsh-wxmp/locale/zh.json) / [en](./packages/dsh-wxmp/locale/en.json) | [README](./packages/dsh-wxmp/README.md) |
| `@local/dsh-remote` | `v2.8.0` | 远程运维平台：SSH 执行 / 10 台并发巡检 / SFTP 文件浏览器与文本编辑 / 分块上传下载 / 本地端口转发 / 多标签 PTY 终端 / 浏览器免客户端 noVNC 桌面 / RDP/VNC 拉起 | `dsh.remote.lang` · [zh](./packages/dsh-remote/locale/zh.json) / [en](./packages/dsh-remote/locale/en.json) | [README](./packages/dsh-remote/README.md) |
| `@local/dsh-cicd` | `v3.0.0` | 本地优先轻量 CI/CD：`pipe.yml` 编排与实时预览 / 本地与云端 Runner v2 构建 / CAS 制品库与晋级 / 环境与审批护栏 / 多策略发布与一键回滚 / RBAC 与哈希链审计 | `dsh.cicd.lang` · [zh](./packages/dsh-cicd/locale/zh.json) / [en](./packages/dsh-cicd/locale/en.json) | [README](./packages/dsh-cicd/README.md) |
| `@local/dsh-aihot` | `v2.1.0` | 每日热点与 AI 情报聚合：AIHot 最新/热门/专题/深度/早报 + OpenAI / Claude / Anthropic / Grok / Antigravity 模型动态卡片与智能助手工具 | `dsh.aihot.lang` · [zh](./packages/dsh-aihot/locale/zh.json) / [en](./packages/dsh-aihot/locale/en.json) | [README](./packages/dsh-aihot/README.md) |
| `@local/dsh-sidebar-layout` | `v2.0.0` | DSH 左侧栏与全页布局重构：四区折叠导航、浮动切换按钮与宿主主题无缝融合 | 自动同步宿主 `<html lang>`（`MutationObserver`） · [zh](./packages/dsh-sidebar-layout/locale/zh.json) / [en](./packages/dsh-sidebar-layout/locale/en.json) | [README](./packages/dsh-sidebar-layout/README.md) |
| `@local/dsh-user-data-backup` | `v1.0.0` | DSH 数据备份与恢复管家：完整 profile 快照、定时备份、加密/校验、差异恢复与工作区迁移 | `ctx.locale` / 设置页切换 · [zh](./packages/dsh-user-data-backup/locale/zh.json) / [en](./packages/dsh-user-data-backup/locale/en.json) | [README](./packages/dsh-user-data-backup/README.md) |

### 统一国际化设计

- **零外部 i18n 运行时依赖**：每个插件均内置双语字典与 DSH 官方 `locale/zh.json`、`locale/en.json`（含 `meta.title`、`meta.description` 与子视图标签），不增加第三方包体积。
- **自动同步 + 独立覆盖**：全包默认监听 `document.documentElement[lang]` 与 `navigator.language`；整页插件顶栏及备份设置另提供即时切换控件。
- **动态左侧栏标题**：各插件注册到 `sidebar.panellist`（以及可选 `betterSidebar`）的导航标题均根据当前语言动态求值。

### 安装到 DSH

在 DSH profile 的 `cordis.patch.yml` 的 `plugins` 中加入所需插件路径（将 `<path-to-repo>` 替换为本仓库本地路径）：

```yaml
plugins:
  - name: '@local/dsh-wxmp'
    path: '<path-to-repo>/packages/dsh-wxmp'
  - name: '@local/dsh-remote'
    path: '<path-to-repo>/packages/dsh-remote'
  - name: '@local/dsh-cicd'
    path: '<path-to-repo>/packages/dsh-cicd'
  - name: '@local/dsh-aihot'
    path: '<path-to-repo>/packages/dsh-aihot'
  - name: '@local/dsh-sidebar-layout'
    path: '<path-to-repo>/packages/dsh-sidebar-layout'
  - name: '@local/dsh-user-data-backup'
    path: '<path-to-repo>/packages/dsh-user-data-backup'
```

### 全量验证命令

```bash
# 根目录挂载闸门（检查 manifest、locale、icon、patch、工具契约与路由规范）
node test/mount.mjs

# 各插件完整测试与 i18n 回归验证
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```

---

## English Documentation

Six production-ready, zero-dependency plugin bundles for **DeepSeek Harness (DSH)** with built-in **bilingual (`zh` / `en`) internationalization**. Every UI surface tracks `<html lang>` / `navigator.language` live via `MutationObserver`, and full-page plugins & backup settings provide manual language switchers persisted locally.

### Plugin Catalog

| Plugin | Release | Capabilities | i18n Switch / Locales | Docs |
|---|---|---|---|---|
| `@local/dsh-wxmp` | `v1.0.0` | WeChat Official Account Radar: hot rankings, article/account search, feeds & album monitoring, full-article extraction, Markdown export, trend radar | `dsh.wxmp.lang` · [zh](./packages/dsh-wxmp/locale/zh.json) / [en](./packages/dsh-wxmp/locale/en.json) | [README](./packages/dsh-wxmp/README.md) |
| `@local/dsh-remote` | `v2.8.0` | Remote Ops Workbench: SSH exec, 10-host cluster exec, SFTP browser/editor, 8KB chunked transfer, local port forwards, multi-tab PTY, browser noVNC desktop, native RDP/VNC launcher | `dsh.remote.lang` · [zh](./packages/dsh-remote/locale/zh.json) / [en](./packages/dsh-remote/locale/en.json) | [README](./packages/dsh-remote/README.md) |
| `@local/dsh-cicd` | `v3.0.0` | Local-First Lightweight CI/CD: `pipe.yml` DAG & live preview, local & cloud Runner v2, CAS artifact registry & promotions, env/approval guards, 5 deploy strategies, rollback, RBAC & hash-chained audit | `dsh.cicd.lang` · [zh](./packages/dsh-cicd/locale/zh.json) / [en](./packages/dsh-cicd/locale/en.json) | [README](./packages/dsh-cicd/README.md) |
| `@local/dsh-aihot` | `v2.1.0` | Daily Tech & AI Hot Feed: AIHot latest/hot/topics/deep/digest + OpenAI / Claude / Anthropic / Grok / Antigravity model tracker cards & 8 agent tools | `dsh.aihot.lang` · [zh](./packages/dsh-aihot/locale/zh.json) / [en](./packages/dsh-aihot/locale/en.json) | [README](./packages/dsh-aihot/README.md) |
| `@local/dsh-sidebar-layout` | `v2.0.0` | Sidebar & Full-Page Layout Overhaul: 4-section collapsible navigation, floating toggle chrome, and native theme token integration | Host `<html lang>` sync (`MutationObserver`) · [zh](./packages/dsh-sidebar-layout/locale/zh.json) / [en](./packages/dsh-sidebar-layout/locale/en.json) | [README](./packages/dsh-sidebar-layout/README.md) |
| `@local/dsh-user-data-backup` | `v1.0.0` | User Data Backup & Recovery: full DSH profile snapshots, scheduled backups, archive verification, and safe restore UI | `ctx.locale` / settings switcher · [zh](./packages/dsh-user-data-backup/locale/zh.json) / [en](./packages/dsh-user-data-backup/locale/en.json) | [README](./packages/dsh-user-data-backup/README.md) |

### Verification

Run the root mount gate plus each package's smoke and i18n suites:

```bash
node test/mount.mjs
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```
