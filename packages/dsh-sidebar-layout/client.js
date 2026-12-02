/**
 * @hongmaple0820/dsh-sidebar-layout · Client v2.0（侧栏调度台 · Sidebar Mission Control）
 *
 * 五大能力（全部原生融合 `--dsw-*` token，渐进增强，卸载 100% 无痕回滚）：
 * 1. 空间与布局引擎：导航区与工作区分开滚动 + 可拖拽水平分隔条（百分比记忆 / 双击重置 / 边缘吸附 / 键盘微调）
 *    + 导航区滚动边界透明羽化（mask-image）+ 双向折叠（工作区含会话计数与待处理红点）+ 紧凑密度模式。
 * 2. 导航区效率升级：「标准列表 / 紧凑双列 / 图标 Dock」一键切换 + 面板置顶排序 & 低频隐藏收纳 + 安全全局快捷键。
 * 3. 会话状态雷达：实时接入 `ctx.sessions` & `ctx.uiSession`，提供标题+正文全文搜索、按状态筛选胶囊
 *    （全部 / 需处理 / 运行中 / 已完成 / 异常）、真实可用排序（变更时间 / 状态优先 / 原生列表）、
 *    以及优化后的按日期分组视图（活跃/待处理穿透置顶 + 单组折叠 + 组头状态计数 + 相对变更时间）。
 * 4. 左下角持久化状态提醒栈：挂载于官方 `shell.overlay`（或独立浮层回落），监听完成/异常/待审批/待提问跃迁，
 *    绝不自动消失（需人为关闭），支持一键 `openSession` 跳转、直接「允许/拒绝」审批、单题快捷回答与卡片内直接发消息回复。
 * 5. 工程加固：双层收敛 `MutationObserver`（定位侧栏后停止深度观察 body）、零泄漏卸载、中英自动适配、跨标签同步。
 */
