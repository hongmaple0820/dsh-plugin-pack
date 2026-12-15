# 更新日志 · Changelog

> 本项目所有值得记录的变更都写在这里。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号与根 `package.json` 对齐。
> All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions align with the root `package.json`.

**项目 / Project:** DSH Plugin Pack（`@hongmaple0820/dsh-*`）
**当前版本 / Current version:** `1.0.0` · **最后更新 / Last updated:** 2026-12-15
**路线图 / Roadmap:** [`ROADMAP.md`](ROADMAP.md) · **官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/#changelog>

---

## [Unreleased] - 2026-12-15

### 新增 / Added
- 官网新增「更新路线图（`#roadmap`）」与「更新日志（`#changelog`）」章节并进入顶部导航；版本、路线图与日志数据集中在 `docs/releases.js` 单一数据源，当前版本通过 `[data-version]` 与 `package.json` 绑定。
- `dsh-agent-pack` 交互式 CLI 新增品牌横幅（版本、作者「鸿枫 / hongmaple」、作者官网、项目官网、开源协议）与分步向导：`setup` / `connect` 支持编号选择宿主、插件包、安装模式，带默认项标记、计划摘要与结果总结。
- `dsh-agent-pack` 新增 `--json` 统一契约：非 TTY、`--yes` 或 `--json` 下 stdout 仅输出可直接 `JSON.parse` 的纯 JSON，不输出横幅、动画或提问。
- 新增 `update` 交互式确认（展示当前版本 → 最新版本与同步内容）、`uninstall` / `uninstall-all` 交互式卸载预览（默认保留个人记忆数据，清除数据需二次确认）。
- 仓库根新增 `ROADMAP.md` 与 `CHANGELOG.md`（中英双语），三份 README 增加路线图、更新日志与官网锚点入口。

### 变更 / Changed
- `dsh-agent-pack` 交互式流程支持 `NO_COLOR`、文本状态符号（`[x]` / `>` / `✓` / `!`）与 `Ctrl+C` 取消提示（退出码 130）。

### 修复 / Fixed
- 修复官网顶部导航与文档中缺少路线图 / 更新日志入口的问题。

---

## [1.0.0] - 2026-12-02

### 新增 / Added
- 发布 6 款零额外第三方运行时依赖的 DeepSeek Harness 原生插件：`@hongmaple0820/dsh-wxmp`、`dsh-remote`、`dsh-cicd`、`dsh-aihot`、`dsh-sidebar-layout`、`dsh-user-data-backup`，内置中英双语（`en` / `zh`）与零构建静态官网。
- 新增 `@hongmaple0820/dsh-agent-pack` 多 Agent 统一运行时：单一本地常驻 Daemon、MCP Hub、stdio 自愈桥与离线 Web 工作台。
- 发布 DSH Plugin Pack Community License v2.0：制品（npm 包、Release 离线包、静态官网）任何用途免费含商用；源码商业使用需付费书面授权。

### 变更 / Changed
- 全量包迁移到 `@hongmaple0820/dsh-*` 公共 npm 作用域，统一官网与 README 的品牌、作者与协议说明。

### 修复 / Fixed
- 统一各插件 `cordis.patch.yml`、i18n 词典与离线打包校验流程，修复跨平台路径与安装清单不一致问题。

---

相关链接 / Links：[路线图 ROADMAP](ROADMAP.md) · [官网更新日志](https://hongmaple0820.github.io/dsh-plugin-pack/#changelog) · [官网路线图](https://hongmaple0820.github.io/dsh-plugin-pack/#roadmap) · [发版指南](docs/RELEASE.md)
