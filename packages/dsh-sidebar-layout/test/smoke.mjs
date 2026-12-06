import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

import {
  deriveSessionRadarState,
  resolveApprovalReason,
  countRadarStatuses,
  computeUnread,
  filterAndSortSessions,
  groupSessionsByDate,
  groupSessionsByWorkspace,
  formatDayLabel,
  formatDateGroupLabel,
  formatRelativeTime,
  shortPathName,
  diffAlertTransitions,
  mergeAlertStack,
  computeSplitDrag,
  computePanelPresentation,
} from '../lib/radar-core.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PKG_DIR = join(__dirname, '..')

const tests = []
const test = (name, fn) => tests.push({ name, fn })

/* ── 1. Core pure-logic tests ── */

test('deriveSessionRadarState respects precedence: approval > question > error > running > done > idle', () => {
  const s1 = deriveSessionRadarState(
    { id: 's1', running: true },
    { running: true, completionUnread: true, pendingInteraction: { kind: 'approval', key: 'a1', toolName: 'bash', displayReason: { zh: '执行命令', en: 'Run cmd' } } },
    { message: 'boom', active: true },
  )
  assert.equal(s1.status, 'approval')
  assert.equal(s1.needsAttention, true)
  assert.equal(s1.detail, '执行命令')
  assert.equal(resolveApprovalReason({ displayReason: { en: 'Run cmd' } }, 'en'), 'Run cmd')

  const s2 = deriveSessionRadarState(
    { id: 's2', running: true },
    { running: true, pendingInteraction: { kind: 'question', key: 'q1', questions: [{ id: '1', question: '确认部署？' }] } },
  )
  assert.equal(s2.status, 'question')
  assert.equal(s2.detail, '确认部署？')

  const s3 = deriveSessionRadarState({ id: 's3', running: false }, { running: false }, { message: 'API 502', active: true })
  assert.equal(s3.status, 'error')
  assert.equal(s3.detail, 'API 502')

  const s4 = deriveSessionRadarState({ id: 's4', running: true }, { running: true })
  assert.equal(s4.status, 'running')

  const s5 = deriveSessionRadarState({ id: 's5', running: false }, { running: false, completionUnread: true })
  assert.equal(s5.status, 'done')

  const s6 = deriveSessionRadarState({ id: 's6', running: false }, { running: false, completionUnread: false })
  assert.equal(s6.status, 'idle')
})

test('countRadarStatuses excludes blank sessions and aggregates attention counts', () => {
  const counts = countRadarStatuses([
    { id: 'a', status: 'approval', blank: false },
    { id: 'b', status: 'question', blank: false },
    { id: 'c', status: 'error', blank: false },
    { id: 'd', status: 'running', blank: false },
    { id: 'e', status: 'done', blank: false },
    { id: 'f', status: 'idle', blank: false },
    { id: 'blank1', status: 'idle', blank: true },
  ])
  assert.equal(counts.all, 6)
  assert.equal(counts.attention, 3)
  assert.equal(counts.approval, 1)
  assert.equal(counts.question, 1)
  assert.equal(counts.error, 1)
  assert.equal(counts.running, 1)
  assert.equal(counts.done, 1)
})

test('filterAndSortSessions sorts by updatedAt desc, by status priority, and matches search snippets', () => {
  const items = [
    { id: 's-old-app', displayTitle: '旧审批', status: 'approval', updatedAt: 1000, blank: false },
    { id: 's-new-idle', displayTitle: '最新闲聊', status: 'idle', updatedAt: 5000, blank: false },
    { id: 's-run', displayTitle: '部署流水线', cwd: '/srv/cicd', status: 'running', updatedAt: 3000, blank: false },
    { id: 's-done', displayTitle: '普通对话', status: 'done', updatedAt: 4000, blank: false },
  ]

  const byUpdated = filterAndSortSessions(items, { sortBy: 'updated' })
  assert.deepEqual(byUpdated.map((x) => x.id), ['s-new-idle', 's-done', 's-run', 's-old-app'])

  const byStatus = filterAndSortSessions(items, { sortBy: 'status' })
  assert.deepEqual(byStatus.map((x) => x.id), ['s-old-app', 's-run', 's-done', 's-new-idle'])

  const attnOnly = filterAndSortSessions(items, { statusFilter: 'attention' })
  assert.deepEqual(attnOnly.map((x) => x.id), ['s-old-app'])

  const snippets = new Map([['s-done', '这里提到了 nginx 反向代理配置']])
  const searched = filterAndSortSessions(items, { query: 'nginx', searchSnippets: snippets })
  assert.equal(searched.length, 1)
  assert.equal(searched[0].id, 's-done')
  assert.equal(searched[0].snippet, '这里提到了 nginx 反向代理配置')
})

