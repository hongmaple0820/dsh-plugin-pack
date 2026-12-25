/*
 * Single source of truth for the website tutorials and FAQ.
 * Keep `zh` / `en` key sets and item counts identical; both sections render from this file.
 * Full walkthroughs live in docs/TUTORIALS.md and docs/FAQ.md.
 */
window.DSH_GUIDES = {
  tutorials: [
    {
      id: 'quickstart',
      num: '01',
      anchor: '1-5-分钟单插件上手-single-plugin-in-5-minutes',
      zh: {
        title: '5 分钟单插件上手',
        desc: '免克隆、免 DSH：npx 直接启动 MCP stdio 或打开可视化工作台，共享本地 Daemon。',
        steps: ['确认 Node.js ≥ 22', 'npx 启动任意 dsh-* 插件', 'open 打开工作台', 'status / doctor 查看状态'],
        commands: ['npx -y @hongmaple0820/dsh-remote', 'npx -y @hongmaple0820/dsh-remote open'],
      },
      en: {
        title: 'Single plugin in 5 minutes',
        desc: 'No clone and no DSH needed: launch an MCP stdio server or open the visual Workbench via npx, sharing one local daemon.',
        steps: ['Confirm Node.js ≥ 22', 'npx any dsh-* plugin', 'open the Workbench', 'check status / doctor'],
        commands: ['npx -y @hongmaple0820/dsh-remote', 'npx -y @hongmaple0820/dsh-remote open'],
      },
    },
    {
      id: 'hosts',
      num: '02',
      anchor: '2-一次接入-14-个-agent-宿主-connect-14-agent-hosts',
      zh: {
        title: '一次接入 14 个宿主',
        desc: 'setup 向导勾选宿主、插件包与安装模式；写入前显示计划摘要，原配置自动备份。',
        steps: ['运行 setup 进入向导', '选择宿主 / dsh-pack-all / auto', '确认计划摘要', '预览可用 --dry-run'],
        commands: ['npx -y @hongmaple0820/dsh-agent-pack setup', 'npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --json'],
      },
      en: {
        title: 'Connect 14 hosts at once',
        desc: 'The setup wizard picks hosts, bundle and install mode; a plan summary is shown before writes and existing configs are backed up.',
        steps: ['Run setup', 'Pick hosts / dsh-pack-all / auto', 'Confirm the plan summary', 'Use --dry-run to preview'],
        commands: ['npx -y @hongmaple0820/dsh-agent-pack setup', 'npx -y @hongmaple0820/dsh-agent-pack connect auto --bundle=dsh-pack-all --json'],
      },
    },
    {
      id: 'lifecycle',
      num: '03',
      anchor: '3-插件安装-更新与安全卸载-install-update-safe-uninstall',
      zh: {
        title: '安装、更新与安全卸载',
        desc: '安装支持 npm / 本地目录；更新先展示当前 → 最新版本；卸载默认保留个人数据，清除需二次确认。',
        steps: ['install 选择来源与工具级别', 'update --check-only 先看差异', '确认后更新，失败自动回滚', 'uninstall 默认保留数据'],
        commands: ['npx -y @hongmaple0820/dsh-agent-pack install', 'npx -y @hongmaple0820/dsh-agent-pack update --check-only --json', 'npx -y @hongmaple0820/dsh-agent-pack uninstall-all'],
      },
      en: {
        title: 'Install, update & safe uninstall',
        desc: 'Install from npm or a local directory; updates show current → latest first; uninstall preserves personal data and purging needs a second confirmation.',
        steps: ['install: pick source and tool profile', 'update --check-only to inspect', 'Confirm updates; failures roll back', 'uninstall keeps data by default'],
        commands: ['npx -y @hongmaple0820/dsh-agent-pack install', 'npx -y @hongmaple0820/dsh-agent-pack update --check-only --json', 'npx -y @hongmaple0820/dsh-agent-pack uninstall-all'],
      },
    },
    {
      id: 'doctor',
      num: '04',
      anchor: '4-体检-漂移修复与离线分发-doctor-drift-healing-offline-bundles',
      zh: {
        title: '体检、漂移修复与离线分发',
        desc: 'doctor --fix 覆盖 Node、插件数据目录权限、Daemon 端口占用、宿主配置备份与更新源连通性；platform-status / update-platforms 处理 SHA-256 漂移；pack 模式产出离线整包。',
        steps: ['doctor --fix 自检修复（离线加 --offline）', 'platform-status 看漂移', 'update-platforms 刷新插件包', '按 RELEASE.md 生成离线整包'],
        commands: ['npx -y @hongmaple0820/dsh-agent-pack doctor --fix', 'npx -y @hongmaple0820/dsh-agent-pack platform-status', 'npx -y @hongmaple0820/dsh-agent-pack update-platforms --json'],
      },
      en: {
        title: 'Doctor, drift healing & offline bundles',
        desc: 'doctor --fix covers Node, plugin data permissions, daemon port occupancy, host config backups and update-source reachability; platform-status / update-platforms handle SHA-256 drift; pack mode produces offline bundles.',
        steps: ['doctor --fix self-heals (--offline skips network)', 'platform-status shows drift', 'update-platforms refreshes bundles', 'build offline bundle per RELEASE.md'],
        commands: ['npx -y @hongmaple0820/dsh-agent-pack doctor --fix', 'npx -y @hongmaple0820/dsh-agent-pack platform-status', 'npx -y @hongmaple0820/dsh-agent-pack update-platforms --json'],
      },
    },
  ],
  faq: [
    {
      id: 'license',
      zh: { q: '使用这些插件要付费吗？', a: '不用。发布的 npm 制品、Release 离线包与官网可免费用于任何目的（含商业使用）。只有把源码用于商业目的才需要书面授权；详见 LICENSE。' },
      en: { q: 'Do I need to pay to use these plugins?', a: 'No. Published npm artifacts, Release bundles and the site are free for any purpose, including commercial use. A paid written license is needed only for commercial use of the source code; see LICENSE.' },
    },
    {
      id: 'node',
      zh: { q: 'Node.js 版本有要求吗？', a: '需要 Node.js ≥ 22（内置 node:sqlite、fetch 与 ESM）。用 node -v 检查，或执行 dsh-agent-pack doctor 自动体检。' },
      en: { q: 'Any Node.js version requirement?', a: 'Node.js ≥ 22 is required (built-in node:sqlite, fetch and ESM). Check with node -v, or run dsh-agent-pack doctor.' },
    },
    {
      id: 'no-args',
      zh: { q: '为什么无参数 npx 会弹出菜单？', a: 'TTY 下显示带作者与协议信息的品牌菜单，便于选择启动 / 接入 / 体检 / 更新 / 卸载；脚本与 CI 等非 TTY 环境仍直接启动 Daemon，不提问。' },
      en: { q: 'Why does no-arg npx show a menu?', a: 'TTY shows a branded menu with author and license info for start / connect / doctor / update / uninstall. Non-TTY scripts and CI still start the daemon directly with no prompts.' },
    },
    {
      id: 'mcp-stdio',
      zh: { q: 'MCP stdio 模式为什么没有横幅？', a: 'MCP stdio 的 stdout 是 JSON-RPC 协议通道，额外输出会破坏宿主通信。横幅只在交互 TTY 分支；--json / 非 TTY 保持纯 JSON。' },
      en: { q: 'Why is there no banner in MCP stdio mode?', a: 'stdout is the JSON-RPC channel; extra output would corrupt the protocol. The banner appears only in interactive TTY flows; --json / non-TTY stays pure JSON.' },
    },
    {
      id: 'connect-hosts',
      zh: { q: '如何把 Claude Code 和 WorkBuddy 一起接入？', a: '执行 dsh-agent-pack setup，勾选宿主、选择 dsh-pack-all 与 auto 模式并确认。脚本化命令见教程第 2 节。' },
      en: { q: 'How do I connect Claude Code and WorkBuddy together?', a: 'Run dsh-agent-pack setup, select both hosts, choose dsh-pack-all and auto, then confirm. Scripted commands are in tutorial 2.' },
    },
    {
      id: 'modes',
      zh: { q: 'auto / local / portable 有什么区别？', a: 'auto（默认）在本地克隆中优先用本地目录与 stdio-bridge，否则回退 npx；local 强制本地目录；portable 强制 npx。写入前自动备份原配置。' },
      en: { q: 'What is the difference between auto / local / portable?', a: 'auto (default) prefers local directories and the stdio bridge inside a clone, then falls back to npx; local forces local paths; portable forces npx. Existing configs are backed up before rewrite.' },
    },
    {
      id: 'updates',
      zh: { q: '怎么知道有没有新版本？', a: '交互执行 update 会列出当前 → 最新版本、同步内容与失败回滚策略，确认后更新；脚本用 update --check-only --json。平台漂移用 platform-status / update-platforms。' },
      en: { q: 'How do I check for updates?', a: 'Interactive update lists current → latest, what will be synced and the rollback policy before confirming; scripts use update --check-only --json. Host drift uses platform-status / update-platforms.' },
    },
    {
      id: 'uninstall',
      zh: { q: '卸载会删掉我的数据吗？', a: '不会。默认保留 ~/.dsh-agent-pack/data/ 下的个人记忆与配置，并列出保留路径。清除需交互二次确认，或非 TTY 下显式 --purge-data --yes；--dry-run 只预览。' },
      en: { q: 'Does uninstall delete my data?', a: 'No. ~/.dsh-agent-pack/data/ and personal configs are preserved by default and listed in the summary. Purging needs two confirmations or --purge-data --yes in non-TTY; --dry-run previews only.' },
    },
    {
      id: 'failure',
      zh: { q: '安装或更新失败怎么办？', a: '先看结果总结中的错误项，执行 doctor --fix 修复环境：doctor 检查 Node.js 版本、插件数据目录权限、Daemon 端口占用、宿主配置备份与更新源连通性（离线加 --offline）。更新采用版本隔离安装，挂载失败会自动回滚；仍有问题请带 --json 输出提 Issue。' },
      en: { q: 'What if install or update fails?', a: 'Read the errors in the result summary and run doctor --fix: doctor checks Node.js version, plugin data permissions, daemon port occupancy, host config backups and update-source reachability (--offline when air-gapped). Updates use isolated version slots and roll back on mount failure. If it persists, open an Issue with --json output.' },
    },
    {
      id: 'offline',
      zh: { q: '离线环境能用吗？', a: '可以。按 RELEASE.md 的 pack 模式生成离线整包与 SHA256SUMS.txt，在目标机校验后使用；Daemon 与 Web 工作台内置离线 React 资源。' },
      en: { q: 'Can I use it offline?', a: 'Yes. Use the pack mode in RELEASE.md to produce offline bundles and SHA256SUMS.txt, verify checksums on the target machine. The daemon and Workbench ship local React assets.' },
    },
    {
      id: 'where',
      zh: { q: '官网路线图 / 更新日志 / 教程在哪里？', a: '顶部导航与页脚都有入口：#roadmap、#changelog、#tutorials、#faq；仓库内对应 ROADMAP.md、CHANGELOG.md、TUTORIALS.md 与 FAQ.md。' },
      en: { q: 'Where are the site roadmap / changelog / tutorials?', a: 'All are linked from the nav and footer: #roadmap, #changelog, #tutorials and #faq; repository copies are ROADMAP.md, CHANGELOG.md, TUTORIALS.md and FAQ.md.' },
    },
    {
      id: 'contact',
      zh: { q: '如何反馈问题或申请商业授权？', a: 'Bug 与建议走 GitHub Issue；QQ 群 628043364 仅技术交流。商业源码授权走邮箱 2496155694@qq.com、作者官网或微信 mapleCx330；赞赏与知识星球不是授权通道。' },
      en: { q: 'How do I report issues or request a commercial license?', a: 'Use GitHub Issues for bugs and ideas; QQ group 628043364 is for technical discussion only. Commercial source licensing goes to 2496155694@qq.com, the author website or WeChat mapleCx330; sponsorship is not a license.' },
    },
    {
      id: 'site-entries',
      zh: { q: '官网有两个入口吗？主站打不开怎么办？', a: '有。Cloudflare 主站 https://dsh.hongmaple.top/ 与 GitHub Pages 备用镜像 https://hongmaple0820.github.io/dsh-plugin-pack/ 发布同一套 docs/ 静态资源，内容与功能一致。页脚「站点入口」同时列出两个地址，主站不可达时切到镜像即可；文档中心、教程、FAQ、路线图、更新日志与留言板都能访问。' },
      en: { q: 'Are there two website entries? What if the main site is down?', a: 'Yes. The Cloudflare main site https://dsh.hongmaple.top/ and the GitHub Pages mirror https://hongmaple0820.github.io/dsh-plugin-pack/ serve the same docs/ sources with identical content. The footer "Site entries" row lists both: switch to the mirror if the main site is unreachable. Docs, tutorials, FAQ, roadmap, changelog and guestbook all work on either entry.' },
    },
    {
      id: 'site-features',
      zh: { q: '文档、留言和访问统计在哪里？', a: '官网「文档中心」站内打开 TUTORIALS.md、FAQ、三份 README、7 份插件 README、CHANGELOG.md、ROADMAP.md、LICENSE 等 19 篇原文，插件卡片与各章节按钮也直接站内阅读，支持 #doc/<slug> 深链；留言走 GitHub Issue 预填发布，读取公开 API，加载/空/失败三态齐全；右下角访问统计 HUD 采用混合计数：PV / UV / 本页浏览由 Vercount 提供、在线人数由自建多站点共享计数 Worker（stats.hongmaple.top）提供，另附 GitHub Star，可折叠、失败显示 —、不采集留言内容。' },
      en: { q: 'Where are the docs, guestbook and visit stats?', a: 'The site Docs center opens all 19 source documents in-site — TUTORIALS.md, FAQ, all three READMEs, the 7 plugin READMEs, CHANGELOG.md, ROADMAP.md and LICENSE — and plugin cards plus section buttons open them in-site too, with #doc/<slug> deep links. Messages publish through a prefilled GitHub Issue and read via the public API with loading/empty/failed states. The bottom-right HUD uses hybrid counting: PV / UV / page views from Vercount and online from a self-hosted multi-site counting Worker (stats.hongmaple.top), plus GitHub stars; it is collapsible, shows — on failure and never collects guestbook content.' },
    },
  ],
}
