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
      radarPrefs: STORAGE_PREFIX + 'radar-prefs', // { viewMode, sortBy, statusFilter, readFilter, archiveFilter, workspaceFilter, pinActive, collapsedGroups }
      readMarks: STORAGE_PREFIX + 'read-marks', // { [sessionId]: epochMs }
      archiveMarks: STORAGE_PREFIX + 'archive-marks', // string[]
      alertsMuted: STORAGE_PREFIX + 'alerts-muted',
      alertsMode: STORAGE_PREFIX + 'alerts-mode', // 'pill' | 'cards' | 'off'
      disabled: STORAGE_PREFIX + 'disabled', // string[] parts turned off by the user / another plugin
    }

    const ATTRS = {
      active: 'data-dswl-active',
      owns: 'data-dswl-owns',
      region: 'data-dswl-region',
      alertsMode: 'data-dswl-alerts',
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
        filterIdle: '空闲',
        filterUnread: '未读',
        filterRead: '已读',
        archiveInbox: '未归档',
        archiveArchived: '已归档',
        archiveAll: '全部',
        viewFlat: '平铺',
        viewDate: '按日期',
        viewWorkspace: '按工作区',
        viewCycleTitle: '切换列表视图：平铺 / 日期 / 工作区',
        readFilterTitle: '按已读状态筛选',
        archiveFilterTitle: '按归档状态筛选',
        markRead: '标为已读',
        markUnread: '标为未读',
        archiveAction: '归档会话',
        unarchiveAction: '取消归档',
        workspaceNone: '未归属工作区',
        alertsModeTitle: '切换提醒显示：胶囊 / 卡片 / 关闭',
        alertsPill: '胶囊',
        alertsCards: '卡片',
        alertsOff: '关闭',
        pinActiveShort: '置顶',
        rowActions: '会话操作',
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
        filterIdle: 'Idle',
        filterUnread: 'Unread',
        filterRead: 'Read',
        archiveInbox: 'Inbox',
        archiveArchived: 'Archived',
        archiveAll: 'All',
        viewFlat: 'Flat',
        viewDate: 'Date',
        viewWorkspace: 'Workspace',
        viewCycleTitle: 'Switch list view: flat / date / workspace',
        readFilterTitle: 'Filter by read state',
        archiveFilterTitle: 'Filter by archive state',
        markRead: 'Mark as read',
        markUnread: 'Mark as unread',
        archiveAction: 'Archive session',
        unarchiveAction: 'Unarchive session',
        workspaceNone: 'No workspace',
        alertsModeTitle: 'Alert display: pill / cards / off',
        alertsPill: 'Pill',
        alertsCards: 'Cards',
        alertsOff: 'Off',
        pinActiveShort: 'Pin',
        rowActions: 'Session actions',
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
      // Status glyphs (icon-first rows)
      shield: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.2 13 4v4.1c0 3-2.1 4.9-5 5.7-2.9-.8-5-2.7-5-5.7V4l5-1.8Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><path d="M8 6v2.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8" cy="10.7" r=".75" fill="currentColor"/></svg>',
      bubble: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 7.6c0 2.5-2.2 4.5-5 4.5-.7 0-1.4-.1-2-.4L3 13l.7-2.3A4.3 4.3 0 0 1 3 7.6c0-2.5 2.2-4.5 5-4.5s5 2 5 4.5Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><circle cx="6" cy="7.7" r=".7" fill="currentColor"/><circle cx="8.2" cy="7.7" r=".7" fill="currentColor"/><circle cx="10.4" cy="7.7" r=".7" fill="currentColor"/></svg>',
      warn: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.6" stroke="currentColor" stroke-width="1.35"/><path d="M8 4.9v3.9" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><circle cx="8" cy="11.2" r=".8" fill="currentColor"/></svg>',
      check: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8.4 6.4 11.3 12.5 5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      spinner: '<svg class="dswl-spin" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.4" stroke="currentColor" stroke-width="1.6" opacity=".22"/><path d="M13.4 8A5.4 5.4 0 0 0 8 2.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
      archive: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.4" y="3" width="11.2" height="2.6" rx="1" stroke="currentColor" stroke-width="1.3"/><path d="M3.4 5.6v6.4c0 .7.6 1.2 1.2 1.2h6.8c.6 0 1.2-.5 1.2-1.2V5.6" stroke="currentColor" stroke-width="1.3"/><path d="M6.4 8.4h3.2" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>',
      inbox: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.6 9.2 4.2 4a1.4 1.4 0 0 1 1.3-1h5a1.4 1.4 0 0 1 1.3 1l1.6 5.2v2.4c0 .8-.6 1.4-1.4 1.4H4c-.8 0-1.4-.6-1.4-1.4V9.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M2.6 9.3h3l.7 1.3h2.4l.7-1.3h3" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
      folder: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.6 5.2c0-.8.6-1.4 1.4-1.4h2.2l1.2 1.3h4.6c.8 0 1.4.6 1.4 1.4v4.9c0 .8-.6 1.4-1.4 1.4H4c-.8 0-1.4-.6-1.4-1.4V5.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
      mail: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.4" y="3.8" width="11.2" height="8.4" rx="1.4" stroke="currentColor" stroke-width="1.3"/><path d="m3.2 5 4.8 3.4L12.8 5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      mailOpen: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.4 6.4 8 2.9l5.6 3.5v5.2c0 .7-.6 1.3-1.3 1.3H3.7c-.7 0-1.3-.6-1.3-1.3V6.4Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="m2.7 6.6 5.3 3.4 5.3-3.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      dots: '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3.6" cy="8" r="1"/><circle cx="8" cy="8" r="1"/><circle cx="12.4" cy="8" r="1"/></svg>',
      // Overflow menu actions
      eye: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8s2.3-3.6 6-3.6S14 8 14 8s-2.3 3.6-6 3.6S2 8 2 8Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><circle cx="8" cy="8" r="1.7" stroke="currentColor" stroke-width="1.3"/></svg>',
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

    /* ── Read/unread derivation (mirrors lib/radar-core.js computeUnread) ── */
    const computeUnread = (item, readMap) => {
      if (!item) return false
      if (item.archived) return false
      const status = item.status
      if (status === 'approval' || status === 'question' || status === 'error') return true
      if (status === 'running') return false
      const readAt = readMap instanceof Map ? Number(readMap.get(item.id) || 0) : 0
      if (readAt > 0) return (Number(item.updatedAt) || 0) > readAt
      return Boolean(item.completionUnread)
    }

    const countRadarStatuses = (entries, opts) => {
      const readMap = opts?.readMap instanceof Map ? opts.readMap : null
      const counts = { all: 0, attention: 0, approval: 0, question: 0, running: 0, done: 0, error: 0, idle: 0, unread: 0, read: 0, archived: 0, inbox: 0 }
      for (const item of entries) {
        if (item.blank) continue
        if (item.archived) { counts.archived += 1; continue }
        counts.all += 1
        counts.inbox += 1
        if (item.status === 'approval') { counts.approval += 1; counts.attention += 1 }
        else if (item.status === 'question') { counts.question += 1; counts.attention += 1 }
        else if (item.status === 'error') { counts.error += 1; counts.attention += 1 }
        else if (item.status === 'running') counts.running += 1
        else if (item.status === 'done') counts.done += 1
        else counts.idle += 1
        if (computeUnread(item, readMap)) counts.unread += 1
        else counts.read += 1
      }
      return counts
    }

    const filterAndSortSessions = (entries, opts) => {
      const o = opts || {}
      const statusFilter = o.statusFilter || 'all'
      const sortBy = o.sortBy || 'updated'
      const readFilter = o.readFilter || 'all'
      const archiveFilter = o.archiveFilter || 'inbox'
      const workspaceFilter = o.workspaceFilter || ''
      const readMap = o.readMap instanceof Map ? o.readMap : null
      const q = String(o.query || '').trim().toLowerCase()
      const snippetMap = o.searchSnippets instanceof Map ? o.searchSnippets : null
      const filtered = []
      for (const item of entries) {
        if (item.blank) continue
        if (archiveFilter === 'archived') {
          if (!item.archived) continue
        } else if (archiveFilter !== 'all') {
          if (item.archived) continue
        }
        if (statusFilter === 'attention') {
          if (item.status !== 'approval' && item.status !== 'question' && item.status !== 'error') continue
        } else if (statusFilter !== 'all' && item.status !== statusFilter) {
          continue
        }
        if (readFilter === 'unread' && !computeUnread(item, readMap)) continue
        if (readFilter === 'read' && computeUnread(item, readMap)) continue
        if (workspaceFilter) {
          const wsKey = item.workspaceKey || item.cwd || ''
          if (wsKey !== workspaceFilter) continue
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

    const DAY_MS = 86_400_000
    const pad2 = (n) => String(n).padStart(2, '0')

    const formatDayLabel = (timestamp, now, lang) => {
      const ts = Number(timestamp)
      if (!Number.isFinite(ts) || ts <= 0) return ''
      const d = new Date(ts)
      if (lang === 'en') {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        return `${months[d.getMonth()]} ${d.getDate()}`
      }
      return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
    }

    const formatDateGroupLabel = (key, now, lang) => {
      const isEn = lang === 'en'
      const today = formatDayLabel(now, now, lang)
      const yesterday = formatDayLabel(now - DAY_MS, now, lang)
      if (key === 'today') return isEn ? `Today · ${today}` : `今天 · ${today}`
      if (key === 'yesterday') return isEn ? `Yesterday · ${yesterday}` : `昨天 · ${yesterday}`
      if (key === 'week') {
        const from = formatDayLabel(now - 6 * DAY_MS, now, lang)
        return isEn ? `Last 7 days · ${from} – ${today}` : `近 7 天 · ${from} ~ ${today}`
      }
      if (key === 'active') return isEn ? 'Active & Action Needed' : '活跃 / 待处理'
      return isEn ? 'Earlier' : '更早'
    }

    const groupSessionsByDate = (entries, now, options) => {
      const opts = typeof options === 'boolean' ? { pinActive: options } : (options || {})
      const pinActive = opts.pinActive !== false
      const lang = opts.lang || 'zh'
      const startOfToday = new Date(now)
      startOfToday.setHours(0, 0, 0, 0)
      const todayMs = startOfToday.getTime()
      const yesterdayMs = todayMs - DAY_MS
      const weekMs = todayMs - 6 * DAY_MS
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
        let unreadCount = 0
        for (const item of buckets[key]) {
          if (item.status === 'approval' || item.status === 'question' || item.status === 'error') attentionCount += 1
          else if (item.status === 'running') runningCount += 1
          if (item.unread) unreadCount += 1
        }
        let dayGroups = null
        if (key === 'week' || key === 'earlier') {
          const byDay = new Map()
          for (const item of buckets[key]) {
            const d = new Date(Number(item.updatedAt) || 0)
            d.setHours(0, 0, 0, 0)
            const dayKey = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
            if (!byDay.has(dayKey)) byDay.set(dayKey, [])
            byDay.get(dayKey).push(item)
          }
          dayGroups = [...byDay.entries()]
            .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
            .map(([dayKey, items]) => ({ dayKey, dateLabel: formatDayLabel(items[0]?.updatedAt || 0, now, lang), items, count: items.length }))
        }
        groups.push({
          key,
          items: buckets[key],
          count: buckets[key].length,
          attentionCount,
          runningCount,
          unreadCount,
          dateLabel: formatDateGroupLabel(key, now, lang),
          dayGroups,
        })
      }
      return groups
    }

    const groupSessionsByWorkspace = (entries) => {
      const map = new Map()
      for (const item of entries) {
        const key = item.workspaceKey || item.cwd || '__none__'
        if (!map.has(key)) {
          map.set(key, { key, cwd: item.cwd || '', label: key === '__none__' ? '' : shortPathName(item.cwd || key), items: [] })
        }
        map.get(key).items.push(item)
      }
      const groups = [...map.values()].map((g) => {
        let attentionCount = 0
        let runningCount = 0
        let unreadCount = 0
        let latest = 0
        for (const item of g.items) {
          if (item.status === 'approval' || item.status === 'question' || item.status === 'error') attentionCount += 1
          else if (item.status === 'running') runningCount += 1
          if (item.unread) unreadCount += 1
          latest = Math.max(latest, Number(item.updatedAt) || 0)
        }
        return { ...g, count: g.items.length, attentionCount, runningCount, unreadCount, latest }
      })
      groups.sort((a, b) => {
        if (a.key === '__none__') return 1
        if (b.key === '__none__') return -1
        return b.latest - a.latest
      })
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
      return formatDayLabel(ts, now, lang)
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
/* ══════════════════════════════════════════════════════════════════════════
   v2.1.0 · Everything below is scoped to nodes this plugin explicitly owns.
   Global rules are gated behind :root[data-dswl-active="1"], so a disabled
   plugin (or another theme plugin that took over) sees zero CSS side effects.
   ══════════════════════════════════════════════════════════════════════════ */
:root[data-dswl-active="1"] {
  --dswl-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --dswl-c-approval: var(--dsw-alias-state-warn-primary, #d97706);
  --dswl-c-question: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #2563eb));
  --dswl-c-error: var(--dsw-alias-state-error-primary, #dc2626);
  --dswl-c-running: var(--dsw-alias-brand-primary, var(--dsw-alias-state-business-primary, #3b82f6));
  --dswl-c-done: var(--dsw-alias-state-success-primary, #16a34a);
  --dswl-c-unread: var(--dsw-alias-brand-primary, var(--dsw-alias-state-business-primary, #2563eb));
  --dswl-row-h: 30px;
  --dswl-radius: var(--dsw-radius-sm, 7px);
  --dswl-border: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
  --dswl-hover: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
  --dswl-layer1: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.06));
  --dswl-layer2: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, rgba(128, 128, 128, 0.12)));
  --dswl-label1: var(--dsw-alias-label-primary, currentColor);
  --dswl-label2: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.92));
  --dswl-label3: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.72));
  --dswl-sidebar-w: 272px;
  --dswl-composer-h: 0px;
}

/* ── 1) Split layout: additive only, never re-declares host display/overflow ── */
[data-sidebar-scrollport][data-dswl-owns="1"] {
  position: relative;
  min-height: 0;
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav {
  flex: 0 1 auto;
  min-height: 0;
  max-height: var(--dswl-nav-max, 36%);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  transition: max-height 120ms var(--dswl-ease);
}
:root[data-dswl-dragging="1"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav {
  transition: none !important;
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav[data-dswl-fade="bottom"] {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent 100%);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent 100%);
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav[data-dswl-fade="top"] {
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 18px);
  mask-image: linear-gradient(to bottom, transparent 0%, #000 18px);
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav[data-dswl-fade="both"] {
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 16px, #000 calc(100% - 16px), transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0%, #000 16px, #000 calc(100% - 16px), transparent 100%);
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav {
  display: flex;
  flex-direction: column;
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav > [data-dswl-panel-hidden="1"] {
  display: none !important;
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav > [data-dswl-panel-pinned="1"] {
  position: relative;
}
[data-sidebar-scrollport][data-dswl-owns="1"] > nav > [data-dswl-panel-pinned="1"]::before {
  content: "";
  position: absolute;
  left: 2px;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 12px;
  border-radius: 2px;
  background: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  opacity: 0.6;
  pointer-events: none;
}

/* Workspace region: only the element we tagged, and only its direct child wrapper */
[data-dswl-region="1"] {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
[data-dswl-region="1"] > * {
  min-height: 0;
}
:root[data-dswl-collapsed="1"] [data-dswl-region="1"] {
  flex: 0 0 auto !important;
  min-height: 0 !important;
}
:root[data-dswl-collapsed="1"] [data-dswl-region="1"] [class*="listArea"],
:root[data-dswl-collapsed="1"] .dswl-radar-bar,
:root[data-dswl-collapsed="1"] .dswl-radar-list {
  display: none !important;
}
:root[data-dswl-collapsed="1"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav {
  max-height: none !important;
  flex: 1 1 auto !important;
}

/* ── 1a) Compact control bar above the nav panel list ── */
.dswl-nav-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 2px 6px 3px 10px;
  min-height: 22px;
  color: var(--dswl-label3);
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
.dswl-nav-bar-title:hover { color: var(--dswl-label1); }
.dswl-nav-bar-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  opacity: 0.68;
  transition: opacity 140ms ease;
}
[data-sidebar-scrollport][data-dswl-owns="1"]:hover .dswl-nav-bar-actions,
.dswl-nav-bar:focus-within .dswl-nav-bar-actions { opacity: 1; }

/* ── 1b) Icon buttons (icon-first, text only in tooltips) ── */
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
  border-radius: var(--dswl-radius);
  background: transparent;
  color: var(--dswl-label3);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, transform 90ms ease;
}
.dswl-icon-btn:hover {
  background: var(--dswl-hover);
  color: var(--dswl-label1);
}
.dswl-icon-btn:active { transform: scale(0.94); }
.dswl-icon-btn[aria-pressed="true"],
.dswl-icon-btn.is-active {
  background: var(--dswl-hover);
  color: var(--dsw-alias-brand-primary, var(--dswl-label1));
}
.dswl-icon-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dswl-c-question));
  outline-offset: -2px;
}
.dswl-icon-btn > svg { display: block; }
.dswl-count-dot {
  min-width: 13px;
  height: 13px;
  padding: 0 3px;
  border-radius: 99px;
  background: var(--dswl-c-error);
  color: #fff;
  font-size: 9px;
  line-height: 13px;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

/* ── 1c) Nav layout modes ── */
:root[data-dswl-nav-mode="grid2"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px 4px;
  padding: 2px 6px 4px;
  align-content: start;
}
:root[data-dswl-nav-mode="grid2"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav > [class*="panelEntry"] { min-width: 0; }
:root[data-dswl-nav-mode="grid2"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav [class*="panelRow"] {
  padding-left: 7px !important;
  padding-right: 6px !important;
  min-height: 28px !important;
  gap: 6px !important;
}
:root[data-dswl-nav-mode="grid2"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav [class*="panelTitle"] {
  font-size: 12px !important;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:root[data-dswl-nav-mode="grid2"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav [class*="panelUnpin"] { display: none !important; }

:root[data-dswl-nav-mode="dock"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
  gap: 4px;
  padding: 3px 8px 5px;
  align-content: start;
}
:root[data-dswl-nav-mode="dock"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav > [class*="panelEntry"] {
  min-width: 0;
  justify-content: center;
}
:root[data-dswl-nav-mode="dock"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav > [data-dswl-panel-pinned="1"]::before {
  left: 50%;
  top: 2px;
  transform: translateX(-50%);
  width: 10px;
  height: 2px;
}
:root[data-dswl-nav-mode="dock"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav [class*="panelRow"] {
  width: 100%;
  height: 34px !important;
  min-height: 34px !important;
  padding: 0 !important;
  justify-content: center !important;
  border-radius: var(--dswl-radius);
}
:root[data-dswl-nav-mode="dock"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav [class*="panelTitle"],
:root[data-dswl-nav-mode="dock"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav [class*="panelUnpin"] { display: none !important; }

:root[data-dswl-nav-collapsed="1"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav { display: none !important; }
:root[data-dswl-nav-collapsed="1"] .dswl-nav-collapse-btn svg { transform: rotate(-90deg); }
.dswl-nav-collapse-btn svg { transition: transform 150ms var(--dswl-ease); }

/* ── 1d) Splitter ── */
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
  background: var(--dswl-border);
  transition: height 120ms ease, background-color 120ms ease, width 150ms var(--dswl-ease);
  border-radius: 99px;
}
.dswl-splitter:hover::before,
.dswl-splitter:focus-visible::before,
:root[data-dswl-dragging="1"] .dswl-splitter::before {
  height: 3px;
  width: 56%;
  background: var(--dsw-alias-brand-primary, var(--dswl-c-question));
}
.dswl-splitter:focus-visible { outline: none; }
:root[data-dswl-dragging="1"],
:root[data-dswl-dragging="1"] * {
  cursor: ns-resize !important;
  user-select: none !important;
}

/* ── 1e) Workspace header controls ── */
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
  background: var(--dswl-layer1);
  color: var(--dswl-label2);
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
  border-radius: var(--dswl-radius);
  background: transparent;
  color: var(--dswl-label3);
  cursor: pointer;
}
.dswl-ws-toggle:hover { background: var(--dswl-hover); color: var(--dswl-label1); }
.dswl-ws-toggle svg { transition: transform 150ms var(--dswl-ease); }
:root[data-dswl-collapsed="1"] .dswl-ws-toggle svg { transform: rotate(-90deg); }

/* ── 1f) Compact density ── */
:root[data-dswl-density="compact"] [data-sidebar-scrollport][data-dswl-owns="1"] > nav [class*="panelRow"] {
  min-height: 26px !important;
  padding-top: 1px !important;
  padding-bottom: 1px !important;
}
:root[data-dswl-density="compact"] .dswl-radar-row { padding: 3px 7px; }
:root[data-dswl-density="compact"] { --dswl-row-h: 26px; }

/* ── 2) Panel manager popover ── */
.dswl-panel-popover {
  position: fixed;
  z-index: 9990;
  width: 236px;
  max-height: 320px;
  display: flex;
  flex-direction: column;
  border-radius: var(--dsw-radius-md, 10px);
  background: var(--dswl-layer2);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22);
  color: var(--dswl-label1);
  font-size: 12px;
  overflow: hidden;
  animation: dswl-pop 140ms var(--dswl-ease);
}
.dswl-panel-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px 6px;
  border-bottom: 0.5px solid var(--dswl-border);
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
  border-radius: var(--dswl-radius);
}
.dswl-panel-pop-item:hover { background: var(--dswl-hover); }
.dswl-panel-pop-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dswl-panel-pop-item.is-hidden .dswl-panel-pop-name { opacity: 0.48; text-decoration: line-through; }
.dswl-mini-chip {
  appearance: none;
  border: 0.5px solid var(--dswl-border);
  background: transparent;
  color: var(--dswl-label2);
  border-radius: 5px;
  height: 20px;
  padding: 0 6px;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}
.dswl-mini-chip:hover { background: var(--dswl-hover); color: var(--dswl-label1); }
.dswl-mini-chip.is-on {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, var(--dswl-c-question)) 55%, transparent);
  color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, var(--dswl-c-question)) 10%, transparent);
}

/* ── 3) Session radar: control bar ── */
.dswl-radar-bar {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 4px 8px 6px;
  border-bottom: 0.5px solid var(--dswl-border);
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
  border-radius: var(--dswl-radius);
  border: 0.5px solid var(--dswl-border);
  background: var(--dswl-layer1);
  color: var(--dswl-label3);
  transition: border-color 140ms ease;
}
.dswl-radar-search-wrap:focus-within {
  border-color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  color: var(--dswl-label1);
}
.dswl-radar-search-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--dswl-label1);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
}
.dswl-radar-search-input::placeholder { color: var(--dswl-label3); }

/* Segmented icon toggles (read state / archive / view) */
.dswl-seg {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 1px;
  border-radius: 7px;
  background: var(--dswl-layer1);
}
.dswl-seg-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 20px;
  height: 20px;
  padding: 0 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dswl-label3);
  font: inherit;
  font-size: 10.5px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 110ms ease, color 110ms ease;
}
.dswl-seg-btn:hover { color: var(--dswl-label1); }
.dswl-seg-btn[aria-pressed="true"] {
  background: var(--dswl-layer2);
  color: var(--dswl-label1);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
.dswl-seg-btn.is-unread-on { color: var(--dswl-c-unread); }
.dswl-seg-btn .dswl-seg-n { font-variant-numeric: tabular-nums; opacity: 0.75; }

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
  background: var(--dswl-layer1);
  color: var(--dswl-label2);
  font: inherit;
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.dswl-pill:hover { background: var(--dswl-hover); color: var(--dswl-label1); }
.dswl-pill.is-zero { opacity: 0.5; }
.dswl-pill.is-active {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, var(--dswl-c-question)) 14%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, var(--dswl-c-question)) 38%, transparent);
  color: var(--dswl-label1);
  font-weight: 500;
}
.dswl-pill.is-attention:not(.is-zero) {
  color: var(--dswl-c-approval);
  background: color-mix(in srgb, var(--dswl-c-approval) 13%, transparent);
}
.dswl-pill.is-attention.is-active { border-color: var(--dswl-c-approval); color: var(--dswl-c-approval); }
.dswl-pill.is-error:not(.is-zero) {
  color: var(--dswl-c-error);
  background: color-mix(in srgb, var(--dswl-c-error) 12%, transparent);
}
.dswl-pill-n {
  font-variant-numeric: tabular-nums;
  font-size: 10px;
  opacity: 0.8;
}

/* ── 3a) Radar list ── */
:root[data-dswl-radar-active="1"] [data-dswl-region="1"] [class*="listArea"] { display: none !important; }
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
:root[data-dswl-radar-active="1"] .dswl-radar-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.dswl-radar-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 2px 4px 4px;
  font-size: 11px;
  color: var(--dswl-label3);
}
.dswl-radar-meta-actions { display: inline-flex; align-items: center; gap: 4px; }

/* Group headers (date / workspace / day) */
.dswl-group-head,
.dswl-day-head {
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
  color: var(--dswl-label3);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  border-radius: 5px;
}
.dswl-group-head:hover,
.dswl-day-head:hover { background: var(--dswl-hover); color: var(--dswl-label2); }
.dswl-day-head {
  font-weight: 500;
  font-size: 10.5px;
  padding: 3px 6px 2px;
  letter-spacing: 0.02em;
  text-transform: none;
  opacity: 0.9;
}
.dswl-group-head-left,
.dswl-day-head-left {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.dswl-group-head svg,
.dswl-day-head svg { transition: transform 140ms var(--dswl-ease); flex: none; }
.dswl-group-head[aria-expanded="false"] svg,
.dswl-day-head[aria-expanded="false"] svg { transform: rotate(-90deg); }
.dswl-group-head-badges {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
}
.dswl-date-label {
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
  font-weight: 400;
}
.dswl-group-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 42%;
}
.dswl-ws-path {
  font-size: 10px;
  opacity: 0.6;
  font-weight: 400;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 42%;
  direction: rtl;
  text-align: left;
}

/* Session rows: icon-first, text only as tooltip */
.dswl-radar-row {
  appearance: none;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: var(--dswl-row-h);
  padding: 4px 8px;
  border: 0.5px solid transparent;
  border-radius: var(--dswl-radius);
  background: transparent;
  color: var(--dswl-label1);
  font: inherit;
  font-size: 12.5px;
  line-height: 17px;
  text-align: left;
  cursor: pointer;
  transition: background-color 110ms ease, border-color 110ms ease;
}
.dswl-radar-row:hover { background: var(--dswl-hover); }
.dswl-radar-row.is-current {
  background: var(--dswl-hover);
  border-color: var(--dswl-border);
}
.dswl-radar-row.is-unread .dswl-radar-row-title { font-weight: 600; }
.dswl-radar-row.is-archived { opacity: 0.62; }
.dswl-radar-row-top {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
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
  color: var(--dswl-label3);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}
.dswl-row-icons {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
}
.dswl-radar-row-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 20px;
  font-size: 11px;
  line-height: 15px;
  color: var(--dswl-label3);
  min-width: 0;
}
.dswl-radar-row-sub-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Status glyphs (replace verbose text tags) */
.dswl-glyph {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  border-radius: 4px;
  color: var(--dswl-label3);
}
.dswl-glyph svg { display: block; }
.dswl-glyph.is-approval { color: var(--dswl-c-approval); }
.dswl-glyph.is-question { color: var(--dswl-c-question); }
.dswl-glyph.is-error { color: var(--dswl-c-error); }
.dswl-glyph.is-running { color: var(--dswl-c-running); }
.dswl-glyph.is-done { color: var(--dswl-c-done); }
.dswl-glyph.is-archived { color: var(--dswl-label3); opacity: 0.7; }
.dswl-glyph.is-unread { color: var(--dswl-c-unread); }

/* Unread marker: small solid dot on the left, like the host's own list */
.dswl-unread {
  flex: none;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--dswl-c-unread);
  margin-right: -2px;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dswl-c-unread) 16%, transparent);
}
.dswl-unread.is-empty { background: transparent; box-shadow: none; }

