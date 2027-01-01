(() => {
  const REPO_URL = 'https://github.com/hongmaple0820/dsh-plugin-pack'
  const NPM_BASE = 'https://www.npmjs.com/package/'
  const STORAGE_LANG = 'dsh.pack.site.lang'
  const STORAGE_THEME = 'dsh.pack.site.theme'
  const STORAGE_PARTNER = 'dsh.pack.site.partnerDismissed'
  const STORAGE_HUD = 'dsh.pack.site.hudCollapsed'

  // 访问统计分工（混合方案，两套都保留）：
  // - PV / UV / 本页浏览：Vercount（vercount_value_site_pv / site_uv / page_pv）。
  // - 在线人数：自建多站点共享计数 Worker（https://stats.hongmaple.top），短 TTL 在线键 + 心跳续活；
  //   站点 id 必须出现在 Worker 的 SITES 白名单里，所有 KV 键服务端按 <site> 分段互不串账。
  // - GitHub Star 数：shields / GitHub API 实时读取。
  const VERCOUNT_API = 'https://events.vercount.one/api/v2/log'
  const VERCOUNT_IDS = ['vercount_value_page_pv', 'vercount_value_site_pv', 'vercount_value_site_uv']
  const TELEMETRY_API = 'https://stats.hongmaple.top'
  const TELEMETRY_SITE = 'dsh-plugin-pack'
  const TELEMETRY_TIMEOUT_MS = 12000
  const TELEMETRY_CACHE_TTL_MS = 60 * 1000
  const TELEMETRY_STARS_TTL_MS = 10 * 60 * 1000
  const TELEMETRY_VID_KEY = 'dsh-plugin-pack:vid'
  const TELEMETRY_HIT_KEY = 'dsh-plugin-pack:hit'
  const TELEMETRY_SNAP_KEY = 'dsh-plugin-pack:snap'
  const TELEMETRY_STARS_KEY = 'dsh-plugin-pack:stars'
  let telemetryHeartbeatTimer = 0
  let vercountFailed = false
  let workerFailed = false

  const ICONS = {
    'dsh-wxmp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M6.5 2C3.9 2 2 3.9 2 6.2c0 1.3.6 2.4 1.6 3.2l-.4 1.7 1.9-.9c.4.1.9.2 1.4.2h.4A3.6 3.6 0 0 1 7 9.4c0-2.2 2-4 4.5-4h.3C11.4 3.5 9.2 2 6.5 2zm-1.6 3a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6zm3.2 0a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6zM11.5 6.5C9.6 6.5 8 7.8 8 9.4s1.6 2.9 3.5 2.9c.4 0 .8-.1 1.1-.2l1.5.7-.3-1.4c.7-.5 1.2-1.2 1.2-2 0-1.6-1.6-2.9-3.5-2.9zm-1.2 2.3a.6.6 0 1 1 0-1.3.6.6 0 0 1 0 1.3zm2.4 0a.6.6 0 1 1 0-1.3.6.6 0 0 1 0 1.3z"/></svg>`,
    'dsh-remote': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="iconRemoteBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c6dd0"/><stop offset="1" stop-color="#0a2540"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#iconRemoteBg)"/><circle cx="23" cy="12" r="3.4" fill="#8fd3ff"/><circle cx="41" cy="12" r="3.4" fill="#8fd3ff"/><path d="M23 12h18M32 13.5v4.5" stroke="#8fd3ff" stroke-width="1.7" stroke-linecap="round" opacity="0.75"/><rect x="12" y="18" width="40" height="32" rx="5" fill="#06203a" stroke="#bfe6ff" stroke-width="2.4"/><path d="M20 27l5.5 5.5L20 38" fill="none" stroke="#f4fbff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M29 39h9" stroke="#7fe0c0" stroke-width="3" stroke-linecap="round"/></svg>`,
    'dsh-cicd': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="32" r="6"/><circle cx="32" cy="14" r="5"/><circle cx="32" cy="50" r="5"/><circle cx="51" cy="32" r="6"/><path d="M18.5 29.5 27 17.8"/><path d="M18.5 34.5 27 46.2"/><path d="M37 17.8 45.5 29.5"/><path d="M37 46.2 45.5 34.5"/><path d="M28 32h8"/></svg>`,
    'dsh-aihot': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="iconAihotInk" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2f6df6"/><stop offset="1" stop-color="#18b6a4"/></linearGradient></defs><rect x="3" y="3" width="58" height="58" rx="16" fill="#101623"/><rect x="3.75" y="3.75" width="56.5" height="56.5" rx="15.25" fill="none" stroke="#2b3550" stroke-width="1.5"/><rect x="14" y="36" width="8" height="16" rx="4" fill="url(#iconAihotInk)" opacity="0.55"/><rect x="28" y="26" width="8" height="26" rx="4" fill="url(#iconAihotInk)" opacity="0.8"/><rect x="42" y="15" width="8" height="37" rx="4" fill="url(#iconAihotInk)"/><circle cx="52" cy="20" r="4.5" fill="#7ef0d0"/></svg>`,
    'dsh-sidebar-layout': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="8" width="56" height="48" rx="8" fill="none" stroke="currentColor" stroke-width="3.2"/><line x1="24" y1="8" x2="24" y2="56" stroke="currentColor" stroke-width="3.2"/><line x1="10" y1="22" x2="20" y2="22" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="10" y1="30" x2="20" y2="30" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="10" y1="38" x2="20" y2="38" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="30" y1="22" x2="54" y2="22" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="30" y1="32" x2="48" y2="32" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="30" y1="42" x2="52" y2="42" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
    'dsh-user-data-backup': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M18 46h28.5a10.5 10.5 0 0 0 1.6-20.88A15.5 15.5 0 0 0 18.2 21.5 11.5 11.5 0 0 0 18 46Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 31.5a7.5 7.5 0 0 1 12.2-2.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M38.8 24.4v5h-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 35.5a7.5 7.5 0 0 1-12.2 2.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M25.2 42.6v-5h5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 54h28" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/></svg>`,
    'dsh-agent-pack': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="20" width="24" height="24" rx="6"/><circle cx="11" cy="14" r="4.5"/><circle cx="53" cy="14" r="4.5"/><circle cx="11" cy="50" r="4.5"/><circle cx="53" cy="50" r="4.5"/><path d="M15 17l5 5M49 17l-5 5M15 47l5-5M49 47l-5-5"/><path d="M28 32h8M32 28v8"/></svg>`,
  }

  const PLUGINS = [
    {
      id: 'dsh-agent-pack',
      pkg: '@hongmaple0820/dsh-agent-pack',
      version: '0.3.0',
      category: 'workspace',
      isRuntime: true,
      multiAgentBundle: 'dsh-pack-all',
      toolsCount: 4,
      routesCount: 0,
      hostsCount: 12,
      i18nKey: 'Topbar EN/中文',
      testCmd: 'npm run test:multi-agent',
      zh: {
        title: '多 Agent 统一插件运行时与工作台',
        summary: '单一本地常驻 Daemon + MCP Hub（Streamable HTTP / SSE 实时推送 / stdio 自愈桥）+ 14 宿主一键安装：8 大原生插件平台（Claude Code / Codex / ZCode / Antigravity / DSH / Magpie / Orca / OpenCode）与 6 个 MCP 连接器宿主，默认本地/仓库目录优先。',
        highlights: [
          '零外部运行依赖（Node 22 内置 node:http + node:sqlite），免改源码直接挂载 4 大核心插件（83 工具、130+ 路由，core 默认 24+4=28 工具）',
          '5 大原生插件平台（Claude Code / Codex / ZCode / Antigravity / DSH）支持单插件与 dsh-pack-all 全家桶安装，WorkBuddy 走 ~/.workbuddy/mcp.json MCP 连接器',
          '本地/仓库目录优先（mode=auto 自动解析本地 stdio-bridge 与包目录，保留 --mode=portable 便携 npx），写入前自动备份并原子落盘',
          '内嵌 SEP-1865 MCP Apps (ui://) 交互面板、离线 React 18 Web 工作台、插件熔断与 doctor --fix 环境自愈体检',
        ],
        configSample: `# 1. 预览 5 原生平台 + WorkBuddy MCP 本地目录优先安装清单\nnode packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all --dry-run\n\n# 2. 执行安装并打开本地鉴权 Web 工作台\nnode packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all\nnode packages/dsh-agent-pack/bin/daemon.mjs start --open`,
      },
      en: {
        title: 'Multi-Agent Runtime & Visual Workbench',
        summary: 'Single local daemon + MCP Hub (Streamable HTTP / live SSE / self-healing stdio bridge) + 14-host installer: 8 native plugin platforms (Claude Code, Codex, ZCode, Antigravity, DSH, Magpie, Orca, OpenCode) & 6 MCP connector hosts, local/repo-first.',
        highlights: [
          'Zero extra runtime deps (Node 22 node:http + node:sqlite); mounts all 4 core plugins unmodified (83 tools, 130+ routes; lean 24+4=28 core profile)',
          'Native plugin bundles (single plugin or dsh-pack-all) for Claude Code, Codex, ZCode, Antigravity & DSH; stdio MCP connector for WorkBuddy (~/.workbuddy/mcp.json)',
          'Local/repository-first mode by default (resolves local stdio-bridge & package dirs, with --mode=portable npx fallback) plus automatic config backups',
          'Built-in SEP-1865 MCP Apps (ui://) views, offline React 18 Web Workbench, plugin circuit breaker & doctor --fix self-healing',
        ],
        configSample: `# 1. Preview local/repo-first install across 5 native platforms + WorkBuddy MCP\nnode packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all --dry-run\n\n# 2. Install and launch the authenticated local Web Workbench\nnode packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=dsh-pack-all\nnode packages/dsh-agent-pack/bin/daemon.mjs start --open`,
      },
    },
    {
      id: 'dsh-wxmp',
      pkg: '@hongmaple0820/dsh-wxmp',
      version: '1.1.1',
      category: 'intel',
      multiAgentBundle: 'dsh-wxmp',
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
      version: '2.10.0',
      category: 'devops',
      multiAgentBundle: 'dsh-remote',
      toolsCount: 17,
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
          '17 个结构化 remote_* Agent 工具（含 10 台并发巡检、主机管理与 ~/.ssh/config 导入），凭据永不回传前端',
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
          '17 structured remote_* Agent tools (including 10-host exec, host CRUD & ~/.ssh/config import); secrets never leave Host',
        ],
        configSample: `- id: dsh-remote\n  name: '@hongmaple0820/dsh-remote'\n  config:\n    hosts:\n      prod-web:\n        host: 10.0.1.20\n        user: deploy\n        passwordEnv: PROD_SSH_PASS`,
      },
    },
    {
      id: 'dsh-cicd',
      pkg: '@hongmaple0820/dsh-cicd',
      version: '3.1.1',
      category: 'devops',
      multiAgentBundle: 'dsh-cicd',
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
      version: '2.3.0',
      category: 'intel',
      multiAgentBundle: 'dsh-aihot',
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
      version: '1.1.2',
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
      skipLink: '跳到正文',
      navOverview: '概览',
      navPlugins: '插件目录',
      navInstall: '安装配置',
      navResources: '知识库',
      navContrib: '参与共建',
      navCommunity: '社区',
      navRoadmap: '路线图',
      navChangelog: '更新日志',
      navTutorials: '教程',
      navFaq: '常见问题',
      navMore: '更多',
      navWorksMatrix: '作品矩阵',
      navFriends: '友情链接',
      navMasterGroup: '主站精选',
      navMasterAiNews: 'AI 资讯 ↗',
      navMasterBlog: '博客 ↗',
      navMasterSoftware: '软件推荐 ↗',
      navToggleAria: '展开导航菜单',
      langLabel: 'EN',
      themeDark: '暗色',
      themeLight: '亮色',
      docStamp: '技术手册 · 修订版 02 · 2026',
      heroTitlePre: '多 Agent 与 DSH',
      heroTitleGrad: '七件套扩展插件体系。',
      heroLead: '6 款零额外依赖 DSH 插件 + dsh-agent-pack 统一运行时（@hongmaple0820/dsh-*）：Claude Code / Codex / ZCode / Antigravity / DSH 走原生插件（支持单插件与 dsh-pack-all），WorkBuddy 走 MCP 连接器，默认本地/仓库目录优先。',
      specRuntime: '运行环境',
      specHosts: '多宿主',
      specDeps: '额外依赖',
      specLicense: '许可证',
      ctaExplore: '浏览 7 个套件',
      ctaInstall: '生成安装配置',
      ctaKb: '打开知识库 ↗',
      starLabel: 'Star',
      starCta: '在 GitHub 点个 Star',
      starAria: '在 GitHub 上给 dsh-plugin-pack 点 Star',
      starHint: '如果这套插件帮你省了时间，点个 Star 让更多人发现它 —— 这是对开源维护最实在的鼓励。',
      starBandTag: '[ 开源 · 免费 ]',
      starBandTitle: '喜欢这套插件？给它一个 Star',
      starBandDesc: 'Star 不收费、也不解锁任何功能；它只是让仓库在 GitHub 上更容易被搜到，让更多人少踩一遍同样的坑。',
      starBandCountLabel: 'GitHub Stars',
      starBandBtn: '去 GitHub 点 Star',
      footerStar: 'Star 支持一下',
      hudStarsAria: '在 GitHub 上给 dsh-plugin-pack 点 Star',
      metricPlugins: '扩展套件',
      metricTools: 'Agent 工具',
      metricRoutes: '同源 HTTP 路由',
      metricDeps: '支持 Agent 宿主',
      pluginsTitle: '插件目录与页内文档',
      pluginsDesc: '点击任意卡片上的「查看文档」，即可查阅完整特性、多 Agent 本地优先命令、DSH 配置片段与验证命令。',
      filterAll: '全部 (7)',
      filterIntel: '情报与内容 (2)',
      filterDevops: '运维与交付 (2)',
      filterWorkspace: '运行时与工作台 (3)',
      searchPh: '搜索插件名、功能或包名…',
      readDocs: '快速查看',
      npmLink: 'npm',
      sourceLink: '源码',
      toolsUnit: '工具',
      routesUnit: '路由',
      hostsUnit: '宿主',
      installTitle: '安装与配置生成器',
      installDesc: '勾选所需包，立即生成 5 平台原生插件 + WorkBuddy MCP 本地目录优先命令、cordis.patch.yml、npm install 或本地开发路径。',
      selectAll: '全选 7 个',
      selectMinimal: '多 Agent 4+1',
      tabMultiAgent: '多 Agent（本地目录优先）',
      tabPatchNpm: 'cordis.patch.yml (npm)',
      tabNpmCli: 'npm install 命令',
      tabLocalDev: 'DSH 本地开发路径',
      copyBtn: '一键复制',
      copiedBtn: '已复制 ✓',
      resTitle: '知识库与作者的更多产品',
      resDesc: '深入了解 Agent 工程实践，或前往作者官网浏览其余开源产品目录。',
      kbTag: '[ 知识库 · 公开 ]',
      kbTitle: 'Agent OS 知识与工程化治理',
      kbDesc: '持续更新的公开知识库：Agent OS 蓝图、落地实践、记忆与上下文策略、评测方法、开源项目推荐与模型排行。本项目的工程实践也会在这里沉淀。',
      kbCta: '打开知识库 ↗',
      siteTag: '[ 作者官网 · 全部产品 ]',
      siteTitle: '更多产品，一处查看',
      siteDesc: '完整的开源产品、组件与工具目录，由 鸿枫（hongmaple）维护。',
      siteCta: '访问 scale-os.hongmaple.top ↗',
      archTitle: '工程原则与统一国际化设计',
      archDesc: '所有插件遵循同一套可审计、零 bloat、原生主题融合的工程规范。',
      pillars: [
        { num: '01 · ZERO DEPS', title: '零额外第三方运行依赖', desc: 'Host 侧充分复用 Node 22 内置能力（node:sqlite、crypto、fetch、zlib），Client 侧纯 JS + 宿主 React，安装极速、供应链风险最小。' },
        { num: '02 · BILINGUAL i18n', title: '开箱即用的中英双语', desc: '全包内置 DSH 标准 locale/zh.json 与 locale/en.json，自动监听 <html lang>（MutationObserver），整页插件顶栏均提供一键 EN/中文 切换。' },
        { num: '03 · VERIFIED GATE', title: '全链路挂载、多 Agent 与发版门禁', desc: '仓库内置 npm run test:all（test/mount.mjs 挂载闸门 + 24 项多 Agent 端到端验收 + 发版与离线整包自检），确保跨宿主与双语字典 100% 一致。' },
      ],
      contribTitle: '参与开源共建',
      contribDesc: '无论是修复 Bug、补充英文文案、优化交互体验，还是贡献全新的 DSH 插件，都欢迎提交 Issue 与 Pull Request！',
      steps: [
        { n: '01', title: 'Fork 并克隆仓库', desc: 'Fork 本仓库到本地，确保 Node.js >= 22。' },
        { n: '02', title: '本地目录一键验证', desc: '使用 daemon.mjs connect（默认本地优先）或 DSH cordis.patch.yml 本地路径即时验证。' },
        { n: '03', title: '跑通全量测试门禁', desc: '执行 npm run test:all 与对应插件 smoke / i18n 测试确保全绿。' },
        { n: '04', title: '提交 Pull Request', desc: '按 Conventional Commits 提交，附带改动说明与验证结果。' },
      ],
      contribGuideBtn: '阅读 CONTRIBUTING.md',
      contribIssueBtn: '提交 Issue / 提需求',
      contribPrBtn: '发起 Pull Request',
      contribLicenseBtn: '社区许可协议 v2.0',
      contribReleaseBtn: '发版与离线分发指南',
      communityTitle: '社区',
      communityDesc: '协议、作者、知识库、自愿赞赏与社群——代码之外的交流都归到这里。发布的制品可免费用于任何目的（含商业使用）；只有对源码的商业使用才需要付费授权。',
      licBadge: '许可证 · v2.0',
      licenseCardTitle: 'DSH Plugin Pack 社区许可协议 v2.0',
      licFreeTag: '免费 · 无需申请',
      licFreeBody: '使用我们发布的制品 —— npm 包、GitHub Release 离线包、插件包 —— 做任何事都免费，商业用途亦然。公司内部生产使用、收费客户项目、以及在其之上构建的商业产品：全部免费，无需申请、无需付费。',
      licPaidTag: '付费 · 仅限源码',
      licPaidBody: '对源码的商业使用：为商业目的 fork 或改造源码、再分发修改后的源码、把闭源改造版当作自有产品发布，或基于源码提供收费托管与打包服务。',
      licNote: '两种情形都须署名；不得售卖以「替代 DSH Plugin Pack」为主要目的的竞品。',
      licAttribution: '本项目基于 DSH Plugin Pack (@hongmaple0820/dsh-*) 二次开发\n原作者：鸿枫（hongmaple）\n上游仓库：https://github.com/hongmaple0820/dsh-plugin-pack\n本项目遵循《DSH Plugin Pack 社区许可协议 v2.0》：见 LICENSE 文件',
      contactAuthorLabel: '作者',
      contactEmailLabel: '邮箱（商业源码授权）',
      contactWebsiteLabel: '作者官网（更多产品）',
      contactKbLabel: '公开知识库',
      contactWechatLabel: '作者微信',
      contactQqLabel: 'QQ 交流群（仅技术交流）',
      contactGithubLabel: 'GitHub 上游仓库',
      readLicenseBtn: '查看协议全文 ↗',
      commercialInquiryBtn: '申请商业源码授权',
      sponsorCardTag: '[ 自愿赞赏 ]',
      sponsorCardTitle: '自愿赞赏支持',
      sponsorCardDesc: '如果这些零额外依赖的插件为你节省了时间，欢迎自愿赞赏支持维护、新插件与社区。赞赏完全自愿，且从不改变许可证条款。',
      qrWechat: '微信赞赏 · 点击放大',
      qrAlipay: '支付宝赞赏 · 点击放大',
      qrWxmp: '微信公众号：鸿枫技术栈 · 点击放大',
      zsxqHostTag: '星主：夏韵鸿枫 / 鸿枫 · ¥99/年',
      zsxqTitle: '知识星球 · 枫琳agent社群',
      zsxqBoundary: '面向 AI Agent 开发者的学习社群，不等同于商业授权；商业授权须走邮箱或作者官网。',
      zsxqJoinBtn: '加入枫琳agent社群 ↗',
      drawerOverview: '核心能力',
      drawerInstall: '快速安装（npm）',
      drawerMultiAgent: '多 Agent 安装（5 平台原生插件 + WorkBuddy MCP，本地优先）',
      drawerConfig: '配置 / 使用示例',
      drawerI18n: '国际化与验证命令',
      drawerI18nDesc: '存储键 / 同步方式：',
      closeLabel: '关闭',
      roadmapTitle: '更新路线图',
      roadmapDesc: '代表方向而非承诺：已完成的能力会回写到更新日志；状态使用文本标记，不依赖颜色区分。',
      roadmapCurrentLabel: '当前版本',
      roadmapUpdatedLabel: '最后更新',
      roadmapRepoBtn: 'ROADMAP.md ↗',
      roadmapNow: 'Now · 正在进行',
      roadmapNext: 'Next · 下一步',
      roadmapLater: 'Later · 远期方向',
      roadmapStatusReleased: '已发布',
      roadmapStatusInProgress: '进行中',
      roadmapStatusPlanned: '计划中',
      roadmapFilterAll: '全部',
      roadmapFilterReleased: '已发布',
      roadmapFilterInProgress: '进行中',
      roadmapFilterPlanned: '计划中',
      roadmapFilterEmpty: '该状态下暂无条目。',
      roadmapNote: '已完成条目一律回写到 CHANGELOG.md。欢迎在仓库跟进实时路线图，或通过 Issue 影响优先级。',
      changelogTitle: '更新日志',
      changelogDesc: '按版本倒序记录每一项值得关注的变更，格式遵循 Keep a Changelog，版本号与 package.json 对齐。',
      changelogRepoBtn: 'CHANGELOG.md ↗',
      changelogUnreleased: '未发布',
      changelogAdded: '新增',
      changelogChanged: '变更',
      changelogFixed: '修复',
      tutorialsTitle: '分步教程',
      tutorialsDesc: '真实场景、可复制命令，以及每一步背后的安全约束。完整版见 TUTORIALS.md。',
      tutorialsRepoBtn: 'TUTORIALS.md ↗',
      tutorialsStepsLabel: '操作步骤',
      tutorialsCmdLabel: '命令',
      tutorialsGuideBtn: '查看完整教程 ↗',
      faqTitle: '常见问题',
      faqDesc: '最常被问到的问题：协议与商用、Node 版本、宿主接入、更新、卸载安全与离线使用。',
      faqRepoBtn: 'FAQ.md ↗',
      footerText: '社区许可协议 v2.0（制品免费，含商业使用） · 作者：鸿枫（hongmaple）',
      footerMore: '更多产品 ↗',
      footerSiteLabel: '站点入口（双站互备）',
      footerPrimarySite: 'Cloudflare 主站 ↗',
      footerMirrorSite: 'GitHub Pages 镜像 ↗',
      footerKb: '知识库 ↗',
      footerRoadmap: '路线图',
      footerChangelog: '更新日志',
      footerTutorials: '教程',
      footerFaq: '常见问题',
      navDocs: '文档中心',
      navGuestbook: '留言',
      sponsorNav: '赞助',
      partnerFlag: '赞助',
      partnerCloseAria: '关闭赞助商横幅',
      sponsorTitle: '赞助与推荐',
      sponsorDesc: '本项目长期靠自愿赞赏维持。赞助位只放与本项目工具链真正相关的东西，收益用于多宿主测试与日常维护——不改变代码与许可证，也不捆绑任何功能。',
      sponsorBackCommunity: '赞赏与许可',
      sponsorFitYesTag: '适合',
      sponsorFitYesTitle: '想把模型额度集中管理的团队',
      sponsorFitYesBody: '同时用 Claude Code、Codex、Cursor 等多个 Agent，或需要语言 + 图像 + 视频多种模型；不想逐个平台充值、逐个管密钥；希望一张账单看清团队用量。',
      sponsorFitNoTag: '可以先不买',
      sponsorFitNoTitle: '这几种情况真的不必考虑',
      sponsorFitNoBody: '只固定用一个模型、或已有自建网关；对数据出境有硬性合规要求；或者只想先把插件跑通——插件本身零额外运行时依赖，不接任何付费 API 也能启动。',
      sponsorInviteTag: '成为赞助商',
      sponsorInviteTitle: '想出现在这里？',
      sponsorInviteDesc: '只接受与本项目工作流相关、并且我自己会用的工具。不做纯广告位，不接受用赞助换功能取舍；所有赞助内容都会明确标注「赞助」。',
      sponsorInviteBtn: '邮件联系作者',
      footerSponsor: '赞助商',
      searchOpenAria: '搜索全站（Ctrl / ⌘ + K）',
      searchCloseAria: '关闭搜索',
      searchTitle: '全站搜索',
      searchPh: '搜索插件、文档、命令…',
      searchLoading: '正在加载文档索引…',
      searchEmpty: '输入关键词，搜索插件、文档章节、教程与 FAQ',
      searchNoResult: '没有匹配结果，换个关键词试试',
      searchIndexFailed: '文档索引加载失败，先只搜索页面内容',
      searchResultCount: '找到 {n} 条结果',
      searchQuickTitle: '快速前往',
      searchGroupDocs: '文档',
      searchGroupPlugins: '插件',
      searchGroupSections: '页面章节',
      searchGroupTutorials: '教程',
      searchGroupFaq: '常见问题',
      searchGroupRoadmap: '路线图',
      searchGroupChangelog: '更新日志',
      searchGroupSponsor: '赞助商',
      searchNavHint: '切换',
      searchEnterHint: '打开',
      searchEscHint: '关闭',
      tutorialsFigure: '本地优先链路：CLI 只发起动作，Daemon 统一承载通信，个人数据始终留在本机。',
      docReadBtn: '站内阅读 ↗',
      docClose: '关闭',
      docSourceLabel: '源文件',
      docOpenGithub: '在 GitHub 查看原文 ↗',
      docTocLabel: '目录',
      docCopyCode: '复制',
      docNotFound: '文档未找到，请返回文档中心。',
      docLoading: '正在读取文档…',
      docsTitle: '站内文档中心',
      docsDesc: '完整原文在站内打开，不用来回跳 GitHub。每篇都有可分享的深链与回源链接。',
      docsRepoBtn: '站内打开 README ↗',
      footerDocs: '文档中心',
      footerGuestbook: '留言',
      guestTitle: '留言板',
      guestDesc: '留言以公开 GitHub Issue 保存。本页不直接发布，由你在 GitHub 自己的登录会话里提交。',
      guestNickLabel: '昵称（可空）',
      guestNickPh: '匿名访客',
      guestSubjectLabel: '标题',
      guestSubjectPh: '一句话主题',
      guestMessageLabel: '留言内容',
      guestMessagePh: '写点什么…',
      guestSubmit: '去 GitHub 发布 ↗',
      guestRefresh: '刷新留言',
      guestNotice: '提交会打开 GitHub 预填页面；在那边提交后才公开，回来点刷新即可看到。昵称留空则为匿名。',
      guestLoading: '正在读取 GitHub 留言…',
      guestEmpty: '还没有留言，欢迎留下第一条。',
      guestFailed: '读取失败：GitHub API 不可用或触发限流。可直接去 GitHub 查看全部留言。',
      guestGithubBtn: '在 GitHub 查看全部留言 ↗',
      guestValidation: '请先填写留言内容。',
      pulseNote: '匿名实时访问统计 · 不采集个人信息',
      hudTitle: '访问统计',
      hudToggleAria: '折叠或展开访问统计',
      hudOnline: '在线',
      hudToday: '今日',
      hudPage: '本页浏览',
      hudStars: 'Star',
      hudReadonly: '只读',
      jumpNav: '快速跳转',
      jumpTop: '顶部',
      jumpBottom: '底部',
      jumpTopAria: '快速回到页面顶部',
      jumpBottomAria: '快速直达页面底部',
      noMatch: '没有匹配的插件，试试清空搜索词。',
    },
    en: {
      skipLink: 'Skip to content',
      navOverview: 'Overview',
      navPlugins: 'Plugins',
      navInstall: 'Install',
      navResources: 'Knowledge',
      navContrib: 'Contribute',
      navCommunity: 'Community',
      navRoadmap: 'Roadmap',
      navChangelog: 'Changelog',
      navTutorials: 'Tutorials',
      navFaq: 'FAQ',
      navMore: 'More',
      navWorksMatrix: 'Works Matrix',
      navFriends: 'Friends',
      navMasterGroup: 'Master Hub',
      navMasterAiNews: 'AI News ↗',
      navMasterBlog: 'Blog ↗',
      navMasterSoftware: 'Software ↗',
      navToggleAria: 'Toggle navigation menu',
      langLabel: '中文',
      themeDark: 'Dark',
      themeLight: 'Light',
      docStamp: 'FIELD MANUAL · REV. 02 · 2026',
      heroTitlePre: 'Multi-Agent & DSH',
      heroTitleGrad: 'seven-package plugin suite.',
      heroLead: 'Six zero-bloat DSH plugins plus the dsh-agent-pack universal runtime (@hongmaple0820/dsh-*): native plugins for Claude Code, Codex, ZCode, Antigravity & DSH (single or dsh-pack-all), MCP connector for WorkBuddy, local/repo-first.',
      specRuntime: 'RUNTIME',
      specHosts: 'HOSTS',
      specDeps: 'DEPS',
      specLicense: 'LICENSE',
      ctaExplore: 'Explore the 7 packages',
      ctaInstall: 'Generate config',
      ctaKb: 'Open knowledge base ↗',
      starLabel: 'Star',
      starCta: 'Star on GitHub',
      starAria: 'Star dsh-plugin-pack on GitHub',
      starHint: 'If this pack saves you time, a Star helps more people find it — the simplest way to back open-source maintenance.',
      starBandTag: '[ OPEN SOURCE · FREE ]',
      starBandTitle: 'Enjoying the pack? Give it a Star',
      starBandDesc: 'A Star unlocks nothing and costs nothing — it just makes the repo easier to find on GitHub, so fewer people hit the same bumps.',
      starBandCountLabel: 'GitHub Stars',
      starBandBtn: 'Star on GitHub',
      footerStar: 'Star on GitHub',
      hudStarsAria: 'Star dsh-plugin-pack on GitHub',
      metricPlugins: 'Packages',
      metricTools: 'Agent tools',
      metricRoutes: 'HTTP routes',
      metricDeps: 'Agent hosts',
      pluginsTitle: 'Plugin catalog & in-page docs',
      pluginsDesc: 'Open any card to read its full feature set, local-first Multi-Agent commands, DSH config snippet, i18n keys and verification commands.',
      filterAll: 'All (7)',
      filterIntel: 'Intel & feeds (2)',
      filterDevops: 'DevOps (2)',
      filterWorkspace: 'Runtime & Workspace (3)',
      searchPh: 'Search plugin name, feature, or package…',
      readDocs: 'Quick view',
      npmLink: 'npm',
      sourceLink: 'Source',
      toolsUnit: 'tools',
      routesUnit: 'routes',
      hostsUnit: 'hosts',
      installTitle: 'Install & config builder',
      installDesc: 'Pick packages to generate local-first Multi-Agent commands (5 native plugin platforms + WorkBuddy MCP), cordis.patch.yml, npm install, or local dev paths.',
      selectAll: 'Select all 7',
      selectMinimal: 'Multi-Agent 4+1',
      tabMultiAgent: 'Multi-Agent (Local-First)',
      tabPatchNpm: 'cordis.patch.yml (npm)',
      tabNpmCli: 'npm install',
      tabLocalDev: 'DSH Local dev path',
      copyBtn: 'Copy',
      copiedBtn: 'Copied ✓',
      resTitle: 'Knowledge base & more from the author',
      resDesc: 'Go deeper into agent engineering, or browse the rest of the open-source catalog on the author’s website.',
      kbTag: '[ KNOWLEDGE BASE · PUBLIC ]',
      kbTitle: 'Agent OS knowledge & engineering governance',
      kbDesc: 'A continuously updated public wiki: Agent OS blueprints, delivery practice, memory & context strategy, evaluation, open-source picks and model benchmarks. Field notes from this project are distilled there too.',
      kbCta: 'Open the knowledge base ↗',
      siteTag: '[ AUTHOR WEBSITE · ALL PRODUCTS ]',
      siteTitle: 'More products, one place',
      siteDesc: 'The full open-source catalog, components and tools — maintained by 鸿枫 (hongmaple).',
      siteCta: 'Visit scale-os.hongmaple.top ↗',
      archTitle: 'Engineering Principles & Unified i18n',
      archDesc: 'Every bundle follows a consistent, auditable, zero-dependency architecture designed for native DSH integration.',
      pillars: [
        { num: '01 · ZERO DEPS', title: 'Zero Extra Runtime Dependencies', desc: 'Built directly on Node 22 built-ins (node:sqlite, crypto, fetch, zlib) and host React — instant installs with minimal supply-chain footprint.' },
        { num: '02 · BILINGUAL i18n', title: 'First-Class zh / en Localization', desc: 'Ships official locale/zh.json & locale/en.json, live <html lang> tracking via MutationObserver, and topbar EN/中文 toggles on full-page plugins.' },
        { num: '03 · VERIFIED GATE', title: 'Mount, Multi-Agent & Release Gates', desc: 'Backed by npm run test:all (test/mount.mjs + 24 multi-agent e2e checks + release/offline pack tests) verifying manifests, host installers, route guards, and 100% locale parity.' },
      ],
      contribTitle: 'Contribute to the pack',
      contribDesc: 'Bug fixes, better translations, UX tweaks and brand-new DSH plugins are all welcome via Issues and Pull Requests.',
      steps: [
        { n: '01', title: 'Fork & Clone', desc: 'Fork the repository and clone locally with Node.js >= 22.' },
        { n: '02', title: 'Install Locally', desc: 'Run daemon.mjs connect (local/repo-first) or point DSH cordis.patch.yml to packages/<pkg>.' },
        { n: '03', title: 'Run Verification Gate', desc: 'Run npm run test:all plus plugin smoke and i18n test suites.' },
        { n: '04', title: 'Open a Pull Request', desc: 'Commit with Conventional Commits and describe your change & test output.' },
      ],
      contribGuideBtn: 'Read CONTRIBUTING.md',
      contribIssueBtn: 'Open an Issue',
      contribPrBtn: 'Submit a PR',
      contribLicenseBtn: 'Community License v2.0',
      contribReleaseBtn: 'Release & offline guide',
      communityTitle: 'Community',
      communityDesc: 'License, author, knowledge base, voluntary support and the community — every off-code question lives here. Published artifacts are free for any purpose including commercial use; a paid license is needed only for commercial use of the source code.',
      licBadge: 'LICENSE · v2.0',
      licenseCardTitle: 'DSH Plugin Pack Community License v2.0',
      licFreeTag: 'FREE · NO APPLICATION',
      licFreeBody: 'Use the published artifacts — npm packages, GitHub Release bundles, plugin bundles — for anything, commercially or not. Company production use, paid client work, and commercial products built on top: all free, no application, no fee.',
      licPaidTag: 'PAID · SOURCE ONLY',
      licPaidBody: 'Commercial use of the Source Code: forking or modifying it for a commercial purpose, redistributing a modified source, shipping a closed-source fork as your own product, or offering a paid hosted service built on the source.',
      licNote: 'Attribution is required either way; you may not sell a product whose main purpose is to replace DSH Plugin Pack.',
      licAttribution: 'This project is a derivative of DSH Plugin Pack (@hongmaple0820/dsh-*)\nOriginal author: 鸿枫 (hongmaple)\nUpstream repository: https://github.com/hongmaple0820/dsh-plugin-pack\nLicensed under the DSH Plugin Pack Community License v2.0 — see the LICENSE file',
      contactAuthorLabel: 'Author',
      contactEmailLabel: 'Email (commercial source license)',
      contactWebsiteLabel: 'Author website (more products)',
      contactKbLabel: 'Public knowledge base',
      contactWechatLabel: 'WeChat',
      contactQqLabel: 'QQ group (technical only)',
      contactGithubLabel: 'GitHub upstream',
      readLicenseBtn: 'Read full license ↗',
      commercialInquiryBtn: 'Commercial source license inquiry',
      sponsorCardTag: '[ VOLUNTARY ]',
      sponsorCardTitle: 'Voluntary sponsorship',
      sponsorCardDesc: 'If these zero-dependency plugins saved you time, a voluntary sponsorship helps fund maintenance, new plugins and community support. Sponsorship is optional and never changes the license terms.',
      qrWechat: 'WeChat Pay · click to zoom',
      qrAlipay: 'Alipay · click to zoom',
      qrWxmp: 'WeChat: 鸿枫技术栈 · click to zoom',
      zsxqHostTag: 'HOST: 夏韵鸿枫 / 鸿枫 · ¥99/YEAR',
      zsxqTitle: 'Knowledge Planet · 枫琳agent社群',
      zsxqBoundary: 'A learning community for AI-agent developers — not a commercial license. Commercial licensing goes through email or the author’s website.',
      zsxqJoinBtn: 'Join 枫琳agent社群 ↗',
      drawerOverview: 'Key Capabilities',
      drawerInstall: 'Quick Install (npm)',
      drawerMultiAgent: 'Multi-Agent Setup (5 Native Platforms + WorkBuddy MCP, Local-First)',
      drawerConfig: 'Config / Usage Example',
      drawerI18n: 'i18n & Verification',
      drawerI18nDesc: 'Language key / sync: ',
      closeLabel: 'Close',
      roadmapTitle: 'Roadmap',
      roadmapDesc: 'Direction, not a commitment. Shipped work is written back to the changelog; statuses use text markers so they never depend on color alone.',
      roadmapCurrentLabel: 'CURRENT',
      roadmapUpdatedLabel: 'UPDATED',
      roadmapRepoBtn: 'ROADMAP.md ↗',
      roadmapNow: 'Now · In progress',
      roadmapNext: 'Next · Upcoming',
      roadmapLater: 'Later · Direction',
      roadmapStatusReleased: 'Released',
      roadmapStatusInProgress: 'In progress',
      roadmapStatusPlanned: 'Planned',
      roadmapFilterAll: 'All',
      roadmapFilterReleased: 'Released',
      roadmapFilterInProgress: 'In progress',
      roadmapFilterPlanned: 'Planned',
      roadmapFilterEmpty: 'No items with this status yet.',
      roadmapNote: 'Completed items are always written back to CHANGELOG.md. Follow the live roadmap in the repository or open an issue to influence priorities.',
      changelogTitle: 'Changelog',
      changelogDesc: 'Every notable change in reverse chronological order, following Keep a Changelog. Versions align with package.json.',
      changelogRepoBtn: 'CHANGELOG.md ↗',
      changelogUnreleased: 'Unreleased',
      changelogAdded: 'Added',
      changelogChanged: 'Changed',
      changelogFixed: 'Fixed',
      tutorialsTitle: 'Step-by-step tutorials',
      tutorialsDesc: 'Real workflows, copyable commands and the safety rules behind each step. Full guides live in TUTORIALS.md.',
      tutorialsRepoBtn: 'TUTORIALS.md ↗',
      tutorialsStepsLabel: 'Steps',
      tutorialsCmdLabel: 'Commands',
      tutorialsGuideBtn: 'Read the full guide ↗',
      faqTitle: 'Frequently asked questions',
      faqDesc: 'The questions that come up most: licensing, Node versions, host setup, updates, uninstall safety and offline use.',
      faqRepoBtn: 'FAQ.md ↗',
      footerText: 'Community License v2.0 (artifacts free, commercial use included) · by 鸿枫 (hongmaple)',
      footerMore: 'More products ↗',
      footerSiteLabel: 'Site entries (dual-hosted mirrors)',
      footerPrimarySite: 'Cloudflare main site ↗',
      footerMirrorSite: 'GitHub Pages mirror ↗',
      footerKb: 'Knowledge base ↗',
      footerRoadmap: 'Roadmap',
      footerChangelog: 'Changelog',
      footerTutorials: 'Tutorials',
      footerFaq: 'FAQ',
      navDocs: 'Docs',
      navGuestbook: 'Guestbook',
      sponsorNav: 'Sponsor',
      partnerFlag: 'SPONSOR',
      partnerCloseAria: 'Dismiss the sponsor banner',
      sponsorTitle: 'Sponsors & recommendations',
      sponsorDesc: 'This project runs on voluntary support. The sponsor slot only features tools that genuinely fit our toolchain; the revenue pays for multi-host testing and maintenance — it never changes the code or the license, and bundles no feature.',
      sponsorBackCommunity: 'Support & license',
      sponsorFitYesTag: 'FITS',
      sponsorFitYesTitle: 'Teams that want one bill per model budget',
      sponsorFitYesBody: 'You drive several agents at once (Claude Code, Codex, Cursor…), or need language plus image and video models; you would rather not top up five platforms and rotate five key sets; you want one invoice that shows team usage.',
      sponsorFitNoTag: 'SKIP IT',
      sponsorFitNoTitle: 'Skip it if any of these is true',
      sponsorFitNoBody: 'You standardise on one model or already run your own gateway; you have hard data-residency rules; or you just want to try the plugins — they have zero extra runtime dependencies and start without any paid API.',
      sponsorInviteTag: 'BECOME A SPONSOR',
      sponsorInviteTitle: 'Want to appear here?',
      sponsorInviteDesc: 'Only tools that fit this project workflow — and that I would use myself. No pure ad slots, no sponsorship that buys feature decisions, and every sponsored item is labelled as sponsored.',
      sponsorInviteBtn: 'Email the author',
      footerSponsor: 'Sponsors',
      searchOpenAria: 'Search the site (Ctrl / ⌘ + K)',
      searchCloseAria: 'Close search',
      searchTitle: 'Search the site',
      searchPh: 'Search plugins, docs, commands…',
      searchLoading: 'Loading the document index…',
      searchEmpty: 'Type to search plugins, doc sections, tutorials and FAQ',
      searchNoResult: 'No matches — try another keyword',
      searchIndexFailed: 'Document index failed to load; searching page content only',
      searchResultCount: '{n} results',
      searchQuickTitle: 'Jump to',
      searchGroupDocs: 'Docs',
      searchGroupPlugins: 'Plugins',
      searchGroupSections: 'Sections',
      searchGroupTutorials: 'Tutorials',
      searchGroupFaq: 'FAQ',
      searchGroupRoadmap: 'Roadmap',
      searchGroupChangelog: 'Changelog',
      searchGroupSponsor: 'Sponsors',
      searchNavHint: 'move',
      searchEnterHint: 'open',
      searchEscHint: 'close',
      tutorialsFigure: 'Local-first flow: the CLI only starts actions, one daemon carries traffic, and personal data stays on this machine.',
      docReadBtn: 'Read in site ↗',
      docClose: 'Close',
      docSourceLabel: 'Source file',
      docOpenGithub: 'View source on GitHub ↗',
      docTocLabel: 'Contents',
      docCopyCode: 'Copy',
      docNotFound: 'Document not found. Return to the docs center.',
      docLoading: 'Loading document…',
      docsTitle: 'In-site documentation',
      docsDesc: "Read the repository's real source files here — no GitHub round-trip. Every page has a shareable deep link and a source link back to GitHub.",
      docsRepoBtn: 'Open README in site ↗',
      footerDocs: 'Docs',
      footerGuestbook: 'Guestbook',
      guestTitle: 'Guestbook',
      guestDesc: 'Messages are stored as public GitHub Issues. Nothing is published from this page — you submit on GitHub in your own session.',
      guestNickLabel: 'Nickname (optional)',
      guestNickPh: 'Anonymous',
      guestSubjectLabel: 'Subject',
      guestSubjectPh: 'Short subject',
      guestMessageLabel: 'Message',
      guestMessagePh: 'Write something…',
      guestSubmit: 'Publish on GitHub ↗',
      guestRefresh: 'Refresh messages',
      guestNotice: 'Submitting opens a prefilled GitHub page; nothing is public until you submit there. Come back and refresh to see it. Empty nickname becomes anonymous.',
      guestLoading: 'Loading messages from GitHub…',
      guestEmpty: 'No messages yet — leave the first one.',
      guestFailed: 'Could not load: GitHub API unavailable or rate-limited. Open GitHub to read all messages directly.',
      guestGithubBtn: 'View all on GitHub ↗',
      guestValidation: 'Please write a message first.',
      pulseNote: 'Anonymous live visit stats · no personal data collected',
      hudTitle: 'Visits',
      hudToggleAria: 'Collapse or expand visit counters',
      hudOnline: 'online',
      hudToday: 'Today',
      hudPage: 'Page views',
      hudStars: 'Stars',
      hudReadonly: 'read-only',
      jumpNav: 'Quick jump',
      jumpTop: 'Top',
      jumpBottom: 'Bottom',
      jumpTopAria: 'Quick jump back to top',
      jumpBottomAria: 'Quick jump to bottom',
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
    return 'light'
  }

  const state = {
    lang: detectInitialLang(),
    theme: detectInitialTheme(),
    category: 'all',
    roadmapFilter: 'all',
    search: '',
    selectedPkgs: new Set(PLUGINS.map((p) => p.id)),
    installTab: 'multi-agent-local',
    activePluginId: null,
    docOpen: null,
    docHash: null,
    docScroll: 0,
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
      const icon = state.theme === 'dark' ? '☀' : '☾'
      const label = state.theme === 'dark' ? t.themeLight : t.themeDark
      // 文案拆成 span：窄屏只留符号，省出汉堡与搜索的位置。
      btn.innerHTML = `${icon} <span class="icon-btn-label">${esc(label)}</span>`
      btn.setAttribute('aria-label', label)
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
    if (state.installTab === 'multi-agent-local') {
      const coreSelected = list.filter((p) => p.multiAgentBundle && !p.isRuntime)
      const useSingle = coreSelected.length === 1 && !list.some((p) => p.isRuntime)
      const targetBundle = useSingle ? coreSelected[0].multiAgentBundle : 'dsh-pack-all'
      const hostsArg = 'claude-code,codex,zcode,antigravity,dsh,workbuddy'
      const header = state.lang === 'zh'
        ? '# 本地/仓库目录优先（5 大原生插件平台 + WorkBuddy MCP，写入前自动备份）'
        : '# Local/repo-first (5 native plugin platforms + WorkBuddy MCP, auto-backups)'
      const previewComment = state.lang === 'zh' ? '# 1. 预览目标路径（不修改磁盘）' : '# 1. Preview target paths (no disk writes)'
      const applyComment = state.lang === 'zh' ? '# 2. 执行本地安装（支持单插件与 dsh-pack-all）' : '# 2. Install locally (supports single plugin & dsh-pack-all)'
      const portableComment = state.lang === 'zh' ? '# 可选：显式切换 npx 便携模式或启动可视化工作台' : '# Optional: portable npx mode or open the visual Workbench'
      return [
        header,
        previewComment,
        `node packages/dsh-agent-pack/bin/daemon.mjs connect ${hostsArg} --bundle=${targetBundle} --dry-run`,
        '',
        applyComment,
        `node packages/dsh-agent-pack/bin/daemon.mjs connect ${hostsArg} --bundle=${targetBundle}`,
        '',
        portableComment,
        `node packages/dsh-agent-pack/bin/daemon.mjs connect ${hostsArg} --bundle=${targetBundle} --mode=portable`,
        'node packages/dsh-agent-pack/bin/daemon.mjs start --open',
      ].join('\n')
    }
    if (state.installTab === 'npm-cli') {
      return `npm install ${list.map((p) => `${p.pkg}@${p.version}`).join(' \\\n  ')}`
    }
    const dshBundles = list.filter((p) => !p.isRuntime)
    const effective = dshBundles.length ? dshBundles : PLUGINS.filter((p) => !p.isRuntime)
    if (state.installTab === 'local-dev') {
      return `# cordis.patch.yml (Local source development)\nplugins:\n${effective.map((p) => `  - name: '${p.pkg}'\n    path: '<path-to-repo>/packages/${p.id}'`).join('\n')}`
    }
    return `# cordis.patch.yml (Installed from npm)\n- insert:\n${effective.map((p) => `    - id: ${p.id === 'dsh-user-data-backup' ? 'local-user-data-backup' : p.id}\n      name: '${p.pkg}'`).join('\n')}`
  }

  function renderStaticCopy() {
    const t = UI[state.lang]
    document.documentElement.lang = state.lang === 'en' ? 'en' : 'zh-CN'
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n')
      if (key && typeof t[key] === 'string') el.textContent = t[key]
    })
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      const key = el.getAttribute('data-i18n-ph')
      if (key && typeof t[key] === 'string') el.setAttribute('placeholder', t[key])
    })
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria')
      if (key && typeof t[key] === 'string') el.setAttribute('aria-label', t[key])
    })
    const searchEl = document.getElementById('pluginSearch')
    if (searchEl) searchEl.placeholder = t.searchPh
    const langBtn = document.getElementById('langToggle')
    if (langBtn) langBtn.textContent = t.langLabel
    const quickJumpEl = document.getElementById('quickJump')
    if (quickJumpEl) quickJumpEl.setAttribute('aria-label', t.jumpNav)
    const jumpTopEl = document.getElementById('jumpTop')
    if (jumpTopEl) {
      jumpTopEl.title = t.jumpTopAria
      jumpTopEl.setAttribute('aria-label', t.jumpTopAria)
    }
    const jumpBottomEl = document.getElementById('jumpBottom')
    if (jumpBottomEl) {
      jumpBottomEl.title = t.jumpBottomAria
      jumpBottomEl.setAttribute('aria-label', t.jumpBottomAria)
    }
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
            <span class="meta-tag">${p.hostsCount ? `${p.hostsCount} ${esc(t.hostsUnit)}` : `${p.routesCount} ${esc(t.routesUnit)}`}</span>
            <span class="meta-tag">${esc(p.i18nKey)}</span>
          </div>
          <div class="plugin-actions">
            <button type="button" class="btn btn-primary btn-sm" data-open-plugin="${esc(p.id)}">${esc(t.readDocs)}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-open-doc="pkg-${esc(p.id)}">${esc(t.docReadBtn)}</button>
            <a class="btn btn-secondary btn-sm" href="${NPM_BASE}${encodeURIComponent(p.pkg)}" target="_blank" rel="noreferrer noopener">${esc(t.npmLink)} ↗</a>
            <a class="btn btn-secondary btn-sm" href="${REPO_URL}/tree/main/packages/${esc(p.id)}" target="_blank" rel="noreferrer noopener">${esc(t.sourceLink)}</a>
          </div>
        </article>`
    }).join('')

    grid.querySelectorAll('[data-open-plugin]').forEach((btn) => {
      btn.addEventListener('click', () => openDrawer(btn.getAttribute('data-open-plugin')))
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
      const npmCmd = p.isRuntime ? `npm install -g ${p.pkg}@${p.version}` : `npm install ${p.pkg}@${p.version}`
      const multiAgentCmd = p.multiAgentBundle
        ? `node packages/dsh-agent-pack/bin/daemon.mjs connect claude-code,codex,zcode,antigravity,dsh,workbuddy --bundle=${p.multiAgentBundle}\n# ${state.lang === 'zh' ? '或独立 npx 打开工作台：' : 'Or standalone npx Workbench:'}\nnpx -y ${p.pkg} ${p.isRuntime ? 'start --open' : 'open'}`
        : ''
      bodyEl.innerHTML = `
        <p style="margin-top:0;color:var(--text-muted);font-size:14.5px;">${esc(loc.summary)}</p>
        <div class="tag-row">
          <span class="meta-tag accent">v${esc(p.version)}</span>
          <span class="meta-tag">${p.toolsCount} ${esc(t.toolsUnit)}</span>
          <span class="meta-tag">${p.hostsCount ? `${p.hostsCount} ${esc(t.hostsUnit)}` : `${p.routesCount} ${esc(t.routesUnit)}`}</span>
          <span class="meta-tag">0 extra deps</span>
        </div>
        <div class="drawer-section">
          <h4>${esc(t.drawerOverview)}</h4>
          <ul class="drawer-list">${loc.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
        </div>
        ${multiAgentCmd ? `<div class="drawer-section">
          <div class="tabs-bar">
            <h4 style="margin:0;">${esc(t.drawerMultiAgent)}</h4>
            <button type="button" class="btn btn-secondary btn-sm" id="drawerCopyMa">${esc(t.copyBtn)}</button>
          </div>
          <pre class="code-block">${esc(multiAgentCmd)}</pre>
        </div>` : ''}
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
          <button type="button" class="btn btn-primary btn-sm" data-open-doc="pkg-${esc(p.id)}">README.md · ${esc(t.docReadBtn)}</button>
          <a class="btn btn-secondary btn-sm" href="${NPM_BASE}${encodeURIComponent(p.pkg)}" target="_blank" rel="noreferrer noopener">npmjs.com ↗</a>
          <a class="btn btn-secondary btn-sm" href="${REPO_URL}/tree/main/packages/${esc(p.id)}" target="_blank" rel="noreferrer noopener">GitHub Source ↗</a>
        </div>`

      const copyMaBtn = document.getElementById('drawerCopyMa')
      if (copyMaBtn && multiAgentCmd) copyMaBtn.addEventListener('click', () => copyText(multiAgentCmd, copyMaBtn))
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

  const RELEASES = (typeof window !== 'undefined' && window.DSH_RELEASES) || {
    current: '',
    lastUpdated: '',
    roadmap: { now: [], next: [], later: [] },
    changelog: [],
  }

  const GUIDES = (typeof window !== 'undefined' && window.DSH_GUIDES) || { tutorials: [], faq: [] }
  const DOCS_MANIFEST = (typeof window !== 'undefined' && window.DSH_DOCS_MANIFEST) || { docs: [] }
  // pages.js is gone: create the shared registry before lazy-loaded page scripts assign into it,
  // otherwise `|| {}` would capture a detached object and the reader would never see loaded pages.
  if (typeof window !== 'undefined' && !window.DSH_DOC_PAGES) window.DSH_DOC_PAGES = {}
  const DOC_PAGES = (typeof window !== 'undefined' && window.DSH_DOC_PAGES) || {}
  const GITHUB_API = `${REPO_URL.replace('github.com', 'api.github.com/repos')}/issues?state=all&per_page=100`
  const GUEST_PREFIX = '[Guestbook]'

  const ROADMAP_STATUS = {
    released: { mark: '[DONE]', key: 'roadmapStatusReleased' },
    'in-progress': { mark: '[WIP]', key: 'roadmapStatusInProgress' },
    planned: { mark: '[PLAN]', key: 'roadmapStatusPlanned' },
  }

  function renderVersion() {
    document.querySelectorAll('[data-version]').forEach((el) => {
      el.textContent = RELEASES.current ? `v${RELEASES.current}` : ''
    })
    document.querySelectorAll('[data-release-date]').forEach((el) => {
      el.textContent = RELEASES.lastUpdated || ''
    })
  }

  function renderRoadmap() {
    const grid = document.getElementById('roadmapGrid')
    if (!grid) return
    const t = UI[state.lang]
    const roadmap = RELEASES.roadmap || {}
    const phases = [
      { key: 'now', label: t.roadmapNow },
      { key: 'next', label: t.roadmapNext },
      { key: 'later', label: t.roadmapLater },
    ]
    const filter = state.roadmapFilter || 'all'
    const cols = phases.map((phase) => {
      const all = Array.isArray(roadmap[phase.key]) ? roadmap[phase.key] : []
      const items = filter === 'all' ? all : all.filter((item) => (item.status || 'planned') === filter)
      if (!items.length) return ''
      return `<div class="roadmap-col">
        <h3 class="roadmap-col-title mono">${esc(phase.label)}</h3>
        <ul class="roadmap-list">
          ${items.map((item) => {
            const status = ROADMAP_STATUS[item.status] || ROADMAP_STATUS.planned
            const loc = item[state.lang] || item.en || {}
            return `<li class="roadmap-item is-${esc(item.status || 'planned')}">
              <span class="roadmap-status mono">${esc(status.mark)} ${esc(t[status.key])}</span>
              <h4>${esc(loc.title || '')}</h4>
              <p>${esc(loc.desc || '')}</p>
            </li>`
          }).join('')}
        </ul>
      </div>`
    }).filter(Boolean)
    grid.innerHTML = cols.join('') || `<p class="roadmap-empty">${esc(t.roadmapFilterEmpty)}</p>`
  }

  function renderChangelog() {
    const listEl = document.getElementById('changelogList')
    if (!listEl) return
    const t = UI[state.lang]
    const entries = Array.isArray(RELEASES.changelog) ? RELEASES.changelog : []
    listEl.innerHTML = entries.map((entry) => {
      const loc = entry[state.lang] || entry.en || {}
      const versionLabel = entry.version === 'Unreleased' ? t.changelogUnreleased : `v${entry.version}`
      const groups = [
        { key: 'added', label: t.changelogAdded },
        { key: 'changed', label: t.changelogChanged },
        { key: 'fixed', label: t.changelogFixed },
      ].filter((g) => Array.isArray(loc[g.key]) && loc[g.key].length > 0)
      return `<article class="changelog-entry">
        <div class="changelog-head">
          <h3 class="changelog-version">${esc(versionLabel)}</h3>
          <span class="changelog-date mono">${esc(entry.date || '')}</span>
          ${loc.tag ? `<span class="meta-tag accent">${esc(loc.tag)}</span>` : ''}
        </div>
        ${groups.map((g) => `<div class="changelog-group">
          <h4 class="changelog-group-title mono">${esc(g.label)}</h4>
          <ul class="changelog-items">${loc[g.key].map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
        </div>`).join('')}
      </article>`
    }).join('')
  }

  function renderTutorials() {
    const grid = document.getElementById('tutorialsGrid')
    if (!grid) return
    const t = UI[state.lang]
    const items = Array.isArray(GUIDES.tutorials) ? GUIDES.tutorials : []
    grid.innerHTML = items.map((item) => {
      const loc = item[state.lang] || item.en || {}
      const steps = Array.isArray(loc.steps) ? loc.steps : []
      const cmds = Array.isArray(loc.commands) ? loc.commands : []
      return `<article class="tutorial-card">
        <div class="tutorial-head">
          <span class="tutorial-num mono">${esc(item.num || '')}</span>
          <h3>${esc(loc.title || '')}</h3>
        </div>
        <p class="tutorial-desc">${esc(loc.desc || '')}</p>
        <div class="tutorial-section">
          <h4 class="mono">${esc(t.tutorialsStepsLabel)}</h4>
          <ol class="tutorial-steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        </div>
        ${cmds.length > 0 ? `<div class="tutorial-section">
          <h4 class="mono">${esc(t.tutorialsCmdLabel)}</h4>
          <pre class="code-block code-block-sm">${esc(cmds.join('\n'))}</pre>
        </div>` : ''}
        <button type="button" class="btn btn-secondary btn-sm" data-open-doc="tutorials" data-doc-anchor="${esc(item.anchor || '')}">${esc(t.tutorialsGuideBtn)}</button>
      </article>`
    }).join('')
  }

  function renderFaq() {
    const list = document.getElementById('faqList')
    if (!list) return
    const items = Array.isArray(GUIDES.faq) ? GUIDES.faq : []
    list.innerHTML = items.map((item, idx) => {
      const loc = item[state.lang] || item.en || {}
      return `<details class="faq-item"${idx === 0 ? ' open' : ''}>
        <summary>
          <span class="faq-num mono">${String(idx + 1).padStart(2, '0')}</span>
          <span>${esc(loc.q || '')}</span>
          <span class="faq-toggle mono" aria-hidden="true"></span>
        </summary>
        <p>${esc(loc.a || '')}</p>
      </details>`
    }).join('')
  }

  /** 二次清洗预渲染 HTML：只保留文档需要的标签，并去掉事件属性与 javascript:。 */
  function sanitizeDocHtml(raw) {
    const template = document.createElement('template')
    template.innerHTML = String(raw || '')
    const allowed = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'a', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'blockquote', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'br', 'span', 'div'])
    const clean = (node) => {
      Array.from(node.children || []).forEach((el) => {
        if (!allowed.has(el.tagName.toLowerCase())) {
          el.replaceWith(...Array.from(el.childNodes))
          return
        }
        Array.from(el.attributes || []).forEach((attr) => {
          const name = attr.name.toLowerCase()
          const value = String(attr.value || '')
          if (name.startsWith('on') || ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(value))) {
            el.removeAttribute(attr.name)
          }
        })
        clean(el)
      })
    }
    clean(template.content)
    return template.innerHTML
  }

  function renderDocsGrid() {
    const grid = document.getElementById('docsGrid')
    if (!grid) return
    const docs = Array.isArray(DOCS_MANIFEST.docs) ? DOCS_MANIFEST.docs : []
    grid.innerHTML = docs.map((doc, idx) => `<button type="button" class="doc-card" data-open-doc="${esc(doc.slug)}">
      <span class="doc-card-num mono">${String(idx + 1).padStart(2, '0')}</span>
      <strong>${esc(doc.title)}</strong>
      <span class="doc-card-path mono">${esc(doc.file)}</span>
      <span class="doc-card-cta">${esc(UI[state.lang].docReadBtn)}</span>
    </button>`).join('')
  }

  const docLoads = new Map()

  // Pages are pre-rendered one file per document; load on demand so the homepage stays light.
  function ensureDocPage(slug) {
    if (DOC_PAGES[slug]) return Promise.resolve(DOC_PAGES[slug])
    if (docLoads.has(slug)) return docLoads.get(slug)
    const version = DOCS_MANIFEST.version || '1'
    const promise = new Promise((resolve) => {
      const script = document.createElement('script')
      script.src = `./pages/${encodeURIComponent(slug)}.js?v=${encodeURIComponent(version)}`
      script.async = true
      script.onload = () => resolve(DOC_PAGES[slug] || null)
      script.onerror = () => { docLoads.delete(slug); resolve(null) }
      document.head.appendChild(script)
    })
    docLoads.set(slug, promise)
    return promise
  }

  function renderDocLoading() {
    const t = UI[state.lang]
    const title = document.getElementById('docReaderTitle')
    const source = document.getElementById('docReaderSource')
    const nav = document.getElementById('docReaderNav')
    const body = document.getElementById('docReaderBody')
    const github = document.getElementById('docReaderGithub')
    if (title) title.textContent = t.docLoading
    if (source) source.textContent = ''
    if (nav) nav.innerHTML = ''
    if (body) body.textContent = t.docLoading
    if (github) github.href = `${REPO_URL}/tree/main/docs`
  }

  function renderDocBody(slug) {
    const t = UI[state.lang]
    const reader = document.getElementById('docReader')
    const body = document.getElementById('docReaderBody')
    if (!reader || !body) return
    const page = DOC_PAGES[slug]
    if (!page) {
      document.getElementById('docReaderTitle').textContent = t.docNotFound
      document.getElementById('docReaderSource').textContent = ''
      document.getElementById('docReaderNav').innerHTML = ''
      body.textContent = t.docNotFound
      document.getElementById('docReaderGithub').href = `${REPO_URL}/tree/main/docs`
      return
    }
    document.getElementById('docReaderTitle').textContent = page.title
    document.getElementById('docReaderSource').textContent = `${t.docSourceLabel}: ${page.source}`
    // 文档元信息缺 github 字段时回退到仓库 docs 目录，避免链接变成 undefined
    const githubEl = document.getElementById('docReaderGithub')
    if (githubEl) githubEl.href = /^https?:\/\//.test(String(page.github || '')) ? page.github : `${REPO_URL}/tree/main/docs`
    body.innerHTML = sanitizeDocHtml(page.html)

    const toc = Array.isArray(page.toc) ? page.toc : []
    document.getElementById('docReaderNav').innerHTML = `<div class="doc-toc-title mono">${esc(t.docTocLabel)}</div>` + toc.map((item) => `<button type="button" class="doc-toc-link is-level-${item.level}" data-doc-target="${esc(item.id)}">${esc(item.text)}</button>`).join('')

    body.querySelectorAll('pre').forEach((pre) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'doc-copy'
      btn.textContent = t.docCopyCode
      btn.addEventListener('click', () => copyText(pre.textContent || '', btn))
      pre.appendChild(btn)
    })
    body.querySelectorAll('img').forEach((img) => {
      // Badges and other linked images must follow their link (e.g. jump to a section),
      // not hijack the click to open the lightbox.
      if (img.closest('a')) {
        img.classList.add('doc-badge')
        return
      }
      img.classList.add('doc-img')
      img.setAttribute('role', 'button')
      img.setAttribute('tabindex', '0')
      const zoom = () => openLightbox(img)
      img.addEventListener('click', zoom)
      img.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom() }
      })
    })
  }

  function scrollDocAnchor(anchor) {
    if (!anchor) return
    const scroller = document.querySelector('#docReader .doc-reader-content')
    const body = document.getElementById('docReaderBody')
    if (!scroller || !body) return
    const target = document.getElementById(anchor)
    if (!target || !body.contains(target)) return
    window.requestAnimationFrame(() => {
      const delta = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      scroller.scrollTop = Math.max(0, scroller.scrollTop + delta - 16)
    })
  }

  function openDoc(slug, opts = {}) {
    const reader = document.getElementById('docReader')
    if (!reader) return
    if (!state.docOpen) {
      state.docHash = window.location.hash || '#top'
      state.docScroll = window.scrollY
    }
    state.docOpen = slug
    const scroller = reader.querySelector('.doc-reader-content')
    if (scroller) scroller.scrollTop = 0
    if (DOC_PAGES[slug]) {
      renderDocBody(slug)
      scrollDocAnchor(opts.anchor)
    } else {
      renderDocLoading()
      ensureDocPage(slug).then(() => {
        if (state.docOpen !== slug) return
        renderDocBody(slug)
        scrollDocAnchor(opts.anchor)
      })
    }
    reader.classList.add('is-open')
    reader.setAttribute('aria-hidden', 'false')
    document.body.classList.add('modal-open')
    if (opts.pushHash !== false && window.location.hash !== `#doc/${slug}`) {
      window.history.pushState(null, '', `#doc/${slug}`)
    }
  }

  function closeDoc(opts = {}) {
    if (!state.docOpen) return
    const reader = document.getElementById('docReader')
    if (reader) {
      reader.classList.remove('is-open')
      reader.setAttribute('aria-hidden', 'true')
    }
    document.body.classList.remove('modal-open')
    state.docOpen = null
    if (opts.restoreHash !== false) {
      const hash = state.docHash || '#top'
      if (window.location.hash !== hash) window.history.pushState(null, '', hash)
      window.scrollTo(0, state.docScroll)
    }
  }

  function syncDocFromHash() {
    const match = /^#doc\/([a-z0-9-]+)$/.exec(window.location.hash || '')
    if (match) openDoc(match[1], { pushHash: false })
    else if (state.docOpen) closeDoc({ restoreHash: false })
  }

  function guestStatus(message) {
    const el = document.getElementById('guestStatus')
    if (el) el.textContent = message
  }

  async function loadGuestbook() {
    const list = document.getElementById('guestList')
    if (!list) return
    const t = UI[state.lang]
    list.replaceChildren()
    guestStatus(t.guestLoading)
    try {
      const res = await fetch(GITHUB_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const items = (Array.isArray(data) ? data : []).filter((item) => !item.pull_request && String(item.title || '').startsWith(GUEST_PREFIX))
      if (!items.length) { guestStatus(t.guestEmpty); return }
      guestStatus('')
      const frag = document.createDocumentFragment()
      items.forEach((item) => {
        const card = document.createElement('article')
        card.className = 'guest-item'
        const head = document.createElement('div')
        head.className = 'guest-head'
        const who = document.createElement('strong')
        who.textContent = item.user?.login || 'anonymous'
        const when = document.createElement('time')
        when.dateTime = item.created_at || ''
        when.textContent = String(item.created_at || '').slice(0, 10)
        head.append(who, when)
        const title = document.createElement('h4')
        title.textContent = String(item.title || '').slice(GUEST_PREFIX.length).trim()
        const body = document.createElement('p')
        body.textContent = String(item.body || '').slice(0, 1200)
        const link = document.createElement('a')
        link.href = item.html_url
        link.target = '_blank'
        link.rel = 'noopener'
        link.textContent = `#${item.number} ↗`
        card.append(head, title, body, link)
        frag.append(card)
      })
      list.append(frag)
    } catch {
      guestStatus(t.guestFailed)
    }
  }

  function publishGuest(event) {
    event.preventDefault()
    const t = UI[state.lang]
    const messageEl = document.getElementById('guestMessage')
    const errorEl = document.getElementById('guestError')
    const message = (messageEl?.value || '').trim()
    errorEl.textContent = ''
    if (!message) {
      errorEl.textContent = t.guestValidation
      messageEl?.focus()
      return
    }
    const nick = (document.getElementById('guestNick')?.value || '').trim() || 'Anonymous'
    const subject = (document.getElementById('guestSubject')?.value || '').trim() || 'Visitor note'
    const title = `${GUEST_PREFIX} ${subject}`.slice(0, 180)
    const body = `${message}\n\n---\nNickname: ${nick}\nFrom: ${window.location.origin}${window.location.pathname}#guestbook`
    const url = `${REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`
    const opened = window.open(url, '_blank', 'noopener,noreferrer')
    if (!opened) window.location.href = url
  }

  // 访问统计 HUD：固定右下角，可折叠并记住偏好；窄屏默认收起，避免挡住正文。
  function initHud() {
    const hud = document.getElementById('siteHud')
    const toggle = document.getElementById('siteHudToggle')
    if (!hud || !toggle) return
    const narrow = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 640px)') : null
    let stored = null
    try { stored = window.localStorage.getItem(STORAGE_HUD) } catch (e) { stored = null }
    const setCollapsed = (collapsed) => {
      hud.classList.toggle('is-collapsed', collapsed)
      toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
    }
    // 没有显式偏好时：窄屏收起，桌面展开。
    setCollapsed(stored === null ? !!(narrow && narrow.matches) : stored === '1')
    toggle.addEventListener('click', () => {
      const next = !hud.classList.contains('is-collapsed')
      setCollapsed(next)
      try { window.localStorage.setItem(STORAGE_HUD, next ? '1' : '0') } catch (e) {}
    })
  }

  // ---- Online presence (self-hosted multi-site Worker) ----
  // 这里只负责 HUD 的「在线人数」；PV / UV / 本页浏览由 Vercount 提供，互不覆盖。
  // 读写分离：GET /api/stats?site=<id> 纯读；POST /api/hit?site=<id> 计数并上报在线（body: { vid }）；
  // heartbeat 驱动 /api/ping?site=<id> 只续在线，不涨 PV / UV。
  // 隐私边界：无 Cookie · 不采集个人信息；vid 是本机 localStorage 里的随机 UUID，入 KV 前由 Worker 哈希。
  // 防污染四道闸：本地预览只读不写、预渲染快照不计数、无头浏览器不计数、
  // 同标签页会话只 hit 一次（其余走 60s 缓存）；POST 失败退化为一次纯 GET，都失败就显示 —，绝不编数字。
  function isLocalPreview() {
    const host = window.location.hostname || ''
    return window.location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1' || host === '[::1]'
  }

  function canCountHit() {
    if (isLocalPreview()) return false
    if (typeof document !== 'undefined' && document.prerendering) return false
    if (typeof navigator !== 'undefined' && navigator.webdriver) return false
    return true
  }

  function visitorId() {
    try {
      const saved = window.localStorage.getItem(TELEMETRY_VID_KEY)
      if (saved && /^[A-Za-z0-9-]{8,64}$/.test(saved)) return saved
    } catch (_err) {
      /* 隐私模式禁用存储时继续生成临时 id */
    }
    let vid = ''
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') vid = window.crypto.randomUUID()
    } catch (_err) {
      /* 回落到随机段 */
    }
    if (!vid) {
      const rnd = () => Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0')
      vid = `${rnd()}-${rnd()}-${rnd()}-${rnd()}`
    }
    try { window.localStorage.setItem(TELEMETRY_VID_KEY, vid) } catch (_err) {}
    return vid
  }

  async function fetchWithTimeout(url, opts, ms) {
    if (typeof fetch !== 'function') return null
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null
    const timer = ctrl ? window.setTimeout(() => ctrl.abort(), ms) : 0
    try {
      return await fetch(url, Object.assign({}, opts || {}, ctrl ? { signal: ctrl.signal } : {}))
    } catch (_err) {
      return null
    } finally {
      if (timer) window.clearTimeout(timer)
    }
  }

  async function fetchStats(hit) {
    const opts = hit
      ? {
          method: 'POST',
          mode: 'cors',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vid: visitorId() }),
        }
      : { method: 'GET', mode: 'cors' }
    const r = await fetchWithTimeout(
      `${TELEMETRY_API}${hit ? '/api/hit' : '/api/stats'}?site=${encodeURIComponent(TELEMETRY_SITE)}`,
      opts,
      TELEMETRY_TIMEOUT_MS,
    )
    if (!r || !r.ok) return null
    let j = null
    try { j = await r.json() } catch (_err) { return null }
    // 逐项校验：HTTP 成功、业务 ok===true、回包站点就是我们请求的那个（防止白名单配错串账）
    if (!j || j.ok !== true) return null
    if (j.site !== TELEMETRY_SITE) return null
    return j
  }

  function readTelemetryCache() {
    try {
      const raw = window.sessionStorage.getItem(TELEMETRY_SNAP_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (!parsed || !parsed.t || Date.now() - parsed.t > TELEMETRY_CACHE_TTL_MS) return null
      return parsed.snap || null
    } catch (_err) {
      return null
    }
  }

  function writeTelemetryCache(snap) {
    try {
      window.sessionStorage.setItem(TELEMETRY_SNAP_KEY, JSON.stringify({ t: Date.now(), snap }))
    } catch (_err) {
      /* 缓存失败不影响读数 */
    }
  }

  // 在线心跳：快照回报 heartbeat（秒）才启用；只续在线，不涨 PV / UV。老 Worker 不回该字段则跳过。
  function startHeartbeat(snap) {
    const seconds = snap && typeof snap.heartbeat === 'number' && snap.heartbeat >= 15 && snap.heartbeat <= 300 ? snap.heartbeat : 0
    if (!seconds || !canCountHit() || telemetryHeartbeatTimer) return
    const ping = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void fetchWithTimeout(
        `${TELEMETRY_API}/api/ping?site=${encodeURIComponent(TELEMETRY_SITE)}`,
        { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vid: visitorId() }) },
        TELEMETRY_TIMEOUT_MS,
      )
    }
    telemetryHeartbeatTimer = window.setInterval(ping, seconds * 1000)
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') ping()
      })
    }
  }

  function fmtHudNum(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
    return value.toLocaleString(state.lang === 'zh' ? 'zh-CN' : 'en-US')
  }

  // 两套统计各自独立降级：Vercount 负责 PV / UV / 本页，Worker 只提供在线人数；
  // 只有两边都失败时才把 HUD 标成不可用，避免一边挂掉牵连另一边。
  function syncHudDegraded() {
    const degraded = vercountFailed && workerFailed
    const hud = document.getElementById('siteHud')
    const statusEl = document.getElementById('pulseStatus')
    if (hud) hud.classList.toggle('is-unavailable', degraded)
    if (statusEl) statusEl.classList.toggle('is-unavailable', degraded)
  }

  // 只渲染在线人数（Worker 快照），绝不覆盖 Vercount 的 PV / UV / 本页数字。
  function paintTelemetry(snap, status) {
    const hud = document.getElementById('siteHud')
    if (!hud) return
    const onlineEl = document.getElementById('hud-telemetry-online')
    const todayEl = document.getElementById('hud-telemetry-today')
    const state = status || 'offline'
    if (!snap) {
      if (onlineEl) onlineEl.textContent = '—'
      if (todayEl) todayEl.textContent = '—'
      hud.dataset.state = state
      hud.dataset.online = 'idle'
      workerFailed = state === 'offline'
      syncHudDegraded()
      return
    }
    const onlineVal = typeof snap.online === 'number' && Number.isFinite(snap.online) ? snap.online : null
    const todayVal = typeof snap.todayUv === 'number' && Number.isFinite(snap.todayUv) ? snap.todayUv : null
    if (onlineEl) onlineEl.textContent = snap.onlineCapped === true ? '1000+' : fmtHudNum(onlineVal)
    if (todayEl) todayEl.textContent = fmtHudNum(todayVal)
    hud.dataset.state = 'ready'
    // 0 人在线时指示灯置灰停动画；没人就不该显得「正在热闹」
    hud.dataset.online = onlineVal !== null && onlineVal > 0 ? 'live' : 'idle'
    workerFailed = false
    syncHudDegraded()
  }

  // Vercount 累计计数：直接请求 Vercount 官方计数 API（与 vercount.one/js 脚本同源同口径），
  // 避免第三方脚本 CDN 慢/超时导致的长时间空白；沿用其 cookie（vercount_uv_<host>）与
  // localStorage 缓存键（visitorCountData）。本地预览不计数，失败退化为缓存，再无则保持 —。
  function vercountUvCookie() {
    return `vercount_uv_${(window.location.host || 'unknown-host').replace(/[^a-zA-Z0-9_-]/g, '_')}`
  }

  function readVercountCache() {
    try {
      const d = JSON.parse(window.localStorage.getItem('visitorCountData') || 'null')
      if (d && ['site_pv', 'site_uv', 'page_pv'].every((k) => typeof d[k] === 'number' && Number.isFinite(d[k]))) return d
    } catch (_err) {
      /* 缓存不可用就重新请求 */
    }
    return null
  }

  function paintVercount(d) {
    const map = {
      vercount_value_site_pv: d.site_pv,
      vercount_value_site_uv: d.site_uv,
      vercount_value_page_pv: d.page_pv,
    }
    for (const [id, value] of Object.entries(map)) {
      const el = document.getElementById(id)
      if (el) el.textContent = String(value)
    }
    vercountFailed = false
    syncHudDegraded()
  }

  async function fetchVercount() {
    const cookie = vercountUvCookie()
    const isNewUv = !document.cookie.split('; ').some((c) => c.startsWith(`${cookie}=`))
    try { document.cookie = `${cookie}=1; path=/; max-age=31536000; samesite=lax` } catch (_err) {}
    const r = await fetchWithTimeout(
      VERCOUNT_API,
      { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: window.location.href, isNewUv }) },
      TELEMETRY_TIMEOUT_MS,
    )
    if (!r || !r.ok) return null
    let j = null
    try { j = await r.json() } catch (_err) { return null }
    const d = j && (j.data || j)
    if (!d || typeof d.site_pv !== 'number' || typeof d.site_uv !== 'number' || typeof d.page_pv !== 'number') return null
    try { window.localStorage.setItem('visitorCountData', JSON.stringify(d)) } catch (_err) {}
    return d
  }

  function initPulse() {
    const unavailable = () => {
      VERCOUNT_IDS.forEach((id) => {
        const el = document.getElementById(id)
        if (el && !/^\d/.test(String(el.textContent || '').trim())) el.textContent = '—'
      })
      vercountFailed = true
      syncHudDegraded()
    }
    if (isLocalPreview()) { unavailable(); return }
    void Promise.resolve(fetchVercount()).then((d) => {
      if (d) paintVercount(d)
      else {
        const cached = readVercountCache()
        if (cached) paintVercount(cached)
        else unavailable()
      }
    }).catch(() => {
      const cached = readVercountCache()
      if (cached) paintVercount(cached)
      else unavailable()
    })
  }

  // GitHub Star 数：与访问统计互不依赖，各自失败只影响自己那一格（显示 —）。
  // 主源用 shields 公开 JSON（CDN 缓存、无 IP 级限流），拿不到再回退 GitHub API 取权威值。
  function parseStarCount(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return raw
    const s = String(raw == null ? '' : raw).trim().replace(/,/g, '')
    const m = /^(\d+(?:\.\d+)?)([kKmM]?)$/.exec(s)
    if (!m) return null
    const unit = m[2].toLowerCase()
    const mult = unit === 'k' ? 1e3 : unit === 'm' ? 1e6 : 1
    const n = Math.round(Number(m[1]) * mult)
    return Number.isFinite(n) ? n : null
  }

  async function fetchStars() {
    try {
      const cached = JSON.parse(window.localStorage.getItem(TELEMETRY_STARS_KEY) || 'null')
      if (cached && typeof cached.n === 'number' && Date.now() - cached.t < TELEMETRY_STARS_TTL_MS) return cached.n
    } catch (_err) {
      /* 读不到缓存就重新拉 */
    }
    const slug = REPO_URL.replace('https://github.com/', '')
    const sources = [
      { url: `https://img.shields.io/github/stars/${slug}.json`, pick: (j) => j && j.value },
      { url: `https://api.github.com/repos/${slug}`, pick: (j) => j && j.stargazers_count },
    ]
    for (const source of sources) {
      const r = await fetchWithTimeout(source.url, { method: 'GET', mode: 'cors' }, TELEMETRY_TIMEOUT_MS)
      if (!r || !r.ok) continue
      let j = null
      try { j = await r.json() } catch (_err) { continue }
      const n = parseStarCount(source.pick(j))
      if (n === null) continue
      try { window.localStorage.setItem(TELEMETRY_STARS_KEY, JSON.stringify({ t: Date.now(), n })) } catch (_err) {}
      return n
    }
    return null
  }

  // Star 数同时渲染到顶部 Star 按钮、Hero 主按钮、社区号召条、页脚与 HUD；拿不到真实值统一显示 —。
  function paintStars(n) {
    const ok = typeof n === 'number' && Number.isFinite(n)
    const text = ok ? n.toLocaleString(state.lang === 'zh' ? 'zh-CN' : 'en-US') : '—'
    document.querySelectorAll('[data-star-count]').forEach((el) => { el.textContent = text })
  }

  async function initTelemetry() {
    // Star 数与访问统计互不依赖：先占位 —，拿到真实值再填；失败保持 —，绝不写死或编造数字。
    document.querySelectorAll('[data-star-count]').forEach((el) => { el.textContent = '—' })
    void Promise.resolve(fetchStars()).then(paintStars).catch(() => paintStars(null))
    const hud = document.getElementById('siteHud')
    if (!hud) return
    paintTelemetry(null, 'loading')
    const readonlyEl = document.getElementById('hudReadonly')
    if (readonlyEl) readonlyEl.hidden = !isLocalPreview()

    const cachedSnap = readTelemetryCache()
    if (cachedSnap) {
      paintTelemetry(cachedSnap, 'ready')
      startHeartbeat(cachedSnap)
      return
    }
    let hitDone = false
    try { hitDone = Boolean(window.sessionStorage.getItem(TELEMETRY_HIT_KEY)) } catch (_err) { hitDone = false }
    let snap = null
    if (!hitDone && canCountHit()) {
      // 同一标签页会话只 hit 一次：先占位再请求，避免并发重复计数
      try { window.sessionStorage.setItem(TELEMETRY_HIT_KEY, '1') } catch (_err) {}
      snap = await fetchStats(true)
      // POST 失败（网络 / 跨域 / 5xx）退化为一次纯 GET，绝不重复计数
      if (!snap) snap = await fetchStats(false)
    } else {
      snap = await fetchStats(false)
    }
    if (!snap) {
      paintTelemetry(null, 'offline')
      return
    }
    writeTelemetryCache(snap)
    paintTelemetry(snap, 'ready')
    startHeartbeat(snap)
  }

  // ---- Sponsors (single source: docs/partners.js) ----
  // 赞助内容统一从这里渲染：横幅轮播 + 赞助页卡片 + 合规披露。
  let partnerTimer = null
  let partnerIndex = 0
  let masterSponsorsPayload = null

  function partnerData() {
    const data = window.DSH_PARTNERS
    if (!data || !Array.isArray(data.items)) return { disclosure: {}, items: [] }
    return data
  }

  function partnerItems() {
    const localItems = partnerData().items.filter((item) => item && item.url && item[state.lang])
    const mdc = window.MapleDataClient || null
    const src = masterSponsorsPayload || (mdc ? mdc.getFallback('sponsors') : null)
    const commercial = mdc && src ? mdc.getCommercialSponsors(src) : []
    if (!commercial.length) return localItems

    return commercial.map((m) => {
      const host = String(m.displayUrl || '').toLowerCase()
      const localMatch = localItems.find((li) =>
        String(li.id || '').toLowerCase() === String(m.id || '').toLowerCase() ||
        (host && String(li.url || '').toLowerCase().includes(host)) ||
        (/opendesign/i.test(String(m.id || m.name || '')) && /opendesign/i.test(String(li.id || '')))
      )
      if (localMatch) {
        return {
          ...localMatch,
          url: m.url || localMatch.url,
          mark: m.mark || localMatch.mark,
        }
      }
      return {
        id: m.id,
        badge: { zh: m.badge || '赞助商', en: m.badgeEn || 'SPONSOR' },
        mark: m.mark || String(m.name || 'SP').slice(0, 2).toUpperCase(),
        url: m.url,
        zh: {
          name: m.name,
          tagline: m.tagline || m.bannerText || '',
          short: m.bannerText || m.tagline || '',
          why: [
            m.tagline || m.bannerText || '精选生态合作伙伴。',
            '生态合作伙伴展示不影响开源协议与代码行为。',
          ],
          cta: (m.ctaLabel || '立即体验') + ' ↗',
          tags: [m.displayUrl || '生态伙伴'],
        },
        en: {
          name: m.nameEn || m.name,
          tagline: m.taglineEn || m.bannerTextEn || m.tagline || '',
          short: m.bannerTextEn || m.taglineEn || m.bannerText || '',
          why: [
            m.taglineEn || m.bannerTextEn || m.tagline || 'Selected ecosystem partner.',
            'Ecosystem partner placements never change code or license.',
          ],
          cta: (m.ctaLabelEn || 'Try Now') + ' ↗',
          tags: [m.displayUrl || 'Partner'],
        },
      }
    })
  }

  function partnerRailSlides() {
    const mdc = window.MapleDataClient || null
    const src = masterSponsorsPayload || (mdc ? mdc.getFallback('sponsors') : null)
    if (mdc && src) {
      return mdc.buildSubsiteRailSlides(src, {
        siteId: 'dsh-plugin-pack',
        siteName: 'DSH Plugin Pack',
        lang: state.lang === 'zh' ? 'zh' : 'en',
        aboutGuide: {
          href: '#community',
          name: 'DSH Plugin Pack · 社区与关于',
          nameEn: 'DSH Plugin Pack · Community',
          copy: '加入微信技术交流群与知识星球，查看 6 款零依赖插件与文档路线图',
          copyEn: 'Join WeChat group, Knowledge Planet & explore DSH plugin docs',
          cta: '关于与社区',
          ctaEn: 'Community',
        },
        sponsorGuide: {
          href: '#sponsor',
          name: '品牌与生态合作',
          nameEn: 'Brand & Partner Slot',
          copy: '面向优质 AI 与开发者产品开放品牌合作席位，欢迎联系作者对接',
          copyEn: 'Brand & partner placements open for AI & developer products',
          cta: '合作说明',
          ctaEn: 'Partners',
        },
      })
    }
    return partnerItems().map((item) => {
      const loc = item[state.lang]
      return {
        id: item.id,
        kind: 'partner',
        sponsored: true,
        external: true,
        mark: item.mark || '★',
        badge: partnerBadge(item),
        name: loc.name,
        copy: loc.short || loc.tagline || '',
        cta: loc.cta || '',
        href: item.url,
      }
    })
  }

  function partnerBadge(item) {
    if (!item.badge) return ''
    return item.badge[state.lang] || item.badge.en || ''
  }

  function computePartnerDotWindow(active, total) {
    const mdc = window.MapleDataClient || null
    if (mdc && typeof mdc.computePaginationWindow === 'function') {
      return mdc.computePaginationWindow(active, total, 5)
    }
    const cap = Math.min(total, 5)
    let start = Math.max(0, active - Math.floor(cap / 2))
    if (start + cap > total) start = Math.max(0, total - cap)
    const indices = []
    for (let k = 0; k < cap; k++) indices.push(start + k)
    return { indices, hasPrevWindow: start > 0, hasNextWindow: start + cap < total }
  }

  function dismissedPartnerIds() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(STORAGE_PARTNER) || '[]')
      return Array.isArray(raw) ? raw : []
    } catch {
      return []
    }
  }

  function dismissPartners() {
    const seen = new Set(dismissedPartnerIds())
    partnerItems().forEach((item) => item.id && seen.add(item.id))
    try { sessionStorage.setItem(STORAGE_PARTNER, JSON.stringify([...seen])) } catch {}
  }

  // 会话级暂关：关闭后本会话隐藏，重新进入网站自动恢复；新增赞助商也会自动重新出现。
  function partnersAllDismissed() {
    const items = partnerItems()
    if (!items.length) return true
    const seen = dismissedPartnerIds()
    return items.every((item) => seen.includes(item.id))
  }

  function partnerSlides() {
    return Array.from(document.querySelectorAll('.partner-slide'))
  }

  function renderPartnerDots() {
    const dots = document.getElementById('partnerDots')
    const slides = partnerSlides()
    if (!dots) return
    if (slides.length < 2) { dots.innerHTML = ''; return }
    const win = computePartnerDotWindow(partnerIndex, slides.length)
    dots.innerHTML = win.indices.map((dotIdx, pos) => {
      const isEdge = (pos === 0 && win.hasPrevWindow) || (pos === win.indices.length - 1 && win.hasNextWindow)
      const label = slides[dotIdx]?.querySelector('.partner-name')?.textContent || ('Slide ' + (dotIdx + 1))
      return `<button type="button" class="partner-dot${dotIdx === partnerIndex ? ' is-active' : ''}${isEdge ? ' is-edge' : ''}" data-partner-dot="${dotIdx}" role="tab" aria-label="${esc(label)}" aria-selected="${dotIdx === partnerIndex}"></button>`
    }).join('')
  }

  function setPartnerIndex(next) {
    const slides = partnerSlides()
    if (!slides.length) return
    partnerIndex = ((next % slides.length) + slides.length) % slides.length
    slides.forEach((el, i) => el.classList.toggle('is-active', i === partnerIndex))
    renderPartnerDots()
  }

  function schedulePartnerRotation() {
    clearInterval(partnerTimer)
    partnerTimer = null
    const count = partnerSlides().length
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const strip = document.getElementById('partnerStrip')
    if (strip) strip.classList.toggle('is-instant', reduced)
    if (count < 2 || document.hidden) return
    partnerTimer = setInterval(() => setPartnerIndex(partnerIndex + 1), 4500)
  }

  function renderPartnerStrip() {
    const strip = document.getElementById('partnerStrip')
    const track = document.getElementById('partnerTrack')
    const dots = document.getElementById('partnerDots')
    if (!strip || !track) return
    if (strip.getAttribute('data-mdc-unified') === '1') {
      clearInterval(partnerTimer)
      partnerTimer = null
      return
    }
    const slides = partnerRailSlides()
    if (!slides.length || partnersAllDismissed()) {
      strip.hidden = true
      track.innerHTML = ''
      if (dots) dots.innerHTML = ''
      clearInterval(partnerTimer)
      partnerTimer = null
      return
    }
    strip.hidden = false
    track.innerHTML = slides.map((item, i) => {
      const extAttr = item.external
        ? (item.sponsored ? ' target="_blank" rel="sponsored noopener"' : ' target="_blank" rel="noopener noreferrer"')
        : ''
      const markCls = item.kind === 'author' ? 'partner-mark is-author' : 'partner-mark'
      return `
        <a class="partner-slide${i === 0 ? ' is-active' : ''}" href="${esc(item.href)}"${extAttr} data-partner-index="${i}">
          <span class="${markCls}" aria-hidden="true">${esc(item.mark || '★')}</span>
          <span class="partner-body">
            <span class="partner-head"><span class="partner-name">${esc(item.name)}</span></span>
            <span class="partner-line">${esc(item.copy || '')}</span>
          </span>
          <span class="partner-cta">${esc(item.cta || '')}</span>
        </a>`
    }).join('')
    partnerIndex = 0
    setPartnerIndex(0)
    schedulePartnerRotation()
  }

  function renderSponsors() {
    const list = document.getElementById('sponsorList')
    const disclosureEl = document.getElementById('sponsorDisclosure')
    const data = partnerData()
    if (disclosureEl) {
      disclosureEl.textContent = (data.disclosure && data.disclosure[state.lang]) || ''
      disclosureEl.hidden = !disclosureEl.textContent
    }
    if (!list) return
    const items = partnerItems()
    list.innerHTML = items.map((item) => {
      const loc = item[state.lang]
      const badge = partnerBadge(item)
      const tags = (loc.tags || []).map((tag) => `<span class="partner-tag">${esc(tag)}</span>`).join('')
      return `
        <article class="partner-card">
          <div class="partner-card-head">
            <span class="partner-mark partner-mark-lg" aria-hidden="true">${esc(item.mark || '★')}</span>
            <div class="partner-card-title">
              ${badge ? `<span class="partner-badge">${esc(badge)}</span>` : ''}
              <h3>${esc(loc.name)}</h3>
              <p class="partner-tagline">${esc(loc.tagline || '')}</p>
            </div>
          </div>
          <ul class="partner-why">
            ${(loc.why || []).map((line) => `<li>${esc(line)}</li>`).join('')}
          </ul>
          <div class="partner-card-foot">
            ${tags ? `<span class="partner-tags">${tags}</span>` : '<span></span>'}
            <a class="btn btn-primary btn-sm" href="${esc(item.url)}" target="_blank" rel="sponsored noopener">${esc(loc.cta || '')}</a>
          </div>
        </article>`
    }).join('')
  }

  function renderPartners() {
    renderPartnerStrip()
    renderSponsors()
  }

  // ---- Global search (Ctrl / ⌘ + K) ----
  // 数据来源两层：页面内已在内存的数据（插件/教程/FAQ/路线图/日志/赞助商/章节）+ 按需加载的文档索引。
  const SEARCH_PER_GROUP = 6
  const SEARCH_TOTAL_MAX = 24
  const SEARCH_GROUP_ORDER = ['docs', 'plugins', 'sections', 'tutorials', 'faq', 'roadmap', 'changelog', 'sponsor']
  const SEARCH_GROUP_LABEL = {
    docs: 'searchGroupDocs',
    plugins: 'searchGroupPlugins',
    sections: 'searchGroupSections',
    tutorials: 'searchGroupTutorials',
    faq: 'searchGroupFaq',
    roadmap: 'searchGroupRoadmap',
    changelog: 'searchGroupChangelog',
    sponsor: 'searchGroupSponsor',
  }
  const SEARCH_SECTION_IDS = ['overview', 'plugins', 'install', 'tutorials', 'docs', 'architecture', 'resources', 'faq', 'roadmap', 'changelog', 'contributing', 'community', 'sponsor', 'guestbook']
  let searchDocsPromise = null
  let searchDocCache = null
  let searchLocalCache = null
  let searchLocalLang = null
  let searchResults = []
  let searchActive = -1
  let searchTimer = null
  let searchLastFocus = null

  function searchNorm(value) {
    return String(value == null ? '' : value).toLowerCase()
  }

  function searchCount(haystack, needle) {
    if (!needle) return 0
    let count = 0
    let at = 0
    while (count < 8) {
      const found = haystack.indexOf(needle, at)
      if (found < 0) break
      count += 1
      at = found + needle.length
    }
    return count
  }

  function searchSectionInfo(id) {
    const el = document.getElementById(id)
    if (!el) return null
    const title = el.querySelector('.section-title') || el.querySelector('h1, h2')
    const desc = el.querySelector('.section-desc')
    return {
      title: title ? title.textContent.trim() : id,
      desc: desc ? desc.textContent.trim() : '',
    }
  }

  function searchBuildLocal() {
    if (searchLocalCache && searchLocalLang === state.lang) return searchLocalCache
    const t = UI[state.lang]
    const out = []
    for (const plugin of PLUGINS) {
      const loc = plugin[state.lang] || plugin.en || {}
      out.push({
        group: 'plugins',
        title: loc.title || plugin.id,
        meta: `${plugin.pkg} · v${plugin.version}`,
        text: [loc.summary || '', ...(loc.highlights || []), loc.configSample || ''].join(' '),
        target: { type: 'plugin', id: plugin.id },
      })
    }
    const guides = window.DSH_GUIDES || {}
    for (const item of guides.tutorials || []) {
      const loc = item[state.lang] || item.en || {}
      out.push({
        group: 'tutorials',
        title: loc.title || item.id,
        meta: t.searchGroupTutorials,
        text: [loc.desc || '', ...(loc.steps || []), ...(loc.commands || [])].join(' '),
        target: { type: 'scroll', id: 'tutorials' },
      })
    }
    for (const item of guides.faq || []) {
      const loc = item[state.lang] || item.en || {}
      out.push({
        group: 'faq',
        title: loc.q || item.id,
        meta: t.searchGroupFaq,
        text: [loc.a || '', ...(loc.points || [])].join(' '),
        target: { type: 'scroll', id: 'faq' },
      })
    }
    const releases = window.DSH_RELEASES || {}
    for (const bucket of ['now', 'next', 'later']) {
      for (const item of (releases.roadmap && releases.roadmap[bucket]) || []) {
        const loc = item[state.lang] || item.en || {}
        out.push({
          group: 'roadmap',
          title: loc.title || item.id,
          meta: t.searchGroupRoadmap,
          text: loc.desc || '',
          target: { type: 'scroll', id: 'roadmap' },
        })
      }
    }
    for (const entry of releases.changelog || []) {
      const loc = entry[state.lang] || entry.en || {}
      out.push({
        group: 'changelog',
        title: `${entry.version} · ${entry.date}`,
        meta: t.searchGroupChangelog,
        text: [loc.tag || '', ...(loc.added || []), ...(loc.changed || []), ...(loc.fixed || [])].join(' '),
        target: { type: 'scroll', id: 'changelog' },
      })
    }
    const partners = window.DSH_PARTNERS
    if (partners && Array.isArray(partners.items)) {
      for (const item of partners.items) {
        const loc = item[state.lang]
        if (!loc) continue
        out.push({
          group: 'sponsor',
          title: loc.name,
          meta: t.searchGroupSponsor,
          text: [loc.tagline || '', loc.short || '', ...(loc.why || []), ...(loc.tags || [])].join(' '),
          target: { type: 'scroll', id: 'sponsor' },
        })
      }
    }
    for (const id of SEARCH_SECTION_IDS) {
      const info = searchSectionInfo(id)
      if (!info) continue
      out.push({
        group: 'sections',
        title: info.title,
        meta: `#${id}`,
        text: info.desc,
        target: { type: 'scroll', id },
      })
    }
    searchLocalCache = out
    searchLocalLang = state.lang
    return out
  }

  function searchBuildDocEntries(index) {
    if (!index || !Array.isArray(index.docs)) return []
    if (searchDocCache && searchDocCache.index === index) return searchDocCache.entries
    const entries = []
    for (const doc of index.docs) {
      for (const chunk of doc.chunks || []) {
        entries.push({
          group: 'docs',
          title: doc.title,
          heading: chunk.h || '',
          meta: chunk.h || doc.source,
          text: chunk.t || '',
          target: { type: 'doc', slug: doc.slug, anchor: chunk.a || '' },
        })
      }
    }
    searchDocCache = { index, entries }
    return entries
  }

  function searchEnsureIndex() {
    if (window.DSH_SEARCH_INDEX) return Promise.resolve(window.DSH_SEARCH_INDEX)
    if (searchDocsPromise) return searchDocsPromise
    const version = (DOCS_MANIFEST && DOCS_MANIFEST.version) || '1'
    searchDocsPromise = new Promise((resolve) => {
      const script = document.createElement('script')
      script.src = `./search-index.js?v=${encodeURIComponent(version)}`
      script.async = true
      script.onload = () => resolve(window.DSH_SEARCH_INDEX || null)
      script.onerror = () => { searchDocsPromise = null; resolve(null) }
      document.head.appendChild(script)
    })
    return searchDocsPromise
  }

  function searchHighlight(text, terms) {
    let out = esc(text == null ? '' : text)
    for (const term of terms) {
      if (!term) continue
      const safe = esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      out = out.replace(new RegExp(safe, 'gi'), (match) => `<mark>${match}</mark>`)
    }
    return out
  }

  function searchSnippet(entry, terms) {
    const text = String(entry.text || '')
    const limit = terms.length ? 160 : 120
    let at = -1
    if (terms.length) {
      const lower = text.toLowerCase()
      for (const term of terms) {
        const found = lower.indexOf(term)
        if (found >= 0 && (at < 0 || found < at)) at = found
      }
    }
    const start = at < 0 ? 0 : Math.max(0, at - 40)
    const end = Math.min(text.length, start + limit)
    return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
  }

  function searchGroupLabel(group) {
    const key = SEARCH_GROUP_LABEL[group]
    return (key && UI[state.lang][key]) || group
  }

  function searchStatusText(text) {
    const el = document.getElementById('searchStatus')
    if (el) el.textContent = text || ''
  }

  function searchItemHtml(hit, index, terms) {
    const entry = hit.entry
    const meta = entry.group === 'docs' ? (entry.heading || entry.meta || '') : (entry.meta || '')
    const snippet = searchSnippet(entry, terms)
    return `<button type="button" class="search-item" role="option" id="search-opt-${index}" data-search-index="${index}" aria-selected="false">
      <span class="search-item-head">
        <span class="search-item-title">${searchHighlight(entry.title, terms)}</span>
        ${meta ? `<span class="search-item-meta">${searchHighlight(meta, terms)}</span>` : ''}
      </span>
      ${snippet ? `<span class="search-item-snippet">${searchHighlight(snippet, terms)}</span>` : ''}
    </button>`
  }

  function searchHighlightActive() {
    const items = Array.prototype.slice.call(document.querySelectorAll('#searchResults .search-item'))
    items.forEach((el, i) => {
      const on = i === searchActive
      el.classList.toggle('is-active', on)
      el.setAttribute('aria-selected', on ? 'true' : 'false')
    })
    const input = document.getElementById('searchInput')
    if (input) {
      if (searchActive >= 0 && items[searchActive]) input.setAttribute('aria-activedescendant', items[searchActive].id)
      else input.removeAttribute('aria-activedescendant')
    }
    if (searchActive >= 0 && items[searchActive]) items[searchActive].scrollIntoView({ block: 'nearest' })
  }

  function searchRenderQuick() {
    const t = UI[state.lang]
    const box = document.getElementById('searchResults')
    if (!box) return
    const ids = ['plugins', 'install', 'tutorials', 'docs', 'faq', 'sponsor']
    searchResults = []
    for (const id of ids) {
      const info = searchSectionInfo(id)
      if (!info) continue
      searchResults.push({
        entry: { group: 'sections', title: info.title, meta: `#${id}`, text: info.desc, target: { type: 'scroll', id } },
        score: 0,
        terms: [],
      })
    }
    box.innerHTML = `<div class="search-group"><div class="search-group-title mono">${esc(t.searchQuickTitle)}</div>${searchResults.map((hit, i) => searchItemHtml(hit, i, [])).join('')}</div>`
    searchActive = -1
    searchHighlightActive()
  }

  function searchRenderResults(terms) {
    const t = UI[state.lang]
    const box = document.getElementById('searchResults')
    if (!box) return
    if (!searchResults.length) {
      box.innerHTML = `<p class="search-empty">${esc(t.searchNoResult)}</p>`
      searchStatusText('')
      return
    }
    const groups = new Map()
    searchResults.forEach((hit, index) => {
      const group = hit.entry.group
      if (!groups.has(group)) groups.set(group, [])
      groups.get(group).push({ hit, index })
    })
    const html = []
    // Map 保留插入顺序 = searchResults 顺序，DOM 下标与 data-search-index 始终一致。
    for (const [group, list] of groups) {
      html.push(`<div class="search-group"><div class="search-group-title mono">${esc(searchGroupLabel(group))}</div>${list.map(({ hit, index }) => searchItemHtml(hit, index, terms)).join('')}</div>`)
    }
    box.innerHTML = html.join('')
    searchActive = -1
    searchHighlightActive()
    searchStatusText(t.searchResultCount.replace('{n}', String(searchResults.length)))
  }

  function searchRun(query) {
    const terms = searchNorm(query).split(/\s+/).filter(Boolean).slice(0, 6)
    if (!terms.length) { searchRenderQuick(); searchStatusText(''); return }
    const entries = searchBuildLocal().concat(searchBuildDocEntries(window.DSH_SEARCH_INDEX))
    const scored = []
    for (const entry of entries) {
      const title = searchNorm(entry.title)
      const heading = searchNorm(entry.heading)
      const text = searchNorm(entry.text)
      let score = 0
      let matchedAll = true
      for (const term of terms) {
        const inTitle = title.indexOf(term) >= 0
        const inHeading = heading.indexOf(term) >= 0
        const hits = searchCount(text, term)
        if (!inTitle && !inHeading && !hits) { matchedAll = false; break }
        score += (inTitle ? 14 : 0) + (inHeading ? 9 : 0) + Math.min(hits, 5) * 2
      }
      if (!matchedAll || !score) continue
      scored.push({ entry, score, terms })
    }
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return SEARCH_GROUP_ORDER.indexOf(a.entry.group) - SEARCH_GROUP_ORDER.indexOf(b.entry.group)
    })
    const perGroup = new Map()
    const perDoc = new Map()
    const picked = []
    for (const hit of scored) {
      const group = hit.entry.group
      const used = perGroup.get(group) || 0
      if (used >= SEARCH_PER_GROUP) continue
      if (group === 'docs') {
        const slug = hit.entry.target.slug
        const docUsed = perDoc.get(slug) || 0
        if (docUsed >= 2) continue
        perDoc.set(slug, docUsed + 1)
      }
      perGroup.set(group, used + 1)
      picked.push(hit)
      if (picked.length >= SEARCH_TOTAL_MAX) break
    }
    // 分组顺序按该组最高分排：最相关的一类排在最前，组内保持分数顺序。
    // 这样输入插件名时不会被 6 条文档结果压到折叠线以下；同分时退回固定顺序，保证可预测。
    const bestScore = new Map()
    for (const hit of picked) bestScore.set(hit.entry.group, Math.max(bestScore.get(hit.entry.group) || 0, hit.score))
    picked.sort((a, b) => {
      const ga = a.entry.group
      const gb = b.entry.group
      if (ga === gb) return 0
      const diff = (bestScore.get(gb) || 0) - (bestScore.get(ga) || 0)
      if (diff) return diff
      return SEARCH_GROUP_ORDER.indexOf(ga) - SEARCH_GROUP_ORDER.indexOf(gb)
    })
    searchResults = picked
    searchRenderResults(terms)
  }

  function searchDebounced() {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      const input = document.getElementById('searchInput')
      searchRun(input ? input.value : '')
    }, 90)
  }

  function searchActivate(index) {
    const hit = searchResults[index]
    if (!hit) return
    const target = hit.entry.target
    searchClose()
    if (!target) return
    if (target.type === 'doc') {
      openDoc(target.slug, { anchor: target.anchor })
      return
    }
    if (target.type === 'plugin') {
      openDrawer(target.id)
      return
    }
    if (target.type === 'scroll') {
      const el = document.getElementById(target.id)
      if (!el) return
      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
      if (window.history && typeof window.history.replaceState === 'function') window.history.replaceState(null, '', `#${target.id}`)
    }
  }

  function searchOpenPanel() {
    const modal = document.getElementById('searchModal')
    const input = document.getElementById('searchInput')
    if (!modal || !input) return
    searchLastFocus = document.activeElement
    modal.classList.add('is-open')
    modal.setAttribute('aria-hidden', 'false')
    document.body.classList.add('modal-open')
    input.value = ''
    searchRenderQuick()
    searchStatusText(UI[state.lang].searchLoading)
    window.setTimeout(() => { try { input.focus() } catch (e) {} }, 30)
    searchEnsureIndex().then((index) => {
      const live = document.getElementById('searchModal')
      if (!live || !live.classList.contains('is-open')) return
      if (!index) { searchStatusText(UI[state.lang].searchIndexFailed); return }
      const value = input.value || ''
      if (value.trim()) searchRun(value)
      else searchStatusText('')
    })
  }

  function searchClose() {
    const modal = document.getElementById('searchModal')
    if (!modal || !modal.classList.contains('is-open')) return
    modal.classList.remove('is-open')
    modal.setAttribute('aria-hidden', 'true')
    document.body.classList.remove('modal-open')
    searchActive = -1
    if (searchLastFocus && typeof searchLastFocus.focus === 'function') {
      try { searchLastFocus.focus() } catch (e) {}
    }
  }

  function searchRefreshIfOpen() {
    const modal = document.getElementById('searchModal')
    if (!modal || !modal.classList.contains('is-open')) return
    searchLocalCache = null
    searchDocCache = null
    const input = document.getElementById('searchInput')
    const value = input ? input.value : ''
    if (value.trim()) searchRun(value)
    else searchRenderQuick()
  }

  // ---- Navigation: 桌面「更多」二级菜单 + 窄屏/内容溢出汉堡面板 ----
  let navEscapeHandler = null
  let navOverflowSync = null

  function initNav() {
    const header = document.querySelector('.site-header')
    const nav = document.getElementById('navLinks')
    const navBtn = document.getElementById('navToggle')
    const moreBtn = document.getElementById('navMoreBtn')
    const moreMenu = document.getElementById('navMoreMenu')
    if (!header || !nav || !navBtn || !moreBtn || !moreMenu) return null

    const compactQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 1120px)') : null
    const isCompact = () =>
      (compactQuery ? compactQuery.matches : window.innerWidth <= 1120) ||
      header.classList.contains('is-nav-compact')
    const menuLinks = () => Array.prototype.slice.call(moreMenu.querySelectorAll('a'))

    const setMore = (open, focusFirst) => {
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
      moreMenu.hidden = !open
      if (open && focusFirst) {
        const first = menuLinks()[0]
        if (first) { try { first.focus() } catch (e) {} }
      }
    }
    const setNav = (open) => {
      nav.classList.toggle('is-open', open)
      navBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
      if (!open) setMore(false)
    }
    const isNavOpen = () => nav.classList.contains('is-open')
    const isMoreOpen = () => moreBtn.getAttribute('aria-expanded') === 'true'

    const syncNavOverflow = () => {
      if (compactQuery ? compactQuery.matches : window.innerWidth <= 1120) {
        header.classList.remove('is-nav-compact')
        return
      }
      const wasOpen = isNavOpen()
      header.classList.remove('is-nav-compact')
      if (wasOpen) nav.classList.remove('is-open')
      const overflows = nav.scrollWidth > nav.clientWidth + 1
      header.classList.toggle('is-nav-compact', overflows)
      if (!overflows) setNav(false)
      else if (wasOpen) setNav(true)
    }
    navOverflowSync = syncNavOverflow

    navBtn.addEventListener('click', () => setNav(!isNavOpen()))
    moreBtn.addEventListener('click', () => setMore(!isMoreOpen(), false))
    moreBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMore(true, true) }
    })
    moreMenu.addEventListener('keydown', (e) => {
      const links = menuLinks()
      const at = links.indexOf(document.activeElement)
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const step = e.key === 'ArrowDown' ? 1 : -1
        const next = at < 0 ? 0 : (at + step + links.length) % links.length
        links[next].focus()
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault()
        const target = e.key === 'Home' ? links[0] : links[links.length - 1]
        if (target) target.focus()
      }
    })
    moreMenu.addEventListener('click', (e) => { if (e.target.closest('a')) setMore(false) })
    nav.addEventListener('click', (e) => {
      if (e.target.closest('a') && isCompact()) setNav(false)
    })
    // 点「更多」与页头之外的地方收起；Esc 由统一的键盘处理入口负责（避免顺手关掉阅读器 / 抽屉）。
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.nav-more')) setMore(false)
      if (!e.target.closest('.site-header')) setNav(false)
    })
    if (compactQuery && typeof compactQuery.addEventListener === 'function') {
      compactQuery.addEventListener('change', () => { setMore(false); setNav(false); syncNavOverflow() })
    }
    // 视口变化只收拾窄屏面板：桌面「更多」不因 resize 自动收起，
    // 免得拖动窗口 / 开合 DevTools 打断正在点的下拉菜单。
    window.addEventListener('resize', () => {
      syncNavOverflow()
      if (!isCompact() && isNavOpen()) setNav(false)
    })
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(syncNavOverflow)
    }
    syncNavOverflow()

    return () => {
      if (!isNavOpen() && !isMoreOpen()) return false
      const restore = isNavOpen() ? navBtn : moreBtn
      setMore(false)
      setNav(false)
      try { restore.focus() } catch (e) {}
      return true
    }
  }

  function renderAll() {
    renderStaticCopy()
    renderVersion()
    renderPlugins()
    renderInstallBuilder()
    renderPillarsAndSteps()
    renderTutorials()
    renderFaq()
    renderRoadmap()
    renderChangelog()
    renderDocsGrid()
    renderPartners()
    searchRefreshIfOpen()
    if (state.docOpen && DOC_PAGES[state.docOpen]) renderDocBody(state.docOpen)
    if (state.activePluginId) openDrawer(state.activePluginId)
    if (typeof navOverflowSync === 'function') navOverflowSync()
  }

  function init() {
    // 导航：桌面二级菜单 + 窄屏汉堡面板（Esc 由统一键盘入口回收）。
    navEscapeHandler = initNav()

    // 赞助商横幅：可关闭并记忆（localStorage），悬停/聚焦暂停轮播，圆点可点。
    const partnerStrip = document.getElementById('partnerStrip')
    const partnerCloseBtn = document.getElementById('partnerClose')
    if (partnerCloseBtn && partnerStrip) {
      partnerCloseBtn.addEventListener('click', () => {
        dismissPartners()
        partnerStrip.classList.add('is-closing')
        const finish = () => {
          partnerStrip.hidden = true
          partnerStrip.classList.remove('is-closing')
        }
        const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        if (reduced) finish()
        else setTimeout(finish, 220)
      })
    }
    if (partnerStrip) {
      const pause = () => { clearInterval(partnerTimer); partnerTimer = null }
      partnerStrip.addEventListener('mouseenter', pause)
      partnerStrip.addEventListener('focusin', pause)
      partnerStrip.addEventListener('mouseleave', schedulePartnerRotation)
      partnerStrip.addEventListener('focusout', schedulePartnerRotation)
      document.addEventListener('visibilitychange', () => (document.hidden ? pause() : schedulePartnerRotation()))
      const prevBtn = document.getElementById('partnerPrev')
      const nextBtn = document.getElementById('partnerNext')
      if (prevBtn) prevBtn.addEventListener('click', () => { setPartnerIndex(partnerIndex - 1); schedulePartnerRotation() })
      if (nextBtn) nextBtn.addEventListener('click', () => { setPartnerIndex(partnerIndex + 1); schedulePartnerRotation() })
      partnerStrip.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); setPartnerIndex(partnerIndex - 1); schedulePartnerRotation() }
        else if (e.key === 'ArrowRight') { e.preventDefault(); setPartnerIndex(partnerIndex + 1); schedulePartnerRotation() }
      })
      let stripTouchX = null
      partnerStrip.addEventListener('touchstart', (e) => { stripTouchX = e.touches && e.touches[0] ? e.touches[0].clientX : null }, { passive: true })
      partnerStrip.addEventListener('touchend', (e) => {
        if (stripTouchX == null) return
        const dx = (e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : stripTouchX) - stripTouchX
        stripTouchX = null
        if (Math.abs(dx) >= 36) { setPartnerIndex(partnerIndex + (dx < 0 ? 1 : -1)); schedulePartnerRotation() }
      }, { passive: true })
      partnerStrip.addEventListener('click', (e) => {
        const dot = e.target.closest('[data-partner-dot]')
        if (!dot) return
        const next = Number(dot.getAttribute('data-partner-dot'))
        if (Number.isFinite(next)) {
          setPartnerIndex(next)
          schedulePartnerRotation()
        }
      })
    }

    if (window.MapleDataClient) {
      const onMasterSponsors = (res) => {
        if (!res || !res.data) return
        masterSponsorsPayload = res.data
        renderPartners()
      }
      window.MapleDataClient.loadSponsors(onMasterSponsors).then((r) => {
        if (r && r.source !== 'fallback') onMasterSponsors(r)
      })
    }

    // 快速上到顶 / 快速下到底：固定悬浮按钮；到达边界弱化，尊重减动效偏好。
    const jumpTopBtn = document.getElementById('jumpTop')
    const jumpBottomBtn = document.getElementById('jumpBottom')
    if (jumpTopBtn && jumpBottomBtn) {
      const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const pageBottom = () => Math.max(
        0,
        Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0) - window.innerHeight
      )
      const syncQuickJump = () => {
        const y = window.scrollY || document.documentElement.scrollTop || 0
        jumpTopBtn.classList.toggle('is-at-edge', y <= 2)
        jumpBottomBtn.classList.toggle('is-at-edge', pageBottom() - y <= 2)
      }
      const scrollToEdge = (edge) => {
        const top = edge === 'top' ? 0 : pageBottom()
        window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
        syncQuickJump()
      }
      jumpTopBtn.addEventListener('click', () => scrollToEdge('top'))
      jumpBottomBtn.addEventListener('click', () => scrollToEdge('bottom'))
      let jumpTicking = false
      window.addEventListener('scroll', () => {
        if (jumpTicking) return
        jumpTicking = true
        const run = () => { jumpTicking = false; syncQuickJump() }
        if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(run)
        else window.setTimeout(run, 80)
      }, { passive: true })
      window.addEventListener('resize', syncQuickJump)
      syncQuickJump()
    }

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

    document.querySelectorAll('[data-roadmap-filter]').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.roadmapFilter = pill.getAttribute('data-roadmap-filter') || 'all'
        document.querySelectorAll('[data-roadmap-filter]').forEach((p) => p.classList.toggle('is-active', p === pill))
        renderRoadmap()
      })
    })

    const searchEl = document.getElementById('pluginSearch')
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.search = e.target.value || ''
        renderPlugins()
      })
    }

    // 全站搜索：按钮 / Ctrl+⌘K 唤起，↑↓ 选择，Enter 跳转，Esc 关闭。
    const searchOpenBtn = document.getElementById('searchOpen')
    if (searchOpenBtn) searchOpenBtn.addEventListener('click', searchOpenPanel)
    const searchModalEl = document.getElementById('searchModal')
    if (searchModalEl) {
      const searchInputEl = document.getElementById('searchInput')
      const searchCloseBtn = document.getElementById('searchClose')
      if (searchCloseBtn) searchCloseBtn.addEventListener('click', searchClose)
      if (searchInputEl) {
        searchInputEl.addEventListener('input', searchDebounced)
      }
      searchModalEl.addEventListener('click', (e) => {
        if (e.target === searchModalEl) { searchClose(); return }
        const hit = e.target.closest('[data-search-index]')
        if (hit) searchActivate(Number(hit.getAttribute('data-search-index')))
      })
      searchModalEl.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (!searchResults.length) return
          e.preventDefault()
          const step = e.key === 'ArrowDown' ? 1 : -1
          const total = searchResults.length
          searchActive = searchActive < 0
            ? (step > 0 ? 0 : total - 1)
            : (searchActive + step + total) % total
          searchHighlightActive()
          return
        }
        if (e.key === 'Enter') {
          e.preventDefault()
          if (searchActive >= 0) searchActivate(searchActive)
          else if (searchResults.length) searchActivate(0)
          return
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          searchClose()
        }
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
        state.selectedPkgs = new Set(['dsh-agent-pack', 'dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd'])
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
    document.addEventListener('click', (e) => {
      const inDocAnchor = e.target.closest('#docReaderBody a[href^="#"]')
      if (inDocAnchor) {
        const href = inDocAnchor.getAttribute('href') || ''
        if (!href.startsWith('#doc/')) {
          e.preventDefault()
          scrollDocAnchor(decodeURIComponent(href.slice(1)))
          return
        }
      }
      const trigger = e.target.closest('[data-open-doc]')
      if (trigger) {
        e.preventDefault()
        openDoc(trigger.getAttribute('data-open-doc'), { anchor: trigger.getAttribute('data-doc-anchor') || undefined })
        return
      }
      const target = e.target.closest('[data-doc-target]')
      if (target) {
        const article = document.getElementById(target.getAttribute('data-doc-target'))
        if (article) article.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    })
    const reader = document.getElementById('docReader')
    if (reader) {
      const close = document.getElementById('docReaderClose')
      if (close) close.addEventListener('click', () => closeDoc())
      reader.addEventListener('click', (e) => { if (e.target === reader) closeDoc() })
    }
    window.addEventListener('hashchange', syncDocFromHash)
    window.addEventListener('popstate', syncDocFromHash)

    const guestForm = document.getElementById('guestForm')
    if (guestForm) guestForm.addEventListener('submit', publishGuest)
    const guestRefresh = document.getElementById('guestRefresh')
    if (guestRefresh) guestRefresh.addEventListener('click', loadGuestbook)

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
        const open = document.getElementById('searchModal')
        e.preventDefault()
        if (open && open.classList.contains('is-open')) {
          const input = document.getElementById('searchInput')
          if (input) input.focus()
        } else {
          searchOpenPanel()
        }
        return
      }
      if (e.key === 'Escape') {
        if (navEscapeHandler && navEscapeHandler()) return
        const searchModalOpen = document.getElementById('searchModal')
        if (searchModalOpen && searchModalOpen.classList.contains('is-open')) { searchClose(); return }
        if (state.docOpen) closeDoc()
        else if (state.activePluginId) closeDrawer()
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
    syncDocFromHash()
    loadGuestbook()
    initHud()
    initPulse()
    initTelemetry()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})()