test('groupSessionsByDate surfaces active/pending sessions when pinActive is enabled', () => {
  const now = new Date('2026-11-25T14:00:00+08:00').getTime()
  const day = 86_400_000
  const items = [
    { id: 'old-approval', status: 'approval', updatedAt: now - 10 * day },
    { id: 'today-idle', status: 'idle', updatedAt: now - 3600_000 },
    { id: 'yesterday-done', status: 'done', updatedAt: now - day },
    { id: 'week-idle', status: 'idle', updatedAt: now - 3 * day },
    { id: 'earlier-idle', status: 'idle', updatedAt: now - 15 * day },
  ]

  const pinned = groupSessionsByDate(items, now, { pinActive: true })
  assert.deepEqual(pinned.map((g) => g.key), ['active', 'today', 'yesterday', 'week', 'earlier'])
  assert.equal(pinned[0].items[0].id, 'old-approval')
  assert.equal(pinned[0].attentionCount, 1)

  const unpinned = groupSessionsByDate(items, now, { pinActive: false })
  assert.deepEqual(unpinned.map((g) => g.key), ['today', 'yesterday', 'week', 'earlier'])
  assert.equal(unpinned[3].count, 2)
})

test('formatRelativeTime formats zh and en cleanly', () => {
  const now = 1_700_000_000_000
  assert.equal(formatRelativeTime(now - 10_000, now, 'zh'), '刚刚')
  assert.equal(formatRelativeTime(now - 10_000, now, 'en'), 'now')
  assert.equal(formatRelativeTime(now - 5 * 60_000, now, 'zh'), '5分')
  assert.equal(formatRelativeTime(now - 5 * 60_000, now, 'en'), '5m')
  assert.equal(formatRelativeTime(now - 2 * 3600_000, now, 'en'), '2h')
})

test('diffAlertTransitions & mergeAlertStack avoid cold-start noise and prioritize blocking alerts', () => {
  const baselinePrev = new Map()
  const bootEntries = [
    { id: 's1', displayTitle: '历史完成', status: 'done', blank: false },
    { id: 's2', displayTitle: '正在等审批', status: 'approval', pendingKey: 'ap:1', detail: 'rm -rf', blank: false },
  ]

  const bootEvents = diffAlertTransitions(baselinePrev, bootEntries, { isBaseline: true, surfaceLiveOnBoot: true, now: 1000 })
  assert.equal(bootEvents.length, 1)
  assert.equal(bootEvents[0].sessionId, 's2')

  const prev = new Map([
    ['s3', { id: 's3', status: 'running' }],
    ['s4', { id: 's4', status: 'running' }],
    ['s2', { id: 's2', status: 'approval', pendingKey: 'ap:1' }],
  ])
  const next = [
    { id: 's2', displayTitle: '正在等审批', status: 'approval', pendingKey: 'ap:1', blank: false }, // unchanged -> no dup
    { id: 's3', displayTitle: '后台跑完了', status: 'done', blank: false }, // running -> done -> alert!
    { id: 's4', displayTitle: '当前正在看', status: 'done', blank: false }, // viewing -> suppressed!
    { id: 's5', displayTitle: '出错会话', status: 'error', detail: 'ECONNRESET', blank: false }, // new error -> alert!
  ]
  const events = diffAlertTransitions(prev, next, {
    isBaseline: false,
    activeSessionId: 's4',
    isWindowVisible: true,
    now: 2000,
  })
  assert.deepEqual(events.map((e) => e.sessionId).sort(), ['s3', 's5'])

  const merged = mergeAlertStack(bootEvents, events)
  // Priority order: approval (s2) -> error (s5) -> done (s3)
  assert.deepEqual(merged.map((e) => e.kind), ['approval', 'error', 'done'])
})

test('computeSplitDrag handles top snap, bottom snap, and clamped ratio', () => {
  assert.equal(computeSplitDrag(30, 0, 600).snap, 'collapse-nav')
  assert.equal(computeSplitDrag(560, 0, 600).snap, 'collapse-workspace')
  const mid = computeSplitDrag(240, 0, 600)
  assert.equal(mid.snap, 'none')
  assert.equal(mid.ratio, 0.4)
})

test('computePanelPresentation pins to negative order and counts hidden panels', () => {
  const res = computePanelPresentation(['Remote', 'CICD', 'AI', 'Backup'], {
    pinned: ['AI', 'Remote'],
    hidden: ['Backup'],
  })
  assert.equal(res.hiddenCount, 1)
  assert.equal(res.items[2].isPinned, true)
  assert.equal(res.items[0].isPinned, true)
  assert.ok(res.items[2].order < res.items[0].order)
  assert.equal(res.items[3].isHidden, true)
})

/* ── v2.1.0: read/unread, inbox/archive, workspace, real date labels ── */

test('computeUnread: blocking states unread, running read, archive always read, read-map beats host flag', () => {
  assert.equal(computeUnread({ id: 'a', status: 'approval' }), true)
  assert.equal(computeUnread({ id: 'b', status: 'question' }), true)
  assert.equal(computeUnread({ id: 'c', status: 'error' }), true)
  assert.equal(computeUnread({ id: 'd', status: 'running', completionUnread: true }), false)
  assert.equal(computeUnread({ id: 'e', status: 'done', archived: true, completionUnread: true }), false)
  // no read mark → fall back to the host completionUnread flag
  assert.equal(computeUnread({ id: 'f', status: 'done', completionUnread: true }), true)
  assert.equal(computeUnread({ id: 'g', status: 'idle', completionUnread: false }), false)
  // read mark newer than the session change → read, even if the host still flags unread
  const readMap = new Map([['h', 2000]])
  assert.equal(computeUnread({ id: 'h', status: 'done', updatedAt: 1000, completionUnread: true }, readMap), false)
  assert.equal(computeUnread({ id: 'h', status: 'done', updatedAt: 3000, completionUnread: false }, readMap), true)
})