/* Spinner for running (token-based, no layout impact) */
.dswl-spin { animation: dswl-rotate 1.1s linear infinite; transform-origin: 50% 50%; }
@keyframes dswl-rotate { to { transform: rotate(360deg); } }

/* Status tag kept for alert cards only */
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
.dswl-status-tag.is-idle { color: var(--dswl-label3); background: var(--dswl-layer1); }

/* Legacy dot (kept for compatibility with older markup) */
.dswl-dot {
  position: relative;
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dswl-label3);
  opacity: 0.4;
}
.dswl-dot.is-approval { background: var(--dswl-c-approval); opacity: 1; }
.dswl-dot.is-question { background: var(--dswl-c-question); opacity: 1; }
.dswl-dot.is-error { background: var(--dswl-c-error); opacity: 1; }
.dswl-dot.is-done { background: var(--dswl-c-done); opacity: 1; }
.dswl-dot.is-running { background: var(--dswl-c-running); opacity: 1; }

.dswl-radar-empty {
  padding: 20px 10px;
  text-align: center;
  font-size: 12px;
  color: var(--dswl-label3);
}

/* ── 4) Alert dock: constrained to the sidebar column so it can never cover
        the composer / stop button in the main pane ── */
.dswl-alert-stack {
  position: fixed;
  left: var(--dswl-alert-x, 12px);
  bottom: calc(var(--dswl-composer-h, 0px) + 14px);
  z-index: 9980;
  width: min(300px, calc(var(--dswl-sidebar-w, 272px) - 20px));
  max-height: 62vh;
  display: flex;
  flex-direction: column;
  gap: 7px;
  pointer-events: none;
  font-size: 12.5px;
  line-height: 18px;
  color: var(--dswl-label1);
}
:root[data-dswl-alerts="off"] .dswl-alert-stack { display: none !important; }

