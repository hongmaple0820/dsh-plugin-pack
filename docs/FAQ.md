# 常见问题 · FAQ

> 中英双语。点开官网 [FAQ 章节](https://dsh.hongmaple.top/#faq)（备用镜像：[GitHub Pages](https://hongmaple0820.github.io/dsh-plugin-pack/#faq)）可折叠阅读；这里保留完整版本便于搜索。
> Bilingual. The website has a collapsible [FAQ section](https://dsh.hongmaple.top/#faq) (mirror: [GitHub Pages](https://hongmaple0820.github.io/dsh-plugin-pack/#faq)); this file keeps the full searchable copy.

**作者 / Author:** 鸿枫 / [hongmaple](https://scale-os.hongmaple.top/) · **官网 / Website:** <https://dsh.hongmaple.top/>（主站）· <https://hongmaple0820.github.io/dsh-plugin-pack/>（备用镜像） · **教程 / Tutorials:** [`TUTORIALS.md`](TUTORIALS.md) · **路线图 / Roadmap:** [`ROADMAP.md`](../ROADMAP.md)

---

### 1. 使用这些插件要付费吗？ / Do I need to pay to use these plugins?

**中文**：不需要。发布的制品（npm 包 `@hongmaple0820/dsh-*`、GitHub Release 离线包、静态官网）可免费用于任何目的，包括企业内部与商业项目。只有把**源码**用于商业目的（fork 改造、再分发、闭源白标、收费托管）才需要书面商业授权。两种情形都要求署名；详见 [`LICENSE`](../LICENSE)。

**English**: No. Published artifacts (the `@hongmaple0820/dsh-*` npm packages, Release bundles and the static site) are free for any purpose, including commercial use. A paid written license is required only for commercial use of the **source code** (forking, redistribution, closed-source rebranding, paid hosting). Attribution is required either way; see [`LICENSE`](../LICENSE).

### 2. Node.js 版本有要求吗？ / Any Node.js version requirement?

**中文**：需要 Node.js ≥ 22（使用内置 `node:sqlite`、`fetch` 与 ESM）。执行 `node -v` 检查；跑 `dsh-agent-pack doctor` 会自动提示。

**English**: Node.js ≥ 22 is required (built-in `node:sqlite`, `fetch` and ESM). Check with `node -v`; `dsh-agent-pack doctor` reports this automatically.

### 3. 为什么 `npx @hongmaple0820/dsh-agent-pack` 无参数时弹出菜单？ / Why does the no-arg npx command show a menu?

**中文**：TTY 下会显示带作者与协议信息的品牌菜单，方便选择启动 / 接入 / 体检 / 更新 / 卸载；脚本、CI、管道等非 TTY 环境仍按旧行为直接启动 Daemon，不会提问。

**English**: In a TTY, a branded menu (with author and license info) lets you pick start / connect / doctor / update / uninstall. In non-TTY environments (scripts, CI, pipes) it keeps the original behavior: start the daemon directly, no prompts.

### 4. MCP stdio 模式为什么看不到横幅？ / Why is there no banner in MCP stdio mode?

**中文**：MCP stdio 的 stdout 是 JSON-RPC 协议通道，任何额外输出都会破坏宿主通信。品牌横幅只在交互命令的 TTY 分支出现；`--json` / 非 TTY 下 stdout 保持纯 JSON。

**English**: stdout is the JSON-RPC channel for MCP stdio; extra output would corrupt the host protocol. The banner appears only in interactive TTY flows; with `--json` or non-TTY, stdout stays pure JSON.

### 5. 如何把 Claude Code 和 WorkBuddy 一起接入？ / How do I connect Claude Code and WorkBuddy together?

**中文**：运行 `npx -y @hongmaple0820/dsh-agent-pack setup`，勾选这两个宿主、选择 `dsh-pack-all` 与 `auto` 模式，确认即可。脚本化写法见 [`TUTORIALS.md`](TUTORIALS.md) 第 2 节。

**English**: Run `npx -y @hongmaple0820/dsh-agent-pack setup`, select both hosts, choose `dsh-pack-all` and `auto`, then confirm. The scripted form is in [`TUTORIALS.md`](TUTORIALS.md) section 2.

### 6. `auto` / `local` / `portable` 安装模式有什么区别？ / What is the difference between auto / local / portable?

**中文**：`auto`（默认）在本地克隆仓库中优先用本地目录与本地 stdio-bridge，否则回退 `npx`；`local` 强制本地目录；`portable` 强制 `npx` 便携配置。原配置写入前会自动备份。

**English**: `auto` (default) prefers local directories and the local stdio bridge inside a clone, falling back to `npx`; `local` forces local directories; `portable` forces `npx`. Existing configs are backed up before being rewritten.

### 7. 怎么知道有没有新版本？ / How do I check for updates?

**中文**：交互执行 `dsh-agent-pack update`，会列出 `当前版本 → 最新版本` 并说明同步内容与失败回滚策略，确认后才更新；脚本用 `update --check-only --json`。平台漂移用 `platform-status` 与 `update-platforms`。

**English**: Run `dsh-agent-pack update` interactively to see `current → latest`, what will be synced and the rollback policy before confirming; scripts can use `update --check-only --json`. For host drift, use `platform-status` and `update-platforms`.

### 8. 卸载会删掉我的数据吗？ / Does uninstall delete my data?

**中文**：不会。卸载默认保留 `~/.dsh-agent-pack/data/` 下的插件记忆、SSH 主机、文章与 CI/CD 历史，并在界面上列出保留路径。清除数据必须交互二次确认，或非 TTY 下显式 `--purge-data --yes`；`uninstall --dry-run` 只预览。

**English**: No. Uninstall preserves `~/.dsh-agent-pack/data/` (plugin memory, SSH hosts, articles, CI/CD history) and lists the preserved paths. Purging requires a second interactive confirmation or `--purge-data --yes` in non-TTY; `uninstall --dry-run` previews only.

### 9. 安装或更新失败怎么办？ / What if install or update fails?

**中文**：先看结果总结里的错误项；执行 `dsh-agent-pack doctor --fix` 修复环境——`doctor` 会逐项检查 Node.js 版本、插件数据目录读写权限、Daemon 锁与端口占用、已连接宿主的配置备份（`*.dsh-backup.*`）以及更新源连通性（默认探测，断网加 `--offline` 跳过）。版本更新为隔离槽安装，挂载失败会自动回滚到旧版本并可离线恢复。仍有问题请用 `--json` 获取机器可读结果并提交 Issue。

**English**: Read the error lines in the result summary, then run `dsh-agent-pack doctor --fix` — doctor checks Node.js version, plugin data directory permissions, daemon lock & port occupancy, config backups for connected hosts (`*.dsh-backup.*`) and update-source reachability (probed by default; use `--offline` when air-gapped). Updates install into an isolated version slot and roll back to the previous version if mounting fails. If the issue persists, capture `--json` output and open an Issue.

### 10. 离线环境能用吗？ / Can I use it offline?

**中文**：可以。按 [`docs/RELEASE.md`](RELEASE.md) 的 `pack` 模式生成离线整包与 `SHA256SUMS.txt`，在目标机校验后使用；本地 Daemon 与 Web 工作台内置离线 React 资源，无需 CDN。

**English**: Yes. Use the `pack` mode in [`docs/RELEASE.md`](RELEASE.md) to produce offline bundles with `SHA256SUMS.txt`, verify checksums on the target machine, then unpack. The daemon and Web Workbench ship local React assets and need no CDN.

### 11. 官网的路线图 / 更新日志 / 教程在哪里？ / Where are the site roadmap / changelog / tutorials?

**中文**：官网顶部导航与页脚均有入口：[路线图](https://hongmaple0820.github.io/dsh-plugin-pack/#roadmap)、[更新日志](https://hongmaple0820.github.io/dsh-plugin-pack/#changelog)、[教程](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials)、[FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq)。仓库内对应 [`ROADMAP.md`](../ROADMAP.md)、[`CHANGELOG.md`](../CHANGELOG.md)、[`TUTORIALS.md`](TUTORIALS.md) 与 [`FAQ.md`](FAQ.md)。

**English**: All four are in the site navigation and footer: [Roadmap](https://hongmaple0820.github.io/dsh-plugin-pack/#roadmap), [Changelog](https://hongmaple0820.github.io/dsh-plugin-pack/#changelog), [Tutorials](https://hongmaple0820.github.io/dsh-plugin-pack/#tutorials) and [FAQ](https://hongmaple0820.github.io/dsh-plugin-pack/#faq). Repository copies: [`ROADMAP.md`](../ROADMAP.md), [`CHANGELOG.md`](../CHANGELOG.md), [`TUTORIALS.md`](TUTORIALS.md), [`FAQ.md`](FAQ.md).

### 12. 如何反馈问题或申请商业授权？ / How do I report issues or request a commercial license?

**中文**：Bug / 功能建议请提 [GitHub Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues)。QQ 群 `628043364` 仅用于技术交流；商业源码授权请走邮箱 [2496155694@qq.com](mailto:2496155694@qq.com)、[作者官网](https://scale-os.hongmaple.top/) 或作者微信 `mapleCx330`。赞赏与知识星球均为自愿，不是授权通道。

**English**: File a [GitHub Issue](https://github.com/hongmaple0820/dsh-plugin-pack/issues) for bugs and feature requests. QQ group `628043364` is for technical discussion only; commercial source licensing goes through [2496155694@qq.com](mailto:2496155694@qq.com), the [author website](https://scale-os.hongmaple.top/) or WeChat `mapleCx330`. Sponsorship and the paid learning community are voluntary and are not licensing channels.

### 13. 文档、留言和访问统计是在哪里看到的？ / Where do I read docs, leave a message and see visit stats?

**中文**：官网的「文档中心」可以站内打开本页、`TUTORIALS.md`、`README`、`CHANGELOG.md`、`ROADMAP.md`、`LICENSE` 等仓库原文，支持 `#doc/<slug>` 深链，不用来回跳 GitHub。留言通过 GitHub Issue 发布：点提交会打开预填好的 GitHub 页面，在那边提交后才公开，回来点刷新即可看到；读取走 GitHub 公开 API，加载中 / 空 / 失败都有明确提示。页面右下角的访问统计 HUD 采用混合计数：PV（累计浏览）/ UV（累计访客）/ 本页浏览由 Vercount 提供，在线人数（近 5 分钟活跃访客）由自建的多站点共享计数 Worker（`stats.hongmaple.top`，独立部署的小服务，静态站仍是纯静态）提供，另附 GitHub Star 数；两套统计互不覆盖、不采集留言内容。HUD 可折叠并记住偏好、窄屏默认收起，Worker 请求带 `?site=dsh-plugin-pack`，拿不到数据时显示 `—`（绝不写死数字）；本地预览只读不计数，在线为 0 时指示灯置灰不闪。

**English**: The site's *Docs* center opens this page, `TUTORIALS.md`, `README`, `CHANGELOG.md`, `ROADMAP.md`, `LICENSE` and other repository sources in-site, with `#doc/<slug>` deep links — no GitHub round-trip needed. Messages are published through GitHub Issues: submitting opens a prefilled GitHub page, nothing is public until you submit there, then come back and refresh. Reads use the public GitHub API with explicit loading / empty / failed states. The fixed visit-counters HUD in the bottom-right corner uses hybrid counting: PV (total page views), UV (total visitors) and page views come from Vercount, while online (active visitors in the last 5 minutes) comes from a self-hosted multi-site counting Worker (`stats.hongmaple.top`, a separately deployed small service; the site itself stays fully static), plus the GitHub star count. The two sources never overwrite each other and never collect guestbook content. The HUD is collapsible with the preference remembered and collapsed by default on narrow screens; Worker requests carry `?site=dsh-plugin-pack`, values fall back to `—` when unavailable (never hardcoded), local previews stay read-only, and the online indicator turns grey and stops animating at zero.

### 14. 官网有两个入口吗？主站打不开怎么办？ / Are there two website entries? What if the main site is down?

**中文**：有。官网同时部署在 Cloudflare Pages 自定义域名主站 [https://dsh.hongmaple.top/](https://dsh.hongmaple.top/) 与 GitHub Pages 备用镜像 [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/)，两站发布同一套 `docs/` 静态资源，内容与功能一致。官网页脚的「站点入口」同时列出两个地址；主站不可达时直接切到镜像即可，文档中心、教程、FAQ、路线图、更新日志与留言板在两个入口下都能访问。部署与域名细节见 [`RELEASE.md`](RELEASE.md) 第 11 节。

**English**: Yes. The site is published both to the Cloudflare Pages main site at [https://dsh.hongmaple.top/](https://dsh.hongmaple.top/) and to the GitHub Pages mirror at [https://hongmaple0820.github.io/dsh-plugin-pack/](https://hongmaple0820.github.io/dsh-plugin-pack/). Both serve the same `docs/` sources, so content and features are identical. The footer "Site entries" row lists both addresses; if the main site is unreachable, switch to the mirror — the docs center, tutorials, FAQ, roadmap, changelog and guestbook all work on either entry. Deployment and domain details are in [`RELEASE.md`](RELEASE.md) section 11.

---

相关链接 / Links：[教程 Tutorials](TUTORIALS.md) · [官网教程](https://dsh.hongmaple.top/#tutorials) · [官网 FAQ](https://dsh.hongmaple.top/#faq) · [官网站内文档](https://dsh.hongmaple.top/#docs) · [官网留言](https://dsh.hongmaple.top/#guestbook) · [备用镜像](https://hongmaple0820.github.io/dsh-plugin-pack/) · [发版指南](RELEASE.md) · [协议](../LICENSE)