test('countRadarStatuses reports unread/read/archived/inbox and keeps archived out of all', () => {
  const counts = countRadarStatuses([
    { id: 'a', status: 'approval' },
    { id: 'b', status: 'idle', completionUnread: true },
    { id: 'c', status: 'idle', completionUnread: false },
    { id: 'd', status: 'running' },
    { id: 'z', status: 'idle', archived: true },
  ])
  assert.equal(counts.all, 4)
  assert.equal(counts.inbox, 4)
  assert.equal(counts.archived, 1)
  assert.equal(counts.unread, 2)
  assert.equal(counts.read, 2)
  assert.equal(counts.idle, 2)
})

test('filterAndSortSessions honours readFilter, archiveFilter and workspaceFilter', () => {
  const items = [
    { id: 'u1', status: 'approval', updatedAt: 500, cwd: '/p/alpha' },
    { id: 'r1', status: 'idle', updatedAt: 400, cwd: '/p/alpha', completionUnread: false },
    { id: 'u2', status: 'idle', updatedAt: 300, cwd: '/p/beta', completionUnread: true },
    { id: 'a1', status: 'idle', updatedAt: 200, cwd: '/p/beta', archived: true },
  ]
  assert.deepEqual(filterAndSortSessions(items, { readFilter: 'unread' }).map((x) => x.id), ['u1', 'u2'])
  assert.deepEqual(filterAndSortSessions(items, { readFilter: 'read' }).map((x) => x.id), ['r1'])
  // inbox is the default: archived sessions are hidden
  assert.deepEqual(filterAndSortSessions(items, {}).map((x) => x.id), ['u1', 'r1', 'u2'])
  assert.deepEqual(filterAndSortSessions(items, { archiveFilter: 'archived' }).map((x) => x.id), ['a1'])
  assert.equal(filterAndSortSessions(items, { archiveFilter: 'all' }).length, 4)
  assert.deepEqual(filterAndSortSessions(items, { workspaceFilter: '/p/beta' }).map((x) => x.id), ['u2'])
  // combinations compose
  assert.deepEqual(
    filterAndSortSessions(items, { archiveFilter: 'all', readFilter: 'unread', workspaceFilter: '/p/beta' }).map((x) => x.id),
    ['u2'],
  )
})

test('date groups carry real date labels and per-day sub-groups', () => {
  const now = new Date('2026-12-05T14:00:00+08:00').getTime()
  const day = 86_400_000
  assert.equal(formatDayLabel(now, now, 'zh'), '12-05')
  assert.equal(formatDateGroupLabel('today', now, 'zh'), '今天 · 12-05')
  assert.equal(formatDateGroupLabel('yesterday', now, 'zh'), '昨天 · 12-04')
  assert.equal(formatDateGroupLabel('week', now, 'zh'), '近 7 天 · 11-29 ~ 12-05')
  assert.equal(formatDateGroupLabel('today', now, 'en'), 'Today · Dec 5')
  assert.equal(formatDateGroupLabel('active', now, 'zh'), '活跃 / 待处理')

  const groups = groupSessionsByDate([
    { id: 't', status: 'idle', updatedAt: now - 3600_000 },
    { id: 'y', status: 'idle', updatedAt: now - day },
    { id: 'w1', status: 'idle', updatedAt: now - 3 * day },
    { id: 'w2', status: 'idle', updatedAt: now - 3 * day - 3600_000 },
    { id: 'w3', status: 'idle', updatedAt: now - 5 * day },
  ], now, { pinActive: false, lang: 'zh' })
  const week = groups.find((g) => g.key === 'week')
  assert.ok(week, 'week bucket should exist')
  assert.ok(week.dateLabel.startsWith('近 7 天 ·'), `unexpected label: ${week.dateLabel}`)
  assert.equal(week.dayGroups.length, 2, 'two distinct days inside the week bucket')
  assert.equal(week.dayGroups[0].count + week.dayGroups[1].count, 3)
  assert.ok(/^\d{2}-\d{2}$/.test(week.dayGroups[0].dateLabel))
  assert.ok(groups.every((g) => typeof g.dateLabel === 'string' && g.dateLabel.length > 0))
})

test('groupSessionsByWorkspace groups by cwd, sorts by recency and puts unowned sessions last', () => {
  const entries = [
    { id: 'a1', cwd: '/proj/alpha', status: 'idle', updatedAt: 100 },
    { id: 'a2', cwd: '/proj/alpha', status: 'running', updatedAt: 300 },
    { id: 'b1', cwd: 'E:\\proj\\beta', status: 'idle', updatedAt: 200 },
    { id: 'n1', cwd: '', status: 'idle', updatedAt: 900 },
  ]
  const groups = groupSessionsByWorkspace(entries)
  assert.equal(groups[0].key, '/proj/alpha')
  assert.equal(groups[0].label, 'alpha')
  assert.equal(groups[0].count, 2)
  assert.equal(groups[0].runningCount, 1)
  assert.equal(groups[1].label, 'beta')
  assert.equal(groups[groups.length - 1].key, '__none__', 'workspace-less sessions go last')
  assert.equal(shortPathName('E:\\proj\\beta\\'), 'beta')
})

