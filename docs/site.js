(() => {
  const REPO_URL = 'https://github.com/hongmaple0820/dsh-plugin-pack'
  const NPM_BASE = 'https://www.npmjs.com/package/'
  const STORAGE_LANG = 'dsh.pack.site.lang'
  const STORAGE_THEME = 'dsh.pack.site.theme'

  const ICONS = {
    'dsh-wxmp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M6.5 2C3.9 2 2 3.9 2 6.2c0 1.3.6 2.4 1.6 3.2l-.4 1.7 1.9-.9c.4.1.9.2 1.4.2h.4A3.6 3.6 0 0 1 7 9.4c0-2.2 2-4 4.5-4h.3C11.4 3.5 9.2 2 6.5 2zm-1.6 3a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6zm3.2 0a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6zM11.5 6.5C9.6 6.5 8 7.8 8 9.4s1.6 2.9 3.5 2.9c.4 0 .8-.1 1.1-.2l1.5.7-.3-1.4c.7-.5 1.2-1.2 1.2-2 0-1.6-1.6-2.9-3.5-2.9zm-1.2 2.3a.6.6 0 1 1 0-1.3.6.6 0 0 1 0 1.3zm2.4 0a.6.6 0 1 1 0-1.3.6.6 0 0 1 0 1.3z"/></svg>`,
    'dsh-remote': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="iconRemoteBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c6dd0"/><stop offset="1" stop-color="#0a2540"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#iconRemoteBg)"/><circle cx="23" cy="12" r="3.4" fill="#8fd3ff"/><circle cx="41" cy="12" r="3.4" fill="#8fd3ff"/><path d="M23 12h18M32 13.5v4.5" stroke="#8fd3ff" stroke-width="1.7" stroke-linecap="round" opacity="0.75"/><rect x="12" y="18" width="40" height="32" rx="5" fill="#06203a" stroke="#bfe6ff" stroke-width="2.4"/><path d="M20 27l5.5 5.5L20 38" fill="none" stroke="#f4fbff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M29 39h9" stroke="#7fe0c0" stroke-width="3" stroke-linecap="round"/></svg>`,
    'dsh-cicd': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="32" r="6"/><circle cx="32" cy="14" r="5"/><circle cx="32" cy="50" r="5"/><circle cx="51" cy="32" r="6"/><path d="M18.5 29.5 27 17.8"/><path d="M18.5 34.5 27 46.2"/><path d="M37 17.8 45.5 29.5"/><path d="M37 46.2 45.5 34.5"/><path d="M28 32h8"/></svg>`,
    'dsh-aihot': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="iconAihotInk" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2f6df6"/><stop offset="1" stop-color="#18b6a4"/></linearGradient></defs><rect x="3" y="3" width="58" height="58" rx="16" fill="#101623"/><rect x="3.75" y="3.75" width="56.5" height="56.5" rx="15.25" fill="none" stroke="#2b3550" stroke-width="1.5"/><rect x="14" y="36" width="8" height="16" rx="4" fill="url(#iconAihotInk)" opacity="0.55"/><rect x="28" y="26" width="8" height="26" rx="4" fill="url(#iconAihotInk)" opacity="0.8"/><rect x="42" y="15" width="8" height="37" rx="4" fill="url(#iconAihotInk)"/><circle cx="52" cy="20" r="4.5" fill="#7ef0d0"/></svg>`,
    'dsh-sidebar-layout': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="8" width="56" height="48" rx="8" fill="none" stroke="currentColor" stroke-width="3.2"/><line x1="24" y1="8" x2="24" y2="56" stroke="currentColor" stroke-width="3.2"/><line x1="10" y1="22" x2="20" y2="22" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="10" y1="30" x2="20" y2="30" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="10" y1="38" x2="20" y2="38" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="30" y1="22" x2="54" y2="22" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="30" y1="32" x2="48" y2="32" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="30" y1="42" x2="52" y2="42" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
    'dsh-user-data-backup': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M18 46h28.5a10.5 10.5 0 0 0 1.6-20.88A15.5 15.5 0 0 0 18.2 21.5 11.5 11.5 0 0 0 18 46Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 31.5a7.5 7.5 0 0 1 12.2-2.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M38.8 24.4v5h-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 35.5a7.5 7.5 0 0 1-12.2 2.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M25.2 42.6v-5h5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 54h28" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/></svg>`,
  }

  const PLUGINS = [
    {
      id: 'dsh-wxmp',
      pkg: '@hongmaple0820/dsh-wxmp',
      version: '1.0.0',
      category: 'intel',
      toolsCount: 21,
      routesCount: 32,
      i18nKey: 'dsh.wxmp.lang',
      testCmd: 'node --test packages/dsh-wxmp/test/*.mjs',
      zh: {
        title: '公众号热点雷达',
        summary: '微信公众号热点追踪、免登录合集订阅、微信读书降级防频控、全文抓取、多格式导出与跨平台热文共振分析。',
        highlights: [
          '支持「合集免登录零频控订阅」与微信读书通道降级，绕开官方 200013 限频与扫码过期',
          '内置全网热文发现、跨号话题共振雷达、行业榜单与每日早报简报',
          '一键导出 Markdown(ZIP) / JSON / HTML / DOCX / XLSX / EPUB / PDF 与 RSS 2.0 订阅源',
          '21 个原生 AI Agent 工具 + 32 条安全同源 HTTP 路由，支持飞书/钉钉/企业微信 Webhook 推送',
        ],
        configSample: `- id: dsh-wxmp\n  name: '@hongmaple0820/dsh-wxmp'\n  # 可在面板内直接配置合集链接、行业精选包与 Webhook`,
      },
      en: {
        title: 'WeChat Official Account Radar',
        summary: 'Zero-dependency WeChat Official Account intelligence workbench: album subscriptions, WeRead fallback, full-article extraction, multi-format export, and cross-account hot radar.',
        highlights: [
          'Login-free Album channel monitoring & WeRead fallback to bypass official 200013 rate limits',
          'Cross-platform hot article discovery, multi-account topic resonance radar, and daily briefings',
          'Export articles as Markdown (ZIP), JSON, HTML, DOCX, XLSX, EPUB, PDF, plus live RSS 2.0 feeds',
          '21 native AI Agent tools + 32 same-origin HTTP routes + Webhook alerts (Feishu / DingTalk / WeCom)',
        ],
        configSample: `- id: dsh-wxmp\n  name: '@hongmaple0820/dsh-wxmp'\n  # Configure album feeds, curated packs & webhooks right in the UI`,
      },
    },
    {
      id: 'dsh-remote',
      pkg: '@hongmaple0820/dsh-remote',
      version: '2.8.0',
      category: 'devops',
      toolsCount: 13,
      routesCount: 36,
      i18nKey: 'dsh.remote.lang',
      testCmd: 'node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs',
      zh: {
        title: '远程主机运维工作台',
        summary: 'SSH 单机/10 机并发执行、SFTP 浏览与在线编辑、8KB 分块上传下载、本地端口转发、多标签 PTY 终端与免客户端 noVNC 桌面。',
        highlights: [
          '统一连接池支持 ssh / telnet / rdp / vnc 四协议，支持最多 3 跳 SSH 跳板链与 env/group/tag 分组',
          '多标签交互式终端（括号粘贴、尺寸自适应、刷新重连、4MB 会话日志下载）',
          '浏览器内置 noVNC 远程桌面（经 SSH 隧道安全转发 + 双向剪贴板 + 全屏截图复制）',
          '13 个结构化 remote_* Agent 工具（含 10 台并发巡检 remote_cluster_exec），凭据永不回传前端',
        ],
        configSample: `- id: dsh-remote\n  name: '@hongmaple0820/dsh-remote'\n  config:\n    hosts:\n      prod-web:\n        host: 10.0.1.20\n        user: deploy\n        passwordEnv: PROD_SSH_PASS`,
      },
      en: {
        title: 'Remote Ops Workbench',
        summary: 'Full-featured SSH/SFTP/PTY/Port-Forwarding workbench with 10-host cluster exec, inline SFTP editor, chunked file transfer, and browser-native noVNC remote desktop.',
        highlights: [
          'Unified connection pool for ssh / telnet / rdp / vnc with up to 3-hop SSH bastion jump chains',
          'Multi-tab resumable PTY terminal with bracketed paste, dynamic resize, command history & 4MB logs',
          'Clientless browser noVNC remote desktop tunneled over SSH with two-way clipboard & screenshot copy',
          '13 structured remote_* Agent tools (including 10-host remote_cluster_exec); secrets never leave Host',
        ],
        configSample: `- id: dsh-remote\n  name: '@hongmaple0820/dsh-remote'\n  config:\n    hosts:\n      prod-web:\n        host: 10.0.1.20\n        user: deploy\n        passwordEnv: PROD_SSH_PASS`,
      },
    },
    {
      id: 'dsh-cicd',
      pkg: '@hongmaple0820/dsh-cicd',
      version: '3.0.0',
      category: 'devops',
      toolsCount: 37,
      routesCount: 50,
      i18nKey: 'dsh.cicd.lang',
      testCmd: 'node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs',
      zh: {
        title: '本地优先轻量 CI/CD 流水线',
        summary: 'pipe.yml 可视化编排与展开预览、本地/云端 Runner v2 构建、CAS 制品库与 OCI/Maven/npm/PyPI 只读仓库、5 种发布策略、一键回滚与 RBAC 哈希链审计。',
        highlights: [
          '支持 DSL v1/v2 DAG 矩阵执行、内置 9 种项目脚手架模板与三栏实时预览编辑器（⌘K 命令面板）',
          '5 种发布策略（serial / parallel / rolling / canary / blue-green）+ Native/Container/K8s 执行器',
          'AES-256-GCM 静态加密密钥、生产五条件环境护栏、审批门、RBAC 角色与防篡改哈希链审计日志',
          '37 个 cicd_* 工具 + 50 条路由 + WebSocket 实时日志流，基于 Node 22 内置 node:sqlite 零外部依赖',
        ],
        configSample: `- id: dsh-cicd\n  name: '@hongmaple0820/dsh-cicd'\n  config:\n    workDir: ~/.dsh-cicd\n    defaultTarget: prod`,
      },
      en: {
        title: 'Local-First Lightweight CI/CD',
        summary: 'pipe.yml visual editor & DAG runner, local/cloud Runner v2, CAS artifact & package registries, 5 deploy strategies, instant rollback, RBAC & hash-chained audit logs.',
        highlights: [
          'DSL v1/v2 DAG + matrix builds, 9 built-in templates, 3-column live expansion preview & ⌘K palette',
          '5 deploy strategies (serial / parallel / rolling / canary / blue-green) + Native / Container / K8s actuators',
          'AES-256-GCM encrypted secrets, 5-condition prod guards, approval gates, RBAC & tamper-evident audit chain',
          '37 cicd_* Agent tools + 50 routes + live WebSocket logs powered by built-in Node 22 node:sqlite',
        ],
        configSample: `- id: dsh-cicd\n  name: '@hongmaple0820/dsh-cicd'\n  config:\n    workDir: ~/.dsh-cicd\n    defaultTarget: prod`,
      },
    },
    {
      id: 'dsh-aihot',
      pkg: '@hongmaple0820/dsh-aihot',
      version: '2.1.0',
      category: 'intel',
      toolsCount: 8,
      routesCount: 12,
      i18nKey: 'dsh.aihot.lang',
      testCmd: 'node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs',
      zh: {
        title: 'AI 热点与模型动态中心',
        summary: '实时追踪 AIHot 每日快讯、热榜专题、周报月报，集成大模型免费额度、重置日历、排行榜与 8 个只读情报 Agent 工具。',
        highlights: [
          '覆盖最新资讯、热门榜、专题聚合、深度故事、周报/月报与正文免跳出阅读',
          '内置免费额度卡册、各大模型重置日历（Codex / Claude / Antigravity / Grok）与模型排行榜',
          '8 个只读 aihot_* 工具，让 DSH Agent 随时检索最新 AI 动态与事件脉络',
          '完整中英双语切换与 DSH 原生主题令牌融合',
        ],
        configSample: `- id: dsh-aihot\n  name: '@hongmaple0820/dsh-aihot'`,
      },
      en: {
        title: 'AIHot News & Model Tracker',
        summary: 'Real-time AI news feed, hot topics, weekly/monthly digests, free-token cards, model reset calendars, leaderboards, and 8 read-only Agent tools.',
        highlights: [
          'Browse latest items, hot topics, story timelines, weekly/monthly digests & clean inline article reader',
          'Built-in free-token directory, quota reset calendars (Codex / Claude / Antigravity / Grok) & leaderboards',
          '8 read-only aihot_* tools enabling DSH agents to query fresh AI industry developments on demand',
          'Full zh/en bilingual switching with native DSH design-token styling',
        ],
        configSample: `- id: dsh-aihot\n  name: '@hongmaple0820/dsh-aihot'`,
      },
    },
    {
      id: 'dsh-sidebar-layout',
      pkg: '@hongmaple0820/dsh-sidebar-layout',
      version: '2.1.0',
      category: 'workspace',
      toolsCount: 0,
      routesCount: 0,
      i18nKey: 'Auto <html lang>',
      testCmd: 'node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs',
      zh: {
        title: '侧边栏调度台与会话雷达',
        summary: '重构 DSH 左侧导航与会话列表：可拖拽分割、面板置顶隐藏、未读/归档/工作区筛选，按日期或工作区分组并显示真实日期；提醒胶囊贴合侧栏、永不遮挡底部输入区。',
        highlights: [
          '实时感知多会话状态优先级（approval > question > error > running > done > idle），图标化状态字形与未读圆点',
          '未读/已读、未归档/已归档、运行中/异常多维度筛选，工作区视图按 cwd 分组成项目',
          '日期分组显示具体日期（今天 · 12-05 / 近 7 天 · 11-29 ~ 12-05），近 7 天与更早再按天拆子组',
          '提醒胶囊宽度限制在侧栏列内并按输入区高度让位，绝不压住输入框与停止按钮',
          '所有样式限定在自有节点并跟随 --dsw-* 主题令牌，可用 window.dshSidebarLayout.disable() 与其他插件共存',
        ],
        configSample: `- id: dsh-sidebar-layout\n  name: '@hongmaple0820/dsh-sidebar-layout'`,
      },
      en: {
        title: 'Sidebar Mission Control & Session Radar',
        summary: 'Reimagined DSH sidebar: split-drag resizing, panel pin/hide, unread/archive/workspace filters, date and workspace grouping with real dates, plus a composer-safe alert pill that never covers the input box.',
        highlights: [
          'Live session radar with strict priority ordering (approval > question > error > running > done > idle), icon-first status glyphs and an unread dot',
          'Read/unread, inbox/archived and workspace filters; workspace view groups sessions by cwd into projects',
          'Date groups show real dates (Today · Dec 5, Last 7 days · Nov 29 – Dec 5) with per-day sub-groups',
          'Alert pill width is bounded to the sidebar column and offset by the measured composer height, so it never covers the input box or stop button',
          'All styles scoped to owned nodes and driven by --dsw-* tokens; window.dshSidebarLayout.disable() lets other plugins take over',
        ],
        configSample: `- id: dsh-sidebar-layout\n  name: '@hongmaple0820/dsh-sidebar-layout'`,
      },
    },
    {
      id: 'dsh-user-data-backup',
      pkg: '@hongmaple0820/dsh-user-data-backup',
      version: '1.0.0',
      category: 'workspace',
      toolsCount: 2,
      routesCount: 0,
      i18nKey: 'ctx.locale',
      testCmd: 'npm --prefix packages/dsh-user-data-backup test',
      zh: {
        title: '用户数据备份与云同步管家',
        summary: 'DSH Settings 原生数据管理插件：完整 profile 快照导出、自动脱敏凭据、SHA-256 校验与 WebDAV / S3 / GitHub 云端定时同步与安全恢复。',
        highlights: [
          '导出前自动递归脱敏 YAML/JSON 中的密钥与 Token，绝不泄露明文凭据',
          '恢复前生成一次性预览计划并记录原始回滚快照，支持防软链穿越与活跃会话跳过',
          '内置 WebDAV / S3 / GitHub（含 GitHub Releases 模式）自动定时云端备份与版本保留清理',
          '挂载到「设置 → 数据管理」，内置 180 条中英双语键与 2 个 backup_* Agent 工具',
        ],
        configSample: `- id: local-user-data-backup\n  name: '@hongmaple0820/dsh-user-data-backup'`,
      },
      en: {
        title: 'User Data Backup & Cloud Sync',
        summary: 'Native DSH Settings plugin for verified profile snapshots, automatic credential redaction, SHA-256 integrity checks, and scheduled WebDAV / S3 / GitHub sync.',
        highlights: [
          'Recursively redacts tokens, passwords, and secrets from YAML/JSON configs before archiving',
          'One-use restore preview plans with automatic pre-restore recovery snapshots & symlink safety',
          'Scheduled cloud sync to WebDAV, S3, or GitHub (including GitHub Releases mode) with retention pruning',
          'Integrates cleanly into Settings → Data Management with 180 bilingual keys and 2 backup_* tools',
        ],
        configSample: `- id: local-user-data-backup\n  name: '@hongmaple0820/dsh-user-data-backup'`,
      },
    },
  ]

  const UI = {
    zh: {
      navOverview: '概览',
      navPlugins: '全部插件',
      navInstall: '安装配置',
      navArch: '架构与双语',
      navContrib: '参与开源',
      navSponsor: '许可与打赏',
      langLabel: 'EN',
      themeDark: '暗色',
      themeLight: '亮色',
      eyebrow: '开源免费 · 零第三方运行依赖 · 完整中英双语',
      heroTitlePre: 'DeepSeek Harness',
      heroTitleGrad: '全栈原生插件生态',
      heroLead: '6 款开箱即用的生产级 DSH 插件包，已正式发布至 npm（@hongmaple0820/dsh-*）：覆盖公众号热点雷达、远程 SSH/noVNC 运维、轻量 CI/CD 流水线、AI 情报聚合、侧栏雷达重构与云端加密备份。',
      ctaExplore: '浏览 6 款插件',
      ctaInstall: '生成安装配置',
      ctaContrib: '参与开源 / 提交 PR',
      metricPlugins: '生产级插件',
      metricTools: 'AI Agent 工具',
      metricRoutes: '同源 HTTP 路由',
      metricDeps: '额外运行依赖',
      pluginsTitle: '产品矩阵与交互式文档',
      pluginsDesc: '点击任意插件卡片上的「查看文档」，即可直接在当前页面查阅完整特性、配置片段、国际化方式与验证命令。',
      filterAll: '全部 (6)',
      filterIntel: '情报与内容 (2)',
      filterDevops: '运维与交付 (2)',
      filterWorkspace: '工作台与数据 (2)',
      searchPh: '搜索插件名、功能或包名…',
      readDocs: '查看文档',
      npmLink: 'npm',
      sourceLink: '源码',
      toolsUnit: '工具',
      routesUnit: '路由',
      installTitle: '交互式安装与配置生成器',
      installDesc: '勾选你需要的插件，立即生成可直接粘贴到 DSH cordis.patch.yml 的配置，或复制 npm 安装与本地开发路径。',
      selectAll: '全选 6 个',
      selectMinimal: '仅选常用',
      tabPatchNpm: 'cordis.patch.yml (npm)',
      tabNpmCli: 'npm install 命令',
      tabLocalDev: '本地开发路径 (源码)',
      copyBtn: '一键复制',
      copiedBtn: '已复制 ✓',
      archTitle: '工程原则与统一国际化设计',
      archDesc: '所有插件遵循同一套可审计、零 bloat、原生主题融合的工程规范。',
      pillars: [
        { num: '01 · ZERO DEPS', title: '零额外第三方运行依赖', desc: 'Host 侧充分复用 Node 22 内置能力（node:sqlite、crypto、fetch、zlib），Client 侧纯 JS + 宿主 React，安装极速、供应链风险最小。' },
        { num: '02 · BILINGUAL i18n', title: '开箱即用的中英双语', desc: '全包内置 DSH 标准 locale/zh.json 与 locale/en.json，自动监听 <html lang>（MutationObserver），整页插件顶栏均提供一键 EN/中文 切换。' },
        { num: '03 · VERIFIED GATE', title: '统一挂载闸门与自测覆盖', desc: '仓库内置 test/mount.mjs 挂载闸门与 480+ 项单测/冒烟/i18n 校验，确保 manifest、路由安全、工具 schema 与双语字典 100% 一致。' },
      ],
      contribTitle: '欢迎参与开源共建',
      contribDesc: '无论是修复 Bug、补充英文文案、优化交互体验，还是贡献全新的 DSH 插件，我们都非常欢迎你提交 Issue 与 Pull Request！',
      steps: [
        { n: '01', title: 'Fork 并克隆仓库', desc: 'Fork 本仓库到本地，确保 Node.js >= 22。' },
        { n: '02', title: '本地挂载调试', desc: '在 DSH cordis.patch.yml 中指向本地 packages/<pkg> 目录即时验证。' },
        { n: '03', title: '跑通全量测试门禁', desc: '执行 npm test 与对应插件 smoke / i18n 测试确保全绿。' },
        { n: '04', title: '提交 Pull Request', desc: '按 Conventional Commits 提交，附带改动说明与验证结果。' },
      ],
      contribGuideBtn: '阅读 CONTRIBUTING.md',
      contribIssueBtn: '提交 Issue / 提需求',
      contribPrBtn: '发起 Pull Request',
      contribLicenseBtn: '社区许可协议 v1.0',
    contribReleaseBtn: '发版与离线分发指南',
      sponsorSectionTitle: '开源许可、作者联系与打赏支持',
      sponsorSectionDesc: '非商业用途完全免费并允许二次开发（须保留署名与上游仓库）；商业用途请联系作者获取付费授权。自愿赞赏将用于持续维护与新插件迭代。',
      licenseCardTitle: 'DSH Plugin Pack 社区许可协议 v1.0',
      licenseCardDesc: '基于 PolyForm Noncommercial License 1.0.0 叠加署名与商业授权条款：非商用免费学习、使用、修改与分发；衍生作品须显著署名原作者与上游仓库；商用须联系作者书面授权。',
      licTagFree: '非商用免费',
      licTagDerive: '允许二次开发',
      licTagCredit: '强制保留署名',
      licTagComm: '商用需付费授权',
      contactAuthorLabel: '作者',
      contactEmailLabel: '邮箱（商业授权）',
      contactWebsiteLabel: '作者官网',
      contactWechatLabel: '作者微信号',
      contactAuthorQqLabel: '作者 QQ 号',
      contactQqLabel: 'QQ 交流群（技术讨论）',
      contactGithubLabel: 'GitHub 上游仓库',
      contactGiteeLabel: 'Gitee 国内镜像',
      contactTwitterLabel: 'X (Twitter)',
      contactBilibiliLabel: 'B站 (Bilibili)',
      readLicenseBtn: '查看协议全文 ↗',
      commercialInquiryBtn: '申请商业授权',
      sponsorCardTitle: '自愿赞赏支持',
      sponsorCardDesc: '如果这 6 款零额外依赖的 DSH 插件为你节省了时间或提升了效率，欢迎扫码自愿赞赏支持持续维护与社区更新。赞赏完全自愿，不影响许可证授予的非商业使用权。',
      qrWechat: '微信赞赏（点击放大）',
      qrAlipay: '支付宝赞赏（点击放大）',
      qrWxmp: '微信公众号：鸿枫技术栈（点击放大）',
      zsxqTitle: '知识星球 · 枫琳agent社群',
      zsxqHostTag: '星主：夏韵鸿枫 / 鸿枫',
      zsxqFeeTag: '¥99/年',
      zsxqLead: '面向 AI Agent 与 DSH 插件开发者的实战进阶学习社群：',
      zsxqBenefit1: '专属技能包和配置模板',
      zsxqBenefit2: '深度实战案例拆解',
      zsxqBenefit3: '社区专家 1v1 答疑',
      zsxqBenefit4: '新功能优先体验权',
      zsxqBoundary: '边界说明：知识星球为个人/开发者进阶学习社群，不等同于商业授权；商业授权须走邮箱或官网单独签约。',
      zsxqJoinBtn: '加入枫琳agent社群 ↗',
      zsxqQrCaption: '枫琳agent社群 · 点击二维码放大',
      drawerOverview: '核心能力',
      drawerInstall: '快速安装（npm）',
      drawerConfig: 'cordis.patch.yml 配置示例',
      drawerI18n: '国际化与验证命令',
      drawerI18nDesc: '存储键 / 同步方式：',
      closeLabel: '关闭',
      footerText: '遵循 Community License v1.0（非商用免费） · 作者：鸿枫（hongmaple）',
      noMatch: '没有匹配的插件，试试清空搜索词。',
    },
    en: {
      navOverview: 'Overview',
      navPlugins: 'Plugins',
      navInstall: 'Install',
      navArch: 'Architecture',
      navContrib: 'Contributing',
      navSponsor: 'License & Sponsor',
      langLabel: '中文',
      themeDark: 'Dark',
      themeLight: 'Light',
      eyebrow: 'Open Source · Zero Extra Runtime Deps · Bilingual zh / en',
      heroTitlePre: 'Production-Ready Extensions for ',
      heroTitleGrad: 'DeepSeek Harness',
      heroLead: 'Six zero-bloat native DSH plugins published on npm (@hongmaple0820/dsh-*): WeChat Official Account Radar, Remote SSH/noVNC Ops, Local-First CI/CD, AIHot News Tracker, Sidebar Radar, and Encrypted Profile Backup.',
      ctaExplore: 'Explore 6 Plugins',
      ctaInstall: 'Generate Config',
      ctaContrib: 'Contribute / PR',
      metricPlugins: 'DSH Plugins',
      metricTools: 'AI Agent Tools',
      metricRoutes: 'HTTP Routes',
      metricDeps: 'Extra Runtime Deps',
      pluginsTitle: 'Plugin Catalog & Interactive Docs',
      pluginsDesc: 'Click "Read Docs" on any plugin card to inspect features, configuration snippets, i18n keys, and verification commands without leaving the page.',
      filterAll: 'All (6)',
      filterIntel: 'Intel & Feeds (2)',
      filterDevops: 'DevOps & Remote (2)',
      filterWorkspace: 'Workspace & Data (2)',
      searchPh: 'Search plugin name, feature, or package…',
      readDocs: 'Read Docs',
      npmLink: 'npm',
      sourceLink: 'Source',
      toolsUnit: 'tools',
      routesUnit: 'routes',
      installTitle: 'Interactive Install & Config Builder',
      installDesc: 'Select the plugins you want and copy ready-to-use cordis.patch.yml YAML, npm install commands, or local contributor dev paths.',
      selectAll: 'Select All 6',
      selectMinimal: 'Core 3',
      tabPatchNpm: 'cordis.patch.yml (npm)',
      tabNpmCli: 'npm install CLI',
      tabLocalDev: 'Local Dev Path',
      copyBtn: 'Copy',
      copiedBtn: 'Copied ✓',
      archTitle: 'Engineering Principles & Unified i18n',
      archDesc: 'Every bundle follows a consistent, auditable, zero-dependency architecture designed for native DSH integration.',
      pillars: [
        { num: '01 · ZERO DEPS', title: 'Zero Extra Runtime Dependencies', desc: 'Built directly on Node 22 built-ins (node:sqlite, crypto, fetch, zlib) and host React — instant installs with minimal supply-chain footprint.' },
        { num: '02 · BILINGUAL i18n', title: 'First-Class zh / en Localization', desc: 'Ships official locale/zh.json & locale/en.json, live <html lang> tracking via MutationObserver, and topbar EN/中文 toggles on full-page plugins.' },
        { num: '03 · VERIFIED GATE', title: 'Automated Mount Gate & Test Suites', desc: 'Backed by test/mount.mjs and 480+ smoke, unit, and i18n assertions verifying manifests, route guards, tool schemas, and 100% locale parity.' },
      ],
      contribTitle: 'Open Source & Community PRs Welcome',
      contribDesc: 'Bug fixes, English/Chinese copy improvements, UX enhancements, and brand-new DSH plugins are all welcome via GitHub Issues and Pull Requests.',
      steps: [
        { n: '01', title: 'Fork & Clone', desc: 'Fork the repository and clone locally with Node.js >= 22.' },
        { n: '02', title: 'Mount Locally', desc: 'Point DSH cordis.patch.yml to your local packages/<pkg> directory.' },
        { n: '03', title: 'Run Verification Gate', desc: 'Run npm test plus the plugin smoke and i18n test suites.' },
        { n: '04', title: 'Open a Pull Request', desc: 'Commit with Conventional Commits and describe your change & test output.' },
      ],
      contribGuideBtn: 'Read CONTRIBUTING.md',
      contribIssueBtn: 'Open an Issue',
      contribPrBtn: 'Submit a PR',
      contribLicenseBtn: 'Community License v1.0',
    contribReleaseBtn: 'Release & Offline Guide',
      sponsorSectionTitle: 'License, Author & Sponsorship',
      sponsorSectionDesc: 'Free for noncommercial use with mandatory attribution; commercial use requires a paid license from the author. Voluntary sponsorship supports ongoing maintenance.',
      licenseCardTitle: 'DSH Plugin Pack Community License v1.0',
      licenseCardDesc: 'Built on PolyForm Noncommercial License 1.0.0 plus attribution and commercial licensing terms. Free to use, study, fork, and modify for noncommercial purposes; credit the author & upstream repo; contact the author for commercial licensing.',
      licTagFree: 'Noncommercial Free',
      licTagDerive: 'Derivatives Allowed',
      licTagCredit: 'Attribution Required',
      licTagComm: 'Commercial: Paid License',
      contactAuthorLabel: 'Author',
      contactEmailLabel: 'Email (Commercial License)',
      contactWebsiteLabel: 'Author Website',
      contactWechatLabel: 'WeChat',
      contactAuthorQqLabel: 'Author QQ',
      contactQqLabel: 'QQ Group (Tech Discussion)',
      contactGithubLabel: 'GitHub Upstream',
      contactGiteeLabel: 'Gitee Mirror',
      contactTwitterLabel: 'X (Twitter)',
      contactBilibiliLabel: 'Bilibili',
      readLicenseBtn: 'Read Full License ↗',
      commercialInquiryBtn: 'Commercial Licensing Inquiry',
      sponsorCardTitle: 'Voluntary Sponsorship',
      sponsorCardDesc: 'If these 6 zero-dependency DSH plugins saved you time, voluntary sponsorship helps fund ongoing maintenance, new plugins, and community support. Sponsorship is completely optional and does not affect noncommercial license rights.',
      qrWechat: 'WeChat Pay (Click to zoom)',
      qrAlipay: 'Alipay (Click to zoom)',
      qrWxmp: 'WeChat Official: 鸿枫技术栈 (Click to zoom)',
      zsxqTitle: 'Knowledge Planet · 枫琳agent社群',
      zsxqHostTag: 'Host: 夏韵鸿枫 / 鸿枫',
      zsxqFeeTag: '¥99/year',
      zsxqLead: 'A dedicated learning community for developers building AI agents and DSH extensions:',
      zsxqBenefit1: 'Exclusive skill packs & config templates',
      zsxqBenefit2: 'Deep real-world case study breakdowns',
      zsxqBenefit3: '1v1 Q&A with community experts',
      zsxqBenefit4: 'Early access to new features',
      zsxqBoundary: 'Scope Notice: Knowledge Planet is a personal/developer learning community and does not grant a commercial license. Commercial licensing must be contracted separately via email or the author\'s website.',
      zsxqJoinBtn: 'Join 枫琳agent社群 ↗',
      zsxqQrCaption: '枫琳agent社群 · Click QR to zoom',
      drawerOverview: 'Key Capabilities',
      drawerInstall: 'Quick Install (npm)',
      drawerConfig: 'cordis.patch.yml Example',
      drawerI18n: 'i18n & Verification',
      drawerI18nDesc: 'Language key / sync: ',
      closeLabel: 'Close',
      footerText: 'Community License v1.0 (Noncommercial Free) · By 鸿枫 (hongmaple)',
      noMatch: 'No matching plugins. Try clearing the search filter.',
    },
  }

  function detectInitialLang() {
    try {
      const saved = localStorage.getItem(STORAGE_LANG)
      if (saved === 'zh' || saved === 'en') return saved
    } catch {}
    return 'en'
  }

  function detectInitialTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_THEME)
      if (saved === 'dark' || saved === 'light') return saved
    } catch {}
    return 'dark'
  }

  const state = {
    lang: detectInitialLang(),
    theme: detectInitialTheme(),
    category: 'all',
    search: '',
    selectedPkgs: new Set(PLUGINS.map((p) => p.id)),
    installTab: 'patch-npm',
    activePluginId: null,
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme)
    const btn = document.getElementById('themeToggle')
    if (btn) {
      const t = UI[state.lang]
      btn.textContent = state.theme === 'dark' ? `☀ ${t.themeLight}` : `☾ ${t.themeDark}`
    }
  }

  function copyText(text, buttonEl) {
    const done = () => {
      if (!buttonEl) return
      buttonEl.textContent = UI[state.lang].copiedBtn
      clearTimeout(buttonEl.__copyTimer)
      buttonEl.__copyTimer = setTimeout(() => { buttonEl.textContent = UI[state.lang].copyBtn }, 1600)
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done))
    } else {
      fallbackCopy(text, done)
    }
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try { document.execCommand('copy'); done() } catch {}
    ta.remove()
  }

  function buildInstallSnippet() {
    const chosen = PLUGINS.filter((p) => state.selectedPkgs.has(p.id))
    const list = chosen.length ? chosen : [PLUGINS[0]]
    if (state.installTab === 'npm-cli') {
      return `npm install ${list.map((p) => `${p.pkg}@${p.version}`).join(' \\\n  ')}`
    }
    if (state.installTab === 'local-dev') {
      return `# cordis.patch.yml (Local source development)\nplugins:\n${list.map((p) => `  - name: '${p.pkg}'\n    path: '<path-to-repo>/packages/${p.id}'`).join('\n')}`
    }
    return `# cordis.patch.yml (Installed from npm)\n- insert:\n${list.map((p) => `    - id: ${p.id === 'dsh-user-data-backup' ? 'local-user-data-backup' : p.id}\n      name: '${p.pkg}'`).join('\n')}`
  }

  function renderStaticCopy() {
    const t = UI[state.lang]
    document.documentElement.lang = state.lang === 'en' ? 'en' : 'zh-CN'
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n')
      if (key && typeof t[key] === 'string') el.textContent = t[key]
    })
    const searchEl = document.getElementById('pluginSearch')
    if (searchEl) searchEl.placeholder = t.searchPh
    const langBtn = document.getElementById('langToggle')
    if (langBtn) langBtn.textContent = t.langLabel
    applyTheme()
  }

  function renderPlugins() {
    const t = UI[state.lang]
    const grid = document.getElementById('pluginGrid')
    if (!grid) return
    const q = state.search.trim().toLowerCase()
    const filtered = PLUGINS.filter((p) => {
      if (state.category !== 'all' && p.category !== state.category) return false
      if (!q) return true
      const loc = p[state.lang]
      return `${p.id} ${p.pkg} ${loc.title} ${loc.summary}`.toLowerCase().includes(q)
    })

    if (!filtered.length) {
      grid.innerHTML = `<p style="grid-column:1/-1;color:var(--text-muted);padding:24px 0;">${esc(t.noMatch)}</p>`
      return
    }

    grid.innerHTML = filtered.map((p) => {
      const loc = p[state.lang]
      return `
        <article class="plugin-card">
          <div class="plugin-card-head">
            <div class="plugin-icon-wrap" aria-hidden="true">${ICONS[p.id] || ''}</div>
            <div class="plugin-title-col">
              <h3 class="plugin-name">${esc(loc.title)}</h3>
              <div class="plugin-pkg">${esc(p.pkg)}</div>
            </div>
            <span class="version-pill">v${esc(p.version)}</span>
          </div>
          <p class="plugin-desc">${esc(loc.summary)}</p>
          <div class="tag-row">
            <span class="meta-tag accent">zh / en</span>
            <span class="meta-tag">${p.toolsCount} ${esc(t.toolsUnit)}</span>
            <span class="meta-tag">${p.routesCount} ${esc(t.routesUnit)}</span>
            <span class="meta-tag">${esc(p.i18nKey)}</span>
          </div>
          <div class="plugin-actions">
            <button type="button" class="btn btn-primary btn-sm" data-open-doc="${esc(p.id)}">${esc(t.readDocs)}</button>
            <a class="btn btn-secondary btn-sm" href="${NPM_BASE}${encodeURIComponent(p.pkg)}" target="_blank" rel="noreferrer noopener">${esc(t.npmLink)} ↗</a>
            <a class="btn btn-secondary btn-sm" href="${REPO_URL}/tree/main/packages/${esc(p.id)}" target="_blank" rel="noreferrer noopener">${esc(t.sourceLink)}</a>
          </div>
        </article>`
    }).join('')

    grid.querySelectorAll('[data-open-doc]').forEach((btn) => {
      btn.addEventListener('click', () => openDrawer(btn.getAttribute('data-open-doc')))
    })
  }

  function renderInstallBuilder() {
    const selector = document.getElementById('pkgSelector')
    const codeEl = document.getElementById('installCode')
    if (selector) {
      selector.innerHTML = PLUGINS.map((p) => {
        const active = state.selectedPkgs.has(p.id)
        return `<button type="button" class="pkg-toggle${active ? ' is-selected' : ''}" data-toggle-pkg="${esc(p.id)}" aria-pressed="${active}">
          <span class="pkg-check">${active ? '✓' : ''}</span>
          <span>${esc(p.id)}</span>
        </button>`
      }).join('')
      selector.querySelectorAll('[data-toggle-pkg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-toggle-pkg')
          if (state.selectedPkgs.has(id) && state.selectedPkgs.size > 1) state.selectedPkgs.delete(id)
          else state.selectedPkgs.add(id)
          renderInstallBuilder()
        })
      })
    }
    if (codeEl) codeEl.textContent = buildInstallSnippet()
    document.querySelectorAll('[data-install-tab]').forEach((btn) => {
      const active = btn.getAttribute('data-install-tab') === state.installTab
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-selected', String(active))
    })
  }

  function renderPillarsAndSteps() {
    const t = UI[state.lang]
    const pillarsEl = document.getElementById('pillarsGrid')
    if (pillarsEl) {
      pillarsEl.innerHTML = t.pillars.map((item) => `
        <div class="pillar-card">
          <div class="pillar-num">${esc(item.num)}</div>
          <h3>${esc(item.title)}</h3>
          <p>${esc(item.desc)}</p>
        </div>`).join('')
    }
    const stepsEl = document.getElementById('contribGrid')
    if (stepsEl) {
      stepsEl.innerHTML = t.steps.map((s) => `
        <div class="step-card">
          <div class="step-badge">${esc(s.n)}</div>
          <h4>${esc(s.title)}</h4>
          <p>${esc(s.desc)}</p>
        </div>`).join('')
    }
  }

  function openDrawer(pluginId) {
    const p = PLUGINS.find((item) => item.id === pluginId)
    if (!p) return
    state.activePluginId = pluginId
    const t = UI[state.lang]
    const loc = p[state.lang]
    const backdrop = document.getElementById('docsModal')
    const iconEl = document.getElementById('drawerIcon')
    const titleEl = document.getElementById('drawerTitle')
    const pkgEl = document.getElementById('drawerPkg')
    const bodyEl = document.getElementById('drawerBody')

    if (iconEl) iconEl.innerHTML = ICONS[p.id] || ''
    if (titleEl) titleEl.textContent = `${loc.title} · v${p.version}`
    if (pkgEl) pkgEl.textContent = p.pkg

    if (bodyEl) {
      const npmCmd = `npm install ${p.pkg}@${p.version}`
      bodyEl.innerHTML = `
        <p style="margin-top:0;color:var(--text-muted);font-size:14.5px;">${esc(loc.summary)}</p>
        <div class="tag-row">
          <span class="meta-tag accent">v${esc(p.version)}</span>
          <span class="meta-tag">${p.toolsCount} ${esc(t.toolsUnit)}</span>
          <span class="meta-tag">${p.routesCount} ${esc(t.routesUnit)}</span>
          <span class="meta-tag">0 extra deps</span>
        </div>
        <div class="drawer-section">
          <h4>${esc(t.drawerOverview)}</h4>
          <ul class="drawer-list">${loc.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
        </div>
        <div class="drawer-section">
          <div class="tabs-bar">
            <h4 style="margin:0;">${esc(t.drawerInstall)}</h4>
            <button type="button" class="btn btn-secondary btn-sm" id="drawerCopyNpm">${esc(t.copyBtn)}</button>
          </div>
          <pre class="code-block">${esc(npmCmd)}</pre>
        </div>
        <div class="drawer-section">
          <div class="tabs-bar">
            <h4 style="margin:0;">${esc(t.drawerConfig)}</h4>
            <button type="button" class="btn btn-secondary btn-sm" id="drawerCopyCfg">${esc(t.copyBtn)}</button>
          </div>
          <pre class="code-block">${esc(loc.configSample)}</pre>
        </div>
        <div class="drawer-section">
          <h4>${esc(t.drawerI18n)}</h4>
          <p style="margin:0 0 10px;font-size:13.5px;color:var(--text-muted);">${esc(t.drawerI18nDesc)}<code>${esc(p.i18nKey)}</code></p>
          <pre class="code-block">${esc(p.testCmd)}</pre>
        </div>
        <div class="contrib-links">
          <a class="btn btn-primary btn-sm" href="${REPO_URL}/blob/main/packages/${esc(p.id)}/README.md" target="_blank" rel="noreferrer noopener">README.md ↗</a>
          <a class="btn btn-secondary btn-sm" href="${NPM_BASE}${encodeURIComponent(p.pkg)}" target="_blank" rel="noreferrer noopener">npmjs.com ↗</a>
          <a class="btn btn-secondary btn-sm" href="${REPO_URL}/tree/main/packages/${esc(p.id)}" target="_blank" rel="noreferrer noopener">GitHub Source ↗</a>
        </div>`

      const copyNpmBtn = document.getElementById('drawerCopyNpm')
      if (copyNpmBtn) copyNpmBtn.addEventListener('click', () => copyText(npmCmd, copyNpmBtn))
      const copyCfgBtn = document.getElementById('drawerCopyCfg')
      if (copyCfgBtn) copyCfgBtn.addEventListener('click', () => copyText(loc.configSample, copyCfgBtn))
    }

    if (backdrop) {
      backdrop.classList.add('is-open')
      backdrop.setAttribute('aria-hidden', 'false')
    }
  }

  function closeDrawer() {
    state.activePluginId = null
    const backdrop = document.getElementById('docsModal')
    if (backdrop) {
      backdrop.classList.remove('is-open')
      backdrop.setAttribute('aria-hidden', 'true')
    }
  }

  function openLightbox(imgEl) {
    const lb = document.getElementById('qrLightbox')
    const lbImg = document.getElementById('lightboxImg')
    const lbCap = document.getElementById('lightboxCaption')
    if (!lb || !lbImg || !imgEl) return
    lbImg.src = imgEl.currentSrc || imgEl.src
    lbImg.alt = imgEl.alt || ''
    if (lbCap) {
      const box = imgEl.closest('.qr-box, .zsxq-qr-panel')
      const cap = box ? box.querySelector('.qr-caption') : null
      lbCap.textContent = cap ? cap.textContent : (imgEl.alt || '')
    }
    lb.classList.add('is-open')
    lb.setAttribute('aria-hidden', 'false')
  }

  function closeLightbox() {
    const lb = document.getElementById('qrLightbox')
    if (lb) {
      lb.classList.remove('is-open')
      lb.setAttribute('aria-hidden', 'true')
    }
  }

  function renderAll() {
    renderStaticCopy()
    renderPlugins()
    renderInstallBuilder()
    renderPillarsAndSteps()
    if (state.activePluginId) openDrawer(state.activePluginId)
  }

  function init() {
    const langBtn = document.getElementById('langToggle')
    if (langBtn) {
      langBtn.addEventListener('click', () => {
        state.lang = state.lang === 'zh' ? 'en' : 'zh'
        try { localStorage.setItem(STORAGE_LANG, state.lang) } catch {}
        renderAll()
      })
    }

    const themeBtn = document.getElementById('themeToggle')
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        state.theme = state.theme === 'dark' ? 'light' : 'dark'
        try { localStorage.setItem(STORAGE_THEME, state.theme) } catch {}
        applyTheme()
      })
    }

    document.querySelectorAll('[data-filter]').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.category = pill.getAttribute('data-filter') || 'all'
        document.querySelectorAll('[data-filter]').forEach((p) => p.classList.toggle('is-active', p === pill))
        renderPlugins()
      })
    })

    const searchEl = document.getElementById('pluginSearch')
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.search = e.target.value || ''
        renderPlugins()
      })
    }

    document.querySelectorAll('[data-install-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.installTab = btn.getAttribute('data-install-tab') || 'patch-npm'
        renderInstallBuilder()
      })
    })

    const selectAllBtn = document.getElementById('selectAllPkgs')
    if (selectAllBtn) {
      selectAllBtn.addEventListener('click', () => {
        state.selectedPkgs = new Set(PLUGINS.map((p) => p.id))
        renderInstallBuilder()
      })
    }

    const selectMinBtn = document.getElementById('selectCorePkgs')
    if (selectMinBtn) {
      selectMinBtn.addEventListener('click', () => {
        state.selectedPkgs = new Set(['dsh-wxmp', 'dsh-remote', 'dsh-cicd'])
        renderInstallBuilder()
      })
    }

    const copyInstallBtn = document.getElementById('copyInstallBtn')
    if (copyInstallBtn) {
      copyInstallBtn.addEventListener('click', () => copyText(buildInstallSnippet(), copyInstallBtn))
    }

    const closeBtn = document.getElementById('drawerClose')
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer)
    const modal = document.getElementById('docsModal')
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeDrawer()
      })
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.activePluginId) closeDrawer()
        closeLightbox()
      }
    })

    document.querySelectorAll('img[data-fallback-src]').forEach((img) => {
      img.addEventListener('error', () => {
        const fb = img.getAttribute('data-fallback-src')
        if (fb && !img.dataset.fallbackApplied) {
          img.dataset.fallbackApplied = '1'
          img.src = fb
        }
      })
    })

    document.querySelectorAll('.qr-box, .zsxq-qr-panel').forEach((card) => {
      const img = card.querySelector('.qr-zoomable')
      if (!img) return
      card.setAttribute('role', 'button')
      card.setAttribute('tabindex', '0')
      card.addEventListener('click', () => openLightbox(img))
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          openLightbox(img)
        }
      })
    })

    const lbClose = document.getElementById('lightboxClose')
    if (lbClose) lbClose.addEventListener('click', closeLightbox)
    const lb = document.getElementById('qrLightbox')
    if (lb) {
      lb.addEventListener('click', (e) => {
        if (e.target === lb) closeLightbox()
      })
    }

    renderAll()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})()
