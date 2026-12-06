/**
 * @hongmaple0820/dsh-sidebar-layout · Pure core logic (layout math, session radar, date/workspace grouping, alert state machine).
 *
 * Kept dependency-free so Node tests (`test/smoke.mjs`) can verify every invariant directly,
 * and mirrored cleanly by the browser bundle (`client.js`).
 *
 * v2.1.0 adds read/unread derivation, inbox/archive filtering, workspace grouping and real
 * date labels on date groups (previously groups had no visible date at all).
 */

export const STATUS_PRIORITY = {
  approval: 0,
  question: 1,
  error: 2,
  running: 3,
  done: 4,
  idle: 5,
}

export const ALERT_PRIORITIES = {
  approval: 0,
  error: 1,
  question: 2,
  done: 3,
}

export const SPLIT_DEFAULTS = {
  minNavPx: 44,
  minWorkspacePx: 140,
  collapseNavThresholdPx: 54,
  collapseWorkspaceThresholdPx: 88,
  defaultRatio: 0.36,
  minRatio: 0.12,
  maxRatio: 0.82,
}

/**
 * Derive normalized radar status for one session from Host summary, UiSession status, and observed runtime errors.
 * Priority: approval > question > error > running > done (completionUnread) > idle.
 */
export function deriveSessionRadarState(summary, uiStatus, errorRecord) {
  const pending = uiStatus?.pendingInteraction
  if (pending) {
    if (pending.kind === 'approval') {
      return {
        status: 'approval',
        needsAttention: true,
        pendingKind: 'approval',
        pendingKey: pending.key || `approval:${summary?.id || ''}`,
        detail: resolveApprovalReason(pending),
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
      detail: errMsg,
      toolName: '',
    }
  }

  const running = uiStatus?.running ?? Boolean(summary?.running)
  if (running) {
    return {
      status: 'running',
      needsAttention: false,
      pendingKind: null,
      pendingKey: null,
      detail: '',
      toolName: '',
    }
  }

  if (uiStatus?.completionUnread) {
    return {
      status: 'done',
      needsAttention: false,
      pendingKind: null,
      pendingKey: null,
      detail: '',
      toolName: '',
    }
  }

  return {
    status: 'idle',
    needsAttention: false,
    pendingKind: null,
    pendingKey: null,
    detail: '',
    toolName: '',
  }
}

export function resolveApprovalReason(pending, lang = 'zh') {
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

/**
 * Derive read/unread for a session.
 *
 * Rules (deliberately conservative so a fresh install never floods the list):
 * - archived sessions are never unread;
 * - blocking states (approval / question / error) are always unread;
 * - running sessions are never unread;
 * - when the user has opened a session (`readMap` holds a timestamp) it is unread only if
 *   the session changed after that timestamp;
 * - otherwise fall back to the Host `completionUnread` flag.
 */
export function computeUnread(item, readMap) {
  if (!item) return false
  if (item.archived) return false
  const status = item.status
  if (status === 'approval' || status === 'question' || status === 'error') return true
  if (status === 'running') return false
  const readAt = readMap instanceof Map ? Number(readMap.get(item.id) || 0) : 0
  if (readAt > 0) return (Number(item.updatedAt) || 0) > readAt
  return Boolean(item.completionUnread)
}

/**
 * Count sessions per radar filter pill plus read/unread and inbox/archive totals.
 */
export function countRadarStatuses(entries, options = {}) {
  const readMap = options.readMap instanceof Map ? options.readMap : null
  const counts = {
    all: 0,
    attention: 0,
    approval: 0,
    question: 0,
    running: 0,
    done: 0,
    error: 0,
    idle: 0,
    unread: 0,
    read: 0,
    archived: 0,
    inbox: 0,
  }
  for (const item of entries) {
    if (item.blank) continue
    if (item.archived) {
      counts.archived += 1
      continue
    }
    counts.all += 1
    counts.inbox += 1
    if (item.status === 'approval') {
      counts.approval += 1
      counts.attention += 1
    } else if (item.status === 'question') {
      counts.question += 1
      counts.attention += 1
    } else if (item.status === 'error') {
      counts.error += 1
      counts.attention += 1
    } else if (item.status === 'running') {
      counts.running += 1
    } else if (item.status === 'done') {
      counts.done += 1
    } else {
      counts.idle += 1
    }
    if (computeUnread(item, readMap)) counts.unread += 1
    else counts.read += 1
  }
  return counts
}

/**
 * Filter by status + read state + inbox/archive + workspace + text query, then sort reliably.
 *
 * sortBy:
 * - 'updated': updatedAt desc (tie-break by status priority, then id)
 * - 'status': status priority asc, then updatedAt desc
 * - 'updated-asc': updatedAt asc
 *
 * archiveFilter: 'inbox' (default, hides archived) | 'archived' | 'all'
 * readFilter: 'all' (default) | 'unread' | 'read'
 */
export function filterAndSortSessions(entries, options = {}) {
  const {
    statusFilter = 'all',
    sortBy = 'updated',
    query = '',
    searchSnippets = null,
    includeBlank = false,
    readFilter = 'all',
    archiveFilter = 'inbox',
    workspaceFilter = '',
    readMap = null,
  } = options

  const q = String(query || '').trim().toLowerCase()
  const snippetMap = searchSnippets instanceof Map ? searchSnippets : null

  const filtered = []
  for (const item of entries) {
    if (!includeBlank && item.blank) continue

    if (archiveFilter === 'archived') {
      if (!item.archived) continue
    } else if (archiveFilter !== 'all') {
      if (item.archived) continue
    }

    if (statusFilter === 'attention') {
      if (item.status !== 'approval' && item.status !== 'question' && item.status !== 'error') continue
    } else if (statusFilter !== 'all') {
      if (item.status !== statusFilter) continue
    }

    if (readFilter === 'unread' && !computeUnread(item, readMap)) continue
    if (readFilter === 'read' && computeUnread(item, readMap)) continue

    if (workspaceFilter) {
      const key = item.workspaceKey || item.cwd || ''
      if (key !== workspaceFilter) continue
    }

    let snippet = ''
    if (q) {
      const title = String(item.displayTitle || item.title || item.id || '').toLowerCase()
      const cwd = String(item.cwd || '').toLowerCase()
      const detail = String(item.detail || '').toLowerCase()
      const hitSnippet = snippetMap ? snippetMap.get(item.id) : undefined
      const localHit = title.includes(q) || cwd.includes(q) || detail.includes(q) || String(item.id || '').toLowerCase().includes(q)
      if (!localHit && !hitSnippet) continue
      snippet = hitSnippet || ''
    }

    filtered.push(snippet ? { ...item, snippet } : item)
  }

  filtered.sort((a, b) => {
    if (sortBy === 'status') {
      const pa = STATUS_PRIORITY[a.status] ?? 9
      const pb = STATUS_PRIORITY[b.status] ?? 9
      if (pa !== pb) return pa - pb
      const dt = (b.updatedAt || 0) - (a.updatedAt || 0)
      if (dt !== 0) return dt
      return String(a.id).localeCompare(String(b.id))
    }
    if (sortBy === 'updated-asc') {
      const dt = (a.updatedAt || 0) - (b.updatedAt || 0)
      if (dt !== 0) return dt
      return String(a.id).localeCompare(String(b.id))
    }
    // Default: 'updated' (most recently changed first)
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

function pad2(n) {
  return String(n).padStart(2, '0')
}

/**
 * Absolute short date label (`12-05` / `Dec 5`). Used by date groups and older rows,
 * so the "date grouping" view finally shows real dates.
 */
export function formatDayLabel(timestamp, now = Date.now(), lang = 'zh') {
  const ts = Number(timestamp)
  if (!Number.isFinite(ts) || ts <= 0) return ''
  const d = new Date(ts)
  const isEn = String(lang || 'zh').toLowerCase().startsWith('en')
  if (isEn) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return `${months[d.getMonth()]} ${d.getDate()}`
  }
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/**
 * Build the visible date-group header label, e.g. `今天 · 12-05`, `昨天 · 12-04`,
 * `近 7 天 · 11-29 ~ 12-05`.
 */
export function formatDateGroupLabel(key, now = Date.now(), lang = 'zh') {
  const isEn = String(lang || 'zh').toLowerCase().startsWith('en')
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

/**
 * Bucket sessions into semantic date groups ('active' | 'today' | 'yesterday' | 'week' | 'earlier').
 * When `pinActive` is true, sessions in approval/question/error/running are surfaced to the top group
 * so an old session that just finished/errored/asked approval never gets buried inside a collapsed date group.
 *
 * Each group carries `dateLabel` (real date) and, for `week` / `earlier`, per-day `dayGroups`
 * (`{ dayKey, dateLabel, items, count }`) so the list can show one header per actual day.
 */
export function groupSessionsByDate(entries, now = Date.now(), options = {}) {
  const opts = typeof options === 'boolean' ? { pinActive: options } : (options || {})
  const { pinActive = true, lang = 'zh' } = opts
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const todayMs = startOfToday.getTime()
  const yesterdayMs = todayMs - DAY_MS
  const weekMs = todayMs - 6 * DAY_MS

  const buckets = {
    active: [],
    today: [],
    yesterday: [],
    week: [],
    earlier: [],
  }

  for (const item of entries) {
    const isActive = item.status === 'approval' || item.status === 'question' || item.status === 'error' || item.status === 'running'
    if (pinActive && isActive) {
      buckets.active.push(item)
      continue
    }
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
        .map(([dayKey, items]) => ({
          dayKey,
          dateLabel: formatDayLabel(items[0]?.updatedAt || 0, now, lang),
          items,
          count: items.length,
        }))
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

/**
 * Group sessions by workspace (project) so the radar can show a workspace-oriented view.
 * Groups are ordered by most recently updated session; sessions without a cwd go last.
 */
export function groupSessionsByWorkspace(entries) {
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

/**
 * Last path segment, used as the human workspace name.
 */
export function shortPathName(cwd) {
  if (!cwd) return ''
  const clean = String(cwd).replace(/[\\/]+$/, '')
  const parts = clean.split(/[\\/]/)
  return parts[parts.length - 1] || clean
}

/**
 * Compact relative time formatter (zh / en).
 */
export function formatRelativeTime(timestamp, now = Date.now(), lang = 'zh') {
  const ts = Number(timestamp)
  if (!Number.isFinite(ts) || ts <= 0) return ''
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000))
  const isEn = String(lang || 'zh').toLowerCase().startsWith('en')
  if (diffSec < 45) return isEn ? 'now' : '刚刚'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return isEn ? `${diffMin}m` : `${diffMin}分`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return isEn ? `${diffHour}h` : `${diffHour}时`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 30) return isEn ? `${diffDay}d` : `${diffDay}天`
  return formatDayLabel(ts, now, lang)
}

/**
 * Compute new alert events from a transition between previous and next session states.
 * Cold start (`isBaseline: true`) NEVER emits completion noise; it only surfaces live blocking
 * approval/question requests if `surfaceLiveOnBoot` is explicitly true.
 */
export function diffAlertTransitions(prevById, nextEntries, options = {}) {
  const {
    isBaseline = false,
    surfaceLiveOnBoot = false,
    activeSessionId = null,
    isWindowVisible = true,
    muted = false,
    now = Date.now(),
  } = options

  const events = []
  if (muted) return events

  for (const next of nextEntries) {
    if (next.blank) continue
    const prev = prevById.get(next.id)
    const isViewingTarget = Boolean(activeSessionId && activeSessionId === next.id && isWindowVisible)

    if (isBaseline) {
      if (surfaceLiveOnBoot && !isViewingTarget && (next.status === 'approval' || next.status === 'question')) {
        events.push(makeAlertEvent(next, now))
      }
      continue
    }

    // 1) New blocking approval or question (new pendingKey or entered from another state)
    if (next.status === 'approval' || next.status === 'question') {
      const samePending = prev && prev.status === next.status && prev.pendingKey && prev.pendingKey === next.pendingKey
      if (!samePending && !isViewingTarget) {
        events.push(makeAlertEvent(next, now))
      }
      continue
    }

    // 2) Newly entered error state (or new error message)
    if (next.status === 'error') {
      const sameError = prev && prev.status === 'error' && prev.detail === next.detail
      if (!sameError && !isViewingTarget) {
        events.push(makeAlertEvent(next, now))
      }
      continue
    }

    // 3) Completion transition: running -> done/idle (or newly marked completionUnread)
    const finishedFromRunning = Boolean(prev && prev.status === 'running' && (next.status === 'done' || next.status === 'idle'))
    const newlyUnreadDone = Boolean(next.status === 'done' && (!prev || prev.status !== 'done'))
    if ((finishedFromRunning || newlyUnreadDone) && !isViewingTarget) {
      events.push(makeAlertEvent({ ...next, status: 'done' }, now))
    }
  }

  return events
}

function makeAlertEvent(entry, now) {
  return {
    id: `${entry.id}:${entry.status}:${entry.pendingKey || now}`,
    sessionId: entry.id,
    kind: entry.status, // 'approval' | 'question' | 'error' | 'done'
    title: entry.displayTitle || entry.title || entry.id,
    detail: entry.detail || '',
    toolName: entry.toolName || '',
    pendingKey: entry.pendingKey || null,
    createdAt: now,
  }
}

/**
 * Merge newly emitted alerts into the persistent stack.
 * - Deduplicates by (sessionId + kind + pendingKey) or replaces stale done/error for the same session.
 * - Keeps user-dismissed alerts closed until a genuinely new transition occurs.
 * - Sorts by priority (approval > error > question > done) then newest first.
 */
export function mergeAlertStack(currentStack, newEvents, maxEntries = 30) {
  if (!Array.isArray(newEvents) || newEvents.length === 0) return currentStack
  const next = [...currentStack]

  for (const ev of newEvents) {
    const idx = next.findIndex((item) => {
      if (item.sessionId !== ev.sessionId) return false
      if (ev.pendingKey && item.pendingKey === ev.pendingKey) return true
      // Replace older done/error/same-kind alert for the same session so stack stays clean
      return item.kind === ev.kind || (ev.kind !== 'done' && item.kind === 'done')
    })
    if (idx >= 0) {
      next[idx] = { ...ev, id: next[idx].id }
    } else {
      next.unshift(ev)
    }
  }

  next.sort((a, b) => {
    const pa = ALERT_PRIORITIES[a.kind] ?? 9
    const pb = ALERT_PRIORITIES[b.kind] ?? 9
    if (pa !== pb) return pa - pb
    return (b.createdAt || 0) - (a.createdAt || 0)
  })

  return next.slice(0, maxEntries)
}

/**
 * Compute split ratio and edge-snap collapse targets during splitter drag.
 */
export function computeSplitDrag(pointerClientY, viewportTop, viewportHeight, limits = SPLIT_DEFAULTS) {
  const height = Math.max(1, Number(viewportHeight) || 1)
  const relY = pointerClientY - viewportTop
  const remainingBottom = height - relY

  if (relY <= limits.collapseNavThresholdPx) {
    return { snap: 'collapse-nav', ratio: limits.minRatio }
  }
  if (remainingBottom <= limits.collapseWorkspaceThresholdPx) {
    return { snap: 'collapse-workspace', ratio: limits.maxRatio }
  }

  const minByPx = limits.minNavPx / height
  const maxByPx = Math.max(minByPx, (height - limits.minWorkspacePx) / height)
  const rawRatio = relY / height
  const clamped = Math.max(
    Math.max(limits.minRatio, minByPx),
    Math.min(Math.min(limits.maxRatio, maxByPx), rawRatio),
  )
  return {
    snap: 'none',
    ratio: Math.round(clamped * 1000) / 1000,
  }
}

/**
 * Resolve CSS order & hidden flags for navigation panel entries based on user pin/hide preferences.
 */
export function computePanelPresentation(panelKeys, prefs = {}) {
  const pinned = Array.isArray(prefs.pinned) ? prefs.pinned : []
  const hidden = new Set(Array.isArray(prefs.hidden) ? prefs.hidden : [])
  const pinIndex = new Map()
  pinned.forEach((key, idx) => {
    if (!pinIndex.has(key)) pinIndex.set(key, idx)
  })

  const result = []
  let hiddenCount = 0
  panelKeys.forEach((key, originalIndex) => {
    const isHidden = hidden.has(key)
    const isPinned = pinIndex.has(key)
    if (isHidden) hiddenCount += 1
    const order = isPinned ? -(1000 - pinIndex.get(key)) : originalIndex
    result.push({ key, isPinned, isHidden, order })
  })
  return { items: result, hiddenCount }
}