/* ── 2. End-to-end sandbox execution of real client.js ── */

function createFakeDom() {
  class FakeClassList {
    constructor(el) { this.el = el }
    _list() { return String(this.el.className || '').split(/\s+/).filter(Boolean) }
    contains(c) { return this._list().includes(c) }
    add(...cs) { const s = new Set(this._list()); cs.forEach((c) => s.add(c)); this.el.className = [...s].join(' ') }
    remove(...cs) { const s = new Set(this._list()); cs.forEach((c) => s.delete(c)); this.el.className = [...s].join(' ') }
    toggle(c, force) { const has = this.contains(c); const on = force !== undefined ? Boolean(force) : !has; if (on) this.add(c); else this.remove(c); return on }
  }

  class FakeStyle {
    constructor() { this._map = new Map() }
    setProperty(k, v) { this._map.set(k, String(v)) }
    removeProperty(k) { this._map.delete(k) }
    getPropertyValue(k) { return this._map.get(k) || '' }
  }

  class FakeElement {
    constructor(tagName) {
      this.nodeType = 1
      this.tagName = String(tagName || 'DIV').toUpperCase()
      this.className = ''
      this.classList = new FakeClassList(this)
      this.style = new FakeStyle()
      this.dataset = {}
      this.attributes = new Map()
      this.children = []
      this.parentElement = null
      this.listeners = new Map()
      this.textContent = ''
      this._innerHTML = ''
      this.value = ''
      this.title = ''
      this.scrollTop = 0
      this.clientHeight = 200
      this.scrollHeight = 400
    }
    get firstElementChild() { return this.children[0] || null }
    get innerHTML() { return this._innerHTML }
    set innerHTML(v) { this._innerHTML = String(v || ''); if (v === '') this.children = [] }
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'class') this.className = String(v) }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
    hasAttribute(k) { return this.attributes.has(k) }
    removeAttribute(k) { this.attributes.delete(k) }
    appendChild(child) {
      if (child.parentElement) child.parentElement.removeChild(child)
      child.parentElement = this
      this.children.push(child)
      return child
    }
    insertBefore(child, ref) {
      if (child.parentElement) child.parentElement.removeChild(child)
      child.parentElement = this
      const idx = this.children.indexOf(ref)
      if (idx >= 0) this.children.splice(idx, 0, child)
      else this.children.push(child)
      return child
    }
    insertAdjacentElement(pos, el) {
      if (pos === 'afterend' && this.parentElement) {
        const idx = this.parentElement.children.indexOf(this)
        if (idx >= 0) {
          el.parentElement = this.parentElement
          this.parentElement.children.splice(idx + 1, 0, el)
          return el
        }
      }
      return this.appendChild(el)
    }
    removeChild(child) {
      const idx = this.children.indexOf(child)
      if (idx >= 0) { this.children.splice(idx, 1); child.parentElement = null }
      return child
    }
    remove() { if (this.parentElement) this.parentElement.removeChild(this) }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set())
      this.listeners.get(type).add(fn)
    }
    removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn) }
    dispatch(type, ev = {}) {
      const event = { preventDefault() {}, stopPropagation() {}, target: this, currentTarget: this, ...ev }
      for (const fn of [...(this.listeners.get(type) || [])]) fn(event)
    }
    click() { this.dispatch('click') }
    focus() {}
    blur() {}
    contains(node) {
      let cur = node
      while (cur) { if (cur === this) return true; cur = cur.parentElement }
      return false
    }
    getBoundingClientRect() { return { top: 0, left: 0, right: 260, bottom: 600, width: 260, height: 600 } }
    closest(sel) {
      let cur = this
      while (cur) {
        if (matchesSimple(cur, sel)) return cur
        cur = cur.parentElement
      }
      return null
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null }
    querySelectorAll(sel) {
      const out = []
      const directScope = sel.startsWith(':scope > ')
      const cleanSel = directScope ? sel.slice(':scope > '.length).trim() : sel.trim()
      const walk = (node, depth) => {
        for (const ch of node.children) {
          if (!directScope || depth === 0) {
            if (matchesSimple(ch, cleanSel)) out.push(ch)
          }
          if (!directScope) walk(ch, depth + 1)
        }
      }
      walk(this, 0)
      return out
    }
  }

  function matchesSimple(el, selector) {
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean)
    return parts.some((part) => {
      if (part.includes(' > ')) {
        const [p1, p2] = part.split(' > ').map((s) => s.trim())
        return matchesAtom(el, p2) && el.parentElement && matchesAtom(el.parentElement, p1)
      }
      return matchesAtom(el, part)
    })
  }

  function matchesAtom(el, atom) {
    if (atom === 'nav') return el.tagName === 'NAV'
    if (atom === 'button') return el.tagName === 'BUTTON'
    if (atom === 'aside') return el.tagName === 'ASIDE'
    if (atom === '[data-sidebar-scrollport]') return el.hasAttribute('data-sidebar-scrollport')
    if (atom.startsWith('.')) return el.classList.contains(atom.slice(1))
    const clsSub = atom.match(/^([a-z]*)\[class\*="([^"]+)"\]$/i)
    if (clsSub) {
      const tagOk = !clsSub[1] || el.tagName === clsSub[1].toUpperCase()
      return tagOk && String(el.className || '').includes(clsSub[2])
    }
    return false
  }

  const documentElement = new FakeElement('html')
  documentElement.lang = 'zh-CN'
  const head = new FakeElement('head')
  const body = new FakeElement('body')
  documentElement.appendChild(head)
  documentElement.appendChild(body)

  // Construct minimal DSH SidebarRoot + WorkspaceBrowser DOM
  const aside = new FakeElement('aside')
  aside.className = 'abc_sidebar'
  const scrollport = new FakeElement('div')
  scrollport.setAttribute('data-sidebar-scrollport', '')
  const nav = new FakeElement('nav')
  nav.className = 'abc_panelList'
  for (const label of ['远程主机', 'CI/CD', 'AI 资讯']) {
    const entry = new FakeElement('div')
    entry.className = 'abc_panelEntry'
    const btn = new FakeElement('button')
    btn.className = 'abc_panelRow'
    btn.setAttribute('aria-label', label)
    entry.appendChild(btn)
    nav.appendChild(entry)
  }
  const region = new FakeElement('div')
  region.className = 'abc_regionArea'
  const wsRoot = new FakeElement('div')
  wsRoot.className = 'xyz_workspaceRoot'
  const header = new FakeElement('div')
  header.className = 'xyz_sectionHeader'
  const listArea = new FakeElement('div')
  listArea.className = 'xyz_listArea'
  wsRoot.appendChild(header)
  wsRoot.appendChild(listArea)
  region.appendChild(wsRoot)
  scrollport.appendChild(nav)
  scrollport.appendChild(region)
  aside.appendChild(scrollport)
  body.appendChild(aside)

  const docListeners = new Map()
  const winListeners = new Map()
  const store = new Map()

  const document = {
    documentElement,
    head,
    body,
    visibilityState: 'visible',
    createElement: (tag) => new FakeElement(tag),
    querySelector: (sel) => documentElement.querySelector(sel),
    querySelectorAll: (sel) => documentElement.querySelectorAll(sel),
    addEventListener: (t, fn) => { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(fn) },
    removeEventListener: (t, fn) => docListeners.get(t)?.delete(fn),
  }

  const window = {
    document,
    navigator: { language: 'zh-CN' },
    innerHeight: 900,
    innerWidth: 1440,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    addEventListener: (t, fn) => { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn) },
    removeEventListener: (t, fn) => winListeners.get(t)?.delete(fn),
    dispatchWin: (t, ev) => { for (const fn of [...(winListeners.get(t) || [])]) fn(ev) },
    requestAnimationFrame: (fn) => { fn(); return 1 },
    cancelAnimationFrame: () => {},
  }

  return { window, document, nav, scrollport, header, store, winListeners }
}

