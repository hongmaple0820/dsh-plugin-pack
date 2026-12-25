# 更新路线图 · Roadmap

> **项目 / Project:** DSH Plugin Pack（`@hongmaple0820/dsh-*`）
> **当前版本 / Current version:** `1.0.0`（`dsh-agent-pack` `0.3.0`）
> **最后更新 / Last updated:** 2026-12-16
> **作者 / Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/)
> **官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/#roadmap>

> 路线图代表**方向**而非承诺：条目可能随反馈调整优先级；已完成的能力一律回写到 [`CHANGELOG.md`](CHANGELOG.md)，不在这里长期保留「已完成」状态。
> This roadmap expresses **direction, not a commitment**: priorities may shift with feedback. Anything shipped is written back to [`CHANGELOG.md`](CHANGELOG.md) instead of lingering here as "done".

---

## Now · 正在进行（当前版本线）

- [DONE] **交互式 CLI 体验升级**：`dsh-agent-pack` 的无参数入口、`setup` / `connect` / `install` / `update` / `uninstall` 统一品牌横幅、分步向导、计划摘要与结果总结；非 TTY / `--yes` / `--json` 保持纯 JSON 契约。
- [DONE] **官网路线图与更新日志**：官网新增 `#roadmap` 与 `#changelog` 章节，版本与路线图数据集中在 `docs/releases.js` 单一数据源，中英双语文案同步。
- [DONE] **站内文档中心、在线留言与访问统计**：19 篇仓库文档（教程、FAQ、三份 README、7 份插件 README、更新日志、路线图、协议、发版指南、贡献指南、技术规范）预渲染为 `docs/pages/*.js` 并按需加载，官网 `#docs` 章节与插件卡片支持站内阅读、侧栏目录与 `#doc/<slug>` 深链；`#guestbook` 基于真实 GitHub Issues 留言；右下角悬浮 HUD 采用混合访问统计（Vercount 提供 PV / UV / 本页浏览，自建多站点共享计数 Worker 提供在线人数，另附 GitHub Star）；`scripts/docs-health.mjs` 接入发版门禁。
- [DONE] **文档与发布面持续对齐**：三份 README、官网与 npm 包页面保持同一套作者、协议、安装与社区信息；7 个子包 `package.json` 补齐 `license` / `author` / `bugs` / `repository` 并随包附带 `LICENSE`，子包 README 版本声明与 `package.json` 对齐并统一作者 / 协议 / 社区页脚；`docs:health` 增加子包元数据门禁。
- [DONE] **更新日志自动化**：`scripts/changelog-draft.mjs` 从 Conventional Commits 生成 Keep a Changelog 草稿（`--write` 写入 `CHANGELOG.md` 并同步头部版本/日期），`--check` 在发版前校验根 `package.json`、`docs/releases.js` 与 `CHANGELOG.md` 版本一致且子包版本号合法，已接入 `release.mjs`、`release:check` 与 `prerelease`。
- [DONE] **一键自检与修复**：`doctor` 覆盖 Node.js 版本与内置 `node:sqlite`、插件数据目录读写权限、Daemon 锁与端口占用、已连接宿主的配置备份（`*.dsh-backup.*`，`--fix` 可补建）与更新源连通性（默认探测，`--offline` 跳过）；`--fix` 仅修复缺失目录、陈旧锁、旧数据迁移与缺失备份，不覆盖个人数据。
- [DONE] **原生宿主安装可观测性**：`connect` / `platform-status` / `update-platforms` 输出结构化漂移原因（`driftDetails`：缺失回执、SHA-256 校验不匹配、版本落后、源码清单变更、本地桥接路径失效）与可执行修复建议（`remediationHints`）；每次接入/更新自动记录按宿主回滚快照（`~/.dsh-agent-pack/rollbacks/<hostId>.json`），支持 `rollback-platform` CLI、Daemon API 与 Web 工作台按宿主预览与安全回滚（保留个人数据）。
- [DONE] **离线安装体验**：`scripts/pack-offline.mjs` 在离线整包内生成覆盖全部文件的 `BUNDLE-SHA256SUMS.txt` 与断网引导脚本（`offline-setup.mjs`、`install-offline.cmd` / `install-offline.sh`），支持 Node `>= 22` 与 SHA-256 完整性自检、零外网交互式 14 宿主本地接入、`doctor --offline` 体检及篡改拦截。

## Next · 下一步（下一个小版本）

> 当前版本线已排期的 Next 条目已全部落地并同步回写至 [`CHANGELOG.md`](CHANGELOG.md)；下一阶段将从下方 Later 方向中按反馈挑选排期。

## Later · 远期方向

- [ ] **更多原生插件平台适配**：跟进主流 Agent 宿主的插件规范变化，保持单一 Daemon 与共享 SQLite 架构。
- [ ] **插件权限与安全沙箱**：为第三方插件提供能力声明、最小权限与审计日志。
- [ ] **可视化路线图**：官网已支持按状态筛选路线图条目（已上线）；剩余部分为与 GitHub Milestones 建立只读同步。
- [ ] **社区共创**：插件模板、示例仓库与贡献者指南的持续完善。

---

## 状态标记说明 · Status legend

| 标记 / Marker | 含义 / Meaning |
|---|---|
| `[DONE]` | 已发布，详情见 [`CHANGELOG.md`](CHANGELOG.md) / Shipped, see [`CHANGELOG.md`](CHANGELOG.md) |
| `[WIP]` | 进行中，当前版本线内推进 / In progress on the current line |
| `[PLAN]` | 计划中，尚未排期 / Planned, not yet scheduled |

---

相关链接 / Links：[更新日志 CHANGELOG](CHANGELOG.md) · [官网路线图](https://hongmaple0820.github.io/dsh-plugin-pack/#roadmap) · [官网更新日志](https://hongmaple0820.github.io/dsh-plugin-pack/#changelog) · [参与贡献](CONTRIBUTING.zh-CN.md)