/* Pill mode: a single compact summary chip, expands on click */
.dswl-alert-pill {
  pointer-events: auto;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px 0 7px;
  border-radius: 99px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));
  background: var(--dswl-layer2);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.16);
  color: var(--dswl-label1);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}
.dswl-alert-pill:hover { background: var(--dswl-hover); }
.dswl-alert-pill .dswl-pill-n { font-size: 10.5px; }

.dswl-alert-stack-bar {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 7px;
  border-radius: var(--dswl-radius);
  background: var(--dswl-layer2);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.12);
  font-size: 11px;
  color: var(--dswl-label2);
}
.dswl-alert-card {
  pointer-events: auto;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px 9px 13px;
  border-radius: var(--dsw-radius-md, 10px);
  background: var(--dswl-layer2);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.16);
  overflow: hidden;
  animation: dswl-alert-in 180ms var(--dswl-ease);
}
.dswl-alert-card::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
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
  gap: 6px;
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
  min-width: 0;
}
.dswl-alert-title {
  font-weight: 600;
  font-size: 12.5px;
  color: var(--dswl-label1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.dswl-alert-title:hover { text-decoration: underline; }
.dswl-alert-detail {
  font-size: 11.5px;
  line-height: 16px;
  color: var(--dswl-label2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.dswl-alert-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.dswl-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--dswl-radius);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));
  background: var(--dswl-layer1);
  color: var(--dswl-label1);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, opacity 120ms ease, transform 90ms ease;
}
.dswl-btn:hover:not(:disabled) { background: var(--dswl-hover); }
.dswl-btn:active:not(:disabled) { transform: scale(0.97); }
.dswl-btn:disabled { opacity: 0.55; cursor: default; }
.dswl-btn-primary {
  background: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  border-color: var(--dsw-alias-brand-primary, var(--dswl-c-question));
  color: var(--dsw-alias-label-on-brand, #fff);
}
.dswl-btn-primary:hover:not(:disabled) { opacity: 0.9; background: var(--dsw-alias-brand-primary, var(--dswl-c-question)); }
.dswl-btn-danger {
  color: var(--dswl-c-error);
  border-color: color-mix(in srgb, var(--dswl-c-error) 45%, transparent);
}
.dswl-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dswl-c-error) 12%, transparent); }
.dswl-alert-reply { display: flex; align-items: center; gap: 5px; }
.dswl-alert-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 26px;
  padding: 0 7px;
  border-radius: var(--dswl-radius);
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dswl-label1);
  font: inherit;
  font-size: 12px;
  outline: none;
}
.dswl-alert-input:focus { border-color: var(--dsw-alias-brand-primary, var(--dswl-c-question)); }
.dswl-alert-feedback { font-size: 11px; color: var(--dswl-c-error); }
.dswl-alert-feedback.is-ok { color: var(--dswl-c-done); }