test('real client.js mounts, handles alerts + approval + quick reply + shortcuts, and tears down cleanly', async () => {
  const env = createFakeDom()
  let loadedPlugin = null
  env.window.__ModuleLoader__ = {
    load(def) { loadedPlugin = def },
  }

  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  const sandbox = {
    window: env.window,
    document: env.document,
    navigator: env.window.navigator,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    AbortController,
    CSS: { escape: (s) => s },
  }
  vm.runInNewContext(src, sandbox, { filename: 'client.js' })
  assert.ok(loadedPlugin && loadedPlugin.id === '@hongmaple0820/dsh-sidebar-layout')

  const plugin = loadedPlugin.factory(() => { throw new Error('no react in fallback mode') })
  assert.deepEqual([...plugin.inject], [])

  // Mock DSH services
  let listSnap = {
    phase: 'ready',
    ids: ['s-run', 's-app'],
    byId: {
      's-run': { id: 's-run', displayTitle: '构建任务', running: true, blank: false, updatedAt: Date.now() },
      's-app': { id: 's-app', displayTitle: '生产部署', running: true, blank: false, updatedAt: Date.now() - 1000 },
    },
  }
  let statusSnap = new Map([
    ['s-run', { running: true, completionUnread: false, pendingInteraction: undefined }],
    ['s-app', { running: true, completionUnread: false, pendingInteraction: undefined }],
  ])
  const listSubs = new Set()
  const statusSubs = new Set()
  const openedSessions = []
  const sentPrompts = []
  const approvalDecisions = []
  let selectedPanel = 'aihot'

  const sessionsSvc = {
    list: { getSnapshot: () => listSnap, subscribe: (fn) => { listSubs.add(fn); return () => listSubs.delete(fn) } },
    search: async () => ({ ok: true, value: { items: [{ sessionId: 's-run', snippet: 'build passed' }] } }),
    binding: () => undefined,
    using: async (id, opts, fn) => fn({
      ready: Promise.resolve({
        session: {
          prompt: async (parts, mode) => {
            sentPrompts.push({ id, opts, parts, mode })
            return { ok: true }
          },
        },
      }),
    }),
  }
  const uiSessionSvc = {
    sessionStatus: { getSnapshot: () => statusSnap, subscribe: (fn) => { statusSubs.add(fn); return () => statusSubs.delete(fn) } },
  }
  const uiWorkspaceSvc = { openSession: (id) => openedSessions.push(id) }
  const layoutSvc = {
    panelInfo: { getSnapshot: () => ({ activePanelId: selectedPanel }), subscribe: () => () => {} },
    selectPanel: (p) => { selectedPanel = p },
  }

  let effectDisposer = null
  const fakeCtx = {
    get(name) {
      if (name === 'sessions') return sessionsSvc
      if (name === 'uiSession') return uiSessionSvc
      if (name === 'uiWorkspace') return uiWorkspaceSvc
      if (name === 'layout') return layoutSvc
      return undefined
    },
    inject(deps, cb) {
      const sub = {}
      for (const d of deps) sub[d] = this.get(d)
      if (deps.every((d) => sub[d] !== undefined)) cb(sub)
      return { dispose() {} }
    },
    effect(fn) { effectDisposer = fn() },
  }

  plugin.apply(fakeCtx)
  assert.equal(typeof effectDisposer, 'function')

  // Verify layout elements injected
  assert.ok(env.document.head.children.some((n) => n.dataset.plugin === '@hongmaple0820/dsh-sidebar-layout'))
  assert.ok(env.scrollport.querySelector('.dswl-nav-bar'))
  assert.ok(env.scrollport.querySelector('.dswl-splitter'))
  assert.ok(env.header.querySelector('.dswl-ws-toggle'))
  assert.ok(env.document.querySelector('.dswl-radar-bar'))

  // Trigger real transitions: s-run finishes, s-app requests approval
  const pendingApproval = {
    kind: 'approval',
    key: 'ap:99',
    toolName: 'remote_exec',
    reason: 'restart nginx',
    answerable: true,
    answer: async (decision) => { approvalDecisions.push(decision) },
  }
  listSnap = {
    ...listSnap,
    byId: {
      ...listSnap.byId,
      's-run': { ...listSnap.byId['s-run'], running: false, updatedAt: Date.now() + 100 },
    },
  }
  statusSnap = new Map([
    ['s-run', { running: false, completionUnread: true, pendingInteraction: undefined }],
    ['s-app', { running: true, completionUnread: false, pendingInteraction: pendingApproval }],
  ])
  for (const fn of statusSubs) fn()

  // v2.1.0 default alert mode is a single compact pill; expand it into cards first
  assert.ok(env.document.querySelector('.dswl-alert-pill'), 'pill alert chip should render by default')
  env.document.querySelector('.dswl-alert-pill').click()

  // Persistent alert stack rendered both approval and done cards
  const alertCards = env.document.querySelectorAll('.dswl-alert-card')
  assert.equal(alertCards.length, 2)
  assert.ok(alertCards[0].classList.contains('is-approval'))
  assert.ok(alertCards[1].classList.contains('is-done'))

  // Direct approve on card 0
  const allowBtn = alertCards[0].querySelector('.dswl-btn-primary')
  allowBtn.click()
  await new Promise((r) => setTimeout(r, 10))
  assert.deepEqual(approvalDecisions, ['allowed-once'])

  // Quick reply on remaining done card
  const remainingCards = env.document.querySelectorAll('.dswl-alert-card')
  assert.equal(remainingCards.length, 1)
  const replyForm = remainingCards[0].querySelector('.dswl-alert-reply')
  const replyInput = remainingCards[0].querySelector('.dswl-alert-input')
  replyInput.value = '继续跑集成测试'
  replyForm.dispatch('submit')
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(sentPrompts.length, 1)
  assert.equal(sentPrompts[0].id, 's-run')
  assert.equal(sentPrompts[0].parts[0].text, '继续跑集成测试')

  // Shortcuts: Alt+W collapses workspace, Alt+D cycles nav mode
  env.window.dispatchWin('keydown', { altKey: true, key: 'w', target: env.document.body, preventDefault() {} })
  assert.equal(env.document.documentElement.getAttribute('data-dswl-collapsed'), '1')
  env.window.dispatchWin('keydown', { altKey: true, key: 'd', target: env.document.body, preventDefault() {} })
  assert.equal(env.document.documentElement.getAttribute('data-dswl-nav-mode'), 'grid2')

  // Activate radar date-group view & verify clicking row navigates via uiWorkspace.openSession
  env.window.dispatchWin('keydown', { altKey: true, key: 'w', target: env.document.body, preventDefault() {} })
  const dateBtn = env.document.querySelector('.dswl-date-btn')
  dateBtn.click()
  assert.equal(env.document.documentElement.getAttribute('data-dswl-radar-active'), '1')

  // First click: flat → date. Date headers must carry a real date label.
  const dateHeads = env.document.querySelectorAll('.dswl-group-head')
  assert.ok(dateHeads.length >= 1, 'date view should render at least one group header')
  assert.ok(
    dateHeads.some((h) => h.querySelector('.dswl-date-label')),
    `date group headers must show a real date, got: ${dateHeads.map((h) => h.innerHTML).join(' | ')}`,
  )

  const radarRows = env.document.querySelectorAll('.dswl-radar-row')
  assert.equal(radarRows.length, 2)
  // Icon-first rows: a status glyph + unread marker instead of verbose text tags
  assert.ok(radarRows[0].querySelector('.dswl-glyph'), 'row should render a status glyph')
  assert.ok(radarRows[0].querySelector('.dswl-unread'), 'row should render an unread marker slot')
  assert.ok(!radarRows[0].querySelector('.dswl-status-tag'), 'no verbose status tag inside rows')
  // Approval row is unread by definition
  const approvalRow = radarRows.find((r) => r.dataset.sessionId === 's-app')
  assert.ok(approvalRow.classList.contains('is-unread'), 'approval session must be marked unread')

  radarRows[0].click()
  assert.equal(openedSessions.length, 1)
  assert.equal(selectedPanel, null)

  // Read-state filter: both rows are unread at this point (approval is unread by
  // definition; the done row has a future updatedAt vs. the just-written read mark)
  env.document.querySelector('.dswl-seg-read-unread').click()
  assert.equal(env.document.querySelectorAll('.dswl-radar-row').length, 2)
  env.document.querySelector('.dswl-seg-read-read').click()
  assert.equal(env.document.querySelectorAll('.dswl-radar-row').length, 0, 'no session is read yet')
  env.document.querySelector('.dswl-seg-read-all').click()

  // Mark the done session read through the row menu, then the unread filter must drop it
  const markRow = env.document.querySelectorAll('.dswl-radar-row').find((r) => r.dataset.sessionId === 's-run')
  markRow.querySelector('.dswl-row-more').click()
  env.document.querySelectorAll('.dswl-panel-pop-item')[0].click()
  env.document.querySelector('.dswl-seg-read-unread').click()
  assert.deepEqual(env.document.querySelectorAll('.dswl-radar-row').map((r) => r.dataset.sessionId), ['s-app'])
  env.document.querySelector('.dswl-seg-read-all').click()

  // Archive filter: archive the done session through the row menu, then it leaves the inbox
  const doneRow = env.document.querySelectorAll('.dswl-radar-row').find((r) => r.dataset.sessionId === 's-run')
  assert.ok(doneRow, 'done row should be present')
  doneRow.querySelector('.dswl-row-more').click()
  const menuButtons = env.document.querySelectorAll('.dswl-panel-pop-item')
  assert.ok(menuButtons.length >= 3, 'row menu should offer mark-read / archive / open')
  assert.equal(menuButtons[1].innerHTML.includes('归档'), true)
  menuButtons[1].click()
  assert.deepEqual(
    env.document.querySelectorAll('.dswl-radar-row').map((r) => r.dataset.sessionId),
    ['s-app'],
    'archived session must leave the inbox view',
  )
  env.document.querySelector('.dswl-seg-archive-archived').click()
  assert.deepEqual(
    env.document.querySelectorAll('.dswl-radar-row').map((r) => r.dataset.sessionId),
    ['s-run'],
    'archived view must show only archived sessions',
  )
  env.document.querySelector('.dswl-seg-archive-inbox').click()

  // Third click: date → workspace view groups by cwd/project
  dateBtn.click()
  assert.ok(env.document.querySelector('.dswl-group-head'), 'workspace view should render group headers')

  // Teardown must leave zero injected elements, attributes, styles, or listeners
  effectDisposer()
  assert.equal(env.document.querySelectorAll('.dswl-injected').length, 0)
  assert.equal(env.document.head.children.length, 0)
  assert.equal(env.document.documentElement.getAttribute('data-dswl-collapsed'), null)
  assert.equal(env.nav.hasAttribute('data-dswl-nav'), false)
  assert.equal(env.nav.listeners.get('wheel')?.size || 0, 0)
})