window.__ModuleLoader__.load({
  id: '@hongmaple0820/dsh-sidebar-layout',
  factory(require) {
    let React = null
    try {
      React = require('react')
    } catch {
      React = null
    }

    const PLUGIN_ID = '@hongmaple0820/dsh-sidebar-layout'
    const STYLE_ID = '@hongmaple0820/dsh-sidebar-layout/layout.css'
    const STORAGE_PREFIX = 'dsh-sidebar-layout.'
    const KEYS = {
      wsCollapsed: STORAGE_PREFIX + 'workspace-collapsed',
      navCollapsed: STORAGE_PREFIX + 'nav-collapsed',
      splitRatio: STORAGE_PREFIX + 'split-ratio',
      navMode: STORAGE_PREFIX + 'nav-mode', // 'list' | 'grid2' | 'dock'
      density: STORAGE_PREFIX + 'density', // 'normal' | 'compact'
      panelPrefs: STORAGE_PREFIX + 'panel-prefs', // { pinned: string[], hidden: string[] }
      radarPrefs: STORAGE_PREFIX + 'radar-prefs', // { mode, sortBy, statusFilter, dateGroup, pinActive, collapsedGroups }
      alertsMuted: STORAGE_PREFIX + 'alerts-muted',
    }

    const ATTRS = {
      wsCollapsed: 'data-dswl-collapsed',
      navCollapsed: 'data-dswl-nav-collapsed',
      navMode: 'data-dswl-nav-mode',
      density: 'data-dswl-density',
      radarActive: 'data-dswl-radar-active',
      dragging: 'data-dswl-dragging',
      navGuarded: 'data-dswl-nav',
      navFade: 'data-dswl-fade',
      panelKey: 'data-dswl-panel-key',
      panelPinned: 'data-dswl-panel-pinned',
      panelHidden: 'data-dswl-panel-hidden',
    }

    const SPLIT_DEFAULTS = {
      minNavPx: 44,
      minWorkspacePx: 140,
      collapseNavThresholdPx: 54,
      collapseWorkspaceThresholdPx: 88,
      defaultRatio: 0.36,
      minRatio: 0.12,
      maxRatio: 0.82,
    }

    const STATUS_PRIORITY = {
      approval: 0,
      question: 1,
      error: 2,
      running: 3,
      done: 4,
      idle: 5,
    }

    const ALERT_PRIORITIES = {
      approval: 0,
      error: 1,
      question: 2,
      done: 3,
    }

    const I18N = {
      zh: {
        expandWs: '展开工作区会话',
        collapseWs: '折叠工作区会话',
        expandNav: '展开导航菜单',
        collapseNav: '折叠导航菜单',
        navTitle: '应用导航',
        splitterLabel: '拖动调整导航区与工作区高度（双击重置）',
        modeList: '列表视图',
        modeGrid2: '紧凑双列',
        modeDock: '图标 Dock',
        modeSwitchTitle: '切换导航视图（Alt+D）',
        densityCompact: '紧凑密度',
        densityNormal: '标准密度',
        managePanels: '置顶与隐藏面板',
        panelPinned: '已置顶',
        panelPin: '置顶',
        panelHide: '隐藏',
        panelShow: '显示',
        hiddenCount: (n) => `已隐藏 ${n}`,
        showAllPanels: '全部显示',
        resetPanels: '恢复默认',
        searchPlaceholder: '搜索会话标题或内容… (Alt+/)',
        clearSearch: '清除搜索',
        sortUpdated: '变更时间',
        sortStatus: '状态优先',
        sortNative: '原生列表',
        sortCycleTitle: '切换排序方式',
        dateViewTitle: '按日期分组视图',
        pinActiveTitle: '活跃/待处理穿透置顶',
        filterAll: '全部',
        filterAttention: '需处理',
        filterRunning: '运行中',
        filterDone: '完成',
        filterError: '异常',
        groupActive: '活跃 / 待处理',
        groupToday: '今天',
        groupYesterday: '昨天',
        groupWeek: '近 7 天',
        groupEarlier: '更早',
        statusApproval: '待审批',
        statusQuestion: '待回复',
        statusError: '异常',
        statusRunning: '运行中',
        statusDone: '已完成',
        emptyRadar: '当前筛选下没有匹配的会话',
        searching: '正在检索会话正文…',
        backNative: '切回原生',
        alertApproval: '需要审批',
        alertQuestion: '等待回复',
        alertError: '会话异常',
        alertDone: '任务完成',
        jumpToSession: '跳转会话',
        allowOnce: '允许一次',
        reject: '拒绝',
        quickReplyPlaceholder: '直接回复此会话… Enter 发送',
        send: '发送',
        sending: '发送中…',
        sent: '已发送',
        dismiss: '关闭',
        dismissAll: '全部关闭',
        muteAlerts: '暂停弹窗提醒',
        unmuteAlerts: '恢复弹窗提醒',
        moreAlerts: (n) => `还有 ${n} 条待处理提醒`,
        collapseAlerts: '收起多余提醒',
        multiQuestionHint: '含多个问题，建议跳转完整回答',
        submitAnswer: '提交回答',
        customReply: '自定义回复…',
        noSessionsApi: '等待会话服务就绪…',
      },
      en: {
        expandWs: 'Expand workspace sessions',
        collapseWs: 'Collapse workspace sessions',
        expandNav: 'Expand navigation',
        collapseNav: 'Collapse navigation',
        navTitle: 'Panels',
        splitterLabel: 'Drag to resize navigation and workspace (double-click to reset)',
        modeList: 'List view',
        modeGrid2: '2-col compact',
        modeDock: 'Icon Dock',
        modeSwitchTitle: 'Switch navigation layout (Alt+D)',
        densityCompact: 'Compact density',
        densityNormal: 'Normal density',
        managePanels: 'Pin & hide panels',
        panelPinned: 'Pinned',
        panelPin: 'Pin',
        panelHide: 'Hide',
        panelShow: 'Show',
        hiddenCount: (n) => `${n} hidden`,
        showAllPanels: 'Show all',
        resetPanels: 'Reset',
        searchPlaceholder: 'Search sessions & messages… (Alt+/)',
        clearSearch: 'Clear search',
        sortUpdated: 'Updated',
        sortStatus: 'Status',
        sortNative: 'Native',
        sortCycleTitle: 'Switch sort order',
        dateViewTitle: 'Group by date',
        pinActiveTitle: 'Pin active & pending items to top',
        filterAll: 'All',
        filterAttention: 'Action',
        filterRunning: 'Running',
        filterDone: 'Done',
        filterError: 'Error',
        groupActive: 'Active & Action Needed',
        groupToday: 'Today',
        groupYesterday: 'Yesterday',
        groupWeek: 'Last 7 days',
        groupEarlier: 'Earlier',
        statusApproval: 'Approval',
        statusQuestion: 'Reply',
        statusError: 'Error',
        statusRunning: 'Running',
        statusDone: 'Done',
        emptyRadar: 'No sessions match current filter',
        searching: 'Searching message content…',
        backNative: 'Native view',
        alertApproval: 'Approval Needed',
        alertQuestion: 'Reply Needed',
        alertError: 'Session Error',
        alertDone: 'Completed',
        jumpToSession: 'Open',
        allowOnce: 'Allow once',
        reject: 'Reject',
        quickReplyPlaceholder: 'Quick reply to session… Enter to send',
        send: 'Send',
        sending: 'Sending…',
        sent: 'Sent',
        dismiss: 'Dismiss',
        dismissAll: 'Clear all',
        muteAlerts: 'Mute popups',
        unmuteAlerts: 'Unmute popups',
        moreAlerts: (n) => `+${n} more pending alerts`,
        collapseAlerts: 'Show fewer',
        multiQuestionHint: 'Multiple questions — open session to answer',
        submitAnswer: 'Submit',
        customReply: 'Custom reply…',
        noSessionsApi: 'Waiting for session service…',
      },
    }

    const getLang = () => {
      try {
        const raw = document.documentElement?.lang || navigator?.language || 'zh'
        return String(raw).toLowerCase().startsWith('en') ? 'en' : 'zh'
      } catch {
        return 'zh'
      }
    }
    const tr = (key, ...args) => {
      const dict = I18N[getLang()] || I18N.zh
      const val = dict[key] ?? I18N.zh[key] ?? key
      return typeof val === 'function' ? val(...args) : val
    }

    /* ── SVG Icons (clean 14px stroke icons) ── */
    const ICON = {
      chevron: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6.5 8 10.5 12 6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      list: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4.5h10M3 8h10M3 11.5h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
      grid2: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.5" y="3" width="4.5" height="4" rx="1" stroke="currentColor" stroke-width="1.3"/><rect x="9" y="3" width="4.5" height="4" rx="1" stroke="currentColor" stroke-width="1.3"/><rect x="2.5" y="9" width="4.5" height="4" rx="1" stroke="currentColor" stroke-width="1.3"/><rect x="9" y="9" width="4.5" height="4" rx="1" stroke="currentColor" stroke-width="1.3"/></svg>',
      dock: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.5" y="3.5" width="3" height="3" rx=".8" fill="currentColor"/><rect x="6.5" y="3.5" width="3" height="3" rx=".8" fill="currentColor"/><rect x="10.5" y="3.5" width="3" height="3" rx=".8" fill="currentColor"/><rect x="2.5" y="9" width="3" height="3" rx=".8" fill="currentColor"/><rect x="6.5" y="9" width="3" height="3" rx=".8" fill="currentColor"/><rect x="10.5" y="9" width="3" height="3" rx=".8" fill="currentColor"/></svg>',
      pin: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 2.5h4l-.6 4 2.1 2v1H8.7V13.5L8 14.2l-.7-.7V9.5H4.5v-1l2.1-2L6 2.5Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/></svg>',
      density: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 3.5h10M3 6.5h10M3 9.5h10M3 12.5h10" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>',
      search: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.4"/><path d="m10.5 10.5 3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
      close: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4.5 4.5 7 7m0-7-7 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
      sort: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M5 3v10m0 0-2.2-2.2M5 13l2.2-2.2M11 13V3m0 0L8.8 5.2M11 3l2.2 2.2" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      calendar: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.5" y="3.5" width="11" height="10" rx="1.8" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 2v2.5M10.5 2v2.5M2.5 6.8h11" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
      bell: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.5a3.5 3.5 0 0 0-3.5 3.5v2.3L3.3 10.5h9.4l-1.2-2.2V6A3.5 3.5 0 0 0 8 2.5Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M6.6 12.2a1.5 1.5 0 0 0 2.8 0" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
      bellOff: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 2.5 13.5 13.5M6.2 3.1A3.5 3.5 0 0 1 11.5 6v2.3l.8 1.4M4.5 6v2.3L3.3 10.5h6.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      arrowUpRight: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M5 11 11 5m0 0H6.5M11 5v4.5" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    }

    /* ── Safe Storage Helpers ── */
    const readStr = (key, fallback = '') => {
      try {
        const v = window.localStorage.getItem(key)
        return v === null ? fallback : v
      } catch {
        return fallback
      }
    }
    const writeStr = (key, value) => {
      try {
        window.localStorage.setItem(key, String(value))
      } catch { /* ignore private-mode quota */ }
    }
    const readJson = (key, fallback) => {
      try {
        const raw = window.localStorage.getItem(key)
        if (!raw) return fallback
        const parsed = JSON.parse(raw)
        return parsed && typeof parsed === 'object' ? parsed : fallback
      } catch {
        return fallback
      }
    }
    const writeJson = (key, value) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch { /* ignore */ }
    }

    /* ── Core Pure Helpers (synchronized with lib/radar-core.js) ── */
    const resolveApprovalReason = (pending, lang) => {
      if (!pending) return ''
      const dr = pending.displayReason
      if (dr && typeof dr === 'object') {
        const shortLang = String(lang || 'zh').toLowerCase().split('-')[0]
        if (typeof dr[lang] === 'string' && dr[lang].trim()) return dr[lang].trim()
        if (typeof dr[shortLang] === 'string' && dr[shortLang].trim()) return dr[shortLang].trim()
        if (typeof dr.en === 'string' && dr.en.trim()) return dr.en.trim()
      }
      if (typeof pending.reason === 'string' && pending.reason.trim()) return pending.reason.trim()
      if (typeof pending.toolName === 'string' && pending.toolName.trim()) return pending.toolName.trim()
      return ''
    }

    const deriveSessionRadarState = (summary, uiStatus, errorRecord) => {
      const pending = uiStatus?.pendingInteraction
      if (pending) {
        if (pending.kind === 'approval') {
          return {
            status: 'approval',
            needsAttention: true,
            pendingKind: 'approval',
            pendingKey: pending.key || `approval:${summary?.id || ''}`,
            pendingObj: pending,
            detail: resolveApprovalReason(pending, getLang()),
            toolName: pending.toolName || '',
          }
        }
        if (pending.kind === 'question' || pending.kind === 'plan-review') {
          const firstQ = Array.isArray(pending.questions) ? pending.questions[0] : undefined
          return {
            status: 'question',
            needsAttention: true,
            pendingKind: pending.kind,
            pendingKey: pending.key || `question:${summary?.id || ''}`,
            pendingObj: pending,
            detail: firstQ?.question || firstQ?.header || '',
            toolName: pending.kind === 'plan-review' ? 'plan-review' : 'ask_user',
          }
        }
      }
      const errMsg = errorRecord?.message || ''
      if (errMsg && (!summary?.running || errorRecord.active !== false)) {
        return {
          status: 'error',
          needsAttention: true,
          pendingKind: null,
          pendingKey: null,
          pendingObj: null,
          detail: errMsg,
          toolName: '',
        }
      }
      const running = uiStatus?.running ?? Boolean(summary?.running)
      if (running) {
        return { status: 'running', needsAttention: false, pendingKind: null, pendingKey: null, pendingObj: null, detail: '', toolName: '' }
      }
      if (uiStatus?.completionUnread) {
        return { status: 'done', needsAttention: false, pendingKind: null, pendingKey: null, pendingObj: null, detail: '', toolName: '' }
      }
      return { status: 'idle', needsAttention: false, pendingKind: null, pendingKey: null, pendingObj: null, detail: '', toolName: '' }
    }

    const countRadarStatuses = (entries) => {
      const counts = { all: 0, attention: 0, approval: 0, question: 0, running: 0, done: 0, error: 0 }
      for (const item of entries) {
        if (item.blank) continue
        counts.all += 1
        if (item.status === 'approval') { counts.approval += 1; counts.attention += 1 }
        else if (item.status === 'question') { counts.question += 1; counts.attention += 1 }
        else if (item.status === 'error') { counts.error += 1; counts.attention += 1 }
        else if (item.status === 'running') counts.running += 1
        else if (item.status === 'done') counts.done += 1
      }
      return counts
    }

    const filterAndSortSessions = (entries, opts) => {
      const statusFilter = opts.statusFilter || 'all'
      const sortBy = opts.sortBy || 'updated'
      const q = String(opts.query || '').trim().toLowerCase()
      const snippetMap = opts.searchSnippets instanceof Map ? opts.searchSnippets : null
      const filtered = []
      for (const item of entries) {
        if (item.blank) continue
        if (statusFilter === 'attention') {
          if (item.status !== 'approval' && item.status !== 'question' && item.status !== 'error') continue
        } else if (statusFilter !== 'all' && item.status !== statusFilter) {
          continue
        }
        let snippet = ''
        if (q) {
          const title = String(item.displayTitle || item.title || item.id || '').toLowerCase()
          const cwd = String(item.cwd || '').toLowerCase()
          const detail = String(item.detail || '').toLowerCase()
          const hit = snippetMap ? snippetMap.get(item.id) : undefined
          if (!title.includes(q) && !cwd.includes(q) && !detail.includes(q) && !String(item.id || '').toLowerCase().includes(q) && !hit) continue
          snippet = hit || ''
        }
        filtered.push(snippet ? { ...item, snippet } : item)
      }
      filtered.sort((a, b) => {
        if (sortBy === 'status') {
          const pa = STATUS_PRIORITY[a.status] ?? 9
          const pb = STATUS_PRIORITY[b.status] ?? 9
          if (pa !== pb) return pa - pb
        }
        const dt = (b.updatedAt || 0) - (a.updatedAt || 0)
        if (dt !== 0) return dt
        const pa = STATUS_PRIORITY[a.status] ?? 9
        const pb = STATUS_PRIORITY[b.status] ?? 9
        if (pa !== pb) return pa - pb
        return String(a.id).localeCompare(String(b.id))
      })
      return filtered
    }

    const groupSessionsByDate = (entries, now, pinActive) => {
      const startOfToday = new Date(now)
      startOfToday.setHours(0, 0, 0, 0)
      const todayMs = startOfToday.getTime()
      const yesterdayMs = todayMs - 86_400_000
      const weekMs = todayMs - 6 * 86_400_000
      const buckets = { active: [], today: [], yesterday: [], week: [], earlier: [] }
      for (const item of entries) {
        const isActive = item.status === 'approval' || item.status === 'question' || item.status === 'error' || item.status === 'running'
        if (pinActive && isActive) { buckets.active.push(item); continue }
        const ts = Number(item.updatedAt) || 0
        if (ts >= todayMs) buckets.today.push(item)
        else if (ts >= yesterdayMs) buckets.yesterday.push(item)
        else if (ts >= weekMs) buckets.week.push(item)
        else buckets.earlier.push(item)
      }
      const groups = []
      for (const key of ['active', 'today', 'yesterday', 'week', 'earlier']) {
        if (buckets[key].length === 0) continue
        let attentionCount = 0
        let runningCount = 0
        for (const item of buckets[key]) {
          if (item.status === 'approval' || item.status === 'question' || item.status === 'error') attentionCount += 1
          else if (item.status === 'running') runningCount += 1
        }
        groups.push({ key, items: buckets[key], count: buckets[key].length, attentionCount, runningCount })
      }
      return groups
    }

    const formatRelativeTime = (timestamp, now, lang) => {
      const ts = Number(timestamp)
      if (!Number.isFinite(ts) || ts <= 0) return ''
      const diffSec = Math.max(0, Math.floor((now - ts) / 1000))
      const isEn = lang === 'en'
      if (diffSec < 45) return isEn ? 'now' : '刚刚'
      const diffMin = Math.floor(diffSec / 60)
      if (diffMin < 60) return isEn ? `${diffMin}m` : `${diffMin}分`
      const diffHour = Math.floor(diffMin / 60)
      if (diffHour < 24) return isEn ? `${diffHour}h` : `${diffHour}时`
      const diffDay = Math.floor(diffHour / 24)
      if (diffDay < 30) return isEn ? `${diffDay}d` : `${diffDay}天`
      const d = new Date(ts)
      return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }

    const computeSplitDrag = (pointerClientY, viewportTop, viewportHeight) => {
      const height = Math.max(1, Number(viewportHeight) || 1)
      const relY = pointerClientY - viewportTop
      const remainingBottom = height - relY
      if (relY <= SPLIT_DEFAULTS.collapseNavThresholdPx) return { snap: 'collapse-nav', ratio: SPLIT_DEFAULTS.minRatio }
      if (remainingBottom <= SPLIT_DEFAULTS.collapseWorkspaceThresholdPx) return { snap: 'collapse-workspace', ratio: SPLIT_DEFAULTS.maxRatio }
      const minByPx = SPLIT_DEFAULTS.minNavPx / height
      const maxByPx = Math.max(minByPx, (height - SPLIT_DEFAULTS.minWorkspacePx) / height)
      const clamped = Math.max(Math.max(SPLIT_DEFAULTS.minRatio, minByPx), Math.min(Math.min(SPLIT_DEFAULTS.maxRatio, maxByPx), relY / height))
      return { snap: 'none', ratio: Math.round(clamped * 1000) / 1000 }
    }

    const computePanelPresentation = (panelKeys, prefs) => {
      const pinned = Array.isArray(prefs?.pinned) ? prefs.pinned : []
      const hidden = new Set(Array.isArray(prefs?.hidden) ? prefs.hidden : [])
      const pinIndex = new Map()
      pinned.forEach((k, idx) => { if (!pinIndex.has(k)) pinIndex.set(k, idx) })
      let hiddenCount = 0
      const items = panelKeys.map((key, idx) => {
        const isHidden = hidden.has(key)
        const isPinned = pinIndex.has(key)
        if (isHidden) hiddenCount += 1
        return { key, isPinned, isHidden, order: isPinned ? -(1000 - pinIndex.get(key)) : idx }
      })
      return { items, hiddenCount }
    }

    const diffAlertTransitions = (prevById, nextEntries, opts) => {
      const events = []
      if (opts.muted) return events
      const now = opts.now || Date.now()
      for (const next of nextEntries) {
        if (next.blank) continue
        const prev = prevById.get(next.id)
        const isViewing = Boolean(opts.activeSessionId && opts.activeSessionId === next.id && opts.isWindowVisible)
        if (opts.isBaseline) {
          if (opts.surfaceLiveOnBoot && !isViewing && (next.status === 'approval' || next.status === 'question')) {
            events.push({
              id: `${next.id}:${next.status}:${next.pendingKey || now}`,
              sessionId: next.id,
              kind: next.status,
              title: next.displayTitle || next.title || next.id,
              detail: next.detail || '',
              toolName: next.toolName || '',
              pendingKey: next.pendingKey || null,
              createdAt: now,
            })
          }
          continue
        }
        if (next.status === 'approval' || next.status === 'question') {
          const same = prev && prev.status === next.status && prev.pendingKey && prev.pendingKey === next.pendingKey
          if (!same && !isViewing) {
            events.push({
              id: `${next.id}:${next.status}:${next.pendingKey || now}`,
              sessionId: next.id,
              kind: next.status,
              title: next.displayTitle || next.title || next.id,
              detail: next.detail || '',
              toolName: next.toolName || '',
              pendingKey: next.pendingKey || null,
              createdAt: now,
            })
          }
          continue
        }
        if (next.status === 'error') {
          const same = prev && prev.status === 'error' && prev.detail === next.detail
          if (!same && !isViewing) {
            events.push({
              id: `${next.id}:error:${now}`,
              sessionId: next.id,
              kind: 'error',
              title: next.displayTitle || next.title || next.id,
              detail: next.detail || '',
              toolName: '',
              pendingKey: null,
              createdAt: now,
            })
          }
          continue
        }
        const fromRun = Boolean(prev && prev.status === 'running' && (next.status === 'done' || next.status === 'idle'))
        const newDone = Boolean(next.status === 'done' && (!prev || prev.status !== 'done'))
        if ((fromRun || newDone) && !isViewing) {
          events.push({
            id: `${next.id}:done:${now}`,
            sessionId: next.id,
            kind: 'done',
            title: next.displayTitle || next.title || next.id,
            detail: next.detail || '',
            toolName: '',
            pendingKey: null,
            createdAt: now,
          })
        }
      }
      return events
    }

    const mergeAlertStack = (currentStack, newEvents, maxEntries = 30) => {
      if (!newEvents || newEvents.length === 0) return currentStack
      const next = [...currentStack]
      for (const ev of newEvents) {
        const idx = next.findIndex((item) => {
          if (item.sessionId !== ev.sessionId) return false
          if (ev.pendingKey && item.pendingKey === ev.pendingKey) return true
          return item.kind === ev.kind || (ev.kind !== 'done' && item.kind === 'done')
        })
        if (idx >= 0) next[idx] = { ...ev, id: next[idx].id }
        else next.unshift(ev)
      }
      next.sort((a, b) => {
        const pa = ALERT_PRIORITIES[a.kind] ?? 9
        const pb = ALERT_PRIORITIES[b.kind] ?? 9
        if (pa !== pb) return pa - pb
        return (b.createdAt || 0) - (a.createdAt || 0)
      })
      return next.slice(0, maxEntries)
    }

    const shortPathName = (cwd) => {
      if (!cwd) return ''
      const clean = String(cwd).replace(/[\\/]+$/, '')
      const parts = clean.split(/[\\/]/)
      return parts[parts.length - 1] || clean
    }

    const isEditableTarget = (el) => {
      if (!el || el.nodeType !== 1) return false
      const tag = el.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
      if (el.isContentEditable) return true
      if (tag === 'PRE' && el.getAttribute('tabindex') !== null) return true
      return Boolean(el.closest && el.closest('[contenteditable="true"], .xterm, [role="textbox"]'))
    }

    /* ── Stylesheet (100% --dsw-* semantic tokens + smooth micro-motion) ── */
    const CSS = `
:root {
  --dswl-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --dswl-c-approval: var(--dsw-alias-state-warn-primary, #d97706);
  --dswl-c-question: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #2563eb));
  --dswl-c-error: var(--dsw-alias-state-error-primary, #dc2626);
  --dswl-c-running: var(--dsw-alias-brand-primary, var(--dsw-alias-state-business-primary, #3b82f6));
  --dswl-c-done: var(--dsw-alias-state-success-primary, #16a34a);
}

/* 1) Core split-scroll viewport */
[data-sidebar-scrollport] {
  display: flex !important;
  flex-direction: column !important;
  align-content: stretch !important;
  overflow: hidden !important;
  position: relative;
}

/* 1a) Subtle nav mini-bar (compact header above nav) */
.dswl-nav-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 2px 6px 3px 10px;
  min-height: 22px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
  user-select: none;
}
.dswl-nav-bar-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 500;
  letter-spacing: 0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.dswl-nav-bar-title:hover { color: var(--dsw-alias-label-primary); }
.dswl-nav-bar-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  opacity: 0.72;
  transition: opacity 140ms ease;
}
[data-sidebar-scrollport]:hover .dswl-nav-bar-actions,
.dswl-nav-bar:focus-within .dswl-nav-bar-actions {
  opacity: 1;
}
.dswl-icon-btn {
  appearance: none;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 22px;
  height: 22px;
  padding: 0 4px;
  border: 0;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, transform 90ms ease;
}
.dswl-icon-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dswl-icon-btn:active { transform: scale(0.95); }
.dswl-icon-btn[aria-pressed="true"],
.dswl-icon-btn.is-active {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary));
}
.dswl-icon-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dswl-c-question));
  outline-offset: -2px;
}

/* 1b) Navigation region with dynamic height & transparent scroll fade masks */
[data-sidebar-scrollport] > nav {
  flex: 0 1 auto;
  min-height: 0;
  max-height: var(--dswl-nav-max, 36%);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  transition: max-height 120ms var(--dswl-ease);
}
[${ATTRS.dragging}="1"] [data-sidebar-scrollport] > nav {
  transition: none !important;
}
[data-sidebar-scrollport] > nav[${ATTRS.navFade}="bottom"] {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent 100%);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent 100%);
}
[data-sidebar-scrollport] > nav[${ATTRS.navFade}="top"] {
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 18px);
  mask-image: linear-gradient(to bottom, transparent 0%, #000 18px);
}
[data-sidebar-scrollport] > nav[${ATTRS.navFade}="both"] {
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 16px, #000 calc(100% - 16px), transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0%, #000 16px, #000 calc(100% - 16px), transparent 100%);
}

/* Custom panel pin/hide via flex ordering */
[data-sidebar-scrollport] > nav {
  display: flex !important;
  flex-direction: column;
}
[data-sidebar-scrollport] > nav > [${ATTRS.panelHidden}="1"] {
  display: none !important;
}
[data-sidebar-scrollport] > nav > [${ATTRS.panelPinned}="1"] {
  position: relative;
}
[data-sidebar-scrollport] > nav > [${ATTRS.panelPinned}="1"]::before {
  content: "";
  position: absolute;
  left: 2px;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 12px;
  border-radius: 2px;
  background: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  opacity: 0.7;
  pointer-events: none;
}

/* Nav layout modes: grid2 & dock */
[${ATTRS.navMode}="grid2"] [data-sidebar-scrollport] > nav {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px 4px;
  padding: 2px 6px 4px;
  align-content: start;
}
[${ATTRS.navMode}="grid2"] [data-sidebar-scrollport] > nav > [class*="panelEntry"] {
  min-width: 0;
}
[${ATTRS.navMode}="grid2"] [data-sidebar-scrollport] > nav [class*="panelRow"] {
  padding-left: 7px !important;
  padding-right: 6px !important;
  min-height: 28px !important;
  gap: 6px !important;
}
[${ATTRS.navMode}="grid2"] [data-sidebar-scrollport] > nav [class*="panelTitle"] {
  font-size: 12px !important;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[${ATTRS.navMode}="grid2"] [data-sidebar-scrollport] > nav [class*="panelUnpin"] {
  display: none !important;
}

[${ATTRS.navMode}="dock"] [data-sidebar-scrollport] > nav {
  display: grid !important;
  grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
  gap: 4px;
  padding: 3px 8px 5px;
  align-content: start;
}
[${ATTRS.navMode}="dock"] [data-sidebar-scrollport] > nav > [class*="panelEntry"] {
  min-width: 0;
  justify-content: center;
}
[${ATTRS.navMode}="dock"] [data-sidebar-scrollport] > nav > [${ATTRS.panelPinned}="1"]::before {
  left: 50%;
  top: 2px;
  transform: translateX(-50%);
  width: 10px;
  height: 2px;
}
[${ATTRS.navMode}="dock"] [data-sidebar-scrollport] > nav [class*="panelRow"] {
  width: 100%;
  height: 34px !important;
  min-height: 34px !important;
  padding: 0 !important;
  justify-content: center !important;
  border-radius: var(--dsw-radius-sm, 8px);
}
[${ATTRS.navMode}="dock"] [data-sidebar-scrollport] > nav [class*="panelTitle"],
[${ATTRS.navMode}="dock"] [data-sidebar-scrollport] > nav [class*="panelUnpin"] {
  display: none !important;
}

/* Nav collapsed state */
[${ATTRS.navCollapsed}="1"] [data-sidebar-scrollport] > nav {
  display: none !important;
}
[${ATTRS.navCollapsed}="1"] .dswl-nav-collapse-btn svg {
  transform: rotate(-90deg);
}
.dswl-nav-collapse-btn svg {
  transition: transform 150ms var(--dswl-ease);
}

/* 1c) Resizable Splitter */
.dswl-splitter {
  flex: 0 0 auto;
  position: relative;
  height: 8px;
  margin: 1px 6px;
  cursor: ns-resize;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
  touch-action: none;
  border-radius: 4px;
}
.dswl-splitter::before {
  content: "";
  width: 100%;
  height: 1px;
  background: var(--dsw-alias-border-l2, rgba(128,128,128,0.2));
  transition: height 120ms ease, background-color 120ms ease, width 150ms var(--dswl-ease);
  border-radius: 99px;
}
.dswl-splitter:hover::before,
.dswl-splitter:focus-visible::before,
[${ATTRS.dragging}="1"] .dswl-splitter::before {
  height: 3px;
  width: 56%;
  background: var(--dsw-alias-brand-primary, var(--dswl-c-question));
}
.dswl-splitter:focus-visible {
  outline: none;
}
[${ATTRS.dragging}="1"],
[${ATTRS.dragging}="1"] * {
  cursor: ns-resize !important;
  user-select: none !important;
}

/* 1d) Workspace region */
[data-sidebar-scrollport] > [class*="regionArea"] {
  flex: 1 1 auto;
  min-height: 120px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
[data-sidebar-scrollport] [class*="regionArea"] > * {
  flex: 1 1 auto !important;
  max-height: none !important;
  min-height: 0;
}

/* Workspace collapsed state */
[${ATTRS.wsCollapsed}="1"] [data-sidebar-scrollport] > [class*="regionArea"] {
  flex: 0 0 auto !important;
  min-height: 0 !important;
}
[${ATTRS.wsCollapsed}="1"] [data-sidebar-scrollport] [class*="listArea"],
[${ATTRS.wsCollapsed}="1"] .dswl-radar-bar,
[${ATTRS.wsCollapsed}="1"] .dswl-radar-list {
  display: none !important;
}
[${ATTRS.wsCollapsed}="1"] [data-sidebar-scrollport] > nav {
  max-height: none !important;
  flex: 1 1 auto !important;
}

/* Workspace toggle button & collapsed count badges */
.dswl-ws-controls {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 2px;
}
.dswl-ws-count {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0 5px;
  height: 18px;
  border-radius: 99px;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.12));
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.dswl-ws-count.has-attention {
  background: color-mix(in srgb, var(--dswl-c-approval) 16%, transparent);
  color: var(--dswl-c-approval);
  font-weight: 600;
}
.dswl-ws-toggle {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
}
.dswl-ws-toggle:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dswl-ws-toggle svg {
  transition: transform 150ms var(--dswl-ease);
}
[${ATTRS.wsCollapsed}="1"] .dswl-ws-toggle svg {
  transform: rotate(-90deg);
}

/* 1e) Compact density mode */
[${ATTRS.density}="compact"] [data-sidebar-scrollport] > nav [class*="panelRow"] {
  min-height: 28px !important;
  padding-top: 2px !important;
  padding-bottom: 2px !important;
}
[${ATTRS.density}="compact"] [data-sidebar-scrollport] [class*="listArea"] button,
[${ATTRS.density}="compact"] [data-sidebar-scrollport] [class*="listArea"] [role="button"] {
  min-height: 26px !important;
  padding-top: 2px !important;
  padding-bottom: 2px !important;
}
[${ATTRS.density}="compact"] .dswl-radar-row {
  padding: 4px 8px;
}

/* 2) Panel Manager Popover */
.dswl-panel-popover {
  position: fixed;
  z-index: 9990;
  width: 236px;
  max-height: 320px;
  display: flex;
  flex-direction: column;
  border-radius: var(--dsw-radius-md, 10px);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  overflow: hidden;
  animation: dswl-pop 140ms var(--dswl-ease);
}
.dswl-panel-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px 6px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
  font-weight: 600;
  font-size: 12px;
}
.dswl-panel-pop-list {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dswl-panel-pop-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: var(--dsw-radius-sm, 6px);
}
.dswl-panel-pop-item:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dswl-panel-pop-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dswl-panel-pop-item.is-hidden .dswl-panel-pop-name {
  opacity: 0.48;
  text-decoration: line-through;
}
.dswl-mini-chip {
  appearance: none;
  border: 0.5px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  border-radius: 5px;
  height: 20px;
  padding: 0 6px;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.dswl-mini-chip:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dswl-mini-chip.is-on {
  border-color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, var(--dswl-c-question)) 10%, transparent);
}

/* 3) Session Radar Control Bar & List */
.dswl-radar-bar {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 4px 8px 6px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.14));
}
.dswl-radar-search-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.dswl-radar-search-wrap {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 6px 0 8px;
  border-radius: var(--dsw-radius-sm, 7px);
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,0.22));
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.06));
  color: var(--dsw-alias-label-tertiary);
  transition: border-color 140ms ease;
}
.dswl-radar-search-wrap:focus-within {
  border-color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  color: var(--dsw-alias-label-primary);
}
.dswl-radar-search-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
}
.dswl-radar-search-input::placeholder {
  color: var(--dsw-alias-label-tertiary);
}
.dswl-radar-pills {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
}
.dswl-pill {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 20px;
  padding: 0 6px;
  border-radius: 99px;
  border: 0.5px solid transparent;
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.08));
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.dswl-pill:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dswl-pill.is-zero {
  opacity: 0.56;
}
.dswl-pill.is-active {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, var(--dswl-c-question)) 14%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, var(--dswl-c-question)) 38%, transparent);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dswl-pill.is-attention:not(.is-zero) {
  color: var(--dswl-c-approval);
  background: color-mix(in srgb, var(--dswl-c-approval) 13%, transparent);
}
.dswl-pill.is-attention.is-active {
  border-color: var(--dswl-c-approval);
  color: var(--dswl-c-approval);
}
.dswl-pill.is-error:not(.is-zero) {
  color: var(--dswl-c-error);
  background: color-mix(in srgb, var(--dswl-c-error) 12%, transparent);
}
.dswl-pill-n {
  font-variant-numeric: tabular-nums;
  font-size: 10px;
  opacity: 0.85;
}

/* Hide native listArea cleanly when radar view is active */
[${ATTRS.radarActive}="1"] [data-sidebar-scrollport] [class*="regionArea"] [class*="listArea"] {
  display: none !important;
}
.dswl-radar-list {
  display: none;
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: 4px 6px 10px;
}
[${ATTRS.radarActive}="1"] .dswl-radar-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dswl-radar-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 4px 4px;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dswl-radar-meta-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dswl-group-head {
  appearance: none;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 6px 3px;
  margin-top: 3px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  border-radius: 5px;
}
.dswl-group-head:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
}
.dswl-group-head-left {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.dswl-group-head svg {
  transition: transform 140ms var(--dswl-ease);
}
.dswl-group-head[aria-expanded="false"] svg {
  transform: rotate(-90deg);
}
.dswl-group-head-badges {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.dswl-radar-row {
  appearance: none;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border: 0.5px solid transparent;
  border-radius: var(--dsw-radius-sm, 7px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12.5px;
  line-height: 17px;
  text-align: left;
  cursor: pointer;
  transition: background-color 110ms ease, border-color 110ms ease;
}
.dswl-radar-row:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dswl-radar-row.is-current {
  background: var(--dsw-alias-interactive-bg-hover);
  border-color: var(--dsw-alias-border-l2);
}
.dswl-radar-row-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dswl-radar-row-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 450;
}
.dswl-radar-row-time {
  flex: none;
  font-size: 10.5px;
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}
.dswl-radar-row-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 14px;
  font-size: 11px;
  line-height: 15px;
  color: var(--dsw-alias-label-tertiary);
  min-width: 0;
}
.dswl-radar-row-sub-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dswl-status-tag {
  flex: none;
  font-size: 10px;
  line-height: 15px;
  padding: 0 5px;
  border-radius: 4px;
  font-weight: 500;
}
.dswl-status-tag.is-approval { color: var(--dswl-c-approval); background: color-mix(in srgb, var(--dswl-c-approval) 14%, transparent); }
.dswl-status-tag.is-question { color: var(--dswl-c-question); background: color-mix(in srgb, var(--dswl-c-question) 14%, transparent); }
.dswl-status-tag.is-error { color: var(--dswl-c-error); background: color-mix(in srgb, var(--dswl-c-error) 14%, transparent); }
.dswl-status-tag.is-running { color: var(--dswl-c-running); background: color-mix(in srgb, var(--dswl-c-running) 14%, transparent); }
.dswl-status-tag.is-done { color: var(--dswl-c-done); background: color-mix(in srgb, var(--dswl-c-done) 14%, transparent); }

/* Status indicator dots */
.dswl-dot {
  position: relative;
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dsw-alias-label-tertiary);
  opacity: 0.4;
}
.dswl-dot.is-approval { background: var(--dswl-c-approval); opacity: 1; }
.dswl-dot.is-question { background: var(--dswl-c-question); opacity: 1; }
.dswl-dot.is-error { background: var(--dswl-c-error); opacity: 1; }
.dswl-dot.is-done { background: var(--dswl-c-done); opacity: 1; }
.dswl-dot.is-running { background: var(--dswl-c-running); opacity: 1; }
.dswl-dot.is-running::after {
  content: "";
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  border: 1.5px solid var(--dswl-c-running);
  opacity: 0;
  animation: dswl-pulse 2.1s var(--dswl-ease) infinite;
}
@keyframes dswl-pulse {
  0% { transform: scale(0.75); opacity: 0.65; }
  75% { transform: scale(1.65); opacity: 0; }
  100% { transform: scale(1.65); opacity: 0; }
}
.dswl-radar-empty {
  padding: 20px 10px;
  text-align: center;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}

/* 4) Bottom-Left Persistent Alert Stack (shell.overlay / fallback) */
.dswl-alert-stack {
  position: fixed;
  left: var(--dswl-alert-left, 274px);
  bottom: 18px;
  z-index: 9980;
  width: min(352px, calc(100vw - var(--dswl-alert-left, 274px) - 20px));
  max-width: 368px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  font-size: 12.5px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
}
.dswl-alert-stack-bar {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px;
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base));
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}
.dswl-alert-card {
  pointer-events: auto;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 11px 10px 14px;
  border-radius: var(--dsw-radius-md, 10px);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.18);
  overflow: hidden;
  animation: dswl-alert-in 180ms var(--dswl-ease);
}
.dswl-alert-card::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3.5px;
  background: var(--dswl-c-done);
}
.dswl-alert-card.is-approval::before { background: var(--dswl-c-approval); }
.dswl-alert-card.is-question::before { background: var(--dswl-c-question); }
.dswl-alert-card.is-error::before { background: var(--dswl-c-error); }
.dswl-alert-card.is-done::before { background: var(--dswl-c-done); }

.dswl-alert-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.dswl-alert-head-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dswl-alert-badge-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.dswl-alert-title {
  font-weight: 600;
  font-size: 12.5px;
  color: var(--dsw-alias-label-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.dswl-alert-title:hover {
  text-decoration: underline;
}
.dswl-alert-detail {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.dswl-alert-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dswl-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 25px;
  padding: 0 9px;
  border-radius: var(--dsw-radius-sm, 6px);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, opacity 120ms ease, transform 90ms ease;
}
.dswl-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dswl-btn:active:not(:disabled) { transform: scale(0.97); }
.dswl-btn:disabled { opacity: 0.55; cursor: default; }
.dswl-btn-primary {
  background: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  border-color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  color: var(--dsw-alias-label-on-brand, #fff);
}
.dswl-btn-primary:hover:not(:disabled) {
  background: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  opacity: 0.9;
}
.dswl-btn-danger {
  color: var(--dswl-c-error);
  border-color: color-mix(in srgb, var(--dswl-c-error) 45%, transparent);
}
.dswl-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dswl-c-error) 12%, transparent);
}
.dswl-alert-reply {
  display: flex;
  align-items: center;
  gap: 5px;
}
.dswl-alert-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 27px;
  padding: 0 8px;
  border-radius: var(--dsw-radius-sm, 6px);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  outline: none;
}
.dswl-alert-input:focus {
  border-color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
}
.dswl-alert-feedback {
  font-size: 11px;
  color: var(--dswl-c-error);
}
.dswl-alert-feedback.is-ok {
  color: var(--dswl-c-done);
}
@keyframes dswl-pop {
  from { opacity: 0; transform: translateY(-4px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes dswl-alert-in {
  from { opacity: 0; transform: translateY(10px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .dswl-dot.is-running::after,
  .dswl-alert-card,
  .dswl-panel-popover { animation: none !important; }
  [data-sidebar-scrollport] > nav,
  .dswl-ws-toggle svg,
  .dswl-nav-collapse-btn svg { transition: none !important; }
}
`

    /* ── Main Runtime Installer ── */
    const createRuntime = (ctx) => {
      let disposed = false
      const cleanups = []
      const disposeHandle = (h) => {
        if (typeof h === 'function') h()
        else if (h && typeof h.dispose === 'function') h.dispose()
      }
      const onCleanup = (fn) => { if (fn) cleanups.push(() => disposeHandle(fn)) }

      /* Preferences state */
      let wsCollapsed = readStr(KEYS.wsCollapsed, '0') === '1'
      let navCollapsed = readStr(KEYS.navCollapsed, '0') === '1'
      let splitRatio = (() => {
        const raw = parseFloat(readStr(KEYS.splitRatio, ''))
        return Number.isFinite(raw) && raw >= SPLIT_DEFAULTS.minRatio && raw <= SPLIT_DEFAULTS.maxRatio ? raw : null
      })()
      let navMode = (() => {
        const m = readStr(KEYS.navMode, 'list')
        return ['list', 'grid2', 'dock'].includes(m) ? m : 'list'
      })()
      let density = readStr(KEYS.density, 'normal') === 'compact' ? 'compact' : 'normal'
      let panelPrefs = (() => {
        const p = readJson(KEYS.panelPrefs, { pinned: [], hidden: [] })
        return {
          pinned: Array.isArray(p.pinned) ? p.pinned : [],
          hidden: Array.isArray(p.hidden) ? p.hidden : [],
        }
      })()
      let radarPrefs = (() => {
        const p = readJson(KEYS.radarPrefs, {})
        return {
          sortBy: ['updated', 'status', 'native'].includes(p.sortBy) ? p.sortBy : 'native',
          statusFilter: ['all', 'attention', 'running', 'done', 'error'].includes(p.statusFilter) ? p.statusFilter : 'all',
          dateGroup: Boolean(p.dateGroup),
          pinActive: p.pinActive !== false,
          collapsedGroups: p.collapsedGroups && typeof p.collapsedGroups === 'object' ? p.collapsedGroups : {},
        }
      })()
      let alertsMuted = readStr(KEYS.alertsMuted, '0') === '1'

      /* Live session & alert state */
      let sessionsSvc = null
      let uiSessionSvc = null
      let uiWorkspaceSvc = null
      let layoutSvc = null
      let searchQuery = ''
      let searchBusy = false
      let searchSnippets = new Map()
      let searchTimer = null
      let searchAbort = null
      const errorBySession = new Map() // sessionId -> { message, active, at }
      let prevStateById = new Map()
      let baselineInitialized = false
      let currentEntries = []
      let currentCounts = { all: 0, attention: 0, approval: 0, question: 0, running: 0, done: 0, error: 0 }
      let alertStack = []
      let alertsExpanded = false
      const alertListeners = new Set()
      const notifyAlertUi = () => { for (const fn of alertListeners) { try { fn() } catch {} } }

      /* Tracked DOM guards for spotless teardown */
      const guardedNavs = new Map() // navEl -> { wheel, scroll }
      const mutatedPanels = new Set()
      let openPopover = null
      let sidebarRootEl = null
      let sidebarResizeObserver = null
      let bodyObserver = null
      let sidebarObserver = null
      let rafId = 0

      /* ── Helper: read active session id & panel id ── */
      const getActiveSessionId = () => {
        try {
          const panelInfo = layoutSvc?.panelInfo?.getSnapshot?.()
          if (panelInfo && panelInfo.activePanelId !== null && panelInfo.activePanelId !== undefined) {
            return null // user is viewing a global panel, not a conversation
          }
        } catch {}
        try {
          const raw = window.localStorage.getItem('dsh.sessions.current')
          if (raw) {
            const parsed = JSON.parse(raw)
            if (typeof parsed?.sessionId === 'string') return parsed.sessionId
            if (typeof parsed?.state?.sessionId === 'string') return parsed.state.sessionId
          }
        } catch {}
        return null
      }

      /* ── Helper: open a session reliably ── */
      const navigateToSession = (sessionId) => {
        if (!sessionId) return
        try {
          layoutSvc?.selectPanel?.(null)
        } catch {}
        try {
          if (typeof uiWorkspaceSvc?.openSession === 'function') {
            uiWorkspaceSvc.openSession(sessionId)
            return
          }
        } catch {}
        // Fallback: click matching row in native DOM if available
        try {
          const row = document.querySelector(`[data-session-id="${CSS.escape(sessionId)}"]`)
          row?.click?.()
        } catch {}
      }

      /* ── Helper: send quick reply to any session without leaving current view ── */
      const sendQuickReply = async (sessionId, text) => {
        const clean = String(text || '').trim()
        if (!clean) throw new Error('empty')
        if (!sessionsSvc) throw new Error('Session service unavailable')
        const sendOnSession = async (session) => {
          if (!session || typeof session.prompt !== 'function') throw new Error('prompt unavailable')
          const res = await session.prompt([{ type: 'text', text: clean }], 'queue')
          if (res && res.ok === false) {
            throw new Error(res.error?.message || res.error?.code || 'prompt failed')
          }
          return res
        }
        const existing = typeof sessionsSvc.binding === 'function' ? sessionsSvc.binding(sessionId) : undefined
        if (existing?.session) {
          return sendOnSession(existing.session)
        }
        if (typeof sessionsSvc.using === 'function') {
          return sessionsSvc.using(sessionId, { source: 'sidebar-layout-quick-reply' }, async (ref) => {
            const binding = await ref.ready
            return sendOnSession(binding.session)
          })
        }
        throw new Error('Session retain API unavailable')
      }

      /* ── Helper: resolve pending interaction directly ── */
      const getLivePending = (sessionId) => {
        try {
          const map = uiSessionSvc?.sessionStatus?.getSnapshot?.()
          return map?.get?.(sessionId)?.pendingInteraction || null
        } catch {
          return null
        }
      }

      const answerApprovalDirect = async (sessionId, decision) => {
        const pending = getLivePending(sessionId)
        if (!pending || pending.kind !== 'approval') throw new Error('Approval request expired')
        if (pending.answerable === false) throw new Error('Already answered')
        await pending.answer(decision)
      }

      const answerQuestionDirect = async (sessionId, answers) => {
        const pending = getLivePending(sessionId)
        if (!pending || (pending.kind !== 'question' && pending.kind !== 'plan-review')) {
          throw new Error('Question expired')
        }
        await pending.answer({ answers })
      }

      /* ── Apply Root Attributes & Split Ratio ── */
      const isRadarActive = () => {
        return Boolean(
          searchQuery.trim() ||
          radarPrefs.statusFilter !== 'all' ||
          radarPrefs.sortBy !== 'native' ||
          radarPrefs.dateGroup
        )
      }

      const applyRootAttrs = () => {
        const root = document.documentElement
        root.setAttribute(ATTRS.wsCollapsed, wsCollapsed ? '1' : '0')
        root.setAttribute(ATTRS.navCollapsed, navCollapsed ? '1' : '0')
        root.setAttribute(ATTRS.navMode, navMode)
        root.setAttribute(ATTRS.density, density)
        root.setAttribute(ATTRS.radarActive, isRadarActive() ? '1' : '0')

        const viewport = document.querySelector('[data-sidebar-scrollport]')
        if (viewport) {
          if (splitRatio !== null && !wsCollapsed && !navCollapsed) {
            viewport.style.setProperty('--dswl-nav-max', `${Math.round(splitRatio * 1000) / 10}%`)
          } else {
            viewport.style.removeProperty('--dswl-nav-max')
          }
        }

        // Update workspace toggle buttons & counts
        for (const btn of document.querySelectorAll('.dswl-ws-toggle')) {
          btn.setAttribute('aria-pressed', wsCollapsed ? 'true' : 'false')
          const label = wsCollapsed ? tr('expandWs') : tr('collapseWs')
          btn.setAttribute('aria-label', label)
          btn.title = label
        }
        for (const btn of document.querySelectorAll('.dswl-nav-collapse-btn')) {
          btn.setAttribute('aria-pressed', navCollapsed ? 'true' : 'false')
          const label = navCollapsed ? tr('expandNav') : tr('collapseNav')
          btn.setAttribute('aria-label', label)
          btn.title = label
        }
        updateNavBarControls()
        updateWorkspaceCountBadge()
        updateAlertLeftOffset()
      }

      const updateAlertLeftOffset = () => {
        try {
          const viewport = document.querySelector('[data-sidebar-scrollport]')
          const sidebar = viewport?.closest('aside, [class*="sidebar"], [class*="Sidebar"]') || viewport?.parentElement
          const rect = sidebar?.getBoundingClientRect?.()
          const leftPx = rect && rect.width > 40 ? Math.round(rect.right + 14) : 76
          document.documentElement.style.setProperty('--dswl-alert-left', `${leftPx}px`)
        } catch {}
      }

      /* ── Nav Scroll Fade & Wheel Guard ── */
      const updateNavFade = (nav) => {
        if (!nav) return
        const canTop = nav.scrollTop > 3
        const canBottom = nav.scrollTop + nav.clientHeight < nav.scrollHeight - 3
        const val = canTop && canBottom ? 'both' : canTop ? 'top' : canBottom ? 'bottom' : 'none'
        if (nav.getAttribute(ATTRS.navFade) !== val) nav.setAttribute(ATTRS.navFade, val)
      }

      const guardNav = (nav) => {
        if (!nav || guardedNavs.has(nav)) {
          if (nav) updateNavFade(nav)
          return
        }
        nav.setAttribute(ATTRS.navGuarded, '1')
        const onWheel = (event) => { event.stopPropagation() }
        const onScroll = () => { updateNavFade(nav) }
        nav.addEventListener('wheel', onWheel, { passive: true })
        nav.addEventListener('scroll', onScroll, { passive: true })
        guardedNavs.set(nav, { wheel: onWheel, scroll: onScroll })
        updateNavFade(nav)
      }

      /* ── Panel Pin / Hide / Dock Tooltip Synchronization ── */
      const collectPanelEntries = (nav) => {
        if (!nav) return []
        const entries = []
        const children = Array.from(nav.children)
        for (let i = 0; i < children.length; i += 1) {
          const el = children[i]
          const cls = typeof el.className === 'string' ? el.className : ''
          if (!cls.includes('panelEntry')) continue
          const btn = el.querySelector('button[class*="panelRow"]') || el.querySelector('button')
          const label = (btn?.getAttribute('aria-label') || el.textContent || '').trim()
          if (!label) continue
          entries.push({ el, btn, key: label, label })
        }
        return entries
      }

      const syncNavPanels = (nav) => {
        const entries = collectPanelEntries(nav)
        if (entries.length === 0) return { entries, hiddenCount: 0 }
        const { items, hiddenCount } = computePanelPresentation(entries.map((e) => e.key), panelPrefs)
        for (let i = 0; i < entries.length; i += 1) {
          const { el, btn, label } = entries[i]
          const info = items[i]
          el.setAttribute(ATTRS.panelKey, info.key)
          el.setAttribute(ATTRS.panelPinned, info.isPinned ? '1' : '0')
          el.setAttribute(ATTRS.panelHidden, info.isHidden ? '1' : '0')
          el.style.order = String(info.order)
          mutatedPanels.add(el)
          // Ensure Dock mode always has native tooltip since host disables Tooltip in wide mode
          if (btn) {
            if (navMode === 'dock' || navMode === 'grid2') {
              if (!btn.getAttribute('title')) btn.setAttribute('title', label)
            }
          }
        }
        updateNavFade(nav)
        return { entries, hiddenCount }
      }

      /* ── Panel Manager Popover ── */
      const closePopover = () => {
        if (openPopover) {
          openPopover.cleanup()
          openPopover = null
        }
      }

      const togglePanelPopover = (anchorBtn) => {
        if (openPopover) { closePopover(); return }
        const viewport = document.querySelector('[data-sidebar-scrollport]')
        const nav = viewport?.querySelector(':scope > nav')
        if (!nav) return
        const entries = collectPanelEntries(nav)
        if (entries.length === 0) return

        const pop = document.createElement('div')
        pop.className = 'dswl-panel-popover dswl-injected'
        pop.setAttribute('role', 'dialog')
        pop.setAttribute('aria-label', tr('managePanels'))

        const renderPop = () => {
          pop.innerHTML = ''
          const head = document.createElement('div')
          head.className = 'dswl-panel-pop-head'
          const titleSpan = document.createElement('span')
          titleSpan.textContent = tr('managePanels')
          const resetBtn = document.createElement('button')
          resetBtn.type = 'button'
          resetBtn.className = 'dswl-mini-chip'
          resetBtn.textContent = tr('resetPanels')
          resetBtn.addEventListener('click', () => {
            panelPrefs = { pinned: [], hidden: [] }
            writeJson(KEYS.panelPrefs, panelPrefs)
            syncNavPanels(nav)
            updateNavBarControls()
            renderPop()
          })
          head.appendChild(titleSpan)
          head.appendChild(resetBtn)
          pop.appendChild(head)

          const list = document.createElement('div')
          list.className = 'dswl-panel-pop-list'
          const pinnedSet = new Set(panelPrefs.pinned)
          const hiddenSet = new Set(panelPrefs.hidden)
          for (const entry of entries) {
            const row = document.createElement('div')
            row.className = 'dswl-panel-pop-item' + (hiddenSet.has(entry.key) ? ' is-hidden' : '')
            const name = document.createElement('span')
            name.className = 'dswl-panel-pop-name'
            name.textContent = entry.label
            name.title = entry.label

            const pinBtn = document.createElement('button')
            pinBtn.type = 'button'
            pinBtn.className = 'dswl-mini-chip' + (pinnedSet.has(entry.key) ? ' is-on' : '')
            pinBtn.textContent = pinnedSet.has(entry.key) ? tr('panelPinned') : tr('panelPin')
            pinBtn.addEventListener('click', () => {
              if (pinnedSet.has(entry.key)) {
                panelPrefs.pinned = panelPrefs.pinned.filter((k) => k !== entry.key)
              } else {
                panelPrefs.pinned = [...panelPrefs.pinned, entry.key]
                panelPrefs.hidden = panelPrefs.hidden.filter((k) => k !== entry.key)
              }
              writeJson(KEYS.panelPrefs, panelPrefs)
              syncNavPanels(nav)
              updateNavBarControls()
              renderPop()
            })

            const hideBtn = document.createElement('button')
            hideBtn.type = 'button'
            hideBtn.className = 'dswl-mini-chip' + (hiddenSet.has(entry.key) ? ' is-on' : '')
            hideBtn.textContent = hiddenSet.has(entry.key) ? tr('panelShow') : tr('panelHide')
            hideBtn.addEventListener('click', () => {
              if (hiddenSet.has(entry.key)) {
                panelPrefs.hidden = panelPrefs.hidden.filter((k) => k !== entry.key)
              } else {
                panelPrefs.hidden = [...panelPrefs.hidden, entry.key]
                panelPrefs.pinned = panelPrefs.pinned.filter((k) => k !== entry.key)
              }
              writeJson(KEYS.panelPrefs, panelPrefs)
              syncNavPanels(nav)
              updateNavBarControls()
              renderPop()
            })

            row.appendChild(name)
            row.appendChild(pinBtn)
            row.appendChild(hideBtn)
            list.appendChild(row)
          }
          pop.appendChild(list)
        }

        renderPop()
        document.body.appendChild(pop)
        const rect = anchorBtn.getBoundingClientRect()
        const top = Math.min(window.innerHeight - 336, Math.max(8, rect.bottom + 4))
        const left = Math.min(window.innerWidth - 248, Math.max(8, rect.left))
        pop.style.top = `${top}px`
        pop.style.left = `${left}px`

        const onOutside = (ev) => {
          if (!pop.contains(ev.target) && !anchorBtn.contains(ev.target)) closePopover()
        }
        const onEsc = (ev) => { if (ev.key === 'Escape') closePopover() }
        setTimeout(() => {
          document.addEventListener('pointerdown', onOutside, true)
          document.addEventListener('keydown', onEsc, true)
        }, 0)

        openPopover = {
          el: pop,
          cleanup() {
            document.removeEventListener('pointerdown', onOutside, true)
            document.removeEventListener('keydown', onEsc, true)
            pop.remove()
          },
        }
      }

      /* ── Ensure Nav Control Bar ── */
      const updateNavBarControls = () => {
        const bar = document.querySelector('.dswl-nav-bar')
        if (!bar) return
        const modeBtn = bar.querySelector('.dswl-nav-mode-btn')
        if (modeBtn) {
          modeBtn.innerHTML = navMode === 'dock' ? ICON.dock : navMode === 'grid2' ? ICON.grid2 : ICON.list
          const modeName = navMode === 'dock' ? tr('modeDock') : navMode === 'grid2' ? tr('modeGrid2') : tr('modeList')
          modeBtn.title = `${tr('modeSwitchTitle')} · ${modeName}`
          modeBtn.setAttribute('aria-label', modeBtn.title)
        }
        const densityBtn = bar.querySelector('.dswl-density-btn')
        if (densityBtn) {
          densityBtn.setAttribute('aria-pressed', density === 'compact' ? 'true' : 'false')
          densityBtn.title = density === 'compact' ? tr('densityCompact') : tr('densityNormal')
          densityBtn.setAttribute('aria-label', densityBtn.title)
        }
        const manageBtn = bar.querySelector('.dswl-manage-btn')
        if (manageBtn) {
          const hiddenCount = panelPrefs.hidden.length
          manageBtn.innerHTML = ICON.pin + (hiddenCount > 0 ? `<span>${hiddenCount}</span>` : '')
          manageBtn.classList.toggle('is-active', hiddenCount > 0 || panelPrefs.pinned.length > 0)
          manageBtn.title = hiddenCount > 0 ? `${tr('managePanels')} (${tr('hiddenCount', hiddenCount)})` : tr('managePanels')
        }
        const muteBtn = bar.querySelector('.dswl-mute-btn')
        if (muteBtn) {
          muteBtn.innerHTML = alertsMuted ? ICON.bellOff : ICON.bell
          muteBtn.setAttribute('aria-pressed', alertsMuted ? 'true' : 'false')
          muteBtn.title = alertsMuted ? tr('unmuteAlerts') : tr('muteAlerts')
          muteBtn.setAttribute('aria-label', muteBtn.title)
        }
      }

      const ensureNavBar = (viewport, nav) => {
        let bar = viewport.querySelector(':scope > .dswl-nav-bar')
        if (!bar) {
          bar = document.createElement('div')
          bar.className = 'dswl-nav-bar dswl-injected'

          const titleWrap = document.createElement('span')
          titleWrap.className = 'dswl-nav-bar-title'
          titleWrap.textContent = tr('navTitle')
          titleWrap.addEventListener('click', () => {
            navCollapsed = !navCollapsed
            writeStr(KEYS.navCollapsed, navCollapsed ? '1' : '0')
            applyRootAttrs()
          })

          const actions = document.createElement('div')
          actions.className = 'dswl-nav-bar-actions'

          const modeBtn = document.createElement('button')
          modeBtn.type = 'button'
          modeBtn.className = 'dswl-icon-btn dswl-nav-mode-btn'
          modeBtn.addEventListener('click', () => {
            const order = ['list', 'grid2', 'dock']
            navMode = order[(order.indexOf(navMode) + 1) % order.length]
            writeStr(KEYS.navMode, navMode)
            applyRootAttrs()
            syncNavPanels(nav)
          })

          const manageBtn = document.createElement('button')
          manageBtn.type = 'button'
          manageBtn.className = 'dswl-icon-btn dswl-manage-btn'
          manageBtn.addEventListener('click', (ev) => {
            ev.stopPropagation()
            togglePanelPopover(manageBtn)
          })

          const densityBtn = document.createElement('button')
          densityBtn.type = 'button'
          densityBtn.className = 'dswl-icon-btn dswl-density-btn'
          densityBtn.innerHTML = ICON.density
          densityBtn.addEventListener('click', () => {
            density = density === 'compact' ? 'normal' : 'compact'
            writeStr(KEYS.density, density)
            applyRootAttrs()
          })

          const muteBtn = document.createElement('button')
          muteBtn.type = 'button'
          muteBtn.className = 'dswl-icon-btn dswl-mute-btn'
          muteBtn.addEventListener('click', () => {
            alertsMuted = !alertsMuted
            writeStr(KEYS.alertsMuted, alertsMuted ? '1' : '0')
            updateNavBarControls()
            notifyAlertUi()
          })

          const collapseBtn = document.createElement('button')
          collapseBtn.type = 'button'
          collapseBtn.className = 'dswl-icon-btn dswl-nav-collapse-btn'
          collapseBtn.innerHTML = ICON.chevron
          collapseBtn.addEventListener('click', () => {
            navCollapsed = !navCollapsed
            writeStr(KEYS.navCollapsed, navCollapsed ? '1' : '0')
            applyRootAttrs()
          })

          actions.appendChild(modeBtn)
          actions.appendChild(manageBtn)
          actions.appendChild(densityBtn)
          actions.appendChild(muteBtn)
          actions.appendChild(collapseBtn)
          bar.appendChild(titleWrap)
          bar.appendChild(actions)
          viewport.insertBefore(bar, nav)
        }
        updateNavBarControls()
      }

      /* ── Ensure Resizable Splitter ── */
      const ensureSplitter = (viewport, region) => {
        let splitter = viewport.querySelector(':scope > .dswl-splitter')
        if (!splitter) {
          splitter = document.createElement('div')
          splitter.className = 'dswl-splitter dswl-injected'
          splitter.setAttribute('role', 'separator')
          splitter.setAttribute('aria-orientation', 'horizontal')
          splitter.setAttribute('tabindex', '0')
          splitter.setAttribute('aria-label', tr('splitterLabel'))
          splitter.title = tr('splitterLabel')

          splitter.addEventListener('dblclick', (ev) => {
            ev.preventDefault()
            splitRatio = null
            wsCollapsed = false
            navCollapsed = false
            writeStr(KEYS.splitRatio, '')
            writeStr(KEYS.wsCollapsed, '0')
            writeStr(KEYS.navCollapsed, '0')
            applyRootAttrs()
          })

          splitter.addEventListener('keydown', (ev) => {
            const step = ev.shiftKey ? 0.08 : 0.03
            if (ev.key === 'ArrowUp') {
              ev.preventDefault()
              const base = splitRatio ?? SPLIT_DEFAULTS.defaultRatio
              splitRatio = Math.max(SPLIT_DEFAULTS.minRatio, Math.round((base - step) * 1000) / 1000)
              wsCollapsed = false
              navCollapsed = false
            } else if (ev.key === 'ArrowDown') {
              ev.preventDefault()
              const base = splitRatio ?? SPLIT_DEFAULTS.defaultRatio
              splitRatio = Math.min(SPLIT_DEFAULTS.maxRatio, Math.round((base + step) * 1000) / 1000)
              wsCollapsed = false
              navCollapsed = false
            } else if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault()
              splitRatio = null
              wsCollapsed = false
              navCollapsed = false
            } else {
              return
            }
            writeStr(KEYS.splitRatio, splitRatio === null ? '' : splitRatio)
            writeStr(KEYS.wsCollapsed, wsCollapsed ? '1' : '0')
            writeStr(KEYS.navCollapsed, navCollapsed ? '1' : '0')
            applyRootAttrs()
          })

          splitter.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0) return
            ev.preventDefault()
            const rect = viewport.getBoundingClientRect()
            if (!rect || rect.height <= 0) return
            document.documentElement.setAttribute(ATTRS.dragging, '1')
            try { splitter.setPointerCapture?.(ev.pointerId) } catch {}

            let lastResult = null
            const onMove = (moveEv) => {
              const res = computeSplitDrag(moveEv.clientY, rect.top, rect.height)
              lastResult = res
              if (res.snap === 'collapse-nav') {
                navCollapsed = true
                wsCollapsed = false
              } else if (res.snap === 'collapse-workspace') {
                wsCollapsed = true
                navCollapsed = false
              } else {
                navCollapsed = false
                wsCollapsed = false
                splitRatio = res.ratio
              }
              applyRootAttrs()
              const nav = viewport.querySelector(':scope > nav')
              if (nav) updateNavFade(nav)
            }

            const onEnd = () => {
              document.documentElement.removeAttribute(ATTRS.dragging)
              window.removeEventListener('pointermove', onMove)
              window.removeEventListener('pointerup', onEnd)
              window.removeEventListener('pointercancel', onEnd)
              if (lastResult) {
                writeStr(KEYS.wsCollapsed, wsCollapsed ? '1' : '0')
                writeStr(KEYS.navCollapsed, navCollapsed ? '1' : '0')
                if (splitRatio !== null) writeStr(KEYS.splitRatio, splitRatio)
              }
            }

            window.addEventListener('pointermove', onMove)
            window.addEventListener('pointerup', onEnd)
            window.addEventListener('pointercancel', onEnd)
          })

          viewport.insertBefore(splitter, region)
        }
      }

      /* ── Workspace Header Toggle & Live Count Badge ── */
      const updateWorkspaceCountBadge = () => {
        for (const badge of document.querySelectorAll('.dswl-ws-count')) {
          const total = currentCounts.all
          const attn = currentCounts.attention
          if (total === 0 && !sessionsSvc) {
            badge.style.display = 'none'
            continue
          }
          badge.style.display = 'inline-flex'
          badge.classList.toggle('has-attention', attn > 0)
          badge.textContent = attn > 0 ? `${total} · !${attn}` : String(total)
          badge.title = attn > 0
            ? `${tr('filterAll')}: ${total} | ${tr('filterAttention')}: ${attn}`
            : `${tr('filterAll')}: ${total}`
        }
      }

      const ensureWorkspaceControls = (header) => {
        if (header.querySelector(':scope > .dswl-ws-controls')) return
        const wrap = document.createElement('span')
        wrap.className = 'dswl-ws-controls dswl-injected'

        const badge = document.createElement('span')
        badge.className = 'dswl-ws-count'

        const toggle = document.createElement('button')
        toggle.type = 'button'
        toggle.className = 'dswl-ws-toggle'
        toggle.innerHTML = ICON.chevron
        toggle.addEventListener('click', (ev) => {
          ev.preventDefault()
          ev.stopPropagation()
          wsCollapsed = !wsCollapsed
          writeStr(KEYS.wsCollapsed, wsCollapsed ? '1' : '0')
          applyRootAttrs()
        })

        wrap.appendChild(badge)
        wrap.appendChild(toggle)
        header.appendChild(wrap)
        applyRootAttrs()
      }

      /* ── Session Radar Control Bar & List (DOM Engine) ── */
      const saveRadarPrefs = () => writeJson(KEYS.radarPrefs, radarPrefs)

      const triggerContentSearch = (q) => {
        if (searchTimer) { clearTimeout(searchTimer); searchTimer = null }
        if (searchAbort) { try { searchAbort.abort() } catch {}; searchAbort = null }
        const trimmed = String(q || '').trim()
        if (!trimmed) {
          searchSnippets = new Map()
          searchBusy = false
          renderRadarList()
          return
        }
        if (trimmed.length < 2 || typeof sessionsSvc?.search !== 'function') {
          searchSnippets = new Map()
          searchBusy = false
          renderRadarList()
          return
        }
        searchBusy = true
        renderRadarList()
        searchTimer = setTimeout(async () => {
          searchTimer = null
          const ac = typeof AbortController !== 'undefined' ? new AbortController() : null
          searchAbort = ac
          try {
            const res = await sessionsSvc.search(trimmed, ac?.signal)
            if (ac?.signal?.aborted || disposed) return
            const nextMap = new Map()
            const items = res?.ok ? res.value?.items : res?.items
            if (Array.isArray(items)) {
              for (const hit of items) {
                if (hit?.sessionId) nextMap.set(hit.sessionId, hit.snippet || '')
              }
            }
            searchSnippets = nextMap
          } catch {
            // Keep local title/cwd matches even if RPC search fails
          } finally {
            if (!ac?.signal?.aborted && !disposed) {
              searchBusy = false
              renderRadarList()
            }
          }
        }, 260)
      }

      const ensureRadarUI = (region) => {
        const wsRoot = region.firstElementChild || region
        const header = wsRoot.querySelector('[class*="sectionHeader"]')
        if (!header) return

        let bar = wsRoot.querySelector('.dswl-radar-bar')
        if (!bar) {
          bar = document.createElement('div')
          bar.className = 'dswl-radar-bar dswl-injected'

          // Row 1: Search + Sort + Date View toggle
          const searchRow = document.createElement('div')
          searchRow.className = 'dswl-radar-search-row'

          const searchWrap = document.createElement('div')
          searchWrap.className = 'dswl-radar-search-wrap'
          const iconSpan = document.createElement('span')
          iconSpan.innerHTML = ICON.search
          iconSpan.style.display = 'inline-flex'

          const input = document.createElement('input')
          input.type = 'text'
          input.className = 'dswl-radar-search-input'
          input.placeholder = tr('searchPlaceholder')
          input.setAttribute('aria-label', tr('searchPlaceholder'))
          input.value = searchQuery

          const clearBtn = document.createElement('button')
          clearBtn.type = 'button'
          clearBtn.className = 'dswl-icon-btn dswl-search-clear'
          clearBtn.innerHTML = ICON.close
          clearBtn.title = tr('clearSearch')
          clearBtn.style.display = searchQuery ? 'inline-flex' : 'none'
          clearBtn.addEventListener('click', () => {
            searchQuery = ''
            input.value = ''
            clearBtn.style.display = 'none'
            triggerContentSearch('')
            applyRootAttrs()
            renderRadarBarState()
            renderRadarList()
          })

          input.addEventListener('input', () => {
            searchQuery = input.value
            clearBtn.style.display = searchQuery ? 'inline-flex' : 'none'
            applyRootAttrs()
            triggerContentSearch(searchQuery)
            renderRadarList()
          })
          input.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
              ev.stopPropagation()
              if (searchQuery) {
                searchQuery = ''
                input.value = ''
                clearBtn.style.display = 'none'
                triggerContentSearch('')
                applyRootAttrs()
                renderRadarList()
              } else {
                input.blur()
              }
            }
          })

          searchWrap.appendChild(iconSpan)
          searchWrap.appendChild(input)
          searchWrap.appendChild(clearBtn)

          const sortBtn = document.createElement('button')
          sortBtn.type = 'button'
          sortBtn.className = 'dswl-icon-btn dswl-sort-btn'
          sortBtn.addEventListener('click', () => {
            const cycle = ['updated', 'status', 'native']
            radarPrefs.sortBy = cycle[(cycle.indexOf(radarPrefs.sortBy) + 1) % cycle.length]
            saveRadarPrefs()
            applyRootAttrs()
            renderRadarBarState()
            renderRadarList()
          })

          const dateBtn = document.createElement('button')
          dateBtn.type = 'button'
          dateBtn.className = 'dswl-icon-btn dswl-date-btn'
          dateBtn.innerHTML = ICON.calendar
          dateBtn.addEventListener('click', () => {
            radarPrefs.dateGroup = !radarPrefs.dateGroup
            if (radarPrefs.dateGroup && radarPrefs.sortBy === 'native') {
              radarPrefs.sortBy = 'updated'
            }
            saveRadarPrefs()
            applyRootAttrs()
            renderRadarBarState()
            renderRadarList()
          })

          searchRow.appendChild(searchWrap)
          searchRow.appendChild(sortBtn)
          searchRow.appendChild(dateBtn)

          // Row 2: Status filter pills
          const pills = document.createElement('div')
          pills.className = 'dswl-radar-pills'
          const pillDefs = [
            { id: 'all', key: 'filterAll' },
            { id: 'attention', key: 'filterAttention', cls: 'is-attention' },
            { id: 'running', key: 'filterRunning' },
            { id: 'done', key: 'filterDone' },
            { id: 'error', key: 'filterError', cls: 'is-error' },
          ]
          for (const def of pillDefs) {
            const pill = document.createElement('button')
            pill.type = 'button'
            pill.className = 'dswl-pill' + (def.cls ? ` ${def.cls}` : '')
            pill.dataset.filter = def.id
            pill.addEventListener('click', () => {
              radarPrefs.statusFilter = radarPrefs.statusFilter === def.id && def.id !== 'all' ? 'all' : def.id
              if (radarPrefs.statusFilter !== 'all' && radarPrefs.sortBy === 'native') {
                radarPrefs.sortBy = 'updated'
              }
              saveRadarPrefs()
              applyRootAttrs()
              renderRadarBarState()
              renderRadarList()
            })
            pills.appendChild(pill)
          }

          bar.appendChild(searchRow)
          bar.appendChild(pills)
          header.insertAdjacentElement('afterend', bar)
        }

        let list = wsRoot.querySelector('.dswl-radar-list')
        if (!list) {
          list = document.createElement('div')
          list.className = 'dswl-radar-list dswl-injected'
          list.addEventListener('wheel', (ev) => ev.stopPropagation(), { passive: true })
          bar.insertAdjacentElement('afterend', list)
        }

        renderRadarBarState()
        renderRadarList()
      }

      const renderRadarBarState = () => {
        const bar = document.querySelector('.dswl-radar-bar')
        if (!bar) return
        const sortBtn = bar.querySelector('.dswl-sort-btn')
        if (sortBtn) {
          const sortLabel = radarPrefs.sortBy === 'updated'
            ? tr('sortUpdated')
            : radarPrefs.sortBy === 'status'
              ? tr('sortStatus')
              : tr('sortNative')
          sortBtn.innerHTML = ICON.sort
          sortBtn.classList.toggle('is-active', radarPrefs.sortBy !== 'native')
          sortBtn.title = `${tr('sortCycleTitle')} · ${sortLabel}`
          sortBtn.setAttribute('aria-label', sortBtn.title)
        }
        const dateBtn = bar.querySelector('.dswl-date-btn')
        if (dateBtn) {
          dateBtn.setAttribute('aria-pressed', radarPrefs.dateGroup ? 'true' : 'false')
          dateBtn.title = tr('dateViewTitle')
          dateBtn.setAttribute('aria-label', tr('dateViewTitle'))
        }

        const pillLabelMap = {
          all: tr('filterAll'),
          attention: tr('filterAttention'),
          running: tr('filterRunning'),
          done: tr('filterDone'),
          error: tr('filterError'),
        }
        for (const pill of bar.querySelectorAll('.dswl-pill')) {
          const id = pill.dataset.filter
          const n = currentCounts[id] ?? 0
          const active = radarPrefs.statusFilter === id && (id !== 'all' || isRadarActive())
          pill.classList.toggle('is-active', active)
          pill.classList.toggle('is-zero', id !== 'all' && n === 0)
          pill.innerHTML = `<span>${pillLabelMap[id] || id}</span><span class="dswl-pill-n">${n}</span>`
        }
      }

      const renderSessionRowEl = (item, now, activeSessionId, lang) => {
        const row = document.createElement('button')
        row.type = 'button'
        row.className = 'dswl-radar-row' + (activeSessionId === item.id ? ' is-current' : '')
        row.dataset.sessionId = item.id
        row.addEventListener('click', () => {
          navigateToSession(item.id)
          // Dismiss matching done alert if user explicitly opened it
          if (alertStack.some((a) => a.sessionId === item.id && a.kind === 'done')) {
            alertStack = alertStack.filter((a) => !(a.sessionId === item.id && a.kind === 'done'))
            notifyAlertUi()
          }
        })

        const top = document.createElement('div')
        top.className = 'dswl-radar-row-top'

        const dot = document.createElement('span')
        dot.className = `dswl-dot is-${item.status}`

        const title = document.createElement('span')
        title.className = 'dswl-radar-row-title'
        title.textContent = item.displayTitle || item.title || item.id
        title.title = title.textContent

        const time = document.createElement('span')
        time.className = 'dswl-radar-row-time'
        time.textContent = formatRelativeTime(item.updatedAt, now, lang)

        top.appendChild(dot)
        top.appendChild(title)
        top.appendChild(time)
        row.appendChild(top)

        const subText = item.snippet || item.detail || shortPathName(item.cwd)
        const showStatusTag = item.status !== 'idle'
        if (showStatusTag || subText) {
          const sub = document.createElement('div')
          sub.className = 'dswl-radar-row-sub'
          if (showStatusTag) {
            const tag = document.createElement('span')
            tag.className = `dswl-status-tag is-${item.status}`
            const statusLabels = {
              approval: tr('statusApproval'),
              question: tr('statusQuestion'),
              error: tr('statusError'),
              running: tr('statusRunning'),
              done: tr('statusDone'),
            }
            tag.textContent = statusLabels[item.status] || item.status
            sub.appendChild(tag)
          }
          if (subText) {
            const span = document.createElement('span')
            span.className = 'dswl-radar-row-sub-text'
            span.textContent = subText
            span.title = subText
            sub.appendChild(span)
          }
          row.appendChild(sub)
        }
        return row
      }

      const renderRadarList = () => {
        const list = document.querySelector('.dswl-radar-list')
        if (!list) return
        if (!isRadarActive()) return

        list.innerHTML = ''
        if (!sessionsSvc) {
          const empty = document.createElement('div')
          empty.className = 'dswl-radar-empty'
          empty.textContent = tr('noSessionsApi')
          list.appendChild(empty)
          return
        }

        const now = Date.now()
        const lang = getLang()
        const activeSessionId = getActiveSessionId()
        const items = filterAndSortSessions(currentEntries, {
          statusFilter: radarPrefs.statusFilter,
          sortBy: radarPrefs.sortBy === 'native' ? 'updated' : radarPrefs.sortBy,
          query: searchQuery,
          searchSnippets,
        })

        // Meta bar: result count + active-pin toggle (when date view) + reset to native
        const meta = document.createElement('div')
        meta.className = 'dswl-radar-meta'
        const metaLeft = document.createElement('span')
        metaLeft.textContent = searchBusy
          ? tr('searching')
          : `${items.length} / ${currentCounts.all} · ${radarPrefs.sortBy === 'status' ? tr('sortStatus') : tr('sortUpdated')}`

        const metaRight = document.createElement('span')
        metaRight.className = 'dswl-radar-meta-actions'

        if (radarPrefs.dateGroup) {
          const pinBtn = document.createElement('button')
          pinBtn.type = 'button'
          pinBtn.className = 'dswl-mini-chip' + (radarPrefs.pinActive ? ' is-on' : '')
          pinBtn.textContent = tr('pinActiveTitle').slice(0, lang === 'en' ? 10 : 4)
          pinBtn.title = tr('pinActiveTitle')
          pinBtn.addEventListener('click', () => {
            radarPrefs.pinActive = !radarPrefs.pinActive
            saveRadarPrefs()
            renderRadarList()
          })
          metaRight.appendChild(pinBtn)
        }

        const nativeBtn = document.createElement('button')
        nativeBtn.type = 'button'
        nativeBtn.className = 'dswl-mini-chip'
        nativeBtn.textContent = tr('backNative')
        nativeBtn.addEventListener('click', () => {
          searchQuery = ''
          searchSnippets = new Map()
          radarPrefs.sortBy = 'native'
          radarPrefs.statusFilter = 'all'
          radarPrefs.dateGroup = false
          saveRadarPrefs()
          const input = document.querySelector('.dswl-radar-search-input')
          if (input) input.value = ''
          const clr = document.querySelector('.dswl-search-clear')
          if (clr) clr.style.display = 'none'
          applyRootAttrs()
          renderRadarBarState()
        })
        metaRight.appendChild(nativeBtn)

        meta.appendChild(metaLeft)
        meta.appendChild(metaRight)
        list.appendChild(meta)

        if (items.length === 0) {
          const empty = document.createElement('div')
          empty.className = 'dswl-radar-empty'
          empty.textContent = tr('emptyRadar')
          list.appendChild(empty)
          return
        }

        if (radarPrefs.dateGroup) {
          const groups = groupSessionsByDate(items, now, radarPrefs.pinActive)
          const groupLabels = {
            active: tr('groupActive'),
            today: tr('groupToday'),
            yesterday: tr('groupYesterday'),
            week: tr('groupWeek'),
            earlier: tr('groupEarlier'),
          }
          for (const g of groups) {
            const collapsed = Boolean(radarPrefs.collapsedGroups[g.key]) && g.key !== 'active'
            const gHead = document.createElement('button')
            gHead.type = 'button'
            gHead.className = 'dswl-group-head'
            gHead.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
            gHead.addEventListener('click', () => {
              radarPrefs.collapsedGroups = { ...radarPrefs.collapsedGroups, [g.key]: !collapsed }
              saveRadarPrefs()
              renderRadarList()
            })

            const left = document.createElement('span')
            left.className = 'dswl-group-head-left'
            left.innerHTML = ICON.chevron
            const lbl = document.createElement('span')
            lbl.textContent = groupLabels[g.key] || g.key
            left.appendChild(lbl)

            const badges = document.createElement('span')
            badges.className = 'dswl-group-head-badges'
            if (g.attentionCount > 0) {
              const attn = document.createElement('span')
              attn.className = 'dswl-status-tag is-approval'
              attn.textContent = `!${g.attentionCount}`
              badges.appendChild(attn)
            }
            if (g.runningCount > 0) {
              const run = document.createElement('span')
              run.className = 'dswl-status-tag is-running'
              run.textContent = `●${g.runningCount}`
              badges.appendChild(run)
            }
            const cnt = document.createElement('span')
            cnt.textContent = String(g.count)
            badges.appendChild(cnt)

            gHead.appendChild(left)
            gHead.appendChild(badges)
            list.appendChild(gHead)

            if (!collapsed) {
              for (const item of g.items) {
                list.appendChild(renderSessionRowEl(item, now, activeSessionId, lang))
              }
            }
          }
        } else {
          for (const item of items) {
            list.appendChild(renderSessionRowEl(item, now, activeSessionId, lang))
          }
        }
      }

      /* ── Reconcile Sessions & Status Snapshot ── */
      const reconcileSessions = () => {
        if (disposed || !sessionsSvc) return
        const listSnap = sessionsSvc.list?.getSnapshot?.()
        const statusMap = uiSessionSvc?.sessionStatus?.getSnapshot?.()
        const ids = Array.isArray(listSnap?.ids) ? listSnap.ids : []
        const byId = listSnap?.byId || {}

        const entries = []
        for (const id of ids) {
          const summary = byId[id]
          if (!summary) continue
          // Pull live snapshot error if session is currently retained
          try {
            const binding = sessionsSvc.binding?.(id)
            const snap = binding?.session?.getSnapshot?.()
            const errMsg = snap?.lastAgentError || snap?.promptError?.error?.message || snap?.openError?.message || ''
            if (errMsg) {
              const prevErr = errorBySession.get(id)
              if (!prevErr || prevErr.message !== errMsg) {
                errorBySession.set(id, { message: errMsg, active: true, at: Date.now() })
              }
            } else if (snap && !snap.lastAgentError && !snap.promptError && errorBySession.has(id)) {
              errorBySession.delete(id)
            }
          } catch {}

          const uiStatus = statusMap?.get?.(id)
          const derived = deriveSessionRadarState(summary, uiStatus, errorBySession.get(id))
          entries.push({
            id: summary.id || id,
            title: summary.title || '',
            displayTitle: summary.displayTitle || summary.title || id,
            cwd: summary.cwd || '',
            blank: Boolean(summary.blank),
            updatedAt: Number(summary.updatedAt) || 0,
            running: Boolean(uiStatus?.running ?? summary.running),
            status: derived.status,
            needsAttention: derived.needsAttention,
            pendingKind: derived.pendingKind,
            pendingKey: derived.pendingKey,
            detail: derived.detail,
            toolName: derived.toolName,
          })
        }

        currentEntries = entries
        currentCounts = countRadarStatuses(entries)

        // Alert transition detection (only after list phase is ready or non-empty)
        const listReady = listSnap?.phase === 'ready' || entries.length > 0
        if (listReady) {
          const isVisible = typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true
          const newEvents = diffAlertTransitions(prevStateById, entries, {
            isBaseline: !baselineInitialized,
            surfaceLiveOnBoot: true,
            activeSessionId: getActiveSessionId(),
            isWindowVisible: isVisible,
            muted: alertsMuted,
            now: Date.now(),
          })
          baselineInitialized = true
          prevStateById = new Map(entries.map((e) => [e.id, e]))

          // Prune approval/question alerts that have already been resolved elsewhere
          const livePendingKeys = new Set(entries.map((e) => e.pendingKey).filter(Boolean))
          const prevLen = alertStack.length
          alertStack = alertStack.filter((item) => {
            if ((item.kind === 'approval' || item.kind === 'question') && item.pendingKey) {
              return livePendingKeys.has(item.pendingKey)
            }
            return true
          })

          if (newEvents.length > 0) {
            alertStack = mergeAlertStack(alertStack, newEvents)
            notifyAlertUi()
          } else if (alertStack.length !== prevLen) {
            notifyAlertUi()
          }
        }

        updateWorkspaceCountBadge()
        renderRadarBarState()
        renderRadarList()
      }

      /* ── Persistent Bottom-Left Alert Stack (React for shell.overlay + Native DOM fallback) ── */
      const dismissAlert = (alertId) => {
        alertStack = alertStack.filter((item) => item.id !== alertId)
        notifyAlertUi()
      }

      const dismissAllAlerts = () => {
        alertStack = []
        alertsExpanded = false
        notifyAlertUi()
      }

      const createReactOverlayComponent = () => {
        if (!React) return null
        const h = React.createElement
        const { useEffect, useState } = React

        function AlertCard({ item }) {
          const [replyText, setReplyText] = useState('')
          const [busy, setBusy] = useState(false)
          const [feedback, setFeedback] = useState(null) // { ok, text }

          const livePending = (item.kind === 'approval' || item.kind === 'question')
            ? getLivePending(item.sessionId)
            : null
          const questions = Array.isArray(livePending?.questions) ? livePending.questions : []
          const singleQuestion = questions.length === 1 ? questions[0] : null
          const singleOptions = Array.isArray(singleQuestion?.options) ? singleQuestion.options : []

          const badgeMap = {
            approval: tr('alertApproval'),
            question: tr('alertQuestion'),
            error: tr('alertError'),
            done: tr('alertDone'),
          }

          const handleJump = () => {
            navigateToSession(item.sessionId)
            if (item.kind === 'done' || item.kind === 'error') {
              dismissAlert(item.id)
            }
          }

          const handleApprove = async (decision) => {
            setBusy(true)
            setFeedback(null)
            try {
              await answerApprovalDirect(item.sessionId, decision)
              dismissAlert(item.id)
            } catch (err) {
              setFeedback({ ok: false, text: err?.message || 'Failed' })
              setBusy(false)
            }
          }

          const handleQuickOption = async (label) => {
            if (!singleQuestion) return
            setBusy(true)
            setFeedback(null)
            try {
              await answerQuestionDirect(item.sessionId, [{ id: singleQuestion.id, selected: [label] }])
              dismissAlert(item.id)
            } catch (err) {
              setFeedback({ ok: false, text: err?.message || 'Failed' })
              setBusy(false)
            }
          }

          const handleQuickReply = async (ev) => {
            ev?.preventDefault?.()
            const text = replyText.trim()
            if (!text || busy) return
            setBusy(true)
            setFeedback(null)
            try {
              if (item.kind === 'question' && singleQuestion) {
                await answerQuestionDirect(item.sessionId, [{ id: singleQuestion.id, selected: [], custom: text }])
              } else {
                await sendQuickReply(item.sessionId, text)
              }
              setFeedback({ ok: true, text: tr('sent') })
              setReplyText('')
              setTimeout(() => dismissAlert(item.id), 450)
            } catch (err) {
              setFeedback({ ok: false, text: err?.message || 'Failed' })
              setBusy(false)
            }
          }

          return h('div', { className: `dswl-alert-card is-${item.kind}`, role: 'alert' },
            h('div', { className: 'dswl-alert-head' },
              h('div', { className: 'dswl-alert-head-main' },
                h('div', { className: 'dswl-alert-badge-row' },
                  h('span', { className: `dswl-status-tag is-${item.kind}` }, badgeMap[item.kind] || item.kind),
                  item.toolName ? h('span', { className: 'dswl-radar-row-time' }, item.toolName) : null,
                  h('span', { className: 'dswl-radar-row-time' }, formatRelativeTime(item.createdAt, Date.now(), getLang())),
                ),
                h('div', { className: 'dswl-alert-title', title: item.title, onClick: handleJump }, item.title),
              ),
              h('button', {
                type: 'button',
                className: 'dswl-icon-btn',
                title: tr('dismiss'),
                'aria-label': tr('dismiss'),
                onClick: () => dismissAlert(item.id),
                dangerouslySetInnerHTML: { __html: ICON.close },
              }),
            ),
            item.detail ? h('div', { className: 'dswl-alert-detail', title: item.detail }, item.detail) : null,
            item.kind === 'approval'
              ? h('div', { className: 'dswl-alert-actions' },
                  h('button', {
                    type: 'button',
                    className: 'dswl-btn dswl-btn-primary',
                    disabled: busy || !livePending,
                    onClick: () => handleApprove('allowed-once'),
                  }, tr('allowOnce')),
                  h('button', {
                    type: 'button',
                    className: 'dswl-btn dswl-btn-danger',
                    disabled: busy || !livePending,
                    onClick: () => handleApprove('rejected'),
                  }, tr('reject')),
                  h('button', { type: 'button', className: 'dswl-btn', onClick: handleJump }, tr('jumpToSession')),
                )
              : null,
            item.kind === 'question' && singleQuestion && singleOptions.length > 0 && singleOptions.length <= 4
              ? h('div', { className: 'dswl-alert-actions' },
                  ...singleOptions.map((opt) => {
                    const isApproveOpt = singleQuestion?.intent?.approve && singleQuestion.intent.approve === opt.label
                    return h('button', {
                      key: opt.label,
                      type: 'button',
                      className: 'dswl-btn' + (isApproveOpt ? ' dswl-btn-primary' : ''),
                      disabled: busy,
                      onClick: () => handleQuickOption(opt.label),
                    }, opt.label)
                  }),
                  h('button', { type: 'button', className: 'dswl-btn', onClick: handleJump }, tr('jumpToSession')),
                )
              : null,
            item.kind === 'question' && questions.length > 1
              ? h('div', { className: 'dswl-alert-actions' },
                  h('span', { className: 'dswl-radar-row-time' }, tr('multiQuestionHint')),
                  h('button', { type: 'button', className: 'dswl-btn dswl-btn-primary', onClick: handleJump }, tr('jumpToSession')),
                )
              : null,
            (item.kind === 'done' || item.kind === 'error' || (item.kind === 'question' && questions.length <= 1))
              ? h('form', { className: 'dswl-alert-reply', onSubmit: handleQuickReply },
                  h('input', {
                    type: 'text',
                    className: 'dswl-alert-input',
                    value: replyText,
                    disabled: busy,
                    placeholder: item.kind === 'question' ? tr('customReply') : tr('quickReplyPlaceholder'),
                    onChange: (ev) => setReplyText(ev.target.value),
                  }),
                  h('button', {
                    type: 'submit',
                    className: 'dswl-btn dswl-btn-primary',
                    disabled: busy || !replyText.trim(),
                  }, busy ? tr('sending') : tr('send')),
                  h('button', {
                    type: 'button',
                    className: 'dswl-btn',
                    title: tr('jumpToSession'),
                    onClick: handleJump,
                  }, tr('jumpToSession')),
                )
              : null,
            feedback
              ? h('div', { className: 'dswl-alert-feedback' + (feedback.ok ? ' is-ok' : '') }, feedback.text)
              : null,
          )
        }

        return function SidebarAlertOverlay() {
          const [, setTick] = useState(0)
          useEffect(() => {
            const onUpdate = () => setTick((n) => n + 1)
            alertListeners.add(onUpdate)
            return () => { alertListeners.delete(onUpdate) }
          }, [])

          if (alertStack.length === 0) return null
          const maxVisible = alertsExpanded ? 8 : 3
          const visible = alertStack.slice(0, maxVisible)
          const hiddenCount = Math.max(0, alertStack.length - visible.length)

          return h('div', { className: 'dswl-alert-stack dswl-injected', 'aria-live': 'polite' },
            (alertStack.length > 1 || hiddenCount > 0)
              ? h('div', { className: 'dswl-alert-stack-bar' },
                  hiddenCount > 0
                    ? h('button', {
                        type: 'button',
                        className: 'dswl-mini-chip is-on',
                        onClick: () => { alertsExpanded = true; notifyAlertUi() },
                      }, tr('moreAlerts', hiddenCount))
                    : alertsExpanded && alertStack.length > 3
                      ? h('button', {
                          type: 'button',
                          className: 'dswl-mini-chip',
                          onClick: () => { alertsExpanded = false; notifyAlertUi() },
                        }, tr('collapseAlerts'))
                      : h('span', null, `${alertStack.length}`),
                  h('button', {
                    type: 'button',
                    className: 'dswl-mini-chip',
                    onClick: dismissAllAlerts,
                  }, tr('dismissAll')),
                )
              : null,
            ...visible.map((item) => h(AlertCard, { key: item.id, item })),
          )
        }
      }

      /* Fallback native DOM alert stack if `ctx.slots` / React is unavailable */
      let fallbackAlertRoot = null
      const renderFallbackAlerts = () => {
        if (!fallbackAlertRoot) return
        fallbackAlertRoot.innerHTML = ''
        if (alertStack.length === 0) {
          fallbackAlertRoot.style.display = 'none'
          return
        }
        fallbackAlertRoot.style.display = 'flex'
        const maxVisible = alertsExpanded ? 8 : 3
        const visible = alertStack.slice(0, maxVisible)
        const hiddenCount = Math.max(0, alertStack.length - visible.length)

        if (alertStack.length > 1 || hiddenCount > 0) {
          const bar = document.createElement('div')
          bar.className = 'dswl-alert-stack-bar'
          if (hiddenCount > 0) {
            const more = document.createElement('button')
            more.type = 'button'
            more.className = 'dswl-mini-chip is-on'
            more.textContent = tr('moreAlerts', hiddenCount)
            more.addEventListener('click', () => { alertsExpanded = true; notifyAlertUi() })
            bar.appendChild(more)
          } else {
            const cnt = document.createElement('span')
            cnt.textContent = String(alertStack.length)
            bar.appendChild(cnt)
          }
          const clr = document.createElement('button')
          clr.type = 'button'
          clr.className = 'dswl-mini-chip'
          clr.textContent = tr('dismissAll')
          clr.addEventListener('click', dismissAllAlerts)
          bar.appendChild(clr)
          fallbackAlertRoot.appendChild(bar)
        }

        const badgeMap = {
          approval: tr('alertApproval'),
          question: tr('alertQuestion'),
          error: tr('alertError'),
          done: tr('alertDone'),
        }

        for (const item of visible) {
          const card = document.createElement('div')
          card.className = `dswl-alert-card is-${item.kind}`
          card.setAttribute('role', 'alert')

          const head = document.createElement('div')
          head.className = 'dswl-alert-head'
          const main = document.createElement('div')
          main.className = 'dswl-alert-head-main'
          const badgeRow = document.createElement('div')
          badgeRow.className = 'dswl-alert-badge-row'
          const badge = document.createElement('span')
          badge.className = `dswl-status-tag is-${item.kind}`
          badge.textContent = badgeMap[item.kind] || item.kind
          badgeRow.appendChild(badge)
          const titleEl = document.createElement('div')
          titleEl.className = 'dswl-alert-title'
          titleEl.textContent = item.title
          titleEl.addEventListener('click', () => {
            navigateToSession(item.sessionId)
            if (item.kind === 'done' || item.kind === 'error') dismissAlert(item.id)
          })
          main.appendChild(badgeRow)
          main.appendChild(titleEl)

          const closeBtn = document.createElement('button')
          closeBtn.type = 'button'
          closeBtn.className = 'dswl-icon-btn'
          closeBtn.innerHTML = ICON.close
          closeBtn.title = tr('dismiss')
          closeBtn.addEventListener('click', () => dismissAlert(item.id))
          head.appendChild(main)
          head.appendChild(closeBtn)
          card.appendChild(head)

          if (item.detail) {
            const detail = document.createElement('div')
            detail.className = 'dswl-alert-detail'
            detail.textContent = item.detail
            card.appendChild(detail)
          }

          if (item.kind === 'approval') {
            const acts = document.createElement('div')
            acts.className = 'dswl-alert-actions'
            const allow = document.createElement('button')
            allow.type = 'button'
            allow.className = 'dswl-btn dswl-btn-primary'
            allow.textContent = tr('allowOnce')
            allow.addEventListener('click', () => {
              answerApprovalDirect(item.sessionId, 'allowed-once').then(() => dismissAlert(item.id)).catch(() => {})
            })
            const reject = document.createElement('button')
            reject.type = 'button'
            reject.className = 'dswl-btn dswl-btn-danger'
            reject.textContent = tr('reject')
            reject.addEventListener('click', () => {
              answerApprovalDirect(item.sessionId, 'rejected').then(() => dismissAlert(item.id)).catch(() => {})
            })
            const jump = document.createElement('button')
            jump.type = 'button'
            jump.className = 'dswl-btn'
            jump.textContent = tr('jumpToSession')
            jump.addEventListener('click', () => navigateToSession(item.sessionId))
            acts.appendChild(allow)
            acts.appendChild(reject)
            acts.appendChild(jump)
            card.appendChild(acts)
          } else {
            const form = document.createElement('form')
            form.className = 'dswl-alert-reply'
            const input = document.createElement('input')
            input.type = 'text'
            input.className = 'dswl-alert-input'
            input.placeholder = tr('quickReplyPlaceholder')
            const sendBtn = document.createElement('button')
            sendBtn.type = 'submit'
            sendBtn.className = 'dswl-btn dswl-btn-primary'
            sendBtn.textContent = tr('send')
            const jump = document.createElement('button')
            jump.type = 'button'
            jump.className = 'dswl-btn'
            jump.textContent = tr('jumpToSession')
            jump.addEventListener('click', () => {
              navigateToSession(item.sessionId)
              if (item.kind === 'done' || item.kind === 'error') dismissAlert(item.id)
            })
            form.addEventListener('submit', (ev) => {
              ev.preventDefault()
              const text = input.value.trim()
              if (!text) return
              sendBtn.disabled = true
              sendQuickReply(item.sessionId, text)
                .then(() => dismissAlert(item.id))
                .catch(() => { sendBtn.disabled = false })
            })
            form.appendChild(input)
            form.appendChild(sendBtn)
            form.appendChild(jump)
            card.appendChild(form)
          }

          fallbackAlertRoot.appendChild(card)
        }
      }

      /* ── Layout Sync & Scoped MutationObserver ── */
      const attachScopedObserver = (viewport) => {
        const hostSidebar = viewport.closest('aside, [class*="sidebar"], [class*="Sidebar"]') || viewport.parentElement || viewport
        if (sidebarRootEl === hostSidebar && sidebarObserver) return
        if (sidebarObserver) { sidebarObserver.disconnect(); sidebarObserver = null }
        if (sidebarResizeObserver) { sidebarResizeObserver.disconnect(); sidebarResizeObserver = null }
        sidebarRootEl = hostSidebar
        if (typeof ResizeObserver !== 'undefined') {
          sidebarResizeObserver = new ResizeObserver(() => updateAlertLeftOffset())
          sidebarResizeObserver.observe(hostSidebar)
        }
        if (typeof MutationObserver !== 'undefined') {
          sidebarObserver = new MutationObserver(scheduleSync)
          sidebarObserver.observe(hostSidebar, { childList: true, subtree: true })
          // Narrow body observer to shallow check once sidebar is mounted (avoid streaming chat churn)
          if (bodyObserver) {
            bodyObserver.disconnect()
            bodyObserver.observe(document.body, { childList: true, subtree: false })
          }
        }
      }

      const sync = () => {
        if (disposed) return
        const viewport = document.querySelector('[data-sidebar-scrollport]')
        if (!viewport) {
          // Sidebar unmounted or collapsed to rail; watch body until expanded again
          if (sidebarObserver) { sidebarObserver.disconnect(); sidebarObserver = null; sidebarRootEl = null }
          if (sidebarResizeObserver) { sidebarResizeObserver.disconnect(); sidebarResizeObserver = null }
          if (bodyObserver && document.body) {
            bodyObserver.disconnect()
            bodyObserver.observe(document.body, { childList: true, subtree: true })
          }
          updateAlertLeftOffset()
          return
        }

        attachScopedObserver(viewport)

        const nav = viewport.querySelector(':scope > nav')
        const region = Array.prototype.find.call(
          viewport.children,
          (child) => child.tagName !== 'NAV' && !child.classList?.contains('dswl-injected'),
        )

        if (nav) {
          ensureNavBar(viewport, nav)
          guardNav(nav)
          syncNavPanels(nav)
        }
        if (nav && region) {
          ensureSplitter(viewport, region)
        }
        if (region) {
          const header = region.querySelector('[class*="sectionHeader"]')
          if (header) ensureWorkspaceControls(header)
          ensureRadarUI(region)
        }

        applyRootAttrs()
      }

      const scheduleSync = () => {
        if (disposed || rafId !== 0) return
        if (typeof window.requestAnimationFrame === 'function') {
          rafId = window.requestAnimationFrame(() => {
            rafId = 0
            sync()
          })
        } else {
          sync()
        }
      }

      /* ── Global Safe Keyboard Shortcuts ── */
      const onKeyDown = (ev) => {
        if (disposed || !ev.altKey || ev.ctrlKey || ev.metaKey) return
        if (isEditableTarget(ev.target)) return
        const key = String(ev.key || '').toLowerCase()

        if (key === 'w') {
          ev.preventDefault()
          wsCollapsed = !wsCollapsed
          writeStr(KEYS.wsCollapsed, wsCollapsed ? '1' : '0')
          applyRootAttrs()
          return
        }
        if (key === 'n') {
          ev.preventDefault()
          navCollapsed = !navCollapsed
          writeStr(KEYS.navCollapsed, navCollapsed ? '1' : '0')
          applyRootAttrs()
          return
        }
        if (key === 'd') {
          ev.preventDefault()
          const order = ['list', 'grid2', 'dock']
          navMode = order[(order.indexOf(navMode) + 1) % order.length]
          writeStr(KEYS.navMode, navMode)
          applyRootAttrs()
          const nav = document.querySelector('[data-sidebar-scrollport] > nav')
          if (nav) syncNavPanels(nav)
          return
        }
        if (key === '/') {
          ev.preventDefault()
          if (wsCollapsed) {
            wsCollapsed = false
            writeStr(KEYS.wsCollapsed, '0')
            applyRootAttrs()
          }
          const input = document.querySelector('.dswl-radar-search-input')
          input?.focus?.()
          return
        }
        if (/^[1-9]$/.test(key)) {
          const idx = Number(key) - 1
          const nav = document.querySelector('[data-sidebar-scrollport] > nav')
          if (!nav) return
          const visibleBtns = collectPanelEntries(nav)
            .filter((e) => e.el.getAttribute(ATTRS.panelHidden) !== '1')
            .sort((a, b) => (Number(a.el.style.order) || 0) - (Number(b.el.style.order) || 0))
            .map((e) => e.btn)
            .filter(Boolean)
          const target = visibleBtns[idx]
          if (target) {
            ev.preventDefault()
            target.click()
          }
        }
      }

      /* ── Cross-tab Storage Sync ── */
      const onStorage = (ev) => {
        if (!ev || typeof ev.key !== 'string' || !ev.key.startsWith(STORAGE_PREFIX)) return
        if (ev.key === KEYS.wsCollapsed) wsCollapsed = ev.newValue === '1'
        else if (ev.key === KEYS.navCollapsed) navCollapsed = ev.newValue === '1'
        else if (ev.key === KEYS.splitRatio) {
          const n = parseFloat(ev.newValue || '')
          splitRatio = Number.isFinite(n) ? n : null
        } else if (ev.key === KEYS.navMode && ['list', 'grid2', 'dock'].includes(ev.newValue)) {
          navMode = ev.newValue
        } else if (ev.key === KEYS.density) {
          density = ev.newValue === 'compact' ? 'compact' : 'normal'
        } else if (ev.key === KEYS.panelPrefs) {
          panelPrefs = readJson(KEYS.panelPrefs, { pinned: [], hidden: [] })
        } else if (ev.key === KEYS.radarPrefs) {
          radarPrefs = { ...radarPrefs, ...readJson(KEYS.radarPrefs, {}) }
        } else if (ev.key === KEYS.alertsMuted) {
          alertsMuted = ev.newValue === '1'
        }
        sync()
        notifyAlertUi()
      }

      /* ── Start Installing Everything ── */
      const styleTag = document.createElement('style')
      styleTag.dataset.plugin = PLUGIN_ID
      styleTag.dataset.pluginCss = STYLE_ID
      styleTag.textContent = CSS
      document.head.appendChild(styleTag)
      onCleanup(() => styleTag.remove())

      applyRootAttrs()
      sync()

      if (typeof MutationObserver !== 'undefined' && document.body) {
        bodyObserver = new MutationObserver(scheduleSync)
        bodyObserver.observe(document.body, { childList: true, subtree: true })
      }
      let langObserver = null
      if (typeof MutationObserver !== 'undefined' && document.documentElement) {
        let lastObservedLang = getLang()
        langObserver = new MutationObserver(() => {
          const nextLang = getLang()
          if (nextLang !== lastObservedLang) {
            lastObservedLang = nextLang
            renderRadarList()
            notifyAlertUi()
            scheduleSync()
          }
        })
        langObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
      }
      window.addEventListener('resize', scheduleSync)
      window.addEventListener('keydown', onKeyDown)
      window.addEventListener('storage', onStorage)
      onCleanup(() => {
        if (langObserver) { langObserver.disconnect(); langObserver = null }
        window.removeEventListener('resize', scheduleSync)
        window.removeEventListener('keydown', onKeyDown)
        window.removeEventListener('storage', onStorage)
      })

      // Refresh relative timestamps every 30s
      const clockTimer = setInterval(() => {
        if (isRadarActive()) renderRadarList()
        if (alertStack.length > 0) notifyAlertUi()
      }, 30_000)
      onCleanup(() => clearInterval(clockTimer))

      /* ── Optional Progressive Binding to Official DSH Services ── */
      const bindSessions = (sessions, uiSession) => {
        if (disposed) return
        sessionsSvc = sessions || sessionsSvc
        uiSessionSvc = uiSession || uiSessionSvc
        uiWorkspaceSvc = ctx?.get?.('uiWorkspace') || uiWorkspaceSvc
        layoutSvc = ctx?.get?.('layout') || layoutSvc

        const unsubs = []
        if (typeof sessionsSvc?.list?.subscribe === 'function') {
          unsubs.push(sessionsSvc.list.subscribe(() => reconcileSessions()))
        }
        if (typeof uiSessionSvc?.sessionStatus?.subscribe === 'function') {
          unsubs.push(uiSessionSvc.sessionStatus.subscribe(() => reconcileSessions()))
        }
        if (typeof layoutSvc?.panelInfo?.subscribe === 'function') {
          unsubs.push(layoutSvc.panelInfo.subscribe(() => {
            renderRadarList()
            updateAlertLeftOffset()
          }))
        }
        const remoteSvc = ctx?.get?.('remote')
        if (typeof remoteSvc?.$on === 'function') {
          try {
            const off = remoteSvc.$on('api-session/status', () => reconcileSessions())
            if (typeof off === 'function') unsubs.push(off)
          } catch {}
        }
        reconcileSessions()
        onCleanup(() => {
          for (const u of unsubs) { try { u?.() } catch {} }
        })
      }

        if (typeof ctx?.inject === 'function') {
        try {
          onCleanup(ctx.inject(['sessions', 'uiSession'], (subCtx) => {
            bindSessions(subCtx.sessions, subCtx.uiSession)
          }))
        } catch {
          bindSessions(ctx?.get?.('sessions'), ctx?.get?.('uiSession'))
        }
        try {
          onCleanup(ctx.inject(['uiWorkspace'], (subCtx) => {
            uiWorkspaceSvc = subCtx.uiWorkspace
          }))
        } catch {}
        try {
          onCleanup(ctx.inject(['layout'], (subCtx) => {
            layoutSvc = subCtx.layout
          }))
        } catch {}
      } else {
        bindSessions(ctx?.get?.('sessions'), ctx?.get?.('uiSession'))
      }

      /* ── Mount Persistent Alert Stack into `shell.overlay` (with DOM fallback) ── */
      let overlayMountedViaSlot = false
      const mountSlotOverlay = (slots) => {
        if (disposed || overlayMountedViaSlot || !slots || !React) return
        const OverlayComp = createReactOverlayComponent()
        if (!OverlayComp) return
        try {
          const stop = slots.inject('shell.overlay', () =>
            slots.register(
              { name: 'shell.overlay', id: 'dsh-sidebar-layout.alerts', order: 60 },
              OverlayComp,
            ),
          )
          overlayMountedViaSlot = true
          if (fallbackAlertRoot) {
            fallbackAlertRoot.remove()
            fallbackAlertRoot = null
          }
          if (typeof stop === 'function') onCleanup(stop)
        } catch {}
      }

      const mountFallbackOverlay = () => {
        if (disposed || overlayMountedViaSlot || fallbackAlertRoot || !document.body) return
        fallbackAlertRoot = document.createElement('div')
        fallbackAlertRoot.className = 'dswl-alert-stack dswl-injected'
        fallbackAlertRoot.setAttribute('aria-live', 'polite')
        fallbackAlertRoot.style.display = 'none'
        document.body.appendChild(fallbackAlertRoot)
        alertListeners.add(renderFallbackAlerts)
        renderFallbackAlerts()
        onCleanup(() => {
          alertListeners.delete(renderFallbackAlerts)
          fallbackAlertRoot?.remove()
          fallbackAlertRoot = null
        })
      }

      if (typeof ctx?.inject === 'function' && React) {
        try {
          onCleanup(ctx.inject(['slots'], (subCtx) => mountSlotOverlay(subCtx.slots)))
        } catch {}
      } else if (ctx?.get?.('slots') && React) {
        mountSlotOverlay(ctx.get('slots'))
      }
      if (!overlayMountedViaSlot) mountFallbackOverlay()

      /* ── Complete Spotless Teardown ── */
      return () => {
        disposed = true
        closePopover()
        if (searchTimer) clearTimeout(searchTimer)
        if (searchAbort) { try { searchAbort.abort() } catch {} }
        if (rafId !== 0 && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        if (bodyObserver) { bodyObserver.disconnect(); bodyObserver = null }
        if (sidebarObserver) { sidebarObserver.disconnect(); sidebarObserver = null }
        if (sidebarResizeObserver) { sidebarResizeObserver.disconnect(); sidebarResizeObserver = null }
        for (const [nav, handlers] of guardedNavs.entries()) {
          nav.removeEventListener('wheel', handlers.wheel)
          nav.removeEventListener('scroll', handlers.scroll)
          nav.removeAttribute(ATTRS.navGuarded)
          nav.removeAttribute(ATTRS.navFade)
        }
        guardedNavs.clear()
        for (const el of mutatedPanels) {
          el.style.removeProperty('order')
          el.removeAttribute(ATTRS.panelKey)
          el.removeAttribute(ATTRS.panelPinned)
          el.removeAttribute(ATTRS.panelHidden)
        }
        mutatedPanels.clear()
        for (const node of document.querySelectorAll('.dswl-injected')) node.remove()
        const viewport = document.querySelector('[data-sidebar-scrollport]')
        if (viewport) viewport.style.removeProperty('--dswl-nav-max')
        for (const attr of Object.values(ATTRS)) document.documentElement.removeAttribute(attr)
        document.documentElement.style.removeProperty('--dswl-alert-left')
        for (let i = cleanups.length - 1; i >= 0; i -= 1) {
          try { cleanups[i]() } catch {}
        }
        cleanups.length = 0
      }
    }

    return {
      inject: [],
      apply(ctx) {
        ctx.effect(
          () => createRuntime(ctx),
          'dsh-sidebar-layout: sidebar mission control (split layout + session radar + persistent alerts)',
        )
      },
    }
  },
})