@keyframes dswl-pop {
  from { opacity: 0; transform: translateY(-4px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes dswl-alert-in {
  from { opacity: 0; transform: translateY(8px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .dswl-alert-card,
  .dswl-panel-popover,
  .dswl-spin { animation: none !important; }
  [data-sidebar-scrollport][data-dswl-owns="1"] > nav,
  .dswl-ws-toggle svg,
  .dswl-nav-collapse-btn svg,
  .dswl-group-head svg,
  .dswl-day-head svg { transition: none !important; }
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
        const legacyDate = Boolean(p.dateGroup)
        const viewMode = ['flat', 'date', 'workspace'].includes(p.viewMode)
          ? p.viewMode
          : legacyDate ? 'date' : 'flat'
        return {
          viewMode,
          sortBy: ['updated', 'status', 'native'].includes(p.sortBy) ? p.sortBy : 'native',
          statusFilter: ['all', 'attention', 'running', 'done', 'error', 'idle'].includes(p.statusFilter) ? p.statusFilter : 'all',
          readFilter: ['all', 'unread', 'read'].includes(p.readFilter) ? p.readFilter : 'all',
          archiveFilter: ['inbox', 'archived', 'all'].includes(p.archiveFilter) ? p.archiveFilter : 'inbox',
          workspaceFilter: typeof p.workspaceFilter === 'string' ? p.workspaceFilter : '',
          pinActive: p.pinActive !== false,
          collapsedGroups: p.collapsedGroups && typeof p.collapsedGroups === 'object' ? p.collapsedGroups : {},
          collapsedWorkspaces: p.collapsedWorkspaces && typeof p.collapsedWorkspaces === 'object' ? p.collapsedWorkspaces : {},
        }
      })()
      let alertsMuted = readStr(KEYS.alertsMuted, '0') === '1'
      let alertsMode = (() => {
        const m = readStr(KEYS.alertsMode, 'pill')
        return ['pill', 'cards', 'off'].includes(m) ? m : 'pill'
      })()
      /* Parts another plugin (or the user) may switch off: 'layout' | 'list' | 'alerts' */
      let disabledParts = (() => {
        const raw = readJson(KEYS.disabled, [])
        return new Set(Array.isArray(raw) ? raw : [])
      })()
      /* Local read/archive marks (Host has no archive API, so this is a local view layer) */
      let readMarks = (() => {
        const raw = readJson(KEYS.readMarks, {})
        const map = new Map()
        if (raw && typeof raw === 'object') {
          for (const [id, ts] of Object.entries(raw)) {
            const n = Number(ts)
            if (id && Number.isFinite(n) && n > 0) map.set(id, n)
          }
        }
        return map
      })()
      let archiveMarks = (() => {
        const raw = readJson(STORAGE_PREFIX + 'archive-marks', [])
        return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [])
      })()
      const saveReadMarks = () => writeJson(KEYS.readMarks, Object.fromEntries(readMarks))
      const saveArchiveMarks = () => writeJson(KEYS.archiveMarks, [...archiveMarks])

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
      let currentCounts = { all: 0, attention: 0, approval: 0, question: 0, running: 0, done: 0, error: 0, idle: 0, unread: 0, read: 0, archived: 0, inbox: 0 }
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
        if (disabledParts.has('list')) return false
        return Boolean(
          searchQuery.trim() ||
          radarPrefs.statusFilter !== 'all' ||
          radarPrefs.readFilter !== 'all' ||
          radarPrefs.archiveFilter !== 'inbox' ||
          radarPrefs.workspaceFilter ||
          radarPrefs.sortBy !== 'native' ||
          radarPrefs.viewMode !== 'flat'
        )
      }

      /* Detect the composer so the alert dock can never cover it */
      const updateComposerMetrics = () => {
        try {
          const root = document.documentElement
          const viewport = document.querySelector('[data-sidebar-scrollport]')
          const sidebar = viewport?.closest('aside, [class*="sidebar"], [class*="Sidebar"]') || viewport?.parentElement
          const rect = sidebar?.getBoundingClientRect?.()
          if (rect && rect.width > 40) {
            root.style.setProperty('--dswl-sidebar-w', `${Math.round(rect.width)}px`)
            // Align the alert dock to the real sidebar edge so theme plugins that add
            // padding or a rail cannot push it over the main pane.
            const left = Math.max(4, Math.round(rect.left) + 10)
            root.style.setProperty('--dswl-alert-x', `${left}px`)
          }
          // The composer/stop button lives at the bottom of the main pane; measure its height,
          // and lift the alert dock only when their horizontal spans actually overlap.
          const composer = document.querySelector('[class*="composer"], [class*="Composer"], [data-composer]')
          const composerRect = composer?.getBoundingClientRect?.()
          const alertX = rect && rect.width > 40 ? Math.max(4, Math.round(rect.left) + 10) : 12
          const alertWidth = Math.min(300, Math.max(120, (rect && rect.width > 40 ? Math.round(rect.width) : 272) - 20))
          const overlapsHorizontally = Boolean(composerRect && (!rect || composerRect.left < alertX + alertWidth))
          const h = overlapsHorizontally && composerRect && composerRect.height > 0 && composerRect.height < 400
            ? Math.round(composerRect.height)
            : 0
          root.style.setProperty('--dswl-composer-h', `${h}px`)
        } catch {}
      }

      const applyRootAttrs = () => {
        const root = document.documentElement
        root.setAttribute(ATTRS.active, disabledParts.size === 3 ? '0' : '1')
        root.setAttribute(ATTRS.wsCollapsed, wsCollapsed ? '1' : '0')
        root.setAttribute(ATTRS.navCollapsed, navCollapsed ? '1' : '0')
        root.setAttribute(ATTRS.navMode, navMode)
        root.setAttribute(ATTRS.density, density)
        root.setAttribute(ATTRS.radarActive, isRadarActive() ? '1' : '0')
        root.setAttribute(ATTRS.alertsMode, alertsMode)

        const viewport = document.querySelector('[data-sidebar-scrollport]')
        if (viewport) {
          if (splitRatio !== null && !wsCollapsed && !navCollapsed && !disabledParts.has('layout')) {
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
        updateComposerMetrics()
      }

      const updateAlertLeftOffset = () => updateComposerMetrics()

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
        const titleEl = bar.querySelector('.dswl-nav-bar-title')
        if (titleEl) titleEl.textContent = tr('navTitle')
        const searchInputEl = document.querySelector('.dswl-radar-search-input')
        if (searchInputEl) {
          searchInputEl.placeholder = tr('searchPlaceholder')
          searchInputEl.setAttribute('aria-label', tr('searchPlaceholder'))
        }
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
          muteBtn.innerHTML = alertsMode === 'off' ? ICON.bellOff : ICON.bell
          muteBtn.setAttribute('aria-pressed', alertsMode === 'off' ? 'true' : 'false')
          const modeName = alertsMode === 'off' ? tr('alertsOff') : alertsMode === 'cards' ? tr('alertsCards') : tr('alertsPill')
          muteBtn.title = `${tr('alertsModeTitle')} · ${modeName}`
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
            const order = ['pill', 'cards', 'off']
            alertsMode = order[(order.indexOf(alertsMode) + 1) % order.length]
            alertsMuted = alertsMode === 'off'
            writeStr(KEYS.alertsMode, alertsMode)
            writeStr(KEYS.alertsMuted, alertsMuted ? '1' : '0')
            alertsExpanded = false
            applyRootAttrs()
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

          /* Row 1 — search + view cycle + sort */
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

          /* View cycle: flat → date → workspace (icon-only, tooltip explains) */
          const viewBtn = document.createElement('button')
          viewBtn.type = 'button'
          viewBtn.className = 'dswl-icon-btn dswl-date-btn'
          viewBtn.addEventListener('click', () => {
            const cycle = ['flat', 'date', 'workspace']
            const idx = cycle.indexOf(radarPrefs.viewMode)
            radarPrefs.viewMode = cycle[(idx + 1) % cycle.length]
            if (radarPrefs.viewMode !== 'flat' && radarPrefs.sortBy === 'native') radarPrefs.sortBy = 'updated'
            if (radarPrefs.viewMode !== 'workspace') radarPrefs.workspaceFilter = ''
            saveRadarPrefs()
            applyRootAttrs()
            renderRadarBarState()
            renderRadarList()
          })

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

          searchRow.appendChild(searchWrap)
          searchRow.appendChild(viewBtn)
          searchRow.appendChild(sortBtn)

          /* Row 2 — status pills (icon + short label + count) */
          const pills = document.createElement('div')
          pills.className = 'dswl-radar-pills'
          const pillDefs = [
            { id: 'all', key: 'filterAll' },
            { id: 'attention', key: 'filterAttention', cls: 'is-attention' },
            { id: 'running', key: 'filterRunning' },
            { id: 'done', key: 'filterDone' },
            { id: 'error', key: 'filterError', cls: 'is-error' },
            { id: 'idle', key: 'filterIdle' },
          ]
          for (const def of pillDefs) {
            const pill = document.createElement('button')
            pill.type = 'button'
            pill.className = 'dswl-pill' + (def.cls ? ` ${def.cls}` : '')
            pill.dataset.filter = def.id
            pill.addEventListener('click', () => {
              radarPrefs.statusFilter = radarPrefs.statusFilter === def.id && def.id !== 'all' ? 'all' : def.id
              if (radarPrefs.statusFilter !== 'all' && radarPrefs.sortBy === 'native') radarPrefs.sortBy = 'updated'
              saveRadarPrefs()
              applyRootAttrs()
              renderRadarBarState()
              renderRadarList()
            })
            pills.appendChild(pill)
          }

          /* Row 3 — read / archive segmented toggles (icon-first, counts inline) */
          const toggles = document.createElement('div')
          toggles.className = 'dswl-radar-pills dswl-radar-toggles'

          const readSeg = document.createElement('div')
          readSeg.className = 'dswl-seg dswl-read-seg'
          for (const def of [
            { id: 'all', icon: ICON.dots, key: 'filterAll' },
            { id: 'unread', icon: ICON.mail, key: 'filterUnread', cls: 'is-unread-on' },
            { id: 'read', icon: ICON.mailOpen, key: 'filterRead' },
          ]) {
            const b = document.createElement('button')
            b.type = 'button'
            b.className = 'dswl-seg-btn dswl-seg-read-' + def.id + (def.cls ? ` ${def.cls}` : '')
            b.dataset.read = def.id
            b.innerHTML = def.icon
            b.addEventListener('click', () => {
              radarPrefs.readFilter = def.id
              saveRadarPrefs()
              applyRootAttrs()
              renderRadarBarState()
              renderRadarList()
            })
            readSeg.appendChild(b)
          }

          const archiveSeg = document.createElement('div')
          archiveSeg.className = 'dswl-seg dswl-archive-seg'
          for (const def of [
            { id: 'inbox', icon: ICON.inbox, key: 'archiveInbox' },
            { id: 'archived', icon: ICON.archive, key: 'archiveArchived' },
          ]) {
            const b = document.createElement('button')
            b.type = 'button'
            b.className = 'dswl-seg-btn dswl-seg-archive-' + def.id
            b.dataset.archive = def.id
            b.innerHTML = def.icon
            b.addEventListener('click', () => {
              radarPrefs.archiveFilter = def.id
              saveRadarPrefs()
              applyRootAttrs()
              renderRadarBarState()
              renderRadarList()
            })
            archiveSeg.appendChild(b)
          }

          toggles.appendChild(readSeg)
          toggles.appendChild(archiveSeg)

          bar.appendChild(searchRow)
          bar.appendChild(pills)
          bar.appendChild(toggles)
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

      const VIEW_ICON = { flat: 'list', date: 'calendar', workspace: 'folder' }
      const VIEW_LABEL = { flat: 'viewFlat', date: 'viewDate', workspace: 'viewWorkspace' }

      const renderRadarBarState = () => {
        const bar = document.querySelector('.dswl-radar-bar')
        if (!bar) return

        const viewBtn = bar.querySelector('.dswl-date-btn')
        if (viewBtn) {
          viewBtn.innerHTML = ICON[VIEW_ICON[radarPrefs.viewMode]] || ICON.list
          viewBtn.classList.toggle('is-active', radarPrefs.viewMode !== 'flat')
          viewBtn.title = `${tr('viewCycleTitle')} · ${tr(VIEW_LABEL[radarPrefs.viewMode])}`
          viewBtn.setAttribute('aria-label', viewBtn.title)
          viewBtn.setAttribute('aria-pressed', radarPrefs.viewMode !== 'flat' ? 'true' : 'false')
        }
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

        const pillLabelMap = {
          all: tr('filterAll'),
          attention: tr('filterAttention'),
          running: tr('filterRunning'),
          done: tr('filterDone'),
          error: tr('filterError'),
          idle: tr('filterIdle'),
        }
        for (const pill of bar.querySelectorAll('.dswl-pill')) {
          const id = pill.dataset.filter
          const n = currentCounts[id] ?? 0
          const active = radarPrefs.statusFilter === id && (id !== 'all' || isRadarActive())
          pill.classList.toggle('is-active', active)
          pill.classList.toggle('is-zero', id !== 'all' && n === 0)
          pill.innerHTML = `<span>${pillLabelMap[id] || id}</span><span class="dswl-pill-n">${n}</span>`
        }

        const readLabelMap = { all: tr('filterAll'), unread: tr('filterUnread'), read: tr('filterRead') }
        const archiveLabelMap = { inbox: tr('archiveInbox'), archived: tr('archiveArchived') }
        for (const b of bar.querySelectorAll('.dswl-seg-btn')) {
          if (b.classList.contains('dswl-seg-read-all') || b.classList.contains('dswl-seg-read-unread') || b.classList.contains('dswl-seg-read-read')) {
            const id = b.classList.contains('dswl-seg-read-unread') ? 'unread' : b.classList.contains('dswl-seg-read-read') ? 'read' : 'all'
            const n = id === 'unread' ? currentCounts.unread : id === 'read' ? currentCounts.read : currentCounts.all
            b.setAttribute('aria-pressed', radarPrefs.readFilter === id ? 'true' : 'false')
            b.title = `${tr('readFilterTitle')} · ${readLabelMap[id]} (${n})`
            b.setAttribute('aria-label', b.title)
            b.innerHTML = `${id === 'all' ? ICON.dots : id === 'unread' ? ICON.mail : ICON.mailOpen}<span class="dswl-seg-n">${n}</span>`
            continue
          }
          if (b.classList.contains('dswl-seg-archive-inbox') || b.classList.contains('dswl-seg-archive-archived')) {
            const id = b.classList.contains('dswl-seg-archive-archived') ? 'archived' : 'inbox'
            const n = id === 'archived' ? currentCounts.archived : currentCounts.inbox
            b.setAttribute('aria-pressed', radarPrefs.archiveFilter === id ? 'true' : 'false')
            b.title = `${tr('archiveFilterTitle')} · ${archiveLabelMap[id]} (${n})`
            b.setAttribute('aria-label', b.title)
            b.innerHTML = `${id === 'archived' ? ICON.archive : ICON.inbox}<span class="dswl-seg-n">${n}</span>`
          }
        }
      }

      /* Row overflow menu (mark read / archive) — one popover for any row */
      let rowMenu = null
      let rowMenuOutside = null
      const closeRowMenu = () => {
        if (rowMenuOutside) {
          document.removeEventListener('pointerdown', rowMenuOutside, true)
          rowMenuOutside = null
        }
        if (rowMenu) { rowMenu.remove(); rowMenu = null }
      }

      const markReadState = (sessionId, unread, updatedAt) => {
        if (unread) readMarks.delete(sessionId)
        // Clamp past a future-dated updatedAt so "mark read" always wins
        else readMarks.set(sessionId, Math.max(Date.now(), Number(updatedAt) + 1 || 0))
        saveReadMarks()
        reconcileSessions()
      }

      const toggleArchive = (sessionId) => {
        if (archiveMarks.has(sessionId)) archiveMarks.delete(sessionId)
        else archiveMarks.add(sessionId)
        saveArchiveMarks()
        reconcileSessions()
      }

      const openRowMenu = (anchor, item) => {
        closeRowMenu()
        const menu = document.createElement('div')
        menu.className = 'dswl-panel-popover dswl-injected'
        menu.style.width = '172px'
        menu.style.maxHeight = 'none'
        menu.setAttribute('role', 'menu')
        const mk = (icon, label, onClick) => {
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'dswl-panel-pop-item'
          b.style.cssText = 'border:0;background:transparent;width:100%;cursor:pointer;font:inherit;font-size:12px;color:inherit;text-align:left'
          b.innerHTML = `<span style="display:inline-flex">${icon}</span><span class="dswl-panel-pop-name">${label}</span>`
          b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick() })
          return b
        }
        const isUnread = computeUnread(item, readMarks)
        menu.appendChild(mk(isUnread ? ICON.mailOpen : ICON.mail, isUnread ? tr('markRead') : tr('markUnread'), () => {
          closeRowMenu()
          markReadState(item.id, !isUnread, item.updatedAt)
        }))
        menu.appendChild(mk(ICON.archive, item.archived ? tr('unarchiveAction') : tr('archiveAction'), () => {
          closeRowMenu()
          toggleArchive(item.id)
        }))
        menu.appendChild(mk(ICON.arrowUpRight, tr('jumpToSession'), () => {
          closeRowMenu()
          navigateToSession(item.id)
        }))
        document.body.appendChild(menu)
        const rect = anchor.getBoundingClientRect?.() || { bottom: 100, right: 260 }
        const top = Math.min(window.innerHeight - 140, Math.max(8, rect.bottom + 4))
        const left = Math.min(window.innerWidth - 184, Math.max(8, rect.right - 172))
        menu.style.top = `${top}px`
        menu.style.left = `${left}px`
        rowMenu = menu
        const onOutside = (ev) => {
          if (!menu.contains(ev.target)) closeRowMenu()
        }
        rowMenuOutside = onOutside
        setTimeout(() => { if (rowMenu === menu) document.addEventListener('pointerdown', onOutside, true) }, 0)
      }

      const STATUS_ICON = { approval: 'shield', question: 'bubble', error: 'warn', running: 'spinner', done: 'check', idle: 'dots' }
      const STATUS_LABEL = { approval: 'statusApproval', question: 'statusQuestion', error: 'statusError', running: 'statusRunning', done: 'statusDone' }

      const renderSessionRowEl = (item, now, activeSessionId, lang) => {
        const unread = computeUnread(item, readMarks)
        const row = document.createElement('div')
        row.className = 'dswl-radar-row'
          + (activeSessionId === item.id ? ' is-current' : '')
          + (unread ? ' is-unread' : '')
          + (item.archived ? ' is-archived' : '')
        row.dataset.sessionId = item.id
        row.setAttribute('role', 'button')
        row.tabIndex = 0
        const titleText = item.displayTitle || item.title || item.id
        row.title = [
          STATUS_LABEL[item.status] ? tr(STATUS_LABEL[item.status]) : '',
          item.cwd ? shortPathName(item.cwd) : '',
          titleText,
        ].filter(Boolean).join(' · ')
        row.addEventListener('click', () => {
          markReadState(item.id, false, item.updatedAt)
          navigateToSession(item.id)
          if (alertStack.some((a) => a.sessionId === item.id && a.kind === 'done')) {
            alertStack = alertStack.filter((a) => !(a.sessionId === item.id && a.kind === 'done'))
            notifyAlertUi()
          }
        })
        row.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); row.click() }
        })

        const top = document.createElement('div')
        top.className = 'dswl-radar-row-top'

        const unreadDot = document.createElement('span')
        unreadDot.className = 'dswl-unread' + (unread ? '' : ' is-empty')

        const glyph = document.createElement('span')
        glyph.className = `dswl-glyph is-${item.status}`
        glyph.innerHTML = ICON[STATUS_ICON[item.status]] || ICON.dots

        const title = document.createElement('span')
        title.className = 'dswl-radar-row-title'
        title.textContent = titleText

        const icons = document.createElement('span')
        icons.className = 'dswl-row-icons'
        if (item.archived) {
          const a = document.createElement('span')
          a.className = 'dswl-glyph is-archived'
          a.innerHTML = ICON.archive
          icons.appendChild(a)
        }
        const more = document.createElement('button')
        more.type = 'button'
        more.className = 'dswl-icon-btn dswl-row-more'
        more.style.cssText = 'min-width:16px;height:16px;padding:0;opacity:.55'
        more.innerHTML = ICON.dots
        more.title = tr('rowActions')
        more.addEventListener('click', (ev) => { ev.stopPropagation(); openRowMenu(more, item) })
        icons.appendChild(more)

        const time = document.createElement('span')
        time.className = 'dswl-radar-row-time'
        time.textContent = formatRelativeTime(item.updatedAt, now, lang)

        top.appendChild(unreadDot)
        top.appendChild(glyph)
        top.appendChild(title)
        top.appendChild(icons)
        top.appendChild(time)
        row.appendChild(top)

        /* Second line only when there is something useful (snippet / detail / workspace) */
        const subText = item.snippet || item.detail || (radarPrefs.viewMode !== 'workspace' && item.cwd ? shortPathName(item.cwd) : '')
        if (subText) {
          const sub = document.createElement('div')
          sub.className = 'dswl-radar-row-sub'
          const span = document.createElement('span')
          span.className = 'dswl-radar-row-sub-text'
          span.textContent = subText
          span.title = subText
          sub.appendChild(span)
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
        const baseItems = filterAndSortSessions(currentEntries, {
          statusFilter: radarPrefs.statusFilter,
          readFilter: radarPrefs.readFilter,
          archiveFilter: radarPrefs.archiveFilter,
          workspaceFilter: radarPrefs.workspaceFilter,
          sortBy: radarPrefs.sortBy === 'native' ? 'updated' : radarPrefs.sortBy,
          query: searchQuery,
          searchSnippets,
          readMap: readMarks,
        })

        const mkGroupHead = (key, label, g, collapsed, onToggle, opts) => {
          const o = opts || {}
          const head = document.createElement('button')
          head.type = 'button'
          head.className = 'dswl-group-head'
          head.dataset.group = key
          head.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
          head.addEventListener('click', onToggle)
          const left = document.createElement('span')
          left.className = 'dswl-group-head-left'
          left.innerHTML = ICON.chevron
          const lbl = document.createElement('span')
          lbl.className = o.dateLabel ? 'dswl-date-label' : 'dswl-group-label'
          lbl.textContent = label || key
          if (o.dateLabel) lbl.setAttribute('data-date-label', label)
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
          head.appendChild(left)
          head.appendChild(badges)
          return head
        }

        /* Meta line: result count + pin-active toggle (date view) + reset-to-native */
        const meta = document.createElement('div')
        meta.className = 'dswl-radar-meta'
        const metaLeft = document.createElement('span')
        metaLeft.textContent = searchBusy
          ? tr('searching')
          : `${baseItems.length} / ${currentCounts[radarPrefs.archiveFilter === 'archived' ? 'archived' : 'all']}`
        const metaRight = document.createElement('span')
        metaRight.className = 'dswl-radar-meta-actions'

        if (radarPrefs.viewMode === 'date') {
          const pinBtn = document.createElement('button')
          pinBtn.type = 'button'
          pinBtn.className = 'dswl-mini-chip' + (radarPrefs.pinActive ? ' is-on' : '')
          pinBtn.textContent = tr('pinActiveShort')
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
          radarPrefs.readFilter = 'all'
          radarPrefs.archiveFilter = 'inbox'
          radarPrefs.workspaceFilter = ''
          radarPrefs.viewMode = 'flat'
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

        if (baseItems.length === 0) {
          const empty = document.createElement('div')
          empty.className = 'dswl-radar-empty'
          empty.textContent = tr('emptyRadar')
          list.appendChild(empty)
          return
        }

        if (radarPrefs.viewMode === 'date') {
          const groups = groupSessionsByDate(baseItems, now, { pinActive: radarPrefs.pinActive, lang })
          for (const g of groups) {
            const collapsed = Boolean(radarPrefs.collapsedGroups[g.key]) && g.key !== 'active'
            const head = mkGroupHead(g.key, g.dateLabel, g, collapsed, () => {
              radarPrefs.collapsedGroups = { ...radarPrefs.collapsedGroups, [g.key]: !collapsed }
              saveRadarPrefs()
              renderRadarList()
            }, { dateLabel: g.key !== 'active' })
            list.appendChild(head)
            if (collapsed) continue

            if (g.dayGroups && g.dayGroups.length > 1) {
              for (const dg of g.dayGroups) {
                const sub = document.createElement('div')
                sub.className = 'dswl-day-head'
                sub.innerHTML = `<span class="dswl-day-head-left"><span class="dswl-date-label">${dg.dateLabel}</span></span><span class="dswl-group-head-badges">${dg.count}</span>`
                list.appendChild(sub)
                for (const item of dg.items) list.appendChild(renderSessionRowEl(item, now, activeSessionId, lang))
              }
            } else {
              for (const item of g.items) list.appendChild(renderSessionRowEl(item, now, activeSessionId, lang))
            }
          }
          return
        }

        if (radarPrefs.viewMode === 'workspace') {
          const groups = groupSessionsByWorkspace(baseItems)
          for (const g of groups) {
            const collapsed = Boolean(radarPrefs.collapsedWorkspaces[g.key])
            const head = mkGroupHead(`ws:${g.key}`, g.label || tr('workspaceNone'), g, collapsed, () => {
              radarPrefs.collapsedWorkspaces = { ...radarPrefs.collapsedWorkspaces, [g.key]: !collapsed }
              saveRadarPrefs()
              renderRadarList()
            })
            if (g.cwd) {
              const path = document.createElement('span')
              path.className = 'dswl-ws-path'
              path.textContent = g.cwd
              path.title = g.cwd
              head.querySelector('.dswl-group-head-left')?.appendChild(path)
            }
            list.appendChild(head)
            if (!collapsed) {
              for (const item of g.items) list.appendChild(renderSessionRowEl(item, now, activeSessionId, lang))
            }
          }
          return
        }

        for (const item of baseItems) {
          list.appendChild(renderSessionRowEl(item, now, activeSessionId, lang))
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
          const workspaceKey = (summary.workspaceId || summary.workspace || summary.cwd || '')
          const archived = archiveMarks.has(id)
          const base = {
            id: summary.id || id,
            title: summary.title || '',
            displayTitle: summary.displayTitle || summary.title || id,
            cwd: summary.cwd || '',
            workspaceKey: String(workspaceKey || ''),
            archived,
            blank: Boolean(summary.blank),
            updatedAt: Number(summary.updatedAt) || 0,
            running: Boolean(uiStatus?.running ?? summary.running),
            completionUnread: Boolean(uiStatus?.completionUnread),
            status: derived.status,
            needsAttention: derived.needsAttention,
            pendingKind: derived.pendingKind,
            pendingKey: derived.pendingKey,
            detail: derived.detail,
            toolName: derived.toolName,
          }
          base.unread = computeUnread(base, readMarks)
          entries.push(base)
        }

        currentEntries = entries
        currentCounts = countRadarStatuses(entries, { readMap: readMarks })

        // Alert transition detection (only after list phase is ready or non-empty)
        const listReady = listSnap?.phase === 'ready' || entries.length > 0
        if (listReady) {
          const isVisible = typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true
          const newEvents = diffAlertTransitions(prevStateById, entries, {
            isBaseline: !baselineInitialized,
            surfaceLiveOnBoot: true,
            activeSessionId: getActiveSessionId(),
            isWindowVisible: isVisible,
            muted: alertsMuted || alertsMode === 'off',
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

          if (alertStack.length === 0 || alertsMode === 'off') return null

          // Pill mode: one compact chip; click to expand into cards
          if (alertsMode === 'pill' && !alertsExpanded) {
            const top = alertStack[0]
            const kindIcon = { approval: ICON.shield, question: ICON.bubble, error: ICON.warn, done: ICON.check }
            const kindLabel = { approval: tr('alertApproval'), question: tr('alertQuestion'), error: tr('alertError'), done: tr('alertDone') }
            return h('div', { className: 'dswl-alert-stack dswl-injected', 'aria-live': 'polite' },
              h('button', {
                type: 'button',
                className: `dswl-alert-pill is-${top.kind}`,
                title: tr('alertsModeTitle'),
                onClick: () => { alertsExpanded = true; notifyAlertUi() },
                dangerouslySetInnerHTML: {
                  __html: `<span class="dswl-glyph is-${top.kind}">${kindIcon[top.kind] || ICON.dots}</span>`
                    + `<span>${kindLabel[top.kind] || top.kind}</span>`
                    + (alertStack.length > 1 ? `<span class="dswl-pill-n">+${alertStack.length - 1}</span>` : ''),
                },
              }),
            )
          }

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
        if (alertStack.length === 0 || alertsMode === 'off') {
          fallbackAlertRoot.style.display = 'none'
          return
        }
        fallbackAlertRoot.style.display = 'flex'

        if (alertsMode === 'pill' && !alertsExpanded) {
          const top = alertStack[0]
          const kindIcon = { approval: ICON.shield, question: ICON.bubble, error: ICON.warn, done: ICON.check }
          const kindLabel = { approval: tr('alertApproval'), question: tr('alertQuestion'), error: tr('alertError'), done: tr('alertDone') }
          const pill = document.createElement('button')
          pill.type = 'button'
          pill.className = `dswl-alert-pill is-${top.kind}`
          pill.title = tr('alertsModeTitle')
          pill.innerHTML = `<span class="dswl-glyph is-${top.kind}">${kindIcon[top.kind] || ICON.dots}</span><span>${kindLabel[top.kind] || top.kind}</span>`
            + (alertStack.length > 1 ? `<span class="dswl-pill-n">+${alertStack.length - 1}</span>` : '')
          pill.addEventListener('click', () => { alertsExpanded = true; notifyAlertUi() })
          fallbackAlertRoot.appendChild(pill)
          return
        }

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

        /* Mark ownership only on nodes we actually enhance, so every scoped CSS
           rule is a no-op for a host theme or another sidebar plugin. */
        if (!disabledParts.has('layout')) viewport.setAttribute(ATTRS.owns, '1')
        else viewport.removeAttribute(ATTRS.owns)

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
          region.setAttribute(ATTRS.region, '1')
          const header = region.querySelector('[class*="sectionHeader"]')
          if (header) ensureWorkspaceControls(header)
          if (!disabledParts.has('list')) ensureRadarUI(region)
          else {
            region.querySelectorAll('.dswl-radar-bar, .dswl-radar-list').forEach((n) => n.remove())
          }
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
        if (key === 'u') {
          ev.preventDefault()
          const order = ['all', 'unread', 'read']
          radarPrefs.readFilter = order[(order.indexOf(radarPrefs.readFilter) + 1) % order.length]
          saveRadarPrefs()
          applyRootAttrs()
          renderRadarBarState()
          renderRadarList()
          return
        }
        if (key === 'v') {
          ev.preventDefault()
          const order = ['flat', 'date', 'workspace']
          radarPrefs.viewMode = order[(order.indexOf(radarPrefs.viewMode) + 1) % order.length]
          if (radarPrefs.viewMode !== 'flat' && radarPrefs.sortBy === 'native') radarPrefs.sortBy = 'updated'
          if (radarPrefs.viewMode !== 'workspace') radarPrefs.workspaceFilter = ''
          saveRadarPrefs()
          applyRootAttrs()
          renderRadarBarState()
          renderRadarList()
          return
        }
        if (key === 'a') {
          ev.preventDefault()
          radarPrefs.archiveFilter = radarPrefs.archiveFilter === 'archived' ? 'inbox' : 'archived'
          saveRadarPrefs()
          applyRootAttrs()
          renderRadarBarState()
          renderRadarList()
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
        } else if (ev.key === KEYS.readMarks) {
          const raw = readJson(KEYS.readMarks, {})
          readMarks = new Map(Object.entries(raw).map(([id, ts]) => [id, Number(ts) || 0]).filter(([, n]) => n > 0))
        } else if (ev.key === KEYS.archiveMarks) {
          const raw = readJson(KEYS.archiveMarks, [])
          archiveMarks = new Set(Array.isArray(raw) ? raw : [])
        } else if (ev.key === KEYS.disabled) {
          const raw = readJson(KEYS.disabled, [])
          disabledParts = new Set(Array.isArray(raw) ? raw : [])
        } else if (ev.key === KEYS.alertsMode) {
          alertsMode = ['pill', 'cards', 'off'].includes(ev.newValue) ? ev.newValue : 'pill'
        } else if (ev.key === KEYS.alertsMuted) {
          alertsMuted = ev.newValue === '1'
        }
        sync()
        notifyAlertUi()
      }

      /* ── Public coexist API: other plugins (or the user) can switch a part off ──
         window.dshSidebarLayout.disable('layout' | 'list' | 'alerts')
         window.dshSidebarLayout.enable('layout')
         window.dshSidebarLayout.setAlertsMode('pill' | 'cards' | 'off')
         window.dshSidebarLayout.isEnabled('list') -> boolean */
      const PART_ALIASES = { layout: 'layout', split: 'layout', list: 'list', radar: 'list', alerts: 'alerts', alert: 'alerts' }
      let publicApi = null
      const refreshVisibility = () => {
        // 'list' only owns the radar when it is actually active; otherwise the host list stays native.
        const root = document.documentElement
        if (disabledParts.has('alerts')) root.setAttribute(ATTRS.alertsMode, 'off')
        else root.setAttribute(ATTRS.alertsMode, alertsMode)
        root.setAttribute(ATTRS.active, disabledParts.size === 3 ? '0' : '1')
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

      publicApi = {
        version: '2.1.1',
        disable(part) {
          const key = PART_ALIASES[String(part || '').toLowerCase()]
          if (!key) return false
          disabledParts.add(key)
          writeJson(KEYS.disabled, [...disabledParts])
          if (key === 'alerts') { alertsMode = 'off'; alertsExpanded = false }
          refreshVisibility()
          applyRootAttrs()
          scheduleSync()
          notifyAlertUi()
          return true
        },
        enable(part) {
          const key = PART_ALIASES[String(part || '').toLowerCase()]
          if (!key) return false
          disabledParts.delete(key)
          writeJson(KEYS.disabled, [...disabledParts])
          if (key === 'alerts' && alertsMode === 'off') alertsMode = 'pill'
          refreshVisibility()
          applyRootAttrs()
          scheduleSync()
          notifyAlertUi()
          return true
        },
        isEnabled(part) {
          const key = PART_ALIASES[String(part || '').toLowerCase()]
          return key ? !disabledParts.has(key) : false
        },
        setAlertsMode(mode) {
          if (!['pill', 'cards', 'off'].includes(mode)) return false
          alertsMode = mode
          alertsExpanded = false
          writeStr(KEYS.alertsMode, mode)
          applyRootAttrs()
          notifyAlertUi()
          return true
        },
        setView(mode) {
          if (!['flat', 'date', 'workspace'].includes(mode)) return false
          radarPrefs.viewMode = mode
          if (mode !== 'workspace') radarPrefs.workspaceFilter = ''
          saveRadarPrefs()
          applyRootAttrs()
          renderRadarBarState()
          renderRadarList()
          return true
        },
        refresh: () => scheduleSync(),
      }
      try { window.dshSidebarLayout = publicApi } catch {}
      refreshVisibility()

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
        for (const node of document.querySelectorAll(`[${ATTRS.region}]`)) node.removeAttribute(ATTRS.region)
        for (const node of document.querySelectorAll(`[${ATTRS.owns}]`)) node.removeAttribute(ATTRS.owns)
        const viewport = document.querySelector('[data-sidebar-scrollport]')
        if (viewport) viewport.style.removeProperty('--dswl-nav-max')
        for (const attr of Object.values(ATTRS)) document.documentElement.removeAttribute(attr)
        document.documentElement.style.removeProperty('--dswl-alert-left')
        document.documentElement.style.removeProperty('--dswl-alert-x')
        document.documentElement.style.removeProperty('--dswl-sidebar-w')
        document.documentElement.style.removeProperty('--dswl-composer-h')
        closeRowMenu()
        if (publicApi && window.dshSidebarLayout === publicApi) {
          try { delete window.dshSidebarLayout } catch { window.dshSidebarLayout = undefined }
        }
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