test('client.js registers shell.overlay via ctx.slots when React is available and disposes cleanly', () => {
  const env = createFakeDom()
  let loadedPlugin = null
  env.window.__ModuleLoader__ = { load(def) { loadedPlugin = def } }
  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  vm.runInNewContext(src, {
    window: env.window,
    document: env.document,
    navigator: env.window.navigator,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    AbortController,
    CSS: { escape: (s) => s },
  }, { filename: 'client.js' })

  const fakeReact = { createElement: (...a) => a, useState: (v) => [v, () => {}], useEffect: () => {} }
  const plugin = loadedPlugin.factory((id) => {
    if (id === 'react') return fakeReact
    throw new Error(`unexpected require: ${id}`)
  })

  let registeredSlot = null
  let slotDisposed = false
  const fakeSlots = {
    inject(name, factory) {
      factory()
      return () => { slotDisposed = true }
    },
    register(meta, comp) {
      registeredSlot = { meta, comp }
      return () => { slotDisposed = true }
    },
  }
  let disposer = null
  plugin.apply({
    get: (name) => (name === 'slots' ? fakeSlots : undefined),
    inject(deps, cb) {
      if (deps.includes('slots')) {
        cb({ slots: fakeSlots })
        return { dispose() { slotDisposed = true } }
      }
      return { dispose() {} }
    },
    effect(fn) { disposer = fn() },
  })

  assert.ok(registeredSlot && registeredSlot.meta.name === 'shell.overlay')
  assert.equal(typeof registeredSlot.comp, 'function')
  assert.equal(env.document.querySelectorAll('.dswl-alert-stack').length, 0)

  disposer()
  assert.equal(slotDisposed, true)
})

