/**
 * 热度趋势快照追踪引擎（纯 JS、零额外依赖）。
 *
 * 定时/按需给全网热榜拍下轻量快照，对比前后两次榜单位置变化，自动标注：
 * - 「新上榜」(new)：首次出现在最新快照中
 * - 「飙升 ↑N」(rising)：排名较上一快照上升 >= 3 位
 * - 「持续霸榜」(steady)：连续 >= 3 次快照稳定在榜且当前位居 Top 15
 * - 「回落 ↓N」(falling)：排名较上一快照下降 >= 5 位
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'

const DEFAULT_MAX_SNAPSHOTS = 48
const DEFAULT_MIN_INTERVAL_MS = 15 * 60 * 1000
const MAX_ITEMS_PER_SNAPSHOT = 120
const MAX_SCOPES = 32
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/**
 * 创建趋势快照追踪器。
 * @param {object} [options]
 * @param {string} [options.dataDir] 持久化目录（不传则仅内存保存，便于单测）
 * @param {number} [options.maxSnapshots=48] 每个作用域最多保留快照份数
 * @param {number} [options.minIntervalMs=900000] 两次落盘快照的最小间隔（默认 15 分钟）
 */
export function createTrendTracker({
  dataDir = '',
  maxSnapshots = DEFAULT_MAX_SNAPSHOTS,
  minIntervalMs = DEFAULT_MIN_INTERVAL_MS,
} = {}) {
  const dir = dataDir ? resolve(dataDir) : ''
  const filePath = dir ? join(dir, 'hot-snapshots.json') : ''

  /** @type {Record<string, Array<{ ts: number, items: Record<string, { rank: number, sourceId: string, title: string, firstSeenAt: number, seenCount: number }> }>>} */
  let state = Object.create(null)

  if (filePath && existsSync(filePath)) {
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (!FORBIDDEN_KEYS.has(k) && Array.isArray(v)) state[k] = v
        }
      }
    } catch { /* 损坏文件从空开始 */ }
  }

  function persist() {
    if (!filePath) return
    try {
      mkdirSync(dir, { recursive: true })
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
      writeFileSync(tmp, JSON.stringify(state), 'utf8')
      renameSync(tmp, filePath)
    } catch { /* 忽略持久化异常，不影响主流程 */ }
  }

  /** 获取某个作用域的快照历史列表。 */
  function getSnapshots(scope = 'global') {
    const raw = String(scope || 'global').slice(0, 64)
    const key = FORBIDDEN_KEYS.has(raw) ? 'global' : raw
    if (!Array.isArray(state[key])) {
      const keys = Object.keys(state)
      if (keys.length >= MAX_SCOPES) delete state[keys[0]]
      state[key] = []
    }
    return state[key]
  }

  /**
   * 对比当前热点列表与历史快照，为每条文章注入 `trend` 字段，并在达到间隔时记录新快照。
   *
   * @param {Array} articles 已排序的热点条目（含 url / rank / sourceId / title）
   * @param {object} [options]
   * @param {string} [options.scope='global'] 快照作用域（如 'channel:ai_tech'）
   * @param {number} [options.nowMs=Date.now()] 当前毫秒时间戳
   * @param {boolean} [options.forceSnapshot=false] 是否忽略最小间隔强制记新快照
   * @param {boolean} [options.saveSnapshot=true] 是否允许落盘快照（筛选子集时应传 false）
   */
  function recordAndAnnotate(articles = [], { scope = 'global', nowMs = Date.now(), forceSnapshot = false, saveSnapshot = true } = {}) {
    const list = Array.isArray(articles) ? articles : []
    const snaps = getSnapshots(scope)
    const latest = snaps.length > 0 ? snaps[snaps.length - 1] : null

    // 选择基线快照：若最新快照距离现在过近（< minIntervalMs 且非强制），优先对比更前一份，避免刷新瞬间所有「新上榜/飙升」消失
    let baseline = latest
    if (latest && !forceSnapshot && (nowMs - latest.ts) < minIntervalMs && snaps.length >= 2) {
      baseline = snaps[snaps.length - 2]
    }
    const hasBaseline = Boolean(baseline && baseline.items && Object.keys(baseline.items).length > 0)

    let newCount = 0
    let risingCount = 0
    let steadyCount = 0
    const nextItemsMap = {}

    const annotated = list.map((item, idx) => {
      const url = String(item?.url || '')
      const curRank = Number(item?.rank) || (idx + 1)
      const prev = hasBaseline && url ? baseline.items[url] : null
      const latestRec = latest && url ? latest.items?.[url] : null
      const firstSeenAt = prev?.firstSeenAt || latestRec?.firstSeenAt || nowMs
      const prevSeenCount = prev ? (prev.seenCount || 1) : 0

      let trend
      if (!hasBaseline) {
        trend = { status: 'baseline', delta: null, label: '', firstSeenAt, seenCount: 1 }
      } else if (!prev) {
        newCount++
        trend = { status: 'new', delta: null, label: '新上榜', firstSeenAt, seenCount: 1 }
      } else {
        const delta = (Number(prev.rank) || curRank) - curRank
        const seenCount = prevSeenCount + 1
        if (delta >= 3) {
          risingCount++
          trend = { status: 'rising', delta, label: `飙升 ↑${delta}`, firstSeenAt, seenCount }
        } else if (seenCount >= 3 && curRank <= 15) {
          steadyCount++
          trend = { status: 'steady', delta, label: '持续霸榜', firstSeenAt, seenCount }
        } else if (delta <= -5) {
          trend = { status: 'falling', delta, label: `回落 ↓${Math.abs(delta)}`, firstSeenAt, seenCount }
        } else {
          trend = { status: 'stable', delta, label: '', firstSeenAt, seenCount }
        }
      }

      if (url && idx < MAX_ITEMS_PER_SNAPSHOT) {
        nextItemsMap[url] = {
          rank: curRank,
          sourceId: String(item.sourceId || ''),
          title: String(item.title || '').slice(0, 80),
          firstSeenAt: trend.firstSeenAt,
          seenCount: trend.seenCount,
        }
      }

      return { ...item, trend }
    })

    // 达到最小间隔或首次采样时落盘一份新快照（筛选子集 saveSnapshot=false 时不落盘）
    const shouldSave = Boolean(saveSnapshot) && list.length > 0 && (forceSnapshot || !latest || (nowMs - latest.ts) >= minIntervalMs)
    if (shouldSave) {
      snaps.push({ ts: nowMs, items: nextItemsMap })
      while (snaps.length > maxSnapshots) snaps.shift()
      persist()
    }

    return {
      articles: annotated,
      trendSummary: {
        scope,
        snapshotCount: snaps.length,
        prevSnapshotAt: baseline ? new Date(baseline.ts).toISOString() : '',
        newCount,
        risingCount,
        steadyCount,
      },
    }
  }

  return { recordAndAnnotate, getSnapshots }
}
