/*
 * Single source of truth for the public product version, roadmap and changelog.
 * Keep this file in sync with ROADMAP.md, CHANGELOG.md and package.json:
 *  - `current` must equal the root package.json `version`.
 *  - Every roadmap/changelog item carries both `zh` and `en` copy with identical keys.
 *  - Status markers are text-based so they never rely on color alone.
 */
window.DSH_RELEASES = {
  product: 'DSH Plugin Pack',
  current: '1.0.0',
  lastUpdated: '2026-12-15',
  roadmap: {
    now: [
      {
        id: 'v1-artifacts',
        status: 'released',
        zh: {
          title: '双轨协议与 6 款原生 DSH 插件',
          desc: 'Community License v2.0（制品免费含商用）+ 6 款零额外运行时依赖插件 + 多 Agent 统一运行时 1.0.0 已发布。',
        },
        en: {
          title: 'Dual-track license & 6 native DSH plugins',
          desc: 'Community License v2.0 (artifacts free, commercial use included) + six zero-extra-dependency plugins + the multi-agent runtime shipped in 1.0.0.',
        },
      },
      {
        id: 'interactive-cli',
        status: 'in-progress',
        zh: {
          title: '交互式 CLI 体验升级',
          desc: '无参数入口、setup / connect / install / update / uninstall 统一品牌横幅、分步向导、计划摘要与结果总结；非 TTY 与 --json 保持纯 JSON。',
        },
        en: {
          title: 'Interactive CLI experience upgrade',
          desc: 'Branded banner, numbered wizard, plan summary and result recap for the no-arg entry plus setup / connect / install / update / uninstall; pure JSON stays intact for non-TTY and --json.',
        },
      },
      {
        id: 'site-roadmap',
        status: 'in-progress',
        zh: {
          title: '官网路线图与更新日志',
          desc: '官网新增 #roadmap 与 #changelog 章节，版本、路线图与日志数据集中在 docs/releases.js，当前版本与 package.json 绑定。',
        },
        en: {
          title: 'Website roadmap & changelog',
          desc: 'New #roadmap and #changelog sections driven by docs/releases.js as the single data source, with the current version bound to package.json.',
        },
      },
      {
        id: 'docs-alignment',
        status: 'in-progress',
        zh: {
          title: '文档与发布面持续对齐',
          desc: '三份 README、官网与 npm 包页面保持同一套作者、协议、安装与社区信息。',
        },
        en: {
          title: 'Docs & release surface alignment',
          desc: 'All three READMEs, the website and npm package pages keep one consistent set of author, license, install and community facts.',
        },
      },
    ],
    next: [
      {
        id: 'host-observability',
        status: 'planned',
        zh: {
          title: '原生宿主安装可观测性',
          desc: 'connect / update-platforms 输出更细粒度的漂移原因与可操作修复建议，并支持按宿主回滚。',
        },
        en: {
          title: 'Native host install observability',
          desc: 'connect / update-platforms report finer-grained drift reasons with actionable fixes, plus per-host rollback.',
        },
      },
      {
        id: 'doctor-self-heal',
        status: 'planned',
        zh: {
          title: '一键自检与修复',
          desc: 'doctor 覆盖 Node 版本、宿主配置备份、Daemon 端口占用、插件数据目录权限与更新源连通性。',
        },
        en: {
          title: 'One-command doctor & self-healing',
          desc: 'doctor covers Node version, host config backups, daemon port conflicts, plugin data permissions and update registry reachability.',
        },
      },
      {
        id: 'offline-install',
        status: 'planned',
        zh: {
          title: '离线安装体验',
          desc: '离线整包提供带校验和的交互式引导，断网环境也能完成宿主接入。',
        },
        en: {
          title: 'Offline install experience',
          desc: 'Interactive, checksum-verified guidance for offline bundles so air-gapped machines can connect hosts too.',
        },
      },
      {
        id: 'changelog-automation',
        status: 'planned',
        zh: {
          title: '更新日志自动化',
          desc: '发版脚本从提交记录生成 CHANGELOG 草稿，并在发布前校验版本号与 package.json 一致。',
        },
        en: {
          title: 'Changelog automation',
          desc: 'The release script drafts CHANGELOG entries from commits and verifies version parity with package.json before publishing.',
        },
      },
    ],
    later: [
      {
        id: 'more-hosts',
        status: 'planned',
        zh: {
          title: '更多原生插件平台适配',
          desc: '跟进主流 Agent 宿主的插件规范变化，保持单一 Daemon 与共享 SQLite 架构。',
        },
        en: {
          title: 'More native plugin hosts',
          desc: 'Track plugin-spec changes across major agent hosts while keeping the single-daemon and shared-SQLite architecture.',
        },
      },
      {
        id: 'plugin-sandbox',
        status: 'planned',
        zh: {
          title: '插件权限与安全沙箱',
          desc: '为第三方插件提供能力声明、最小权限与审计日志。',
        },
        en: {
          title: 'Plugin permissions & sandbox',
          desc: 'Capability declarations, least privilege and audit logs for third-party plugins.',
        },
      },
      {
        id: 'roadmap-visual',
        status: 'planned',
        zh: {
          title: '可视化路线图筛选与同步',
          desc: '官网支持按状态筛选路线图条目，并与 GitHub Milestones 建立只读同步。',
        },
        en: {
          title: 'Filterable roadmap & milestone sync',
          desc: 'Filter roadmap items by status on the site and mirror GitHub Milestones read-only.',
        },
      },
    ],
  },
  changelog: [
    {
      version: 'Unreleased',
      date: '2026-12-15',
      zh: {
        tag: '进行中',
        added: [
          '官网新增「更新路线图（#roadmap）」与「更新日志（#changelog）」章节并进入顶部导航；版本、路线图与日志数据集中在 docs/releases.js，当前版本通过 [data-version] 与 package.json 绑定。',
          'dsh-agent-pack 交互式 CLI 新增品牌横幅（版本、作者「鸿枫 / hongmaple」、作者官网、项目官网、开源协议）与分步向导：setup / connect 支持编号选择宿主、插件包、安装模式，带默认项标记、计划摘要与结果总结。',
          'dsh-agent-pack 新增 --json 统一契约：非 TTY、--yes 或 --json 下 stdout 仅输出可直接 JSON.parse 的纯 JSON，不输出横幅、动画或提问。',
          '新增 update 交互式确认（展示当前版本 → 最新版本与同步内容）、uninstall / uninstall-all 交互式卸载预览（默认保留个人记忆数据，清除数据需二次确认）。',
          '仓库根新增 ROADMAP.md 与 CHANGELOG.md（中英双语），三份 README 增加路线图、更新日志与官网锚点入口。',
        ],
        changed: [
          'dsh-agent-pack 交互式流程支持 NO_COLOR、文本状态符号（[x] / > / ✓ / !）与 Ctrl+C 取消提示（退出码 130）。',
        ],
        fixed: [
          '修复官网顶部导航与文档中缺少路线图 / 更新日志入口的问题。',
        ],
      },
      en: {
        tag: 'In progress',
        added: [
          'The website gains Roadmap (#roadmap) and Changelog (#changelog) sections linked from the top navigation; versions, roadmap and log data live in docs/releases.js and the current version binds to package.json via [data-version].',
          'The dsh-agent-pack interactive CLI now shows a branded banner (version, author 鸿枫 / hongmaple, author site, project site, license) and a numbered wizard: setup / connect let you pick hosts, plugin bundle and install mode by number with default markers, a plan summary and a result recap.',
          'dsh-agent-pack adopts a unified --json contract: on non-TTY, --yes or --json, stdout is pure parseable JSON with no banner, animation or prompts.',
          'update now confirms interactively (current version → latest version and what will be synced); uninstall / uninstall-all preview removals and preserved personal data, keeping data by default and requiring double confirmation to purge.',
          'ROADMAP.md and CHANGELOG.md added at the repository root (bilingual); all three READMEs link to the roadmap, changelog and website anchors.',
        ],
        changed: [
          'dsh-agent-pack interactive flows respect NO_COLOR, use text status markers ([x] / > / ✓ / !) and print a clear Ctrl+C cancellation notice (exit code 130).',
        ],
        fixed: [
          'Fixed the missing roadmap / changelog entry points in the website navigation and docs.',
        ],
      },
    },
    {
      version: '1.0.0',
      date: '2026-12-02',
      zh: {
        tag: '稳定版',
        added: [
          '发布 6 款零额外第三方运行时依赖的 DeepSeek Harness 原生插件：@hongmaple0820/dsh-wxmp、dsh-remote、dsh-cicd、dsh-aihot、dsh-sidebar-layout、dsh-user-data-backup，内置中英双语与零构建静态官网。',
          '新增 @hongmaple0820/dsh-agent-pack 多 Agent 统一运行时：单一本地常驻 Daemon、MCP Hub、stdio 自愈桥与离线 Web 工作台。',
          '发布 DSH Plugin Pack Community License v2.0：制品（npm 包、Release 离线包、静态官网）任何用途免费含商用；源码商业使用需付费书面授权。',
        ],
        changed: [
          '全量包迁移到 @hongmaple0820/dsh-* 公共 npm 作用域，统一官网与 README 的品牌、作者与协议说明。',
        ],
        fixed: [
          '统一各插件 cordis.patch.yml、i18n 词典与离线打包校验流程，修复跨平台路径与安装清单不一致问题。',
        ],
      },
      en: {
        tag: 'Stable',
        added: [
          'Released six zero-extra-runtime-dependency native DeepSeek Harness plugins: @hongmaple0820/dsh-wxmp, dsh-remote, dsh-cicd, dsh-aihot, dsh-sidebar-layout and dsh-user-data-backup, with bilingual zh/en locales and a zero-build static website.',
          'Added @hongmaple0820/dsh-agent-pack, the unified multi-agent runtime: a single local daemon, MCP Hub, self-healing stdio bridge and offline Web Workbench.',
          'Published DSH Plugin Pack Community License v2.0: artifacts (npm packages, Release bundles, static site) are free for any purpose including commercial use; commercial use of the source code requires a paid written license.',
        ],
        changed: [
          'Migrated all packages to the public @hongmaple0820/dsh-* npm scope and unified brand, author and license copy across the website and READMEs.',
        ],
        fixed: [
          'Unified cordis.patch.yml, i18n dictionaries and offline packaging verification across plugins; fixed cross-platform path and install-manifest mismatches.',
        ],
      },
    },
  ],
}
