/**
 * @hongmaple0820/dsh-cicd · Client 半边。
 *
 * 在 layout 的 `main` 槽上注册整页视图「流水线」（入口是左侧栏全局面板行，兼容 dsh-better-sidebar）：
 * 左侧固定导航（运行 / 发布 / 审批 / pipe.yml / 新建 / 构建主机 / Secrets / RBAC / 审计）
 * → 主区面包屑 + 工具条（项目切换 / 目标 / 构建主机 / 计划 / 干跑 / 运行 / 刷新）
 * → 三列内容（阶段与目标矩阵 → Run 详情（运行记录 + steps 时间线 + 跟随日志）→ Releases）；
 * 窄屏（<1100px）退化为两列（详情与 Releases 上下叠）。
 *
 * v3.0-P0 路由：视图/项目/选中运行全部映射到 URL 片段
 * `#/projects/:project[/runs/:runId | /releases | /approvals | /pipeline | /new | /runners | /secrets | /rbac | /audit][?target=&step=&line=]`。
 * 用 hash 而不是 history API：面板挂在宿主页面里，`pushState` 会改掉宿主自身的路径、刷新后宿主不认识该路由；
 * hash 只动片段，宿主刷新后仍能挂载面板，面板自己把视图还原回来。刷新不丢视图、地址可直接分享。
 *
 * 约束：只用 `require('react')`；颜色只用 `--dsw-alias-*` 主题 token；不 iframe、不碰别人的 DOM；
 * 数据全部走 Host 端路由 `/api/plugins/cicd/*`（全部 GET + `x-dsh-cicd: 1` 头）。
 */
window.__ModuleLoader__.load({
  id: '@hongmaple0820/dsh-cicd',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const STORAGE_LANG_KEY = 'dsh.cicd.lang' // 'auto' | 'zh' | 'en'
    let activeLang = 'zh'

    function detectHostLang() {
      try {
        const htmlLang = typeof document !== 'undefined' ? document.documentElement?.lang : ''
        const raw = htmlLang || (typeof navigator !== 'undefined' ? navigator.language : '') || 'zh'
        return String(raw).toLowerCase().startsWith('en') ? 'en' : 'zh'
      } catch {
        return 'zh'
      }
    }

    function loadLangPref() {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return 'auto'
        const v = window.localStorage.getItem(STORAGE_LANG_KEY)
        if (v === 'zh' || v === 'en' || v === 'auto') return v
      } catch { /* ignore */ }
      return 'auto'
    }

    function getActiveLang(pref = loadLangPref(), host = detectHostLang()) {
      return pref === 'zh' || pref === 'en' ? pref : host
    }

    const EN_DICT = {
          "viewer · 只读查看": "viewer · Read-only",
          "operator · 运行与回滚": "operator · Run & Rollback",
          "admin · 环境·密钥·主机": "admin · Envs · Secrets · Hosts",
          "owner · 成员与全权": "owner · Members & Full Access",
          "排队中": "Queued",
          "运行中": "Running",
          "成功": "Success",
          "失败": "Failed",
          "已取消": "Cancelled",
          "已跳过": "Skipped",
          "待执行": "Pending",
          "等待中": "Waiting",
          "dsh-remote 还没就绪：先在插件页启用并重载 dsh-remote，再回来重试。": "dsh-remote is not ready yet: enable and reload dsh-remote in the Plugins page, then retry.",
          "部署后的健康检查失败，Host 已自动回滚到上一个版本；先看日志确认服务是否起得来。": "Post-deploy health check failed and Host rolled back automatically to the previous release; inspect the logs to see why the service did not start.",
          "pipe.yml 解析失败：按提示的行号修正文件后重试。": "Failed to parse pipe.yml: fix the syntax at the indicated line number and retry.",
          "没能连上 Host：确认 DSH 仍在运行，再点重试。": "Could not reach Host: verify DSH is still running, then click Retry.",
          "Host 返回的不是预期的 JSON：对应路由可能还没落地，稍后再试。": "Host did not return expected JSON: the route may not be mounted yet, please retry shortly.",
          "这次发布包含生产主机：读一遍受影响主机，确认后点「确认发布到生产」。": "This deployment targets production hosts: review the affected hosts, then click \"Confirm Prod Deploy\".",
          "同一个 target 已经有一次发布在跑：等它结束（或看日志）再重试。": "Another deployment for the same target is already in progress: wait for it to finish (or view logs) and retry.",
          "这次请求没有身份：先登录，或用一个有效的 API token 再试。": "Request is unauthenticated: sign in first or provide a valid API token.",
          "当前身份没有这个操作的权限：找项目 owner 授予角色，或换一个有权限的 token。": "Current identity lacks permission for this action: ask a project owner for a role or switch tokens.",
          "这个操作需要登录：先登录再重试。": "This action requires authentication: sign in first and retry.",
          "API token 无效或已过期：重新签发一个再试。": "API token is invalid or expired: issue a new token and retry.",
          "Host 上找不到这个资源：它可能已被移动或删除，刷新列表看看。": "Resource not found on Host: it may have been moved or deleted; try refreshing.",
          "当前 Host 版本还不支持这个功能：升级 dsh-cicd 后再试。": "This feature is not supported by the current Host version: upgrade dsh-cicd and retry.",
          "环境护栏配置写坏了：检查 pipe.yml 的 environments 段（allowlist / 分支规则）。": "Environment guard configuration is invalid: check the environments section in pipe.yml (allowlist / branch rules).",
          "这个环境是受保护的，但没有任何人写在名单里：先在 pipe.yml 的 environments 里加 allowedActors。": "This environment is protected with an empty allowlist: add allowedActors in pipe.yml environments first.",
          "当前身份不在这个环境的 allowlist 里：让 owner 把你加进 allowedActors。": "Current identity is not in this environment allowlist: ask an owner to add you to allowedActors.",
          "这个分支不允许发布到这个环境：检查 environments 的 branch 规则，或换分支。": "This branch is not allowed to deploy to this environment: check the branch rule or switch branches.",
          "这个环境只接受可追溯到 digest 的产物：改用构建产物发布，别直接发工作区代码。": "This environment requires digest-traceable artifacts: promote/deploy a built artifact instead of raw workspace files.",
          "这次发布在等审批：让另一位成员到「审批」页通过它，之后会继续。": "This deployment is pending approval: ask another member to approve it on the Approvals page.",
          "找不到这个制品：它可能已被 GC；先在有这个制品的机器上重新上传。": "Artifact not found: it may have been garbage-collected; re-upload from a machine that has it.",
          "Host 内部出错：看 Host 日志里同一时间点的堆栈，再重试。": "Internal Host error: inspect the stack trace at this timestamp in Host logs and retry.",
          "部署锁读不出来（数据库忙或磁盘满），这次运行没有开始：等几秒重试，仍然不行就看 Host 日志里的 SQLite 报错。": "Deploy lock table unavailable (DB busy or disk full), run did not start: retry shortly or inspect Host SQLite logs.",
          "没有构建机来接这个任务：确认 runner 在线、且没有全部在忙（或调大 runnerWaitSec）。": "No runner available for this task: verify runners are online and idle (or increase runnerWaitSec).",
          "部署": "Deploy",
          "部署失败": "Deploy Failed",
          "回滚": "Rollback",
          "灰度等待": "Canary Wait",
          "通知": "Notify",
          "静态站点": "Static Site",
          "打包成 tgz 上传，不重启服务": "Pack as .tgz and upload without restarting any service",
          "npm 构建 + pm2 重启": "npm build + pm2 reload",
          "pip 安装 + systemd --user 重启": "pip install + systemd --user restart",
          "go build 出二进制": "go build binary",
          "mvn package 出 jar": "mvn package jar",
          "composer install 后整目录同步": "composer install + full directory sync",
          "docker build 出镜像（容器 target）": "docker build image (container target)",
          "空白模板": "Blank Template",
          "只有一段 echo，改造成自己的流程": "Minimal echo scaffold — customize for your workflow",
          " 秒": "s",
          " 分 ": "m ",
          "已改动": "Dirty",
          " · 间隔 ": " · interval ",
          "灰度 ": "Canary ",
          "未知主机": "unknown host",
          "未知动作": "unknown action",
          "请求 Host 失败：": "Host request failed: ",
          "网络错误": "Network error",
          "Host 返回了无法解析的响应（HTTP ": "Unparseable response from Host (HTTP ",
          "Host 拒绝了这次请求": "Host rejected the request",
          "pipe.yml 第 ": "pipe.yml line ",
          " 行：": ": ",
          "状态：": "Status: ",
          "未知": "Unknown",
          "正在加载…": "Loading…",
          "未知错误": "Unknown error",
          " · 第 ": " · Line ",
          " 行": "",
          "重试": "Retry",
          "未命名阶段": "Unnamed stage",
          "仅干跑这个阶段（及其前置依赖）": "Dry-run only this stage (with its upstream needs)",
          "仅干跑此阶段": "Dry-run Stage",
          "这个阶段没有步骤。": "This stage has no steps.",
          "触发条件：": "Trigger condition: ",
          "手动": "Manual",
          "未命名步骤": "Unnamed step",
          "项目与目标": "Projects & Targets",
          "查看当前目标的发布历史与回滚": "View release history & rollback for the selected target",
          "发布历史 →": "Releases →",
          "正在读取项目…": "Loading projects…",
          "读取项目列表失败": "Failed to load projects",
          "还没有项目": "No projects yet",
          "直接选择 DeepSeek Harness 工作区目录，或输入 Git 仓库即可生成 pipe.yml。": "Pick a DeepSeek Harness workspace folder or enter a Git repository URL to generate pipe.yml.",
          "已有 pipe.yml 的目录会原样保留并直接接入。": "Directories with an existing pipe.yml are preserved as-is and attached directly.",
          "+ 新建或接入项目": "+ New / Attach Project",
          "编辑 pipe.yml": "Edit pipe.yml",
          "仅移出流水线列表，绝不删除磁盘源码": "Remove from pipelines list only (source files on disk are never deleted)",
          "确认移出": "Confirm Remove",
          "取消": "Cancel",
          "从流水线列表移出（不删除磁盘文件）": "Remove from pipelines list (keeps files on disk)",
          "移出": "Remove",
          "这个项目缺少可用的 pipe.yml：": "This project is missing a valid pipe.yml: ",
          "文件不存在": "File does not exist",
          "自动触发": "Auto Triggers",
          "复制 Webhook": "Copy Webhook",
          "全部": "All",
          "阶段计划": "Stage Plan",
          "计划 · ": "Plan · ",
          "收起": "Collapse",
          "正在读取计划…": "Loading plan…",
          "读取计划失败": "Failed to load plan",
          "pipe.yml 里没有可执行的阶段。": "No runnable stages found in pipe.yml.",
          "点上方「计划」预览这次会执行的阶段与步骤，支持单阶段干跑。": "Click \"Plan\" above to preview stages and steps, including per-stage dry runs.",
          "部署目标": "Deploy Targets",
          "直接在 CI/CD 内维护多台 SSH 部署目标主机": "Manage SSH deployment target hosts directly inside CI/CD",
          "管理部署主机": "Manage Hosts",
          "正在读取目标…": "Loading targets…",
          "读取目标失败": "Failed to load targets",
          "没有可部署的目标": "No deploy targets defined",
          "这个项目的 pipe.yml 里没有 targets。": "This project pipe.yml has no targets section.",
          "在 pipe.yml 里加一段 targets:，写清主机与重启命令。": "Add a targets: block to pipe.yml specifying hosts and restart commands.",
          "无主机": "No hosts",
          "灰度发布：先发 ": "Canary: deploy ",
          " 台，等待 ": " hosts first, wait ",
          "s 再发其余主机": "s before remaining hosts",
          "发布策略：": "Deploy strategy: ",
          "策略 ": "Strategy ",
          " 台主机": " hosts",
          " 台": " host(s)",
          "（生产）": " (Prod)",
          "生产主机": "Prod Host",
          "生产主机：": "Prod hosts: ",
          "生产 ": "Prod ",
          "Host 暂时读不到主机环境标签（dsh-remote 未就绪或没配 env）": "Host env labels unavailable (dsh-remote not ready or env not configured)",
          "环境未知": "Unknown env",
          "当前 ": "Current ",
          "保留 ": "Keep ",
          " 份": " releases",
          "健康检查：": "Health check: ",
          "运行详情 · ": "Run Details · ",
          "运行详情": "Run Details",
          "再点一次立即终止本次运行（Esc 可取消）": "Click again to immediately abort this run (Esc to cancel)",
          "终止当前正在执行的运行": "Cancel this active run",
          "确认取消运行": "Confirm Cancel",
          "取消运行": "Cancel Run",
          "去审批": "Go to Approvals",
          "运行记录": "Run History",
          "正在读取运行记录…": "Loading runs…",
          "读取运行记录失败": "Failed to load runs",
          "还没有运行记录": "No runs recorded yet",
          "点工具条上的「运行」或「干跑」开始第一次。": "Click \"Run\" or \"Dry Run\" on the toolbar to start your first pipeline run.",
          "干跑只打印计划、不碰主机，适合先确认命令。": "Dry Run prints expanded commands without touching hosts.",
          "干跑": "Dry Run",
          "目标": "Target",
          "开始": "Started",
          "耗时": "Duration",
          "类型": "Type",
          "干跑（不执行真实命令）": "Dry Run (no commands executed)",
          "真实运行": "Live Run",
          "失败原因：": "Failure reason: ",
          "已按配置推送通知（webhooks 可在插件配置的 notify.webhooks 里改）。": "Notifications sent per config (edit notify.webhooks in plugin config).",
          "第一批 ": "Batch 1 (",
          " 台已成功，等待 ": " hosts) succeeded; waiting ",
          "s 后发剩余 ": "s before remaining ",
          "灰度批次": "Canary batches",
          "第 ": "Batch ",
          " 批 · ": " · ",
          "步骤时间线": "Step Timeline",
          "历史运行不保留内存步骤明细，完整输出见下方日志。": "In-memory step details are not retained for historical runs; see the full log below.",
          "在上方运行记录里选一条，这里显示步骤时间线与日志。": "Select a run above to inspect its step timeline and logs.",
          "耗时 ": "Elapsed ",
          "未归属任何 job": "Unassigned job",
          "依赖：": "Needs: ",
          "（未分组）": "(Ungrouped)",
          " 批": " batch(es)",
          "只看某个任务分片的日志": "Filter logs by job shard",
          "并行任务的日志在主时间线里是交错的；选一个分片只看它自己的输出": "Parallel job logs interleave on the merged timeline; pick a shard to isolate its output",
          "全部任务（合并时间线）": "All Jobs (Merged Timeline)",
          "在日志里找…": "Search logs…",
          "在日志里查找": "Find in logs",
          "清空查找（Esc）": "Clear search (Esc)",
          "无匹配": "No matches",
          "上一处（Shift+Enter）": "Previous match (Shift+Enter)",
          "下一处（Enter）": "Next match (Enter)",
          "新日志到达时自动滚到末尾；上滚会暂停": "Auto-scroll to tail as new logs arrive; scrolling up pauses follow",
          "已暂停跟随：点击恢复滚动到末尾": "Follow paused: click to resume scrolling to bottom",
          "跟随末尾": "Follow Tail",
          "恢复跟随": "Resume Follow",
          "下载日志": "Download Log",
          "读取中…": "Loading…",
          "重新读取": "Reload",
          "仅 ": "Only ",
          "实时日志 · ": "Live Log · ",
          "日志 · ": "Log · ",
          "读取日志失败": "Failed to load logs",
          "正在读取日志…": "Loading logs…",
          "这个运行还没有日志输出。": "No log output for this run yet.",
          "运行刚开始时日志是空的，等几秒或点「重新读取」。": "Logs may be empty right after launch; wait a moment or click \"Reload\".",
          "运行日志": "Run Log",
          "点击高亮第 ": "Click to highlight line ",
          " 行并更新分享链接": " and update shareable link",
          "命令面板": "Command Palette",
          "跳到视图 / 目标 / 运行，或者输入动作…": "Jump to view, target, run, or type an action…",
          "命令面板搜索": "Search command palette",
          "没有匹配的命令。": "No matching commands.",
          "↑↓ 选择 · Enter 执行 · Esc 关闭": "↑↓ Select · Enter Run · Esc Close",
          "版本": "Release",
          "主机": "Host",
          "部署时间": "Deployed",
          "状态": "Status",
          "操作": "Actions",
          "部署环境：": "Environment: ",
          "已激活": "Active",
          "历史版本": "Previous",
          "再点一次确认回滚到这个版本（Esc 可取消）": "Click again to confirm rollback to this release (Esc to cancel)",
          "把 current 切回这个版本": "Switch current symlink back to this release",
          "回滚中…": "Rolling back…",
          "确认回滚": "Confirm Rollback",
          "回滚到此版本": "Rollback to This",
          "发布记录": "Release History",
          "刷新中…": "Refreshing…",
          "刷新": "Refresh",
          "正在读取发布记录…": "Loading releases…",
          "读取发布记录失败": "Failed to load releases",
          "还没有发布记录。": "No releases yet.",
          "运行一次带部署的流水线后，这里会列出可回滚的版本。": "Run a pipeline with a deploy step to list rollback candidates here.",
          "允许": "Allowed",
          "拒绝": "Denied",
          "出错": "Error",
          "运行": "Run",
          "审批": "Approvals",
          "登录": "Sign In",
          "登出": "Sign Out",
          "用户": "User",
          "成员": "Members",
          "密钥": "Secrets",
          "部署锁": "Deploy Locks",
          "构建主机": "Build Runners",
          "权限": "Permissions",
          "数据库": "Database",
          "制品": "Artifacts",
          "环境": "Environments",
          "配置": "Config",
          "操作审计": "Audit Log",
          "（链上共 ": " (Total in chain: ",
          " 条": " entries",
          "，被拒 ": ", denied ",
          "每次读多少条记录": "Rows per page",
          "每次从链尾往前读多少条（校验哈希链始终重算最后 1000 条）": "How many trailing entries to fetch (hash verification always checks the last 1000)",
          "最近 ": "Last ",
          "逐条重算哈希链：任何一条被改过都会指出断在第几条": "Recompute hash chain entry-by-entry and pinpoint any tampered row",
          "校链中…": "Verifying…",
          "重新校链": "Re-verify Chain",
          "校验哈希链": "Verify Hash Chain",
          "把当前筛出的记录导成 CSV（含每条哈希）": "Export filtered rows to CSV (including hashes)",
          "导出 CSV": "Export CSV",
          "哈希链完整：重算 ": "Hash chain intact: verified ",
          " 条，末条哈希 ": " entries, head hash ",
          "哈希链在第 ": "Hash chain broken at index ",
          " 条断裂（": " (",
          "上一条哈希对不上": "prevHash mismatch",
          "本条哈希对不上": "entryHash mismatch",
          "期望 ": "expected ",
          "…，实际 ": "…, actual ",
          "… —— 这一条之后的内容都不能再当证据。": "… — entries beyond this point cannot be trusted as evidence.",
          "校链失败": "Verification failed",
          "审计不可用": "Audit Unavailable",
          "当前 Host 版本没有 /audit 路由。": "Current Host version does not expose /audit.",
          "升级 dsh-cicd 到 v3.0 之后可用；升级后刷新本页。": "Available in dsh-cicd v3.0+; reload after upgrading.",
          "正在读取操作记录…": "Loading audit events…",
          "读取操作记录失败": "Failed to load audit events",
          "没有符合条件的记录。": "No matching audit events.",
          "链上还没有任何操作记录。": "No events in the audit chain yet.",
          "换个筛选条件，或清空筛选再看全部记录。": "Adjust filters or reset them to view all records.",
          "部署、回滚、吊销 token 等写操作都会落在这里，并带上前一条的哈希。": "Mutating actions such as deploys, rollbacks, and token revocations are recorded here hash-chained.",
          "清空筛选": "Clear Filters",
          "时间": "Time",
          "动作": "Action",
          "操作人": "Actor",
          "结果": "Result",
          "对象": "Subject",
          "项目": "Project",
          "原因": "Reason",
          "这一页第 ": "Page offset ",
          " 条，筛出 ": " rows, matched ",
          " 条，链上共 ": ", total ",
          "匿名": "anonymous",
          "动作前缀，如 deploy / policy": "Action prefix, e.g. deploy / policy",
          "按动作筛选": "Filter by action",
          "操作人 ID / 邮箱": "Actor ID / Email",
          "按操作人筛选": "Filter by actor",
          "按结果筛选": "Filter by outcome",
          "允许与拒绝": "All Outcomes",
          "筛出 ": "Filtered ",
          " 条，只读了最近 ": ", scanned last ",
          " 条）": ")",
          "；「校验哈希链」会重算最后 ": "; Verify checks the last ",
          " 条。": " entries.",
          "校验失败": "Validation failed",
          "校验通过 · ": "Valid · ",
          "未命名": "Unnamed",
          " 个目标 · ": " targets · ",
          " 个阶段": " stages",
          "未选择": "None selected",
          "预览目标": "Preview Target",
          "（默认）": " (Default)",
          "无目标": "No target",
          "运行时预设（自动重启策略）": "Runtime preset (restart policy)",
          "多机单台失败策略": "Multi-host per-host failure policy",
          "stop · 立即停止后续主机": "stop · Halt remaining hosts immediately",
          "continue · 继续发布其余主机": "continue · Continue deploying remaining hosts",
          "目标详情": "Target Details",
          "本机": "Local Host",
          "部署主机 / 多机选择器": "Deploy Hosts / Selector",
          "在 CI/CD 内直接新增或编辑 SSH 部署主机": "Add or edit SSH deploy hosts directly inside CI/CD",
          "+ 添加主机": "+ Add Host",
          "打开「远程主机」终端面板": "Open Remote Hosts panel",
          "远程 ↗": "Remote ↗",
          " · 已在当前目标中": " · Already in target",
          " · 点击追加到当前目标 hosts": " · Click to append to target hosts",
          "包含 ": "Includes ",
          " 台主机：": " hosts: ",
          "分组 ": "group ",
          "标签 ": "tag ",
          "在 targets.<名>.hosts 里写多台主机或 env:/group:/tag: 选择器，即可单流水线多机发布。": "List multiple hosts or env:/group:/tag: selectors in targets.<name>.hosts for multi-host deploys.",
          " 个（预览里显示为 ***）": " configured (masked as *** in preview)",
          "此项目未配置密钥": "No secrets configured for this project",
          "在 pipe.yml 末尾追加一个新阶段": "Append a new stage to pipe.yml",
          "追加阶段": "Append Stage",
          "改动 pipe.yml 后这里会显示展开后的命令": "Edit pipe.yml to inspect expanded commands here",
          "正在展开…": "Expanding…",
          "展开失败": "Expansion failed",
          "最新改动展开失败": "Failed to expand latest edits",
          "目标 ": "Target ",
          "无": "None",
          " 个被条件跳过": " skipped by condition",
          "更新中…": "Updating…",
          "按当前分支/标签不会执行：": "Skipped for current branch/tag: ",
          "（触发条件：": " (when: ",
          "前置依赖 ": "Needs: ",
          "→ 发布到 ": "→ Deploy to ",
          "默认目标": "Default Target",
          "超时 ": "Timeout ",
          "重试 ": "Retries ",
          "允许失败": "Allow Failure",
          "这个目标下没有可执行的阶段": "No runnable stages for this target",
          "变量（": "Variables (",
          "(空)": "(empty)",
          "未声明": "Undeclared",
          "未使用": "Unused",
          "流水线配置": "Pipeline Editor",
          "未保存（⌘S 保存）": "Unsaved (⌘S to save)",
          "读取 pipe.yml 失败": "Failed to load pipe.yml",
          "正在读取 pipe.yml…": "Loading pipe.yml…",
          "快捷配置": "Quick Config",
          "pipe.yml 源码": "pipe.yml Source",
          "在这里编辑 pipe.yml…": "Edit pipe.yml here…",
          "将执行什么": "Execution Preview",
          "重新展开": "Re-expand",
          "校验": "Validate",
          "保存": "Save",
          "用选中的目标做一次干跑": "Dry-run using the selected target",
          "先选择目标": "Select target first",
          "自定义": "Custom",
          "新建项目": "New Project",
          "来源": "Source",
          "本地目录": "Local Folder",
          "Git 仓库": "Git Repo",
          "项目名": "Project Name",
          "例如 my-app（缺省用目录名 / 仓库名）": "e.g. my-app (defaults to folder/repo name)",
          "从 DeepSeek Harness 工作区选择（点击即填）": "Pick from DeepSeek Harness Workspaces (click to fill)",
          "（已登记，直接在顶部切换项目）": " (Already registered; switch project in topbar)",
          "DSH 工作区": "DSH Workspace",
          "已有 pipe.yml · 直接接入": "pipe.yml found · Attach",
          "已登记": "Registered",
          "例如 D:/work/my-app（会在这里生成 pipe.yml）": "e.g. /work/my-app (pipe.yml will be created here)",
          "检测到该目录已有 pipe.yml：提交后将保留原有配置并直接登记到流水线，不会覆盖文件。": "Existing pipe.yml detected: submitting attaches the project without overwriting the file.",
          "可直接点上方宿主工作区卡片，或手动输入任意目录；目录不存在会自动创建。": "Click a workspace card above or enter any directory path; missing folders are created automatically.",
          "Git 仓库地址": "Git Repository URL",
          "git@github.com:you/repo.git 或 https://…": "git@github.com:you/repo.git or https://…",
          "分支（可选）": "Branch (optional)",
          "缺省用仓库默认分支": "Defaults to repo default branch",
          "模板": "Template",
          "正在读取模板…": "Loading templates…",
          "读取模板失败": "Failed to load templates",
          "会用这张模板里的 pipe.yml，不再套脚手架。": "Uses pipe.yml from this template instead of scaffold.",
          "不选模板就用脚手架：按扩展名猜构建命令，最省事。": "Leave unselected to auto-detect build scaffold.",
          "不用模板时按哪种脚手架生成": "Scaffold preset when no template is selected",
          "另存为模板（可选）": "Save as Template (optional)",
          "例如 team-web（把当前项目的 pipe.yml 存成模板）": "e.g. team-web (save current pipe.yml as template)",
          "模板名": "Template name",
          "另存为模板": "Save Template",
          "已存为模板 ": "Saved as template ",
          "存模板失败：": "Failed to save template: ",
          "创建中…": "Creating…",
          "创建并登记": "Create & Register",
          "已创建 ": "Created ",
          "创建失败": "Creation failed",
          "待审批": "Pending",
          "已通过": "Approved",
          "已拒绝": "Rejected",
          "已过期": "Expired",
          "审批门 · ": "Approval Gate · ",
          " 条待审批": " pending",
          "正在读取审批记录…": "Loading approvals…",
          "读取或处理审批失败": "Failed to load or process approvals",
          "没有待审批的部署。": "No deployments awaiting approval.",
          "prod 环境默认停在「待审批」：运行之后在这里通过或拒绝。": "Protected/prod environments pause as Pending until approved or rejected here.",
          "查看这次运行的日志与详情": "Inspect logs and details for this run",
          "通过": "Approve",
          "已处理（最近 ": "Processed (last ",
          "身份与令牌": "Identity & Tokens",
          "本机引导模式（尚未创建管理员账号）": "Local Bootstrap Mode (no admin account yet)",
          "正在确认当前身份…": "Checking current identity…",
          "未登录": "Signed Out",
          "本机默认以 owner 身份运行；创建首个管理员账号后，即可开启审计归属并签发 API 令牌。": "Runs as local owner by default; create the first admin account to enable user-attributed audit trails and API tokens.",
          "角色：": "Role: ",
          "方式：": "Auth: ",
          "登录本机账号后可执行受保护环境的发布与管理操作": "Sign in to run protected-environment deployments and admin actions",
          "退出登录": "Sign Out",
          "账号邮箱": "Email",
          "密码": "Password",
          "本机 Owner": "Local Owner",
          "已认证": "Authenticated",
          "创建首个管理员账号": "Create First Admin Account",
          "创建后自动登录并点亮「起步引导」身份项": "Auto-signs in and completes the Onboarding identity step",
          "邮箱，如 admin@local.test": "Email, e.g. admin@local.test",
          "管理员邮箱": "Admin email",
          "显示名（可选）": "Display name (optional)",
          "显示名": "Display name",
          "设置密码（至少 8 位）": "Password (min 8 chars)",
          "管理员密码": "Admin password",
          "创建并登录": "Create & Sign In",
          "身份认证失败": "Authentication failed",
          "团队成员与角色权限 (RBAC) · ": "Team Members & RBAC · ",
          " 人": " user(s)",
          "+ 新增成员": "+ Add Member",
          "权限层级：": "Role hierarchy: ",
          "成员或角色操作失败": "Member or role action failed",
          "成员邮箱，如 dev@local.test": "Member email, e.g. dev@local.test",
          "成员邮箱": "Member email",
          "成员显示名": "Member display name",
          "初始密码（至少 8 位）": "Initial password (min 8 chars)",
          "初始密码": "Initial password",
          "初始项目范围": "Initial project scope",
          "全局 (*)": "Global (*)",
          "初始角色": "Initial role",
          "创建成员": "Create Member",
          "暂无团队成员记录。": "No team members yet.",
          "点右上角「+ 新增成员」添加协作者并分配项目角色。": "Click \"+ Add Member\" above to add collaborators and assign roles.",
          "项目角色": "Project Roles",
          "授予 / 变更角色": "Grant / Update Role",
          "未分配角色": "No roles assigned",
          "全局 *": "Global *",
          "确认移除": "Confirm Remove",
          "移除此项目角色（需二次确认）": "Remove this project role (click twice)",
          "移除 ": "Remove ",
          " 的 ": " role from ",
          " 角色": "",
          "选择项目范围": "Select project scope",
          "选择角色": "Select role",
          "保存角色": "Save Role",
          "API 令牌 · ": "API Tokens · ",
          " 个": " token(s)",
          "用于 CI 外部调用与远端自动化，仅保存哈希": "Used for external CI calls and automation (only SHA-256 hash stored)",
          "新令牌已签发（仅展示这一次，请立即妥善保存）": "New token issued (shown only once — copy it now)",
          "已复制 ✓": "Copied ✓",
          "复制令牌": "Copy Token",
          "API 令牌操作失败": "API token operation failed",
          "令牌用途名称，如 deploy-bot": "Token label, e.g. deploy-bot",
          "令牌有效期": "Token TTL",
          "7 天有效": "7 Days",
          "30 天有效": "30 Days",
          "90 天有效": "90 Days",
          "签发新令牌": "Mint Token",
          "请先在上方创建首个管理员账号，完成后即可在此签发 cicd_* API 令牌。": "Create the first admin account above before minting cicd_* API tokens.",
          "请先登录账号后再签发 API 令牌。": "Sign in first before minting API tokens.",
          "还没有签发过 API 令牌。": "No API tokens minted yet.",
          "在上方填一个名称即可签发 cicd_* 令牌。": "Enter a label above to mint a cicd_* token.",
          "名称": "Name",
          "到期时间": "Expires",
          "已吊销": "Revoked",
          "有效": "Active",
          "不过期": "Never",
          "确认吊销": "Confirm Revoke",
          "吊销": "Revoke",
          "旧版 RBAC 令牌（v2 兼容查看 · ": "Legacy RBAC Tokens (v2 compat · ",
          "读取旧版 RBAC 失败": "Failed to load legacy RBAC",
          "角色": "Role",
          "项目范围": "Scope",
          "过期时间": "Expires",
          "无旧版 v2 令牌记录。": "No legacy v2 tokens found.",
          "粘贴旧版令牌校验（回车即校验）": "Paste legacy token to verify (press Enter)",
          "校验结果：": "Verification result: ",
          "校验失败：": "Verification failed: ",
          "密钥管理 · ": "Secrets · ",
          "全局": "Global",
          "正在读取密钥…": "Loading secrets…",
          "读取密钥失败": "Failed to load secrets",
          "还没有密钥。": "No secrets configured yet.",
          "在 pipe.yml 里用 ${{SECRET_NAME}} 引用；载荷 AES-256-GCM 加密落盘，数据库只存引用。": "Reference via ${{SECRET_NAME}} in pipe.yml; values are encrypted at rest with AES-256-GCM.",
          "引用": "Key Ref",
          "作用域": "Scope",
          "创建时间": "Created",
          "新增或更新密钥": "Add or Update Secret",
          "global / target:prod 等": "global / target:prod etc.",
          "例如 DB_PASSWORD": "e.g. DB_PASSWORD",
          "密钥值": "Secret Value",
          "明文不会写入日志或数据库": "Plaintext is never written to logs or SQLite",
          "保存中…": "Saving…",
          "保存密钥": "Save Secret",
          "请填写主机别名与 IP/域名": "Host alias and address are required",
          "主机与云端分组": "Hosts & Cloud Sections",
          "构建主机 · ": "Build Runners · ",
          "部署目标主机 (SSH) · ": "Deploy Hosts (SSH) · ",
          "云端连接": "Cloud Connectivity",
          "部署目标主机（SSH）· ": "Deploy Target Hosts (SSH) · ",
          "收起表单": "Close Form",
          "+ 添加部署主机": "+ Add Deploy Host",
          "打开「远程主机」面板使用 SSH 终端与 SFTP 文件管理": "Open Remote Hosts panel for SSH terminal & SFTP file browser",
          "远程终端 ↗": "Remote SSH ↗",
          "@hongmaple0820/dsh-remote 未启用": "@hongmaple0820/dsh-remote is not enabled",
          "部署目标主机通过同宿主的 @hongmaple0820/dsh-remote SSH 通道管理与下发，CI/CD 本身不持有 SSH 私钥。": "Deploy hosts are managed over @hongmaple0820/dsh-remote SSH channels; dsh-cicd stores no SSH private keys.",
          "在 DeepSeek Harness 启用 @hongmaple0820/dsh-remote 后点「刷新」，即可直接在此新增/编辑多台目标主机。": "Enable @hongmaple0820/dsh-remote in DeepSeek Harness and click Refresh to manage target hosts here.",
          "主机别名（在 pipe.yml 中引用）": "Host alias (referenced in pipe.yml)",
          "如 web-prod-1": "e.g. web-prod-1",
          "主机地址（IP / 域名）": "Host address (IP / domain)",
          "如 10.0.2.21": "e.g. 10.0.2.21",
          "SSH 端口 / 用户": "SSH Port / User",
          "SSH 端口": "SSH Port",
          "SSH 用户": "SSH User",
          "认证方式": "Auth Method",
          "默认 SSH 私钥（~/.ssh/id_ed25519）": "Default SSH Key (~/.ssh/id_ed25519)",
          "指定私钥文件": "Specific Private Key File",
          "环境变量密码（推荐）": "Password Env Var (Recommended)",
          "密码环境变量名": "Password Env Var Name",
          "登录密码（留空不修改）": "Login Password (blank keeps existing)",
          "如 PROD_SSH_PASS": "e.g. PROD_SSH_PASS",
          "输入密码": "Enter password",
          "私钥文件路径": "Private key path",
          "环境标签（env: 选择器）": "Env label (env: selector)",
          "未指定": "Unspecified",
          "dev · 开发": "dev · Development",
          "staging · 预发": "staging · Staging",
          "prod · 生产（自动开启确认护栏）": "prod · Production (enables confirmation guard)",
          "分组（group: 选择器）": "Group (group: selector)",
          "如 web / api": "e.g. web / api",
          "标签（逗号分隔，tag: 选择器）": "Tags (comma-separated, tag: selector)",
          "如 nginx,blue": "e.g. nginx,blue",
          "保存目标主机": "Save Deploy Host",
          "还没有部署目标主机": "No deploy hosts configured yet",
          "点击右上角「+ 添加部署主机」即可登记多台 SSH 服务器，并用 env:/group:/tag: 实现单流水线多机发布。": "Click \"+ Add Deploy Host\" above to register SSH servers and target them with env:/group:/tag:.",
          "别名": "Alias",
          "地址": "Address",
          "环境 / 分组 / 标签": "Env / Group / Tags",
          "就绪状态": "Readiness",
          "就绪": "Ready",
          "未就绪": "Not Ready",
          "编辑": "Edit",
          "确认删除": "Confirm Delete",
          "删除": "Delete",
          "公网控制面地址（供云端构建机与 Git Webhook 回连）": "Public Control Plane Origin (for Cloud Runners & Git Webhooks)",
          "配置一次，自动同步到下方所有命令与 Webhook 地址": "Set once to sync all commands and Webhook URLs below automatically",
          "例如 https://ci.example.com（反代 / Cloudflare Tunnel / frp / Tailscale）": "e.g. https://ci.example.com (reverse proxy / Cloudflare Tunnel / frp / Tailscale)",
          "公网控制面地址": "Public control plane URL",
          "重置为当前地址": "Reset to Current Origin",
          "如果本机在公司内网或家用宽带下，可用 Cloudflare Tunnel (`cloudflared tunnel`)、frp 或 Tailscale 把本机端口映射为 HTTPS 域名并填在此处。": "Behind NAT/LAN, map your local port via Cloudflare Tunnel, frp, or Tailscale to an HTTPS origin and enter it here.",
          "方式 1 · 出站云端构建机 (Runner v2)": "Method 1 · Outbound Cloud Runner (Runner v2)",
          " 台在线": " online",
          "令牌已就绪": "Token Ready",
          "待生成令牌": "Token Not Set",
          "云服务器只需能出站访问控制面地址即可主动领任务、回传实时日志与产物，无需给云服务器开放入站端口。": "Cloud runners only need outbound HTTPS access to pull jobs, stream logs, and upload artifacts — no inbound ports required.",
          "前往配置构建主机 →": "Configure Runners →",
          "方式 2 · Git 推送 Webhook": "Method 2 · Git Push Webhook",
          "已启用路由": "Route Active",
          "在 GitHub / GitLab / Gitee 仓库 Webhook 中填写下方地址（密钥对应 pipe.yml 的 triggers.push.secret）：": "Paste this URL into your GitHub/GitLab/Gitee Webhook settings (secret matches triggers.push.secret in pipe.yml):",
          "复制 Webhook 地址": "Copy Webhook URL",
          "方式 3 · 免公网 Git 自动轮询": "Method 3 · Zero-Public-IP Git Auto Polling",
          "开箱即用": "Out of the Box",
          "完全不需要公网 IP 或隧道：只要项目 pipe.yml 配置了 triggers.push 或 triggers.schedule，宿主每 60 秒自动检查远端提交并触发流水线。": "No public IP or tunnel needed: Host polls configured git triggers.push / triggers.schedule every 60s automatically.",
          "当前项目已配置 Push 触发分支：": "Configured push trigger branches: ",
          "当前项目尚未在 pipe.yml 中配置 triggers.push，可在「流水线编排」中添加。": "No triggers.push configured yet in pipe.yml — add it in the Pipeline Editor.",
          "确认重置接入令牌": "Confirm Rotate Join Token",
          "重置接入令牌": "Rotate Join Token",
          "一键生成接入令牌": "Generate Join Token",
          "恢复配置令牌": "Reset Config Token",
          "（已覆盖配置）": " (override)",
          "收起接入向导": "Hide Onboarding Wizard",
          "+ 添加构建主机": "+ Add Runner",
          "接入令牌已生成并即时生效（已自动填入下方命令，无需重启；仅本次展示明文）": "Join token generated and active immediately (inserted below; shown only once)",
          "接入新构建主机（在构建机执行下方命令即可自动注册上线）": "Connect a new runner (execute on build host to auto-register)",
          "Join Token 就绪": "Join Token Ready",
          "（来自配置）": " (from config)",
          "待生成 Join Token": "Join Token Required",
          "Rust Runner v2（云端推荐 · 仅需出站 HTTPS）": "Rust Runner v2 (Recommended · Outbound HTTPS only)",
          "Node Runner v1（免编译）": "Node Runner v1 (Zero-compile)",
          "控制面地址（同步自云端连接）": "Control plane URL (synced from Cloud Connectivity)",
          "主机 ID": "Runner ID",
          "标签（供 pipe.yml 的 runsOn 匹配）": "Labels (matched by runsOn in pipe.yml)",
          "并发任务数": "Capacity",
          "在构建主机运行（支持 Linux / macOS / Windows）": "Run on build host (Linux / macOS / Windows)",
          "在装有 Node.js 的构建主机运行": "Run on a build host with Node.js installed",
          "复制命令": "Copy Command",
          "点上方「一键生成接入令牌」即可自动签发并填入命令（无需手动修改 cordis.patch.yml 或重启）。": "Click \"Generate Join Token\" above to mint and inject it without restarting DSH.",
          "注册成功后点右上角「刷新」，构建主机将显示在下方列表中，并可在运行页工具条或 pipe.yml 的 runsOn 中选用。": "Click Refresh once registered to see the runner below and pick it from the Run toolbar or pipe.yml runsOn.",
          "正在读取构建主机…": "Loading build runners…",
          "读取或操作构建主机失败": "Failed to load or update runners",
          "构建主机管理不可用": "Runner Management Unavailable",
          "当前 Host 没有启用 /runners 路由。": "Current Host does not enable /runners routes.",
          "仍可用 bin/runner.mjs 在目标机注册远端构建主机。": "You can still register remote runners manually via bin/runner.mjs.",
          "协议": "Protocol",
          "标签": "Labels",
          "容量": "Capacity",
          "在跑任务": "Active Jobs",
          "离线": "Offline",
          "在线": "Online",
          "再点一次永久吊销该构建主机": "Click again to permanently revoke this runner",
          "吊销该构建主机，禁止继续拉取任务（需二次确认）": "Revoke this runner so it can no longer claim jobs",
          "引导": "Guide",
          "正在算还差什么…": "Checking setup progress…",
          "全部就绪": "All Ready",
          "起步引导 ${done}/${total}": "Onboarding ${done}/${total}",
          "项目、身份、运行、发布都已落地。之后每次进来这一步都不再打扰你。": "Project, identity, first run, and staging deploy are all set up!",
          "这 ${total || steps.length} 步都不需要先读文档：每步只给一个下一步动作，做完就自动打勾。": "Complete these ${total || steps.length} guided steps — each auto-checks once done.",
          "检查中…": "Checking…",
          "重新检查": "Re-check",
          "读取引导失败": "Failed to load onboarding state",
          "去这一步": "Go to Step",
          "还没有选中项目：先在上方选一个，或去「新建项目」挑一张模板卡。": "No project selected: pick one above or create one from a template card.",
          "环境 · ": "Environments · ",
          " 个与机器不一致": " drifted from host",
          "8 秒内再点一次才真的发出去（Esc 可取消）": "Click again within 8s to actually send (Esc to cancel)",
          "向配置的 webhook 发一条测试消息": "Send a test notification to configured webhooks",
          "测试中…": "Testing…",
          "确认测试通知": "Confirm Test Notify",
          "测试通知": "Test Notify",
          "前往「远程主机」维护目标服务器与分组标签": "Open Remote Hosts to manage servers and group tags",
          "管理远程主机 ↗": "Manage Remote Hosts ↗",
          "发布记录与回滚": "Release History & Rollback",
          "部署锁 · ": "Deploy Locks · ",
          " 把": " lock(s)",
          "（含 ": " (incl. ",
          " 把孤儿锁）": " orphan lock(s))",
          "确认清理孤儿锁": "Confirm Clean Orphans",
          "一键清理孤儿锁": "Clean Orphan Locks",
          " · 孤儿锁（持有运行已不在）": " · Orphan lock (owner run no longer active)",
          "运行 ": "Run ",
          "到期 ": "Expires ",
          "确认强制释放": "Confirm Force Release",
          "强制释放": "Force Release",
          "正在读取环境…": "Loading environments…",
          "读取环境失败": "Failed to load environments",
          "护栏配置有误，相关环境按「谁都发不进去」处理": "Guard config has syntax/rule errors; affected environments deny all deploys",
          "这个项目还没有环境。": "No environments defined for this project yet.",
          "在 pipe.yml 的 targets 里加一个 target，或用宿主配置声明 environments。": "Add a target in pipe.yml or declare environments in Host config.",
          "受保护": "Protected",
          "需审批": "Approval Required",
          "仅护栏声明": "Guard-only",
          "当前版本": "Current Release",
          "尚未晋级": "Not promoted",
          "⚠ 指针指向的字节已不在制品库（": "⚠ Promoted digest is missing from CAS (",
          "），重发与回滚都会失败": "); re-deploy and rollback will fail",
          "⚠ 机器上跑的不是晋级的那一份：": "⚠ Running digest differs from promoted pointer: ",
          "晋级时间": "Promoted at",
          "实例": "Instances",
          "主机清单尚未展开": "Host list not expanded",
          "没有主机": "No hosts",
          "在跑的版本": "Running Digest",
          "激活时间": "Activated at",
          "护栏": "Guards",
          "未配置名单（写坏了会变成谁都发不进去）": "Allowlist not configured (misconfiguration denies all)",
          "不限（非保护环境）": "Unrestricted (unprotected)",
          "分支规则": "Branch rule",
          "选择要晋级到 ": "Pick release to promote to ",
          " 的版本": "",
          "确认晋级到 ": "Confirm promote to ",
          "晋级指针": "Promote",
          "最近几次": "Recent releases",
          "精英": "Elite",
          "高效": "High",
          "中等": "Medium",
          "偏低": "Low",
          "暂无数据": "No data",
          "日志目录": "Logs Dir",
          "制品库 (CAS)": "Artifacts (CAS)",
          "构建缓存": "Build Cache",
          "SQLite 数据库": "SQLite DB",
          "暂无样本": "No samples",
          "0 次查找": "0 lookups",
          " 次命中": " hits",
          "效能与健康 · ": "Metrics & Health · ",
          "全部项目": "All Projects",
          "统计时间窗口": "Window",
          "近 ": "Last ",
          " 天": " days",
          "⚠ 工作目录磁盘可用空间不足（剩余 ": "⚠ Low free disk space in workDir (",
          " / 共 ": " / ",
          "），请尽快清理制品或日志以免发布失败。": " free); prune artifacts or logs to avoid failures.",
          "正在计算效能与健康指标…": "Computing metrics and health…",
          "读取效能数据失败": "Failed to load metrics",
          "部署频率": "Deploy Frequency",
          " 次/天": "/day",
          "0 次/天": "0/day",
          "窗口内成功 ": "Succeeded ",
          " 次 · 每周 ": "x · ",
          " 次": "x",
          "变更前置时间": "Lead Time for Changes",
          "中位数（": "Median (",
          " 个提交样本）": " commit sample(s))",
          "暂无关联 Git 提交样本": "No linked Git commit samples",
          "变更失败率": "Change Failure Rate",
          "失败/取消 ": "Failed/Cancelled ",
          " 次 · 总计 ": " · Total ",
          "平均恢复时长 (MTTR)": "Mean Time to Recovery (MTTR)",
          " 次故障恢复记录": " incident recovery sample(s)",
          "窗口内无故障恢复样本": "No incident recovery samples in window",
          "交付趋势（最近 ": "Delivery Trend (Last ",
          " 天）": " days)",
          "绿 = 成功部署 · 红 = 失败/取消": "Green = Succeeded · Red = Failed/Cancelled",
          "每日部署趋势柱状图": "Daily deploy trend chart",
          " · 成功 ": " · Succeeded ",
          " / 失败 ": " / Failed ",
          "运行质量与瓶颈": "Run Quality & Bottlenecks",
          "s · 峰值并发 ": "s · Peak concurrency ",
          "暂无运行样本": "No run samples",
          "（失败 ": " (failed ",
          " 次）": "x)",
          "执行过真实运行后，这里会按阶段拆解耗时占比，帮助你一眼找到慢步骤。": "After real runs finish, per-stage duration share appears here to pinpoint bottlenecks.",
          "⚠ 检测到 ": "⚠ Detected ",
          " 组同配置反复重跑（如 ": " repeated config re-run group(s) (e.g. ",
          " 重跑 ": " re-ran ",
          " 次），流水线可能存在不稳定因素。": "x), indicating potential flakiness.",
          "缓存命中与存储占用": "Cache Hit Rates & Storage",
          "磁盘剩余 ": "Disk free ",
          "构建缓存命中率": "Build Cache Hit Rate",
          "工具链缓存命中率": "Toolchain Cache Hit Rate",
          "⚠ 零命中冷前缀：": "⚠ Cold zero-hit prefixes: ",
          "（检查缓存 key 是否混入了时间戳或随机值）": " (check if timestamps or random values leaked into cache keys)",
          " 个文件": " file(s)",
          "Host 拒绝了这次校验": "Host rejected validation",
          "导出失败，请改用「刷新」后重试": "Export failed; refresh and retry",
          "已吊销构建主机 ": "Revoked build runner ",
          "正在取消运行 ": "Cancelling run ",
          "已发送取消指令：": "Cancel signal sent: ",
          "正在干跑阶段 ": "Dry-running stage ",
          "正在启动干跑…": "Starting dry run…",
          "正在发布到生产…": "Deploying to production…",
          "正在启动运行…": "Starting run…",
          "阶段 ": "Stage ",
          " 干跑完成：": " dry-run finished: ",
          "干跑完成：": "Dry run finished: ",
          "共 ": "Total ",
          " 个阶段已展开至左侧计划区（未执行真实命令）。": " stage(s) expanded into the Plan pane on the left (no live commands ran).",
          "已记录：": "Recorded: ",
          "请求已提交": "Request submitted",
          "正在回滚到 ": "Rolling back to ",
          "已回滚到 ": "Rolled back to ",
          "已通过审批：": "Approved: ",
          "已拒绝审批：": "Rejected: ",
          "token 无效": "Invalid token",
          "已强制释放部署锁：": "Force-released deploy lock: ",
          "已清理 ": "Cleaned ",
          " 把孤儿部署锁。": " orphan deploy lock(s).",
          "已将 ": "Promoted ",
          " 的摘要 ": " digest ",
          " 晋级至 ": " to ",
          "已添加成员 ": "Added member ",
          "已更新角色为 ": "Updated role to ",
          "已移除 ": "Removed ",
          " 的项目角色。": " project role.",
          "未找到「远程主机」面板：请在宿主启用 @hongmaple0820/dsh-remote 插件后重试。": "Remote Hosts panel not found: enable @hongmaple0820/dsh-remote and retry.",
          "已生成构建主机接入令牌并即时生效，无需重启。": "Join token generated and active immediately.",
          "已恢复配置基线接入令牌，无需重启。": "Restored baseline config join token without restarting.",
          "已将项目 ": "Removed project ",
          " 从流水线列表移出（本地源码文件未受影响）。": " from pipelines list (local files untouched).",
          "保存目标主机失败（HTTP ": "Failed to save deploy host (HTTP ",
          "已保存部署目标主机 ": "Saved deploy host ",
          "请求 dsh-remote 失败": "Request to dsh-remote failed",
          "删除目标主机失败": "Failed to delete deploy host",
          "已删除部署目标主机 ": "Deleted deploy host ",
          "已创建管理员账号 ": "Created admin account ",
          " 并自动登录。": " and signed in.",
          "已登录账号 ": "Signed in as ",
          "已退出登录。": "Signed out.",
          "已签发 API 令牌：": "Minted API token: ",
          "已吊销 API 令牌。": "Revoked API token.",
          "已保存密钥 ": "Saved secret ",
          "保存失败": "Save failed",
          "切换视图": "switch view",
          "已保存 ": "Saved ",
          "保存失败：": "Save failed: ",
          "正在发送测试通知…": "Sending test notification…",
          "还没有配置 webhook（在 dsh-cicd 插件配置里加 notify.webhooks）": "No webhooks configured (add notify.webhooks in dsh-cicd plugin config)",
          " 个 webhook：成功 ": " webhook(s): succeeded ",
          "测试通知失败：": "Test notification failed: ",
          "切换项目": "switch project",
          "操作失败": "Action failed",
          "关闭提示": "Dismiss notice",
          "pipe.yml 还有未保存的改动，要在": "pipe.yml has unsaved changes; save before ",
          "前保存吗？": "?",
          "保存并继续": "Save & Continue",
          "放弃改动": "Discard Changes",
          "留在编辑器": "Stay in Editor",
          "这个回滚": "This rollback",
          "这次发布": "This deploy",
          "会动到生产主机，确认后才真正执行。": " will modify production hosts. Confirm before proceeding.",
          "受影响主机：": "Affected hosts: ",
          "（Host 没有列出具体主机）": "(Host did not list specific hosts)",
          "发布中…": "Deploying…",
          "确认回滚（生产）": "Confirm Rollback (Prod)",
          "确认发布到生产": "Confirm Prod Deploy",
          "选择部署目标": "Select Deploy Target",
          "（没有目标）": "(No targets)",
          "选择构建主机（执行面）": "Select Build Runner",
          "本机（Host）": "Local (Host)",
          "（离线）": " (Offline)",
          "计划中…": "Planning…",
          "计划": "Plan",
          "干跑中…": "Dry-running…",
          "10 秒内再点一次确认运行（Esc 可取消）": "Click again within 10s to confirm run (Esc to cancel)",
          "执行流水线并部署到当前目标": "Execute pipeline and deploy to selected target",
          "运行中…": "Running…",
          "确认运行": "Confirm Run",
          "运行中 · 实时日志": "Running · Live Log",
          "运行中 · 自动刷新": "Running · Auto Refresh",
          "将执行命令并部署到 ": "Will run pipeline and deploy to ",
          "（构建主机：": " (runner: ",
          "。10 秒内再点「确认运行」，或按 Esc 取消。": ". Click \"Confirm Run\" within 10s, or press Esc to cancel.",
          "Webhook 地址已复制到剪贴板。": "Webhook URL copied to clipboard.",
          "复制失败，请手动复制：": "Copy failed, please copy manually: ",
          "当前项目": "Current Project",
          "运行与总览": "Runs & Overview",
          "项目状态、阶段计划、运行记录与实时日志": "Project status, stage plan, run history, and live logs",
          "流水线编排": "Pipeline Editor",
          "快捷表单 + pipe.yml 源码 + 实时展开预览": "Quick form + pipe.yml source + live expansion preview",
          "环境与发布": "Envs & Releases",
          "环境指针、晋级、发布回滚与生产审批": "Environment pointers, promotions, rollbacks, and prod approvals",
          "密钥管理": "Secrets",
          "AES-256-GCM 加密密钥（不回流明文）": "AES-256-GCM encrypted secrets (plaintext never returned)",
          "平台与安全": "Platform & Security",
          "主机与云端": "Hosts & Cloud",
          "构建主机 Runner、SSH 部署目标主机与云端连接": "Build runners, SSH deploy hosts, and cloud connectivity",
          "效能与审计": "Metrics & Audit",
          "DORA 效能指标、健康水位与审计哈希链": "DORA metrics, disk/cache health, and audit hash chain",
          "成员与权限": "Members & RBAC",
          "团队 RBAC 角色、账号登录态与 API 令牌": "Team RBAC roles, local session auth, and API tokens",
          "流水线视图": "Pipelines Navigation",
          "项目读取失败：重试": "Failed to load projects: Retry",
          "环境状态与晋级": "Environments & Promotions",
          "审批门": "Approval Gate",
          "DORA 效能": "DORA Metrics",
          "审计日志": "Audit Log",
          "起步引导": "Onboarding",
          "环境与发布子视图": "Environments & Releases Subviews",
          "效能与审计子视图": "Metrics & Audit Subviews",
          "DORA 效能与健康": "DORA Metrics & Health",
          "审计日志与哈希链": "Audit Log & Hash Chain",
          "起步进度 ": "Onboarding ",
          "下一步：": "Next step: ",
          "去完成": "Complete Step",
          "查看全部": "View All",
          "暂时收起起步提示条": "Hide onboarding banner temporarily",
          "从 DeepSeek Harness 工作区或 Git 仓库新建": "Create from DeepSeek Harness workspace or Git repository",
          "视图": "View",
          "查看当前目标历史发布并一键回滚": "View target release history and rollback",
          "处理待审批的生产环境部署": "Review pending production approvals",
          "按动作/操作人检索操作审计": "Filter audit events by action or actor",
          "部署目标主机 (SSH)": "Deploy Target Hosts (SSH)",
          "直接在 CI/CD 内新增/编辑/删除多台目标主机": "Add/edit/remove SSH deploy target hosts inside CI/CD",
          "云端连接配置": "Cloud Connectivity Config",
          "配置公网地址、Webhook 与云端构建机接入": "Configure public URL, webhooks, and cloud runner onboarding",
          "切到 ": "Switch to ",
          "切换当前项目": "Switch active project",
          "（暂无项目）": "(No projects)",
          "+ 新建或接入项目…": "+ New / Attach Project…",
          "从 DeepSeek Harness 工作区或 Git 仓库新建项目": "Create or attach a project from DSH workspace or Git URL",
          "+ 新建": "+ New",
          "当前身份与权限角色（点击管理成员与 API 令牌）": "Current identity & role (click to manage members and API tokens)",
          "命令面板（⌘K / Ctrl+K）": "Command Palette (⌘K / Ctrl+K)",
          "把当前视图（含日志行定位）的地址复制到剪贴板": "Copy deep link for current view (and log line) to clipboard",
          "复制失败，请手动复制地址栏": "Copy failed; copy the URL bar manually",
          "复制链接": "Copy Link",
          "流水线": "Pipelines",
          "构建、多机发布、审批、构建主机与 RBAC 权限管理": "Builds, multi-host deploys, approvals, build runners, and RBAC access control",
          "数据来自 Host 的 /api/plugins/cicd/*；命令在 Host 本机执行，部署经 dsh-remote 的 SSH 通道送达目标机。": "Data served by Host /api/plugins/cicd/*; builds run on Host and deploys reach servers via dsh-remote SSH."
    }

    const EN_PATTERNS = [
      [/^(\d+)\s*秒$/, '$1s'],
      [/^(\d+)\s*分\s*(\d+)\s*秒$/, '$1m $2s'],
      [/^灰度\s+(\d+)\/(\d+)(?:\s*·\s*间隔\s*(\d+)s)?$/, (_, f, t, w) => 'Canary ' + f + '/' + t + (w ? ' · interval ' + w + 's' : '')],
      [/^请求 Host 失败：([\s\S]*)$/, (_, m) => 'Host request failed: ' + translateUiText(m)],
      [/^Host 返回了无法解析的响应（HTTP\s+(\d+)）$/, 'Unparseable response from Host (HTTP $1)'],
      [/^pipe\.yml 第\s*(\d+)\s*行：([\s\S]*)$/, (_, l, m) => 'pipe.yml line ' + l + ': ' + translateUiText(m)],
      [/^状态：([\s\S]*)$/, (_, s) => 'Status: ' + translateUiText(s)],
      [/^([A-Z0-9_]+)\s*·\s*第\s*(\d+)\s*行$/, '$1 · Line $2'],
      [/^触发条件：([\s\S]*)$/, 'When: $1'],
      [/^这个项目缺少可用的 pipe\.yml：([\s\S]*)$/, (_, m) => 'Missing valid pipe.yml: ' + translateUiText(m)],
      [/^计划\s*·\s*([\s\S]*)$/, 'Plan · $1'],
      [/^灰度发布：先发\s*(\d+)\s*台，等待\s*(\d+)s\s*再发其余主机$/, 'Canary deploy: ship to $1 host(s) first, wait $2s before remaining hosts'],
      [/^发布策略：([\s\S]*)$/, 'Strategy: $1'],
      [/^策略\s+([\s\S]*)$/, 'Strategy $1'],
      [/^(\d+)\s*台主机$/, '$1 host(s)'],
      [/^(\d+)\s*台$/, '$1 host(s)'],
      [/^(.+?)（生产）$/, '$1 (Prod)'],
      [/^生产主机：([\s\S]*)$/, 'Prod hosts: $1'],
      [/^生产\s+(\d+)$/, 'Prod $1'],
      [/^当前\s+([\s\S]*)$/, 'Current $1'],
      [/^保留\s+(\d+)\s*份$/, 'Keep $1'],
      [/^健康检查：([\s\S]*)$/, 'Health check: $1'],
      [/^运行详情\s*·\s*([\s\S]*)$/, 'Run Details · $1'],
      [/^运行记录（(\d+)）$/, 'Run History ($1)'],
      [/^失败原因：([\s\S]*)$/, 'Failure reason: $1'],
      [/^第一批\s*(\d+)\s*台已成功，等待\s*(\d+)s\s*后发剩余\s*(\d+)\s*台$/, 'Batch 1 ($1 host(s)) succeeded; waiting $2s for remaining $3 host(s)'],
      [/^第\s*(\d+)\s*批\s*·\s*(\d+)\s*台$/, 'Batch $1 · $2 host(s)'],
      [/^第\s*(\d+)\s*批$/, 'Batch $1'],
      [/^耗时\s+([\s\S]*)$/, (_, d) => 'Duration ' + translateUiText(d)],
      [/^依赖：([\s\S]*)$/, 'Needs: $1'],
      [/^仅\s+(\S+)\s*·\s*(\d+)\s*行$/, 'Only $1 · $2 lines'],
      [/^实时日志\s*·\s*(\d+)\s*行$/, 'Live Log · $1 lines'],
      [/^日志\s*·\s*(\d+)\s*行$/, 'Log · $1 lines'],
      [/^点击高亮第\s*(\d+)\s*行并更新分享链接$/, 'Highlight line $1 and update share link'],
      [/^部署环境：([\s\S]*)$/, 'Environment: $1'],
      [/^发布记录\s*·\s*([\s\S]*)$/, 'Releases · $1'],
      [/^（链上共\s*(\d+)\s*条(?:，被拒\s*(\d+)\s*条)?）$/, (_, n, d) => ' (' + n + ' entries' + (d ? ', ' + d + ' denied' : '') + ')'],
      [/^最近\s*(\d+)\s*条$/, 'Last $1'],
      [/^哈希链完整：重算\s*(\d+)\s*条，末条哈希\s*([\s\S]*)$/, 'Hash chain intact: verified $1 entries, head hash $2'],
      [/^哈希链在第\s*(\d+)\s*条断裂（(上一条哈希对不上|本条哈希对不上)）$/, (_, i, k) => 'Hash chain broken at #' + i + ' (' + (EN_DICT[k] || k) + ')'],
      [/^期望\s*(\S*?)…，实际\s*(\S*?)… —— 这一条之后的内容都不能再当证据。$/, 'Expected $1…, got $2… — later entries cannot be trusted.'],
      [/^这一页第\s*(\d+)\s*条，筛出\s*(\d+)\s*条，链上共\s*(\d+)\s*条$/, 'Row $1 on page · $2 matched · $3 total in chain'],
      [/^筛出\s*(\d+)\s*条(?:（链上共\s*(\d+)\s*条，只读了最近\s*(\d+)\s*条）)?；「校验哈希链」会重算最后\s*(\d+)\s*条。$/, (_, f, t, l, v) => 'Matched ' + f + ' row(s)' + (t ? ' (total ' + t + ', fetched last ' + l + ')' : '') + '; Verify checks last ' + v + '.'],
      [/^校验通过\s*·\s*([\s\S]*?)\s*·\s*(\d+)\s*个目标\s*·\s*(\d+)\s*个阶段$/, (_, n, tc, sc) => 'Valid · ' + (n === '未命名' ? 'Unnamed' : n) + ' · ' + tc + ' target(s) · ' + sc + ' stage(s)'],
      [/^(.+?)（默认）$/, '$1 (Default)'],
      [/^([\s\S]+?)\s*·\s*本机$/, '$1 · Local Host'],
      [/^(.+?)(（生产）)?\s*·\s*(已在当前目标中|点击追加到当前目标 hosts)$/, (_, h, p, tail) => h + (p ? ' (Prod)' : '') + ' · ' + (tail === '已在当前目标中' ? 'Already in target' : 'Click to append to target hosts')],
      [/^包含\s*(\d+)\s*台主机：([\s\S]*)$/, 'Includes $1 host(s): $2'],
      [/^分组\s+([^：]+)：([\s\S]*)$/, 'Group $1: $2'],
      [/^标签\s+([^：]+)：([\s\S]*)$/, 'Tag $1: $2'],
      [/^(\d+)\s*个（预览里显示为 \*\*\*）$/, '$1 configured (masked as *** in preview)'],
      [/^目标\s+([\s\S]*)$/, (_, tgt) => 'Target ' + (tgt === '无' ? 'None' : tgt)],
      [/^(\d+)\s*个阶段$/, '$1 stage(s)'],
      [/^(\d+)\s*个被条件跳过$/, '$1 skipped by condition'],
      [/^·\s*([^（]+)（触发条件：([^）]+)）$/, '· $1 (when: $2)'],
      [/^前置依赖\s+([\s\S]*)$/, 'Needs $1'],
      [/^→\s*发布到\s+([\s\S]*)$/, (_, t) => '→ Deploy to ' + (t === '默认目标' ? 'Default Target' : t)],
      [/^超时\s+(\d+)s$/, 'Timeout $1s'],
      [/^重试\s+(\d+)$/, 'Retries $1'],
      [/^变量（(\d+)）$/, 'Variables ($1)'],
      [/^流水线配置(?:\s*·\s*([\s\S]*))?$/, (_, p) => 'Pipeline Editor' + (p ? ' · ' + p : '')],
      [/^(\d+)\s*行$/, '$1 line(s)'],
      [/^(.+?)（已登记，直接在顶部切换项目）$/, '$1 (Registered — switch in topbar)'],
      [/^已存为模板\s+([\s\S]*)$/, 'Saved template $1'],
      [/^存模板失败：([\s\S]*)$/, (_, m) => 'Save template failed: ' + translateUiText(m)],
      [/^已创建\s+([\s\S]*)$/, 'Created $1'],
      [/^审批门\s*·\s*(\d+)\s*条待审批$/, 'Approval Gate · $1 pending'],
      [/^已处理（最近\s*(\d+)\s*条）$/, 'Processed (last $1)'],
      [/^角色：([\s\S]*)$/, 'Role: $1'],
      [/^方式：([\s\S]*)$/, 'Auth: $1'],
      [/^团队成员与角色权限 \(RBAC\)\s*·\s*(\d+)\s*人$/, 'Team Members & RBAC · $1 user(s)'],
      [/^全局 \*\s*·\s*([\s\S]*)$/, 'Global * · $1'],
      [/^移除\s+([^\s]+)\s+的\s+([^\s]+)\s+角色$/, 'Remove $2 role from $1'],
      [/^API 令牌\s*·\s*(\d+)\s*个$/, 'API Tokens · $1'],
      [/^旧版 RBAC 令牌（v2 兼容查看\s*·\s*(\d+)\s*条）$/, 'Legacy RBAC Tokens (v2 compat · $1)'],
      [/^校验结果：([\s\S]*)$/, 'Verify result: $1'],
      [/^校验失败：([\s\S]*)$/, (_, m) => 'Verify failed: ' + translateUiText(m)],
      [/^密钥管理\s*·\s*([^·]+)\s*·\s*(\d+)\s*条$/, (_, p, n) => 'Secrets · ' + (p.trim() === '全局' ? 'Global' : p.trim()) + ' · ' + n],
      [/^构建主机\s*·\s*(\d+)(?:\s*台)?$/, 'Build Runners · $1'],
      [/^部署目标主机\s*\(SSH\)\s*·\s*(\d+)$/, 'Deploy Hosts (SSH) · $1'],
      [/^部署目标主机（SSH）·\s*(\d+)\s*台$/, 'Deploy Target Hosts (SSH) · $1'],
      [/^(\d+)\s*台在线$/, '$1 online'],
      [/^当前项目已配置 Push 触发分支：([\s\S]*)$/, (_, b) => 'Push trigger branches: ' + (b === '全部' ? 'All' : b)],
      [/^Join Token 就绪（来自配置）$/, 'Join Token Ready (from config)'],
      [/^Join Token 就绪（已覆盖配置）$/, 'Join Token Ready (override)'],
      [/^起步引导\s*(\d+)\/(\d+)$/, 'Onboarding $1/$2'],
      [/^这\s*(\d+)\s*步都不需要先读文档：每步只给一个下一步动作，做完就自动打勾。$/, 'Complete these $1 guided steps — each auto-checks once done.'],
      [/^环境\s*·\s*([^·]+)\s*·\s*(\d+)(?:\s*·\s*(\d+)\s*个与机器不一致)?$/, (_, p, n, d) => 'Environments · ' + (p.trim() === '全局' ? 'Global' : p.trim()) + ' · ' + n + (d ? ' · ' + d + ' drifted' : '')],
      [/^部署锁\s*·\s*(\d+)\s*把(?:（含\s*(\d+)\s*把孤儿锁）)?$/, (_, n, o) => 'Deploy Locks · ' + n + (o ? ' (incl. ' + o + ' orphan)' : '')],
      [/^(.+?)\s*·\s*孤儿锁（持有运行已不在）$/, '$1 · Orphan lock (owner run no longer active)'],
      [/^运行\s+(\S+)$/, 'Run $1'],
      [/^到期\s+([\s\S]*)$/, 'Expires $1'],
      [/^全局：([\s\S]*)$/, 'Global: $1'],
      [/^⚠ 指针指向的字节已不在制品库（([^）]+)），重发与回滚都会失败$/, '⚠ Promoted digest missing from CAS ($1); re-deploy & rollback will fail'],
      [/^⚠ 机器上跑的不是晋级的那一份：([\s\S]*)$/, '⚠ Running digest differs from promoted pointer: $1'],
      [/^选择要晋级到\s+(.+?)\s+的版本$/, 'Select release to promote to $1'],
      [/^确认晋级到\s+([\s\S]*)$/, 'Confirm promote to $1'],
      [/^(\d+)\s*\/\s*(\d+)\s*次命中$/, '$1 / $2 hits'],
      [/^效能与健康\s*·\s*([\s\S]*)$/, (_, p) => 'Metrics & Health · ' + (p === '全部项目' ? 'All Projects' : p)],
      [/^近\s*(\d+)\s*天$/, 'Last $1 days'],
      [/^⚠ 工作目录磁盘可用空间不足（剩余\s*([^/]+)\s*\/\s*共\s*([^）]+)），请尽快清理制品或日志以免发布失败。$/, '⚠ Low disk space in workDir ($1 free / $2 total); prune artifacts or logs.'],
      [/^([\d.]+)\s*次\/天$/, '$1/day'],
      [/^窗口内成功\s*(\d+)\s*次\s*·\s*每周\s*([\d.]+)\s*次$/, '$1 succeeded in window · $2/week'],
      [/^中位数（(\d+)\s*个提交样本）$/, 'Median ($1 commit sample(s))'],
      [/^失败\/取消\s*(\d+)\s*次\s*·\s*总计\s*(\d+)\s*次$/, 'Failed/Cancelled $1 · Total $2'],
      [/^(\d+)\s*次故障恢复记录$/, '$1 incident recovery sample(s)'],
      [/^交付趋势（最近\s*(\d+)\s*天）$/, 'Delivery Trend (Last $1 days)'],
      [/^(.+?)\s*·\s*成功\s*(\d+)\s*\/\s*失败\s*(\d+)$/, '$1 · Succeeded $2 / Failed $3'],
      [/^P50\s+([^·]+)\s*·\s*P95\s+([^·]+)\s*·\s*峰值并发\s*(\d+)$/, 'P50 $1 · P95 $2 · Peak concurrency $3'],
      [/^(.+?)（失败\s*(\d+)\s*次）$/, '$1 (failed $2x)'],
      [/^⚠ 检测到\s*(\d+)\s*组同配置反复重跑（如\s*([^\s]+)\s*重跑\s*(\d+)\s*次），流水线可能存在不稳定因素。$/, '⚠ Detected $1 repeated config re-run group(s) (e.g. $2 ran $3x), indicating flakiness.'],
      [/^磁盘剩余\s+([\s\S]*)$/, 'Disk free $1'],
      [/^⚠ 零命中冷前缀：([\s\S]+?)（检查缓存 key 是否混入了时间戳或随机值）$/, '⚠ Cold zero-hit prefixes: $1 (check for timestamps/random values in keys)'],
      [/^([\s\S]+?)\s*·\s*(\d+)\s*个文件$/, '$1 · $2 file(s)'],
      [/^已吊销构建主机\s+([^。]+)。$/, 'Revoked runner $1.'],
      [/^正在取消运行\s+([^…]+)…$/, 'Cancelling run $1…'],
      [/^已发送取消指令：([^。]+)。$/, 'Cancel signal sent: $1.'],
      [/^正在干跑阶段\s+([^…]+)…$/, 'Dry-running stage $1…'],
      [/^(?:阶段\s+([^\s]+)\s+)?干跑完成：共\s*(\d+)\s*个阶段已展开至左侧计划区（未执行真实命令）。$/, (_, st, c) => (st ? 'Stage ' + st + ' dry-run done: ' : 'Dry-run done: ') + c + ' stage(s) expanded into Plan pane (no live commands ran).'],
      [/^运行(?:已记录：([^(]+)（([^）]+)）|请求已提交)。$/, (_, id, st) => id ? 'Run recorded: ' + id + ' (' + translateUiText(st) + ').' : 'Run request submitted.'],
      [/^正在回滚到\s+([^…]+)…$/, 'Rolling back to $1…'],
      [/^已回滚到\s+([\s\S]+)。$/, 'Rolled back to $1.'],
      [/^已通过审批：([\s\S]*)$/, 'Approved: $1'],
      [/^已拒绝审批：([\s\S]*)$/, 'Rejected: $1'],
      [/^(\S+)（([^）]+)）$/, '$1 ($2)'],
      [/^已强制释放部署锁：([\s\S]*)$/, 'Force-released deploy lock: $1'],
      [/^已清理\s*(\d+)\s*把孤儿部署锁。$/, 'Cleaned $1 orphan deploy lock(s).'],
      [/^已将\s*(\S+)\s*的摘要\s*(\S+)\s*晋级至\s*(\S+)。$/, 'Promoted $1 digest $2 to $3.'],
      [/^已添加成员\s*([\s\S]+)。$/, 'Added member $1.'],
      [/^已更新角色为\s*([\s\S]+)。$/, 'Updated role to $1.'],
      [/^已移除\s*(\S+)\s*的项目角色。$/, 'Removed $1 project role.'],
      [/^已将项目\s*(\S+)\s*从流水线列表移出（本地源码文件未受影响）。$/, 'Removed project $1 from pipelines list (local files untouched).'],
      [/^保存目标主机失败（HTTP\s+(\d+)）$/, 'Failed to save deploy host (HTTP $1)'],
      [/^已保存部署目标主机\s*([^。]+)。$/, 'Saved deploy host $1.'],
      [/^已删除部署目标主机\s*([^。]+)。$/, 'Deleted deploy host $1.'],
      [/^已创建管理员账号\s*(\S+)\s*并自动登录。$/, 'Created admin account $1 and signed in.'],
      [/^已登录账号\s*([\s\S]*)$/, 'Signed in as $1'],
      [/^已签发 API 令牌：([\s\S]*)$/, 'Minted API token: $1'],
      [/^已保存密钥\s*([\s\S]*)$/, 'Saved secret $1'],
      [/^已保存\s+([\s\S]*)$/, 'Saved $1'],
      [/^保存失败：([\s\S]*)$/, (_, m) => 'Save failed: ' + translateUiText(m)],
      [/^(\d+)\s*个 webhook：成功\s*(\d+)\s*\/\s*失败\s*(\d+)$/, '$1 webhook(s): succeeded $2 / failed $3'],
      [/^测试通知失败：([\s\S]*)$/, (_, m) => 'Test notify failed: ' + translateUiText(m)],
      [/^pipe\.yml 还有未保存的改动，要在(.+?)前保存吗？$/, (_, lbl) => 'pipe.yml has unsaved changes; save before ' + translateUiText(lbl) + '?'],
      [/^(这个回滚|这次发布)会动到生产主机，确认后才真正执行。$/, (_, kind) => (kind === '这个回滚' ? 'This rollback' : 'This deploy') + ' modifies production hosts. Confirm before proceeding.'],
      [/^受影响主机：([\s\S]*)$/, (_, h) => 'Affected hosts: ' + (EN_DICT[h] || h)],
      [/^(\S+)（离线）$/, '$1 (Offline)'],
      [/^将执行命令并部署到\s*([^（。]+?)(?:（构建主机：([^）]+)）)?。10 秒内再点「确认运行」，或按 Esc 取消。$/, (_, t, r) => 'Will run & deploy to ' + t + (r ? ' (runner: ' + r + ')' : '') + '. Click "Confirm Run" within 10s, or Esc to cancel.'],
      [/^复制失败，请手动复制：([\s\S]*)$/, 'Copy failed; copy manually: $1'],
      [/^起步进度\s*(\d+)\/(\d+)$/, 'Onboarding $1/$2'],
      [/^下一步：([\s\S]*)$/, (_, x) => 'Next step: ' + translateUiText(x)],
      [/^切到\s+([\s\S]*)$/, 'Switch to $1'],
    ]

    function translateUiText(value) {
      if (typeof value !== 'string' || activeLang !== 'en') return value
      if (Object.prototype.hasOwnProperty.call(EN_DICT, value)) return EN_DICT[value]
      if (!/[\u4e00-\u9fff]/.test(value)) return value
      for (let i = 0; i < EN_PATTERNS.length; i += 1) {
        const [re, rep] = EN_PATTERNS[i]
        if (re.test(value)) return value.replace(re, rep)
      }
      return value
    }

    function translateChildren(items) {
      return items.map((child) => {
        if (typeof child === 'string') return translateUiText(child)
        if (Array.isArray(child)) return translateChildren(child)
        return child
      })
    }

    const rawH = React.createElement
    function h(type, props, ...children) {
      if (activeLang !== 'en') return rawH(type, props, ...children)
      let nextProps = props
      if (props && typeof props === 'object') {
        const uiKeys = ['title', 'placeholder', 'aria-label', 'alt']
        for (let i = 0; i < uiKeys.length; i += 1) {
          const k = uiKeys[i]
          if (typeof props[k] === 'string' && /[\u4e00-\u9fff]/.test(props[k])) {
            if (nextProps === props) nextProps = { ...props }
            nextProps[k] = translateUiText(props[k])
          }
        }
      }
      const cls = props && typeof props.className === 'string' ? props.className : ''
      const preserveRaw = type === 'pre' || type === 'code' || type === 'textarea'
        || Boolean(props && props['data-no-i18n'])
        || /\bcicd-log-text\b/.test(cls)
      const nextChildren = preserveRaw ? children : translateChildren(children)
      return rawH(type, nextProps, ...nextChildren)
    }


    const STYLE_ID = '@hongmaple0820/dsh-cicd/page.css'
    /** 左侧栏全局面板的 id / `main` 槽 key。 */
    const PANEL_ID = 'cicd'
    /** Host 路由前缀与鉴权头（Host 端要求带上，避免被当作浏览器随手请求）。 */
    const API_BASE = '/api/plugins/cicd'
    const REQUEST_HEADERS = { accept: 'application/json', 'x-dsh-cicd': '1' }
    /** 有 running / queued 的运行时的轮询间隔。 */
    const POLL_MS = 2000
    /** 运行列表默认条数与日志 tail 行数。 */
    const RUN_LIMIT = 30
    const LOG_TAIL = 200
    /** 「运行」与「回滚」的二次确认窗口。 */
    const CONFIRM_MS = 10000
    const ROLLBACK_CONFIRM_MS = 8000
    /** v0.6 B：测试通知是外发动作，按任务书要求 8 秒二次确认。 */
    const NOTIFY_CONFIRM_MS = 8000
    /** v0.6 C：审计条数候选（Host 端 limit 允许 1..200）。 */
    const AUDIT_LIMITS = [50, 100, 200]
    const AUDIT_DEFAULT_LIMIT = 50
    const RBAC_ROLES = [
      { id: 'viewer', label: 'viewer · 只读查看' },
      { id: 'operator', label: 'operator · 运行与回滚' },
      { id: 'admin', label: 'admin · 环境·密钥·主机' },
      { id: 'owner', label: 'owner · 成员与全权' },
    ]
    /** 宿主 client 服务引用（经 Cordis ctx.inject 可选注入），用于读取真实工作区与切换宿主面板。 */
    let dshHostClientCtx = null
    let dshSessionsSvc = null
    let dshUiWorkspaceSvc = null
    let dshLayoutSvc = null
    const PUBLIC_URL_STORAGE_KEY = 'dsh.cicd.publicUrl'

    function readPublicOrigin() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const saved = String(window.localStorage.getItem(PUBLIC_URL_STORAGE_KEY) || '').trim().replace(/\/+$/, '')
          if (saved) return saved
        }
      } catch (error) { /* ignore */ }
      try {
        if (typeof window !== 'undefined' && window.location && window.location.origin) {
          return String(window.location.origin).replace(/\/+$/, '')
        }
      } catch (error) { /* ignore */ }
      return 'http://127.0.0.1:17173'
    }

    function writePublicOrigin(rawUrl) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const clean = String(rawUrl || '').trim().replace(/\/+$/, '')
          if (clean) window.localStorage.setItem(PUBLIC_URL_STORAGE_KEY, clean)
          else window.localStorage.removeItem(PUBLIC_URL_STORAGE_KEY)
        }
      } catch (error) { /* ignore */ }
    }

    /** 从 DSH 宿主 client 服务（uiWorkspace / sessions）安全采集工作区目录列表。 */
    function collectClientWorkspaces() {
      const found = []
      const seen = new Set()
      const pushDir = (rawDir, labelHint) => {
        const dirText = typeof rawDir === 'string' ? rawDir.trim() : ''
        if (!dirText) return
        const normKey = dirText.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
        if (!normKey || seen.has(normKey)) return
        seen.add(normKey)
        const segs = dirText.replace(/\\/g, '/').replace(/\/+$/, '').split('/').filter(Boolean)
        found.push({
          name: (typeof labelHint === 'string' && labelHint.trim()) || segs[segs.length - 1] || dirText,
          path: dirText,
          hasPipe: false,
          isGit: false,
          registered: false,
          source: 'dsh-client',
        })
      }
      const clientCtx = dshHostClientCtx
      try {
        const uiWs = dshUiWorkspaceSvc || (clientCtx && typeof clientCtx.get === 'function' ? clientCtx.get('uiWorkspace') : null)
        if (uiWs) {
          const snap = typeof uiWs.getSnapshot === 'function' ? uiWs.getSnapshot() : uiWs
          if (typeof snap === 'string') pushDir(snap)
          else if (snap && typeof snap === 'object') {
            pushDir(snap.cwd || snap.workspace || snap.workingDirectory || snap.projectPath || snap.path || snap.root, snap.name)
            const listVal = snap.items || snap.workspaces || snap.recent
            if (Array.isArray(listVal)) {
              for (const entry of listVal) {
                if (typeof entry === 'string') pushDir(entry)
                else if (entry && typeof entry === 'object') {
                  pushDir(entry.cwd || entry.workspace || entry.path || entry.root, entry.name)
                }
              }
            }
          }
        }
      } catch (error) { /* ignore */ }
      try {
        const sessSvc = dshSessionsSvc || (clientCtx && typeof clientCtx.get === 'function' ? clientCtx.get('sessions') : null)
        const snap = sessSvc && sessSvc.list && typeof sessSvc.list.getSnapshot === 'function' ? sessSvc.list.getSnapshot() : null
        const byId = snap && snap.byId && typeof snap.byId === 'object' ? snap.byId : null
        if (byId) {
          for (const sess of Object.values(byId)) {
            if (!sess || typeof sess !== 'object') continue
            pushDir(sess.cwd || sess.workspace || sess.workingDirectory || sess.projectPath || sess.workDir, sess.workspaceName || '')
          }
        }
      } catch (error) { /* ignore */ }
      return found
    }

    /** 跳转到同宿主的 @hongmaple0820/dsh-remote「远程主机」侧栏面板；优先走宿主 layout 服务，缺失时回退 DOM 点击。 */
    function openRemotePanel() {
      try {
        if (dshLayoutSvc && typeof dshLayoutSvc.selectPanel === 'function') {
          dshLayoutSvc.selectPanel('remote')
          return true
        }
      } catch (error) { /* fallback to DOM */ }
      try {
        if (typeof document === 'undefined') return false
        const marker = document.querySelector('[data-dsh-panel-entry="remote"]')
        const btn = marker && typeof marker.closest === 'function' ? marker.closest('button') : null
        if (btn && typeof btn.click === 'function') {
          btn.click()
          return true
        }
      } catch (error) { /* ignore */ }
      return false
    }

    /** 去掉 YAML 值尾部的行内注释（保留引号内的 #）。 */
    function stripYamlInlineComment(valText) {
      let quote = ''
      for (let i = 0; i < valText.length; i += 1) {
        const ch = valText[i]
        if (quote) {
          if (ch === '\\' && quote === '"') { i += 1; continue }
          if (ch === quote) quote = ''
        } else if (ch === '"' || ch === "'") {
          quote = ch
        } else if (ch === '#' && (i === 0 || /\s/.test(valText[i - 1]))) {
          return valText.slice(0, i).trim()
        }
      }
      return valText.trim()
    }

    /** 双引号 shell 参数转义（防止命令中含特殊字符或换行导致断裂）。 */
    function escapeShellDouble(valText) {
      return String(valText || '').replace(/[\r\n]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/`/g, '\\`')
    }

    /** 向 pipe.yml 中指定 target 的 hosts 列表追加主机或选择器（保留换行符与缩进，自动去重）。 */
    function appendHostToPipeSource(srcText, targetKey, hostToken) {
      const tokenStr = String(hostToken || '').trim()
      if (!tokenStr) return { changed: false, source: srcText }
      const rawStr = String(srcText || '')
      const eol = /\r\n/.test(rawStr) ? '\r\n' : '\n'
      const rawLines = rawStr.replace(/\r\n/g, '\n').split('\n')
      let targetsIdx = -1
      let targetsIndent = 0
      for (let i = 0; i < rawLines.length; i += 1) {
        const m = rawLines[i].match(/^(\s*)targets\s*:\s*(?:#.*)?$/)
        if (m) {
          targetsIdx = i
          targetsIndent = m[1].length
          break
        }
      }
      if (targetsIdx < 0) {
        const tName = targetKey || 'prod'
        const trimmed = rawStr.replace(/\s*$/, '')
        const appended = (trimmed ? trimmed + eol + eol : '') + 'targets:' + eol + '  ' + tName + ':' + eol + '    hosts: [' + tokenStr + ']' + eol
        return { changed: true, source: appended }
      }
      // 找目标块范围
      let blockStart = -1
      let blockIndent = -1
      let firstTargetStart = -1
      let firstTargetIndent = -1
      for (let i = targetsIdx + 1; i < rawLines.length; i += 1) {
        const line = rawLines[i]
        if (!line.trim() || /^\s*#/.test(line)) continue
        const indent = line.match(/^(\s*)/)[1].length
        if (indent <= targetsIndent) break
        if (firstTargetStart < 0) {
          const fm = line.match(/^(\s*)([A-Za-z0-9_.-]+)\s*:\s*(?:#.*)?$/)
          if (fm) {
            firstTargetStart = i
            firstTargetIndent = fm[1].length
          }
        }
        if (targetKey) {
          const tm = line.match(/^(\s*)([A-Za-z0-9_.-]+)\s*:\s*(?:#.*)?$/)
          if (tm && tm[2] === targetKey && (firstTargetIndent < 0 || tm[1].length === firstTargetIndent)) {
            blockStart = i
            blockIndent = tm[1].length
            break
          }
        }
      }
      // 仅在未指定 targetKey 时回退首个 target，避免误改其他环境（如 prod）。
      if (blockStart < 0 && !targetKey && firstTargetStart >= 0) {
        blockStart = firstTargetStart
        blockIndent = firstTargetIndent
      }
      if (blockStart < 0) {
        const tName = targetKey || 'prod'
        const pad = ' '.repeat(firstTargetIndent >= 0 ? firstTargetIndent : targetsIndent + 2)
        rawLines.splice(targetsIdx + 1, 0, pad + tName + ':', pad + '  hosts: [' + tokenStr + ']')
        return { changed: true, source: rawLines.join(eol) }
      }
      let blockEnd = rawLines.length
      let propIndent = -1
      for (let i = blockStart + 1; i < rawLines.length; i += 1) {
        const line = rawLines[i]
        if (!line.trim() || /^\s*#/.test(line)) continue
        const indent = line.match(/^(\s*)/)[1].length
        if (indent <= blockIndent) {
          blockEnd = i
          break
        }
        if (propIndent < 0) propIndent = indent
      }
      if (propIndent < 0) propIndent = blockIndent + 2
      for (let i = blockStart + 1; i < blockEnd; i += 1) {
        const hm = rawLines[i].match(/^(\s*)hosts\s*:\s*(.*)$/)
        if (!hm || hm[1].length !== propIndent) continue
        const rhsClean = stripYamlInlineComment(hm[2])
        // 行内数组 hosts: [a, b]
        if (rhsClean.startsWith('[') && rhsClean.endsWith(']')) {
          const inner = rhsClean.slice(1, -1).trim()
          const curList = inner ? inner.split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : []
          if (curList.includes(tokenStr)) return { changed: false, source: srcText }
          curList.push(tokenStr)
          rawLines[i] = hm[1] + 'hosts: [' + curList.join(', ') + ']'
          return { changed: true, source: rawLines.join(eol) }
        }
        // 单行标量 hosts: prod-1
        if (rhsClean) {
          const singleVal = rhsClean.replace(/^['"]|['"]$/g, '')
          if (singleVal === tokenStr) return { changed: false, source: srcText }
          rawLines[i] = hm[1] + 'hosts: [' + singleVal + ', ' + tokenStr + ']'
          return { changed: true, source: rawLines.join(eol) }
        }
        // 多行序列 hosts:\n      - a
        let seqEnd = i + 1
        let itemPad = ' '.repeat(propIndent + 2)
        for (let j = i + 1; j < blockEnd; j += 1) {
          const sub = rawLines[j]
          if (!sub.trim() || /^\s*#/.test(sub)) continue
          const subIndent = sub.match(/^(\s*)/)[1].length
          if (subIndent <= propIndent) break
          const sm = sub.match(/^(\s*)-\s+(.+?)\s*$/)
          if (sm) {
            itemPad = sm[1]
            const existingVal = stripYamlInlineComment(sm[2]).replace(/^['"]|['"]$/g, '')
            if (existingVal === tokenStr) return { changed: false, source: srcText }
          }
          seqEnd = j + 1
        }
        rawLines.splice(seqEnd, 0, itemPad + '- ' + tokenStr)
        return { changed: true, source: rawLines.join(eol) }
      }
      // target 下还没有 hosts 字段，在 target 标题下一行插入
      rawLines.splice(blockStart + 1, 0, ' '.repeat(propIndent) + 'hosts: [' + tokenStr + ']')
      return { changed: true, source: rawLines.join(eol) }
    }

    /** 在 pipe.yml 的指定 target 块内设置单值标量字段（如 runtime / onHostFailure），保留缩进与换行符。 */
    function setTargetFieldInPipeSource(srcText, targetKey, fieldKey, fieldVal) {
      const fKey = String(fieldKey || '').trim()
      const fVal = String(fieldVal || '').trim()
      if (!fKey || !fVal) return { changed: false, source: srcText }
      const rawStr = String(srcText || '')
      const eol = /\r\n/.test(rawStr) ? '\r\n' : '\n'
      const rawLines = rawStr.replace(/\r\n/g, '\n').split('\n')
      let targetsIdx = -1
      let targetsIndent = 0
      for (let i = 0; i < rawLines.length; i += 1) {
        const m = rawLines[i].match(/^(\s*)targets\s*:\s*(?:#.*)?$/)
        if (m) { targetsIdx = i; targetsIndent = m[1].length; break }
      }
      if (targetsIdx < 0) return { changed: false, source: srcText }
      let blockStart = -1
      let blockIndent = -1
      let firstTargetStart = -1
      let firstTargetIndent = -1
      for (let i = targetsIdx + 1; i < rawLines.length; i += 1) {
        const line = rawLines[i]
        if (!line.trim() || /^\s*#/.test(line)) continue
        const indent = line.match(/^(\s*)/)[1].length
        if (indent <= targetsIndent) break
        const tm = line.match(/^(\s*)([A-Za-z0-9_.-]+)\s*:\s*(?:#.*)?$/)
        if (tm && firstTargetStart < 0) { firstTargetStart = i; firstTargetIndent = tm[1].length }
        if (targetKey && tm && tm[2] === targetKey && (firstTargetIndent < 0 || tm[1].length === firstTargetIndent)) {
          blockStart = i; blockIndent = tm[1].length; break
        }
      }
      if (blockStart < 0 && !targetKey && firstTargetStart >= 0) {
        blockStart = firstTargetStart; blockIndent = firstTargetIndent
      }
      if (blockStart < 0) return { changed: false, source: srcText }
      let blockEnd = rawLines.length
      let propIndent = -1
      for (let i = blockStart + 1; i < rawLines.length; i += 1) {
        const line = rawLines[i]
        if (!line.trim() || /^\s*#/.test(line)) continue
        const indent = line.match(/^(\s*)/)[1].length
        if (indent <= blockIndent) { blockEnd = i; break }
        if (propIndent < 0) propIndent = indent
      }
      if (propIndent < 0) propIndent = blockIndent + 2
      const fieldRe = new RegExp('^(\\s*)' + fKey + '\\s*:\\s*(.*)$')
      for (let i = blockStart + 1; i < blockEnd; i += 1) {
        const fm = rawLines[i].match(fieldRe)
        if (!fm || fm[1].length !== propIndent) continue
        if (stripYamlInlineComment(fm[2]) === fVal) return { changed: false, source: srcText }
        rawLines[i] = fm[1] + fKey + ': ' + fVal
        return { changed: true, source: rawLines.join(eol) }
      }
      rawLines.splice(blockStart + 1, 0, ' '.repeat(propIndent) + fKey + ': ' + fVal)
      return { changed: true, source: rawLines.join(eol) }
    }

    const CSS = `
.cicd-page{
  --cicd-ease-out:cubic-bezier(0.22,1,0.36,1);
  --cicd-ease-io:cubic-bezier(0.42,0,0.58,1);
  --cicd-ease-spring:cubic-bezier(0.34,1.36,0.64,1);
  --cicd-dur-instant:90ms;
  --cicd-dur-fast:150ms;
  --cicd-dur-base:220ms;
  --cicd-dur-slow:360ms;
  display:flex;flex-direction:column;box-sizing:border-box;width:100%;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px
}
@keyframes cicd-pulse{0%,100%{opacity:.48}50%{opacity:.92}}
@keyframes cicd-enter{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
@keyframes cicd-reveal{from{opacity:0;transform:translateY(-6px) scaleY(.96)}to{opacity:1;transform:translateY(0) scaleY(1)}}
@keyframes cicd-slide-in{from{opacity:0;transform:translateX(-4px)}to{opacity:1;transform:translateX(0)}}
@keyframes cicd-mask-in{from{opacity:0}to{opacity:1}}
@keyframes cicd-palette-in{from{opacity:0;transform:scale(.96) translateY(-8px)}to{opacity:1;transform:scale(1) translateY(0)}}
@keyframes cicd-breathe{0%,100%{opacity:.45;transform:scale(.9)}50%{opacity:1;transform:scale(1.15)}}
@keyframes cicd-badge-pop{from{transform:scale(.92)}to{transform:scale(1)}}
@keyframes cicd-bar-x{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes cicd-bar-y{from{transform:scaleY(0)}to{transform:scaleY(1)}}

.cicd-num{font-variant-numeric:tabular-nums}
.cicd-view-stage{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;animation:cicd-enter var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-palette-mask{position:fixed;inset:0;z-index:60;background:var(--dsw-alias-bg-mask, rgba(0,0,0,.28));backdrop-filter:blur(2px);display:flex;align-items:flex-start;justify-content:center;padding-top:12vh;animation:cicd-mask-in var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-palette{box-sizing:border-box;width:min(560px,92vw);max-height:62vh;display:flex;flex-direction:column;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 10px);background:var(--dsw-alias-bg-layer-1);box-shadow:0 16px 48px rgba(0,0,0,.24);overflow:hidden;animation:cicd-palette-in var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-palette-input{box-sizing:border-box;width:100%;height:40px;padding:0 14px;border:0;border-bottom:.5px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-primary);font-size:13px;outline:none}
.cicd-palette-list{margin:0;padding:4px 0;list-style:none;overflow:auto}
.cicd-palette-item{display:flex;align-items:baseline;gap:8px;padding:7px 14px;cursor:pointer;color:var(--dsw-alias-label-primary);font-size:12.5px;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),box-shadow var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-palette-item.is-active{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary)}
.cicd-palette-kind{flex:0 0 auto;color:var(--dsw-alias-label-tertiary);font-size:11px}
.cicd-palette-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cicd-palette-hint{flex:0 0 auto;color:var(--dsw-alias-label-tertiary);font-size:11px}
.cicd-palette-empty{padding:14px 14px;color:var(--dsw-alias-label-tertiary);font-size:12px}
.cicd-palette-foot{padding:6px 14px;border-top:.5px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary);font-size:11px}

.cicd-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:none;padding:9px 16px;border-bottom:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base)}
.cicd-toolbar-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.cicd-toolbar-spacer{flex:1 1 auto;min-width:0}
.cicd-label{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;white-space:nowrap}
.cicd-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.cicd-select{appearance:auto;box-sizing:border-box;height:28px;max-width:190px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),background-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-select:hover:not(:disabled){border-color:var(--dsw-alias-border-l4)}
.cicd-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.cicd-select:disabled{opacity:.55;cursor:default}
.cicd-button{appearance:none;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;white-space:nowrap;cursor:pointer;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),border-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out),opacity var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.cicd-button:active:not(:disabled){transform:scale(.97)}
.cicd-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.cicd-button:disabled{opacity:.55;cursor:default}
.cicd-button[aria-pressed="true"]{border-color:var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
.cicd-button-primary{border-color:transparent;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.cicd-button-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);opacity:.9}
.cicd-button-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.cicd-button-danger:hover:not(:disabled){background:var(--dsw-alias-state-error-bg,rgba(255,59,48,.08));color:var(--dsw-alias-state-error-primary)}
.cicd-button-armed{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-state-error-bg,rgba(255,59,48,.1));color:var(--dsw-alias-state-error-primary);font-weight:500;animation:cicd-badge-pop var(--cicd-dur-fast) var(--cicd-ease-spring)}
.cicd-button-disarm{height:24px;padding:0 7px;font-size:11.5px;color:var(--dsw-alias-label-tertiary);animation:cicd-slide-in var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-button-sm{height:24px;padding:0 8px;font-size:11.5px;line-height:22px}
.cicd-arm-group{display:inline-flex;align-items:center;gap:4px}
.cicd-hint{flex:1 1 100%;color:var(--dsw-alias-state-warn-primary);font-size:12px;line-height:18px;transform-origin:top;animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-project-select,.cicd-target-select{min-width:124px}
.cicd-run-now,.cicd-view-releases,.cicd-dry-run{min-width:64px}
.cicd-plan-open,.cicd-plan-close{min-width:52px}
.cicd-plan-close{height:24px;padding:0 8px;font-size:11.5px}
.cicd-refresh{min-width:52px}
.cicd-step-wrap{display:block}
.cicd-poll{display:inline-flex;align-items:center;gap:5px;color:var(--dsw-alias-label-dimmed);font-size:11.5px;line-height:16px;white-space:nowrap}
.cicd-poll-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-brand-primary);animation:cicd-breathe 1.6s var(--cicd-ease-io) infinite}
.cicd-columns{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(225px,.95fr) minmax(300px,1.25fr) minmax(235px,.95fr);gap:12px;box-sizing:border-box;padding:12px 16px 14px;overflow:hidden}
.cicd-col{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1)}
.cicd-col-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}
.cicd-col-head-actions{display:inline-flex;align-items:center;gap:6px;flex:none}
.cicd-col-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:12.5px;font-weight:600;line-height:18px}
.cicd-col-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px;padding:8px}
.cicd-project{margin:0 0 2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}
.cicd-project-path{margin:0 0 4px;color:var(--dsw-alias-label-dimmed);font-size:11.5px;line-height:16px;overflow-wrap:anywhere}
.cicd-target-row{appearance:none;box-sizing:border-box;display:flex;flex-direction:column;gap:2px;width:100%;padding:7px 9px;border:.5px solid transparent;border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:18px;text-align:left;cursor:pointer;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),border-color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-target-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.cicd-target-row:active{transform:scale(.99)}
.cicd-target-row:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.cicd-target-row.is-active{border-color:var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3)}
.cicd-target-name{display:block;font-weight:600}
.cicd-target-meta{display:block;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cicd-target-health{display:block;color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-target-current{display:block;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px}
.cicd-source-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
.cicd-run-row{appearance:none;box-sizing:border-box;display:flex;flex-direction:column;gap:3px;width:100%;padding:7px 9px;border:.5px solid transparent;border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:18px;text-align:left;cursor:pointer;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),border-color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-run-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.cicd-run-row:active{transform:scale(.99)}
.cicd-run-row:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.cicd-run-row.is-active{border-color:var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3)}
.cicd-run-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.cicd-run-id{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:11.5px}
.cicd-run-meta{color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cicd-run-error{color:var(--dsw-alias-state-error-primary);font-size:11.5px;line-height:16px;overflow-wrap:anywhere}
.cicd-status{flex:none;display:inline-flex;align-items:center;gap:4px;height:19px;padding:0 7px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500;line-height:17px;white-space:nowrap;font-variant-numeric:tabular-nums;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out),background-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-status.is-queued{color:var(--dsw-alias-label-secondary)}
.cicd-status.is-running{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent);color:var(--dsw-alias-brand-primary)}
.cicd-status.is-success,.cicd-status.is-elite,.cicd-status.is-allow{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,transparent);color:var(--dsw-alias-state-success-primary)}
.cicd-status.is-failed,.cicd-status.is-low,.cicd-status.is-deny{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);color:var(--dsw-alias-state-error-primary)}
.cicd-status.is-high{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);color:var(--dsw-alias-brand-primary)}
.cicd-status.is-medium,.cicd-status.is-waiting,.cicd-status.is-error{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);color:var(--dsw-alias-state-warn-primary)}
.cicd-status.is-canceled,.cicd-status.is-skipped{color:var(--dsw-alias-label-dimmed)}
.cicd-detail{display:flex;flex-direction:column;gap:10px;padding:2px;animation:cicd-enter var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-detail-meta{display:grid;grid-template-columns:repeat(auto-fit, minmax(120px, 1fr));gap:6px 12px;margin:0;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2)}
.cicd-detail-meta dt{color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-detail-meta dd{margin:0;color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;overflow-wrap:anywhere}
.cicd-detail-failure{margin:0;padding:8px 10px;border:.5px solid var(--dsw-alias-state-error-primary);border-radius:var(--dsw-radius-sm, 6px);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:17px;overflow-wrap:anywhere}
.cicd-section-title{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:600}
.cicd-stages{display:flex;flex-direction:column;gap:6px}
.cicd-stage{border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);padding:6px 8px}
.cicd-stage-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}
.cicd-stage-name{color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;font-weight:600;overflow-wrap:anywhere}
.cicd-step{display:flex;align-items:baseline;gap:8px;padding:2px 0}
.cicd-step-index{flex:none;color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-step-name{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px;overflow-wrap:anywhere}
.cicd-step-cmd{display:block;margin:2px 0 4px 26px;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px;white-space:pre-wrap;overflow-wrap:anywhere}
.cicd-step-flag{flex:none;color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px;white-space:nowrap}
/* v3.0-P6-4：日志窗口固定高度 + 内部虚拟滚动。10 万行时只渲染可见的那几十行。 */
.cicd-log{position:relative;margin:0;padding:0;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);height:320px;overflow:auto;overscroll-behavior:contain;--cicd-log-line-height:16px}
.cicd-log-canvas{position:relative;margin:0;padding:0;width:100%}
.cicd-log-window{position:absolute;top:0;left:0;right:0;will-change:transform}
.cicd-log-line{display:flex;align-items:baseline;margin:0;padding:0 10px 0 0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:var(--cicd-log-line-height);height:var(--cicd-log-line-height);white-space:pre;overflow:hidden;text-overflow:clip;box-sizing:border-box;transition:background-color var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-log-line:hover{background:var(--dsw-alias-interactive-bg-hover)}
.cicd-log-lineno{flex:none;width:44px;padding:0 8px 0 4px;text-align:right;color:var(--dsw-alias-label-dimmed);user-select:none;cursor:pointer;font-size:10.5px;font-variant-numeric:tabular-nums}
.cicd-log-lineno:hover{color:var(--dsw-alias-brand-primary)}
.cicd-log-text{flex:1 1 auto;min-width:0}
.cicd-log-line.is-log-err{box-shadow:inset 2px 0 0 var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.cicd-log-line.is-hit{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.cicd-log-line.is-hit .cicd-log-lineno{color:var(--dsw-alias-bg-base);opacity:.8}
.cicd-log-search{display:flex;align-items:center;gap:4px;min-width:0}
.cicd-log-search-input{box-sizing:border-box;height:24px;width:146px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;line-height:22px;outline:none;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),width var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-log-search-input:focus{border-color:var(--dsw-alias-brand-primary)}
.cicd-log-search-count{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;white-space:nowrap}
.cicd-log-line.is-highlight{border-radius:3px;background:var(--dsw-alias-state-warn-bg, rgba(255,159,10,.16));color:var(--dsw-alias-label-primary)}
.cicd-note{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:17px}
.cicd-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:18px 10px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;text-align:center;animation:cicd-enter var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-empty-icon{font-size:16px;line-height:20px;opacity:.75}
.cicd-empty.is-select .cicd-empty-icon{color:var(--dsw-alias-brand-primary);opacity:1}
.cicd-empty.is-unavailable .cicd-empty-icon{color:var(--dsw-alias-state-warn-primary, var(--dsw-alias-label-secondary));opacity:1}
.cicd-empty-title{color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:18px;font-weight:600}
.cicd-empty-text{max-width:52ch}
.cicd-empty-hint{color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:16px;max-width:52ch}
.cicd-empty-action{margin-top:4px}
.cicd-log-placeholder{display:flex;align-items:center;justify-content:center;height:100%}
.cicd-nav-loading{padding:6px 12px;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px}
.cicd-nav-retry{margin:6px 10px;padding:4px 8px;border:.5px solid var(--dsw-alias-state-error-primary);border-radius:var(--dsw-radius-sm, 6px);background:transparent;color:var(--dsw-alias-state-error-primary);font:inherit;font-size:11.5px;line-height:16px;cursor:pointer}
.cicd-loading{display:flex;flex-direction:column;gap:6px;padding:10px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.cicd-loading-text{display:flex;align-items:center;gap:8px}
.cicd-skeleton-list{display:flex;flex-direction:column;gap:6px}
.cicd-skeleton{width:100%;height:34px;border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-skeleton, var(--dsw-alias-bg-layer-2));animation:cicd-pulse 1.4s var(--cicd-ease-io) infinite}
.cicd-error{display:flex;flex-direction:column;gap:4px;padding:9px 10px;border:.5px solid var(--dsw-alias-state-error-primary);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);animation:cicd-enter var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-error-title{color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;font-weight:600}
.cicd-error-message{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:17px;overflow-wrap:anywhere}
.cicd-error-code{color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-error-hint{color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:16px}
.cicd-error-retry{align-self:flex-start;margin-top:2px}
.cicd-action{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px;margin:8px 16px 0;transform-origin:top;animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-action.is-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.cicd-action.is-ok{border-color:var(--dsw-alias-state-success-primary)}
.cicd-action-body{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto}
.cicd-action-message{color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.cicd-action-close{appearance:none;flex:none;width:22px;height:22px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-tertiary);font-size:14px;line-height:22px;cursor:pointer;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-action-close:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.cicd-plan{flex:none;display:flex;flex-direction:column;gap:8px;margin:0;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);transform-origin:top;animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-plan-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.cicd-plan-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:12.5px;font-weight:600;line-height:18px}
.cicd-host-chip.is-prod{border-color:var(--dsw-alias-state-warn-primary)}
.cicd-host-prod-icon{font-size:10px;line-height:14px}
.cicd-host-count{flex:none;display:inline-flex;align-items:center;height:20px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xs,4px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary);font-size:10.5px;line-height:14px;white-space:nowrap}
.cicd-target-strategy{flex:none;display:inline-flex;align-items:center;height:16px;padding:0 5px;border:.5px solid var(--dsw-alias-border-l3);border-radius:4px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:14px}
.cicd-releases{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;padding:12px 16px 14px;overflow:hidden}
.cicd-releases-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px}
.cicd-table-wrap{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1)}
.cicd-table{width:100%;border-collapse:collapse;font-size:12px;line-height:18px}
.cicd-table th{position:sticky;top:0;z-index:1;padding:7px 10px;text-align:left;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:11.5px;font-weight:600;background:var(--dsw-alias-bg-layer-2);border-bottom:.5px solid var(--dsw-alias-border-l1)}
.cicd-table td{padding:6px 10px;color:var(--dsw-alias-label-secondary);border-bottom:.5px solid var(--dsw-alias-border-l1);overflow-wrap:anywhere;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-table tbody tr:hover td{background:var(--dsw-alias-interactive-bg-hover)}
.cicd-release-row.is-active td{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.cicd-release-cell{white-space:nowrap}
.cicd-release-cell.cicd-release-id{max-width:200px;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-primary)}
.cicd-release-act{text-align:right;white-space:nowrap}
.cicd-rollback{appearance:none;box-sizing:border-box;height:24px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs, 4px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;line-height:16px;white-space:nowrap;cursor:pointer;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),border-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-rollback:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.cicd-rollback:active:not(:disabled){transform:scale(.97)}
.cicd-rollback.is-armed{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-state-error-bg,rgba(255,59,48,.1));color:var(--dsw-alias-state-error-primary);font-weight:500}
.cicd-footer{flex:none;padding:4px 16px 8px;color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:16px}
.cicd-project-picker{min-width:124px}
.cicd-project-static{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:18px}
.cicd-targets{display:flex;flex-direction:column;gap:6px}
.cicd-target-card{gap:4px}
.cicd-target-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.cicd-target-runtime{flex:none;display:inline-flex;align-items:center;height:17px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs, 4px);color:var(--dsw-alias-label-tertiary);font-size:10.5px;line-height:15px}
.cicd-target-hosts{display:flex;flex-wrap:wrap;gap:4px}
.cicd-host-chip{display:inline-flex;align-items:center;gap:5px;box-sizing:border-box;height:20px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xs, 4px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:15px;white-space:nowrap}
.cicd-host-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-dimmed);transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-host-dot.is-running{background:var(--dsw-alias-brand-primary);animation:cicd-breathe 1.6s var(--cicd-ease-io) infinite}
.cicd-host-dot.is-success{background:var(--dsw-alias-state-success-primary)}
.cicd-host-dot.is-failed{background:var(--dsw-alias-state-error-primary)}
.cicd-host-dot.is-skipped{background:var(--dsw-alias-label-dimmed)}
.cicd-target-keep{display:block;color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-runs{flex:none;display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto;overscroll-behavior:contain;padding-bottom:6px;border-bottom:.5px solid var(--dsw-alias-border-l1)}
.cicd-runs-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:600}
.cicd-run-row.is-running{box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary)}
.cicd-run-row.is-success{box-shadow:inset 2px 0 0 var(--dsw-alias-state-success-primary)}
.cicd-run-row.is-failed{box-shadow:inset 2px 0 0 var(--dsw-alias-state-error-primary)}
.cicd-run-row.is-skipped{box-shadow:inset 2px 0 0 var(--dsw-alias-label-dimmed)}
.cicd-timeline{display:flex;flex-direction:column;gap:2px}
.cicd-timeline-stage{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0 3px;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;line-height:17px}
.cicd-timeline-job{display:flex;align-items:center;gap:6px;margin:3px 0 1px;padding-left:6px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:16px}
.cicd-timeline-job-name{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cicd-timeline-job-meta{flex:none;color:var(--dsw-alias-label-dimmed);font-size:10.5px;line-height:14px;font-variant-numeric:tabular-nums}
.cicd-log-job-select{height:24px;padding:0 6px;font-size:11.5px;line-height:22px;max-width:220px}
.cicd-timeline-step-wrap{position:relative;display:block;padding-left:4px}
.cicd-timeline-step-wrap::before{content:'';position:absolute;left:10px;top:14px;bottom:-4px;width:1px;background:var(--dsw-alias-border-l2)}
.cicd-timeline-step-wrap:last-child::before{display:none}
.cicd-timeline-step{position:relative;display:flex;align-items:flex-start;gap:8px;padding:3px 0 3px 3px}
.cicd-timeline-dot{position:relative;z-index:1;flex:none;width:8px;height:8px;margin-top:5px;border-radius:50%;background:var(--dsw-alias-label-dimmed);box-shadow:0 0 0 2px var(--dsw-alias-bg-layer-1);transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-timeline-dot.is-running{background:var(--dsw-alias-brand-primary);animation:cicd-breathe 1.6s var(--cicd-ease-io) infinite}
.cicd-timeline-dot.is-success{background:var(--dsw-alias-state-success-primary)}
.cicd-timeline-dot.is-failed{background:var(--dsw-alias-state-error-primary)}
.cicd-timeline-dot.is-skipped{background:var(--dsw-alias-label-dimmed)}
.cicd-timeline-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}
.cicd-timeline-name{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px;overflow-wrap:anywhere}
.cicd-timeline-meta{color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-timeline-summary{color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px;white-space:pre-wrap;overflow-wrap:anywhere}
.cicd-timeline-summary.is-failed{color:var(--dsw-alias-state-error-primary)}
.cicd-log-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.cicd-log-tools .cicd-button{height:24px;padding:0 8px;font-size:11.5px;line-height:22px}
.cicd-log-follow[aria-pressed="true"]{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.cicd-action-retry{height:24px;padding:0 8px;font-size:11.5px;line-height:22px}
.cicd-col-releases .cicd-table td{padding:5px 8px}
.cicd-target-envs{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
.cicd-env-chip{flex:none;display:inline-flex;align-items:center;height:16px;padding:0 5px;border:.5px solid var(--dsw-alias-border-l2);border-radius:4px;color:var(--dsw-alias-label-tertiary);font-size:10.5px;line-height:14px}
.cicd-env-chip.is-prod{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.cicd-release-env{margin-left:6px;color:var(--dsw-alias-label-dimmed);font-size:10.5px}
.cicd-prod-guard{display:flex;flex-direction:column;gap:6px;margin:8px 16px 0;padding:10px 12px;border:.5px solid var(--dsw-alias-state-warn-primary);border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1);transform-origin:top;animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-prod-guard-text{color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;font-weight:500}
.cicd-prod-guard-hosts{color:var(--dsw-alias-state-warn-primary);font-size:11.5px;line-height:16px;overflow-wrap:anywhere}
.cicd-prod-guard-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cicd-prod-confirm{height:26px;padding:0 10px;font-size:11.5px;line-height:24px;color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.cicd-dirty-guard{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:8px 16px 0;padding:8px 12px;border:.5px solid var(--dsw-alias-state-warn-primary);border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-2);transform-origin:top;animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-target-canary{flex:none;display:inline-flex;align-items:center;height:16px;padding:0 5px;border:.5px solid var(--dsw-alias-border-l3);border-radius:4px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:14px}
.cicd-host-rows{display:flex;flex-direction:column;gap:2px;margin:2px 0 0 16px}
.cicd-timeline-step-wrap{display:block}
.cicd-host-row{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px;overflow-wrap:anywhere}
.cicd-host-batch{flex:none;color:var(--dsw-alias-label-dimmed);font-size:10.5px;line-height:14px}
.cicd-host-health{color:var(--dsw-alias-label-dimmed);font-size:10.5px;line-height:14px}
.cicd-canary-hold{display:flex;align-items:center;gap:6px;padding:6px 10px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:16px;animation:cicd-enter var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-canary-batches{display:flex;flex-wrap:wrap;align-items:center;gap:6px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px}
.cicd-canary-batch{display:inline-flex;align-items:center;gap:5px;height:18px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l2);border-radius:4px}
.cicd-notify-test{min-width:72px}
.cicd-notify-result{flex:none;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:16px;overflow-wrap:anywhere;animation:cicd-enter var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-notify-result.is-failed{color:var(--dsw-alias-state-error-primary)}
.cicd-notify-hint{margin:0;color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-view-audit{min-width:60px}
.cicd-audit{flex:1 1 auto;display:flex;flex-direction:column;gap:8px;min-height:0;padding:12px 16px 14px;overflow:hidden}
.cicd-audit-head{flex:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cicd-audit-limit{height:28px;max-width:112px}
.cicd-audit-row.is-deploy-failed{box-shadow:inset 2px 0 0 var(--dsw-alias-state-error-primary)}
.cicd-audit-row.is-rollback{box-shadow:inset 2px 0 0 var(--dsw-alias-state-warn-primary)}
.cicd-audit-row.is-canary-hold{box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary)}
.cicd-audit-row.is-deny{background:var(--dsw-alias-bg-layer-1);box-shadow:inset 2px 0 0 var(--dsw-alias-state-error-primary)}
.cicd-audit-row.is-deny .cicd-audit-reason{color:var(--dsw-alias-state-error-primary)}
.cicd-audit-cell{white-space:nowrap}
.cicd-audit-cell.cicd-audit-detail{white-space:normal;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px}
.cicd-audit-action{display:inline-flex;align-items:center;height:18px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l2);border-radius:4px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:14px}
.cicd-audit-action.is-deploy-failed,.cicd-audit-action.is-deny{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.cicd-audit-action.is-rollback{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.cicd-audit-action.is-canary-hold{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-border-l3)}
.cicd-panel{display:flex;flex-direction:column;height:100%;min-height:0}
.cicd-panel>.cicd-page{flex:1 1 auto;min-height:0}
.cicd-shell{display:flex;flex:1 1 auto;min-height:0;min-width:0}
.cicd-nav{display:flex;flex-direction:column;gap:2px;flex:none;width:144px;box-sizing:border-box;padding:10px 8px;border-right:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);overflow-y:auto;overscroll-behavior:contain}
.cicd-nav-title{padding:2px 8px 4px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;letter-spacing:.02em}
.cicd-nav-item{position:relative;appearance:none;box-sizing:border-box;display:flex;align-items:center;gap:7px;width:100%;height:29px;padding:0 8px 0 10px;border:.5px solid transparent;border-radius:var(--dsw-radius-sm, 6px);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;line-height:18px;text-align:left;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out),border-color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-nav-icon{flex:none;width:14px;height:14px;opacity:.75;transition:opacity var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-fast) var(--cicd-ease-spring)}
.cicd-nav-item:hover .cicd-nav-icon,.cicd-nav-item[aria-current="page"] .cicd-nav-icon{opacity:1}
.cicd-nav-item[aria-current="page"] .cicd-nav-icon{color:var(--dsw-alias-brand-primary);transform:scale(1.06)}
.cicd-nav-item::before{content:'';position:absolute;left:2px;top:6px;bottom:6px;width:2px;border-radius:2px;background:var(--dsw-alias-brand-primary);opacity:0;transform:scaleY(.35);transition:opacity var(--cicd-dur-fast) var(--cicd-ease-io),transform var(--cicd-dur-fast) var(--cicd-ease-spring)}
.cicd-nav-item:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.cicd-nav-item:active{transform:scale(.98)}
.cicd-nav-item[aria-current="page"]{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);font-weight:500}
.cicd-nav-item[aria-current="page"]::before{opacity:1;transform:scaleY(1)}
.cicd-nav-badge{flex:none;margin-left:auto;min-width:16px;padding:0 5px;border-radius:999px;background:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-bg-base);font-size:10.5px;line-height:15px;text-align:center;font-variant-numeric:tabular-nums;animation:cicd-badge-pop var(--cicd-dur-fast) var(--cicd-ease-spring)}
.cicd-nav-sep{flex:none;height:1px;margin:6px 8px;background:var(--dsw-alias-border-l2)}
.cicd-main{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0}
.cicd-route{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 16px;border-bottom:.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px}
.cicd-route-link{appearance:none;padding:0;border:0;background:none;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px;transition:color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-route-link:hover{color:var(--dsw-alias-label-primary)}
.cicd-route-copy{border-color:var(--dsw-alias-border-l2)}
.cicd-route-copy.is-copied{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.cicd-project-git{display:block;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cicd-project-git.is-dirty{color:var(--dsw-alias-state-warn-primary)}
.cicd-view-editor,.cicd-view-create{min-width:56px}
.cicd-editor{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;padding:12px 16px 14px;overflow:hidden}
.cicd-editor-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cicd-editor-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px}
.cicd-editor-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:8px}
.cicd-editor-cols{flex:1 1 auto;min-height:0;display:flex;gap:10px}
.cicd-editor-col{display:flex;flex-direction:column;min-height:0;min-width:0;gap:6px;box-sizing:border-box}
.cicd-editor-col.is-form{flex:0 0 224px}
.cicd-editor-col.is-source,.cicd-editor-col.is-preview{flex:1 1 0}
.cicd-editor-col-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:6px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px}
.cicd-editor-form{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-2)}
.cicd-editor-field{display:flex;flex-direction:column;gap:4px;font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.cicd-editor-input,.cicd-editor-select{box-sizing:border-box;width:100%;padding:5px 8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;outline:none;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-editor-input:focus,.cicd-editor-select:focus{border-color:var(--dsw-alias-brand-primary)}
.cicd-editor-readonly{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px;overflow-wrap:anywhere}
.cicd-editor-preview{flex:1 1 auto;min-height:0;overflow:auto;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-2);box-sizing:border-box;display:flex;flex-direction:column;gap:8px;transition:opacity var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-editor-preview.is-refreshing{opacity:.72}
.cicd-preview-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.cicd-preview-chip{padding:1px 6px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);font-size:10.5px;line-height:15px}
.cicd-preview-stage{display:flex;flex-direction:column;gap:4px}
.cicd-preview-stage-title{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;font-weight:500}
.cicd-preview-step{display:flex;flex-direction:column;gap:2px;padding:4px 0 4px 8px;border-left:2px solid var(--dsw-alias-border-l1)}
.cicd-preview-step.is-manual{border-left-color:var(--dsw-alias-state-warn-primary)}
.cicd-preview-step.is-deploy{border-left-color:var(--dsw-alias-brand-primary)}
.cicd-preview-cmd{margin:0;padding:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.cicd-preview-note{color:var(--dsw-alias-label-tertiary);font-size:10.5px;line-height:15px}
.cicd-preview-skipped{display:flex;flex-direction:column;gap:2px;padding:6px 8px;border:.5px dashed var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}
.cicd-preview-vars{display:flex;flex-direction:column;gap:2px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:16px}
.cicd-preview-var{display:flex;gap:6px;align-items:baseline;overflow-wrap:anywhere}
.cicd-preview-var-name{color:var(--dsw-alias-label-secondary);flex:0 0 auto}
.cicd-preview-var-value{color:var(--dsw-alias-label-primary);flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.cicd-preview-var.is-secret .cicd-preview-var-value{color:var(--dsw-alias-label-tertiary)}
.cicd-preview-var.is-undeclared .cicd-preview-var-name{color:var(--dsw-alias-state-warn-primary)}
.cicd-editor-textarea{flex:1 1 auto;min-height:180px;box-sizing:border-box;width:100%;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:19px;resize:none;outline:none;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-editor-textarea:focus{border-color:var(--dsw-alias-brand-primary)}
.cicd-editor-actions{flex:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cicd-editor-status{flex:none;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:16px;overflow-wrap:anywhere;animation:cicd-enter var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-editor-status.is-error{color:var(--dsw-alias-state-error-primary)}
.cicd-editor-status.is-ok{color:var(--dsw-alias-state-success-primary)}
.cicd-editor-result{flex:none;margin:0;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:17px;overflow-wrap:anywhere;animation:cicd-enter var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-editor-result.is-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.cicd-create{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:12px 16px 14px}
.cicd-create-form{display:flex;flex-direction:column;gap:14px;max-width:600px}
.cicd-form-field{display:flex;flex-direction:column;gap:4px}
.cicd-form-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:600}
.cicd-form-hint{margin:0;color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-form-input{box-sizing:border-box;width:100%;height:28px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:18px;outline:none;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-form-input:focus{border-color:var(--dsw-alias-brand-primary)}
.cicd-form-radio-group{display:flex;gap:8px;flex-wrap:wrap}
.cicd-form-radio{appearance:none;box-sizing:border-box;display:inline-flex;align-items:center;height:28px;padding:0 12px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),border-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-form-radio:hover{background:var(--dsw-alias-interactive-bg-hover)}
.cicd-form-radio:active{transform:scale(.97)}
.cicd-form-radio[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
.cicd-create-kinds{display:flex;gap:8px;flex-wrap:wrap}
.cicd-create-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px}
.cicd-guide{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:14px;padding:16px;max-width:760px}
.cicd-guide-head{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.cicd-guide-title{margin:0;font-size:16px;font-weight:600;color:var(--dsw-alias-label-primary)}
.cicd-guide-sub{margin:0;flex:1 1 320px;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.cicd-guide-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.cicd-guide-step{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),background-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-guide-step.is-current{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}
.cicd-guide-step.is-done .cicd-guide-step-title{color:var(--dsw-alias-label-tertiary);text-decoration:line-through}
.cicd-guide-mark{flex:none;width:18px;text-align:center;font-size:13px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.cicd-guide-step.is-done .cicd-guide-mark{color:var(--dsw-alias-state-success-primary)}
.cicd-guide-body{flex:1 1 auto;min-width:0}
.cicd-guide-step-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.cicd-guide-detail{margin:2px 0 0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.cicd-guide-next{margin:4px 0 0;font-size:12px;line-height:1.6;color:var(--dsw-alias-brand-primary)}
.cicd-guide-hint{margin:0;font-size:12px;color:var(--dsw-alias-label-secondary)}
.cicd-template-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:8px}
.cicd-template-card{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);text-align:left;cursor:pointer;box-sizing:border-box;min-height:52px;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),border-color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-fast) var(--cicd-ease-spring),box-shadow var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-template-card:hover{background:var(--dsw-alias-interactive-bg-hover);transform:translateY(-1px)}
.cicd-template-card:active{transform:scale(.98)}
.cicd-template-card[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary)}
.cicd-template-card:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.cicd-template-name{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:18px;font-weight:600}
.cicd-template-desc{color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px}
.cicd-template-badge{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:14px;padding:0 5px;border:.5px solid var(--dsw-alias-border-l3);border-radius:999px}
.cicd-template-save{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cicd-template-save .cicd-form-input{max-width:240px}
.cicd-view-approvals,.cicd-view-rbac,.cicd-view-secrets,.cicd-view-runners,.cicd-view-environments{min-width:56px}
.cicd-approvals,.cicd-rbac,.cicd-secrets,.cicd-runners,.cicd-environments{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:12px 16px 14px;display:flex;flex-direction:column;gap:10px}
.cicd-environments-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cicd-environments-foot{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cicd-environments-invalid{flex:none;border:.5px solid var(--dsw-alias-state-error-primary);border-radius:var(--dsw-radius-md, 8px);padding:8px 10px;display:flex;flex-direction:column;gap:4px;font-size:12px;background:var(--dsw-alias-bg-layer-1)}
.cicd-env-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:10px;align-items:start}
.cicd-env-card{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);box-sizing:border-box;min-width:0;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-env-card:hover{transform:translateY(-1px)}
.cicd-env-card.is-protected{border-color:var(--dsw-alias-brand-primary)}
.cicd-env-card.is-drift{border-color:var(--dsw-alias-state-warn-primary)}
.cicd-env-card-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cicd-env-name{font-weight:600;font-size:13px;color:var(--dsw-alias-label-primary)}
.cicd-env-tag{font-size:11px;padding:0 6px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);line-height:16px}
.cicd-env-row{display:flex;gap:8px;align-items:baseline;font-size:12px;min-width:0}
.cicd-env-label{flex:none;width:64px;color:var(--dsw-alias-label-tertiary)}
.cicd-env-muted{color:var(--dsw-alias-label-dimmed)}
.cicd-env-warn{font-size:12px;color:var(--dsw-alias-state-warn-primary)}
.cicd-env-active{width:100%;font-size:12px}
.cicd-env-active tr.is-drift td{color:var(--dsw-alias-state-warn-primary)}
.cicd-env-history{display:flex;flex-direction:column;gap:2px;font-size:12px}
.cicd-env-history-row{display:flex;gap:8px;color:var(--dsw-alias-label-secondary)}
.cicd-view-environments{min-width:56px}
.cicd-approvals-head,.cicd-rbac-head,.cicd-secrets-head,.cicd-runners-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cicd-approvals-list{display:flex;flex-direction:column;gap:6px}
.cicd-approval-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1);transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),background-color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-approval-row:hover{background:var(--dsw-alias-bg-layer-2)}
.cicd-approval-row.is-resolved{opacity:.72}
.cicd-approval-info{display:flex;flex-direction:column;gap:2px;min-width:0}
.cicd-approval-runid{color:var(--dsw-alias-label-primary);font-size:12px}
.cicd-approval-meta{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px;overflow-wrap:anywhere}
.cicd-approval-actions{display:flex;align-items:center;gap:6px;flex:none}
.cicd-approvals-resolved,.cicd-rbac-body,.cicd-secrets-body,.cicd-rbac-audit{display:flex;flex-direction:column;gap:6px}
.cicd-rbac-verify{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cicd-rbac-verify .cicd-form-input{flex:1 1 200px;max-width:400px}
.cicd-audit-filters{flex:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.cicd-audit-filter{flex:1 1 140px;width:auto;min-width:0;max-width:240px}
.cicd-audit-result{flex:0 0 auto}
.cicd-audit-filter-hint{flex:1 1 100%;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px}
.cicd-audit-verify-ok{margin:0;color:var(--dsw-alias-state-success-primary);font-size:11.5px;line-height:16px;animation:cicd-enter var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-audit-verify-broken{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border:.5px solid var(--dsw-alias-state-error-primary);border-radius:var(--dsw-radius-sm, 6px);animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-audit-verify-title{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:17px;font-weight:600}
.cicd-audit-verify-detail{color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:16px;overflow-wrap:anywhere}
.cicd-secrets-form{display:flex;flex-direction:column;gap:8px;max-width:480px}
.cicd-secrets-form .cicd-button{align-self:flex-start}
.cicd-scope-chips{display:flex;align-items:center;gap:6px;flex-wrap:wrap}

/* 效能与健康驾驶舱、部署锁自愈、触发器胶囊、v3 身份令牌中心 */
.cicd-insights{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:12px 16px 18px;display:flex;flex-direction:column;gap:12px}
.cicd-insights-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cicd-segmented{display:inline-flex;align-items:center;padding:2px;border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l2)}
.cicd-segmented-btn{appearance:none;height:22px;padding:0 9px;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;cursor:pointer;transition:background-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-segmented-btn[aria-pressed="true"]{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-weight:500;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.cicd-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr));gap:10px}
.cicd-kpi-card{display:flex;flex-direction:column;gap:4px;padding:11px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-kpi-card:hover{border-color:var(--dsw-alias-border-l3);transform:translateY(-1px)}
.cicd-kpi-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.cicd-kpi-label{color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:16px}
.cicd-kpi-value{color:var(--dsw-alias-label-primary);font-size:20px;font-weight:600;line-height:26px;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.cicd-kpi-sub{color:var(--dsw-alias-label-dimmed);font-size:11px;line-height:15px;font-variant-numeric:tabular-nums}
.cicd-insights-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:10px}
.cicd-card{display:flex;flex-direction:column;gap:8px;padding:11px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);min-width:0}
.cicd-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cicd-card-title{color:var(--dsw-alias-label-primary);font-size:12.5px;font-weight:600;line-height:18px}
.cicd-spark{display:flex;align-items:flex-end;gap:2px;height:56px;padding:4px 2px 0;border-bottom:.5px solid var(--dsw-alias-border-l1)}
.cicd-spark-col{flex:1 1 0;min-width:2px;height:100%;display:flex;flex-direction:column;justify-content:flex-end;gap:1px}
.cicd-spark-bar{width:100%;border-radius:2px 2px 0 0;transform-origin:bottom;animation:cicd-bar-y var(--cicd-dur-slow) var(--cicd-ease-out)}
.cicd-spark-bar.is-ok{background:var(--dsw-alias-state-success-primary)}
.cicd-spark-bar.is-fail{background:var(--dsw-alias-state-error-primary)}
.cicd-spark-bar.is-idle{background:var(--dsw-alias-border-l1);height:2px}
.cicd-bar-row{display:flex;flex-direction:column;gap:3px}
.cicd-bar-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.cicd-bar-track{height:6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}
.cicd-bar-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transform-origin:left;animation:cicd-bar-x var(--cicd-dur-slow) var(--cicd-ease-out)}
.cicd-bar-fill.is-warn{background:var(--dsw-alias-state-warn-primary)}
.cicd-bar-fill.is-ok{background:var(--dsw-alias-state-success-primary)}
.cicd-bar-fill.is-fail{background:var(--dsw-alias-state-error-primary)}
.cicd-disk-warn{padding:7px 10px;border-radius:var(--dsw-radius-sm, 6px);border:.5px solid var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary);font-size:12px}
.cicd-trigger-strip{display:flex;flex-direction:column;gap:4px;padding:7px 9px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.cicd-trigger-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.cicd-locks-card{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1)}
.cicd-locks-card.is-orphan{border-color:var(--dsw-alias-state-warn-primary)}
.cicd-lock-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 8px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);font-size:12px}
.cicd-promote-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:6px;border-top:.5px solid var(--dsw-alias-border-l1)}
.cicd-token-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:9px 11px;border:.5px solid var(--dsw-alias-state-success-primary);border-radius:var(--dsw-radius-sm, 6px);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent);animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-auth-card{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1)}
.cicd-auth-form{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cicd-auth-form .cicd-form-input{width:170px}
.cicd-route-copy.is-copied{animation:cicd-badge-pop var(--cicd-dur-fast) var(--cicd-ease-spring)}
.cicd-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px}
.cicd-ws-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;margin-top:4px}
.cicd-ws-card{display:flex;flex-direction:column;gap:4px;min-width:0;padding:9px 10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),background var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-ws-card:hover:not(:disabled){border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-interactive-bg-hover)}
.cicd-ws-card:active:not(:disabled){transform:scale(.99)}
.cicd-ws-card:disabled{opacity:.62;cursor:default}
.cicd-ws-card[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1))}
.cicd-ws-name{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cicd-ws-path{font-size:11px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.cicd-ws-tags{display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:2px}
.cicd-ws-tag{padding:1px 6px;border-radius:999px;font-size:10.5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);border:.5px solid var(--dsw-alias-border-l1)}
.cicd-ws-tag.is-dsh{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}
.cicd-ws-tag.is-pipe{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent)}
.cicd-runner-wizard{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-wizard-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px}
.cicd-cmd-box{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2)}
.cicd-cmd-pre{margin:0;white-space:pre-wrap;word-break:break-all;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.cicd-remote-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
.cicd-remote-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11.5px;cursor:pointer;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),background var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-remote-chip:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1))}
.cicd-remote-chip:active:not(:disabled){transform:scale(.97)}
.cicd-remote-chip.is-selected{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent)}
.cicd-remote-chip.is-prod{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 55%,transparent)}
.cicd-role-legend{display:flex;flex-wrap:wrap;gap:6px;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}
.cicd-member-roles{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.cicd-role-pill{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:2px 7px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);font-size:11.5px;color:var(--dsw-alias-label-primary)}
.cicd-role-pill.is-owner{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}
.cicd-role-pill.is-admin{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,transparent)}
.cicd-role-pill-x{border:0;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;padding:0 2px;font-size:12px;line-height:1;border-radius:4px;transition:color var(--cicd-dur-fast) var(--cicd-ease-out),background var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-role-pill-x:hover{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent)}
.cicd-member-grant{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cicd-member-add{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;padding:10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2);animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-subtabs{display:inline-flex;align-items:center;gap:4px;padding:3px;border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l2);margin:10px 14px 0;align-self:flex-start;flex-wrap:wrap}
.cicd-subtab{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 11px;border:0;border-radius:var(--dsw-radius-sm, 6px);background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;cursor:pointer;transition:background var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out),transform var(--cicd-dur-instant) var(--cicd-ease-out)}
.cicd-subtab:hover{color:var(--dsw-alias-label-primary)}
.cicd-subtab:active{transform:scale(.98)}
.cicd-subtab[aria-selected="true"]{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.cicd-guide-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:10px 14px 0;padding:8px 12px;border:.5px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,var(--dsw-alias-border-l2));border-radius:var(--dsw-radius-md, 8px);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-1));font-size:12px;animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-guide-banner-text{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.cicd-topbar-id{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11.5px;cursor:pointer;white-space:nowrap;transition:border-color var(--cicd-dur-fast) var(--cicd-ease-out),color var(--cicd-dur-fast) var(--cicd-ease-out)}
.cicd-topbar-id:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}
.cicd-route button,.cicd-route select,.cicd-route input{-webkit-app-region:no-drag;app-region:no-drag}
.cicd-host-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;padding:12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1);animation:cicd-reveal var(--cicd-dur-base) var(--cicd-ease-out)}
.cicd-proj-card{display:flex;flex-direction:column;gap:5px;padding:10px 11px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1)}
.cicd-proj-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cicd-columns.is-two-col{grid-template-columns:minmax(270px,.88fr) minmax(0,1.52fr)}
.cicd-cloud-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}
.cicd-cloud-card{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md, 8px);background:var(--dsw-alias-bg-layer-1)}

@media (max-width:1100px){
  .cicd-columns,.cicd-columns.is-two-col{grid-template-columns:minmax(220px,.9fr) minmax(0,1.1fr);grid-template-rows:minmax(220px,1fr)}
  .cicd-col-overview{grid-row:1}
  .cicd-editor-cols{flex-wrap:wrap;overflow:auto}
  .cicd-editor-col.is-form{flex:1 1 100%}
  .cicd-editor-col.is-source,.cicd-editor-col.is-preview{flex:1 1 280px;min-height:240px}
}
@media (max-width:880px){
  .cicd-nav{width:112px}
}
@media (max-width:768px){
  .cicd-shell{flex-direction:column}
  .cicd-nav{width:100%;flex-direction:row;align-items:center;gap:4px;padding:6px 10px;border-right:0;border-bottom:.5px solid var(--dsw-alias-border-l2);overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
  .cicd-nav::-webkit-scrollbar{display:none}
  .cicd-nav-title,.cicd-nav-sep{display:none}
  .cicd-nav-item{flex:none;width:auto;padding:0 10px}
  .cicd-nav-item::before{left:6px;right:6px;top:auto;bottom:1px;width:auto;height:2px;transform:scaleX(.35)}
  .cicd-nav-item[aria-current="page"]::before{transform:scaleX(1)}
  .cicd-columns,.cicd-columns.is-two-col{grid-template-columns:1fr;grid-template-rows:auto;overflow-y:auto}
  .cicd-col-overview{grid-row:auto}
  .cicd-col-releases{grid-column:auto;grid-row:auto}
  .cicd-col{max-height:none;overflow:visible}
  .cicd-editor-cols{flex-direction:column;overflow:auto}
  .cicd-editor-col.is-form,.cicd-editor-col.is-source,.cicd-editor-col.is-preview{flex:none;width:100%}
  .cicd-toolbar{padding:8px 12px}
  .cicd-route{padding:6px 12px;flex-wrap:wrap}
  .cicd-subtabs{margin:8px 10px 0}
  .cicd-guide-banner{margin:8px 10px 0}
  .cicd-rbac-members-table thead{display:none}
  .cicd-rbac-members-table tbody,.cicd-rbac-members-table tr,.cicd-rbac-members-table td{display:block;width:100%;box-sizing:border-box}
  .cicd-rbac-members-table tr{padding:10px;margin-bottom:8px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm, 6px);background:var(--dsw-alias-bg-layer-2)}
  .cicd-rbac-members-table td{border:0;padding:4px 0}
}
@media (prefers-reduced-motion:reduce){
  .cicd-page,.cicd-page *,.cicd-page *::before,.cicd-page *::after{animation-duration:.01ms !important;animation-iteration-count:1 !important;transition-duration:.01ms !important}
}
`

    /** 运行 / 阶段状态 → 中文徽标文案。 */
    const STATUS_LABELS = {
      queued: '排队中',
      running: '运行中',
      success: '成功',
      failed: '失败',
      canceled: '已取消',
      skipped: '已跳过',
      pending: '待执行',
      waiting: '等待中',
    }

    /** 错误码 → 给人看的中文解释（契约里约定的三个码 + Host 没就绪时的兜底）。 */
    const CODE_HINTS = {
      REMOTE_UNAVAILABLE: 'dsh-remote 还没就绪：先在插件页启用并重载 dsh-remote，再回来重试。',
      HEALTH_FAILED: '部署后的健康检查失败，Host 已自动回滚到上一个版本；先看日志确认服务是否起得来。',
      PIPE_INVALID: 'pipe.yml 解析失败：按提示的行号修正文件后重试。',
      NETWORK: '没能连上 Host：确认 DSH 仍在运行，再点重试。',
      BAD_RESPONSE: 'Host 返回的不是预期的 JSON：对应路由可能还没落地，稍后再试。',
      PROD_CONFIRM_REQUIRED: '这次发布包含生产主机：读一遍受影响主机，确认后点「确认发布到生产」。',
      DEPLOY_IN_PROGRESS: '同一个 target 已经有一次发布在跑：等它结束（或看日志）再重试。',
      // v3.0-P6-7：这几条以前只显示错误码，用户看不出下一步该做什么。
      UNAUTHORIZED: '这次请求没有身份：先登录，或用一个有效的 API token 再试。',
      FORBIDDEN: '当前身份没有这个操作的权限：找项目 owner 授予角色，或换一个有权限的 token。',
      AUTH_REQUIRED: '这个操作需要登录：先登录再重试。',
      TOKEN_INVALID: 'API token 无效或已过期：重新签发一个再试。',
      NOT_FOUND: 'Host 上找不到这个资源：它可能已被移动或删除，刷新列表看看。',
      UNSUPPORTED: '当前 Host 版本还不支持这个功能：升级 dsh-cicd 后再试。',
      ENV_GUARD_MISCONFIGURED: '环境护栏配置写坏了：检查 pipe.yml 的 environments 段（allowlist / 分支规则）。',
      ENV_GUARD_NO_ALLOWLIST: '这个环境是受保护的，但没有任何人写在名单里：先在 pipe.yml 的 environments 里加 allowedActors。',
      ENV_ACTOR_NOT_ALLOWED: '当前身份不在这个环境的 allowlist 里：让 owner 把你加进 allowedActors。',
      ENV_BRANCH_NOT_ALLOWED: '这个分支不允许发布到这个环境：检查 environments 的 branch 规则，或换分支。',
      ENV_DIGEST_REQUIRED: '这个环境只接受可追溯到 digest 的产物：改用构建产物发布，别直接发工作区代码。',
      APPROVAL_REQUIRED: '这次发布在等审批：让另一位成员到「审批」页通过它，之后会继续。',
      ARTIFACT_NOT_FOUND: '找不到这个制品：它可能已被 GC；先在有这个制品的机器上重新上传。',
      SERVER_ERROR: 'Host 内部出错：看 Host 日志里同一时间点的堆栈，再重试。',
      // v3.0-P7 混沌：以前这两个码只会显示英文码本身，用户读不出「现在该做什么」。
      LOCK_UNAVAILABLE: '部署锁读不出来（数据库忙或磁盘满），这次运行没有开始：等几秒重试，仍然不行就看 Host 日志里的 SQLite 报错。',
      RUNNER_CLAIM_TIMEOUT: '没有构建机来接这个任务：确认 runner 在线、且没有全部在忙（或调大 runnerWaitSec）。',
    }

    /** v0.6 C：审计动作 → 中文标签（Host 的 action 取值见契约）。 */
    const OPERATION_LABELS = {
      deploy: '部署',
      'deploy-failed': '部署失败',
      rollback: '回滚',
      'canary-hold': '灰度等待',
      notify: '通知',
    }
    /** 动作 → 行 / 徽标的色调类（与状态类同一套 is-*）。 */
    const OPERATION_TONES = {
      deploy: 'success',
      'deploy-failed': 'failed',
      rollback: 'running',
      'canary-hold': 'running',
      notify: 'skipped',
    }

    /** v2-M0：新建向导的脚手架模板清单（与 Host 端 lib/scaffold.js 的 SCAFFOLD_KINDS 一一对应）。 */
    const SCAFFOLD_KINDS = [
      { id: 'static', name: '静态站点', description: '打包成 tgz 上传，不重启服务' },
      { id: 'node', name: 'Node.js', description: 'npm 构建 + pm2 重启' },
      { id: 'python', name: 'Python', description: 'pip 安装 + systemd --user 重启' },
      { id: 'go', name: 'Go', description: 'go build 出二进制' },
      { id: 'java', name: 'Java', description: 'mvn package 出 jar' },
      { id: 'php', name: 'PHP', description: 'composer install 后整目录同步' },
      { id: 'rust', name: 'Rust', description: 'cargo build --release' },
      { id: 'docker', name: 'Docker', description: 'docker build 出镜像（容器 target）' },
      { id: 'bare', name: '空白模板', description: '只有一段 echo，改造成自己的流程' },
    ]

    const TIME_FORMAT = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })

    function formatTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return String(value)
      return TIME_FORMAT.format(date).replace(new RegExp('/', 'g'), '-')
    }

    function formatDuration(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '—'
      if (ms < 1000) return ms + ' ms'
      const seconds = Math.round(ms / 100) / 10
      if (seconds < 60) return seconds + ' 秒'
      const minutes = Math.floor(seconds / 60)
      const rest = Math.round(seconds % 60)
      return minutes + ' 分 ' + rest + ' 秒'
    }

    function shortId(value, edge) {
      const text = String(value || '')
      const limit = typeof edge === 'number' ? edge : 18
      return text.length <= limit ? text : text.slice(0, limit) + '…'
    }

    /** 项目选择记在 localStorage（`cicd.project`）：下次打开面板直接回到上次的项目。 */
    const PROJECT_STORE_KEY = 'cicd.project'

    function readStoredProject() {
      try {
        if (typeof localStorage === 'undefined' || !localStorage) return ''
        const value = localStorage.getItem(PROJECT_STORE_KEY)
        return typeof value === 'string' ? value : ''
      } catch (error) {
        return ''
      }
    }

    function writeStoredProject(id) {
      try {
        if (typeof localStorage === 'undefined' || !localStorage) return
        localStorage.setItem(PROJECT_STORE_KEY, id)
      } catch (error) {
        // 隐私模式 / 存储被禁用时静默跳过：这次选择仍然生效，只是不持久化。
      }
    }

    /**
     * v3.0-P0：hash 路由。
     *
     * 之前所有状态都是组件内 `useState`，没有任何 URL 约束，所以刷新回到默认三栏、链接发不出、
     * 也无法从审批消息里直接跳到某次运行。这里用 hash（`#/projects/:p/runs/:id`）而不是
     * history API：面板挂在既有页面里，`pushState` 会改掉宿主页面自身的路径，刷新时宿主不认识这个
     * 路由；hash 只动片段，宿主刷新后仍能挂载面板，面板自己把视图还原回来。
     */
    const ROUTE_VIEWS = ['run', 'guide', 'insights', 'environments', 'releases', 'editor', 'create', 'approvals', 'rbac', 'secrets', 'runners', 'audit']
    /** 视图 → 路径段（`run` 是默认视图，不带段，保证 `#/projects/x` 是最短可分享形式）。 */
    const VIEW_SEGMENTS = {
      guide: 'guide',
      insights: 'insights',
      environments: 'environments',
      releases: 'releases',
      editor: 'pipeline',
      create: 'new',
      approvals: 'approvals',
      rbac: 'rbac',
      secrets: 'secrets',
      runners: 'runners',
      audit: 'audit',
    }

    function formatBytes(value) {
      const num = Number(value)
      if (!Number.isFinite(num) || num < 0) return '—'
      if (num < 1024) return num + ' B'
      if (num < 1024 * 1024) return (num / 1024).toFixed(1) + ' KB'
      if (num < 1024 * 1024 * 1024) return (num / (1024 * 1024)).toFixed(1) + ' MB'
      return (num / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
    }

    const ANSI_RE = new RegExp('\\x1b\\[[0-9;?]*[ -/]*[@-~]', 'g')
    function stripAnsi(text) {
      return String(text == null ? '' : text).replace(ANSI_RE, '')
    }

    const LOG_ERR_RE = /\b(error|failed|fatal|exception|panic)\b|ERR!|exit code [1-9]/i
    function isErrorLogLine(text) {
      return LOG_ERR_RE.test(String(text || ''))
    }

    /** 14×14 原创极简线性图标，与侧栏 CicdPanelIcon 保持统一的 1.4px 圆角描边美学。 */
    function NavIcon({ view }) {
      const common = {
        className: 'cicd-nav-icon',
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }
      if (view === 'guide') return h('svg', common, h('circle', { cx: 8, cy: 8, r: 6 }), h('path', { d: 'M6.2 8.2 7.5 9.5 10.2 6.5' }))
      if (view === 'insights') return h('svg', common, h('path', { d: 'M2.5 13.5h11' }), h('path', { d: 'M4.5 11V8' }), h('path', { d: 'M8 11V4.5' }), h('path', { d: 'M11.5 11V6.5' }))
      if (view === 'run') return h('svg', common, h('path', { d: 'M4.5 3.2 12.5 8l-8 4.8z' }))
      if (view === 'environments') return h('svg', common, h('path', { d: 'M8 2.2 13.5 5 8 7.8 2.5 5z' }), h('path', { d: 'M2.5 8.2 8 11l5.5-2.8' }), h('path', { d: 'M2.5 11.2 8 14l5.5-2.8' }))
      if (view === 'releases') return h('svg', common, h('path', { d: 'M3 4.5h6.5l3.5 3.5-3.5 3.5H3z' }), h('circle', { cx: 6, cy: 8, r: 1 }))
      if (view === 'approvals') return h('svg', common, h('path', { d: 'M8 2.2 13 4.4v3.4c0 3-2.1 5.2-5 6-2.9-.8-5-3-5-6V4.4z' }), h('path', { d: 'M6 8.2 7.4 9.6 10.2 6.8' }))
      if (view === 'editor') return h('svg', common, h('path', { d: 'M5.5 5 2.5 8l3 3' }), h('path', { d: 'M10.5 5 13.5 8l-3 3' }), h('path', { d: 'M9 3.5 7 12.5' }))
      if (view === 'create') return h('svg', common, h('rect', { x: 2.5, y: 2.5, width: 11, height: 11, rx: 2.5 }), h('path', { d: 'M8 5.2v5.6M5.2 8h5.6' }))
      if (view === 'runners') return h('svg', common, h('rect', { x: 2.5, y: 3, width: 11, height: 4, rx: 1 }), h('rect', { x: 2.5, y: 9, width: 11, height: 4, rx: 1 }), h('circle', { cx: 5, cy: 5, r: .6 }), h('circle', { cx: 5, cy: 11, r: .6 }))
      if (view === 'secrets') return h('svg', common, h('circle', { cx: 5.5, cy: 7.5, r: 2.5 }), h('path', { d: 'M8 7.5h5.5M11.5 7.5v2M13.5 7.5v1.5' }))
      if (view === 'rbac') return h('svg', common, h('circle', { cx: 8, cy: 5.2, r: 2.3 }), h('path', { d: 'M3.2 13.2c.6-2.4 2.4-3.7 4.8-3.7s4.2 1.3 4.8 3.7' }))
      return h('svg', common, h('path', { d: 'M3.5 3.5h9v9h-9z' }), h('path', { d: 'M5.8 6.5h4.4M5.8 9.2h3.2' }))
    }
    const SEGMENT_VIEWS = Object.keys(VIEW_SEGMENTS).reduce((acc, view) => {
      acc[VIEW_SEGMENTS[view]] = view
      return acc
    }, {})

    function safeDecode(value) {
      try {
        return decodeURIComponent(String(value == null ? '' : value))
      } catch (error) {
        return String(value == null ? '' : value)
      }
    }

    /** 把 `#/projects/p/runs/r1?target=prod` 解成对象；任何无法识别的片段都退化到安全默认值。 */
    function parseHash(hash) {
      const raw = String(hash == null ? '' : hash).replace(/^#/, '')
      const [pathPart, searchPart] = raw.split('?')
      const query = {}
      if (searchPart) {
        searchPart.split('&').forEach((pair) => {
          if (!pair) return
          const index = pair.indexOf('=')
          const key = safeDecode(index < 0 ? pair : pair.slice(0, index))
          if (!key) return
          query[key] = index < 0 ? '' : safeDecode(pair.slice(index + 1))
        })
      }
      const segments = String(pathPart || '').split('/').filter(Boolean).map(safeDecode)
      const route = { project: '', view: 'run', runId: '', target: query.target || '', line: query.line || '', step: query.step || '' }
      if (segments[0] === 'projects' && segments[1]) {
        route.project = segments[1]
        if (segments[2] === 'runs' && segments[3]) {
          route.runId = segments[3]
          route.view = 'run'
        } else if (segments[2] && SEGMENT_VIEWS[segments[2]]) {
          route.view = SEGMENT_VIEWS[segments[2]]
        }
      } else if (segments[0] === 'new') {
        route.view = 'create'
      }
      return route
    }

    /** 反向：路由对象 → hash 字符串。 */
    function buildHash(route) {
      const view = ROUTE_VIEWS.indexOf(route && route.view) >= 0 ? route.view : 'run'
      const segments = []
      // 路径段必须整体 encode：项目 id / run id 里出现 `/`、`?`、`#` 时若不编码，
      // 拼出来的 hash 会被解析成别的路由（`runs/a/b` 变成 runId=a 加一段垃圾）。
      if (route && route.project) {
        segments.push('projects', encodeURIComponent(route.project))
        if (view === 'run') {
          if (route.runId) segments.push('runs', encodeURIComponent(route.runId))
        } else {
          segments.push(VIEW_SEGMENTS[view])
        }
      } else if (view === 'create') {
        segments.push('new')
      }
      const query = []
      if (route && route.project && view !== 'create') {
        if (route.target) query.push('target=' + encodeURIComponent(route.target))
        if (view === 'run' && route.runId) {
          if (route.step) query.push('step=' + encodeURIComponent(route.step))
          if (route.line) query.push('line=' + encodeURIComponent(route.line))
        }
      }
      const search = query.length ? '?' + query.join('&') : ''
      return segments.length ? '#/' + segments.join('/') + search : ''
    }

    function readHash() {
      try {
        if (typeof window === 'undefined' || !window.location) return ''
        return window.location.hash || ''
      } catch (error) {
        return ''
      }
    }

    /**
     * 写 URL。`replace` 用于「把用户直接带进合法路由」这类修正，避免污染返回历史；
     * 用户主动切视图走 `pushState` 语义（这里用 `assign`）。
     */
    function writeHash(hash, replace) {
      try {
        if (typeof window === 'undefined' || !window.location) return
        if (!hash) return
        const current = window.location.hash || ''
        if (current === hash) return
        if (window.history && typeof window.history.replaceState === 'function') {
          const base = window.location.pathname + window.location.search
          window.history[replace ? 'replaceState' : 'pushState'](null, '', base + hash)
          return
        }
        window.location.hash = hash
      } catch (error) {
        // 沙箱 / 禁用 history 时降级为「只更新内存状态」，路由仍可用，只是不能分享。
      }
    }

    /** 订阅 hashchange：浏览器前进/后退、手改地址、外部深链都走这一条。 */
    function useHashRoute() {
      const [hash, setHash] = useState(() => readHash())
      useEffect(() => {
        if (typeof window === 'undefined' || !window.addEventListener) return undefined
        const onChange = () => setHash(readHash())
        // 我们自己是 `pushState` 写地址，浏览器前进/后退会发 popstate；同一文档内的片段跳转还会发 hashchange。
        // 两个都听：只听其中一个时，某些浏览器组合下后退不会重绘视图。
        window.addEventListener('hashchange', onChange)
        window.addEventListener('popstate', onChange)
        return () => {
          window.removeEventListener('hashchange', onChange)
          window.removeEventListener('popstate', onChange)
        }
      }, [])
      return hash
    }

    /** v2-M0：从 /project-meta 的返回里拼出项目卡上的 git 元信息行（分支 · 提交 · tag · 是否脏）。 */
    function projectGitMeta(meta) {
      if (!meta || meta.status !== 'ready' || !meta.data) return { text: '', dirty: false, isRepo: false }
      const data = meta.data
      const parts = []
      if (data.isRepo) {
        if (data.branch) parts.push(data.branch)
        if (data.commitShort || data.commit) parts.push(data.commitShort || data.commit)
        if (data.tag) parts.push('tag ' + data.tag)
      }
      if (data.dirty) parts.push('已改动')
      return { text: parts.join(' · '), dirty: Boolean(data.dirty), isRepo: Boolean(data.isRepo) }
    }

    /**
     * 把 stage 树摊平成时间线行：stage 标题行 + 每步一行（状态点 / 耗时 / 一行摘要）。
     *
     * v3.0-P1：DSL v2 里一个 stage 可以挂多个 job（含 matrix 实例），它们并行执行、
     * 各有一份日志。只按 stage → step 两级摊平的话，「哪几步是并行的」「哪个 job 失败了」
     * 都看不出来，所以有 job 图时在 stage 与 step 之间插一层 job 行。
     * 没有 job 图（v1 的 pipe、或老的历史运行）时行为与以前完全一致。
     */
    function timelineRows(stages, jobs) {
      const rows = []
      if (!Array.isArray(stages)) return rows
      const jobsByStage = new Map()
      ;(Array.isArray(jobs) ? jobs : []).forEach((job) => {
        const stageKey = job && job.stage ? job.stage : ''
        if (!jobsByStage.has(stageKey)) jobsByStage.set(stageKey, [])
        jobsByStage.get(stageKey).push(job)
      })
      const pushSteps = (stageKey, prefix, steps) => {
        steps.forEach((step, stepIndex) => {
          rows.push({
            kind: 'step',
            key: prefix + ':' + (step && step.index !== undefined ? step.index : stepIndex),
            step,
          })
        })
      }
      stages.forEach((stage, stageIndex) => {
        const stageKey = stage && stage.id ? stage.id : 'stage-' + stageIndex
        rows.push({ kind: 'stage', key: stageKey, stage })
        const steps = Array.isArray(stage && stage.steps) ? stage.steps : []
        const stageJobs = jobsByStage.get(stageKey) || []
        if (stageJobs.length === 0) {
          pushSteps(stageKey, stageKey, steps)
          return
        }
        // 先按 job 分组、保持 job 声明顺序；认不出归属的 step 落到末尾一个「未分组」块，
        // 宁可多显示一行也不要把已有的步骤藏起来。
        const groups = new Map()
        stageJobs.forEach((job) => groups.set(job.id, { job, steps: [] }))
        const loose = []
        steps.forEach((step) => {
          const group = groups.get(step && step.jobId ? step.jobId : '')
          if (group) group.steps.push(step)
          else loose.push(step)
        })
        groups.forEach((group, jobId) => {
          rows.push({ kind: 'job', key: stageKey + '/' + jobId, job: group.job })
          pushSteps(stageKey, stageKey + '/' + jobId, group.steps)
        })
        if (loose.length > 0) {
          rows.push({ kind: 'job', key: stageKey + '/-', job: null })
          pushSteps(stageKey, stageKey + '/-', loose)
        }
      })
      return rows
    }

    /**
     * Host 的字段名以实际实现为准（`projects[].hasPipe` / `pipe`、`runs[].startedAt/finishedAt`、
     * `logs.text`、`run` 路由的扁平返回）。这里做一层兼容：缺字段时退回契约里的另一套名字，
     * 这样 Host 侧以后再改名也不会让面板空着。
     */
    function projectHasPipe(project) {
      if (!project) return false
      if (typeof project.hasPipe === 'boolean') return project.hasPipe
      if (typeof project.exists === 'boolean') return project.exists
      return true
    }

    function projectPipePath(project) {
      if (!project) return ''
      return project.pipe || project.pipePath || project.path || ''
    }

    function runDurationMs(run) {
      if (!run) return null
      if (typeof run.durationMs === 'number' && Number.isFinite(run.durationMs)) return run.durationMs
      const start = Date.parse(run.startedAt || '')
      const end = Date.parse(run.finishedAt || '')
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) return end - start
      return null
    }

    function logLines(payload) {
      if (!payload) return []
      if (Array.isArray(payload.lines)) return payload.lines.map((line) => String(line))
      if (typeof payload.text === 'string') return payload.text.split('\n').map((line) => line.replace(/\r$/, ''))
      return []
    }

    function planOf(payload) {
      if (!payload) return null
      if (payload.plan && Array.isArray(payload.plan.stages)) return payload.plan
      if (Array.isArray(payload.stages)) return { name: payload.name || '', stages: payload.stages, target: payload.target, project: payload.project }
      return null
    }

    function runOfPayload(payload) {
      if (!payload) return null
      if (payload.run && payload.run.id) return payload.run
      if (payload.runId || payload.status) {
        return {
          id: payload.runId || '',
          status: payload.status || '',
          target: payload.target || '',
          dryRun: Boolean(payload.dryRun),
          canary: payload.canary || null,
          stages: Array.isArray(payload.stages) ? payload.stages : [],
        }
      }
      return null
    }

    /** v0.6 A：target 上的灰度配置（`{first, waitSec}`）；没配置或首批 0 台时返回 null。 */
    function canaryOf(target) {
      const canary = target && target.canary
      if (!canary || typeof canary !== 'object') return null
      const first = Number(canary.first) || 0
      if (first <= 0) return null
      return { first, waitSec: Number(canary.waitSec) || 0 }
    }

    /** v0.6 A：灰度标徽文案，例如「灰度 1/3 · 间隔 30s」。 */
    function canaryText(canary, hostCount) {
      if (!canary) return ''
      const total = Number(hostCount) > 0 ? Number(hostCount) : Math.max(canary.first, 1)
      const wait = canary.waitSec > 0 ? ' · 间隔 ' + canary.waitSec + 's' : ''
      return '灰度 ' + canary.first + '/' + total + wait
    }

    /** v0.6 A：把 step 的 hosts 摊平成主机行（带批次）。 */
    function hostRowsOf(step) {
      const list = step && Array.isArray(step.hosts) ? step.hosts : []
      return list.map((host, index) => ({
        key: (host && (host.host || host.name)) ? String(host.host || host.name) : 'host-' + index,
        name: String((host && (host.host || host.name)) || '未知主机'),
        batch: Number(host && host.batch) > 0 ? Number(host.batch) : 1,
        ok: Boolean(host && host.ok),
        health: (host && host.health) || '',
        restarted: (host && host.restarted) || '',
        error: (host && host.error) || '',
        skipped: Boolean(host && host.skipped),
      }))
    }

    /** v0.6 A：`canary.batches[]` 里的成功/失败标记 → is-* 状态类。 */
    function batchTone(batch) {
      if (!batch) return 'pending'
      if (batch.ok === true) return 'success'
      if (batch.ok === false) return 'failed'
      return 'running'
    }

    /** v0.6 C：审计动作 → 中文；未知动作原样显示。 */
    function operationLabel(action) {
      return OPERATION_LABELS[action] || action || '未知动作'
    }

    /** Host 路由的错误：带 `code` 与可选 `line`，供 UI 给出中文解释。 */
    function ApiError(message, code, extra) {
      const error = new Error(message)
      error.name = 'ApiError'
      error.code = code || ''
      if (extra && extra.line) error.line = extra.line
      if (extra && extra.status) error.status = extra.status
      // v0.5 生产护栏：Host 会把受影响的生产主机放在错误体里，UI 要原样列出来。
      if (extra && Array.isArray(extra.hosts)) error.hosts = extra.hosts
      return error
    }

    function buildQuery(params) {
      const search = new URLSearchParams()
      Object.keys(params || {}).forEach((key) => {
        const value = params[key]
        if (value === undefined || value === null || value === '') return
        search.set(key, String(value))
      })
      const text = search.toString()
      return text ? '?' + text : ''
    }

    async function callApi(name, params, signal) {
      let response
      try {
        response = await fetch(API_BASE + '/' + name + buildQuery(params), {
          method: 'GET',
          headers: REQUEST_HEADERS,
          signal,
        })
      } catch (error) {
        if (error && error.name === 'AbortError') throw error
        throw ApiError('请求 Host 失败：' + ((error && error.message) || '网络错误'), 'NETWORK')
      }
      let payload = null
      try {
        payload = await response.json()
      } catch (error) {
        payload = null
      }
      if (!payload || typeof payload !== 'object') {
        throw ApiError('Host 返回了无法解析的响应（HTTP ' + response.status + '）', 'BAD_RESPONSE', {
          status: response.status,
        })
      }
      if (payload.ok !== true) {
        throw ApiError(payload.error || 'Host 拒绝了这次请求', payload.code, {
          line: payload.line,
          hosts: payload.hosts,
          status: response.status,
        })
      }
      return payload
    }

    function explainError(error) {
      if (!error) return ''
      const hint = CODE_HINTS[error.code]
      if (!hint) return ''
      if (error.code === 'PIPE_INVALID' && error.line) return 'pipe.yml 第 ' + error.line + ' 行：' + hint
      return hint
    }

    function StatusBadge({ status }) {
      const tone = STATUS_LABELS[status] ? status : 'queued'
      return h('span', { className: 'cicd-status is-' + tone, title: '状态：' + status }, STATUS_LABELS[status] || status || '未知')
    }

    /** 空态/加载态/错误态共用的三个字形（纯文本，不引图标库）。 */
    const STATE_ICONS = { empty: '○', select: '↖', unavailable: '⚠' }

    /**
     * v3.0-P6-7：空态的三种情况必须分开说，否则用户读到同一句「还没有数据」。
     * - 真空：这条线上确实没有东西（「还没有运行记录」），要给出下一步做什么；
     * - 没选：数据有，只是当前没选中（「在左边选一条」）——它不是空，是等着被点；
     * - 不可用：功能本身没开（路由未启用 / 版本不支持），再刷新也没用。
     * tone 只影响配色与图标，文案仍由调用点给——统一的是形状而不是措辞。
     */
    function EmptyState({ text, title, hint, tone, action }) {
      const kind = tone === 'select' || tone === 'unavailable' ? tone : 'empty'
      return h('div', { className: 'cicd-empty is-' + kind, role: kind === 'unavailable' ? 'status' : null },
        h('div', { className: 'cicd-empty-icon', 'aria-hidden': 'true' }, STATE_ICONS[kind]),
        title ? h('div', { className: 'cicd-empty-title' }, title) : null,
        h('div', { className: 'cicd-empty-text' }, text),
        hint ? h('div', { className: 'cicd-empty-hint' }, hint) : null,
        action && action.label && typeof action.onClick === 'function'
          ? h('button', { className: 'cicd-button cicd-empty-action', type: 'button', onClick: action.onClick, disabled: Boolean(action.disabled) }, action.label)
          : null)
    }

    /**
     * v3.0-P6-7：加载态用骨架行而不是转圈——骨架的宽度就是内容的宽度，
     * 数据到达时页面不跳动；转圈只在「必须等一个不可分割的动作」时才用。
     */
    function LoadingState({ text, rows }) {
      const count = Number(rows) > 0 ? Math.min(Number(rows), 8) : 3
      return h('div', { className: 'cicd-loading', role: 'status', 'aria-busy': 'true' },
        h('span', { className: 'cicd-loading-text' }, text || '正在加载…'),
        h('div', { className: 'cicd-skeleton-list' }, Array.from({ length: count }, (unused, index) => h('div', { className: 'cicd-skeleton', key: 'sk-' + index }))))
    }

    function ErrorState({ error, onRetry, title }) {
      const hint = explainError(error)
      return h('div', { className: 'cicd-error', role: 'alert' },
        title ? h('div', { className: 'cicd-error-title' }, title) : null,
        h('div', { className: 'cicd-error-message' }, (error && error.message) || '未知错误'),
        error && error.code
          ? h('div', { className: 'cicd-error-code cicd-mono' }, error.code + (error.line ? ' · 第 ' + error.line + ' 行' : ''))
          : null,
        hint ? h('div', { className: 'cicd-error-hint' }, hint) : null,
        onRetry ? h('button', { className: 'cicd-button cicd-error-retry', type: 'button', onClick: onRetry }, '重试') : null)
    }

    /** 计划 / 运行的 stage 与 step 树；`showCommand` 打开时逐条显示 `$ 命令`，`onRunStage` 支持单阶段调试运行。 */
    function StageTree({ stages, showCommand, onRunStage, busy }) {
      if (!Array.isArray(stages) || stages.length === 0) return null
      return h('div', { className: 'cicd-stages' },
        stages.map((stage, index) => {
          const stageKey = stage && stage.id ? stage.id : 'stage-' + index
          const steps = Array.isArray(stage && stage.steps) ? stage.steps : []
          return h('div', { className: 'cicd-stage', key: stageKey },
            h('div', { className: 'cicd-stage-head' },
              h('span', { className: 'cicd-stage-name' }, (stage && (stage.name || stage.id)) || '未命名阶段'),
              h('span', { className: 'cicd-col-head-actions' },
                typeof onRunStage === 'function' && stage && stage.id
                  ? h('button', {
                    className: 'cicd-button cicd-button-sm',
                    type: 'button',
                    disabled: Boolean(busy),
                    onClick: () => onRunStage(stage.id),
                    title: '仅干跑这个阶段（及其前置依赖）',
                  }, '仅干跑此阶段')
                  : null,
                stage && stage.status ? h(StatusBadge, { status: stage.status }) : null)),
            steps.length === 0
              ? h('p', { className: 'cicd-note' }, '这个阶段没有步骤。')
              : steps.map((step, stepIndex) => {
                const stepKey = stageKey + ':' + (step && step.index !== undefined ? step.index : stepIndex)
                const flags = []
                if (step && step.kind && step.kind !== 'run') flags.push(step.kind)
                if (step && step.when && step.when !== 'always') flags.push('触发条件：' + step.when)
                if (step && step.manual) flags.push('手动')
                return h('div', { className: 'cicd-step-wrap', key: stepKey },
                  h('div', { className: 'cicd-step' },
                    h('span', { className: 'cicd-step-index cicd-mono cicd-num' }, String((step && step.index) !== undefined ? step.index : stepIndex).padStart(2, '0')),
                    h('span', { className: 'cicd-step-name' }, (step && (step.name || step.command)) || '未命名步骤'),
                    flags.length ? h('span', { className: 'cicd-step-flag' }, flags.join(' · ')) : null,
                    step && step.status ? h(StatusBadge, { status: step.status }) : null),
                  showCommand && step && step.command
                    ? h('code', { className: 'cicd-step-cmd cicd-mono' }, '$ ' + step.command)
                    : null)
              }))
        }))
    }

    /** 左列「当前项目与部署目标」：聚焦当前项目摘要（去重项目切换器）、自动触发、阶段计划与目标矩阵。 */
    function OverviewColumn({ projects, projectId, projectMetas, onOpenCreate, onOpenEditor, onOpenHosts, onOpenReleases, onRemoveProject, triggers, publicOrigin, onCopyWebhook, plan, onClosePlan, onPlanRetry, onRunStage, busy, targets, targetName, onSelectTarget }) {
      const [removeArmed, setRemoveArmed] = useState(false)
      const rmTimer = useRef(null)
      useEffect(() => () => { if (rmTimer.current) clearTimeout(rmTimer.current) }, [])
      useEffect(() => { setRemoveArmed(false) }, [projectId])
      const disarmRm = useCallback(() => {
        if (rmTimer.current) { clearTimeout(rmTimer.current); rmTimer.current = null }
        setRemoveArmed(false)
      }, [])
      const triggerRemove = () => {
        if (!projectId || typeof onRemoveProject !== 'function') return
        if (!removeArmed) {
          setRemoveArmed(true)
          if (rmTimer.current) clearTimeout(rmTimer.current)
          rmTimer.current = setTimeout(() => { rmTimer.current = null; setRemoveArmed(false) }, ROLLBACK_CONFIRM_MS)
          return
        }
        disarmRm()
        onRemoveProject(projectId)
      }
      const activeProj = (projects.items || []).find((p) => p && p.id === projectId) || null
      const activeGit = activeProj ? projectGitMeta(projectMetas && projectMetas[activeProj.id]) : { text: '', dirty: false }
      const trig = triggers && triggers.status === 'ready' ? triggers.data : null
      const trigObj = trig && trig.triggers ? trig.triggers : null
      const hasAutoTrigger = Boolean(trigObj && (trigObj.push || (Array.isArray(trigObj.schedules) && trigObj.schedules.length > 0)))
      const rawWebhookUrl = trig && trig.webhook && trig.webhook.url ? String(trig.webhook.url) : ''
      const effectiveWebhookUrl = rawWebhookUrl && publicOrigin
        ? rawWebhookUrl.replace(/^https?:\/\/[^/]+/, String(publicOrigin).replace(/\/+$/, ''))
        : rawWebhookUrl
      return h('section', { className: 'cicd-col cicd-col-overview' },
        h('div', { className: 'cicd-col-head' },
          h('span', { className: 'cicd-col-title' }, '项目与目标'),
          typeof onOpenReleases === 'function'
            ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: onOpenReleases, title: '查看当前目标的发布历史与回滚' }, '发布历史 →')
            : null),
        h('div', { className: 'cicd-col-body' },
          projects.status === 'loading' && !activeProj ? h(LoadingState, { text: '正在读取项目…', rows: 3 }) : null,
          projects.status === 'error' ? h(ErrorState, { title: '读取项目列表失败', error: projects.error, onRetry: projects.retry }) : null,
          projects.status === 'ready' && projects.items.length === 0
            ? h(EmptyState, {
              title: '还没有项目',
              text: '直接选择 DeepSeek Harness 工作区目录，或输入 Git 仓库即可生成 pipe.yml。',
              hint: '已有 pipe.yml 的目录会原样保留并直接接入。',
              action: onOpenCreate ? { label: '+ 新建或接入项目', onClick: onOpenCreate } : null,
            })
            : null,
          activeProj
            ? h('div', { className: 'cicd-proj-card' },
              h('div', { className: 'cicd-proj-card-head' },
                h('span', { className: 'cicd-target-name' }, activeProj.name || activeProj.id),
                h('span', { className: 'cicd-arm-group' },
                  typeof onOpenEditor === 'function'
                    ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: onOpenEditor }, '编辑 pipe.yml')
                    : null,
                  typeof onRemoveProject === 'function'
                    ? (removeArmed
                      ? h('span', { className: 'cicd-arm-group' },
                        h('button', { className: 'cicd-button cicd-button-sm cicd-button-armed', type: 'button', disabled: busy, onClick: triggerRemove, title: '仅移出流水线列表，绝不删除磁盘源码' }, '确认移出'),
                        h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmRm }, '取消'))
                      : h('button', { className: 'cicd-button cicd-button-sm', type: 'button', disabled: busy, onClick: triggerRemove, title: '从流水线列表移出（不删除磁盘文件）' }, '移出'))
                    : null)),
              h('span', { className: 'cicd-ws-path', title: activeProj.path }, activeProj.path || projectPipePath(activeProj)),
              activeGit.text
                ? h('span', { className: 'cicd-project-git' + (activeGit.dirty ? ' is-dirty' : ''), title: 'git：' + activeGit.text }, activeGit.text)
                : null,
              projectHasPipe(activeProj)
                ? null
                : h('p', { className: 'cicd-note' }, '这个项目缺少可用的 pipe.yml：' + (activeProj.error || '文件不存在')))
            : null,
          hasAutoTrigger
            ? h('div', { className: 'cicd-trigger-strip' },
              h('div', { className: 'cicd-trigger-row' },
                h('span', { className: 'cicd-form-label' }, '自动触发'),
                effectiveWebhookUrl && typeof onCopyWebhook === 'function'
                  ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: () => onCopyWebhook(effectiveWebhookUrl) }, '复制 Webhook')
                  : null),
              trigObj.push
                ? h('span', null, 'Push：' + ((trigObj.branches || []).join(', ') || '全部') + ((trigObj.tags && trigObj.tags.length) ? ' · Tag ' + trigObj.tags.join(', ') : ''))
                : null,
              Array.isArray(trigObj.schedules) && trigObj.schedules.length > 0
                ? trigObj.schedules.map((sched, sIdx) => h('span', { key: 'cron-' + sIdx, className: 'cicd-mono' }, 'Cron：' + sched.cron + (sched.target ? ' → ' + sched.target : '')))
                : null)
            : null,
          h('div', { className: 'cicd-section-title', style: { marginTop: '4px' } }, '阶段计划'),
          plan
            ? h('div', { className: 'cicd-plan' },
              h('div', { className: 'cicd-plan-head' },
                h('span', { className: 'cicd-plan-title' },
                  '计划 · ' + (plan.target || '') + (plan.data && plan.data.name ? ' · ' + plan.data.name : '')),
                h('button', { className: 'cicd-button cicd-plan-close', type: 'button', onClick: onClosePlan }, '收起')),
              plan.status === 'loading' ? h(LoadingState, { text: '正在读取计划…', rows: 2 }) : null,
              plan.status === 'error' ? h(ErrorState, { title: '读取计划失败', error: plan.error, onRetry: onPlanRetry }) : null,
              plan.status === 'ready'
                ? (plan.data && Array.isArray(plan.data.stages) && plan.data.stages.length > 0
                  ? h(StageTree, { stages: plan.data.stages, showCommand: true, onRunStage, busy })
                  : h(EmptyState, { text: 'pipe.yml 里没有可执行的阶段。' }))
                : null)
            : h('p', { className: 'cicd-note' }, '点上方「计划」预览这次会执行的阶段与步骤，支持单阶段干跑。'),
          h('div', { className: 'cicd-section-head' },
            h('span', { className: 'cicd-section-title' }, '部署目标'),
            typeof onOpenHosts === 'function'
              ? h('button', {
                className: 'cicd-button cicd-button-sm',
                type: 'button',
                onClick: onOpenHosts,
                title: '直接在 CI/CD 内维护多台 SSH 部署目标主机',
              }, '管理部署主机')
              : null),
          h(TargetsMatrix, { state: targets, targetName, onSelectTarget })))
    }

    /** 目标矩阵：每个 target 一张卡；hosts 逐台 chip（状态点）、current、keep、runtime 徽标。 */
    function TargetsMatrix({ state, targetName, onSelectTarget }) {
      return h('div', { className: 'cicd-targets' },
        state.status === 'loading' ? h(LoadingState, { text: '正在读取目标…', rows: 3 }) : null,
        state.status === 'error' ? h(ErrorState, { title: '读取目标失败', error: state.error, onRetry: state.retry }) : null,
        state.status === 'ready' && state.items.length === 0
          ? h(EmptyState, { title: '没有可部署的目标', text: '这个项目的 pipe.yml 里没有 targets。', hint: '在 pipe.yml 里加一段 targets:，写清主机与重启命令。', tone: 'empty' })
          : null,
        state.status === 'ready' && state.items.length > 0
          ? state.items.map((target) => {
            const hosts = Array.isArray(target.hosts) ? target.hosts : (target.hosts ? [target.hosts] : [])
            const runtime = (target && target.runtime) || 'static'
            // v0.5：Host 会把 env:/group:/tag: 选择器展开成具体别名，并标出哪些别名是生产主机。
            const envs = Array.isArray(target.envs) ? target.envs.filter((name) => typeof name === 'string' && name) : []
            const prodHosts = Array.isArray(target.prodHosts) ? target.prodHosts.filter((name) => typeof name === 'string' && name) : []
            // v0.6：灰度分批发布（pipe.yml 里 target.canary = first / waitSec）。
            const canary = canaryOf(target)
            const active = target.name === targetName
            const cardTitle = target.name + ' · ' + (hosts.join(', ') || '无主机') + (target.current ? ' · current ' + target.current : '')
            return h('button', {
              key: target.name,
              className: 'cicd-target-row cicd-target-card' + (active ? ' is-active' : ''),
              type: 'button',
              onClick: () => onSelectTarget(target.name),
              title: cardTitle,
            },
            h('span', { className: 'cicd-target-card-head' },
              h('span', { className: 'cicd-target-name' }, target.name),
              h('span', { className: 'cicd-target-runtime' }, runtime)),
            canary
              ? h('span', {
                className: 'cicd-target-canary',
                title: '灰度发布：先发 ' + canary.first + ' 台，等待 ' + canary.waitSec + 's 再发其余主机',
              }, canaryText(canary, hosts.length))
              : null,
            target.strategy
              ? h('span', { className: 'cicd-target-strategy', title: '发布策略：' + (target.strategy.type || 'serial') }, '策略 ' + (target.strategy.type || 'serial'))
              : null,
            hosts.length > 0
              ? h('span', { className: 'cicd-target-hosts' },
                h('span', { className: 'cicd-host-count', title: hosts.length + ' 台主机' }, hosts.length + ' 台'),
                hosts.map((host, hostIndex) => {
                  const hostName = typeof host === 'string' ? host : String((host && (host.name || host.host)) || '')
                  const hostStatus = host && typeof host === 'object' && typeof host.status === 'string' ? host.status : ''
                  const isProd = prodHosts.includes(hostName)
                  return h('span', { key: hostName + ':' + hostIndex, className: 'cicd-host-chip' + (isProd ? ' is-prod' : ''), title: hostName + (isProd ? '（生产）' : '') },
                    h('span', { className: 'cicd-host-dot' + (hostStatus ? ' is-' + hostStatus : '') }),
                    h('span', { className: 'cicd-host-name' }, hostName),
                    isProd ? h('span', { className: 'cicd-host-prod-icon', title: '生产主机' }, '🔒') : null)
                }))
              : null,
            prodHosts.length > 0 || envs.length > 0 || target.envsUnknown
              ? h('span', { className: 'cicd-target-envs' },
                prodHosts.length > 0
                  ? h('span', { className: 'cicd-env-chip is-prod', title: '生产主机：' + prodHosts.join('、') }, '生产 ' + prodHosts.length)
                  : null,
                envs.filter((name) => name !== 'prod').map((name) => h('span', { key: name, className: 'cicd-env-chip' }, name)),
                target.envsUnknown
                  ? h('span', { className: 'cicd-env-chip', title: 'Host 暂时读不到主机环境标签（dsh-remote 未就绪或没配 env）' }, '环境未知')
                  : null)
              : null,
            h('span', { className: 'cicd-target-meta' }, [target.mode, target.path, target.service].filter(Boolean).join(' · ')),
            target.current ? h('span', { className: 'cicd-target-current cicd-mono' }, '当前 ' + shortId(target.current, 14)) : null,
            typeof target.keep === 'number' ? h('span', { className: 'cicd-target-keep' }, '保留 ' + target.keep + ' 份') : null,
            target.health ? h('span', { className: 'cicd-target-health' }, '健康检查：' + target.health) : null)
          })
          : null)
    }

    /** 中列「运行详情」：上方运行记录（选择器），下方选中运行的步骤时间线与日志。 */
    function RunsDetailColumn({ runs, onRefreshRuns, selectedRunId, onSelectRun, run, stages, canary, jobs, logState, onReloadLog, highlightLine, logJobId, onSelectJob, onSearchLine, onCancelRun, cancelArmedId, onDisarmCancel, onOpenApprovals, busy }) {
      const batches = canary && Array.isArray(canary.batches) ? canary.batches.filter(Boolean) : []
      const firstDone = batches.some((batch) => Number(batch.index) === 1 && batch.ok === true)
      const hostTotal = (Array.isArray(stages) ? stages : [])
        .flatMap((stage) => (Array.isArray(stage && stage.steps) ? stage.steps : []))
        .flatMap((step) => (Array.isArray(step && step.hosts) ? step.hosts : [])).length
      const canaryFirst = canary && Number(canary.first) > 0 ? Number(canary.first) : 0
      const canaryWait = canary && Number(canary.waitSec) > 0 ? Number(canary.waitSec) : 0
      const remaining = hostTotal > canaryFirst ? hostTotal - canaryFirst : 0
      const hold = Boolean(run && run.status === 'running' && canaryFirst > 0 && firstDone)
      const jobRows = runJobsOf(jobs, logState && logState.jobs)
      const canCancel = Boolean(run && (run.status === 'running' || run.status === 'queued') && typeof onCancelRun === 'function')
      const cancelArmed = Boolean(run && cancelArmedId === run.id)
      const waitingApproval = Boolean(run && (run.status === 'waiting' || run.status === 'waiting_approval'))
      return h('section', { className: 'cicd-col cicd-col-detail' },
        h('div', { className: 'cicd-col-head' },
          h('span', { className: 'cicd-col-title' }, run ? '运行详情 · ' + shortId(run.id, 20) : '运行详情'),
          h('span', { className: 'cicd-col-head-actions' },
            canCancel
              ? h('span', { className: 'cicd-arm-group' },
                h('button', {
                  className: 'cicd-button cicd-button-sm' + (cancelArmed ? ' cicd-button-armed' : ' cicd-button-danger'),
                  type: 'button',
                  disabled: Boolean(busy),
                  onClick: () => onCancelRun(run.id),
                  title: cancelArmed ? '再点一次立即终止本次运行（Esc 可取消）' : '终止当前正在执行的运行',
                }, cancelArmed ? '确认取消运行' : '取消运行'),
                cancelArmed && typeof onDisarmCancel === 'function'
                  ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: onDisarmCancel }, '取消')
                  : null)
              : null,
            waitingApproval && typeof onOpenApprovals === 'function'
              ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: onOpenApprovals }, '去审批')
              : null,
            run ? h(StatusBadge, { status: run.status }) : null)),
        h('div', { className: 'cicd-col-body' },
          h('div', { className: 'cicd-runs' },
            h('div', { className: 'cicd-runs-head' },
              h('span', null, '运行记录' + (runs.items.length ? '（' + runs.items.length + '）' : ''))),
            runs.status === 'loading' && runs.items.length === 0 ? h(LoadingState, { text: '正在读取运行记录…', rows: 3 }) : null,
            runs.status === 'error' ? h(ErrorState, { title: '读取运行记录失败', error: runs.error, onRetry: onRefreshRuns }) : null,
            runs.status !== 'error' && runs.items.length === 0 && runs.status !== 'loading'
              ? h(EmptyState, { title: '还没有运行记录', text: '点工具条上的「运行」或「干跑」开始第一次。', hint: '干跑只打印计划、不碰主机，适合先确认命令。' })
              : null,
            runs.items.map((row) => h('button', {
              key: row.id,
              className: 'cicd-run-row' + (STATUS_LABELS[row.status] ? ' is-' + row.status : '') + (row.id === selectedRunId ? ' is-active' : ''),
              type: 'button',
              onClick: () => onSelectRun(row.id),
              title: row.id,
            },
            h('div', { className: 'cicd-run-row-head' },
              h('span', { className: 'cicd-run-id cicd-mono' }, shortId(row.id, 16)),
              h(StatusBadge, { status: row.status })),
            h('div', { className: 'cicd-run-meta' },
              [row.target, formatTime(row.startedAt), row.dryRun ? '干跑' : '', formatDuration(runDurationMs(row))]
                .filter(Boolean).join(' · ')),
            row.error ? h('div', { className: 'cicd-run-error' }, row.error) : null))),
          run
            ? h('div', { className: 'cicd-detail', key: 'detail-' + run.id },
              h('dl', { className: 'cicd-detail-meta' },
                h('dt', null, '目标'), h('dd', null, run.target || '—'),
                h('dt', null, '开始'), h('dd', null, formatTime(run.startedAt)),
                h('dt', null, '耗时'), h('dd', null, formatDuration(runDurationMs(run))),
                h('dt', null, '类型'), h('dd', null, run.dryRun ? '干跑（不执行真实命令）' : '真实运行')),
              run.error ? h('p', { className: 'cicd-detail-failure' }, '失败原因：' + run.error) : null,
              run.status === 'failed' ? h('p', { className: 'cicd-notify-hint' }, '已按配置推送通知（webhooks 可在插件配置的 notify.webhooks 里改）。') : null,
              hold
                ? h('div', { className: 'cicd-canary-hold', role: 'status' },
                  '第一批 ' + canaryFirst + ' 台已成功，等待 ' + canaryWait + 's 后发剩余 ' + remaining + ' 台')
                : null,
              batches.length > 0
                ? h('div', { className: 'cicd-canary-batches' },
                  h('span', null, '灰度批次'),
                  batches.map((batch, index) => {
                    const tone = batchTone(batch)
                    const hostList = Array.isArray(batch.hosts) ? batch.hosts : []
                    return h('span', {
                      key: 'batch-' + (batch.index !== undefined ? batch.index : index),
                      className: 'cicd-canary-batch',
                      title: hostList.length > 0 ? hostList.join('、') : '',
                    },
                    h('span', { className: 'cicd-host-dot is-' + tone }),
                    h('span', null, '第 ' + (Number(batch.index) || index + 1) + ' 批 · ' + hostList.length + ' 台'))
                  }))
                : null,
              stages && stages.length > 0
                ? h('div', null,
                  h('div', { className: 'cicd-section-title' }, '步骤时间线'),
                  h(StepsTimeline, { stages, jobs: jobRows }))
                : h('p', { className: 'cicd-note' }, '历史运行不保留内存步骤明细，完整输出见下方日志。'),
              h(LogView, {
                runId: run.id,
                logState,
                onReloadLog,
                highlightLine,
                logJobId: logJobId || '',
                jobOptions: jobRows,
                onSelectJob,
                onSearchLine,
              }))
            : h(EmptyState, { tone: 'select', text: '在上方运行记录里选一条，这里显示步骤时间线与日志。' })))
    }

    /**
     * 这次运行有哪些 job（v3.0-P1）。
     *
     * 两个来源：`/run` 的返回带完整 job 图（有状态、耗时、错误），历史运行只有 `/log` 返回的
     * 分片日志文件名清单（只有 id）。两者都归一成 `{id, status, ...}`，UI 不必分情况处理；
     * 状态缺失时按「未知」渲染，而不是假装成功。
     */
    function runJobsOf(jobGraph, jobLogs) {
      const fromGraph = jobGraph && Array.isArray(jobGraph.items) ? jobGraph.items : null
      if (fromGraph && fromGraph.length > 0) return fromGraph
      const listed = Array.isArray(jobLogs) ? jobLogs : []
      return listed.map((item) => ({ id: item.jobId || item.id || '', status: '', stage: '' }))
    }

    /** steps 时间线：stage 标题行 +（有 job 图时）job 行 + 每步一行（状态点 / 耗时 / 一行摘要）。 */
    function StepsTimeline({ stages, jobs }) {
      const rows = timelineRows(stages, jobs)
      if (rows.length === 0) return null
      return h('div', { className: 'cicd-timeline' },
        rows.map((row) => {
          if (row.kind === 'stage') {
            return h('div', { className: 'cicd-timeline-stage', key: row.key },
              h('span', null, (row.stage && (row.stage.name || row.stage.id)) || '未命名阶段'),
              row.stage && row.stage.status ? h(StatusBadge, { status: row.stage.status }) : null)
          }
          if (row.kind === 'job') {
            const job = row.job
            const jobMeta = job
              ? [job.kind && job.kind !== 'build' ? job.kind : '', typeof job.durationMs === 'number' ? '耗时 ' + formatDuration(job.durationMs) : '']
                .filter(Boolean).join(' · ')
              : '未归属任何 job'
            return h('div', { className: 'cicd-timeline-job', key: row.key, title: job && job.needs && job.needs.length ? '依赖：' + job.needs.join('、') : '' },
              h('span', { className: 'cicd-timeline-job-name cicd-mono' }, job ? shortId(job.id, 40) : '（未分组）'),
              jobMeta ? h('span', { className: 'cicd-timeline-job-meta' }, jobMeta) : null,
              job && job.status ? h(StatusBadge, { status: job.status }) : null)
          }
          const step = row.step
          const status = step && STATUS_LABELS[step.status] ? step.status : 'pending'
          const duration = step && typeof step.durationMs === 'number' ? formatDuration(step.durationMs) : ''
          const exit = step && typeof step.exitCode === 'number' && step.exitCode !== -1 ? 'exit ' + step.exitCode : ''
          const meta = [duration ? '耗时 ' + duration : '', exit].filter(Boolean).join(' · ')
          const summary = step && step.error
            ? step.error
            : step && step.command
              ? '$ ' + step.command
              : (step && step.kind && step.kind !== 'run' ? step.kind : '')
          const hosts = hostRowsOf(step)
          // v0.6 A：每台主机一行，标出它属于第几批（灰度时分批发布）。
          const hostRows = hosts.length > 0
            ? h('div', { className: 'cicd-host-rows' }, hosts.map((host) => {
              const tone = host.skipped ? 'skipped' : host.ok ? 'success' : host.error ? 'failed' : 'running'
              const tail = [host.health, host.error].filter(Boolean).join(' · ')
              return h('div', { className: 'cicd-host-row', key: host.key, title: host.name + (tail ? ' · ' + tail : '') },
                h('span', { className: 'cicd-host-dot is-' + tone }),
                h('span', { className: 'cicd-host-name' }, host.name),
                h('span', { className: 'cicd-host-batch' }, '第 ' + host.batch + ' 批'),
                tail ? h('span', { className: 'cicd-host-health' }, tail) : null)
            }))
            : null
          return h('div', { className: 'cicd-timeline-step-wrap', key: row.key },
            h('div', { className: 'cicd-timeline-step' },
              h('span', { className: 'cicd-timeline-dot is-' + status, title: '状态：' + ((step && step.status) || 'pending') }),
              h('span', { className: 'cicd-timeline-main' },
                h('span', { className: 'cicd-timeline-name' }, (step && (step.name || step.command)) || '未命名步骤'),
                meta ? h('span', { className: 'cicd-timeline-meta' }, meta) : null,
                summary ? h('span', { className: 'cicd-timeline-summary' + (step && step.status === 'failed' ? ' is-failed' : '') }, shortId(summary, 120)) : null)),
            hostRows)
        }))
    }

    /**
     * 日志区：跟随末尾（上滚暂停 / 点击恢复）+ 下载 + 重新读取。
     *
     * v3.0-P1：DSL v2 里一个 stage 的多个 job 是并行的，主日志是一份交错时间线；
     * `logJobId` 选某条分片时只显示那个 job 自己的输出。「全部」= 老行为。
     */
    /**
     * v3.0-P6-4：日志窗口的虚拟滚动。
     *
     * 一条日志渲染成一个 <p> 在 200 行时没问题，10 万行时浏览器要为 10 万个节点做布局——
     * 每次轮询把整段日志换掉就是一次十万节点的重建，用户看到的是页面卡死而不是「日志在动」。
     * 这里只渲染可见区间（外加 overscan）：画布按总行数撑出高度，窗口整块用 transform 偏移，
     * 节点数恒定在几十个，滚动条仍反映真实长度。
     * 行高必须固定，否则窗口内的偏移没法反推行号——所以日志行禁用换行（white-space:pre + overflow:hidden）。
     */
    const LOG_LINE_HEIGHT = 16
    const LOG_OVERSCAN = 12

    function LogView({ runId, logState, onReloadLog, highlightLine, logJobId, jobOptions, onSelectJob, onSearchLine }) {
      const logRef = useRef(null)
      const [follow, setFollow] = useState(true)
      const [scrollTop, setScrollTop] = useState(0)
      const [viewport, setViewport] = useState(320)
      const [query, setQuery] = useState('')
      const lines = Array.isArray(logState.lines) ? logState.lines : []
      const linesCount = lines.length
      const mark = Number(highlightLine) > 0 ? Number(highlightLine) : 0
      const jobId = logJobId || ''
      // 只有一个 job（或根本没分片）时下拉没有意义：唯一选项等于没有选择，还占一行工具条。
      const jobs = (Array.isArray(jobOptions) ? jobOptions : []).filter((job) => job && job.id)
      const showJobPicker = jobs.length > 1 && typeof onSelectJob === 'function'

      // 跟随中且新日志到达（或刚恢复跟随）时滚到末尾；用户上滚后不再打扰。
      useEffect(() => {
        if (!follow) return
        const node = logRef.current
        if (!node) return
        node.scrollTop = node.scrollHeight
        setScrollTop(node.scrollTop)
      }, [follow, logState.lines])

      // 容器尺寸会随布局变化（窄屏两列 / 侧栏折叠），用 ResizeObserver 保持虚拟滚动窗口准确。
      useEffect(() => {
        const node = logRef.current
        if (!node || typeof node.clientHeight !== 'number') return undefined
        if (node.clientHeight > 0) setViewport(node.clientHeight)
        if (typeof ResizeObserver !== 'function') return undefined
        const observer = new ResizeObserver(() => {
          if (node.clientHeight > 0) setViewport(node.clientHeight)
        })
        observer.observe(node)
        return () => observer.disconnect()
      }, [linesCount])

      const scrollToLine = useCallback((lineNumber) => {
        const node = logRef.current
        if (!node || !(lineNumber > 0)) return
        setFollow(false)
        // 让目标行落在窗口正中：顶部留 40% 的上下文，否则用户得自己往上翻才能看清前因。
        const target = Math.max(0, (lineNumber - 1) * LOG_LINE_HEIGHT - Math.round(node.clientHeight * 0.4))
        node.scrollTop = target
        setScrollTop(node.scrollTop)
      }, [])

      useEffect(() => {
        if (!mark) return
        scrollToLine(mark)
      }, [mark, logState.lines, scrollToLine])

      const onScroll = useCallback((event) => {
        const node = event && event.currentTarget
        if (!node || typeof node.scrollHeight !== 'number') return
        setScrollTop(node.scrollTop)
        const atBottom = node.scrollHeight - node.scrollTop - node.clientHeight <= 40
        setFollow(atBottom)
      }, [])

      const resumeFollow = useCallback(() => {
        setFollow(true)
        const node = logRef.current
        if (node) {
          node.scrollTop = node.scrollHeight
          setScrollTop(node.scrollTop)
        }
      }, [])

      const onDownload = useCallback(() => {
        if (linesCount === 0) return
        try {
          const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' })
          const url = URL.createObjectURL(blob)
          const anchor = document.createElement('a')
          anchor.href = url
          anchor.download = (runId || 'run') + (jobId ? '-' + jobId.replace(/[^A-Za-z0-9_.-]+/g, '_') : '') + '.log'
          if (document.body && typeof document.body.appendChild === 'function') {
            document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()
          }
          setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (error) {
          // 环境不支持 Blob / DOM 下载时静默：日志仍可在线查看。
        }
      }, [lines, linesCount, runId, jobId])

      const hits = (() => {
        const needle = query.trim().toLowerCase()
        if (!needle || linesCount === 0) return []
        const found = []
        for (let index = 0; index < lines.length; index += 1) {
          const line = String(lines[index] == null ? '' : lines[index])
          if (line.toLowerCase().indexOf(needle) >= 0) found.push(index + 1)
          if (found.length >= 500) break
        }
        return found
      })()
      const hitSet = new Set(hits)
      const [hitCursor, setHitCursor] = useState(0)
      useEffect(() => { setHitCursor(0) }, [query, runId, jobId])
      const jumpHit = useCallback((delta) => {
        if (hits.length === 0) return
        let picked = hitCursor
        setHitCursor((current) => {
          const next = ((current + delta) % hits.length + hits.length) % hits.length
          picked = next
          return next
        })
        const lineNumber = hits[picked]
        scrollToLine(lineNumber)
        if (typeof onSearchLine === 'function') onSearchLine(lineNumber)
      }, [hits, hitCursor, scrollToLine, onSearchLine])

      const totalHeight = linesCount * LOG_LINE_HEIGHT
      const first = Math.max(0, Math.floor(scrollTop / LOG_LINE_HEIGHT) - LOG_OVERSCAN)
      const last = Math.min(linesCount, Math.ceil((scrollTop + viewport) / LOG_LINE_HEIGHT) + LOG_OVERSCAN)
      const visible = lines.slice(first, last)

      return h('div', { className: 'cicd-log-section' },
        h('div', { className: 'cicd-section-title' },
          h('span', { className: 'cicd-log-tools' },
            showJobPicker
              ? h('select', {
                className: 'cicd-select cicd-log-job-select',
                value: jobId || '',
                onChange: (event) => onSelectJob(event.currentTarget.value),
                'aria-label': '只看某个任务分片的日志',
                title: '并行任务的日志在主时间线里是交错的；选一个分片只看它自己的输出',
              },
              h('option', { value: '' }, '全部任务（合并时间线）'),
              jobs.map((job) => h('option', { key: job.id, value: job.id }, job.id)))
              : null,
            h('div', { className: 'cicd-log-search' },
              h('input', {
                className: 'cicd-log-search-input',
                value: query,
                onChange: (event) => setQuery(event.currentTarget.value),
                onKeyDown: (event) => {
                  if (event.key === 'Escape' && query) {
                    event.preventDefault()
                    event.stopPropagation()
                    setQuery('')
                    return
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    jumpHit(event.shiftKey ? -1 : 1)
                  }
                },
                placeholder: '在日志里找…',
                'aria-label': '在日志里查找',
                spellCheck: false,
              }),
              query
                ? h('button', { className: 'cicd-button', type: 'button', onClick: () => setQuery(''), title: '清空查找（Esc）' }, '×')
                : null,
              query.trim()
                ? h('span', { className: 'cicd-log-search-count' }, hits.length === 0 ? '无匹配' : (hitCursor + 1) + '/' + hits.length + (hits.length >= 500 ? '+' : ''))
                : null,
              query.trim() && hits.length > 0
                ? h('button', { className: 'cicd-button', type: 'button', onClick: () => jumpHit(-1), title: '上一处（Shift+Enter）' }, '↑')
                : null,
              query.trim() && hits.length > 0
                ? h('button', { className: 'cicd-button', type: 'button', onClick: () => jumpHit(1), title: '下一处（Enter）' }, '↓')
                : null),
            h('button', {
              className: 'cicd-button cicd-log-follow',
              type: 'button',
              'aria-pressed': follow,
              onClick: resumeFollow,
              title: follow ? '新日志到达时自动滚到末尾；上滚会暂停' : '已暂停跟随：点击恢复滚动到末尾',
            }, follow ? '跟随末尾' : '恢复跟随'),
            h('button', { className: 'cicd-button cicd-log-download', type: 'button', onClick: onDownload, disabled: linesCount === 0 }, '下载日志'),
            h('button', { className: 'cicd-button', type: 'button', onClick: onReloadLog, disabled: logState.status === 'loading' }, logState.status === 'loading' ? '读取中…' : '重新读取')),
          h('span', null, jobId
            ? '仅 ' + shortId(jobId, 28) + ' · ' + linesCount + ' 行'
            : (logState.live ? '实时日志 · ' : '日志 · ') + linesCount + ' 行')),
        logState.status === 'error'
          ? h(ErrorState, {
            title: '读取日志失败',
            error: logState.error,
            onRetry: jobId && typeof onSelectJob === 'function' ? () => onSelectJob('') : onReloadLog,
          })
          : linesCount === 0
            ? logState.status === 'loading'
              ? h(LoadingState, { text: '正在读取日志…', rows: 4 })
              : h('div', { className: 'cicd-log' }, h('div', { className: 'cicd-log-placeholder' }, h(EmptyState, { text: '这个运行还没有日志输出。', hint: '运行刚开始时日志是空的，等几秒或点「重新读取」。' })))
            : h('div', { className: 'cicd-log', ref: logRef, onScroll, role: 'log', 'aria-label': '运行日志' },
              h('div', { className: 'cicd-log-canvas', style: { height: totalHeight + 'px' } },
                h('div', {
                  className: 'cicd-log-window',
                  style: { transform: 'translateY(' + (first * LOG_LINE_HEIGHT) + 'px)' },
                }, visible.map((line, offset) => {
                  const lineNumber = first + offset + 1
                  const cleanLine = stripAnsi(line)
                  const isErr = isErrorLogLine(cleanLine)
                  return h('p', {
                    className: 'cicd-log-line cicd-mono' + (mark === lineNumber ? ' is-highlight' : '') + (hitSet.has(lineNumber) ? ' is-hit' : '') + (isErr ? ' is-log-err' : ''),
                    key: lineNumber,
                    'data-log-line': lineNumber,
                  },
                  h('span', {
                    className: 'cicd-log-lineno',
                    title: '点击高亮第 ' + lineNumber + ' 行并更新分享链接',
                    onClick: () => { if (typeof onSearchLine === 'function') onSearchLine(lineNumber) },
                  }, String(lineNumber)),
                  h('span', { className: 'cicd-log-text' }, cleanLine))
                })))))
    }
    /**
     * v3.0-P6-5：命令面板（⌘K / Ctrl+K）。
     *
     * 面板有九个视图、每次运行有 stage/job/target/run 四层对象，光靠左侧导航点，
     * 「跳到某个 target 的某次运行」得点五六下；命令面板把「去哪儿」和「做什么」压成一次输入。
     * 它只做路由与已有动作的转发——不新增任何写操作，所以键盘快并不等于更容易误操作：
     * 真正会改机器的动作（运行/回滚）仍然要经过原有的二次确认。
     */
    function CommandPalette({ open, items, onClose, onRun }) {
      const [query, setQuery] = useState('')
      const [cursor, setCursor] = useState(0)
      const inputRef = useRef(null)

      useEffect(() => {
        if (!open) return
        setQuery('')
        setCursor(0)
        // 打开就聚焦：面板靠键盘驱动，让用户先点一下输入框等于把键盘价值砍掉一半。
        const node = inputRef.current
        if (node && typeof node.focus === 'function') node.focus()
      }, [open])

      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        if (!needle) return items
        return items.filter((item) => (
          String(item.label || '').toLowerCase().indexOf(needle) >= 0
          || String(item.hint || '').toLowerCase().indexOf(needle) >= 0
          || String(item.kind || '').toLowerCase().indexOf(needle) >= 0))
      }, [items, query])

      useEffect(() => {
        if (cursor >= filtered.length) setCursor(filtered.length === 0 ? 0 : filtered.length - 1)
      }, [filtered.length, cursor])

      if (!open) return null
      const choose = (item) => {
        if (!item) return
        onClose()
        if (typeof onRun === 'function') onRun(item)
      }
      return h('div', {
        className: 'cicd-palette-mask',
        role: 'presentation',
        onMouseDown: (event) => { if (event.target === event.currentTarget) onClose() },
      },
      h('div', {
        className: 'cicd-palette',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '命令面板',
      },
      h('input', {
        ref: inputRef,
        className: 'cicd-palette-input',
        value: query,
        placeholder: '跳到视图 / 目标 / 运行，或者输入动作…',
        'aria-label': '命令面板搜索',
        spellCheck: false,
        onChange: (event) => setQuery(event.currentTarget.value),
        onKeyDown: (event) => {
          const key = event.key
          if (key === 'Escape') { event.preventDefault(); onClose(); return }
          if (key === 'ArrowDown') { event.preventDefault(); setCursor((c) => Math.min(filtered.length - 1, c + 1)); return }
          if (key === 'ArrowUp') { event.preventDefault(); setCursor((c) => Math.max(0, c - 1)); return }
          if (key === 'Enter') { event.preventDefault(); choose(filtered[cursor]) }
        },
      }),
      filtered.length === 0
        ? h('div', { className: 'cicd-palette-empty' }, '没有匹配的命令。')
        : h('ul', { className: 'cicd-palette-list', role: 'listbox' }, filtered.map((item, index) => h('li', {
          key: item.id,
          role: 'option',
          'aria-selected': index === cursor,
          className: 'cicd-palette-item' + (index === cursor ? ' is-active' : ''),
          onMouseEnter: () => setCursor(index),
          onMouseDown: (event) => { event.preventDefault(); choose(item) },
        },
        h('span', { className: 'cicd-palette-kind' }, item.kind),
        h('span', { className: 'cicd-palette-label' }, item.label),
        item.hint ? h('span', { className: 'cicd-palette-hint' }, item.hint) : null))),
      h('div', { className: 'cicd-palette-foot' }, '↑↓ 选择 · Enter 执行 · Esc 关闭')))
    }
    /** 发布记录表格（列：版本 / 目标 / 主机 / 部署时间 / 状态 / 操作），整页视图与右列共用。 */
    function ReleaseTable({ items, rollbackId, onRollback, onDisarmRollback, busy }) {
      return h('div', { className: 'cicd-table-wrap' },
        h('table', { className: 'cicd-table' },
          h('thead', null, h('tr', null,
            ['版本', '目标', '主机', '部署时间', '状态', '操作']
              .map((label) => h('th', { key: label }, label)))),
          h('tbody', null, items.map((release) => {
            const active = Boolean(release.activatedAt) || release.status === 'active'
            const armed = rollbackId === release.id
            return h('tr', { key: release.id, className: 'cicd-release-row' + (active ? ' is-active' : '') },
              h('td', { className: 'cicd-release-cell cicd-release-id cicd-mono', title: release.id }, shortId(release.id, 24)),
              h('td', { className: 'cicd-release-cell' }, release.target || '—'),
              h('td', { className: 'cicd-release-cell' },
                release.host || '—',
                release.env ? h('span', { className: 'cicd-release-env', title: '部署环境：' + release.env }, release.env) : null),
              h('td', { className: 'cicd-release-cell' }, formatTime(release.createdAt)),
              h('td', { className: 'cicd-release-cell' }, active
                ? h('span', { className: 'cicd-status is-success' }, '已激活')
                : h('span', { className: 'cicd-status' }, STATUS_LABELS[release.status] || release.status || '历史版本')),
              h('td', { className: 'cicd-release-cell cicd-release-act' },
                h('span', { className: 'cicd-arm-group' },
                  h('button', {
                    className: 'cicd-rollback' + (armed ? ' is-armed' : ''),
                    type: 'button',
                    onClick: () => onRollback(release),
                    disabled: Boolean(busy),
                    title: armed ? '再点一次确认回滚到这个版本（Esc 可取消）' : '把 current 切回这个版本',
                  }, busy ? '回滚中…' : armed ? '确认回滚' : '回滚到此版本'),
                  armed && typeof onDisarmRollback === 'function'
                    ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: onDisarmRollback }, '取消')
                    : null)))
          }))))
    }

    /** 「发布记录」整页视图。 */
    function ReleasesView({ state, targetName, onRefresh, rollbackId, onRollback, onDisarmRollback, busy }) {
      return h('div', { className: 'cicd-releases' },
        h('div', { className: 'cicd-releases-head' },
          h('span', { className: 'cicd-col-title' }, '发布记录' + (targetName ? ' · ' + targetName : '')),
          h('button', { className: 'cicd-button', type: 'button', onClick: onRefresh, disabled: state.status === 'loading' }, state.status === 'loading' ? '刷新中…' : '刷新')),
        state.status === 'loading' && state.items.length === 0 ? h(LoadingState, { text: '正在读取发布记录…', rows: 3 }) : null,
        state.status === 'error' ? h(ErrorState, { title: '读取发布记录失败', error: state.error, onRetry: onRefresh }) : null,
        state.status !== 'error' && state.items.length === 0 && state.status !== 'loading'
          ? h(EmptyState, { text: '还没有发布记录。', hint: '运行一次带部署的流水线后，这里会列出可回滚的版本。' })
          : null,
        state.items.length > 0
          ? h(ReleaseTable, { items: state.items, rollbackId, onRollback, onDisarmRollback, busy })
          : null)
    }

    /** 右列「发布记录」：三列布局里的发布记录（窄屏时叠到详情下方）。 */
    function ReleasesColumn({ state, targetName, onRefresh, rollbackId, onRollback, onDisarmRollback, busy }) {
      return h('section', { className: 'cicd-col cicd-col-releases' },
        h('div', { className: 'cicd-col-head' },
          h('span', { className: 'cicd-col-title' }, '发布记录' + (targetName ? ' · ' + targetName : '')),
          h('button', {
            className: 'cicd-button cicd-releases-refresh',
            type: 'button',
            onClick: onRefresh,
            disabled: state.status === 'loading' || !targetName,
          }, state.status === 'loading' ? '刷新中…' : '刷新')),
        h('div', { className: 'cicd-col-body' },
          state.status === 'loading' && state.items.length === 0 ? h(LoadingState, { text: '正在读取发布记录…', rows: 3 }) : null,
          state.status === 'error' ? h(ErrorState, { title: '读取发布记录失败', error: state.error, onRetry: onRefresh }) : null,
          state.status !== 'error' && state.items.length === 0 && state.status !== 'loading'
            ? h(EmptyState, { text: '还没有发布记录。', hint: '运行一次带部署的流水线后，这里会列出可回滚的版本。' })
            : null,
          state.items.length > 0
            ? h(ReleaseTable, { items: state.items, rollbackId, onRollback, onDisarmRollback, busy })
            : null))
    }

    const AUDIT_RESULTS = ['', 'allow', 'deny']
    const AUDIT_RESULT_LABELS = { allow: '允许', deny: '拒绝', error: '出错' }
    const AUDIT_ACTION_LABELS = {
      run: '运行',
      deploy: '部署',
      rollback: '回滚',
      approve: '审批',
      login: '登录',
      logout: '登出',
      user: '用户',
      member: '成员',
      token: 'Token',
      secret: '密钥',
      lock: '部署锁',
      runner: '构建主机',
      policy: '权限',
      db: '数据库',
      artifact: '制品',
      env: '环境',
      config: '配置',
    }
    function auditLabel(action) {
      const text = String(action || '')
      if (!text) return '未知动作'
      const tail = text.includes('.') ? text.slice(text.lastIndexOf('.') + 1) : text
      return AUDIT_ACTION_LABELS[tail] || operationLabel(text)
    }

    function AuditView({ state, limit, onLimit, filters, onFilter, onClearFilters, onRefresh, onVerify, onExport, onFilterNow }) {
      const items = Array.isArray(state.items) ? state.items : []
      const stats = state.stats || null
      const verify = state.verify || null
      const loading = state.status === 'loading'
      const unsupported = Boolean(state.unsupported)
      const total = typeof state.total === 'number' ? state.total : 0
      const current = filters || {}
      const hasFilters = Boolean(current.action || current.actor || current.result)
      const bind = (key) => (event) => onFilter(key, event.currentTarget.value)
      const submitNow = (event) => { if (event.key === 'Enter') { event.preventDefault(); onFilterNow() } }
      return h('div', { className: 'cicd-audit' },
        h('div', { className: 'cicd-audit-head' },
          h('span', { className: 'cicd-col-title' }, '操作审计'
            + (stats && typeof stats.events === 'number'
              ? '（链上共 ' + stats.events + ' 条' + (stats.denied ? '，被拒 ' + stats.denied + ' 条' : '') + '）'
              : (items.length > 0 ? '（' + items.length + '）' : ''))),
          h('select', {
            className: 'cicd-select cicd-audit-limit',
            value: String(limit || state.limit || AUDIT_DEFAULT_LIMIT),
            onChange: (event) => onLimit && onLimit(Number(event.currentTarget.value)),
            'aria-label': '每次读多少条记录',
            title: '每次从链尾往前读多少条（校验哈希链始终重算最后 1000 条）',
          }, AUDIT_LIMITS.map((value) => h('option', { key: value, value: String(value) }, '最近 ' + value + ' 条'))),
          h('button', {
            className: 'cicd-button cicd-audit-verify',
            type: 'button',
            onClick: onVerify,
            disabled: loading || Boolean(state.verifying) || unsupported,
            title: '逐条重算哈希链：任何一条被改过都会指出断在第几条',
          }, state.verifying ? '校链中…' : (verify ? '重新校链' : '校验哈希链')),
          h('button', {
            className: 'cicd-button cicd-audit-export',
            type: 'button',
            onClick: onExport,
            disabled: items.length === 0,
            title: '把当前筛出的记录导成 CSV（含每条哈希）',
          }, '导出 CSV'),
          h('button', {
            className: 'cicd-button cicd-audit-refresh',
            type: 'button',
            onClick: onRefresh,
            disabled: loading || unsupported,
          }, loading ? '刷新中…' : '刷新')),
        verify && verify.status === 'ok'
          ? h('p', { className: 'cicd-audit-verify-ok' }, '哈希链完整：重算 ' + verify.count + ' 条，末条哈希 '
            + String(verify.tail || '').slice(0, 12) + '…')
          : null,
        verify && verify.status === 'broken'
          ? h('div', { className: 'cicd-audit-verify-broken', role: 'alert' },
              h('span', { className: 'cicd-audit-verify-title' }, '哈希链在第 ' + verify.brokenSeq + ' 条断裂（'
                + (verify.kind === 'prev_hash' ? '上一条哈希对不上' : '本条哈希对不上') + '）'),
              h('span', { className: 'cicd-audit-verify-detail' }, '期望 ' + String(verify.expected || '').slice(0, 12)
                + '…，实际 ' + String(verify.actual || '').slice(0, 12)
                + '… —— 这一条之后的内容都不能再当证据。'))
          : null,
        verify && verify.status === 'error' ? h(ErrorState, { title: '校链失败', error: verify.error, onRetry: onVerify }) : null,
        unsupported ? h(EmptyState, { tone: 'unavailable', title: '审计不可用', text: '当前 Host 版本没有 /audit 路由。', hint: '升级 dsh-cicd 到 v3.0 之后可用；升级后刷新本页。' }) : null,
        !unsupported && loading && items.length === 0 ? h(LoadingState, { text: '正在读取操作记录…', rows: 3 }) : null,
        !unsupported && state.status === 'error' ? h(ErrorState, { title: '读取操作记录失败', error: state.error, onRetry: onRefresh }) : null,
        !unsupported && !loading && state.status !== 'error' && items.length === 0
          ? h(EmptyState, {
            text: hasFilters ? '没有符合条件的记录。' : '链上还没有任何操作记录。',
            hint: hasFilters
              ? '换个筛选条件，或清空筛选再看全部记录。'
              : '部署、回滚、吊销 token 等写操作都会落在这里，并带上前一条的哈希。',
            action: hasFilters && onClearFilters ? { label: '清空筛选', onClick: onClearFilters } : null,
          })
          : null,
        items.length > 0
          ? h('div', { className: 'cicd-table-wrap' },
              h('table', { className: 'cicd-table cicd-audit-table' },
                h('thead', null, h('tr', null,
                  ['#', '时间', '动作', '操作人', '结果', '对象', '项目', '原因'].map((label) => h('th', { key: label }, label)))),
                h('tbody', null, items.map((row, index) => {
                  const action = String(row.action || '')
                  const result = String(row.result || '')
                  const who = [row.actorId, row.authMethod ? '(' + row.authMethod + ')' : ''].filter(Boolean).join(' ')
                  return h('tr', {
                    key: 'audit-' + row.seq,
                    className: 'cicd-audit-row' + (result === 'deny' ? ' is-deny' : ''),
                    title: 'seq ' + row.seq + ' · hash ' + String(row.hash || '') + ' · prev ' + String(row.prevHash || ''),
                    'data-dsh-cicd-action': action,
                  },
                    h('td', { className: 'cicd-audit-cell cicd-audit-seq cicd-mono', title: '这一页第 ' + (index + 1) + ' 条，筛出 ' + items.length + ' 条，链上共 ' + (total || items.length) + ' 条' },
                      String(row.seq) + ' · ' + (index + 1) + '/' + items.length),
                    h('td', { className: 'cicd-audit-cell cicd-audit-time cicd-mono' }, formatTime(row.ts)),
                    h('td', { className: 'cicd-audit-cell' },
                      h('span', { className: 'cicd-audit-action' + (result === 'deny' ? ' is-deny' : '') }, auditLabel(action))),
                    h('td', { className: 'cicd-audit-cell cicd-audit-actor' }, who || '匿名'),
                    h('td', { className: 'cicd-audit-cell' }, result
                      ? h('span', { className: 'cicd-status is-' + result }, AUDIT_RESULT_LABELS[result] || result)
                      : '—'),
                    h('td', { className: 'cicd-audit-cell cicd-audit-resource' }, [row.resourceType, row.resourceId].filter(Boolean).join(' ') || '—'),
                    h('td', { className: 'cicd-audit-cell cicd-audit-project' }, row.projectId || '—'),
                    h('td', { className: 'cicd-audit-cell cicd-audit-reason' }, row.reason || '—'))
                }))))
          : null,
        !unsupported
          ? h('div', { className: 'cicd-audit-filters' },
              h('input', {
                className: 'cicd-form-input cicd-audit-filter',
                value: current.action || '',
                onChange: bind('action'),
                onKeyDown: submitNow,
                placeholder: '动作前缀，如 deploy / policy',
                'aria-label': '按动作筛选',
              }),
              h('input', {
                className: 'cicd-form-input cicd-audit-filter',
                value: current.actor || '',
                onChange: bind('actor'),
                onKeyDown: submitNow,
                placeholder: '操作人 ID / 邮箱',
                'aria-label': '按操作人筛选',
              }),
              h('select', {
                className: 'cicd-select cicd-audit-filter cicd-audit-result',
                value: current.result || '',
                onChange: bind('result'),
                'aria-label': '按结果筛选',
              }, AUDIT_RESULTS.map((value) => h('option', { key: value || 'all', value: value },
                value === '' ? '允许与拒绝' : (AUDIT_RESULT_LABELS[value] || value)))),
              hasFilters && onClearFilters
                ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: onClearFilters }, '清空筛选')
                : null,
              h('span', { className: 'cicd-audit-filter-hint' }, '筛出 ' + items.length + ' 条'
                + (total > items.length ? '（链上共 ' + total + ' 条，只读了最近 ' + (limit || state.limit || AUDIT_DEFAULT_LIMIT) + ' 条）' : '')
                + '；「校验哈希链」会重算最后 ' + (state.verifyLimit || 1000) + ' 条。'))
          : null)
    }

    /** v2-M0：pipe.yml 校验 / 保存的结果（成功显示 name/version/targets/stages，失败显示错误码与行号）。 */
    function PipeValidateResult({ state }) {
      if (!state || state.status === 'loading') return null
      if (state.status === 'error') {
        const error = state.error
        return h('p', { className: 'cicd-editor-result is-error', role: 'alert' },
          (error && error.message) || '校验失败',
          error && error.code ? ' · ' + error.code : '',
          error && error.line ? ' · 第 ' + error.line + ' 行' : '')
      }
      const data = state.data || {}
      const targets = Array.isArray(data.targets) ? data.targets : []
      const stages = Array.isArray(data.stages) ? data.stages : []
      return h('p', { className: 'cicd-editor-result', role: 'status' },
        '校验通过 · ' + (data.name || '未命名') +
        (data.version ? ' · version ' + data.version : '') +
        ' · ' + targets.length + ' 个目标 · ' + stages.length + ' 个阶段')
    }

    /** v2-M0：pipe.yml 编辑器视图。 */
    /**
     * v3.0-P6-1：三栏编辑器的左栏。表单只覆盖最常改的几项，改完写回同一份 YAML 文本 ——
     * 中栏始终是唯一真相，不存在「表单状态与源码不同步」这种两份真相的经典缺陷。
     */
    function EditorForm({ preview, projectId, target, onTarget, onInsertStage, onSetTargetField, remoteCatalog, onAddHost, onOpenHosts, onOpenRemote, disabled }) {
      const spec = (preview && preview.targetSpec) || null
      const hosts = spec && Array.isArray(spec.hosts) ? spec.hosts : []
      const targets = preview && Array.isArray(preview.targets) ? preview.targets : []
      const remoteHosts = remoteCatalog && Array.isArray(remoteCatalog.hosts) ? remoteCatalog.hosts : []
      const remoteEnvs = remoteCatalog && Array.isArray(remoteCatalog.envs) ? remoteCatalog.envs : []
      const remoteGroups = remoteCatalog && Array.isArray(remoteCatalog.groups) ? remoteCatalog.groups : []
      const remoteTags = remoteCatalog && Array.isArray(remoteCatalog.tags) ? remoteCatalog.tags : []
      const hasRemoteItems = remoteHosts.length > 0 || remoteEnvs.length > 0 || remoteGroups.length > 0 || remoteTags.length > 0
      const activeHostSet = new Set(hosts.map((x) => (typeof x === 'string' ? x : String((x && (x.name || x.alias)) || ''))))
      return h('div', { className: 'cicd-editor-form' },
        h('div', { className: 'cicd-editor-field' }, '项目',
          h('span', { className: 'cicd-editor-readonly' }, projectId || '未选择')),
        h('label', { className: 'cicd-editor-field' }, '预览目标',
          h('select', {
            className: 'cicd-editor-select',
            value: target || '',
            onChange: (event) => onTarget(event.currentTarget.value),
            disabled,
          },
            targets.length
              ? targets.map((name) => h('option', { key: name, value: name },
                name + (preview && preview.defaultTarget === name ? '（默认）' : '')))
              : h('option', { value: '' }, '无目标'))),
        spec && typeof onSetTargetField === 'function'
          ? h('label', { className: 'cicd-editor-field' }, '运行时预设（自动重启策略）',
            h('select', {
              className: 'cicd-editor-select',
              value: spec.runtime || 'static',
              onChange: (event) => onSetTargetField('runtime', event.currentTarget.value),
              disabled,
            },
              ['static', 'node', 'python', 'go', 'php', 'docker'].map((rtName) => h('option', { key: rtName, value: rtName }, rtName))))
          : null,
        spec && typeof onSetTargetField === 'function'
          ? h('label', { className: 'cicd-editor-field' }, '多机单台失败策略',
            h('select', {
              className: 'cicd-editor-select',
              value: spec.onHostFailure || 'stop',
              onChange: (event) => onSetTargetField('onHostFailure', event.currentTarget.value),
              disabled,
            },
              h('option', { value: 'stop' }, 'stop · 立即停止后续主机'),
              h('option', { value: 'continue' }, 'continue · 继续发布其余主机')))
          : null,
        h('div', { className: 'cicd-editor-field' }, '目标详情',
          h('span', { className: 'cicd-editor-readonly' },
            spec
              ? (spec.mode || 'native') + ' · ' + (hosts.length ? hosts.join('、') : '本机')
              : '—')),
        h('div', { className: 'cicd-editor-field' },
          h('div', { className: 'cicd-section-head', style: { marginTop: 0 } },
            h('span', null, '部署主机 / 多机选择器'),
            h('span', { className: 'cicd-arm-group' },
              typeof onOpenHosts === 'function'
                ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: onOpenHosts, title: '在 CI/CD 内直接新增或编辑 SSH 部署主机' }, '+ 添加主机')
                : null,
              typeof onOpenRemote === 'function'
                ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: onOpenRemote, title: '打开「远程主机」终端面板' }, '远程 ↗')
                : null)),
          hasRemoteItems && typeof onAddHost === 'function'
            ? h('div', { className: 'cicd-remote-chips' },
              remoteHosts.map((hostObj) => {
                const aliasText = hostObj.alias || hostObj.name || ''
                if (!aliasText) return null
                const picked = activeHostSet.has(aliasText)
                const isProdHost = hostObj.env === 'prod'
                return h('button', {
                  key: 'h:' + aliasText,
                  className: 'cicd-remote-chip' + (picked ? ' is-selected' : '') + (isProdHost ? ' is-prod' : ''),
                  type: 'button',
                  disabled: disabled || picked,
                  onClick: () => onAddHost(aliasText),
                  title: (hostObj.host || aliasText) + (isProdHost ? '（生产）' : '') + (picked ? ' · 已在当前目标中' : ' · 点击追加到当前目标 hosts'),
                }, (picked ? '✓ ' : '+ ') + aliasText + (isProdHost ? ' 🔒' : ''))
              }),
              remoteEnvs.map((bucket) => {
                const selText = 'env:' + bucket.name
                const picked = activeHostSet.has(selText)
                return h('button', {
                  key: 'e:' + bucket.name,
                  className: 'cicd-remote-chip' + (picked ? ' is-selected' : '') + (bucket.name === 'prod' ? ' is-prod' : ''),
                  type: 'button',
                  disabled: disabled || picked,
                  onClick: () => onAddHost(selText),
                  title: '包含 ' + (bucket.hosts || []).length + ' 台主机：' + (bucket.hosts || []).join('、'),
                }, (picked ? '✓ ' : '+ ') + selText + ' (' + (bucket.hosts || []).length + ')')
              }),
              remoteGroups.map((bucket) => {
                const selText = 'group:' + bucket.name
                const picked = activeHostSet.has(selText)
                return h('button', {
                  key: 'g:' + bucket.name,
                  className: 'cicd-remote-chip' + (picked ? ' is-selected' : ''),
                  type: 'button',
                  disabled: disabled || picked,
                  onClick: () => onAddHost(selText),
                  title: '分组 ' + bucket.name + '：' + (bucket.hosts || []).join('、'),
                }, (picked ? '✓ ' : '+ ') + selText + ' (' + (bucket.hosts || []).length + ')')
              }),
              remoteTags.map((bucket) => {
                const selText = 'tag:' + bucket.name
                const picked = activeHostSet.has(selText)
                return h('button', {
                  key: 't:' + bucket.name,
                  className: 'cicd-remote-chip' + (picked ? ' is-selected' : ''),
                  type: 'button',
                  disabled: disabled || picked,
                  onClick: () => onAddHost(selText),
                  title: '标签 ' + bucket.name + '：' + (bucket.hosts || []).join('、'),
                }, (picked ? '✓ ' : '+ ') + selText + ' (' + (bucket.hosts || []).length + ')')
              }))
            : h('span', { className: 'cicd-editor-readonly' }, '在 targets.<名>.hosts 里写多台主机或 env:/group:/tag: 选择器，即可单流水线多机发布。')),
        h('div', { className: 'cicd-editor-field' }, '密钥',
          h('span', { className: 'cicd-editor-readonly' },
            preview
              ? (preview.secretCount ? preview.secretCount + ' 个（预览里显示为 ***）' : '此项目未配置密钥')
              : '—')),
        h('button', {
          className: 'cicd-button',
          type: 'button',
          disabled,
          onClick: onInsertStage,
          title: '在 pipe.yml 末尾追加一个新阶段',
        }, '追加阶段'))
    }

    /** v3.0-P6-1：右栏 —— 展开后的命令、变量取值、被条件跳过的阶段。 */
    function PreviewPane({ state, onRetry }) {
      if (!state) return h(EmptyState, { text: '改动 pipe.yml 后这里会显示展开后的命令', tone: 'empty' })
      if (state.status === 'loading' && !state.data) return h(LoadingState, { text: '正在展开…', rows: 4 })
      if (state.status === 'error' && !state.data) {
        const error = state.error || {}
        return h('div', { className: 'cicd-editor-preview' },
          h(ErrorState, { title: '展开失败', error, onRetry }),
          error.code ? h('p', { className: 'cicd-preview-note' }, error.code + (error.line ? ' · 第 ' + error.line + ' 行' : '')) : null)
      }
      const data = state.data || {}
      const refreshing = state.status === 'loading'
      const stages = Array.isArray(data.stages) ? data.stages : []
      const skipped = Array.isArray(data.skipped) ? data.skipped : []
      const vars = Array.isArray(data.vars) ? data.vars : []
      const used = Array.isArray(data.usedVars) ? data.usedVars : []
      const usedSet = new Set(used.map((item) => item.name))
      return h('div', { className: 'cicd-editor-preview' + (refreshing ? ' is-refreshing' : '') },
        state.status === 'error' && state.error
          ? h(ErrorState, { title: '最新改动展开失败', error: state.error, onRetry })
          : null,
        h('div', { className: 'cicd-preview-head' },
          h('span', null, data.name || '未命名'),
          h('span', { className: 'cicd-preview-chip' }, '目标 ' + (data.target || '无')),
          h('span', { className: 'cicd-preview-chip' }, stages.length + ' 个阶段'),
          skipped.length ? h('span', { className: 'cicd-preview-chip' }, skipped.length + ' 个被条件跳过') : null,
          refreshing ? h('span', { className: 'cicd-preview-chip' }, '更新中…') : null),
        skipped.length
          ? h('div', { className: 'cicd-preview-skipped' },
            h('span', null, '按当前分支/标签不会执行：'),
            skipped.map((item) => h('span', { key: item.id }, '· ' + item.id + '（触发条件：' + item.when + '）')))
          : null,
        stages.length
          ? stages.map((stage) => h('div', { key: stage.id, className: 'cicd-preview-stage' },
            h('div', { className: 'cicd-preview-stage-title' },
              h('span', null, stage.id),
              stage.manual ? h('span', { className: 'cicd-preview-chip' }, '手动') : null,
              stage.needs && stage.needs.length ? h('span', { className: 'cicd-preview-note' }, '前置依赖 ' + stage.needs.join(', ')) : null),
            stage.steps.map((step) => h('div', {
              key: String(step.index),
              className: 'cicd-preview-step' + (step.manual ? ' is-manual' : '') + (step.kind === 'deploy' ? ' is-deploy' : ''),
            },
              h('p', { className: 'cicd-preview-cmd' }, step.kind === 'deploy'
                ? '→ 发布到 ' + (step.target || '默认目标')
                : (step.command || '')),
              h('span', { className: 'cicd-preview-note' },
                [
                  step.name || '',
                  step.when ? '触发条件：' + step.when : '',
                  step.timeoutSec ? '超时 ' + step.timeoutSec + 's' : '',
                  step.retries ? '重试 ' + step.retries : '',
                  step.allowFailure ? '允许失败' : '',
                ].filter(Boolean).join(' · '))))))
          : h(EmptyState, { text: '这个目标下没有可执行的阶段', tone: 'empty' }),
        vars.length
          ? h('div', { className: 'cicd-preview-vars' },
            h('div', { className: 'cicd-preview-note' }, '变量（' + vars.length + '）'),
            vars.map((item) => h('div', {
              key: item.name,
              className: 'cicd-preview-var' + (item.secret ? ' is-secret' : '') + (item.undeclared ? ' is-undeclared' : ''),
            },
              h('span', { className: 'cicd-preview-var-name' }, item.name),
              h('span', { className: 'cicd-preview-var-value' }, item.value === '' ? '(空)' : item.value),
              item.undeclared ? h('span', { className: 'cicd-preview-note' }, '未声明') : null,
              usedSet.has(item.name) ? null : h('span', { className: 'cicd-preview-note' }, '未使用'))))
          : null)
    }

    function EditorView({ editor, editorValidate, editorSave, preview, projectId, target, busy, hasTarget, remoteCatalog, onOpenHosts, onOpenRemote, onReload, onChange, onValidate, onSave, onDryRun, onTarget, onPreview }) {
      const loading = editor.status === 'loading'
      const source = editor.source || ''
      const previewState = preview || null
      // pipe.yml 的 stages 是 YAML sequence（`  - id: <name>`），按序追加合法片段。
      const insertStage = useCallback(() => {
        const base = source.replace(/\s*$/, '')
        const existing = (base.match(/^\s*-\s+id:\s*[A-Za-z0-9_-]+/gm) || []).length
        const name = 'stage-' + (existing + 1)
        const hasStages = /^\s*stages:\s*$/m.test(base)
        const block = (hasStages ? '' : '\nstages:') + '\n  - id: ' + name + '\n    steps:\n      - name: ' + name + '\n        run: echo hello'
        onChange((base ? base : 'version: 1') + block)
      }, [source, onChange])
      const addHostToActiveTarget = useCallback((hostTok) => {
        const res = appendHostToPipeSource(source, target || '', hostTok)
        if (res.changed) onChange(res.source)
      }, [source, target, onChange])
      const setTargetField = useCallback((fieldKey, fieldVal) => {
        const res = setTargetFieldInPipeSource(source, target || '', fieldKey, fieldVal)
        let nextSrc = res.source
        let changed = res.changed
        // node / python / php 运行时预设要求 target 配有 app（服务名）；若尚未声明则自动补齐，避免选完立刻报错。
        if (fieldKey === 'runtime' && (fieldVal === 'node' || fieldVal === 'python' || fieldVal === 'php')) {
          const curApp = previewState && previewState.data && previewState.data.targetSpec ? previewState.data.targetSpec.app : ''
          if (!curApp) {
            const appRes = setTargetFieldInPipeSource(nextSrc, target || '', 'app', (projectId || target || 'app').replace(/[^A-Za-z0-9_.-]/g, '-'))
            if (appRes.changed) { nextSrc = appRes.source; changed = true }
          }
        }
        if (changed) onChange(nextSrc)
      }, [source, target, projectId, previewState, onChange])
      const onTextareaKeyDown = useCallback((event) => {
        if ((event.metaKey || event.ctrlKey) && String(event.key || '').toLowerCase() === 's') {
          event.preventDefault()
          if (!busy && !loading && editor.dirty && typeof onSave === 'function') onSave()
        }
      }, [busy, loading, editor.dirty, onSave])
      return h('div', { className: 'cicd-editor' },
        h('div', { className: 'cicd-editor-head' },
          h('span', { className: 'cicd-col-title' }, '流水线配置' + (projectId ? ' · ' + projectId : '')),
          h('span', { className: 'cicd-editor-meta' },
            editor.dirty ? h('span', { className: 'cicd-status is-running' }, '未保存（⌘S 保存）') : null,
            h('button', { className: 'cicd-button', type: 'button', onClick: onReload, disabled: loading || busy }, loading ? '读取中…' : '重新读取'))),
        editor.status === 'error' ? h(ErrorState, { title: '读取 pipe.yml 失败', error: editor.error, onRetry: onReload }) : null,
        loading ? h(LoadingState, { text: '正在读取 pipe.yml…', rows: 2 }) : null,
        editor.status !== 'error' && !loading
          ? h('div', { className: 'cicd-editor-body' },
            h('div', { className: 'cicd-editor-cols' },
              h('div', { className: 'cicd-editor-col is-form' },
                h('div', { className: 'cicd-editor-col-head' }, h('span', null, '快捷配置')),
                h(EditorForm, { preview: previewState && previewState.data ? previewState.data : null, projectId, target, onTarget, onInsertStage: insertStage, onSetTargetField: setTargetField, remoteCatalog, onAddHost: addHostToActiveTarget, onOpenHosts, onOpenRemote, disabled: busy })),
              h('div', { className: 'cicd-editor-col is-source' },
                h('div', { className: 'cicd-editor-col-head' },
                  h('span', null, 'YAML'),
                  h('span', null, source.split('\n').length + ' 行')),
                h('textarea', {
                  className: 'cicd-editor-textarea',
                  value: source,
                  onChange: (event) => onChange(event.currentTarget.value),
                  onKeyDown: onTextareaKeyDown,
                  spellCheck: false,
                  'aria-label': 'pipe.yml 源码',
                  placeholder: '在这里编辑 pipe.yml…',
                })),
              h('div', { className: 'cicd-editor-col is-preview' },
                h('div', { className: 'cicd-editor-col-head' },
                  h('span', null, '将执行什么'),
                  h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: onPreview || onValidate, disabled: busy }, '重新展开')),
                h(PreviewPane, { state: previewState, onRetry: onPreview || onValidate }))),
            h('div', { className: 'cicd-editor-actions' },
              h('button', { className: 'cicd-button', type: 'button', onClick: onValidate, disabled: busy || loading }, '校验'),
              h('button', { className: 'cicd-button cicd-button-primary', type: 'button', onClick: onSave, disabled: busy || loading || !editor.dirty }, '保存'),
              h('button', { className: 'cicd-button cicd-dry-run', type: 'button', onClick: onDryRun, disabled: busy || !hasTarget, title: hasTarget ? '用选中的目标做一次干跑' : '先选择目标' }, '干跑')),
            editorSave && editorSave.status === 'done'
              ? h('span', { className: 'cicd-editor-status is-ok', role: 'status' }, editorSave.message)
              : null,
            editorSave && editorSave.status === 'error'
              ? h('span', { className: 'cicd-editor-status is-error', role: 'alert' }, editorSave.message)
              : null,
            h(PipeValidateResult, { state: editorValidate }))
          : null)
    }

    /** v2-M0：新建项目向导（来源二选一 + 脚手架模板）。 */
    /**
     * v3.0-P6-2：新建向导 = 模板中心。
     * 选择在前、填写在后：先点一张卡（内置 9 种 / 自己存的），再补名字与目录就能创建 —— 两步。
     * template 与 kind 是两种来源：选了自定义/内置模板就走模板里的 pipe.yml，kind 只在「不用模板」时才有意义。
     */
    function CreateView({ state, busy, onSubmit, templates, templateSave, onReloadTemplates, onSaveTemplate, workspaces }) {
      const [sourceType, setSourceType] = useState('local')
      const [name, setName] = useState('')
      const [path, setPath] = useState('')
      const [repoUrl, setRepoUrl] = useState('')
      const [branch, setBranch] = useState('')
      const [kind, setKind] = useState('static')
      const [templateId, setTemplateId] = useState('')
      const [saveName, setSaveName] = useState('')

      const canSubmit = sourceType === 'local'
        ? path.trim() !== ''
        : repoUrl.trim() !== ''

      const stored = templates && Array.isArray(templates.items) ? templates.items.filter((item) => item.custom) : []
      const builtin = templates && Array.isArray(templates.items) ? templates.items.filter((item) => !item.custom) : []
      const wsChoices = Array.isArray(workspaces) ? workspaces : []
      const matchedWs = sourceType === 'local' && path.trim() !== ''
        ? wsChoices.find((w) => w && w.path && String(w.path).replace(/\\/g, '/').toLowerCase() === path.trim().replace(/\\/g, '/').toLowerCase()) || null
        : null
      const willAdopt = Boolean(matchedWs && matchedWs.hasPipe && !matchedWs.registered)

      const submit = useCallback(() => {
        const reqPayload = {
          name: name.trim(),
          kind: templateId ? '' : kind,
          template: templateId,
        }
        if (sourceType === 'local') {
          reqPayload.path = path.trim()
          if (willAdopt) reqPayload.adopt = 1
        } else {
          reqPayload.repoUrl = repoUrl.trim()
          reqPayload.branch = branch.trim()
        }
        onSubmit(reqPayload)
      }, [sourceType, name, path, repoUrl, branch, kind, templateId, willAdopt, onSubmit])

      const pickWorkspace = (wsEntry) => {
        if (!wsEntry || !wsEntry.path) return
        setSourceType('local')
        setPath(wsEntry.path)
        setName((prevName) => {
          if (!prevName.trim()) return wsEntry.name || ''
          const wasWsName = wsChoices.some((w) => w && w.name === prevName.trim())
          return wasWsName ? (wsEntry.name || prevName) : prevName
        })
      }

      /** 填完最后一项按回车就能建，不必回鼠标找按钮。 */
      const onEnter = (event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        if (!busy && canSubmit) submit()
      }

      /** 一张模板卡：按下即选中，再按一次取消（回到脚手架 kind）。 */
      const card = (item) => h('button', {
        key: item.id,
        className: 'cicd-template-card',
        type: 'button',
        'aria-pressed': templateId === item.id,
        onClick: () => setTemplateId((current) => (current === item.id ? '' : item.id)),
        title: item.description || '',
      },
        h('span', { className: 'cicd-template-name' }, item.name || item.id,
          item.custom ? h('span', { className: 'cicd-template-badge' }, '自定义') : null),
        h('span', { className: 'cicd-template-desc' }, item.language || item.kind || ''))

      return h('div', { className: 'cicd-create' },
        h('div', { className: 'cicd-create-form' },
          h('div', { className: 'cicd-section-title' }, '新建项目'),
          h('div', { className: 'cicd-form-field' },
            h('span', { className: 'cicd-form-label' }, '来源'),
            h('div', { className: 'cicd-form-radio-group' },
              h('button', { className: 'cicd-form-radio', type: 'button', 'aria-pressed': sourceType === 'local', onClick: () => setSourceType('local') }, '本地目录'),
              h('button', { className: 'cicd-form-radio', type: 'button', 'aria-pressed': sourceType === 'git', onClick: () => setSourceType('git') }, 'Git 仓库'))),
          h('div', { className: 'cicd-form-field' },
            h('span', { className: 'cicd-form-label' }, '项目名'),
            h('input', { className: 'cicd-form-input', value: name, onChange: (event) => setName(event.currentTarget.value), onKeyDown: onEnter, placeholder: '例如 my-app（缺省用目录名 / 仓库名）' })),
          sourceType === 'local'
            ? h('div', { className: 'cicd-form-field' },
              wsChoices.length > 0
                ? h('div', { className: 'cicd-form-field', style: { marginBottom: '6px' } },
                  h('span', { className: 'cicd-form-label' }, '从 DeepSeek Harness 工作区选择（点击即填）'),
                  h('div', { className: 'cicd-ws-grid' },
                    wsChoices.map((wsEntry) => {
                      const isPicked = path.trim() !== '' && path.trim().replace(/\\/g, '/').toLowerCase() === String(wsEntry.path || '').replace(/\\/g, '/').toLowerCase()
                      const isDshWs = wsEntry.source === 'dsh' || wsEntry.source === 'dsh-host' || wsEntry.source === 'dsh-client'
                      return h('button', {
                        key: wsEntry.path,
                        className: 'cicd-ws-card',
                        type: 'button',
                        disabled: Boolean(wsEntry.registered),
                        'aria-pressed': isPicked,
                        onClick: () => pickWorkspace(wsEntry),
                        title: wsEntry.registered ? wsEntry.path + '（已登记，直接在顶部切换项目）' : wsEntry.path,
                      },
                      h('span', { className: 'cicd-ws-name' }, wsEntry.name || wsEntry.path),
                      h('span', { className: 'cicd-ws-path' }, wsEntry.path),
                      h('span', { className: 'cicd-ws-tags' },
                        isDshWs ? h('span', { className: 'cicd-ws-tag is-dsh' }, 'DSH 工作区') : null,
                        wsEntry.hasPipe && !wsEntry.registered ? h('span', { className: 'cicd-ws-tag is-pipe' }, '已有 pipe.yml · 直接接入') : null,
                        wsEntry.isGit ? h('span', { className: 'cicd-ws-tag' }, 'Git') : null,
                        wsEntry.registered ? h('span', { className: 'cicd-ws-tag' }, '已登记') : null))
                    })))
                : null,
              h('span', { className: 'cicd-form-label' }, '本地目录'),
              h('input', { className: 'cicd-form-input', value: path, onChange: (event) => setPath(event.currentTarget.value), onKeyDown: onEnter, placeholder: '例如 D:/work/my-app（会在这里生成 pipe.yml）' }),
              h('p', { className: 'cicd-form-hint' }, willAdopt
                ? '检测到该目录已有 pipe.yml：提交后将保留原有配置并直接登记到流水线，不会覆盖文件。'
                : '可直接点上方宿主工作区卡片，或手动输入任意目录；目录不存在会自动创建。'))
            : h('div', { className: 'cicd-form-field' },
              h('span', { className: 'cicd-form-label' }, 'Git 仓库地址'),
              h('input', { className: 'cicd-form-input', value: repoUrl, onChange: (event) => setRepoUrl(event.currentTarget.value), onKeyDown: onEnter, placeholder: 'git@github.com:you/repo.git 或 https://…' }),
              h('span', { className: 'cicd-form-label', style: { marginTop: '6px' } }, '分支（可选）'),
              h('input', { className: 'cicd-form-input', value: branch, onChange: (event) => setBranch(event.currentTarget.value), onKeyDown: onEnter, placeholder: '缺省用仓库默认分支' })),
          h('div', { className: 'cicd-form-field' },
            h('span', { className: 'cicd-form-label' }, '模板'),
            templates && templates.status === 'loading' ? h(LoadingState, { text: '正在读取模板…', rows: 2 }) : null,
            templates && templates.status === 'error'
              ? h(ErrorState, { title: '读取模板失败', error: templates.error, onRetry: onReloadTemplates })
              : null,
            templates && templates.status !== 'error'
              ? h('div', { className: 'cicd-template-grid' },
                (builtin.length ? builtin : SCAFFOLD_KINDS.map((item) => ({ id: item.id, name: item.name, kind: item.id, description: item.description }))).map(card),
                stored.map(card))
              : null,
            h('p', { className: 'cicd-form-hint' },
              templateId
                ? '会用这张模板里的 pipe.yml，不再套脚手架。'
                : '不选模板就用脚手架：按扩展名猜构建命令，最省事。')),
          templateId ? null : h('div', { className: 'cicd-form-field' },
            h('span', { className: 'cicd-form-label' }, '不用模板时按哪种脚手架生成'),
            h('div', { className: 'cicd-create-kinds' },
              SCAFFOLD_KINDS.map((item) => h('button', {
                key: item.id,
                className: 'cicd-form-radio',
                type: 'button',
                'aria-pressed': kind === item.id,
                onClick: () => setKind(item.id),
                title: item.description || '',
              }, item.name)))),
          h('div', { className: 'cicd-form-field' },
            h('span', { className: 'cicd-form-label' }, '另存为模板（可选）'),
            h('div', { className: 'cicd-template-save' },
              h('input', {
                className: 'cicd-form-input',
                value: saveName,
                onChange: (event) => setSaveName(event.currentTarget.value),
                placeholder: '例如 team-web（把当前项目的 pipe.yml 存成模板）',
                'aria-label': '模板名',
              }),
              h('button', {
                className: 'cicd-button',
                type: 'button',
                disabled: !saveName.trim() || !onSaveTemplate,
                onClick: () => { onSaveTemplate && onSaveTemplate({ name: saveName.trim() }) },
              }, '另存为模板'))),
          templateSave && templateSave.status === 'done'
            ? h('p', { className: 'cicd-form-hint', role: 'status' }, '已存为模板 ' + (templateSave.id || saveName))
            : null,
          templateSave && templateSave.status === 'error'
            ? h('p', { className: 'cicd-form-hint', role: 'alert' }, '存模板失败：' + ((templateSave.error && templateSave.error.message) || '未知错误'))
            : null,
          h('div', { className: 'cicd-create-actions' },
            h('button', { className: 'cicd-button cicd-button-primary', type: 'button', onClick: submit, disabled: busy || !canSubmit }, busy ? '创建中…' : '创建并登记'),
            state.status === 'done' && state.result
              ? h('span', { className: 'cicd-editor-status is-ok', role: 'status' }, '已创建 ' + (state.result.name || state.result.id))
              : null,
            state.status === 'error' && state.error
              ? h('span', { className: 'cicd-editor-status is-error', role: 'alert' }, (state.error.message || '创建失败'))
              : null),
          state.status === 'error' && state.error && state.error.code
            ? h('p', { className: 'cicd-editor-result is-error' }, state.error.code + (state.error.line ? ' · 第 ' + state.error.line + ' 行' : ''))
            : null))
    }

    const APPROVAL_STATUS_LABELS = { pending: '待审批', approved: '已通过', rejected: '已拒绝', expired: '已过期' }

    /** P1：审批门视图（列出待审批 run + 通过/拒绝按钮 + 直达运行详情）。 */
    function ApprovalsView({ state, onRefresh, onApprove, onReject, onOpenRun, busy }) {
      const items = Array.isArray(state.items) ? state.items : []
      const pending = items.filter((item) => item.status === 'pending' || !item.status)
      const resolved = items.filter((item) => item.status && item.status !== 'pending')
      return h('div', { className: 'cicd-approvals' },
        h('div', { className: 'cicd-approvals-head' },
          h('span', { className: 'cicd-col-title' }, '审批门 · ' + pending.length + ' 条待审批'),
          h('button', { className: 'cicd-button', type: 'button', onClick: onRefresh, disabled: state.status === 'loading' }, state.status === 'loading' ? '刷新中…' : '刷新')),
        state.status === 'loading' && items.length === 0 ? h(LoadingState, { text: '正在读取审批记录…', rows: 3 }) : null,
        state.error ? h(ErrorState, { title: '读取或处理审批失败', error: state.error, onRetry: onRefresh }) : null,
        state.status === 'ready' && pending.length === 0
          ? h(EmptyState, { text: '没有待审批的部署。', hint: 'prod 环境默认停在「待审批」：运行之后在这里通过或拒绝。' })
          : null,
        pending.length > 0
          ? h('div', { className: 'cicd-approvals-list' },
            pending.map((item) => h('div', { key: item.id || item.runId, className: 'cicd-approval-row' },
              h('div', { className: 'cicd-approval-info' },
                typeof onOpenRun === 'function' && item.runId
                  ? h('button', {
                    className: 'cicd-route-link cicd-approval-runid cicd-mono',
                    type: 'button',
                    onClick: () => onOpenRun(item.project, item.runId),
                    title: '查看这次运行的日志与详情',
                  }, item.runId)
                  : h('span', { className: 'cicd-approval-runid cicd-mono' }, item.runId),
                h('span', { className: 'cicd-approval-meta' }, [item.project, item.target, formatTime(item.requestedAt), item.requestedBy].filter(Boolean).join(' · '))),
              h('div', { className: 'cicd-approval-actions' },
                h('button', { className: 'cicd-button cicd-button-primary', type: 'button', onClick: () => onApprove(item), disabled: busy }, '通过'),
                h('button', { className: 'cicd-button cicd-button-danger', type: 'button', onClick: () => onReject(item), disabled: busy }, '拒绝')))))
          : null,
        resolved.length > 0
          ? h('div', { className: 'cicd-approvals-resolved' },
            h('div', { className: 'cicd-section-title' }, '已处理（最近 ' + Math.min(resolved.length, 10) + ' 条）'),
            resolved.slice(0, 10).reverse().map((item) => h('div', { key: (item.id || item.runId) + item.status, className: 'cicd-approval-row is-resolved' },
              h('div', { className: 'cicd-approval-info' },
                typeof onOpenRun === 'function' && item.runId
                  ? h('button', {
                    className: 'cicd-route-link cicd-approval-runid cicd-mono',
                    type: 'button',
                    onClick: () => onOpenRun(item.project, item.runId),
                  }, item.runId)
                  : h('span', { className: 'cicd-approval-runid cicd-mono' }, item.runId),
                h('span', { className: 'cicd-approval-meta' }, [item.project, item.target, APPROVAL_STATUS_LABELS[item.status] || item.status, formatTime(item.resolvedAt)].filter(Boolean).join(' · '))),
              h('span', { className: 'cicd-status ' + (item.status === 'approved' ? 'is-success' : item.status === 'rejected' ? 'is-failed' : '') },
                APPROVAL_STATUS_LABELS[item.status] || item.status))))
          : null)
    }

    /** v3.0 身份、团队角色（RBAC）与 API 令牌中心（接 /auth + /users + /tokens，平滑兼容旧版 v2 RBAC 只读查看）。 */
    function RbacView({ state, authState, v3Users, v3Tokens, projectItems, onRefresh, onBootstrapUser, onLogin, onLogout, onCreateMember, onSetMemberRole, onRemoveMemberRole, onCreateToken, onRevokeToken, onRevoke, onVerify, busy }) {
      const [tokenInput, setTokenInput] = useState('')
      const [armedUser, setArmedUser] = useState('')
      const [armedTokenId, setArmedTokenId] = useState('')
      const [armedRoleKey, setArmedRoleKey] = useState('')
      const [newTokenName, setNewTokenName] = useState('')
      const [newTokenDays, setNewTokenDays] = useState('30')
      const [loginEmail, setLoginEmail] = useState('')
      const [loginPass, setLoginPass] = useState('')
      const [bootEmail, setBootEmail] = useState('')
      const [bootPass, setBootPass] = useState('')
      const [bootName, setBootName] = useState('')
      const [addMemberOpen, setAddMemberOpen] = useState(false)
      const [memEmail, setMemEmail] = useState('')
      const [memName, setMemName] = useState('')
      const [memPass, setMemPass] = useState('')
      const [memProject, setMemProject] = useState('*')
      const [memRole, setMemRole] = useState('operator')
      const [grantDrafts, setGrantDrafts] = useState({})
      const [copiedTok, setCopiedTok] = useState(false)
      const armedTimer = useRef(null)
      const tokTimer = useRef(null)
      const roleTimer = useRef(null)
      useEffect(() => () => {
        if (armedTimer.current) clearTimeout(armedTimer.current)
        if (tokTimer.current) clearTimeout(tokTimer.current)
        if (roleTimer.current) clearTimeout(roleTimer.current)
      }, [])
      const disarm = useCallback(() => {
        if (armedTimer.current) clearTimeout(armedTimer.current)
        armedTimer.current = null
        setArmedUser('')
      }, [])
      const disarmTok = useCallback(() => {
        if (tokTimer.current) clearTimeout(tokTimer.current)
        tokTimer.current = null
        setArmedTokenId('')
      }, [])
      const disarmRole = useCallback(() => {
        if (roleTimer.current) clearTimeout(roleTimer.current)
        roleTimer.current = null
        setArmedRoleKey('')
      }, [])
      useEffect(() => {
        if (!armedUser && !armedTokenId && !armedRoleKey) return undefined
        const onEsc = (ev) => {
          if (ev && ev.key === 'Escape') {
            disarm()
            disarmTok()
            disarmRole()
          }
        }
        window.addEventListener('keydown', onEsc)
        return () => window.removeEventListener('keydown', onEsc)
      }, [armedUser, armedTokenId, armedRoleKey, disarm, disarmTok, disarmRole])
      const revoke = (user) => {
        if (armedUser !== user) {
          setArmedUser(user)
          if (armedTimer.current) clearTimeout(armedTimer.current)
          armedTimer.current = setTimeout(() => setArmedUser(''), ROLLBACK_CONFIRM_MS)
          return
        }
        disarm()
        onRevoke(user)
      }
      const revokeTok = (tokId) => {
        if (armedTokenId !== tokId) {
          setArmedTokenId(tokId)
          if (tokTimer.current) clearTimeout(tokTimer.current)
          tokTimer.current = setTimeout(() => setArmedTokenId(''), ROLLBACK_CONFIRM_MS)
          return
        }
        disarmTok()
        if (typeof onRevokeToken === 'function') onRevokeToken(tokId)
      }
      const requestRemoveRole = (uid, projScope) => {
        const keyStr = uid + '::' + projScope
        if (armedRoleKey !== keyStr) {
          setArmedRoleKey(keyStr)
          if (roleTimer.current) clearTimeout(roleTimer.current)
          roleTimer.current = setTimeout(() => { roleTimer.current = null; setArmedRoleKey('') }, ROLLBACK_CONFIRM_MS)
          return
        }
        disarmRole()
        if (typeof onRemoveMemberRole === 'function') onRemoveMemberRole(uid, projScope)
      }
      const submitAddMember = async () => {
        if (busy || !memEmail.trim() || memPass.length < 8 || typeof onCreateMember !== 'function') return
        const ok = await onCreateMember({
          email: memEmail.trim(),
          displayName: memName.trim(),
          password: memPass,
          project: memProject || '*',
          role: memRole || 'operator',
        })
        if (ok) {
          setMemEmail('')
          setMemName('')
          setMemPass('')
          setMemProject('*')
          setMemRole('operator')
          setAddMemberOpen(false)
        }
      }
      const submitCreateTok = async () => {
        if (busy || !newTokenName.trim() || typeof onCreateToken !== 'function') return
        const daysNum = Math.max(1, Math.min(365, Number(newTokenDays) || 30))
        const ok = await onCreateToken(newTokenName.trim(), daysNum * 86400)
        if (ok) setNewTokenName('')
      }
      const submitLogin = async () => {
        if (busy || !loginEmail.trim() || !loginPass || typeof onLogin !== 'function') return
        const ok = await onLogin(loginEmail.trim(), loginPass)
        if (ok) setLoginPass('')
      }
      const submitBootstrap = async () => {
        if (busy || !bootEmail.trim() || !bootPass || typeof onBootstrapUser !== 'function') return
        const ok = await onBootstrapUser(bootEmail.trim(), bootPass, bootName.trim())
        if (ok) {
          setBootEmail('')
          setBootPass('')
          setBootName('')
        }
      }
      const submitToken = (event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        const value = tokenInput.trim()
        if (value && !busy) onVerify(value)
      }
      const copyMinted = (secretText) => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(secretText).then(() => {
              setCopiedTok(true)
              setTimeout(() => setCopiedTok(false), 1800)
            }, () => {})
          }
        } catch (error) { /* ignore */ }
      }
      const actor = authState && authState.data ? authState.data.actor : null
      const isBootstrap = Boolean(authState && authState.data && authState.data.bootstrap)
      const hasRealActor = Boolean(actor && !isBootstrap && actor.id && actor.id !== 'anonymous')
      const tokenRows = v3Tokens && Array.isArray(v3Tokens.items) ? v3Tokens.items : []
      const minted = v3Tokens && v3Tokens.minted ? v3Tokens.minted : null
      const memberRows = v3Users && Array.isArray(v3Users.items) ? v3Users.items : []
      const projOpts = Array.isArray(projectItems) ? projectItems : []
      const users = Array.isArray(state.users) ? state.users : []
      const audit = Array.isArray(state.audit) ? state.audit : []
      return h('div', { className: 'cicd-rbac' },
        h('div', { className: 'cicd-rbac-head' },
          h('span', { className: 'cicd-col-title' }, '身份与令牌'),
          h('button', { className: 'cicd-button', type: 'button', onClick: onRefresh, disabled: state.status === 'loading' }, state.status === 'loading' ? '刷新中…' : '刷新')),
        // 当前身份卡（v3 /auth?action=me）
        h('div', { className: 'cicd-auth-card' },
          h('div', { className: 'cicd-approval-info' },
            h('span', { className: 'cicd-card-title' },
              isBootstrap
                ? '本机引导模式（尚未创建管理员账号）'
                : actor
                  ? (actor.displayName || actor.email || actor.id)
                  : (authState && authState.status === 'loading' ? '正在确认当前身份…' : '未登录')),
            h('span', { className: 'cicd-approval-meta' },
              isBootstrap
                ? '本机默认以 owner 身份运行；创建首个管理员账号后，即可开启审计归属并签发 API 令牌。'
                : actor
                  ? [actor.email || '', '角色：' + (actor.role || 'owner'), actor.authMethod ? '方式：' + actor.authMethod : ''].filter(Boolean).join(' · ')
                  : '登录本机账号后可执行受保护环境的发布与管理操作')),
          hasRealActor && typeof onLogout === 'function'
            ? h('button', { className: 'cicd-button cicd-button-sm', type: 'button', disabled: busy, onClick: onLogout }, '退出登录')
            : (!actor && typeof onLogin === 'function'
              ? h('div', { className: 'cicd-auth-form' },
                h('input', { className: 'cicd-form-input', value: loginEmail, onChange: (e) => setLoginEmail(e.currentTarget.value), placeholder: '账号邮箱' }),
                h('input', { className: 'cicd-form-input', type: 'password', value: loginPass, onChange: (e) => setLoginPass(e.currentTarget.value), onKeyDown: (e) => { if (e.key === 'Enter') void submitLogin() }, placeholder: '密码' }),
                h('button', { className: 'cicd-button cicd-button-primary cicd-button-sm', type: 'button', disabled: busy || !loginEmail.trim() || !loginPass, onClick: () => void submitLogin() }, '登录'))
              : h('span', { className: 'cicd-status is-success' }, isBootstrap ? '本机 Owner' : '已认证'))),
        isBootstrap && typeof onBootstrapUser === 'function'
          ? h('div', { className: 'cicd-card' },
            h('div', { className: 'cicd-card-head' },
              h('span', { className: 'cicd-card-title' }, '创建首个管理员账号'),
              h('span', { className: 'cicd-note' }, '创建后自动登录并点亮「起步引导」身份项')),
            h('div', { className: 'cicd-auth-form' },
              h('input', { className: 'cicd-form-input', value: bootEmail, onChange: (e) => setBootEmail(e.currentTarget.value), placeholder: '邮箱，如 admin@local.test', 'aria-label': '管理员邮箱' }),
              h('input', { className: 'cicd-form-input', value: bootName, onChange: (e) => setBootName(e.currentTarget.value), placeholder: '显示名（可选）', 'aria-label': '显示名' }),
              h('input', { className: 'cicd-form-input', type: 'password', value: bootPass, onChange: (e) => setBootPass(e.currentTarget.value), onKeyDown: (e) => { if (e.key === 'Enter') void submitBootstrap() }, placeholder: '设置密码（至少 8 位）', 'aria-label': '管理员密码' }),
              h('button', { className: 'cicd-button cicd-button-primary', type: 'button', disabled: busy || !bootEmail.trim() || bootPass.length < 8, onClick: () => void submitBootstrap() }, '创建并登录')))
          : null,
        authState && authState.error ? h(ErrorState, { title: '身份认证失败', error: authState.error, onRetry: onRefresh }) : null,
        // v3 团队成员与角色权限（RBAC：/users?action=list|create|set-role|remove-role）
        !isBootstrap && hasRealActor
          ? h('div', { className: 'cicd-card' },
            h('div', { className: 'cicd-card-head' },
              h('span', { className: 'cicd-card-title' }, '团队成员与角色权限 (RBAC) · ' + memberRows.length + ' 人'),
              typeof onCreateMember === 'function'
                ? h('button', {
                  className: 'cicd-button cicd-button-sm' + (addMemberOpen ? '' : ' cicd-button-primary'),
                  type: 'button',
                  disabled: busy,
                  onClick: () => setAddMemberOpen((open) => !open),
                }, addMemberOpen ? '收起' : '+ 新增成员')
                : null),
            h('div', { className: 'cicd-role-legend' },
              h('span', null, '权限层级：'),
              RBAC_ROLES.map((rDef) => h('span', { key: rDef.id, className: 'cicd-ws-tag' }, rDef.label))),
            v3Users && v3Users.error ? h(ErrorState, { title: '成员或角色操作失败', error: v3Users.error, onRetry: onRefresh }) : null,
            addMemberOpen
              ? h('div', { className: 'cicd-member-add' },
                h('input', { className: 'cicd-form-input', value: memEmail, onChange: (e) => setMemEmail(e.currentTarget.value), placeholder: '成员邮箱，如 dev@local.test', 'aria-label': '成员邮箱' }),
                h('input', { className: 'cicd-form-input', value: memName, onChange: (e) => setMemName(e.currentTarget.value), placeholder: '显示名（可选）', 'aria-label': '成员显示名' }),
                h('input', { className: 'cicd-form-input', type: 'password', value: memPass, onChange: (e) => setMemPass(e.currentTarget.value), onKeyDown: (e) => { if (e.key === 'Enter') void submitAddMember() }, placeholder: '初始密码（至少 8 位）', 'aria-label': '初始密码' }),
                h('select', { className: 'cicd-select', value: memProject, onChange: (e) => setMemProject(e.currentTarget.value), 'aria-label': '初始项目范围' },
                  h('option', { value: '*' }, '全局 (*)'),
                  projOpts.map((pItem) => h('option', { key: pItem.id, value: pItem.id }, pItem.name || pItem.id))),
                h('select', { className: 'cicd-select', value: memRole, onChange: (e) => setMemRole(e.currentTarget.value), 'aria-label': '初始角色' },
                  RBAC_ROLES.map((rDef) => h('option', { key: rDef.id, value: rDef.id }, rDef.id))),
                h('button', {
                  className: 'cicd-button cicd-button-primary',
                  type: 'button',
                  disabled: busy || !memEmail.trim() || memPass.length < 8,
                  onClick: () => void submitAddMember(),
                }, '创建成员'))
              : null,
            memberRows.length === 0
              ? h(EmptyState, { text: '暂无团队成员记录。', hint: '点右上角「+ 新增成员」添加协作者并分配项目角色。' })
              : h('div', { className: 'cicd-table-wrap' },
                h('table', { className: 'cicd-table cicd-rbac-members-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, '成员'), h('th', null, '项目角色'), h('th', null, '授予 / 变更角色'))),
                  h('tbody', null, memberRows.map((memberObj) => {
                    const mList = Array.isArray(memberObj.memberships) ? memberObj.memberships : []
                    const defaultDraft = { project: projOpts[0] ? projOpts[0].id : '*', role: 'operator' }
                    const draft = grantDrafts[memberObj.id] || defaultDraft
                    const setDraft = (patch) => setGrantDrafts((prev) => ({ ...prev, [memberObj.id]: { ...(prev[memberObj.id] || defaultDraft), ...patch } }))
                    return h('tr', { key: memberObj.id },
                      h('td', null,
                        h('div', { style: { fontWeight: 500 } }, memberObj.displayName || memberObj.email || memberObj.id),
                        h('div', { className: 'cicd-note' }, memberObj.email || memberObj.id)),
                      h('td', null,
                        mList.length === 0
                          ? h('span', { className: 'cicd-note' }, '未分配角色')
                          : h('div', { className: 'cicd-member-roles' },
                            mList.map((ms) => {
                              const scopeStr = ms.projectId || '*'
                              const rKey = memberObj.id + '::' + scopeStr
                              const isArmed = armedRoleKey === rKey
                              return h('span', { key: rKey, className: 'cicd-role-pill' + (ms.role === 'owner' ? ' is-owner' : ms.role === 'admin' ? ' is-admin' : '') },
                                h('span', null, (scopeStr === '*' ? '全局 *' : scopeStr) + ' · ' + ms.role),
                                typeof onRemoveMemberRole === 'function'
                                  ? (isArmed
                                    ? h('span', { className: 'cicd-arm-group' },
                                      h('button', { className: 'cicd-button cicd-button-sm cicd-button-armed', type: 'button', disabled: busy, onClick: () => requestRemoveRole(memberObj.id, scopeStr) }, '确认移除'),
                                      h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmRole }, '取消'))
                                    : h('button', {
                                      className: 'cicd-role-pill-x',
                                      type: 'button',
                                      disabled: busy,
                                      onClick: () => requestRemoveRole(memberObj.id, scopeStr),
                                      title: '移除此项目角色（需二次确认）',
                                      'aria-label': '移除 ' + scopeStr + ' 的 ' + ms.role + ' 角色',
                                    }, '×'))
                                  : null)
                            }))),
                      h('td', null,
                        typeof onSetMemberRole === 'function'
                          ? h('div', { className: 'cicd-member-grant' },
                            h('select', {
                              className: 'cicd-select',
                              value: draft.project,
                              onChange: (e) => setDraft({ project: e.currentTarget.value }),
                              'aria-label': '选择项目范围',
                            },
                              h('option', { value: '*' }, '全局 (*)'),
                              projOpts.map((pItem) => h('option', { key: pItem.id, value: pItem.id }, pItem.name || pItem.id))),
                            h('select', {
                              className: 'cicd-select',
                              value: draft.role,
                              onChange: (e) => setDraft({ role: e.currentTarget.value }),
                              'aria-label': '选择角色',
                            },
                              RBAC_ROLES.map((rDef) => h('option', { key: rDef.id, value: rDef.id }, rDef.id))),
                            h('button', {
                              className: 'cicd-button cicd-button-sm',
                              type: 'button',
                              disabled: busy,
                              onClick: () => void onSetMemberRole(memberObj.id, draft.project, draft.role),
                            }, '保存角色'))
                          : null))
                  })))))
          : null,
        // v3 API 令牌（/tokens）
        h('div', { className: 'cicd-card' },
          h('div', { className: 'cicd-card-head' },
            h('span', { className: 'cicd-card-title' }, 'API 令牌 · ' + tokenRows.length + ' 个'),
            h('span', { className: 'cicd-note' }, '用于 CI 外部调用与远端自动化，仅保存哈希')),
          minted
            ? h('div', { className: 'cicd-token-banner', role: 'status' },
              h('div', { className: 'cicd-approval-info' },
                h('span', { className: 'cicd-form-label' }, '新令牌已签发（仅展示这一次，请立即妥善保存）'),
                h('code', { className: 'cicd-mono' }, minted)),
              h('button', { className: 'cicd-button cicd-button-sm' + (copiedTok ? ' cicd-route-copy is-copied' : ''), type: 'button', onClick: () => copyMinted(minted) }, copiedTok ? '已复制 ✓' : '复制令牌'))
            : null,
          v3Tokens && v3Tokens.error ? h(ErrorState, { title: 'API 令牌操作失败', error: v3Tokens.error, onRetry: onRefresh }) : null,
          hasRealActor
            ? h('div', { className: 'cicd-rbac-verify' },
              h('input', {
                className: 'cicd-form-input',
                value: newTokenName,
                onChange: (e) => setNewTokenName(e.currentTarget.value),
                onKeyDown: (e) => { if (e.key === 'Enter') void submitCreateTok() },
                placeholder: '令牌用途名称，如 deploy-bot',
              }),
              h('select', { className: 'cicd-select', value: newTokenDays, onChange: (e) => setNewTokenDays(e.currentTarget.value), 'aria-label': '令牌有效期' },
                h('option', { value: '7' }, '7 天有效'),
                h('option', { value: '30' }, '30 天有效'),
                h('option', { value: '90' }, '90 天有效')),
              h('button', { className: 'cicd-button cicd-button-primary', type: 'button', disabled: busy || !newTokenName.trim(), onClick: () => void submitCreateTok() }, '签发新令牌'))
            : h('p', { className: 'cicd-note' }, isBootstrap ? '请先在上方创建首个管理员账号，完成后即可在此签发 cicd_* API 令牌。' : '请先登录账号后再签发 API 令牌。'),
          tokenRows.length === 0
            ? (hasRealActor ? h(EmptyState, { text: '还没有签发过 API 令牌。', hint: '在上方填一个名称即可签发 cicd_* 令牌。' }) : null)
            : h('div', { className: 'cicd-table-wrap' },
              h('table', { className: 'cicd-table' },
                h('thead', null, h('tr', null,
                  h('th', null, '名称'), h('th', null, 'ID'), h('th', null, '状态'), h('th', null, '到期时间'), h('th', { className: 'cicd-release-act' }, '操作'))),
                h('tbody', null, tokenRows.map((tok) => {
                  const tokRevoked = Boolean(tok.revokedAt || tok.revoked)
                  const tokArmed = armedTokenId === tok.id
                  return h('tr', { key: tok.id },
                    h('td', null, tok.name || '未命名'),
                    h('td', { className: 'cicd-mono' }, shortId(tok.id, 14)),
                    h('td', null, h('span', { className: 'cicd-status ' + (tokRevoked ? 'is-failed' : 'is-success') }, tokRevoked ? '已吊销' : '有效')),
                    h('td', { className: 'cicd-num' }, tok.expiresAt ? formatTime(tok.expiresAt) : '不过期'),
                    h('td', { className: 'cicd-release-act' },
                      tokRevoked
                        ? h('span', { className: 'cicd-note' }, '已吊销')
                        : h('span', { className: 'cicd-arm-group' },
                          h('button', {
                            className: 'cicd-rollback' + (tokArmed ? ' is-armed' : ''),
                            type: 'button',
                            disabled: busy,
                            onClick: () => revokeTok(tok.id),
                          }, tokArmed ? '确认吊销' : '吊销'),
                          tokArmed
                            ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmTok }, '取消')
                            : null)))
                }))))),
        // 旧版 RBAC 兼容查看（默认安静折叠，不干扰主流程）
        h('details', { className: 'cicd-card' },
          h('summary', { className: 'cicd-card-title', style: { cursor: 'pointer' } }, '旧版 RBAC 令牌（v2 兼容查看 · ' + users.length + ' 条）'),
          state.error ? h(ErrorState, { title: '读取旧版 RBAC 失败', error: state.error, onRetry: onRefresh }) : null,
          users.length > 0
            ? h('div', { className: 'cicd-table-wrap', style: { marginTop: '8px' } },
              h('table', { className: 'cicd-table' },
                h('thead', null, h('tr', null,
                  h('th', null, '用户'), h('th', null, '角色'), h('th', null, '项目范围'), h('th', null, '过期时间'), h('th', { className: 'cicd-release-act' }, '操作'))),
                h('tbody', null, users.map((user) => h('tr', { key: user.user },
                  h('td', null, user.user),
                  h('td', null, user.role),
                  h('td', null, (user.projects || []).join(', ') || '*'),
                  h('td', null, user.expiresAt || '—'),
                  h('td', { className: 'cicd-release-act' },
                    h('span', { className: 'cicd-arm-group' },
                      h('button', {
                        className: 'cicd-rollback' + (armedUser === user.user ? ' is-armed' : ''),
                        type: 'button',
                        onClick: () => revoke(user.user),
                        disabled: busy,
                      }, armedUser === user.user ? '确认吊销' : '吊销'),
                      armedUser === user.user
                        ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarm }, '取消')
                        : null)))))))
            : h('p', { className: 'cicd-note', style: { marginTop: '6px' } }, '无旧版 v2 令牌记录。'),
          h('div', { className: 'cicd-rbac-verify', style: { marginTop: '8px' } },
            h('input', { className: 'cicd-form-input', value: tokenInput, onChange: (event) => setTokenInput(event.currentTarget.value), onKeyDown: submitToken, placeholder: '粘贴旧版令牌校验（回车即校验）' }),
            h('button', { className: 'cicd-button', type: 'button', onClick: () => onVerify(tokenInput.trim()), disabled: !tokenInput.trim() || busy }, '校验')),
          state.verifyResult && state.verifyResult.status === 'ready'
            ? h('span', { className: 'cicd-editor-status is-ok' }, '校验结果：' + state.verifyResult.message)
            : null,
          state.verifyResult && state.verifyResult.status === 'error'
            ? h('span', { className: 'cicd-editor-status is-error' }, '校验失败：' + state.verifyResult.message)
            : null,
          audit.length > 0
            ? h('div', { className: 'cicd-rbac-audit', style: { marginTop: '8px' } },
              h('div', { className: 'cicd-table-wrap' },
                h('table', { className: 'cicd-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, '时间'), h('th', null, '用户'), h('th', null, '操作'), h('th', null, '项目'), h('th', null, '状态'))),
                  h('tbody', null, audit.slice(-20).reverse().map((item, index) => h('tr', { key: item.at + index },
                    h('td', null, item.at), h('td', null, item.user), h('td', null, item.action), h('td', null, item.project || '—'), h('td', null, item.status)))))))
            : null))
    }

    /** P1：密钥管理视图（列出 + 设置密钥，失败不丢输入）。 */
    function SecretsView({ state, project, targetName, onRefresh, onSet, busy }) {
      const [scope, setScope] = useState('global')
      const [name, setName] = useState('')
      const [value, setValue] = useState('')
      const items = Array.isArray(state.items) ? state.items : []
      const scopeSuggestions = useMemo(() => {
        const list = ['global']
        if (targetName) list.push('target:' + targetName)
        if (targetName !== 'prod') list.push('target:prod')
        return list
      }, [targetName])
      const submit = async () => {
        if (busy || !name.trim() || !value) return
        const ok = await onSet(scope.trim() || 'global', name.trim(), value)
        // 只有后端确认保存成功后才清空输入，失败时保留以便修正重试。
        if (ok) {
          setName('')
          setValue('')
        }
      }
      const onEnter = (event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        void submit()
      }
      return h('div', { className: 'cicd-secrets' },
        h('div', { className: 'cicd-secrets-head' },
          h('span', { className: 'cicd-col-title' }, '密钥管理 · ' + (project || '全局') + ' · ' + items.length + ' 条'),
          h('button', { className: 'cicd-button', type: 'button', onClick: onRefresh, disabled: state.status === 'loading' }, state.status === 'loading' ? '刷新中…' : '刷新')),
        state.status === 'loading' && items.length === 0 ? h(LoadingState, { text: '正在读取密钥…', rows: 3 }) : null,
        state.status === 'error' ? h(ErrorState, { title: '读取密钥失败', error: state.error, onRetry: onRefresh }) : null,
        state.status === 'ready' || state.status === 'loading'
          ? h('div', { className: 'cicd-secrets-body' },
            items.length === 0
              ? h(EmptyState, { text: '还没有密钥。', hint: '在 pipe.yml 里用 ${{SECRET_NAME}} 引用；载荷 AES-256-GCM 加密落盘，数据库只存引用。' })
              : h('div', { className: 'cicd-table-wrap' },
                h('table', { className: 'cicd-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, '引用'), h('th', null, '作用域'), h('th', null, '名称'), h('th', null, '创建时间'))),
                  h('tbody', null, items.map((item, index) => h('tr', { key: item.ref || index },
                    h('td', { className: 'cicd-mono' }, item.ref), h('td', null, item.scope || 'global'), h('td', null, item.name), h('td', null, formatTime(item.createdAt))))))),
            h('div', { className: 'cicd-section-title', style: { marginTop: '12px' } }, '新增或更新密钥'),
            h('div', { className: 'cicd-secrets-form' },
              h('div', { className: 'cicd-form-field' },
                h('span', { className: 'cicd-form-label' }, '作用域'),
                h('div', { className: 'cicd-scope-chips' },
                  scopeSuggestions.map((item) => h('button', {
                    key: item,
                    className: 'cicd-form-radio',
                    type: 'button',
                    'aria-pressed': scope === item,
                    onClick: () => setScope(item),
                  }, item))),
                h('input', { className: 'cicd-form-input', value: scope, onChange: (event) => setScope(event.currentTarget.value), onKeyDown: onEnter, placeholder: 'global / target:prod 等' })),
              h('div', { className: 'cicd-form-field' },
                h('span', { className: 'cicd-form-label' }, '名称'),
                h('input', { className: 'cicd-form-input', value: name, onChange: (event) => setName(event.currentTarget.value), onKeyDown: onEnter, placeholder: '例如 DB_PASSWORD' })),
              h('div', { className: 'cicd-form-field' },
                h('span', { className: 'cicd-form-label' }, '密钥值'),
                h('input', { className: 'cicd-form-input', type: 'password', value: value, onChange: (event) => setValue(event.currentTarget.value), onKeyDown: onEnter, placeholder: '明文不会写入日志或数据库' })),
              h('button', { className: 'cicd-button cicd-button-primary', type: 'button', onClick: () => void submit(), disabled: busy || !name.trim() || !value }, busy ? '保存中…' : '保存密钥')),
            state.setResult && state.setResult.status === 'ready'
              ? h('span', { className: 'cicd-editor-status is-ok', role: 'status' }, state.setResult.message)
              : null,
            state.setResult && state.setResult.status === 'error'
              ? h('span', { className: 'cicd-editor-status is-error', role: 'alert' }, state.setResult.message)
              : null)
          : null)
    }

    /** 统一平台基础设施页「主机与云端」：构建主机 (Runner + 一键生成 Join Token) / 部署目标主机 (SSH CRUD) / 云端连接。 */
    function RunnersView({ state, remoteCatalog, activeSubTab, onSubTab, publicOrigin, onPublicOrigin, mintedJoinToken, onRotateJoinToken, onResetJoinToken, onRefresh, onRefreshRemote, onSaveRemoteHost, onDeleteRemoteHost, onOpenRemote, onRevoke, projectId, triggers, busy }) {
      const [armedRunner, setArmedRunner] = useState('')
      const [armedRotate, setArmedRotate] = useState(false)
      const [armedHostAlias, setArmedHostAlias] = useState('')
      const [wizardPref, setWizardPref] = useState(null)
      const [runnerProto, setRunnerProto] = useState('v2')
      const [newRunnerName, setNewRunnerName] = useState('build-01')
      const [newRunnerLabels, setNewRunnerLabels] = useState('linux,fast')
      const [newRunnerCap, setNewRunnerCap] = useState('2')
      const [copiedCmd, setCopiedCmd] = useState(false)
      const [copiedJoinTok, setCopiedJoinTok] = useState(false)
      const [copiedHook, setCopiedHook] = useState(false)
      const [hostFormOpen, setHostFormOpen] = useState(false)
      const [hAlias, setHAlias] = useState('')
      const [hAddr, setHAddr] = useState('')
      const [hPort, setHPort] = useState('22')
      const [hUser, setHUser] = useState('root')
      const [hAuth, setHAuth] = useState('none')
      const [hSecret, setHSecret] = useState('')
      const [hKeyPath, setHKeyPath] = useState('')
      const [hEnv, setHEnv] = useState('staging')
      const [hGroup, setHGroup] = useState('')
      const [hTags, setHTags] = useState('')
      const [hostErr, setHostErr] = useState('')
      const armedTimer = useRef(null)
      const rotTimer = useRef(null)
      const hostDelTimer = useRef(null)
      useEffect(() => () => {
        if (armedTimer.current) clearTimeout(armedTimer.current)
        if (rotTimer.current) clearTimeout(rotTimer.current)
        if (hostDelTimer.current) clearTimeout(hostDelTimer.current)
      }, [])
      const disarmAll = useCallback(() => {
        if (armedTimer.current) { clearTimeout(armedTimer.current); armedTimer.current = null }
        if (rotTimer.current) { clearTimeout(rotTimer.current); rotTimer.current = null }
        if (hostDelTimer.current) { clearTimeout(hostDelTimer.current); hostDelTimer.current = null }
        setArmedRunner('')
        setArmedRotate(false)
        setArmedHostAlias('')
      }, [])
      useEffect(() => {
        if (!armedRunner && !armedRotate && !armedHostAlias) return undefined
        const onKey = (ev) => { if (ev && ev.key === 'Escape') disarmAll() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [armedRunner, armedRotate, armedHostAlias, disarmAll])
      const revoke = (runnerId) => {
        if (armedRunner !== runnerId) {
          setArmedRunner(runnerId)
          if (armedTimer.current) clearTimeout(armedTimer.current)
          armedTimer.current = setTimeout(() => setArmedRunner(''), ROLLBACK_CONFIRM_MS)
          return
        }
        disarmAll()
        if (typeof onRevoke === 'function') onRevoke(runnerId)
      }
      const requestRotate = () => {
        if (typeof onRotateJoinToken !== 'function') return
        const info = state && state.runnerInfo ? state.runnerInfo : null
        // 首次生成无需二次确认；重置已有令牌需要二次确认。
        if (info && info.joinTokenConfigured && !armedRotate) {
          setArmedRotate(true)
          if (rotTimer.current) clearTimeout(rotTimer.current)
          rotTimer.current = setTimeout(() => { rotTimer.current = null; setArmedRotate(false) }, ROLLBACK_CONFIRM_MS)
          return
        }
        disarmAll()
        void onRotateJoinToken()
      }
      const requestDelHost = (aliasKey) => {
        if (typeof onDeleteRemoteHost !== 'function') return
        if (armedHostAlias !== aliasKey) {
          setArmedHostAlias(aliasKey)
          if (hostDelTimer.current) clearTimeout(hostDelTimer.current)
          hostDelTimer.current = setTimeout(() => { hostDelTimer.current = null; setArmedHostAlias('') }, ROLLBACK_CONFIRM_MS)
          return
        }
        disarmAll()
        void onDeleteRemoteHost(aliasKey)
      }
      const openEditHost = (hRow) => {
        setHostErr('')
        if (!hRow) {
          setHAlias(''); setHAddr(''); setHPort('22'); setHUser('root'); setHAuth('none'); setHSecret(''); setHKeyPath(''); setHEnv('staging'); setHGroup(''); setHTags('')
        } else {
          setHAlias(hRow.alias || '')
          setHAddr(hRow.host || '')
          setHPort(String(hRow.port || 22))
          setHUser(hRow.user || 'root')
          if (hRow.passwordEnv) {
            setHAuth('password-env')
            setHSecret(hRow.passwordEnv)
          } else if (hRow.hasPassword) {
            setHAuth('password')
            setHSecret('')
          } else if (hRow.privateKeyPath) {
            setHAuth('key')
            setHSecret('')
          } else {
            setHAuth('none')
            setHSecret('')
          }
          setHKeyPath(hRow.privateKeyPath || '')
          setHEnv(hRow.env || '')
          setHGroup(hRow.group || '')
          setHTags(Array.isArray(hRow.tags) ? hRow.tags.join(',') : '')
        }
        setHostFormOpen(true)
      }
      const submitHost = async () => {
        if (busy || typeof onSaveRemoteHost !== 'function') return
        if (!hAlias.trim() || !hAddr.trim()) { setHostErr('请填写主机别名与 IP/域名'); return }
        if (hAuth === 'key' && !hKeyPath.trim()) {
          // 留空私钥路径时自动切换为 none，使用宿主机默认 ~/.ssh/id_ed25519，避免 dsh-remote 400。
        }
        const effectiveAuth = (hAuth === 'key' && !hKeyPath.trim()) ? 'none' : hAuth
        setHostErr('')
        const errMsg = await onSaveRemoteHost({
          alias: hAlias.trim(),
          host: hAddr.trim(),
          port: hPort.trim() || '22',
          user: hUser.trim() || 'root',
          auth: effectiveAuth,
          secret: (effectiveAuth === 'password' || effectiveAuth === 'password-env') ? hSecret : '',
          privateKeyPath: effectiveAuth === 'key' ? hKeyPath.trim() : '',
          env: hEnv.trim(),
          group: hGroup.trim(),
          tags: hTags.trim(),
        })
        if (errMsg) setHostErr(errMsg)
        else { setHostFormOpen(false); setHSecret('') }
      }
      const items = Array.isArray(state.items) ? state.items : []
      const remoteHostRows = remoteCatalog && Array.isArray(remoteCatalog.hosts) ? remoteCatalog.hosts : []
      const remoteAvailable = remoteCatalog && remoteCatalog.status === 'ready'
      const curTab = activeSubTab || 'runners'
      const runnerInfo = state && state.runnerInfo ? state.runnerInfo : null
      const joinTokenReady = Boolean(runnerInfo && runnerInfo.joinTokenConfigured)
      const joinTokenSrc = (runnerInfo && runnerInfo.joinTokenSource) || 'none'
      const showWizard = wizardPref !== null ? wizardPref : (state.status === 'ready' && items.length === 0)
      const effectiveOrigin = (publicOrigin || readPublicOrigin()).trim().replace(/\/+$/, '')
      const cleanOrigin = escapeShellDouble(effectiveOrigin)
      const cleanName = escapeShellDouble((newRunnerName || 'build-01').trim())
      const cleanLabels = escapeShellDouble((newRunnerLabels || 'linux').trim())
      const cleanCap = String(Math.max(1, Math.min(32, Number(newRunnerCap) || 2)))
      const joinTokExpr = mintedJoinToken ? escapeShellDouble(mintedJoinToken) : '$DSH_RUNNER_JOIN_TOKEN'
      const cmdText = runnerProto === 'v2'
        ? 'dsh-cicd-runner \\\n  --server "' + cleanOrigin + '" \\\n  --runner "' + cleanName + '" \\\n  --join-token "' + joinTokExpr + '" \\\n  --labels "' + cleanLabels + '" \\\n  --capacity ' + cleanCap
        : 'node packages/dsh-cicd/bin/runner.mjs \\\n  --server "' + cleanOrigin + '" \\\n  --runner "' + cleanName + '" \\\n  --join-token "' + joinTokExpr + '" \\\n  --labels "' + cleanLabels + '" \\\n  --capacity ' + cleanCap
      const copyStr = (txt, setFlag) => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(() => {
              setFlag(true)
              setTimeout(() => setFlag(false), 1800)
            }, () => {})
          }
        } catch (error) { /* ignore */ }
      }
      const hookUrl = effectiveOrigin + '/api/plugins/cicd/hooks/' + (projectId ? encodeURIComponent(projectId) : '<project>') + '?ref=refs/heads/main&token=<WEBHOOK_SECRET>'
      const trigData = triggers && triggers.status === 'ready' ? triggers.data : null
      const onlineRunners = items.filter((r) => r && r.status === 'online').length

      return h('div', { className: 'cicd-runners' },
        h('div', { className: 'cicd-subtabs', style: { margin: 0 }, role: 'tablist', 'aria-label': '主机与云端分组' },
          h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': curTab === 'runners', onClick: () => onSubTab && onSubTab('runners') }, '构建主机 · ' + items.length),
          h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': curTab === 'targets', onClick: () => onSubTab && onSubTab('targets') }, '部署目标主机 (SSH) · ' + remoteHostRows.length),
          h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': curTab === 'cloud', onClick: () => onSubTab && onSubTab('cloud') }, '云端连接')),
        curTab === 'targets'
          ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            h('div', { className: 'cicd-runners-head' },
              h('span', { className: 'cicd-col-title' }, '部署目标主机（SSH）· ' + remoteHostRows.length + ' 台'),
              h('span', { className: 'cicd-environments-foot' },
                remoteAvailable
                  ? h('button', { className: 'cicd-button cicd-button-primary', type: 'button', onClick: () => (hostFormOpen ? setHostFormOpen(false) : openEditHost(null)) }, hostFormOpen ? '收起表单' : '+ 添加部署主机')
                  : null,
                typeof onOpenRemote === 'function'
                  ? h('button', { className: 'cicd-button', type: 'button', onClick: onOpenRemote, title: '打开「远程主机」面板使用 SSH 终端与 SFTP 文件管理' }, '远程终端 ↗')
                  : null,
                h('button', { className: 'cicd-button', type: 'button', onClick: onRefreshRemote }, '刷新'))),
            !remoteAvailable
              ? h(EmptyState, {
                tone: 'unavailable',
                title: '@hongmaple0820/dsh-remote 未启用',
                text: '部署目标主机通过同宿主的 @hongmaple0820/dsh-remote SSH 通道管理与下发，CI/CD 本身不持有 SSH 私钥。',
                hint: '在 DeepSeek Harness 启用 @hongmaple0820/dsh-remote 后点「刷新」，即可直接在此新增/编辑多台目标主机。',
              })
              : null,
            hostFormOpen && remoteAvailable
              ? h('div', { className: 'cicd-host-form' },
                h('div', { className: 'cicd-form-field' },
                  h('span', { className: 'cicd-form-label' }, '主机别名（在 pipe.yml 中引用）'),
                  h('input', { className: 'cicd-form-input', value: hAlias, onChange: (e) => setHAlias(e.currentTarget.value), placeholder: '如 web-prod-1' })),
                h('div', { className: 'cicd-form-field' },
                  h('span', { className: 'cicd-form-label' }, '主机地址（IP / 域名）'),
                  h('input', { className: 'cicd-form-input', value: hAddr, onChange: (e) => setHAddr(e.currentTarget.value), placeholder: '如 10.0.2.21' })),
                h('div', { className: 'cicd-form-field' },
                  h('span', { className: 'cicd-form-label' }, 'SSH 端口 / 用户'),
                  h('div', { style: { display: 'flex', gap: '6px' } },
                    h('input', { className: 'cicd-form-input', style: { width: '70px' }, value: hPort, onChange: (e) => setHPort(e.currentTarget.value), placeholder: '22', 'aria-label': 'SSH 端口' }),
                    h('input', { className: 'cicd-form-input', value: hUser, onChange: (e) => setHUser(e.currentTarget.value), placeholder: 'root', 'aria-label': 'SSH 用户' }))),
                h('div', { className: 'cicd-form-field' },
                  h('span', { className: 'cicd-form-label' }, '认证方式'),
                  h('select', { className: 'cicd-select', value: hAuth, onChange: (e) => setHAuth(e.currentTarget.value) },
                    h('option', { value: 'none' }, '默认 SSH 私钥（~/.ssh/id_ed25519）'),
                    h('option', { value: 'key' }, '指定私钥文件'),
                    h('option', { value: 'password-env' }, '环境变量密码（推荐）'),
                    h('option', { value: 'password' }, '密码'))),
                hAuth === 'password' || hAuth === 'password-env'
                  ? h('div', { className: 'cicd-form-field' },
                    h('span', { className: 'cicd-form-label' }, hAuth === 'password-env' ? '密码环境变量名' : '登录密码（留空不修改）'),
                    h('input', {
                      className: 'cicd-form-input',
                      type: hAuth === 'password-env' ? 'text' : 'password',
                      value: hSecret,
                      onChange: (e) => setHSecret(e.currentTarget.value),
                      placeholder: hAuth === 'password-env' ? '如 PROD_SSH_PASS' : '输入密码',
                    }))
                  : hAuth === 'key'
                    ? h('div', { className: 'cicd-form-field' },
                      h('span', { className: 'cicd-form-label' }, '私钥文件路径'),
                      h('input', { className: 'cicd-form-input', value: hKeyPath, onChange: (e) => setHKeyPath(e.currentTarget.value), placeholder: '~/.ssh/id_rsa' }))
                    : null,
                h('div', { className: 'cicd-form-field' },
                  h('span', { className: 'cicd-form-label' }, '环境标签（env: 选择器）'),
                  h('select', { className: 'cicd-select', value: hEnv, onChange: (e) => setHEnv(e.currentTarget.value) },
                    h('option', { value: '' }, '未指定'),
                    h('option', { value: 'dev' }, 'dev · 开发'),
                    h('option', { value: 'staging' }, 'staging · 预发'),
                    h('option', { value: 'prod' }, 'prod · 生产（自动开启确认护栏）'))),
                h('div', { className: 'cicd-form-field' },
                  h('span', { className: 'cicd-form-label' }, '分组（group: 选择器）'),
                  h('input', { className: 'cicd-form-input', value: hGroup, onChange: (e) => setHGroup(e.currentTarget.value), placeholder: '如 web / api' })),
                h('div', { className: 'cicd-form-field' },
                  h('span', { className: 'cicd-form-label' }, '标签（逗号分隔，tag: 选择器）'),
                  h('input', { className: 'cicd-form-input', value: hTags, onChange: (e) => setHTags(e.currentTarget.value), placeholder: '如 nginx,blue' })),
                h('div', { style: { gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                  h('button', { className: 'cicd-button cicd-button-primary', type: 'button', disabled: busy, onClick: () => void submitHost() }, busy ? '保存中…' : '保存目标主机'),
                  h('button', { className: 'cicd-button', type: 'button', onClick: () => setHostFormOpen(false) }, '取消'),
                  hostErr ? h('span', { className: 'cicd-editor-status is-error', role: 'alert' }, hostErr) : null))
              : null,
            remoteAvailable && remoteHostRows.length === 0
              ? h(EmptyState, { title: '还没有部署目标主机', text: '点击右上角「+ 添加部署主机」即可登记多台 SSH 服务器，并用 env:/group:/tag: 实现单流水线多机发布。' })
              : null,
            remoteAvailable && remoteHostRows.length > 0
              ? h('div', { className: 'cicd-table-wrap' },
                h('table', { className: 'cicd-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, '别名'), h('th', null, '地址'), h('th', null, '环境 / 分组 / 标签'), h('th', null, '就绪状态'), h('th', { className: 'cicd-release-act' }, '操作'))),
                  h('tbody', null, remoteHostRows.map((hRow) => {
                    const delArmed = armedHostAlias === hRow.alias
                    return h('tr', { key: hRow.alias },
                      h('td', { className: 'cicd-mono' }, hRow.alias),
                      h('td', { className: 'cicd-mono' }, (hRow.user || 'root') + '@' + hRow.host + ':' + (hRow.port || 22)),
                      h('td', null,
                        h('div', { className: 'cicd-ws-tags' },
                          hRow.env ? h('span', { className: 'cicd-ws-tag' + (hRow.env === 'prod' ? ' is-dsh' : '') }, 'env:' + hRow.env + (hRow.env === 'prod' ? ' 🔒' : '')) : null,
                          hRow.group ? h('span', { className: 'cicd-ws-tag' }, 'group:' + hRow.group) : null,
                          ...(Array.isArray(hRow.tags) ? hRow.tags.map((tg) => h('span', { key: tg, className: 'cicd-ws-tag' }, 'tag:' + tg)) : []))),
                      h('td', null, h('span', { className: 'cicd-status ' + (hRow.ready ? 'is-success' : 'is-failed') }, hRow.ready ? '就绪' : (hRow.issue || '未就绪'))),
                      h('td', { className: 'cicd-release-act' },
                        h('span', { className: 'cicd-arm-group' },
                          h('button', { className: 'cicd-button cicd-button-sm', type: 'button', disabled: busy, onClick: () => openEditHost(hRow) }, '编辑'),
                          h('button', {
                            className: 'cicd-rollback' + (delArmed ? ' is-armed' : ''),
                            type: 'button',
                            disabled: busy,
                            onClick: () => requestDelHost(hRow.alias),
                          }, delArmed ? '确认删除' : '删除'),
                          delArmed ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmAll }, '取消') : null)))
                  }))))
              : null)
          : curTab === 'cloud'
          ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
            h('div', { className: 'cicd-card' },
              h('div', { className: 'cicd-card-head' },
                h('span', { className: 'cicd-card-title' }, '公网控制面地址（供云端构建机与 Git Webhook 回连）'),
                h('span', { className: 'cicd-note' }, '配置一次，自动同步到下方所有命令与 Webhook 地址')),
              h('div', { className: 'cicd-auth-form' },
                h('input', {
                  className: 'cicd-form-input',
                  style: { flex: '1 1 280px', width: 'auto' },
                  value: publicOrigin,
                  onChange: (e) => onPublicOrigin && onPublicOrigin(e.currentTarget.value),
                  placeholder: '例如 https://ci.example.com（反代 / Cloudflare Tunnel / frp / Tailscale）',
                  'aria-label': '公网控制面地址',
                }),
                h('button', {
                  className: 'cicd-button',
                  type: 'button',
                  onClick: () => onPublicOrigin && onPublicOrigin(typeof window !== 'undefined' && window.location ? window.location.origin : 'http://127.0.0.1:17173'),
                }, '重置为当前地址')),
              h('p', { className: 'cicd-form-hint' }, '如果本机在公司内网或家用宽带下，可用 Cloudflare Tunnel (`cloudflared tunnel`)、frp 或 Tailscale 把本机端口映射为 HTTPS 域名并填在此处。')),
            h('div', { className: 'cicd-cloud-grid' },
              h('div', { className: 'cicd-cloud-card' },
                h('div', { className: 'cicd-card-head' },
                  h('span', { className: 'cicd-card-title' }, '方式 1 · 出站云端构建机 (Runner v2)'),
                  h('span', { className: 'cicd-status ' + (onlineRunners > 0 ? 'is-success' : joinTokenReady ? 'is-running' : 'is-canceled') },
                    onlineRunners > 0 ? onlineRunners + ' 台在线' : joinTokenReady ? '令牌已就绪' : '待生成令牌')),
                h('p', { className: 'cicd-note' }, '云服务器只需能出站访问控制面地址即可主动领任务、回传实时日志与产物，无需给云服务器开放入站端口。'),
                h('button', { className: 'cicd-button cicd-button-primary', type: 'button', onClick: () => onSubTab && onSubTab('runners') }, '前往配置构建主机 →')),
              h('div', { className: 'cicd-cloud-card' },
                h('div', { className: 'cicd-card-head' },
                  h('span', { className: 'cicd-card-title' }, '方式 2 · Git 推送 Webhook'),
                  h('span', { className: 'cicd-status is-success' }, '已启用路由')),
                h('p', { className: 'cicd-note' }, '在 GitHub / GitLab / Gitee 仓库 Webhook 中填写下方地址（密钥对应 pipe.yml 的 triggers.push.secret）：'),
                h('div', { className: 'cicd-cmd-box' },
                  h('pre', { className: 'cicd-cmd-pre' }, hookUrl),
                  h('button', { className: 'cicd-button cicd-button-sm' + (copiedHook ? ' cicd-route-copy is-copied' : ''), type: 'button', onClick: () => copyStr(hookUrl, setCopiedHook) }, copiedHook ? '已复制 ✓' : '复制 Webhook 地址'))),
              h('div', { className: 'cicd-cloud-card' },
                h('div', { className: 'cicd-card-head' },
                  h('span', { className: 'cicd-card-title' }, '方式 3 · 免公网 Git 自动轮询'),
                  h('span', { className: 'cicd-status is-success' }, '开箱即用')),
                h('p', { className: 'cicd-note' }, '完全不需要公网 IP 或隧道：只要项目 pipe.yml 配置了 triggers.push 或 triggers.schedule，宿主每 60 秒自动检查远端提交并触发流水线。'),
                h('p', { className: 'cicd-note' }, trigData && trigData.triggers && trigData.triggers.push
                  ? '当前项目已配置 Push 触发分支：' + ((trigData.triggers.branches || []).join(', ') || '全部')
                  : '当前项目尚未在 pipe.yml 中配置 triggers.push，可在「流水线编排」中添加。'))))
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            h('div', { className: 'cicd-runners-head' },
              h('span', { className: 'cicd-col-title' }, '构建主机 · ' + items.length + ' 台'),
              h('span', { className: 'cicd-environments-foot' },
                !state.unsupported && typeof onRotateJoinToken === 'function'
                  ? h('span', { className: 'cicd-arm-group' },
                    h('button', {
                      className: 'cicd-button' + (armedRotate ? ' cicd-button-armed' : !joinTokenReady ? ' cicd-button-primary' : ''),
                      type: 'button',
                      disabled: Boolean(busy),
                      onClick: requestRotate,
                    }, armedRotate ? '确认重置接入令牌' : joinTokenReady ? '重置接入令牌' : '一键生成接入令牌'),
                    armedRotate ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmAll }, '取消') : null,
                    !armedRotate && joinTokenSrc === 'override' && runnerInfo && runnerInfo.hasConfigJoinToken && typeof onResetJoinToken === 'function'
                      ? h('button', {
                        className: 'cicd-button',
                        type: 'button',
                        disabled: Boolean(busy),
                        onClick: () => { disarmAll(); void onResetJoinToken() },
                      }, '恢复配置令牌')
                      : null)
                  : null,
                !state.unsupported
                  ? h('button', {
                    className: 'cicd-button',
                    type: 'button',
                    onClick: () => setWizardPref(!showWizard),
                  }, showWizard ? '收起接入向导' : '+ 添加构建主机')
                  : null,
                h('button', { className: 'cicd-button', type: 'button', onClick: onRefresh, disabled: state.status === 'loading' }, state.status === 'loading' ? '刷新中…' : '刷新'))),
            mintedJoinToken
              ? h('div', { className: 'cicd-token-banner', role: 'status' },
                h('div', { className: 'cicd-approval-info' },
                  h('span', { className: 'cicd-form-label' }, '接入令牌已生成并即时生效（已自动填入下方命令，无需重启；仅本次展示明文）'),
                  h('code', { className: 'cicd-mono' }, mintedJoinToken)),
                h('button', { className: 'cicd-button cicd-button-sm' + (copiedJoinTok ? ' cicd-route-copy is-copied' : ''), type: 'button', onClick: () => copyStr(mintedJoinToken, setCopiedJoinTok) }, copiedJoinTok ? '已复制 ✓' : '复制令牌'))
              : null,
            showWizard && !state.unsupported
              ? h('div', { className: 'cicd-runner-wizard' },
                h('div', { className: 'cicd-card-head' },
                  h('span', { className: 'cicd-card-title' }, '接入新构建主机（在构建机执行下方命令即可自动注册上线）'),
                  h('span', { className: 'cicd-status ' + (joinTokenReady ? 'is-success' : 'is-running') },
                    joinTokenReady ? ('Join Token 就绪' + (joinTokenSrc === 'config' ? '（来自配置）' : joinTokenSrc === 'override' ? '（已覆盖配置）' : '')) : '待生成 Join Token')),
                h('div', { className: 'cicd-form-radio-group' },
                  h('button', { className: 'cicd-form-radio', type: 'button', 'aria-pressed': runnerProto === 'v2', onClick: () => setRunnerProto('v2') }, 'Rust Runner v2（云端推荐 · 仅需出站 HTTPS）'),
                  h('button', { className: 'cicd-form-radio', type: 'button', 'aria-pressed': runnerProto === 'v1', onClick: () => setRunnerProto('v1') }, 'Node Runner v1（免编译）')),
                h('div', { className: 'cicd-wizard-grid' },
                  h('div', { className: 'cicd-form-field' },
                    h('span', { className: 'cicd-form-label' }, '控制面地址（同步自云端连接）'),
                    h('input', { className: 'cicd-form-input', value: publicOrigin, onChange: (e) => onPublicOrigin && onPublicOrigin(e.currentTarget.value), placeholder: 'https://ci.example.com' })),
                  h('div', { className: 'cicd-form-field' },
                    h('span', { className: 'cicd-form-label' }, '主机 ID'),
                    h('input', { className: 'cicd-form-input', value: newRunnerName, onChange: (e) => setNewRunnerName(e.currentTarget.value), placeholder: 'build-01' })),
                  h('div', { className: 'cicd-form-field' },
                    h('span', { className: 'cicd-form-label' }, '标签（供 pipe.yml 的 runsOn 匹配）'),
                    h('input', { className: 'cicd-form-input', value: newRunnerLabels, onChange: (e) => setNewRunnerLabels(e.currentTarget.value), placeholder: 'linux,fast,gpu' })),
                  h('div', { className: 'cicd-form-field' },
                    h('span', { className: 'cicd-form-label' }, '并发任务数'),
                    h('input', { className: 'cicd-form-input', type: 'number', min: 1, max: 32, value: newRunnerCap, onChange: (e) => setNewRunnerCap(e.currentTarget.value) }))),
                h('div', { className: 'cicd-cmd-box' },
                  h('div', { className: 'cicd-card-head' },
                    h('span', { className: 'cicd-form-label' }, runnerProto === 'v2' ? '在构建主机运行（支持 Linux / macOS / Windows）' : '在装有 Node.js 的构建主机运行'),
                    h('button', {
                      className: 'cicd-button cicd-button-sm' + (copiedCmd ? ' cicd-route-copy is-copied' : ''),
                      type: 'button',
                      onClick: () => copyStr(cmdText, setCopiedCmd),
                    }, copiedCmd ? '已复制 ✓' : '复制命令')),
                  h('pre', { className: 'cicd-cmd-pre' }, cmdText)),
                !joinTokenReady
                  ? h('p', { className: 'cicd-form-hint' }, '点上方「一键生成接入令牌」即可自动签发并填入命令（无需手动修改 cordis.patch.yml 或重启）。')
                  : h('p', { className: 'cicd-form-hint' }, '注册成功后点右上角「刷新」，构建主机将显示在下方列表中，并可在运行页工具条或 pipe.yml 的 runsOn 中选用。'))
              : null,
            state.status === 'loading' && items.length === 0 ? h(LoadingState, { text: '正在读取构建主机…', rows: 3 }) : null,
            state.error ? h(ErrorState, { title: '读取或操作构建主机失败', error: state.error, onRetry: onRefresh }) : null,
            state.unsupported
              ? h(EmptyState, { tone: 'unavailable', title: '构建主机管理不可用', text: '当前 Host 没有启用 /runners 路由。', hint: '仍可用 bin/runner.mjs 在目标机注册远端构建主机。' })
              : null,
            (state.status === 'ready' || state.status === 'loading') && items.length > 0
              ? h('div', { className: 'cicd-table-wrap' },
                h('table', { className: 'cicd-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, '主机 ID'), h('th', null, '协议'), h('th', null, '标签'), h('th', null, '容量'), h('th', null, '状态'), h('th', null, '在跑任务'), h('th', { className: 'cicd-release-act' }, '操作'))),
                  h('tbody', null, items.map((item) => {
                    const revoked = item.status === 'revoked' || Boolean(item.revokedAt)
                    const armed = armedRunner === item.runnerId
                    return h('tr', { key: item.runnerId, className: item.status === 'offline' ? 'is-offline' : '' },
                      h('td', { className: 'cicd-mono' }, item.runnerId),
                      h('td', null, h('span', { className: 'cicd-ws-tag' }, 'v' + (item.protocol || 1))),
                      h('td', null, (item.labels || []).join(', ') || '—'),
                      h('td', null, String(item.capacity || '—')),
                      h('td', null, h('span', { className: 'cicd-status ' + (revoked ? 'is-failed' : item.status === 'offline' ? 'is-canceled' : 'is-success') },
                        revoked ? '已吊销' : item.status === 'offline' ? '离线' : '在线')),
                      h('td', null, String(item.activeTasks || 0)),
                      h('td', { className: 'cicd-release-act' },
                        revoked
                          ? h('span', { className: 'cicd-note' }, '已吊销')
                          : h('span', { className: 'cicd-arm-group' },
                            h('button', {
                              className: 'cicd-rollback' + (armed ? ' is-armed' : ''),
                              type: 'button',
                              disabled: Boolean(busy),
                              onClick: () => revoke(item.runnerId),
                              title: armed ? '再点一次永久吊销该构建主机' : '吊销该构建主机，禁止继续拉取任务（需二次确认）',
                            }, armed ? '确认吊销' : '吊销'),
                            armed
                              ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmAll }, '取消')
                              : null)))
                  }))))
              : null))
    }

    function GuideView({ state, project, onRefresh, onGo }) {
      const steps = Array.isArray(state.steps) ? state.steps : []
      const done = state.doneCount || 0
      const total = state.total || 0
      if (state.status === 'idle' || (state.status === 'loading' && steps.length === 0)) {
        return h('section', { className: 'cicd-guide', 'aria-label': '引导' }, h(LoadingState, { text: '正在算还差什么…', rows: 4 }))
      }
      return h('section', { className: 'cicd-guide', 'aria-label': '引导' },
        h('header', { className: 'cicd-guide-head' },
          h('h2', { className: 'cicd-guide-title' }, state.complete ? '全部就绪' : `起步引导 ${done}/${total}`),
          h('p', { className: 'cicd-guide-sub' },
            state.complete
              ? '项目、身份、运行、发布都已落地。之后每次进来这一步都不再打扰你。'
              : `这 ${total || steps.length} 步都不需要先读文档：每步只给一个下一步动作，做完就自动打勾。`),
          h('button', { type: 'button', className: 'cicd-button', onClick: onRefresh, disabled: state.status === 'loading' },
            state.status === 'loading' ? '检查中…' : '重新检查')),
        state.status === 'error'
          ? h(ErrorState, { title: '读取引导失败', error: state.error, onRetry: onRefresh })
          : h('ol', { className: 'cicd-guide-steps' },
            steps.map((step) => h('li', {
              key: step.id,
              className: 'cicd-guide-step' + (step.done ? ' is-done' : '') + (step.id === state.currentStep ? ' is-current' : ''),
            },
            h('span', { className: 'cicd-guide-mark', 'aria-hidden': 'true' }, step.done ? '✓' : '○'),
            h('div', { className: 'cicd-guide-body' },
              h('div', { className: 'cicd-guide-step-title' }, step.title),
              step.detail ? h('p', { className: 'cicd-guide-detail' }, step.detail) : null,
              !step.done && step.next ? h('p', { className: 'cicd-guide-next' }, '→ ' + step.next) : null),
            !step.done && step.action
              ? h('button', { type: 'button', className: 'cicd-button cicd-button-primary', onClick: () => onGo(step.action) }, '去这一步')
              : null))),
        project ? null : h('p', { className: 'cicd-guide-hint' }, '还没有选中项目：先在上方选一个，或去「新建项目」挑一张模板卡。'))
    }

    function EnvironmentsView({ state, locksState, project, onRefresh, onOpenReleases, onOpenRemote, onForceReleaseLock, onResetOrphanLocks, onPromote, notify, notifyArmed, onRequestNotify, onDisarmNotify, busy }) {
      const [armedLock, setArmedLock] = useState('')
      const [orphanArmed, setOrphanArmed] = useState(false)
      const [promoteEnv, setPromoteEnv] = useState('')
      const [promoteDigest, setPromoteDigest] = useState('')
      const [promoteArmed, setPromoteArmed] = useState(false)
      const lockTimer = useRef(null)
      const orphanTimer = useRef(null)
      const promoteTimer = useRef(null)
      const disarmLock = useCallback(() => {
        if (lockTimer.current) { clearTimeout(lockTimer.current); lockTimer.current = null }
        if (orphanTimer.current) { clearTimeout(orphanTimer.current); orphanTimer.current = null }
        if (promoteTimer.current) { clearTimeout(promoteTimer.current); promoteTimer.current = null }
        setArmedLock('')
        setOrphanArmed(false)
        setPromoteArmed(false)
      }, [])
      useEffect(() => () => {
        if (lockTimer.current) clearTimeout(lockTimer.current)
        if (orphanTimer.current) clearTimeout(orphanTimer.current)
        if (promoteTimer.current) clearTimeout(promoteTimer.current)
      }, [])
      useEffect(() => {
        if (!armedLock && !orphanArmed && !promoteArmed) return undefined
        const onKey = (ev) => { if (ev && ev.key === 'Escape') disarmLock() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [armedLock, orphanArmed, promoteArmed, disarmLock])
      const requestReleaseLock = (targetKey) => {
        if (armedLock !== targetKey) {
          setArmedLock(targetKey)
          if (lockTimer.current) clearTimeout(lockTimer.current)
          lockTimer.current = setTimeout(() => { lockTimer.current = null; setArmedLock('') }, ROLLBACK_CONFIRM_MS)
          return
        }
        disarmLock()
        if (typeof onForceReleaseLock === 'function') onForceReleaseLock(targetKey)
      }
      const requestResetOrphans = () => {
        if (!orphanArmed) {
          setOrphanArmed(true)
          if (orphanTimer.current) clearTimeout(orphanTimer.current)
          orphanTimer.current = setTimeout(() => { orphanTimer.current = null; setOrphanArmed(false) }, ROLLBACK_CONFIRM_MS)
          return
        }
        disarmLock()
        if (typeof onResetOrphanLocks === 'function') onResetOrphanLocks()
      }
      const requestPromote = (envName, fromEnvName, digestVal) => {
        if (!digestVal || !envName || !fromEnvName) return
        if (!promoteArmed || promoteEnv !== envName) {
          setPromoteEnv(envName)
          setPromoteArmed(true)
          if (promoteTimer.current) clearTimeout(promoteTimer.current)
          promoteTimer.current = setTimeout(() => { promoteTimer.current = null; setPromoteArmed(false) }, ROLLBACK_CONFIRM_MS)
          return
        }
        disarmLock()
        if (typeof onPromote === 'function') onPromote(envName, fromEnvName, digestVal)
      }

      const items = Array.isArray(state.items) ? state.items : []
      const invalid = Array.isArray(state.invalid) ? state.invalid : []
      const lockRows = locksState && Array.isArray(locksState.items) ? locksState.items : []
      const orphanCount = lockRows.filter((row) => row.orphan).length
      const drifts = items.filter((item) => item.drift).length
      const shortDigest = (value) => (value ? String(value).replace(/^sha256:/, '').slice(0, 12) : '')
      // 收集可晋级的源版本摘要（来自非保护环境已运行的 digest）。
      const promotableDigests = items
        .filter((env) => env.current && !env.protected)
        .map((env) => ({ env: env.name, digest: env.current }))
      return h('div', { className: 'cicd-environments' },
        h('div', { className: 'cicd-environments-head' },
          h('span', { className: 'cicd-col-title' }, '环境 · ' + (project || '全局') + ' · ' + items.length + (drifts > 0 ? ' · ' + drifts + ' 个与机器不一致' : '')),
          h('span', { className: 'cicd-environments-foot' },
            typeof onRequestNotify === 'function'
              ? h('span', { className: 'cicd-arm-group' },
                h('button', {
                  className: 'cicd-button cicd-notify-test' + (notifyArmed ? ' cicd-button-armed' : ''),
                  type: 'button',
                  'aria-pressed': Boolean(notifyArmed),
                  onClick: onRequestNotify,
                  disabled: Boolean(busy) || Boolean(notify && notify.status === 'running'),
                  title: notifyArmed ? '8 秒内再点一次才真的发出去（Esc 可取消）' : '向配置的 webhook 发一条测试消息',
                }, notify && notify.status === 'running' ? '测试中…' : notifyArmed ? '确认测试通知' : '测试通知'),
                notifyArmed && typeof onDisarmNotify === 'function'
                  ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: onDisarmNotify }, '取消')
                  : null)
              : null,
            typeof onOpenRemote === 'function'
              ? h('button', { className: 'cicd-button', type: 'button', onClick: onOpenRemote, title: '前往「远程主机」维护目标服务器与分组标签' }, '管理远程主机 ↗')
              : null,
            h('button', { className: 'cicd-button', type: 'button', onClick: onOpenReleases }, '发布记录与回滚'),
            h('button', { className: 'cicd-button', type: 'button', onClick: onRefresh, disabled: state.status === 'loading' }, state.status === 'loading' ? '刷新中…' : '刷新'))),
        notify && notify.status !== 'idle' && notify.status !== 'running'
          ? h('span', { className: 'cicd-notify-result' + (notify.failed ? ' is-failed' : ''), role: notify.failed ? 'alert' : 'status' }, notify.message)
          : null,
        // 部署锁自愈卡片：平时无锁时绝不占屏幕（「此刻没用的，就不出现」）；有活跃锁或孤儿锁时立即可见并可自愈。
        lockRows.length > 0
          ? h('div', { className: 'cicd-locks-card' + (orphanCount > 0 ? ' is-orphan' : '') },
            h('div', { className: 'cicd-card-head' },
              h('span', { className: 'cicd-card-title' }, '部署锁 · ' + lockRows.length + ' 把' + (orphanCount > 0 ? '（含 ' + orphanCount + ' 把孤儿锁）' : '')),
              orphanCount > 0 && typeof onResetOrphanLocks === 'function'
                ? h('span', { className: 'cicd-arm-group' },
                  h('button', { className: 'cicd-button cicd-button-sm' + (orphanArmed ? ' cicd-button-armed' : ''), type: 'button', disabled: busy, onClick: requestResetOrphans },
                    orphanArmed ? '确认清理孤儿锁' : '一键清理孤儿锁'),
                  orphanArmed ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmLock }, '取消') : null)
                : null),
            lockRows.map((lockRow) => {
              const lockArmed = armedLock === lockRow.target
              return h('div', { key: lockRow.target, className: 'cicd-lock-row' },
                h('div', { className: 'cicd-approval-info' },
                  h('span', { className: 'cicd-mono' }, lockRow.target + (lockRow.orphan ? ' · 孤儿锁（持有运行已不在）' : '')),
                  h('span', { className: 'cicd-approval-meta' }, [lockRow.runId ? '运行 ' + shortId(lockRow.runId, 16) : '', lockRow.owner || '', lockRow.expiresAt ? '到期 ' + formatTime(lockRow.expiresAt) : ''].filter(Boolean).join(' · '))),
                h('span', { className: 'cicd-arm-group' },
                  h('button', {
                    className: 'cicd-rollback' + (lockArmed ? ' is-armed' : ''),
                    type: 'button',
                    disabled: busy,
                    onClick: () => requestReleaseLock(lockRow.target),
                  }, lockArmed ? '确认强制释放' : '强制释放'),
                  lockArmed ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmLock }, '取消') : null))
            }))
          : null,
        state.status === 'loading' && items.length === 0 ? h(LoadingState, { text: '正在读取环境…', rows: 3 }) : null,
        state.status === 'error' ? h(ErrorState, { title: '读取环境失败', error: state.error, onRetry: onRefresh }) : null,
        invalid.length > 0
          ? h('div', { className: 'cicd-environments-invalid', role: 'status' },
            h('div', { className: 'cicd-empty-title' }, '护栏配置有误，相关环境按「谁都发不进去」处理'),
            ...invalid.map((item, index) => h('div', { key: (item.env || 'global') + index, className: 'cicd-mono' }, (item.env || '全局') + '：' + item.message)))
          : null,
        state.status === 'ready' && items.length === 0
          ? h(EmptyState, { text: '这个项目还没有环境。', hint: '在 pipe.yml 的 targets 里加一个 target，或用宿主配置声明 environments。' })
          : null,
        (state.status === 'ready' || state.status === 'loading') && items.length > 0
          ? h('div', { className: 'cicd-env-grid' }, ...items.map((env) => {
            const canPromote = Boolean(env.protected && promotableDigests.length > 0 && typeof onPromote === 'function')
            const chosenDigest = promoteEnv === env.name && promoteDigest ? promoteDigest : (promotableDigests[0] ? promotableDigests[0].digest : '')
            const chosenCand = promotableDigests.find((cand) => cand.digest === chosenDigest) || promotableDigests[0] || null
            const isPromArmed = promoteArmed && promoteEnv === env.name
            return h('section', { key: env.name, className: 'cicd-env-card' + (env.drift ? ' is-drift' : '') + (env.protected ? ' is-protected' : '') },
              h('div', { className: 'cicd-env-card-head' },
                h('span', { className: 'cicd-env-name' }, env.name),
                env.protected ? h('span', { className: 'cicd-env-tag' }, '受保护') : null,
                env.approvalRequired ? h('span', { className: 'cicd-env-tag' }, '需审批') : null,
                env.guardOnly ? h('span', { className: 'cicd-env-tag' }, '仅护栏声明') : null),
              h('div', { className: 'cicd-env-row' },
                h('span', { className: 'cicd-env-label' }, '当前版本'),
                env.current
                  ? h('span', { className: 'cicd-mono' }, shortDigest(env.current))
                  : h('span', { className: 'cicd-env-muted' }, '尚未晋级')),
              env.digestState === 'missing'
                ? h('div', { className: 'cicd-env-warn' }, '⚠ 指针指向的字节已不在制品库（' + shortDigest(env.current) + '），重发与回滚都会失败')
                : null,
              env.drift
                ? h('div', { className: 'cicd-env-warn' }, '⚠ 机器上跑的不是晋级的那一份：' + (env.liveDigests || []).map(shortDigest).join(', '))
                : null,
              env.promotedAt
                ? h('div', { className: 'cicd-env-row' }, h('span', { className: 'cicd-env-label' }, '晋级时间'), h('span', { className: 'cicd-num' }, formatTime(env.promotedAt)))
                : null,
              env.hosts && env.hosts.length > 0
                ? h('div', { className: 'cicd-env-row' },
                  h('span', { className: 'cicd-env-label' }, '实例'),
                  h('span', { className: 'cicd-mono' }, env.hosts.length > 4 ? env.hosts.slice(0, 4).join(', ') + ' …+ ' + (env.hosts.length - 4) : env.hosts.join(', ')))
                : h('div', { className: 'cicd-env-row' }, h('span', { className: 'cicd-env-label' }, '实例'), h('span', { className: 'cicd-env-muted' }, env.envsUnknown ? '主机清单尚未展开' : '没有主机')),
              env.active && env.active.length > 0
                ? h('table', { className: 'cicd-table cicd-env-active' },
                  h('thead', null, h('tr', null, h('th', null, '主机'), h('th', null, '在跑的版本'), h('th', null, '激活时间'))),
                  h('tbody', null, env.active.map((item) => h('tr', { key: item.host, className: item.digest && item.digest !== env.current ? 'is-drift' : '' },
                    h('td', { className: 'cicd-mono' }, item.host),
                    h('td', { className: 'cicd-mono' }, shortDigest(item.digest) || '—'),
                    h('td', { className: 'cicd-num' }, item.activatedAt ? formatTime(item.activatedAt) : '—')))))
                : null,
              h('div', { className: 'cicd-env-row' },
                h('span', { className: 'cicd-env-label' }, '护栏'),
                env.guard && env.guard.allowedActors && env.guard.allowedActors.length > 0
                  ? h('span', { className: 'cicd-mono' }, env.guard.allowedActors.join(', '))
                  : h('span', { className: 'cicd-env-muted' }, env.protected ? '未配置名单（写坏了会变成谁都发不进去）' : '不限（非保护环境）')),
              env.guard && env.guard.branchRule
                ? h('div', { className: 'cicd-env-row' }, h('span', { className: 'cicd-env-label' }, '分支规则'), h('span', { className: 'cicd-mono' }, env.guard.branchRule))
                : null,
              canPromote
                ? h('div', { className: 'cicd-promote-bar' },
                  h('select', {
                    className: 'cicd-select',
                    value: chosenDigest,
                    onChange: (e) => { setPromoteEnv(env.name); setPromoteDigest(e.currentTarget.value); setPromoteArmed(false) },
                    'aria-label': '选择要晋级到 ' + env.name + ' 的版本',
                  }, promotableDigests.map((cand) => h('option', { key: cand.env + cand.digest, value: cand.digest }, cand.env + ' · ' + shortDigest(cand.digest)))),
                  h('span', { className: 'cicd-arm-group' },
                    h('button', {
                      className: 'cicd-button cicd-button-sm' + (isPromArmed ? ' cicd-button-armed' : ''),
                      type: 'button',
                      disabled: busy || !chosenCand,
                      onClick: () => chosenCand && requestPromote(env.name, chosenCand.env, chosenCand.digest),
                    }, isPromArmed ? '确认晋级到 ' + env.name : '晋级指针'),
                    isPromArmed ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: disarmLock }, '取消') : null))
                : null,
              env.history && env.history.length > 0
                ? h('div', { className: 'cicd-env-history' },
                  h('div', { className: 'cicd-env-label' }, '最近几次'),
                  ...env.history.map((item, index) => h('div', { key: (item.recordId || item.id || '') + index, className: 'cicd-env-history-row' },
                    h('span', { className: 'cicd-mono' }, shortDigest(item.digest) || '—'),
                    h('span', { className: 'cicd-env-muted' }, item.status || ''),
                    h('span', { className: 'cicd-env-muted cicd-num' }, item.activatedAt ? formatTime(item.activatedAt) : '—'))))
                : null)
          }))
          : null)
    }

    const DORA_LEVEL_LABELS = { elite: '精英', high: '高效', medium: '中等', low: '偏低', unknown: '暂无数据' }
    const INSIGHTS_DAYS = [7, 30, 90]

    /** 效能与健康全景驾驶舱（DORA 四指标 + 交付趋势微柱图 + P50/P95 阶段瓶颈 + 双账本缓存与磁盘水位）。 */
    function InsightsView({ state, days, onDays, project, onRefresh }) {
      const loading = state.status === 'loading'
      const doraData = state.dora || null
      const metricData = state.metrics || null
      const cacheData = state.cache || null
      const storageData = state.storage || null
      const levels = (doraData && doraData.levels) || {}
      const freq = (doraData && doraData.deploymentFrequency) || {}
      const lead = (doraData && doraData.leadTimeHours) || {}
      const mttr = (doraData && doraData.mttrHours) || {}
      const cfr = doraData && typeof doraData.changeFailureRate === 'number' ? Math.round(doraData.changeFailureRate * 1000) / 10 : null
      const seriesRows = doraData && Array.isArray(doraData.series) ? doraData.series.slice(-30) : []
      const maxDayTotal = seriesRows.reduce((best, r) => Math.max(best, (r.deployments || 0) + (r.failures || 0) + (r.canceled || 0)), 1)
      const stageRows = metricData && Array.isArray(metricData.stages) ? metricData.stages.slice(0, 6) : []
      const repeatedRows = metricData && Array.isArray(metricData.repeated) ? metricData.repeated : []
      const buildCache = cacheData && cacheData.build ? cacheData.build : null
      const toolCache = cacheData && cacheData.toolchain ? cacheData.toolchain : null
      const diskInfo = storageData && storageData.disk ? storageData.disk : null
      const areaRows = storageData
        ? [
          { label: '日志目录', bytes: storageData.logs ? storageData.logs.bytes : 0, files: storageData.logs ? storageData.logs.files : 0 },
          { label: '制品库 (CAS)', bytes: storageData.artifacts ? storageData.artifacts.bytes : 0, files: storageData.artifacts ? storageData.artifacts.files : 0 },
          { label: '构建缓存', bytes: storageData.cache ? storageData.cache.bytes : 0, files: storageData.cache ? storageData.cache.files : 0 },
          { label: 'SQLite 数据库', bytes: storageData.database ? storageData.database.bytes : 0, files: 1 },
        ]
        : []
      const maxAreaBytes = areaRows.reduce((best, r) => Math.max(best, r.bytes || 0), 1)
      const levelPill = (lvl) => {
        const key = DORA_LEVEL_LABELS[lvl] ? lvl : 'unknown'
        return h('span', { className: 'cicd-status is-' + (key === 'unknown' ? 'queued' : key) }, DORA_LEVEL_LABELS[key])
      }
      const fmtRate = (statsObj) => {
        if (!statsObj || statsObj.ok === false) return { text: '—', pct: 0, sub: (statsObj && statsObj.error) || '暂无样本' }
        const lookups = Number(statsObj.lookups || statsObj.total || 0)
        const hitsNum = Number(statsObj.hits || 0)
        if (lookups <= 0) return { text: '暂无样本', pct: 0, sub: '0 次查找' }
        const pct = Math.round((hitsNum / lookups) * 100)
        return { text: pct + '%', pct, sub: hitsNum + ' / ' + lookups + ' 次命中' }
      }
      const buildRate = fmtRate(buildCache)
      const toolRate = fmtRate(toolCache)
      return h('div', { className: 'cicd-insights' },
        h('div', { className: 'cicd-insights-head' },
          h('span', { className: 'cicd-col-title' }, '效能与健康 · ' + (project || '全部项目')),
          h('div', { className: 'cicd-col-head-actions' },
            h('div', { className: 'cicd-segmented', role: 'group', 'aria-label': '统计时间窗口' },
              INSIGHTS_DAYS.map((opt) => h('button', {
                key: opt,
                className: 'cicd-segmented-btn',
                type: 'button',
                'aria-pressed': days === opt,
                onClick: () => onDays(opt),
              }, '近 ' + opt + ' 天'))),
            h('button', { className: 'cicd-button', type: 'button', onClick: onRefresh, disabled: loading }, loading ? '刷新中…' : '刷新'))),
        diskInfo && diskInfo.low
          ? h('div', { className: 'cicd-disk-warn', role: 'alert' },
            '⚠ 工作目录磁盘可用空间不足（剩余 ' + formatBytes(diskInfo.free) + ' / 共 ' + formatBytes(diskInfo.total) + '），请尽快清理制品或日志以免发布失败。')
          : null,
        loading && !doraData ? h(LoadingState, { text: '正在计算效能与健康指标…', rows: 4 }) : null,
        state.status === 'error' ? h(ErrorState, { title: '读取效能数据失败', error: state.error, onRetry: onRefresh }) : null,
        doraData
          ? h('div', { className: 'cicd-kpi-grid' },
            h('div', { className: 'cicd-kpi-card' },
              h('div', { className: 'cicd-kpi-top' }, h('span', { className: 'cicd-kpi-label' }, '部署频率'), levelPill(levels.deploymentFrequency)),
              h('div', { className: 'cicd-kpi-value' }, freq.perDay != null ? freq.perDay + ' 次/天' : '0 次/天'),
              h('div', { className: 'cicd-kpi-sub' }, '窗口内成功 ' + (freq.deployments || 0) + ' 次 · 每周 ' + (freq.perWeek || 0) + ' 次')),
            h('div', { className: 'cicd-kpi-card' },
              h('div', { className: 'cicd-kpi-top' }, h('span', { className: 'cicd-kpi-label' }, '变更前置时间'), levelPill(levels.leadTime)),
              h('div', { className: 'cicd-kpi-value' }, lead.median != null ? lead.median + ' h' : '—'),
              h('div', { className: 'cicd-kpi-sub' }, lead.samples ? '中位数（' + lead.samples + ' 个提交样本）' : '暂无关联 Git 提交样本')),
            h('div', { className: 'cicd-kpi-card' },
              h('div', { className: 'cicd-kpi-top' }, h('span', { className: 'cicd-kpi-label' }, '变更失败率'), levelPill(levels.changeFailureRate)),
              h('div', { className: 'cicd-kpi-value' }, cfr != null ? cfr + '%' : '—'),
              h('div', { className: 'cicd-kpi-sub' }, '失败/取消 ' + (doraData.failures || 0) + ' 次 · 总计 ' + (doraData.total || 0) + ' 次')),
            h('div', { className: 'cicd-kpi-card' },
              h('div', { className: 'cicd-kpi-top' }, h('span', { className: 'cicd-kpi-label' }, '平均恢复时长 (MTTR)'), levelPill(levels.mttr)),
              h('div', { className: 'cicd-kpi-value' }, mttr.avg != null ? mttr.avg + ' h' : '—'),
              h('div', { className: 'cicd-kpi-sub' }, mttr.samples ? mttr.samples + ' 次故障恢复记录' : '窗口内无故障恢复样本')))
          : null,
        seriesRows.length > 0
          ? h('div', { className: 'cicd-card' },
            h('div', { className: 'cicd-card-head' },
              h('span', { className: 'cicd-card-title' }, '交付趋势（最近 ' + seriesRows.length + ' 天）'),
              h('span', { className: 'cicd-note' }, '绿 = 成功部署 · 红 = 失败/取消')),
            h('div', { className: 'cicd-spark', role: 'img', 'aria-label': '每日部署趋势柱状图' },
              seriesRows.map((row) => {
                const okNum = row.deployments || 0
                const failNum = (row.failures || 0) + (row.canceled || 0)
                const sum = okNum + failNum
                const okPct = sum > 0 ? Math.max(8, Math.round((okNum / maxDayTotal) * 100)) : 0
                const failPct = sum > 0 ? Math.max(8, Math.round((failNum / maxDayTotal) * 100)) : 0
                return h('div', {
                  key: row.date,
                  className: 'cicd-spark-col',
                  title: row.date + ' · 成功 ' + okNum + ' / 失败 ' + failNum,
                },
                failNum > 0 ? h('div', { className: 'cicd-spark-bar is-fail', style: { height: failPct + '%' } }) : null,
                okNum > 0 ? h('div', { className: 'cicd-spark-bar is-ok', style: { height: okPct + '%' } }) : null,
                sum === 0 ? h('div', { className: 'cicd-spark-bar is-idle' }) : null)
              })))
          : null,
        h('div', { className: 'cicd-insights-grid' },
          h('div', { className: 'cicd-card' },
            h('div', { className: 'cicd-card-head' },
              h('span', { className: 'cicd-card-title' }, '运行质量与瓶颈'),
              metricData && metricData.durationSec && metricData.durationSec.p50 != null
                ? h('span', { className: 'cicd-note cicd-num' }, 'P50 ' + metricData.durationSec.p50 + 's · P95 ' + (metricData.durationSec.p95 ?? '—') + 's · 峰值并发 ' + ((metricData.concurrency && metricData.concurrency.peak) || 0))
                : h('span', { className: 'cicd-note' }, '暂无运行样本')),
            stageRows.length > 0
              ? stageRows.map((st) => h('div', { key: st.stage, className: 'cicd-bar-row' },
                h('div', { className: 'cicd-bar-meta' },
                  h('span', null, st.stage + (st.failed ? '（失败 ' + st.failed + ' 次）' : '')),
                  h('span', null, Math.round((st.share || 0) * 100) + '% · ' + formatDuration(st.durationMs))),
                h('div', { className: 'cicd-bar-track' },
                  h('div', { className: 'cicd-bar-fill' + (st.failed ? ' is-warn' : ''), style: { width: Math.max(4, Math.round((st.share || 0) * 100)) + '%' } }))))
              : h('p', { className: 'cicd-note' }, '执行过真实运行后，这里会按阶段拆解耗时占比，帮助你一眼找到慢步骤。'),
            repeatedRows.length > 0
              ? h('p', { className: 'cicd-env-warn' }, '⚠ 检测到 ' + repeatedRows.length + ' 组同配置反复重跑（如 ' + repeatedRows[0].target + ' 重跑 ' + repeatedRows[0].runs + ' 次），流水线可能存在不稳定因素。')
              : null),
          h('div', { className: 'cicd-card' },
            h('div', { className: 'cicd-card-head' },
              h('span', { className: 'cicd-card-title' }, '缓存命中与存储占用'),
              diskInfo && diskInfo.ok
                ? h('span', { className: 'cicd-note cicd-num' }, '磁盘剩余 ' + formatBytes(diskInfo.free))
                : null),
            h('div', { className: 'cicd-bar-row' },
              h('div', { className: 'cicd-bar-meta' }, h('span', null, '构建缓存命中率'), h('span', null, buildRate.text + ' · ' + buildRate.sub)),
              h('div', { className: 'cicd-bar-track' }, h('div', { className: 'cicd-bar-fill is-ok', style: { width: buildRate.pct + '%' } }))),
            h('div', { className: 'cicd-bar-row' },
              h('div', { className: 'cicd-bar-meta' }, h('span', null, '工具链缓存命中率'), h('span', null, toolRate.text + ' · ' + toolRate.sub)),
              h('div', { className: 'cicd-bar-track' }, h('div', { className: 'cicd-bar-fill', style: { width: toolRate.pct + '%' } }))),
            buildCache && Array.isArray(buildCache.coldPrefixes) && buildCache.coldPrefixes.length > 0
              ? h('p', { className: 'cicd-env-warn' }, '⚠ 零命中冷前缀：' + buildCache.coldPrefixes.join('、') + '（检查缓存 key 是否混入了时间戳或随机值）')
              : null,
            areaRows.map((area) => h('div', { key: area.label, className: 'cicd-bar-row' },
              h('div', { className: 'cicd-bar-meta' },
                h('span', null, area.label),
                h('span', null, formatBytes(area.bytes) + (area.files ? ' · ' + area.files + ' 个文件' : ''))),
              h('div', { className: 'cicd-bar-track' },
                h('div', { className: 'cicd-bar-fill', style: { width: area.bytes > 0 ? Math.max(4, Math.round((area.bytes / maxAreaBytes) * 100)) + '%' : '0%' } })))))))
    }

    function CicdPage() {
      /**
       * v3.0-P0：视图/项目/选中运行三件事的初值全部从 hash 读，
       * 这样刷新、前进后退、别人发来的深链落在同一处状态上。
       */
      const routeHash = useHashRoute()
      const bootRoute = useRef(null)
      if (bootRoute.current === null) bootRoute.current = parseHash(routeHash)
      const [langPref, setLangPrefState] = useState(() => loadLangPref())
      const [hostLang, setHostLang] = useState(() => detectHostLang())
      const lang = getActiveLang(langPref, hostLang)
      activeLang = lang
      const setLangPref = useCallback((nextPref) => {
        const normalized = nextPref === 'zh' || nextPref === 'en' ? nextPref : 'auto'
        setLangPrefState(normalized)
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            if (normalized === 'auto') window.localStorage.removeItem(STORAGE_LANG_KEY)
            else window.localStorage.setItem(STORAGE_LANG_KEY, normalized)
          }
        } catch { /* ignore */ }
      }, [])

      useEffect(() => {
        if (typeof MutationObserver !== 'function' || typeof document === 'undefined' || !document.documentElement) return undefined
        const sync = () => setHostLang(detectHostLang())
        sync()
        const observer = new MutationObserver(sync)
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
        return () => observer.disconnect()
      }, [])

      const [projects, setProjects] = useState({ status: 'loading', items: [], workspaces: [], error: null })
      const [projectId, setProjectId] = useState(bootRoute.current.project || '')
      const [targets, setTargets] = useState({ status: 'idle', items: [], error: null })
      const [targetName, setTargetName] = useState(bootRoute.current.target || '')
      const [runs, setRuns] = useState({ status: 'idle', items: [], error: null })
      const [selectedRunId, setSelectedRunId] = useState(bootRoute.current.runId || '')
      const [log, setLog] = useState({ status: 'idle', lines: [], jobs: [], jobId: '', error: null })
      /**
       * v3.0-P1：日志当前看的是哪个 job 的分片（空串 = 合并时间线）。
       *
       * 单独用一个 state 而不是把它塞进 `log` 里：轮询每 2 秒重拉一次日志，
       * 若「看哪个 job」跟着响应走，用户在轮询间隙切换就会被拨回上一个值。
       */
      const [logJobId, setLogJobId] = useState('')
      /** /run 的返回里带 stage 树，留着给刚启动的这次运行显示明细。 */
      const [runDetail, setRunDetail] = useState(null)
      const [plan, setPlan] = useState(null)
      const [releases, setReleases] = useState({ status: 'idle', items: [], error: null })
      const [view, setView] = useState(bootRoute.current.view || 'run')
      const [action, setAction] = useState({ status: 'idle', message: '', error: null })
      const [busy, setBusy] = useState(false)
      const [armed, setArmed] = useState(false)
      const [rollbackId, setRollbackId] = useState('')
      const [cancelArmedId, setCancelArmedId] = useState('')
      /** 编辑器有未保存改动时切视图/切项目的轻量拦截条。 */
      const [dirtyGuard, setDirtyGuard] = useState(null)
      const [copiedLink, setCopiedLink] = useState(false)
      /** v0.5 生产护栏：Host 返回 409 PROD_CONFIRM_REQUIRED 时挂在这里，用户点确认后才带 confirm=prod 重发。 */
      const [prodGuard, setProdGuard] = useState(null)
      /** v3.0-P4-5：审计视图数据（哈希链；404 时置 unsupported，不当错误处理）。 */
      const [audit, setAudit] = useState({ status: 'idle', items: [], total: 0, stats: null, limit: AUDIT_DEFAULT_LIMIT, verify: null, verifying: false, error: null, unsupported: false })
      const [auditLimit, setAuditLimit] = useState(AUDIT_DEFAULT_LIMIT)
      /** 审计筛选条件（动作/操作人/结果）。镜像进 ref，重取时不必重建 loadAudit。 */
      const [auditFilters, setAuditFilters] = useState({ action: '', actor: '', result: '' })
      const auditFiltersRef = useRef({ action: '', actor: '', result: '' })
      /** v0.6 B：测试通知的内联结果（不弹窗）。 */
      const [notify, setNotify] = useState({ status: 'idle', message: '', failed: false })
      const [notifyArmed, setNotifyArmed] = useState(false)
      /** v2-M0：项目卡上的 git meta（{ [projectId]: { status, data | error } }）。 */
      const [projectMetas, setProjectMetas] = useState({})
      /** v2-M0：编辑器状态（source / dirty / status / error）。 */
      const [editor, setEditor] = useState({ status: 'idle', source: '', loaded: false, dirty: false, error: null })
      // v3.0-P6-1：右栏预览。与 editorValidate 分开：一个答「语法对不对」，一个答「会执行什么」。
      const [editorPreview, setEditorPreview] = useState(null)
      const [editorValidate, setEditorValidate] = useState(null)
      const [editorSave, setEditorSave] = useState(null)
      /** v2-M0：新建向导的提交结果。 */
      const [create, setCreate] = useState({ status: 'idle', error: null, result: null })
      // v3.0-P6-2：模板中心 —— 新建时选模板，或把现有 pipe.yml 另存为模板。
      const [templates, setTemplates] = useState({ status: 'idle', items: [], dir: '', error: null })
      const [templateSave, setTemplateSave] = useState({ status: 'idle', id: '', error: null })
      /** v2-M2：构建主机（runner）下拉。 */
      const [runners, setRunners] = useState({ status: 'idle', items: [], runnerInfo: null, error: null })
      const [runnerId, setRunnerId] = useState('')
      /** P1：审批视图数据。 */
      const [approvals, setApprovals] = useState({ status: 'idle', items: [], error: null })
      /** P1：RBAC 视图数据。 */
      const [rbac, setRbac] = useState({ status: 'idle', users: [], audit: [], error: null, verifyResult: null })
      /** P1：Secrets 视图数据。 */
      const [secrets, setSecrets] = useState({ status: 'idle', items: [], error: null, setResult: null })
      /** v3.0-P6-3：环境页数据（当前版本 / 实例 / 护栏）。 */
      const [environments, setEnvironments] = useState({ status: 'idle', items: [], invalid: [], error: null })
      const [locksState, setLocksState] = useState({ status: 'idle', items: [], error: null })
      const [triggersState, setTriggersState] = useState({ status: 'idle', data: null, error: null })
      const [insightsDays, setInsightsDays] = useState(30)
      const [insights, setInsights] = useState({ status: 'idle', dora: null, metrics: null, cache: null, storage: null, error: null })
      const [authState, setAuthState] = useState({ status: 'idle', data: null, error: null })
      const [v3Users, setV3Users] = useState({ status: 'idle', items: [], error: null })
      const [v3Tokens, setV3Tokens] = useState({ status: 'idle', items: [], minted: null, error: null })
      const [remoteCatalog, setRemoteCatalog] = useState({ status: 'idle', hosts: [], envs: [], groups: [], tags: [] })
      const [publicOrigin, setPublicOrigin] = useState(() => readPublicOrigin())
      const [infraTab, setInfraTab] = useState('runners')
      const [mintedJoinToken, setMintedJoinToken] = useState('')
      const [guideBannerDismissed, setGuideBannerDismissed] = useState(false)
      /** v3.0-P6-6：首次引导（四步现在算，不存状态）。 */
      const [guide, setGuide] = useState({ status: 'idle', steps: [], doneCount: 0, total: 4, complete: false, currentStep: '', error: null })
      /** P1：Runner 管理视图数据（复用 runners 状态）。 */
      /** v3.0-P6-5：命令面板展开状态（⌘K / Ctrl+K 切换）。 */
      const [palette, setPalette] = useState(false)

      /** 每类请求各自一个 controller：轮询时 runs 与 log 一起发，不能互相 abort。 */
      const aborters = useRef({})
      const armTimer = useRef(null)
      const rollbackTimer = useRef(null)
      const notifyTimer = useRef(null)
      const cancelArmTimer = useRef(null)
      const auditFilterTimer = useRef(null)
      const actionDismissTimer = useRef(null)
      const copyTimer = useRef(null)

      /** 同一个 slot 的新请求会掐掉上一笔，避免旧响应盖掉新状态。 */
      const freshSignal = useCallback((slot) => {
        const map = aborters.current
        const key = slot || 'misc'
        if (map[key]) {
          try { map[key].abort() } catch (error) { /* ignore */ }
        }
        const controller = new AbortController()
        map[key] = controller
        return controller.signal
      }, [])

      useEffect(() => () => {
        const map = aborters.current
        Object.keys(map).forEach((key) => {
          try { map[key].abort() } catch (error) { /* ignore */ }
        })
        if (armTimer.current) clearTimeout(armTimer.current)
        if (rollbackTimer.current) clearTimeout(rollbackTimer.current)
        if (notifyTimer.current) clearTimeout(notifyTimer.current)
        if (cancelArmTimer.current) clearTimeout(cancelArmTimer.current)
        if (auditFilterTimer.current) clearTimeout(auditFilterTimer.current)
        if (actionDismissTimer.current) clearTimeout(actionDismissTimer.current)
        if (copyTimer.current) clearTimeout(copyTimer.current)
      }, [])

      /** v2-M0：并行拉每个项目的 /project-meta，喂给项目卡（分支 · 提交 · tag · 是否脏）。 */
      const loadProjectMetas = useCallback(async (items) => {
        const list = Array.isArray(items) ? items : []
        await Promise.all(list.map(async (project) => {
          const id = project && project.id
          if (!id) return
          try {
            const payload = await callApi('project-meta', { project: id }, freshSignal('meta:' + id))
            setProjectMetas((prev) => ({ ...prev, [id]: { status: 'ready', data: payload } }))
          } catch (error) {
            if (error && error.name === 'AbortError') return
            setProjectMetas((prev) => ({ ...prev, [id]: { status: 'error', error } }))
          }
        }))
      }, [freshSignal])

      const loadProjects = useCallback(async () => {
        setProjects((current) => (current.status === 'ready' ? { ...current, status: 'loading', error: null } : { status: 'loading', items: [], workspaces: [], error: null }))
        try {
          const payload = await callApi('projects', {}, freshSignal('projects'))
          const items = Array.isArray(payload.projects) ? payload.projects : []
          const hostWs = Array.isArray(payload.workspaces) ? payload.workspaces : []
          const clientWs = collectClientWorkspaces()
          const wsMap = new Map()
          for (const wsObj of [...clientWs, ...hostWs]) {
            if (!wsObj || !wsObj.path) continue
            const norm = String(wsObj.path).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
            const prev = wsMap.get(norm)
            if (!prev) {
              wsMap.set(norm, { ...wsObj })
            } else {
              wsMap.set(norm, {
                ...prev,
                hasPipe: Boolean(prev.hasPipe || wsObj.hasPipe),
                isGit: Boolean(prev.isGit || wsObj.isGit),
                registered: Boolean(prev.registered || wsObj.registered),
                source: prev.source === 'dsh-client' || prev.source === 'dsh' ? prev.source : wsObj.source,
              })
            }
          }
          const mergedWs = Array.from(wsMap.values())
          setProjects({ status: 'ready', items, workspaces: mergedWs, error: null })
          setProjectId((current) => {
            if (current && items.some((project) => project.id === current)) return current
            // 记住上次选的项目；失效或没有记录时退到第一个有 pipe.yml 的项目。
            const stored = readStoredProject()
            if (stored && items.some((project) => project.id === stored)) return stored
            const usable = items.find((project) => projectHasPipe(project)) || items[0]
            return usable ? usable.id : ''
          })
          // v2-M0：项目列表就绪后并行拉 git meta，喂给项目卡。
          void loadProjectMetas(items)
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setProjects({ status: 'error', items: [], workspaces: [], error })
        }
      }, [freshSignal, loadProjectMetas])

      const loadTargets = useCallback(async (id) => {
        if (!id) {
          setTargets({ status: 'idle', items: [], error: null })
          setTargetName('')
          return
        }
        setTargets((current) => (current.status === 'ready' && current.items.length > 0 ? { ...current, status: 'loading', error: null } : { status: 'loading', items: [], error: null }))
        try {
          const payload = await callApi('targets', { project: id }, freshSignal('targets'))
          const items = Array.isArray(payload.targets) ? payload.targets : []
          setTargets({ status: 'ready', items, error: null })
          setTargetName((current) => (current && items.some((target) => target.name === current) ? current : (items[0] ? items[0].name : '')))
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setTargets({ status: 'error', items: [], error })
        }
      }, [freshSignal])

      const loadRuns = useCallback(async (id, quiet) => {
        if (!id) return
        if (!quiet) setRuns((prev) => ({ status: 'loading', items: prev.items, error: null }))
        try {
          const payload = await callApi('runs', { project: id, limit: RUN_LIMIT }, freshSignal('runs'))
          setRuns({ status: 'ready', items: Array.isArray(payload.runs) ? payload.runs : [], error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          if (!quiet) setRuns({ status: 'error', items: [], error })
        }
      }, [freshSignal])

      const loadLog = useCallback(async (runId, quiet, jobId) => {
        if (!runId) {
          setLog({ status: 'idle', lines: [], jobs: [], jobId: '', error: null })
          return
        }
        if (!quiet) setLog((prev) => ({ status: 'loading', lines: prev.lines, jobs: prev.jobs, jobId: jobId || '', error: null }))
        try {
          const payload = await callApi('log', { runId, tail: LOG_TAIL, jobId: jobId || '' }, freshSignal('log'))
          setLog({
            status: 'ready',
            lines: logLines(payload),
            // v3.0-P1：并行 job 各自有一份分片日志，主日志是交错时间线。
            // 这里把 Host 报告的分片清单留着，日志区据此给出「只看某个 job」的下拉。
            jobs: Array.isArray(payload.jobs) ? payload.jobs : [],
            jobId: payload.jobId || '',
            error: null,
          })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          if (!quiet) {
            // 保留上一次的分片清单：读单个 job 失败时下拉不能消失，否则用户回不到「全部 job」。
            setLog((prev) => ({
              status: 'error',
              lines: [],
              jobs: Array.isArray(prev.jobs) ? prev.jobs : [],
              jobId: jobId || '',
              error,
            }))
          }
        }
      }, [freshSignal])

      const loadReleases = useCallback(async (target) => {
        if (!target) {
          setReleases({ status: 'idle', items: [], error: null })
          return
        }
        setReleases((current) => (current.status === 'ready' && current.items.length > 0 ? { ...current, status: 'loading', error: null } : { status: 'loading', items: [], error: null }))
        try {
          const payload = await callApi('releases', { target, limit: 50 }, freshSignal('releases'))
          setReleases({ status: 'ready', items: Array.isArray(payload.releases) ? payload.releases : [], error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setReleases({ status: 'error', items: [], error })
        }
      }, [freshSignal])

      /**
       * v3.0-P4-5：审计页读哈希链本身（/audit），不是旧的 /operations 时间线。
       *
       * 不要求先选项目：链是全局的（被拒的登录、吊销 token 都不属于任何项目），
       * 以前这里「没选项目就什么都不拉」，页面于是只剩一句「没有符合条件的记录」。
       */
      const loadAudit = useCallback(async (limit) => {
        setAudit((prev) => ({ ...prev, status: 'loading', error: null, unsupported: false }))
        try {
          // 后端 /audit 用 `name` 过滤事件动作名（`action` 是路由动作 verify），且审计链为全局视野。
          const payload = await callApi('audit', {
            limit: limit || AUDIT_DEFAULT_LIMIT,
            actor: auditFiltersRef.current.actor || '',
            name: auditFiltersRef.current.action || '',
            result: auditFiltersRef.current.result || '',
          }, freshSignal('audit'))
          setAudit({
            status: 'ready',
            items: Array.isArray(payload.events) ? payload.events : [],
            total: Number(payload.total || 0),
            stats: payload.stats || null,
            limit: limit || AUDIT_DEFAULT_LIMIT,
            verify: null,
            unsupported: false,
            error: null,
          })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          if (error && (error.status === 404 || error.code === 'NOT_FOUND')) {
            setAudit((prev) => ({ ...prev, status: 'ready', items: [], unsupported: true, error: null }))
            return
          }
          setAudit((prev) => ({ ...prev, status: 'error', error, unsupported: false }))
        }
      }, [freshSignal])

      /**
       * 逐条重算哈希链。Host 的 /audit?action=verify 断链时返回 ok:false（错误体里夹带 brokenSeq 等字段），
       * callApi 会把这种响应当失败抛掉、细节全丢，所以这里直接读原始 JSON：
       * 「断在第几条、期望值/实际值」正是这个按钮唯一要回答的事。
       */
      const runAuditVerify = useCallback(async () => {
        setAudit((prev) => ({ ...prev, verifying: true, verify: null }))
        try {
          // 后端 /audit 对 limit 的校验上限为 500，action=verify 时后端内部会自动提升到 >=1000。
          const response = await fetch(API_BASE + '/audit' + buildQuery({ action: 'verify' }), {
            method: 'GET',
            headers: REQUEST_HEADERS,
            signal: freshSignal('audit-verify'),
          })
          let payload = null
          try {
            payload = await response.json()
          } catch (error) {
            payload = null
          }
          if (!payload || typeof payload !== 'object') {
            setAudit((prev) => ({ ...prev, verifying: false, verify: { status: 'error', error: ApiError('Host 返回了无法解析的响应（HTTP ' + response.status + '）', 'BAD_RESPONSE', { status: response.status }) } }))
            return
          }
          if (payload.ok === true) {
            setAudit((prev) => ({ ...prev, verifying: false, verify: { status: 'ok', count: Number(payload.count || 0), tail: payload.tail || '' } }))
            return
          }
          if (payload.brokenSeq !== undefined && payload.brokenSeq !== null) {
            setAudit((prev) => ({
              ...prev,
              verifying: false,
              verify: {
                status: 'broken',
                count: Number(payload.count || 0),
                brokenSeq: payload.brokenSeq,
                kind: payload.kind || '',
                expected: payload.expected || '',
                actual: payload.actual || '',
              },
            }))
            return
          }
          setAudit((prev) => ({ ...prev, verifying: false, verify: { status: 'error', error: ApiError(payload.error || 'Host 拒绝了这次校验', payload.code, { status: response.status }) } }))
        } catch (error) {
          if (error && error.name === 'AbortError') return
          const wrapped = error && error.name === 'ApiError'
            ? error
            : ApiError('请求 Host 失败：' + ((error && error.message) || '网络错误'), 'NETWORK')
          setAudit((prev) => ({ ...prev, verifying: false, verify: { status: 'error', error: wrapped } }))
        }
      }, [freshSignal])

      /**
       * 导出 CSV 在浏览器里拼（不带 token/密文），列与表一致再多给 hash / prevHash：
       * 审计证据的用处就是拿出去和别处对账，导出的东西必须能自证。
       */
      const exportAuditCsv = useCallback(() => {
        const rows = Array.isArray(audit.items) ? audit.items : []
        if (rows.length === 0) return
        const cell = (value) => {
          const text = value === undefined || value === null ? '' : String(value)
          return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
        }
        const header = ['seq', '时间', '动作', '操作人', '结果', '对象', '项目', '原因', 'hash', 'prevHash']
        const lines = [header.join(',')].concat(rows.map((row) => [
          row.seq,
          formatTime(row.ts),
          row.action,
          row.actorId,
          AUDIT_RESULT_LABELS[row.result] || row.result,
          [row.resourceType, row.resourceId].filter(Boolean).join(' '),
          row.projectId,
          row.reason,
          row.hash,
          row.prevHash,
        ].map(cell).join(',')))
        try {
          const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = url
          link.download = 'cicd-audit.csv'
          document.body.appendChild(link)
          link.click()
          document.body.removeChild(link)
          setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (error) {
          setAction({ status: 'error', message: '导出失败，请改用「刷新」后重试', error: null })
        }
      }, [audit.items])

      /** v2-M2：构建主机（runner）列表。Host 没有 /runners 时按「未升级」处理，UI 仍可选本机。 */
      const loadRunners = useCallback(async () => {
        setRunners((prev) => ({ status: 'loading', items: prev.items, runnerInfo: prev.runnerInfo || null, error: null }))
        try {
          const payload = await callApi('runners', {}, freshSignal('runners'))
          const items = Array.isArray(payload.runners) ? payload.runners : []
          setRunners({ status: 'ready', items, runnerInfo: payload.runnerInfo || null, error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          if (error && (error.status === 404 || error.code === 'NOT_FOUND')) {
            setRunners({ status: 'idle', items: [], runnerInfo: null, error: null, unsupported: true })
            return
          }
          setRunners({ status: 'error', items: [], runnerInfo: null, error })
        }
      }, [freshSignal])

      /** 吊销远端构建主机（二次确认后调用）。 */
      const revokeRunner = useCallback(async (id) => {
        if (!id) return
        setBusy(true)
        try {
          await callApi('runners', { action: 'revoke', runnerId: id, confirm: 1 }, freshSignal('runner-revoke'))
          if (runnerId === id) setRunnerId('')
          setAction({ status: 'done', message: '已吊销构建主机 ' + id + '。', error: null })
          void loadRunners()
        } catch (error) {
          if (error && error.name !== 'AbortError') {
            setRunners((prev) => ({ ...prev, error }))
          }
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadRunners, runnerId])

      useEffect(() => { void loadProjects() }, [loadProjects])
      useEffect(() => { void loadTargets(projectId) }, [projectId, loadTargets])
      useEffect(() => { void loadRuns(projectId, false) }, [projectId, loadRuns])
      // v2-M2：构建主机下拉，进页面拉一次；失败（404）时 UI 退回本机执行。
      useEffect(() => { void loadRunners() }, [loadRunners])
      // 右列 Releases 常驻，切目标或切项目都要重新拉这一份。
      useEffect(() => {
        if (targetName) void loadReleases(targetName)
      }, [targetName, projectId, loadReleases])

      // v0.6 C：进审计视图或改条数时拉一次 /audit（哈希链；原先误连旧的 /operations）。
      useEffect(() => {
        if (view !== 'audit') return
        void loadAudit(auditLimit)
      }, [view, auditLimit, loadAudit])

      // 选中项：列表变化时保持选中。
      // v3.0-P0：这里**不再**在「选中的运行不在最近列表里」时回落到第一条 ——
      /**
       * 切运行：同时把「看哪个 job 的日志」清掉。
       *
       * 不清的话，从 A 的 `unit[java=17]` 切到 B 会带着一个 B 里不存在的 jobId 去请求日志，
       * Host 只能回 404，用户看到的是「切过去就没日志了」。
       */
      const selectRun = useCallback((runId) => {
        setSelectedRunId(runId || '')
        setLogJobId('')
        // 换运行等于换日志：旧的命中行号在新日志里指向别的内容，留着只会误导。
        setPendingLine('')
      }, [])


      // 深链 `#/projects/p/runs/<id>` 打开的就是那一次运行，偷偷换成别的正是「刷新丢视图」的老毛病；
      // 列表还没就绪时更不能回落，否则深链会在首帧被清掉。
      useEffect(() => {
        if (selectedRunId) return
        const first = runs.items[0]
        if (first) setSelectedRunId(first.id)
      }, [runs.items, selectedRunId])

      useEffect(() => {
        void loadLog(selectedRunId, false, logJobId)
      }, [selectedRunId, logJobId, loadLog])

      const selectedRun = runs.items.find((run) => run.id === selectedRunId) || null
      const selectedRunActive = Boolean(selectedRun && (selectedRun.status === 'running' || selectedRun.status === 'queued'))
      const isRunning = runs.items.some((run) => run.status === 'running' || run.status === 'queued')
      const logLiveRef = useRef(false)
      logLiveRef.current = Boolean(log.live)

      // 运行中且查看合并日志时优先走 /log-ws 实时推流，断线自动退回轮询。
      useEffect(() => {
        if (view !== 'run' || !selectedRunId || !selectedRunActive || logJobId) return undefined
        if (typeof WebSocket !== 'function' || typeof window === 'undefined' || !window.location) return undefined
        let closed = false
        let socket = null
        try {
          const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
          const wsUrl = proto + '//' + window.location.host + API_BASE + '/log-ws?runId=' + encodeURIComponent(selectedRunId)
          socket = new WebSocket(wsUrl)
          socket.onopen = () => {
            if (!closed) setLog((prev) => ({ ...prev, live: true }))
          }
          socket.onmessage = (event) => {
            if (closed) return
            let frame = null
            try { frame = JSON.parse(String(event && event.data ? event.data : '')) } catch (error) { frame = null }
            if (!frame || typeof frame !== 'object') return
            if (frame.type === 'snapshot' && Array.isArray(frame.lines)) {
              const nextLines = frame.lines.map((item) => (typeof item === 'string' ? item : String((item && item.line) || '')))
              setLog((prev) => ({ ...prev, status: 'ready', lines: nextLines, live: true, error: null }))
            } else if (frame.type === 'line') {
              const text = typeof frame.line === 'string' ? frame.line : String(frame.text || '')
              setLog((prev) => ({ ...prev, status: 'ready', lines: prev.lines.concat(text), live: true, error: null }))
            } else if (frame.type === 'end') {
              setLog((prev) => ({ ...prev, live: false }))
              if (projectId) void loadRuns(projectId, true)
            }
          }
          socket.onclose = () => {
            if (!closed) setLog((prev) => (prev.live ? { ...prev, live: false } : prev))
          }
          socket.onerror = () => {
            if (!closed) setLog((prev) => (prev.live ? { ...prev, live: false } : prev))
          }
        } catch (error) {
          // 宿主环境不支持 WS 时静默退回轮询。
        }
        return () => {
          closed = true
          if (socket) {
            try { socket.close() } catch (error) { /* ignore */ }
          }
          setLog((prev) => (prev.live ? { ...prev, live: false } : prev))
        }
      }, [view, selectedRunId, selectedRunActive, logJobId, projectId, loadRuns])

      // 只有存在未结束的运行才轮询；WS 推流断开或看单 job 分片时自动退回轮询日志，永不冻结。
      useEffect(() => {
        if (view !== 'run' || !projectId || !isRunning) return undefined
        const timer = setInterval(() => {
          if (typeof document !== 'undefined' && document.hidden) return
          void loadRuns(projectId, true)
          if (selectedRunId && (!logLiveRef.current || logJobId)) void loadLog(selectedRunId, true, logJobId)
        }, POLL_MS)
        const onVisible = () => {
          if (typeof document !== 'undefined' && document.hidden) return
          void loadRuns(projectId, true)
          if (selectedRunId) void loadLog(selectedRunId, true, logJobId)
        }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [view, projectId, isRunning, selectedRunId, selectedRunActive, logJobId, loadRuns, loadLog])

      // 监听 dsh-agent-pack SSE 变更事件：Agent 通过 MCP 变更流水线/运行/令牌时，面板实时无感刷新。
      useEffect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
        let timer = null
        const onPackChange = (ev) => {
          const detail = ev && ev.detail ? ev.detail : null
          if (!detail || (detail.pluginId && detail.pluginId !== 'cicd')) return
          if (timer) clearTimeout(timer)
          timer = setTimeout(() => {
            timer = null
            void loadProjects()
            if (projectId) void loadRuns(projectId, true)
            void loadRunners()
          }, 150)
        }
        window.addEventListener('dsh-agent-pack:change', onPackChange)
        return () => {
          if (timer) clearTimeout(timer)
          window.removeEventListener('dsh-agent-pack:change', onPackChange)
        }
      }, [loadProjects, loadRuns, loadRunners, projectId])

      const clearArmed = useCallback(() => {
        if (armTimer.current) {
          clearTimeout(armTimer.current)
          armTimer.current = null
        }
        setArmed(false)
      }, [])

      const clearRollback = useCallback(() => {
        if (rollbackTimer.current) {
          clearTimeout(rollbackTimer.current)
          rollbackTimer.current = null
        }
        setRollbackId('')
      }, [])

      const clearCancelArmed = useCallback(() => {
        if (cancelArmTimer.current) {
          clearTimeout(cancelArmTimer.current)
          cancelArmTimer.current = null
        }
        setCancelArmedId('')
      }, [])

      const cancelRun = useCallback(async (runId) => {
        if (!runId) return
        setBusy(true)
        setAction({ status: 'running', message: '正在取消运行 ' + shortId(runId, 16) + '…', error: null })
        try {
          await callApi('cancel', { runId, confirm: 1 }, freshSignal('cancel'))
          setAction({ status: 'done', message: '已发送取消指令：' + shortId(runId, 16) + '。', error: null })
          if (projectId) await loadRuns(projectId, true)
        } catch (error) {
          if (error && error.name !== 'AbortError') {
            setAction({ status: 'error', message: '', error, retry: () => void cancelRun(runId) })
          }
        } finally {
          setBusy(false)
        }
      }, [freshSignal, projectId, loadRuns])

      const requestCancelRun = useCallback((runId) => {
        if (cancelArmedId !== runId) {
          setCancelArmedId(runId)
          if (cancelArmTimer.current) clearTimeout(cancelArmTimer.current)
          cancelArmTimer.current = setTimeout(() => {
            cancelArmTimer.current = null
            setCancelArmedId('')
          }, ROLLBACK_CONFIRM_MS)
          return
        }
        clearCancelArmed()
        void cancelRun(runId)
      }, [cancelArmedId, clearCancelArmed, cancelRun])

      const runPlan = useCallback(async () => {
        if (!projectId || !targetName) return
        setPlan({ status: 'loading', data: null, error: null, target: targetName })
        try {
          const payload = await callApi('plan', { project: projectId, target: targetName }, freshSignal('plan'))
          setPlan({ status: 'ready', data: planOf(payload), error: null, target: targetName })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setPlan({ status: 'error', data: null, error, target: targetName })
        }
      }, [projectId, targetName, freshSignal])

      const startRun = useCallback(async (dryRun, confirmProd = false, stageId = '') => {
        if (!projectId || !targetName) return
        setBusy(true)
        setProdGuard(null)
        setAction({
          status: 'running',
          message: dryRun
            ? (stageId ? '正在干跑阶段 ' + stageId + '…' : '正在启动干跑…')
            : confirmProd ? '正在发布到生产…' : '正在启动运行…',
          error: null,
        })
        try {
          const params = { project: projectId, target: targetName, confirm: confirmProd ? 'prod' : 1, dryRun: dryRun ? 1 : 0 }
          if (runnerId) params.runner = runnerId
          if (stageId) params.stage = stageId
          const payload = await callApi('run', params, freshSignal('run'))
          const run = runOfPayload(payload)
          if (dryRun) {
            const dryPlan = planOf(payload)
            if (dryPlan) setPlan({ status: 'ready', data: dryPlan, error: null, target: targetName })
            const stageCount = dryPlan && Array.isArray(dryPlan.stages) ? dryPlan.stages.length : 0
            setAction({
              status: 'done',
              message: (stageId ? '阶段 ' + stageId + ' 干跑完成：' : '干跑完成：') + '共 ' + stageCount + ' 个阶段已展开至左侧计划区（未执行真实命令）。',
              error: null,
            })
          } else {
            setAction({
              status: 'done',
              message: '运行' + (run && run.id ? '已记录：' + shortId(run.id, 20) + '（' + (STATUS_LABELS[run.status] || run.status || '排队中') + '）' : '请求已提交') + '。',
              error: null,
            })
          }
          if (run && run.id) {
            setRunDetail({
              id: run.id,
              stages: Array.isArray(run.stages) ? run.stages : [],
              canary: run.canary || null,
              // v3.0-P1：v2 的 pipe 才有 job 图（v1 是 null），保留下来给时间线分层。
              jobs: run.jobs || null,
            })
            setSelectedRunId(run.id)
            // 新的一次运行从头看合并时间线：上一条运行选的 job 在这里根本不存在。
            setLogJobId('')
          }
          await loadRuns(projectId, true)
          if (run && run.id) await loadLog(run.id, false, '')
        } catch (error) {
          if (error && error.name === 'AbortError') return
          // 生产护栏：Host 拒绝并要求二次确认时把受影响主机摆出来，等用户点「确认发布到生产」。
          if (error && error.code === 'PROD_CONFIRM_REQUIRED') {
            setProdGuard({ kind: 'run', dryRun, hosts: Array.isArray(error.hosts) ? error.hosts : [], error })
            setAction({ status: 'error', message: '', error, retry: null })
            return
          }
          setAction({ status: 'error', message: '', error, retry: () => void startRun(dryRun, confirmProd) })
        } finally {
          setBusy(false)
        }
      }, [projectId, targetName, runnerId, freshSignal, loadRuns, loadLog])

      const requestRun = useCallback(() => {
        if (armed) {
          clearArmed()
          void startRun(false)
          return
        }
        setArmed(true)
        if (armTimer.current) clearTimeout(armTimer.current)
        armTimer.current = setTimeout(() => {
          armTimer.current = null
          setArmed(false)
        }, CONFIRM_MS)
      }, [armed, clearArmed, startRun])

      /** 真正执行回滚（确认已在 requestRollback 里做过）。 */
      const rollbackTo = useCallback(async (release, confirmProd = false) => {
        if (!targetName) return
        setBusy(true)
        setProdGuard(null)
        setAction({ status: 'running', message: '正在回滚到 ' + release.id + '…', error: null })
        try {
          // 回滚也是写路由：目标展开后含生产主机时同样只认 confirm=prod。
          const payload = await callApi('rollback', {
            target: targetName,
            releaseId: release.id,
            confirm: confirmProd ? 'prod' : 1,
          }, freshSignal('rollback'))
          const released = payload.released || payload
          const where = released && (released.host || released.target) ? '（' + [released.target, released.host].filter(Boolean).join(' · ') + '）' : ''
          setAction({ status: 'done', message: '已回滚到 ' + ((released && (released.releaseId || released.id || released.commit)) || release.id) + where + '。', error: null })
          await loadReleases(targetName)
        } catch (error) {
          if (error && error.name === 'AbortError') return
          if (error && error.code === 'PROD_CONFIRM_REQUIRED') {
            setProdGuard({ kind: 'rollback', release, hosts: Array.isArray(error.hosts) ? error.hosts : [], error })
            setAction({ status: 'error', message: '', error, retry: null })
            return
          }
          setAction({ status: 'error', message: '', error, retry: () => void rollbackTo(release, confirmProd) })
        } finally {
          setBusy(false)
        }
      }, [targetName, freshSignal, loadReleases])

      const requestRollback = useCallback((release) => {
        if (rollbackId !== release.id) {
          setRollbackId(release.id)
          if (rollbackTimer.current) clearTimeout(rollbackTimer.current)
          rollbackTimer.current = setTimeout(() => {
            rollbackTimer.current = null
            setRollbackId('')
          }, ROLLBACK_CONFIRM_MS)
          return
        }
        clearRollback()
        void rollbackTo(release)
      }, [rollbackId, clearRollback, rollbackTo])

      /** P1：审批视图数据加载。 */
      const loadApprovals = useCallback(async () => {
        setApprovals((prev) => ({ status: 'loading', items: prev.items, error: null }))
        try {
          const payload = await callApi('approvals', { project: projectId || '' }, freshSignal('approvals'))
          const items = Array.isArray(payload.approvals) ? payload.approvals : []
          setApprovals({ status: 'ready', items, error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setApprovals({ status: 'error', items: [], error })
        }
      }, [freshSignal, projectId])

      /** P1：审批操作（approve/reject）。 */
      const resolveApproval = useCallback(async (item, decision) => {
        const approvalId = typeof item === 'object' && item ? (item.id || item.approvalId || '') : ''
        const targetRunId = typeof item === 'object' && item ? (item.runId || '') : String(item || '')
        setBusy(true)
        try {
          await callApi('approve', { approvalId, runId: targetRunId, decision, confirm: 1 }, freshSignal('approve'))
          setAction({ status: 'done', message: (decision === 'approve' ? '已通过审批：' : '已拒绝审批：') + shortId(targetRunId || approvalId, 16), error: null })
          void loadApprovals()
        } catch (error) {
          if (error && error.name !== 'AbortError') {
            setApprovals((prev) => ({ ...prev, error }))
          }
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadApprovals])

      /** P1：RBAC 视图数据加载。 */
      const loadRbac = useCallback(async () => {
        setRbac((prev) => ({ status: 'loading', users: prev.users, audit: prev.audit, error: null, verifyResult: null }))
        try {
          const payload = await callApi('rbac', {}, freshSignal('rbac'))
          setRbac({
            status: 'ready',
            users: Array.isArray(payload.users) ? payload.users : [],
            audit: Array.isArray(payload.audit) ? payload.audit : [],
            error: null,
            verifyResult: null,
          })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setRbac({ status: 'error', users: [], audit: [], error, verifyResult: null })
        }
      }, [freshSignal])

      /** P1：RBAC 吊销用户。 */
      const revokeRbacUser = useCallback(async (user) => {
        try {
          await callApi('rbac', { user, action: 'revoke', confirm: 1 }, freshSignal('rbac-revoke'))
          void loadRbac()
        } catch (error) {
          if (error && error.name !== 'AbortError') {
            setRbac((prev) => ({ ...prev, error }))
          }
        }
      }, [callApi, freshSignal, loadRbac])

      /** P1：RBAC 校验 token。 */
      const verifyRbacToken = useCallback(async (token) => {
        setRbac((prev) => ({ ...prev, verifyResult: { status: 'loading', message: '', error: null } }))
        try {
          const payload = await callApi('rbac', { token, action: 'verify' }, freshSignal('rbac-verify'))
          setRbac((prev) => ({ ...prev, verifyResult: { status: 'ready', message: payload.user ? `${payload.user}（${payload.role}）` : 'token 无效', error: null } }))
        } catch (error) {
          if (error && error.name !== 'AbortError') {
            setRbac((prev) => ({ ...prev, verifyResult: { status: 'error', message: error.message || '校验失败', error } }))
          }
        }
      }, [callApi, freshSignal])

      const loadEnvironments = useCallback(async (project) => {
        setEnvironments((prev) => (prev.status === 'ready' ? { ...prev, status: 'loading', error: null } : { status: 'loading', items: prev.items || [], invalid: prev.invalid || [], error: null }))
        try {
          const payload = await callApi('environments', { project: project || '' }, freshSignal('environments'))
          setEnvironments({
            status: 'ready',
            items: Array.isArray(payload.environments) ? payload.environments : [],
            invalid: Array.isArray(payload.invalid) ? payload.invalid : [],
            error: null,
          })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setEnvironments({ status: 'error', items: [], invalid: [], error })
        }
      }, [freshSignal])

      const loadLocks = useCallback(async () => {
        setLocksState((prev) => ({ ...prev, status: 'loading', error: null }))
        try {
          const payload = await callApi('locks', {}, freshSignal('locks'))
          setLocksState({ status: 'ready', items: Array.isArray(payload.locks) ? payload.locks : [], error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setLocksState({ status: 'error', items: [], error })
        }
      }, [freshSignal])

      const forceReleaseLock = useCallback(async (targetKey) => {
        if (!targetKey) return
        setBusy(true)
        try {
          await callApi('locks', { action: 'release', target: targetKey, confirm: 1, reason: 'ui_force_release' }, freshSignal('lock-release'))
          setAction({ status: 'done', message: '已强制释放部署锁：' + targetKey, error: null })
          void loadLocks()
        } catch (error) {
          if (error && error.name !== 'AbortError') setAction({ status: 'error', message: '', error })
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadLocks])

      const resetOrphanLocks = useCallback(async () => {
        setBusy(true)
        try {
          const payload = await callApi('locks', { action: 'reset', confirm: 1, reason: 'ui_orphan_reset' }, freshSignal('lock-reset'))
          const count = Array.isArray(payload.cleared) ? payload.cleared.length : 0
          setAction({ status: 'done', message: '已清理 ' + count + ' 把孤儿部署锁。', error: null })
          void loadLocks()
        } catch (error) {
          if (error && error.name !== 'AbortError') setAction({ status: 'error', message: '', error })
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadLocks])

      const promoteToEnv = useCallback(async (toEnv, fromEnv, digestVal) => {
        if (!projectId || !toEnv || !fromEnv || !digestVal) return
        setBusy(true)
        try {
          await callApi('promotions', { action: 'promote', project: projectId, fromEnv, toEnv, digest: digestVal, confirm: 1 }, freshSignal('promote'))
          setAction({ status: 'done', message: '已将 ' + fromEnv + ' 的摘要 ' + digestVal.replace(/^sha256:/, '').slice(0, 12) + ' 晋级至 ' + toEnv + '。', error: null })
          void loadEnvironments(projectId)
        } catch (error) {
          if (error && error.name !== 'AbortError') setAction({ status: 'error', message: '', error })
        } finally {
          setBusy(false)
        }
      }, [projectId, freshSignal, loadEnvironments])

      const loadTriggers = useCallback(async (proj) => {
        if (!proj) { setTriggersState({ status: 'idle', data: null, error: null }); return }
        try {
          const payload = await callApi('triggers', { project: proj }, freshSignal('triggers'))
          setTriggersState({ status: 'ready', data: payload, error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setTriggersState({ status: 'error', data: null, error })
        }
      }, [freshSignal])

      const loadInsights = useCallback(async (proj, windowDays) => {
        const win = Number(windowDays) || 30
        setInsights((prev) => ({ ...prev, status: 'loading', error: null }))
        try {
          const [doraRes, metricsRes, cacheRes, storageRes] = await Promise.all([
            callApi('dora', { project: proj || '', days: win }, freshSignal('dora')),
            callApi('metrics', { project: proj || '', days: win }, freshSignal('metrics')),
            callApi('cache-stats', { project: proj || '', days: win }, freshSignal('cache-stats')).catch(() => null),
            callApi('storage', {}, freshSignal('storage')).catch(() => null),
          ])
          setInsights({ status: 'ready', dora: doraRes, metrics: metricsRes, cache: cacheRes, storage: storageRes, error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setInsights((prev) => ({ ...prev, status: 'error', error }))
        }
      }, [freshSignal])

      const loadV3Users = useCallback(async () => {
        setV3Users((prev) => ({ ...prev, status: 'loading', error: null }))
        try {
          const payload = await callApi('users', { action: 'list' }, freshSignal('v3-users'))
          setV3Users({ status: 'ready', items: Array.isArray(payload.users) ? payload.users : [], error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setV3Users((prev) => ({ ...prev, status: 'error', error }))
        }
      }, [freshSignal])

      const createV3Member = useCallback(async (memberSpec) => {
        setBusy(true)
        try {
          await callApi('users', {
            action: 'create',
            email: memberSpec.email,
            password: memberSpec.password,
            displayName: memberSpec.displayName || memberSpec.email.split('@')[0],
            project: memberSpec.project || '*',
            role: memberSpec.role || 'operator',
            confirm: 1,
          }, freshSignal('v3-user-create'))
          setAction({ status: 'done', message: '已添加成员 ' + memberSpec.email + '（' + (memberSpec.project || '*') + ' · ' + (memberSpec.role || 'operator') + '）。', error: null })
          void loadV3Users()
          return true
        } catch (error) {
          if (error && error.name !== 'AbortError') setV3Users((prev) => ({ ...prev, error }))
          return false
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadV3Users])

      const setV3MemberRole = useCallback(async (uid, projScope, roleName) => {
        if (!uid || !roleName) return
        setBusy(true)
        try {
          await callApi('users', {
            action: 'set-role',
            id: uid,
            project: projScope || '*',
            role: roleName,
            confirm: 1,
          }, freshSignal('v3-user-role'))
          setAction({ status: 'done', message: '已更新角色为 ' + (projScope || '*') + ' · ' + roleName + '。', error: null })
          void loadV3Users()
        } catch (error) {
          if (error && error.name !== 'AbortError') setV3Users((prev) => ({ ...prev, error }))
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadV3Users])

      const removeV3MemberRole = useCallback(async (uid, projScope) => {
        if (!uid) return
        setBusy(true)
        try {
          await callApi('users', {
            action: 'remove-role',
            id: uid,
            project: projScope || '*',
            confirm: 1,
          }, freshSignal('v3-user-role-rm'))
          setAction({ status: 'done', message: '已移除 ' + (projScope || '*') + ' 的项目角色。', error: null })
          void loadV3Users()
        } catch (error) {
          if (error && error.name !== 'AbortError') setV3Users((prev) => ({ ...prev, error }))
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadV3Users])

      const loadRemoteCatalog = useCallback(async () => {
        try {
          const [hostsResp, groupsResp] = await Promise.all([
            fetch('/api/plugins/remote/hosts', { headers: { accept: 'application/json' }, signal: freshSignal('remote-hosts') }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
            fetch('/api/plugins/remote/groups', { headers: { accept: 'application/json' }, signal: freshSignal('remote-groups') }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          ])
          if (!hostsResp && !groupsResp) {
            setRemoteCatalog({ status: 'unavailable', hosts: [], envs: [], groups: [], tags: [] })
            return
          }
          setRemoteCatalog({
            status: 'ready',
            hosts: hostsResp && Array.isArray(hostsResp.hosts) ? hostsResp.hosts.filter((hItem) => hItem && !hItem.disabled && (!hItem.protocol || hItem.protocol === 'ssh')) : [],
            envs: groupsResp && Array.isArray(groupsResp.envs) ? groupsResp.envs : [],
            groups: groupsResp && Array.isArray(groupsResp.groups) ? groupsResp.groups : [],
            tags: groupsResp && Array.isArray(groupsResp.tags) ? groupsResp.tags : [],
          })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setRemoteCatalog({ status: 'unavailable', hosts: [], envs: [], groups: [], tags: [] })
        }
      }, [freshSignal])

      const handleOpenRemote = useCallback(() => {
        if (!openRemotePanel()) {
          setAction({ status: 'error', message: '未找到「远程主机」面板：请在宿主启用 @hongmaple0820/dsh-remote 插件后重试。', error: null })
        }
      }, [])

      const updatePublicOrigin = useCallback((nextUrl) => {
        setPublicOrigin(nextUrl)
        writePublicOrigin(nextUrl)
      }, [])

      const rotateJoinToken = useCallback(async () => {
        setBusy(true)
        try {
          const payload = await callApi('runners', { action: 'rotate-join-token', confirm: 1 }, freshSignal('runner-join-rotate'))
          if (payload && payload.joinToken) setMintedJoinToken(payload.joinToken)
          setAction({ status: 'done', message: '已生成构建主机接入令牌并即时生效，无需重启。', error: null })
          void loadRunners()
        } catch (error) {
          if (error && error.name !== 'AbortError') setRunners((prev) => ({ ...prev, error }))
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadRunners])

      const resetJoinToken = useCallback(async () => {
        setBusy(true)
        try {
          await callApi('runners', { action: 'reset-join-token', confirm: 1 }, freshSignal('runner-join-reset'))
          setMintedJoinToken('')
          setAction({ status: 'done', message: '已恢复配置基线接入令牌，无需重启。', error: null })
          void loadRunners()
        } catch (error) {
          if (error && error.name !== 'AbortError') setRunners((prev) => ({ ...prev, error }))
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadRunners])

      const removeProject = useCallback(async (rmId) => {
        if (!rmId) return
        setBusy(true)
        try {
          await callApi('projects', { action: 'remove', project: rmId, confirm: 1 }, freshSignal('project-remove'))
          setAction({ status: 'done', message: '已将项目 ' + rmId + ' 从流水线列表移出（本地源码文件未受影响）。', error: null })
          if (projectId === rmId) {
            setProjectId('')
            setTargetName('')
            setPlan(null)
            setRunDetail(null)
          }
          void loadProjects()
        } catch (error) {
          if (error && error.name !== 'AbortError') setAction({ status: 'error', message: '', error })
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadProjects, projectId])

      const saveRemoteHost = useCallback(async (hostSpec) => {
        setBusy(true)
        try {
          const qs = new URLSearchParams()
          const allowEmpty = new Set(['env', 'group', 'tags'])
          Object.keys(hostSpec || {}).forEach((k) => {
            const v = hostSpec[k]
            if (v === undefined || v === null) return
            if (String(v) !== '' || allowEmpty.has(k)) qs.set(k, String(v))
          })
          const resp = await fetch('/api/plugins/remote/host-save?' + qs.toString(), {
            headers: { accept: 'application/json', 'x-dsh-remote-exec': '1' },
            signal: freshSignal('remote-host-save'),
          })
          const data = await resp.json().catch(() => ({}))
          if (!resp.ok || data.ok === false) {
            return data.error || ('保存目标主机失败（HTTP ' + resp.status + '）')
          }
          setAction({ status: 'done', message: '已保存部署目标主机 ' + hostSpec.alias + '。', error: null })
          void loadRemoteCatalog()
          if (projectId) void loadTargets(projectId)
          return ''
        } catch (error) {
          if (error && error.name === 'AbortError') return ''
          return (error && error.message) || '请求 dsh-remote 失败'
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadRemoteCatalog, loadTargets, projectId])

      const deleteRemoteHost = useCallback(async (aliasKey) => {
        if (!aliasKey) return
        setBusy(true)
        try {
          const resp = await fetch('/api/plugins/remote/host-delete?alias=' + encodeURIComponent(aliasKey), {
            headers: { accept: 'application/json', 'x-dsh-remote-exec': '1' },
            signal: freshSignal('remote-host-del'),
          })
          const data = await resp.json().catch(() => ({}))
          if (!resp.ok || data.ok === false) {
            setAction({ status: 'error', message: data.error || '删除目标主机失败', error: null })
            return
          }
          setAction({ status: 'done', message: '已删除部署目标主机 ' + aliasKey + '。', error: null })
          void loadRemoteCatalog()
          if (projectId) void loadTargets(projectId)
        } catch (error) {
          if (error && error.name !== 'AbortError') setAction({ status: 'error', message: (error && error.message) || '删除目标主机失败', error: null })
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadRemoteCatalog, loadTargets, projectId])

      const loadV3Tokens = useCallback(async (uid) => {
        if (!uid) {
          setV3Tokens((prev) => ({ ...prev, status: 'ready', items: [], error: null }))
          return
        }
        setV3Tokens((prev) => ({ ...prev, status: 'loading', error: null }))
        try {
          const payload = await callApi('tokens', { action: 'list', userId: uid }, freshSignal('v3-tokens'))
          setV3Tokens((prev) => ({ ...prev, status: 'ready', items: Array.isArray(payload.tokens) ? payload.tokens : [], error: null }))
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setV3Tokens((prev) => ({ ...prev, status: 'error', error }))
        }
      }, [freshSignal])

      const loadAuth = useCallback(async () => {
        setAuthState((prev) => ({ ...prev, status: 'loading', error: null }))
        try {
          const payload = await callApi('auth', { action: 'me' }, freshSignal('auth-me'))
          setAuthState({ status: 'ready', data: payload, error: null })
          const uid = payload && payload.actor && !payload.bootstrap ? payload.actor.id : ''
          if (uid) {
            void loadV3Tokens(uid)
            void loadV3Users()
          } else {
            setV3Tokens((prev) => ({ ...prev, status: 'ready', items: [], error: null }))
            setV3Users({ status: 'ready', items: [], error: null })
          }
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setAuthState({ status: 'ready', data: null, error: error && error.code === 'AUTH_REQUIRED' ? null : error })
          setV3Users({ status: 'idle', items: [], error: null })
          setV3Tokens({ status: 'idle', items: [], minted: null, error: null })
        }
      }, [freshSignal, loadV3Tokens, loadV3Users])

      const bootstrapFirstUser = useCallback(async (emailVal, passVal, nameVal) => {
        setBusy(true)
        try {
          await callApi('users', { action: 'create', email: emailVal, password: passVal, displayName: nameVal || emailVal.split('@')[0], role: 'owner', confirm: 1 }, freshSignal('user-bootstrap'))
          await callApi('auth', { action: 'login', email: emailVal, password: passVal }, freshSignal('auth-login'))
          setAction({ status: 'done', message: '已创建管理员账号 ' + emailVal + ' 并自动登录。', error: null })
          await loadAuth()
          return true
        } catch (error) {
          if (error && error.name !== 'AbortError') setAuthState((prev) => ({ ...prev, error }))
          return false
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadAuth])

      const loginAccount = useCallback(async (emailVal, passVal) => {
        setBusy(true)
        try {
          await callApi('auth', { action: 'login', email: emailVal, password: passVal }, freshSignal('auth-login'))
          setAction({ status: 'done', message: '已登录账号 ' + emailVal, error: null })
          await loadAuth()
          return true
        } catch (error) {
          if (error && error.name !== 'AbortError') setAuthState((prev) => ({ ...prev, error }))
          return false
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadAuth])

      const logoutAccount = useCallback(async () => {
        setBusy(true)
        try {
          await callApi('auth', { action: 'logout' }, freshSignal('auth-logout'))
          setAction({ status: 'done', message: '已退出登录。', error: null })
          setV3Tokens({ status: 'idle', items: [], minted: null, error: null })
          setV3Users({ status: 'idle', items: [], error: null })
          await loadAuth()
        } catch (error) {
          if (error && error.name !== 'AbortError') setAuthState((prev) => ({ ...prev, error }))
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadAuth])

      const createV3Token = useCallback(async (tokName, ttlSec) => {
        const uid = authState && authState.data && authState.data.actor && !authState.data.bootstrap ? authState.data.actor.id : ''
        if (!uid) return false
        setBusy(true)
        try {
          const payload = await callApi('tokens', { action: 'create', userId: uid, name: tokName, ttlSec, confirm: 1 }, freshSignal('v3-tok-create'))
          const mintedSecret = typeof payload.token === 'string'
            ? payload.token
            : (payload.token && (payload.token.token || payload.token.secret)) || payload.secret || null
          setV3Tokens((prev) => ({ ...prev, minted: mintedSecret, error: null }))
          setAction({ status: 'done', message: '已签发 API 令牌：' + tokName, error: null })
          void loadV3Tokens(uid)
          return true
        } catch (error) {
          if (error && error.name !== 'AbortError') setV3Tokens((prev) => ({ ...prev, error }))
          return false
        } finally {
          setBusy(false)
        }
      }, [authState, freshSignal, loadV3Tokens])

      const revokeV3Token = useCallback(async (tokId) => {
        const uid = authState && authState.data && authState.data.actor && !authState.data.bootstrap ? authState.data.actor.id : ''
        setBusy(true)
        try {
          await callApi('tokens', { action: 'revoke', id: tokId, confirm: 1 }, freshSignal('v3-tok-revoke'))
          setAction({ status: 'done', message: '已吊销 API 令牌。', error: null })
          void loadV3Tokens(uid)
        } catch (error) {
          if (error && error.name !== 'AbortError') setV3Tokens((prev) => ({ ...prev, error }))
        } finally {
          setBusy(false)
        }
      }, [authState, freshSignal, loadV3Tokens])

      const loadGuide = useCallback(async (project) => {
        setGuide((prev) => (prev.status === 'ready'
          ? { ...prev, status: 'loading', error: null }
          : { status: 'loading', steps: prev.steps || [], doneCount: prev.doneCount || 0, total: prev.total || 4, complete: false, currentStep: '', error: null }))
        try {
          const payload = await callApi('onboarding', { project: project || '' }, freshSignal('onboarding'))
          setGuide({
            status: 'ready',
            steps: Array.isArray(payload.steps) ? payload.steps : [],
            doneCount: Number(payload.doneCount || 0),
            total: Number(payload.total || 0),
            complete: Boolean(payload.complete),
            currentStep: String(payload.currentStep || ''),
            error: null,
          })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setGuide({ status: 'error', steps: [], doneCount: 0, total: 4, complete: false, currentStep: '', error })
        }
      }, [freshSignal])

      /** P1：Secrets 视图数据加载。 */
      const loadSecrets = useCallback(async (project) => {
        setSecrets((prev) => ({ status: 'loading', items: prev.items, error: null, setResult: null }))
        try {
          const payload = await callApi('secrets', { project: project || '' }, freshSignal('secrets'))
          const items = Array.isArray(payload.secrets) ? payload.secrets : []
          setSecrets({ status: 'ready', items, error: null, setResult: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setSecrets({ status: 'error', items: [], error, setResult: null })
        }
      }, [freshSignal])

      /** P1：设置 secret（返回 boolean 告知表单是否清空输入，失败保留输入）。 */
      const setSecret = useCallback(async (scope, name, value) => {
        if (!name || !value) return false
        setBusy(true)
        try {
          await callApi('secrets', { project: projectId || '', scope: scope || 'global', name, value, confirm: 1 }, freshSignal('secret-set'))
          setSecrets((prev) => ({ ...prev, setResult: { status: 'ready', message: '已保存密钥 ' + name } }))
          void loadSecrets(projectId)
          return true
        } catch (error) {
          if (error && error.name !== 'AbortError') {
            setSecrets((prev) => ({ ...prev, setResult: { status: 'error', message: error.message || '保存失败' } }))
          }
          return false
        } finally {
          setBusy(false)
        }
      }, [freshSignal, loadSecrets, projectId])

      const refreshAll = useCallback(() => {
        clearArmed()
        clearRollback()
        clearCancelArmed()
        setAction({ status: 'idle', message: '', error: null })
        void loadProjects()
        if (projectId) {
          void loadTargets(projectId)
          void loadRuns(projectId, false)
          void loadTriggers(projectId)
        }
        if (targetName) void loadReleases(targetName)
        if (view === 'audit') void loadAudit(auditLimit)
        if (view === 'approvals') void loadApprovals()
        if (view === 'rbac') { void loadAuth(); void loadRbac() }
        if (view === 'secrets') void loadSecrets(projectId)
        if (view === 'runners') { void loadRunners(); void loadRemoteCatalog() }
        if (view === 'environments') { void loadEnvironments(projectId); void loadLocks() }
        if (view === 'insights') void loadInsights(projectId, insightsDays)
        if (view === 'guide') void loadGuide(projectId)
      }, [clearArmed, clearRollback, clearCancelArmed, loadProjects, loadTargets, loadRuns, loadTriggers, loadReleases, projectId, targetName, view, loadAudit, auditLimit, loadApprovals, loadAuth, loadRbac, loadSecrets, loadRunners, loadRemoteCatalog, loadEnvironments, loadLocks, loadInsights, insightsDays, loadGuide])

      // 首屏静默拉一次引导、待审批计数与当前身份，确保顶栏身份胶囊与导航徽标立刻反映真实状态。
      useEffect(() => {
        if (projects.status !== 'ready') return
        void loadGuide(projectId)
        void loadApprovals()
        void loadAuth()
        if (projectId) void loadTriggers(projectId)
      }, [projects.status, projectId, loadGuide, loadApprovals, loadAuth, loadTriggers])

      useEffect(() => {
        if (view === 'approvals') void loadApprovals()
        if (view === 'rbac') { void loadAuth(); void loadRbac() }
        if (view === 'secrets') void loadSecrets(projectId)
        if (view === 'runners') { void loadRunners(); void loadRemoteCatalog() }
        if (view === 'environments') { void loadEnvironments(projectId); void loadLocks() }
        if (view === 'insights') void loadInsights(projectId, insightsDays)
        if (view === 'guide') void loadGuide(projectId)
      }, [view, projectId, insightsDays, loadApprovals, loadAuth, loadRbac, loadSecrets, loadRunners, loadRemoteCatalog, loadEnvironments, loadLocks, loadInsights, loadGuide])

      const goViewDirect = useCallback((next) => {
        clearRollback()
        clearCancelArmed()
        setDirtyGuard(null)
        const target = ROUTE_VIEWS.indexOf(next) >= 0 ? next : 'run'
        setView(target)
        if (target === 'releases' && targetName) void loadReleases(targetName)
        if (target === 'run' && projectId) void loadRuns(projectId, false)
      }, [clearRollback, clearCancelArmed, targetName, projectId, loadReleases, loadRuns])

      /** 切视图入口：编辑器有未保存改动时先礼貌询问，绝不静默丢稿。 */
      const goView = useCallback((next) => {
        const target = ROUTE_VIEWS.indexOf(next) >= 0 ? next : 'run'
        if (view === 'editor' && editor.dirty && target !== 'editor') {
          setDirtyGuard({ label: '切换视图', proceed: () => goViewDirect(target) })
          return
        }
        goViewDirect(target)
      }, [view, editor.dirty, goViewDirect])

      /**
       * 路由稳定后再删掉这层：`toggleCreate` 只服务工具条下拉里的「+ 新建项目…」，
       * 其余八个整页切换按钮已随左侧导航一起删除（导航点当前项即回到运行，由 `goView` 覆盖）。
       */
      const toggleCreate = useCallback(() => {
        goView(view === 'create' ? 'run' : 'create')
      }, [goView, view])

      /**
       * hash → state。
       * 只依赖 `routeHash`：这个 effect 是「外面改了地址」的唯一落点，若把 projectId/view 等
       * 也放进依赖，它就会反向响应自己写出去的值，陷入「写→读→写」的抖动。
       */
      const routeSync = useRef({})
      routeSync.current = { projectId, view, selectedRunId, targetName, items: projects.items }
      const deepLink = useRef({
        runId: bootRoute.current.runId || '',
        step: bootRoute.current.step || '',
        line: bootRoute.current.line || '',
      })
      /**
       * v3.0-P6-4：日志搜索命中的行号。走 `?line=` 同一条通道，所以高亮/滚动/分享只实现一次。
       * 单独一份 state 而不是写回 deepLink：深链是「进来时收到的地址」，这里是「用户此刻在找什么」，
       * 两者混在一起会让刷新把搜索位置当成深链。
       */
      const [pendingLine, setPendingLine] = useState('')
      const jumpToLine = useCallback((lineNumber) => {
        const value = Number(lineNumber) > 0 ? String(Number(lineNumber)) : ''
        if (!value) return
        deepLink.current = { ...deepLink.current, runId: selectedRunId || '', line: value }
        setPendingLine(value)
      }, [selectedRunId])
      const lastRouteHash = useRef(routeHash)
      useEffect(() => {
        if (routeHash === lastRouteHash.current) return
        lastRouteHash.current = routeHash
        const route = parseHash(routeHash)
        const current = routeSync.current
        const known = (id) => current.items.length === 0 || current.items.some((project) => project.id === id)
        if (route.project && route.project !== current.projectId && known(route.project)) {
          writeStoredProject(route.project)
          setProjectId(route.project)
          setPlan(null)
          setRunDetail(null)
          setAction({ status: 'idle', message: '', error: null })
        }
        if (route.view !== current.view) setView(route.view)
        if ((route.runId || '') !== (current.selectedRunId || '')) {
          setSelectedRunId(route.runId || '')
          // 深链换了运行，上一条运行选的 job 分片在这里不存在：跟着清掉，别去请求一个必定 404 的名字。
          setLogJobId('')
        }
        if (route.target && route.target !== current.targetName) setTargetName(route.target)
        deepLink.current = { runId: route.runId || '', step: route.step || '', line: route.line || '' }
      }, [routeHash])

      /**
       * state → hash。
       * 首次进入用 `replaceState`（打开面板本身不该在历史里多一条），之后切换才 push。
       * `writeHash` 在值相同时直接返回，所以「读进来的值再写出去」不会产生额外历史项。
       */
      const hashSeeded = useRef(false)
      useEffect(() => {
        const deep = deepLink.current
        const sameRun = deep.runId && deep.runId === selectedRunId
        const next = buildHash({
          project: projectId,
          view,
          runId: selectedRunId,
          target: targetName,
          step: sameRun ? deep.step : '',
          line: sameRun ? deep.line : '',
        })
        if (!next) return
        const replace = !hashSeeded.current
        writeHash(next, replace)
        hashSeeded.current = true
        lastRouteHash.current = readHash()
      }, [projectId, view, selectedRunId, targetName, pendingLine])

      /** v2-M0：进入编辑器时从 /project-meta 拉 pipeSource。 */
      const loadEditor = useCallback(async (id) => {
        if (!id) {
          setEditor({ status: 'idle', source: '', loaded: false, dirty: false, error: null })
          setEditorValidate(null)
          setEditorSave(null)
          setEditorPreview(null)
          return
        }
        setEditor({ status: 'loading', source: '', loaded: false, dirty: false, error: null })
        setEditorPreview(null)
        // 编辑器刻意清空源码：读回来的内容会覆盖用户正在改的那份，宁可先显示骨架也不要吞掉编辑。
        setEditorValidate(null)
        setEditorSave(null)
        try {
          const payload = await callApi('project-meta', { project: id }, freshSignal('editor'))
          setEditor({ status: 'ready', source: payload.pipeSource || '', loaded: true, dirty: false, error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setEditor({ status: 'error', source: '', loaded: false, dirty: false, error })
        }
      }, [freshSignal])

      /** v2-M0：校验当前 textarea 内容（/validate?source=）。校验失败会抛 ApiError（带 code/line）。 */
      const runEditorValidate = useCallback(async () => {
        setEditorValidate({ status: 'loading' })
        try {
          const payload = await callApi('validate', { source: editor.source || '' }, freshSignal('validate'))
          setEditorValidate({ status: 'ok', data: payload })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setEditorValidate({ status: 'error', error })
        }
      }, [editor.source, freshSignal])

      /**
       * v3.0-P6-1：展开当前文本（/preview?source=）。和校验分开，因为用户要的答案不一样：
       * 校验答「这份 YAML 合不合法」，预览答「跑起来到底会执行什么命令、哪些 stage 会被跳过」。
       */
      const runEditorPreview = useCallback(async () => {
        const text = editor.source || ''
        if (!text.trim()) { setEditorPreview(null); return }
        setEditorPreview((current) => ({ ...(current && current.data ? current : {}), status: 'loading', error: null }))
        try {
          const payload = await callApi('preview', {
            source: text,
            project: projectId || '',
            target: targetName || '',
          }, freshSignal('preview'))
          setEditorPreview({ status: 'ok', data: payload })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setEditorPreview({ status: 'error', error })
        }
      }, [editor.source, projectId, targetName, freshSignal])

      // 输入停下 500ms 再展开：每敲一个字发一次请求既浪费也永远追不上输入。
      useEffect(() => {
        if (view !== 'editor' || editor.status !== 'ready') return undefined
        const text = editor.source || ''
        if (!text.trim()) return undefined
        const timer = setTimeout(() => { void runEditorPreview() }, 500)
        return () => clearTimeout(timer)
      }, [view, editor.status, editor.source, runEditorPreview])
      /** v2-M0：保存 pipe.yml（/pipe-save confirm=1），成功后刷新目标与计划；返回 boolean 供未保存离开拦截判断。 */
      const runEditorSave = useCallback(async () => {
        setEditorSave({ status: 'running', message: '' })
        try {
          const payload = await callApi('pipe-save', { project: projectId, source: editor.source || '', confirm: 1 }, freshSignal('pipe-save'))
          setEditorSave({ status: 'done', message: '已保存 ' + (payload.path || 'pipe.yml') })
          setEditor((prev) => ({ ...prev, dirty: false }))
          setEditorValidate({ status: 'ok', data: payload })
          setPlan(null)
          if (projectId) void loadTargets(projectId)
          return true
        } catch (error) {
          if (error && error.name === 'AbortError') return false
          setEditorSave({ status: 'error', message: '保存失败：' + ((error && error.message) || '未知错误') })
          return false
        }
      }, [editor.source, projectId, freshSignal, loadTargets])

      /** v3.0-P6-2：拉模板清单（内置 + 自定义）。重取不清空旧数据 —— 否则面板整块闪白。 */
      const loadTemplates = useCallback(async () => {
        setTemplates((current) => (current.status === 'ready' ? { ...current, status: 'loading', error: null } : { status: 'loading', items: [], dir: '', error: null }))
        try {
          const payload = await callApi('templates', {}, freshSignal('templates'))
          setTemplates({ status: 'ready', items: Array.isArray(payload?.templates) ? payload.templates : [], dir: payload?.dir || '', error: null })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setTemplates({ status: 'error', items: [], dir: '', error })
        }
      }, [callApi, freshSignal])

      /**
       * v3.0-P6-2：把当前项目的 pipe.yml 另存为模板。
       * 不传 source，让 Host 去读落盘文件 —— 前端手里的 editor.source 可能不是这个项目的。
       */
      const saveAsTemplate = useCallback(async ({ name, description, kind }) => {
        if (!projectId) return
        setTemplateSave({ status: 'running', id: '', error: null })
        try {
          const payload = await callApi('template-save', { project: projectId, name, description, kind, confirm: 1 }, freshSignal('template-save'))
          setTemplateSave({ status: 'done', id: payload?.id || '', error: null })
          void loadTemplates()
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setTemplateSave({ status: 'error', id: '', error })
        }
      }, [projectId, callApi, freshSignal, loadTemplates])

      /** v2-M0：提交新建项目（/project-create confirm=1），成功后选中新项目并回到运行视图。 */
      const submitCreate = useCallback(async (form) => {
        setCreate({ status: 'running', error: null, result: null })
        try {
          const payload = await callApi('project-create', { ...form, confirm: 1 }, freshSignal('project-create'))
          setCreate({ status: 'done', error: null, result: payload })
          // 记住并选中新项目；loadProjects 会把它带进列表并保留当前选中。
          if (payload && payload.id) writeStoredProject(payload.id)
          if (payload && payload.id) setProjectId(payload.id)
          setPlan(null)
          setRunDetail(null)
          setTargetName('')
          setView('run')
          void loadProjects()
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setCreate({ status: 'error', error, result: null })
        }
      }, [freshSignal, loadProjects])

      useEffect(() => {
        if (view !== 'editor') return
        void loadEditor(projectId)
        void loadRemoteCatalog()
      }, [view, projectId, loadEditor, loadRemoteCatalog])

      useEffect(() => {
        if (view !== 'create') return
        void loadTemplates()
      }, [view, loadTemplates])

      const clearNotifyArmed = useCallback(() => {
        if (notifyTimer.current) {
          clearTimeout(notifyTimer.current)
          notifyTimer.current = null
        }
        setNotifyArmed(false)
      }, [])

      /** v0.6 B：真正发测试通知（确认已在 requestNotify 里做过）。 */
      const runNotifyTest = useCallback(async () => {
        setNotify({ status: 'running', message: '正在发送测试通知…', failed: false })
        try {
          // 写路由：与 /run 一样要 confirm=1。
          const payload = await callApi('notify-test', { confirm: 1 }, freshSignal('notify'))
          const configured = Number(payload.configured) || 0
          const webhooks = Array.isArray(payload.webhooks) ? payload.webhooks : []
          if (configured === 0) {
            setNotify({ status: 'empty', message: '还没有配置 webhook（在 dsh-cicd 插件配置里加 notify.webhooks）', failed: false })
            return
          }
          const okCount = webhooks.filter((item) => item && item.ok).length
          const failCount = webhooks.length - okCount
          setNotify({
            status: 'done',
            message: configured + ' 个 webhook：成功 ' + okCount + ' / 失败 ' + failCount,
            failed: failCount > 0,
          })
        } catch (error) {
          if (error && error.name === 'AbortError') return
          setNotify({
            status: 'error',
            message: '测试通知失败：' + ((error && error.message) || '未知错误'),
            failed: true,
          })
        }
      }, [freshSignal])

      /** v0.6 B：测试通知是外发动作 → 8 秒内再点一次才真发。 */
      const requestNotify = useCallback(() => {
        if (notifyArmed) {
          clearNotifyArmed()
          void runNotifyTest()
          return
        }
        setNotify({ status: 'idle', message: '', failed: false })
        setNotifyArmed(true)
        if (notifyTimer.current) clearTimeout(notifyTimer.current)
        notifyTimer.current = setTimeout(() => {
          notifyTimer.current = null
          setNotifyArmed(false)
        }, NOTIFY_CONFIRM_MS)
      }, [notifyArmed, clearNotifyArmed, runNotifyTest])

      const selectProjectDirect = useCallback((id) => {
        clearArmed()
        clearRollback()
        clearCancelArmed()
        setDirtyGuard(null)
        if (id) writeStoredProject(id)
        setProjectId(id)
        setPlan(null)
        setRunDetail(null)
        setAction({ status: 'idle', message: '', error: null })
      }, [clearArmed, clearRollback, clearCancelArmed])

      const onSelectProject = useCallback((id) => {
        if (view === 'editor' && editor.dirty && id !== projectId) {
          setDirtyGuard({ label: '切换项目', proceed: () => selectProjectDirect(id) })
          return
        }
        selectProjectDirect(id)
      }, [view, editor.dirty, projectId, selectProjectDirect])

      const onSelectTarget = useCallback((name) => {
        clearRollback()
        setPlan(null)
        setTargetName(name)
      }, [clearRollback])

      // 成功提示 4 秒后自动收起，不长期占着页面顶部；错误与进行中保持常驻直到手动关闭或下次操作。
      useEffect(() => {
        if (actionDismissTimer.current) {
          clearTimeout(actionDismissTimer.current)
          actionDismissTimer.current = null
        }
        if (action.status === 'done' || action.status === 'ok') {
          actionDismissTimer.current = setTimeout(() => {
            actionDismissTimer.current = null
            setAction({ status: 'idle', message: '', error: null })
          }, 4000)
        }
      }, [action.status, action.message])

      // 编辑器有未保存改动时阻止误关页面。
      useEffect(() => {
        if (!editor.dirty || typeof window === 'undefined' || !window.addEventListener) return undefined
        const onBeforeUnload = (event) => {
          event.preventDefault()
          event.returnValue = ''
        }
        window.addEventListener('beforeunload', onBeforeUnload)
        return () => window.removeEventListener('beforeunload', onBeforeUnload)
      }, [editor.dirty])

      // Esc 逐层收回：若命令面板未开，按 Esc 立即取消所有二次确认或拦截条。
      useEffect(() => {
        if (typeof window === 'undefined' || !window.addEventListener) return undefined
        const onEsc = (event) => {
          if (!event || event.key !== 'Escape' || palette) return
          if (dirtyGuard) { setDirtyGuard(null); return }
          if (prodGuard) { setProdGuard(null); return }
          if (armed) clearArmed()
          if (rollbackId) clearRollback()
          if (notifyArmed) clearNotifyArmed()
          if (cancelArmedId) clearCancelArmed()
        }
        window.addEventListener('keydown', onEsc)
        return () => window.removeEventListener('keydown', onEsc)
      }, [palette, dirtyGuard, prodGuard, armed, rollbackId, notifyArmed, cancelArmedId, clearArmed, clearRollback, clearNotifyArmed, clearCancelArmed])

      const actionBar = action.status === 'idle'
        ? null
        : h('div', {
          className: 'cicd-action' + (action.status === 'error' ? ' is-error' : (action.status === 'done' || action.status === 'ok' ? ' is-ok' : '')),
          role: action.status === 'error' ? 'alert' : 'status',
        },
        action.status === 'error'
          ? h('div', { className: 'cicd-action-body' },
            h('span', { className: 'cicd-action-message' }, (action.error && action.error.message) || action.message || '操作失败'),
            action.error && action.error.code
              ? h('span', { className: 'cicd-error-code cicd-mono' }, action.error.code + (action.error.line ? ' · 第 ' + action.error.line + ' 行' : ''))
              : null,
            explainError(action.error)
              ? h('span', { className: 'cicd-error-hint' }, explainError(action.error))
              : null,
            action.retry
              ? h('button', { className: 'cicd-button cicd-action-retry', type: 'button', onClick: action.retry, disabled: busy }, '重试')
              : null)
          : h('span', { className: 'cicd-action-body' }, action.message),
        h('button', {
          className: 'cicd-action-close',
          type: 'button',
          'aria-label': '关闭提示',
          onClick: () => setAction({ status: 'idle', message: '', error: null }),
        }, '×'))

      const dirtyGuardBar = !dirtyGuard
        ? null
        : h('div', { className: 'cicd-dirty-guard', role: 'alert' },
          h('span', { className: 'cicd-prod-guard-text' }, 'pipe.yml 还有未保存的改动，要在' + dirtyGuard.label + '前保存吗？'),
          h('div', { className: 'cicd-prod-guard-actions' },
            h('button', {
              className: 'cicd-button cicd-button-primary cicd-button-sm',
              type: 'button',
              disabled: busy,
              onClick: async () => {
                const pending = dirtyGuard
                const saved = await runEditorSave()
                if (!saved) return
                setDirtyGuard(null)
                if (pending && typeof pending.proceed === 'function') pending.proceed()
              },
            }, '保存并继续'),
            h('button', {
              className: 'cicd-button cicd-button-danger cicd-button-sm',
              type: 'button',
              onClick: () => {
                const pending = dirtyGuard
                setEditor((prev) => ({ ...prev, dirty: false }))
                setDirtyGuard(null)
                if (pending && typeof pending.proceed === 'function') pending.proceed()
              },
            }, '放弃改动'),
            h('button', {
              className: 'cicd-button cicd-button-sm',
              type: 'button',
              onClick: () => setDirtyGuard(null),
            }, '留在编辑器')))

      // v0.5 生产护栏：Host 拒绝过一次，这里列出受影响主机；用户点确认才带 confirm=prod 重发。
      const prodGuardBar = !prodGuard
        ? null
        : h('div', { className: 'cicd-prod-guard', role: 'alert', 'data-dsh-cicd-prod-guard': prodGuard.kind },
          h('span', { className: 'cicd-prod-guard-text' },
            (prodGuard.kind === 'rollback' ? '这个回滚' : '这次发布') + '会动到生产主机，确认后才真正执行。'),
          h('span', { className: 'cicd-prod-guard-hosts' },
            '受影响主机：' + (prodGuard.hosts.length > 0 ? prodGuard.hosts.join('、') : '（Host 没有列出具体主机）')),
          h('div', { className: 'cicd-prod-guard-actions' },
            h('button', {
              className: 'cicd-button cicd-prod-confirm',
              type: 'button',
              disabled: busy,
              onClick: () => {
                const pending = prodGuard
                setProdGuard(null)
                if (pending.kind === 'rollback' && pending.release) void rollbackTo(pending.release, true)
                else void startRun(Boolean(pending.dryRun), true)
              },
            }, busy ? (prodGuard.kind === 'rollback' ? '回滚中…' : '发布中…') : prodGuard.kind === 'rollback' ? '确认回滚（生产）' : '确认发布到生产'),
            h('button', {
              className: 'cicd-button cicd-prod-cancel',
              type: 'button',
              disabled: busy,
              onClick: () => setProdGuard(null),
            }, '取消')))

      // 运行控制条仅在「运行与总览」显示（项目切换器已提升至全局常驻顶栏，切换视图不再跳动或丢失项目上下文）。
      const showRunnerSelect = view === 'run' && (runners.items.length > 0 || Boolean(runnerId))
      const toolbar = view !== 'run'
        ? null
        : h('div', { className: 'cicd-toolbar' },
          h('div', { className: 'cicd-toolbar-group' },
            h('span', { className: 'cicd-label' }, '目标'),
            h('select', {
              className: 'cicd-select cicd-target-select',
              value: targetName,
              disabled: targets.status !== 'ready' || targets.items.length === 0,
              onChange: (event) => onSelectTarget(event.currentTarget.value),
              'aria-label': '选择部署目标',
            }, targets.items.length === 0
              ? h('option', { value: '' }, '（没有目标）')
              : targets.items.map((target) => h('option', { key: target.name, value: target.name }, target.name)))),
          showRunnerSelect
            ? h('div', { className: 'cicd-toolbar-group' },
              h('span', { className: 'cicd-label' }, '构建主机'),
              h('select', {
                className: 'cicd-select cicd-runner-select',
                value: runnerId,
                disabled: runners.status === 'error',
                onChange: (event) => setRunnerId(event.currentTarget.value),
                'aria-label': '选择构建主机（执行面）',
              },
                h('option', { value: '' }, '本机（Host）'),
                runners.items.map((runner) => h('option', { key: runner.runnerId, value: runner.runnerId }, runner.runnerId + (runner.status === 'offline' ? '（离线）' : '')))))
            : null,
          h('div', { className: 'cicd-toolbar-group' },
            h('button', { className: 'cicd-button cicd-plan-open', type: 'button', onClick: runPlan, disabled: busy || !targetName || Boolean(plan && plan.status === 'loading') }, plan && plan.status === 'loading' ? '计划中…' : '计划'),
            h('button', { className: 'cicd-button cicd-dry-run', type: 'button', onClick: () => void startRun(true), disabled: busy || !targetName }, busy ? '干跑中…' : '干跑'),
            h('span', { className: 'cicd-arm-group' },
              h('button', {
                className: 'cicd-button cicd-run-now' + (armed ? ' cicd-button-armed' : ' cicd-button-primary'),
                type: 'button',
                'aria-pressed': armed,
                onClick: requestRun,
                disabled: busy || !targetName,
                title: armed ? '10 秒内再点一次确认运行（Esc 可取消）' : '执行流水线并部署到当前目标',
              }, busy ? '运行中…' : armed ? '确认运行' : '运行'),
              armed
                ? h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: clearArmed }, '取消')
                : null)),
          h('div', { className: 'cicd-toolbar-spacer' }),
          isRunning
            ? h('span', { className: 'cicd-poll' },
              h('span', { className: 'cicd-poll-dot', 'aria-hidden': 'true' }),
              log.live ? '运行中 · 实时日志' : '运行中 · 自动刷新')
            : null,
          armed
            ? h('span', { className: 'cicd-hint' }, '将执行命令并部署到 ' + targetName + (runnerId ? '（构建主机：' + runnerId + '）' : '') + '。10 秒内再点「确认运行」，或按 Esc 取消。')
            : null)

      const openTargetHostsTab = () => {
        setInfraTab('targets')
        goView('runners')
      }

      const body = view === 'audit'
        ? h(AuditView, {
          state: audit,
          limit: auditLimit,
          onLimit: (value) => setAuditLimit(value),
          onRefresh: () => void loadAudit(auditLimit),
          filters: auditFilters,
          onFilter: (key, value) => {
            const next = { ...auditFiltersRef.current, [key]: value }
            auditFiltersRef.current = next
            setAuditFilters(next)
            if (auditFilterTimer.current) clearTimeout(auditFilterTimer.current)
            if (key === 'result') {
              void loadAudit(auditLimit)
              return
            }
            auditFilterTimer.current = setTimeout(() => {
              auditFilterTimer.current = null
              void loadAudit(auditLimit)
            }, 280)
          },
          onClearFilters: () => {
            if (auditFilterTimer.current) clearTimeout(auditFilterTimer.current)
            const empty = { action: '', actor: '', result: '' }
            auditFiltersRef.current = empty
            setAuditFilters(empty)
            void loadAudit(auditLimit)
          },
          onFilterNow: () => {
            if (auditFilterTimer.current) clearTimeout(auditFilterTimer.current)
            void loadAudit(auditLimit)
          },
          onVerify: () => void runAuditVerify(),
          onExport: () => exportAuditCsv(),
        })
        : view === 'releases'
        ? h(ReleasesView, {
          state: releases,
          targetName,
          onRefresh: () => void loadReleases(targetName),
          rollbackId,
          onRollback: (release) => void requestRollback(release),
          onDisarmRollback: clearRollback,
          busy,
        })
        : view === 'editor'
        ? h(EditorView, {
          editor,
          editorValidate,
          editorSave,
          preview: editorPreview,
          projectId,
          target: targetName || '',
          busy,
          hasTarget: Boolean(targetName),
          remoteCatalog,
          onOpenHosts: openTargetHostsTab,
          onOpenRemote: handleOpenRemote,
          onReload: () => void loadEditor(projectId),
          // 保留上一次预览内容，避免每敲一个字就闪白；500ms 防抖后平滑替换。
          onChange: (source) => { setEditor((prev) => ({ ...prev, source, dirty: true })); setEditorValidate(null); setEditorSave(null) },
          onValidate: () => void runEditorValidate(),
          onSave: () => void runEditorSave(),
          onDryRun: () => void startRun(true),
          onTarget: onSelectTarget,
          onPreview: () => void runEditorPreview(),
        })
        : view === 'create'
        ? h(CreateView, {
          state: create,
          busy: create.status === 'running',
          onSubmit: (form) => void submitCreate(form),
          templates,
          templateSave,
          workspaces: projects.workspaces || [],
          onReloadTemplates: () => void loadTemplates(),
          onSaveTemplate: (payload) => void saveAsTemplate(payload),
        })
        : view === 'approvals'
        ? h(ApprovalsView, {
          state: approvals,
          onRefresh: () => void loadApprovals(),
          onApprove: (item) => void resolveApproval(item, 'approve'),
          onReject: (item) => void resolveApproval(item, 'reject'),
          onOpenRun: (proj, runId) => {
            if (proj && proj !== projectId) selectProjectDirect(proj)
            selectRun(runId)
            goViewDirect('run')
          },
          busy,
        })
        : view === 'rbac'
        ? h(RbacView, {
          state: rbac,
          authState,
          v3Users,
          v3Tokens,
          projectItems: projects.items || [],
          onRefresh: () => { void loadAuth(); void loadRbac() },
          onBootstrapUser: (em, pw, nm) => bootstrapFirstUser(em, pw, nm),
          onLogin: (em, pw) => loginAccount(em, pw),
          onLogout: () => void logoutAccount(),
          onCreateMember: (spec) => createV3Member(spec),
          onSetMemberRole: (uid, pScope, rName) => setV3MemberRole(uid, pScope, rName),
          onRemoveMemberRole: (uid, pScope) => removeV3MemberRole(uid, pScope),
          onCreateToken: (tName, ttl) => createV3Token(tName, ttl),
          onRevokeToken: (tId) => void revokeV3Token(tId),
          onRevoke: (user) => void revokeRbacUser(user),
          onVerify: (token) => void verifyRbacToken(token),
          busy,
        })
        : view === 'secrets'
        ? h(SecretsView, {
          state: secrets,
          project: projectId,
          targetName,
          onRefresh: () => void loadSecrets(projectId),
          onSet: (scope, name, value) => setSecret(scope, name, value),
          busy,
        })
        : view === 'guide'
        ? h(GuideView, {
          state: guide,
          project: projectId,
          onRefresh: () => void loadGuide(projectId),
          onGo: (next) => goView(ROUTE_VIEWS.indexOf(next) >= 0 ? next : 'run'),
        })
        : view === 'insights'
        ? h(InsightsView, {
          state: insights,
          days: insightsDays,
          onDays: (nextDays) => setInsightsDays(nextDays),
          project: projectId,
          onRefresh: () => void loadInsights(projectId, insightsDays),
        })
        : view === 'environments'
        ? h(EnvironmentsView, {
          state: environments,
          locksState,
          project: projectId,
          onRefresh: () => { void loadEnvironments(projectId); void loadLocks() },
          onOpenReleases: () => goView('releases'),
          onOpenRemote: openTargetHostsTab,
          onForceReleaseLock: (targetKey) => void forceReleaseLock(targetKey),
          onResetOrphanLocks: () => void resetOrphanLocks(),
          onPromote: (toEnv, fromEnv, digestVal) => void promoteToEnv(toEnv, fromEnv, digestVal),
          notify,
          notifyArmed,
          onRequestNotify: requestNotify,
          onDisarmNotify: clearNotifyArmed,
          busy,
        })
        : view === 'runners'
        ? h(RunnersView, {
          state: runners,
          remoteCatalog,
          activeSubTab: infraTab,
          onSubTab: (nextTab) => setInfraTab(nextTab),
          publicOrigin,
          onPublicOrigin: updatePublicOrigin,
          mintedJoinToken,
          onRotateJoinToken: rotateJoinToken,
          onResetJoinToken: resetJoinToken,
          onRefresh: () => void loadRunners(),
          onRefreshRemote: () => void loadRemoteCatalog(),
          onSaveRemoteHost: saveRemoteHost,
          onDeleteRemoteHost: deleteRemoteHost,
          onOpenRemote: handleOpenRemote,
          onRevoke: (id) => void revokeRunner(id),
          projectId,
          triggers: triggersState,
          busy,
        })
        : h('div', { className: 'cicd-columns is-two-col' },
          h(OverviewColumn, {
            projects: { ...projects, retry: () => void loadProjects() },
            projectId,
            projectMetas,
            onOpenCreate: () => goView('create'),
            onOpenEditor: () => goView('editor'),
            onOpenHosts: openTargetHostsTab,
            onOpenReleases: () => goView('releases'),
            onRemoveProject: (rmId) => void removeProject(rmId),
            triggers: triggersState,
            publicOrigin,
            onCopyWebhook: (urlText) => {
              try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                  navigator.clipboard.writeText(urlText).then(
                    () => setAction({ status: 'ok', message: 'Webhook 地址已复制到剪贴板。', error: null }),
                    () => setAction({ status: 'error', message: '复制失败，请手动复制：' + urlText, error: null }),
                  )
                }
              } catch (error) { /* ignore */ }
            },
            plan,
            onClosePlan: () => setPlan(null),
            onPlanRetry: () => void runPlan(),
            onRunStage: (stId) => void startRun(true, false, stId),
            busy,
            targets: { ...targets, retry: () => void loadTargets(projectId) },
            targetName,
            onSelectTarget,
          }),
          h(RunsDetailColumn, {
            runs: { ...runs, retry: () => void loadRuns(projectId, false) },
            onRefreshRuns: () => void loadRuns(projectId, false),
            selectedRunId,
            onSelectRun: selectRun,
            run: selectedRun,
            stages: runDetail && selectedRun && runDetail.id === selectedRun.id ? runDetail.stages : (selectedRun && Array.isArray(selectedRun.stages) ? selectedRun.stages : []),
            canary: runDetail && selectedRun && runDetail.id === selectedRun.id ? runDetail.canary : null,
            jobs: runDetail && selectedRun && runDetail.id === selectedRun.id ? runDetail.jobs : null,
            logState: log,
            logJobId,
            onSelectJob: (jobId) => setLogJobId(String(jobId || '')),
            onReloadLog: () => void loadLog(selectedRunId, false, logJobId),
            highlightLine: deepLink.current.runId && deepLink.current.runId === selectedRunId ? deepLink.current.line : '',
            onSearchLine: jumpToLine,
            onCancelRun: requestCancelRun,
            cancelArmedId,
            onDisarmCancel: clearCancelArmed,
            onOpenApprovals: () => goView('approvals'),
            busy,
          }))

      const pendingApprovals = approvals.items.filter((item) => item.status === 'pending' || !item.status).length
      const activeNavKey = (view === 'releases' || view === 'approvals')
        ? 'environments'
        : view === 'audit'
          ? 'insights'
          : view
      // 收敛为 2 组 × 7 个高内聚导航项：告别 12 项平铺与重复入口，子视图通过顶部原生分段 Tab 切换。
      const navSections = [
        {
          title: '当前项目',
          entries: [
            { view: 'run', label: '运行与总览', hint: '项目状态、阶段计划、运行记录与实时日志' },
            { view: 'editor', label: '流水线编排', hint: '快捷表单 + pipe.yml 源码 + 实时展开预览' },
            { view: 'environments', label: '环境与发布', hint: '环境指针、晋级、发布回滚与生产审批', badge: pendingApprovals },
            { view: 'secrets', label: '密钥管理', hint: 'AES-256-GCM 加密密钥（不回流明文）' },
          ],
        },
        {
          title: '平台与安全',
          entries: [
            { view: 'runners', label: '主机与云端', hint: '构建主机 Runner、SSH 部署目标主机与云端连接' },
            { view: 'insights', label: '效能与审计', hint: 'DORA 效能指标、健康水位与审计哈希链' },
            { view: 'rbac', label: '成员与权限', hint: '团队 RBAC 角色、账号登录态与 API 令牌' },
          ],
        },
      ]

      const nav = h('nav', { className: 'cicd-nav', 'aria-label': '流水线视图' },
        ...navSections.map((section, index) => [
          index > 0 ? h('div', { className: 'cicd-nav-sep', key: 'sep-' + section.title }) : null,
          h('div', { className: 'cicd-nav-title', key: 'title-' + section.title }, section.title),
          ...section.entries.map((entry) => h('button', {
            key: entry.view,
            className: 'cicd-nav-item cicd-nav-' + entry.view,
            type: 'button',
            'aria-current': activeNavKey === entry.view ? 'page' : undefined,
            title: entry.hint,
            onClick: () => goView(entry.view),
          },
          h(NavIcon, { view: entry.view }),
          h('span', { className: 'cicd-nav-label' }, entry.label),
          entry.badge ? h('span', { className: 'cicd-nav-badge', key: entry.view + '-b-' + entry.badge }, String(entry.badge)) : null)),
        ]),
        projects.status === 'loading' && projects.items.length === 0
          ? h('div', { className: 'cicd-nav-loading', role: 'status', 'aria-busy': 'true' }, '正在读取项目…')
          : null,
        projects.status === 'error'
          ? h('button', { className: 'cicd-nav-retry', type: 'button', onClick: () => void loadProjects() }, '项目读取失败：重试')
          : null)

      const currentProject = projects.items.find((project) => project.id === projectId) || null
      const viewLabelMap = {
        run: '运行与总览', editor: '流水线编排', create: '新建项目',
        environments: '环境状态与晋级', releases: '发布记录与回滚', approvals: '审批门',
        secrets: '密钥管理', runners: '主机与云端', insights: 'DORA 效能', audit: '审计日志',
        rbac: '成员与权限', guide: '起步引导',
      }
      const actorInfo = authState && authState.data ? authState.data.actor : null
      const authIsBoot = Boolean(authState && authState.data && authState.data.bootstrap)
      const identityLabel = authIsBoot
        ? '本机 Owner'
        : actorInfo
          ? ((actorInfo.displayName || actorInfo.email || actorInfo.id) + ' · ' + (actorInfo.role || 'owner'))
          : '未登录'

      const subTabBar = (view === 'environments' || view === 'releases' || view === 'approvals')
        ? h('div', { className: 'cicd-subtabs', role: 'tablist', 'aria-label': '环境与发布子视图' },
          h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': view === 'environments', onClick: () => goView('environments') }, '环境状态与晋级'),
          h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': view === 'releases', onClick: () => goView('releases') }, '发布记录与回滚'),
          h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': view === 'approvals', onClick: () => goView('approvals') },
            '审批门', pendingApprovals > 0 ? h('span', { className: 'cicd-nav-badge' }, String(pendingApprovals)) : null))
        : (view === 'insights' || view === 'audit')
          ? h('div', { className: 'cicd-subtabs', role: 'tablist', 'aria-label': '效能与审计子视图' },
            h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': view === 'insights', onClick: () => goView('insights') }, 'DORA 效能与健康'),
            h('button', { className: 'cicd-subtab', type: 'button', role: 'tab', 'aria-selected': view === 'audit', onClick: () => goView('audit') }, '审计日志与哈希链'))
          : null

      const nextGuideStep = guide && Array.isArray(guide.steps) ? guide.steps.find((st) => st && !st.done) || null : null
      const guideStrip = (view === 'run' && guide.status === 'ready' && !guide.complete && !guideBannerDismissed && nextGuideStep)
        ? h('div', { className: 'cicd-guide-banner', role: 'status' },
          h('div', { className: 'cicd-guide-banner-text' },
            h('span', { className: 'cicd-ws-tag is-dsh' }, '起步进度 ' + (guide.doneCount || 0) + '/' + (guide.total || 4)),
            h('span', null, '下一步：' + nextGuideStep.title + (nextGuideStep.next ? ' — ' + nextGuideStep.next : ''))),
          h('span', { className: 'cicd-arm-group' },
            nextGuideStep.action
              ? h('button', { className: 'cicd-button cicd-button-primary cicd-button-sm', type: 'button', onClick: () => goView(ROUTE_VIEWS.indexOf(nextGuideStep.action) >= 0 ? nextGuideStep.action : 'run') }, '去完成')
              : null,
            h('button', { className: 'cicd-button cicd-button-sm', type: 'button', onClick: () => goView('guide') }, '查看全部'),
            h('button', { className: 'cicd-button cicd-button-disarm', type: 'button', onClick: () => setGuideBannerDismissed(true), title: '暂时收起起步提示条' }, '收起')))
        : null

      useEffect(() => {
        if (typeof window === 'undefined' || !window.addEventListener) return undefined
        const onKey = (event) => {
          if (!event || (!event.metaKey && !event.ctrlKey)) return
          const key = String(event.key || '').toLowerCase()
          if (key !== 'k') return
          event.preventDefault()
          setPalette((current) => !current)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [])

      const paletteItems = useMemo(() => {
        const list = [
          { id: 'view:create', kind: '操作', label: '+ 新建或接入项目', hint: '从 DeepSeek Harness 工作区或 Git 仓库新建', run: () => goView('create') },
          { id: 'view:releases', kind: '视图', label: '发布记录与回滚', hint: '查看当前目标历史发布并一键回滚', run: () => goView('releases') },
          { id: 'view:approvals', kind: '视图', label: '审批门', hint: '处理待审批的生产环境部署', run: () => goView('approvals') },
          { id: 'view:audit', kind: '视图', label: '审计日志与哈希链', hint: '按动作/操作人检索操作审计', run: () => goView('audit') },
          { id: 'view:targets', kind: '视图', label: '部署目标主机 (SSH)', hint: '直接在 CI/CD 内新增/编辑/删除多台目标主机', run: () => { setInfraTab('targets'); goView('runners') } },
          { id: 'view:cloud', kind: '视图', label: '云端连接配置', hint: '配置公网地址、Webhook 与云端构建机接入', run: () => { setInfraTab('cloud'); goView('runners') } },
        ]
        navSections.forEach((section) => {
          section.entries.forEach((entry) => {
            list.push({
              id: 'view:' + entry.view,
              kind: '视图',
              label: entry.label,
              hint: entry.hint,
              run: () => goView(entry.view),
            })
          })
        })
        projects.items.forEach((projItem) => {
          list.push({
            id: 'proj:' + projItem.id,
            kind: '项目',
            label: projItem.name || projItem.id,
            hint: projItem.path || '切换项目',
            run: () => { onSelectProject(projItem.id); goView('run') },
          })
        })
        targets.items.forEach((target) => {
          list.push({
            id: 'target:' + target.name,
            kind: '目标',
            label: target.name,
            hint: '切到 ' + target.name,
            run: () => { onSelectTarget(target.name); goView('run') },
          })
        })
        runs.items.slice(0, 20).forEach((run) => {
          list.push({
            id: 'run:' + run.id,
            kind: '运行',
            label: shortId(run.id, 24),
            hint: [run.status || '', run.target || '', formatTime(run.startedAt)].filter(Boolean).join(' · '),
            run: () => { selectRun(run.id); goView('run') },
          })
        })
        return list
      }, [navSections, projects.items, targets.items, runs.items, goView, onSelectProject, onSelectTarget, selectRun])

      // 常驻统一顶栏（带 data-window-drag 符合 DeepSeek Harness 无边框桌面窗规范）：随时可切项目、新建、看身份与搜索。
      const routeBar = h('div', { className: 'cicd-route', 'data-window-drag': '' },
        h('select', {
          className: 'cicd-select cicd-project-select cicd-project-picker',
          value: projectId,
          disabled: projects.status !== 'ready' || projects.items.length === 0,
          onChange: (event) => {
            const val = event.currentTarget.value
            if (val === '__new__') { toggleCreate(); return }
            onSelectProject(val)
          },
          'aria-label': '切换当前项目',
        },
          projects.items.length === 0
            ? h('option', { value: '' }, '（暂无项目）')
            : projects.items.map((proj) => h('option', { key: proj.id, value: proj.id }, proj.name || proj.id)),
          h('option', { value: '__new__', disabled: projects.status !== 'ready' }, '+ 新建或接入项目…')),
        h('button', {
          className: 'cicd-button cicd-button-sm' + (view === 'create' ? ' cicd-button-primary' : ''),
          type: 'button',
          onClick: toggleCreate,
          title: '从 DeepSeek Harness 工作区或 Git 仓库新建项目',
        }, '+ 新建'),
        h('span', { 'aria-hidden': 'true' }, '›'),
        h('span', null, viewLabelMap[view] || '运行与总览'),
        view === 'run' && selectedRunId
          ? h('span', { title: selectedRunId }, '› ', h('span', { className: 'cicd-mono' }, shortId(selectedRunId, 14)))
          : null,
        h('span', { style: { flex: '1 1 auto' } }),
        h('button', {
          className: 'cicd-topbar-id',
          type: 'button',
          onClick: () => goView('rbac'),
          title: '当前身份与权限角色（点击管理成员与 API 令牌）',
        }, identityLabel),
        h('button', {
          className: 'cicd-button cicd-button-sm cicd-palette-open',
          type: 'button',
          title: '命令面板（⌘K / Ctrl+K）',
          onClick: () => setPalette(true),
        }, '⌘K'),
        h('button', {
          className: 'cicd-button cicd-button-sm cicd-route-copy' + (copiedLink ? ' is-copied' : ''),
          type: 'button',
          title: '把当前视图（含日志行定位）的地址复制到剪贴板',
          onClick: () => {
            const deep = deepLink.current
            const sameRun = deep.runId && deep.runId === selectedRunId
            const hash = buildHash({
              project: projectId,
              view,
              runId: selectedRunId,
              target: targetName,
              step: sameRun ? deep.step : '',
              line: sameRun ? deep.line : '',
            })
            const link = (typeof window !== 'undefined' && window.location ? window.location.href.split('#')[0] : '') + hash
            const done = () => {
              setCopiedLink(true)
              if (copyTimer.current) clearTimeout(copyTimer.current)
              copyTimer.current = setTimeout(() => { copyTimer.current = null; setCopiedLink(false) }, 1800)
            }
            const fail = () => setAction({ status: 'error', message: '复制失败，请手动复制地址栏', error: null })
            try {
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(link).then(done, fail)
                return
              }
            } catch (error) {
              // 非安全上下文没有 clipboard，退回到提示用户手动复制
            }
            fail()
          },
        }, copiedLink ? '已复制 ✓' : '复制链接'),
        h('button', {
          className: 'cicd-button cicd-button-sm cicd-lang-btn',
          type: 'button',
          title: lang === 'en' ? 'Switch Language (中文 / English)' : '切换语言（中文 / English）',
          onClick: () => setLangPref(lang === 'en' ? 'zh' : 'en'),
        }, lang === 'en' ? '中文' : 'EN'),
        h('button', {
          className: 'cicd-button cicd-button-sm cicd-refresh',
          type: 'button',
          onClick: refreshAll,
          disabled: projects.status === 'loading',
        }, projects.status === 'loading' ? '刷新中…' : '刷新'))

      const paletteNode = h(CommandPalette, {
        open: palette,
        items: paletteItems,
        onClose: () => setPalette(false),
        onRun: (item) => { if (item && typeof item.run === 'function') item.run() },
      })

      const main = h('div', { className: 'cicd-main' },
        routeBar,
        toolbar,
        subTabBar,
        guideStrip,
        dirtyGuardBar,
        actionBar,
        prodGuardBar,
        h('div', { className: 'cicd-view-stage', key: 'stage-' + view }, body))

      return h('div', { className: 'cicd-page', 'data-dsh-cicd-page': '' },
        h('div', { className: 'cicd-shell' }, nav, main),
        paletteNode,
        h('div', { className: 'cicd-footer' },
          '数据来自 Host 的 /api/plugins/cicd/*；命令在 Host 本机执行，部署经 dsh-remote 的 SSH 通道送达目标机。'))
    }

    /** 左侧栏全局面板页（`main` 槽的 keyed 页面）。 */
    function CicdPanelPage() {
      return h('div', { className: 'cicd-panel', 'data-dsh-panel-view': PANEL_ID }, h(CicdPage))
    }

    /** 左侧栏字形：把 packages/dsh-cicd/icon.svg 的环状节点造型重画成 16×16。 */
    function CicdPanelIcon({ size }) {
      const edge = typeof size === 'number' && Number.isFinite(size) ? size : 16
      return h('svg', {
        'data-dsh-panel-entry': PANEL_ID,
        viewBox: '0 0 16 16',
        width: edge,
        height: edge,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        style: { display: 'block' },
      },
      h('circle', { cx: 3.6, cy: 8, r: 1.9 }),
      h('circle', { cx: 8, cy: 3.4, r: 1.6 }),
      h('circle', { cx: 8, cy: 12.6, r: 1.6 }),
      h('circle', { cx: 12.4, cy: 8, r: 1.9 }),
      h('path', { d: 'M5.2 7.1 6.9 4.6' }),
      h('path', { d: 'M5.2 8.9 6.9 11.4' }),
      h('path', { d: 'M9.1 4.6 10.8 7.1' }),
      h('path', { d: 'M9.1 11.4 10.8 8.9' }),
      h('path', { d: 'M5.5 8h5' }))
    }

    /** 视图页自己管理样式：apply 里注册，卸载时删除。 */
    function installStyles() {
      if (typeof document === 'undefined') return () => {}
      const existing = document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`)
      if (existing) return () => {}
      const tag = document.createElement('style')
      tag.dataset.plugin = '@hongmaple0820/dsh-cicd'
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
      return () => {
        tag.remove()
      }
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        dshHostClientCtx = ctx
        ctx.effect(() => () => {
          if (dshHostClientCtx === ctx) dshHostClientCtx = null
          dshSessionsSvc = null
          dshUiWorkspaceSvc = null
          dshLayoutSvc = null
        }, 'dsh-cicd: client ctx ref')
        ctx.effect(() => installStyles(), 'dsh-cicd: page styles')

        // 遵循 DeepSeek Harness 官方 Cordis 可选服务注入规范（与 dsh-sidebar-layout / dsh-media-desk 对齐）
        if (typeof ctx.inject === 'function') {
          try {
            ctx.inject(['sessions'], (subCtx) => {
              dshSessionsSvc = subCtx.sessions || subCtx.get?.('sessions') || null
              subCtx.effect?.(() => () => { dshSessionsSvc = null })
            })
          } catch (error) { /* optional service */ }
          try {
            ctx.inject(['uiWorkspace'], (subCtx) => {
              dshUiWorkspaceSvc = subCtx.uiWorkspace || subCtx.get?.('uiWorkspace') || null
              subCtx.effect?.(() => () => { dshUiWorkspaceSvc = null })
            })
          } catch (error) { /* optional service */ }
          try {
            ctx.inject(['layout'], (subCtx) => {
              dshLayoutSvc = subCtx.layout || subCtx.get?.('layout') || null
              subCtx.effect?.(() => () => { dshLayoutSvc = null })
            })
          } catch (error) { /* optional service */ }
          // 若用户启用了 dsh-better-sidebar，顺带注册原生工作台页签（与 dsh-media-desk 一致）。
          try {
            ctx.inject(['betterSidebar'], (subCtx) => {
              const bs = subCtx.betterSidebar || subCtx.get?.('betterSidebar')
              if (bs && typeof bs.registerTab === 'function') {
                subCtx.effect?.(() => bs.registerTab({
                  id: PANEL_ID + ':workbench',
                  title: () => (getActiveLang() === 'en' ? 'Pipelines' : '流水线'),
                  description: () => (getActiveLang() === 'en' ? EN_DICT['构建、多机发布、审批、构建主机与 RBAC 权限管理'] : '构建、多机发布、审批、构建主机与 RBAC 权限管理'),
                  icon: (size) => h(CicdPanelIcon, { size }),
                  order: 70,
                  single: true,
                  component: CicdPanelPage,
                }), 'dsh-cicd: better-sidebar tab')
              }
            })
          } catch (error) { /* optional plugin */ }
        }

        // 不再注册 conversation.view（与 dsh-aihot / SPEC.md §4 一致）：会话内 View 与宿主 composer
        // 同属 conversation.content，整页应用放进去下面永远跟着聊天输入框；keyed 'main' 槽才是独立页面。
        // 顺带避开 shell 按会话持久化「当前 View」的坑：曾点进来的会话不会每次都被带回本页。

        // 左侧栏全局面板行：只提供字形，行框 / label / 高亮 / 折叠都属于 shell。
        ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 70,
          label: () => (getActiveLang() === 'en' ? 'Pipelines' : '流水线'),
        }, CicdPanelIcon)), 'dsh-cicd: pipeline sidebar row')

        // 中心列页面本体：`main` 槽按 key 选面板，只有选中时才挂载。
        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, CicdPanelPage)), 'dsh-cicd: pipeline panel page')
      },
      internals: { detectHostLang, loadLangPref, getActiveLang, translateUiText, EN_DICT },
    }
  },
})