/* ── v2.1.0: CSS isolation regression (the original "it breaks the composer" bug) ── */

test('client CSS never styles bare host selectors and keeps every global rule behind data-dswl-active', () => {
  const src = readFileSync(join(PKG_DIR, 'client.js'), 'utf8')
  const cssMatch = src.match(/const CSS = `([\s\S]*?)`\r?\n/)
  assert.ok(cssMatch, 'client.js must expose a CSS template literal')
  const css = cssMatch[1]

  // 1) No unscoped `!important` on a host-only selector: every rule that could
  //    reach the composer must be gated by our own attributes.
  const BANNED = [
    /^\s*\[data-sidebar-scrollport\]\s*\{/m,
    /^\s*\[class\*="regionArea"\]\s*\{/m,
    /^\s*\[class\*="listArea"\]\s*\{/m,
  ]
  for (const re of BANNED) {
    assert.ok(!re.test(css), `unscoped host selector still present: ${re}`)
  }

  // 2) Every rule touching the scrollport must carry our ownership flag.
  const scrollportRules = css.match(/^\[data-sidebar-scrollport\][^{]*\{/gm) || []
  assert.ok(scrollportRules.length > 0, 'expected scoped scrollport rules')
  for (const rule of scrollportRules) {
    assert.ok(
      rule.includes('data-dswl-owns') || rule.includes('data-dswl-'),
      `scrollport rule must be scoped to an owned node: ${rule.trim()}`,
    )
  }

  // 3) We must never re-declare the host's display/overflow on the scrollport
  //    (that is what broke the bottom input area and the stop button).
  const scrollportBlock = css.match(/\[data-sidebar-scrollport\]\[data-dswl-owns="1"\] \{([\s\S]*?)\}/)
  assert.ok(scrollportBlock, 'scoped scrollport block must exist')
  assert.ok(!/display\s*:/.test(scrollportBlock[1]), 'scrollport block must not set display')
  assert.ok(!/overflow\s*:/.test(scrollportBlock[1]), 'scrollport block must not set overflow')

  // 4) The alert dock must sit inside the sidebar column and clear the composer.
  const stackBlock = css.match(/\.dswl-alert-stack \{([\s\S]*?)\}/)
  assert.ok(stackBlock, 'alert stack CSS block must exist')
  assert.ok(/--dswl-composer-h/.test(stackBlock[1]), 'alert dock must offset by composer height')
  assert.ok(/--dswl-sidebar-w/.test(stackBlock[1]), 'alert dock width must be bounded to the sidebar')
  assert.ok(/--dswl-alert-x/.test(stackBlock[1]), 'alert dock left must follow the measured sidebar edge')
})

test('package manifest, locale, icon, patch, and Host index.js pass DSH mount contract', async () => {
  const pkg = JSON.parse(readFileSync(join(PKG_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@hongmaple0820/dsh-sidebar-layout')
  assert.equal(pkg.type, 'module')
  assert.ok(pkg.dsh?.bundle?.patch)
  assert.ok(pkg.dsh?.client?.platform === 'web')
  assert.ok(pkg.exports?.['.'] && pkg.exports?.['./client'])

  for (const lang of ['zh', 'en']) {
    const loc = JSON.parse(readFileSync(join(PKG_DIR, 'locale', `${lang}.json`), 'utf8'))
    assert.ok(typeof loc?.meta?.title === 'string' && loc.meta.title.trim().length > 0)
    assert.ok(typeof loc?.meta?.description === 'string' && loc.meta.description.trim().length > 0)
  }

  const icon = readFileSync(join(PKG_DIR, 'icon.svg'), 'utf8')
  assert.ok(/<svg[\s>]/i.test(icon))

  const patch = readFileSync(join(PKG_DIR, 'cordis.patch.yml'), 'utf8')
  assert.ok(patch.includes('insert:') && patch.includes('@hongmaple0820/dsh-sidebar-layout'))

  const hostMod = await import('../index.js')
  assert.equal(typeof hostMod.apply, 'function')
  assert.ok(Array.isArray(hostMod.inject))
  hostMod.apply({ logger: { debug() {} } })
})

/* ── Runner ── */
let passed = 0
for (const t of tests) {
  try {
    await t.fn()
    console.log(`  ✓ ${t.name}`)
    passed += 1
  } catch (err) {
    console.error(`  ✗ ${t.name}`)
    console.error(err)
    process.exitCode = 1
  }
}
if (!process.exitCode) {
  console.log(`\ndsh-sidebar-layout smoke: ${passed}/${tests.length} passed.`)
}
