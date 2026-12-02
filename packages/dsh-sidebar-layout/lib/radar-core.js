/**
 * @hongmaple0820/dsh-sidebar-layout · Pure core logic (layout math, session radar, date grouping, alert state machine).
 *
 * Kept dependency-free so Node tests (`test/smoke.mjs`) can verify every invariant directly,
 * and mirrored cleanly by the browser bundle (`client.js`).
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
 * Count sessions per radar filter pill.
 */
export function countRadarStatuses(entries) {
  const counts = {
    all: 0,
    attention: 0,
    approval: 0,
    question: 0,
    running: 0,
    done: 0,
    error: 0,
  }
  for (const item of entries) {
    if (item.blank) continue
    counts.all += 1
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
    }
  }
  return counts
}

/**
 * Filter by status + text query (title, cwd, or content-search hits) and sort reliably.
 *
 * sortBy:
 * - 'updated': updatedAt desc (tie-break by status priority, then id)
 * - 'status': status priority asc, then updatedAt desc
 * - 'updated-asc': updatedAt asc
 */
export function filterAndSortSessions(entries, options = {}) {
  const {
    statusFilter = 'all',
    sortBy = 'updated',
    query = '',
    searchSnippets = null,
    includeBlank = false,
  } = options

  const q = String(query || '').trim().toLowerCase()
  const snippetMap = searchSnippets instanceof Map ? searchSnippets : null

  const filtered = []
  for (const item of entries) {
    if (!includeBlank && item.blank) continue

    if (statusFilter === 'attention') {
      if (item.status !== 'approval' && item.status !== 'question' && item.status !== 'error') continue
    } else if (statusFilter !== 'all') {
      if (item.status !== statusFilter) continue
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

/**
 * Bucket sessions into semantic date groups ('pinnedActive' | 'today' | 'yesterday' | 'week' | 'earlier').
 * When `pinActive` is true, sessions in approval/question/error/running are surfaced to the top group
 * so an old session that just finished/errored/asked approval never gets buried inside a collapsed date group.
 */
export function groupSessionsByDate(entries, now = Date.now(), options = {}) {
  const { pinActive = true } = options
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const todayMs = startOfToday.getTime()
  const yesterdayMs = todayMs - 86_400_000
  const weekMs = todayMs - 6 * 86_400_000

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
    for (const item of buckets[key]) {
      if (item.status === 'approval' || item.status === 'question' || item.status === 'error') attentionCount += 1
      else if (item.status === 'running') runningCount += 1
    }
    groups.push({
      key,
      items: buckets[key],
      count: buckets[key].length,
      attentionCount,
      runningCount,
    })
  }
  return groups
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
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${mm}-${dd}`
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
