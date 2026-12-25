# @hongmaple0820/dsh-user-data-backup

> **v1.1.1** · 独立数据管理插件：本地备份恢复、快照回滚与多云校验同步  
> **Independent Data Management for DSH: Verified Backups, Safe Rollback & Cloud Sync**

[![version](https://img.shields.io/badge/version-1.1.1-blue.svg)](#)
[![i18n](https://img.shields.io/badge/i18n-中文%20%2F%20English-informational.svg)](#国际化支持--internationalization)
[![Star](https://img.shields.io/badge/Star-Support%20the%20project-f59e0b.svg)](https://github.com/hongmaple0820/dsh-plugin-pack)
[![Community](https://img.shields.io/badge/Community-Sponsor%20%26%20Community-10b981.svg)](https://hongmaple0820.github.io/dsh-plugin-pack/#community)

[English Overview](#english-overview) · [快速安装](#快速安装) · [国际化支持](#国际化支持--internationalization) · [使用流程](#使用流程) · [远程备份与云端同步](#远程备份与云端同步) · [构建与测试](#构建与测试) · [接口与限制](#接口与限制) · [⭐ Star](https://github.com/hongmaple0820/dsh-plugin-pack)

> **⭐ 觉得好用就点个 Star：** [在 GitHub 点一下](https://github.com/hongmaple0820/dsh-plugin-pack)，让更多开发者发现这个插件 —— 免费，且不解锁任何功能。

---

独立的 DSH 数据管理插件，包含 Host 接口和「设置 → 数据管理」页面。实现由本包拥有，运行时使用宿主提供的 Session、Connection、Settings、Credentials 和 React 服务；不需要 DSH 源码检出，也不依赖 Claude Style 主题。当前开发验证不等于已安装到用户日常使用的 profile。

## 快速安装

在 DSH 目录执行（将 `<path-to-repo>` 替换为本地仓库实际路径）：

```bash
pnpm dsh plugin install <path-to-repo>/packages/dsh-user-data-backup
```

## 国际化支持 / Internationalization

- **插件元数据**：[locale/zh.json](./locale/zh.json) 与 [locale/en.json](./locale/en.json) 完整提供标准 DSH `meta.title` 与 `meta.description`。
- **界面双语机制**：客户端通过 `inject = ['slots', 'locale']` 对接官方 `ctx.locale.register('local.userData', copy)` 与 `ctx.locale.bind('local.userData')`；完整覆盖主工作台（[src/client.js](./src/client.js)）、云端同步面板（[src/remote-client.js](./src/remote-client.js)）与侧栏偏好面板（[src/browser-preferences-client.js](./src/browser-preferences-client.js)），共计 180 条中英双语词条 100% 对等，随宿主语言自动切换。

## 使用流程

页面采用「顶部资产态势栏 + 三段式工作台（本地备份与恢复 / 云端同步 / 侧栏偏好）」结构。顶部展示当前配置、本地配置文件/设置分区/会话/可回滚快照计数，以及云端同步实时状态灯；恢复预览与操作结果面板高优先级置顶展示，无论从本地拖拽区、恢复快照还是云端备份列表触发预览都立即可见。间距、圆角、边框与线性图标均取自宿主 `--dsw-*` 设计令牌与 `currentColor`，原生自适应亮暗主题，不依赖 Claude Style。

默认选择配置文件与设置。会话记录和凭据需要单独选择；导出会话时自动跳过正在运行的活跃会话并记录跳过数量，不再阻塞整个备份或定时云同步。凭据需要明确确认，导出的 ZIP 及恢复副本不加密。配置导出只包含 `package.json`、`cordis.patch.yml` 和 `pnpm-lock.yaml`，设置通过宿主描述信息脱敏。YAML 按语法树处理而不执行标签，无法解析时拒绝导出；字段名称与常见授权值的检查不能识别任意文本中的所有秘密。

导入支持点击或拖拽投递 ZIP，先透视归档元信息（来源配置、打包时间、归档包含组件与 SHA-256），再生成一次性恢复预览并展示每个文件的体积变化（原体积 → 新体积）、设置命名空间和风险说明。配置文件里的脱敏值会保留目标文件的当前值；含脱敏值的数组整体保留，避免把秘密移到其他条目。目标没有相应值时拒绝生成预览，需要先在目标上配置该值。合并使用预览时捕获并核对摘要的原文件，保留的秘密值不会返回浏览器。计划默认五分钟有效，过期自动禁用应用按钮，最多保存八份。服务拒绝重叠的数据准备或恢复操作。

每次恢复前将原始文件与原始设置统一留存至私有恢复快照目录（`user-data-recovery/<operationId>/`），再逐文件替换；文件哈希、目标目录身份、恢复目录身份、链接检查和设置 revision 在写入前重新核对。页面内置「本地恢复快照（回滚保险箱）」，支持直接对历史恢复快照发起一次性回滚预览（还原被替换文件与设置，并在内容未被修改前提下安全移除恢复时新建的文件）或二次确认清理快照。它不是跨文件事务，也不提供跨进程的文件系统锁。部分失败会列出已写入的文件、保留对应恢复快照，并在已有文件写入时提示重启；后续设置不会继续应用，也不会自动回滚。

## 浏览器侧栏偏好

数据管理页的「侧栏偏好」标签页可以单独下载和拖拽/选择恢复侧栏偏好 JSON。白名单仅包含 Claude Style 的侧栏视图和所选项目标识；不读取其他存储，也不纳入 ZIP、定时备份或远端传输。导入先显示视图和项目数量；若当前值在预览后变动，须重新预览。应用后刷新页面；目标上不存在的项目由主题在加载项目列表后移除。

## 远程备份与云端同步

支持 **GitHub 仓库（双模式）**、**WebDAV** 和 **S3 兼容服务**：
- **GitHub Releases 附件模式（推荐）**：基于 Node 原生 `fetch` 将备份 ZIP 以纯二进制流上传到专用私有 Release（默认标签 `dsh-backups`），无 Base64 33% 体积膨胀，支持 64 MiB 上限；删除过期备份时真正释放存储，**零 Git 提交历史膨胀**。上传前严格校验 `upload_url` 来源白名单（仅允许配置端点同源或 `https://uploads.github.com`），防止令牌外泄；空仓库或缺失分支自动初始化。
- **GitHub 仓库目录分支模式**：通过 Contents REST API 提交到指定分支目录（缺失分支自动从默认分支派生或初始化空仓库），适合轻量配置备份与直接在仓库树浏览。
- **WebDAV / S3**：使用维护中的 `webdav` 与 AWS SDK 客户端。目的地址要求 HTTPS；仅本机测试地址允许 HTTP。

所有连接密码、密钥和个人访问令牌均通过宿主 Credentials 服务保存，远端配置文件只记录引用；更换密钥或移除目标时自动清理本插件生成的旧凭据引用；缺少该服务时不能保存新的凭据。

保存目的地后可测试连接、立即备份、一键拉取最新备份预览（跨设备同步恢复）、刷新与搜索列表、下载、删除或移除目标。首次测试连接时即使备份目录或 Release 尚未创建也会校验目标可达性；每次上传使用唯一文件名，下载回读并核对 SHA-256 后才清理超过保留数量的本插件备份，不删除其他文件。若新备份已通过校验但旧备份清理失败，页面将备份记为成功并单独显示清理警告；新备份仍可下载恢复。

定时备份默认关闭，内置快捷间隔预设（关闭 / 15 分钟 / 1 小时 / 6 小时 / 24 小时），启用后仅在宿主运行期间执行；最短间隔一分钟，同一远端操作不会重叠。定时组件不包含凭据。当宿主提供 `tools` 服务时，插件还会可选注册只读诊断工具 `backup_status` 与受控云同步工具 `backup_sync_now`，绝不暴露任何密钥。

## 构建与测试

```powershell
# 在 packages/dsh-user-data-backup 目录执行
npm install --ignore-scripts
npm test
npm run build

# 或在仓库根目录运行全量测试
node --test packages/dsh-user-data-backup/test/*.test.js
```

包的 Host 入口由构建生成 `lib/host.js`，浏览器入口为 `lib/client.js`。协议与归档库打入 Host 产物，React 和宿主包保持外部依赖；`lib/THIRD_PARTY_NOTICES.txt` 收录实际打包库的许可文本。包内 `cordis.patch.yml` 仅声明本插件；不要同时启用旧版官方数据管理实现，以免出现重复页面和不同的恢复格式。

本包提供可重复的独立安装验收。先运行上述构建命令，再执行 `npm pack` 生成归档，并运行 `node scripts/verify-install.mjs --archive <tgz> --cli <已安装的dsh入口> --chrome <Chrome或Edge可执行文件>`。

## 接口与限制

Connection Fetch 提供经过宿主身份验证的精确路由 `/api/local-user-data.context`、`export`、`preview`、`apply`、`recovery.list`、`recovery.preview`、`recovery.delete`、`remote.status`、`remote.save`、`remote.clear` 和 `remote.run`。写入请求使用有界流式读取，GET 使用 buffered 模式以兼容现有宿主桥接。请求不能指定文件系统根目录。

ZIP 格式为 `dsh-user-data` version 1，包含清单、字节长度和 SHA-256。默认上限为归档 64 MiB、单文件 32 MiB、展开总量 256 MiB、10,000 个文件。导入拒绝绝对路径、越界、大小写或 Unicode 重名、文件与目录冲突、Windows 保留名称、符号链接、加密条目和清单不一致。

---

## ⭐ Star 支持

**Star 支持：** 如果 `@hongmaple0820/dsh-user-data-backup` 帮你省了时间，欢迎给 [GitHub 仓库点一个 Star](https://github.com/hongmaple0820/dsh-plugin-pack) —— 点 Star 免费、不解锁任何功能，只是让更多需要它的开发者找到这个项目，也是我们持续更新的直接动力。

Star 之后，还能顺手做这三件事：

1. **认领一个问题** —— 在 [Issues 里筛 `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22) 看看有没有能上手的，或[直接开一条 Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) 说你想用它做什么——真实的使用场景会直接变成下个版本的路线图。
2. **订阅新版本** —— 在仓库点 **Watch → Custom → Releases only**，或收藏[更新日志](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md)，新版本发布第一时间知道。
3. **把支持传下去** —— 把[在线文档](https://hongmaple0820.github.io/dsh-plugin-pack/)转给同事或群友；想更进一步，[官网社区](https://hongmaple0820.github.io/dsh-plugin-pack/#community)里有[赞赏 / 赞助说明](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor)——完全自愿、不解锁任何功能，也不改变协议条款。

> 感谢使用 `@hongmaple0820/dsh-user-data-backup` —— 每一个 Star、Issue 和建议都算数。

---

## English Overview

`@hongmaple0820/dsh-user-data-backup` **v1.1.1** is an independent DSH Settings plugin (**Settings → Data management**) providing local profile backup & restore, private recovery snapshots for safe rollback, and encrypted-credential cloud sync.

- **Local Backup & Verified Restore**: Packages `package.json`, `cordis.patch.yml`, `pnpm-lock.yaml`, redacted settings sections, inactive sessions (skipping active sessions gracefully), and explicitly confirmed credentials into SHA-256 verified ZIP archives (64 MiB archive limit). Generates one-time diff previews and retains private recovery snapshots (`user-data-recovery/<operationId>/`) for one-click rollback.
- **Cloud Sync (GitHub / WebDAV / S3)**: Supports GitHub Releases binary streaming, GitHub repository branch sync, WebDAV, and S3-compatible object storage with scheduled intervals, SHA-256 readback verification, and retention pruning.
- **Native Bilingual i18n (`zh` / `en`)**: Registers 180 bilingual copy keys via `ctx.locale.register('local.userData', copy)` alongside `locale/zh.json` and `locale/en.json`.

---

### ⭐ Star this project

**Star:** If `@hongmaple0820/dsh-user-data-backup` saves you time, a [Star on the repository](https://github.com/hongmaple0820/dsh-plugin-pack) is the simplest way to say thanks — it makes the project easier to find for the next developer who needs it, and it is the clearest signal of what to keep building. Starring is free and unlocks nothing extra.

After starring, three small things you can do next:

1. **Pick up something to work on** — filter [open issues by `good first issue`](https://github.com/hongmaple0820/dsh-plugin-pack/issues?q=is%3Aissue+label%3A%22good+first+issue%22), or [open an issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues/new) about what you want it to do; real use cases shape the next release.
2. **Follow new releases** — choose **Watch → Custom → Releases only** on the repository, or bookmark the [changelog](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/CHANGELOG.md); new versions land there first.
3. **Pass the support on** — send the [live docs](https://hongmaple0820.github.io/dsh-plugin-pack/) to a teammate or your group chat; for more, the [community section](https://hongmaple0820.github.io/dsh-plugin-pack/#community) covers the [voluntary sponsor / tip options](https://hongmaple0820.github.io/dsh-plugin-pack/#sponsor) — always optional, never unlocks features and never changes the license.

> Thank you for using `@hongmaple0820/dsh-user-data-backup` — every Star, issue and idea counts.

---

**作者 / Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **协议 / License:** [DSH Plugin Pack 社区许可协议 v2.0](https://github.com/hongmaple0820/dsh-plugin-pack/blob/main/LICENSE)（使用发布的制品免费，含商业使用；源码商用需付费授权） · **官网 / Website:** <https://hongmaple0820.github.io/dsh-plugin-pack/> · **商业授权 / Commercial licensing:** 2496155694@qq.com

**社区 / Community:** [GitHub](https://github.com/hongmaple0820/dsh-plugin-pack) · QQ 群 `628043364`（仅限技术交流，商业授权请走邮箱、官网或联系作者微信/QQ）· 微信 `mapleCx330` · QQ `2496155694` · 微信公众号「鸿枫技术栈」· X [@hongmaple0820](https://x.com/hongmaple0820) · B站 <https://space.bilibili.com/435181713>
