/**
 * 关注词雷达与即时提醒引擎（纯 JS、零额外依赖）。
 *
 * 用户可配置任意关注的关键词/话题（如 DeepSeek、具身智能、Claude），
 * 订阅号同步到新文章或全网热榜拉取到新条目时自动扫描匹配、按 (rule, url) 去重，
 * 记录未读提醒并按规则触发 Webhook 推送（支持企微/飞书/钉钉/通用 JSON）。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const MAX_RULES = 50
const MAX_ALERTS = 120
const MAX_ALERTED_KEYS = 1200

function escapeRegex(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function safeHttpUrl(raw) {
  const s = String(raw || '').trim()
  if (!s || /[\r\n\s<>]/.test(s)) return ''
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    if (u.username || u.password) return ''
    return u.href
  } catch {
    return ''
  }
}

function compileWatchMatcher(keyword) {
  const kw = String(keyword || '').trim()
  if (!kw) return () => false
  if (/^[A-Za-z0-9.+#-]{1,4}$/.test(kw)) {
    const re = new RegExp(`(?:^|[^A-Za-z0-9_])${escapeRegex(kw)}(?:$|[^A-Za-z0-9_])`, 'i')
    return (hay) => re.test(hay)
  }
  const lower = kw.toLowerCase()
  return (hay) => hay.toLowerCase().includes(lower)
}

/** 校验关注词是否命中文本（对 <=4 位纯 ASCII 缩写使用词边界，避免 AI 误命中 email/main）。 */
export function matchesWatchKeyword(keyword, text) {
  const hay = String(text || '')
  if (!hay) return false
  return compileWatchMatcher(keyword)(hay)
}

/**
 * 创建关注词雷达存储与扫描器。
 * @param {object} [options]
 * @param {string} [options.dataDir] 持久化目录（缺省纯内存）
 */
export function createWatchRadar({ dataDir = '' } = {}) {
  const dir = dataDir ? resolve(dataDir) : ''
  const filePath = dir ? join(dir, 'watch-radar.json') : ''

  let state = {
    rules: [],
    alerts: [],
    alertedKeys: {},
  }

  if (filePath && existsSync(filePath)) {
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
      if (parsed && typeof parsed === 'object') {
        state = {
          rules: Array.isArray(parsed.rules) ? parsed.rules : [],
          alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
          alertedKeys: parsed.alertedKeys && typeof parsed.alertedKeys === 'object' ? parsed.alertedKeys : {},
        }
      }
    } catch { /* 损坏文件从空开始 */ }
  }

  function persist() {
    if (!filePath) return
    try {
      mkdirSync(dir, { recursive: true })
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
      writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
      renameSync(tmp, filePath)
    } catch { /* 忽略持久化异常 */ }
  }

  function listRules() {
    return state.rules.map((r) => ({ ...r }))
  }

  function addRule({ keyword, notifyWebhook = true } = {}) {
    const kw = String(keyword || '').trim().slice(0, 48)
    if (!kw) throw new RangeError('关注词不能为空')
    const existing = state.rules.find((r) => r.keyword.toLowerCase() === kw.toLowerCase())
    if (existing) {
      existing.notifyWebhook = Boolean(notifyWebhook)
      existing.enabled = true
      persist()
      return { ...existing, existed: true }
    }
    if (state.rules.length >= MAX_RULES) throw new RangeError(`最多配置 ${MAX_RULES} 个关注词`)
    const rule = {
      id: randomUUID().slice(0, 12),
      keyword: kw,
      notifyWebhook: Boolean(notifyWebhook),
      enabled: true,
      createdAt: Date.now(),
    }
    state.rules.unshift(rule)
    persist()
    return { ...rule, existed: false }
  }

  function removeRule(idOrKeyword) {
    const target = String(idOrKeyword || '').trim()
    if (!target) throw new RangeError('缺少要删除的关注词或 ID')
    const before = state.rules.length
    state.rules = state.rules.filter((r) => r.id !== target && r.keyword.toLowerCase() !== target.toLowerCase())
    if (state.rules.length === before) return false
    persist()
    return true
  }

  function toggleRule(idOrKeyword, enabled) {
    const target = String(idOrKeyword || '').trim()
    const hit = state.rules.find((r) => r.id === target || r.keyword.toLowerCase() === target.toLowerCase())
    if (!hit) return null
    hit.enabled = Boolean(enabled)
    persist()
    return { ...hit }
  }

  function listAlerts({ unreadOnly = false, limit = 50 } = {}) {
    const lim = Math.max(1, Math.min(Number(limit) || 50, MAX_ALERTS))
    const filtered = unreadOnly ? state.alerts.filter((a) => !a.read) : state.alerts
    return filtered.slice(0, lim).map((a) => ({ ...a }))
  }

  function markRead(idOrAll = 'all') {
    const target = String(idOrAll || 'all').trim()
    let updated = 0
    for (const a of state.alerts) {
      if (target === 'all' || a.id === target) {
        if (!a.read) { a.read = true; updated++ }
      }
    }
    if (updated > 0) persist()
    return updated
  }

  function getSummary() {
    const unreadCount = state.alerts.reduce((n, a) => n + (a.read ? 0 : 1), 0)
    return {
      rules: listRules(),
      alerts: listAlerts({ limit: 40 }),
      unreadCount,
      totalAlerts: state.alerts.length,
    }
  }

  /**
   * 扫描一批文章/热榜条目，返回新命中的提醒列表，并可选触发 webhook 通知。
   * @param {Array<{title:string, digest?:string, url?:string, link?:string, sourceName?:string, nickname?:string}>} items
   * @param {object} [options]
   * @param {'wechat'|'discover'} [options.sourceKind='discover']
   * @param {number} [options.nowMs=Date.now()]
   * @param {Function} [options.notify] 异步通知函数 (webhookAlerts) => Promise<void>
   */
  async function scanItems(items = [], { sourceKind = 'discover', nowMs = Date.now(), notify } = {}) {
    const activeRules = state.rules
      .filter((r) => r.enabled !== false)
      .map((rule) => ({ rule, test: compileWatchMatcher(rule.keyword) }))
    if (!activeRules.length || !Array.isArray(items) || !items.length) {
      return { matchedCount: 0, newAlerts: [] }
    }

    const newAlerts = []
    const webhookAlerts = []

    for (const item of items) {
      const url = safeHttpUrl(item?.url || item?.link || '')
      const title = String(item?.title || '').trim()
      if (!url || !title) continue
      const haystack = `${title}\n${item?.digest || ''}`
      const sourceName = String(item?.sourceName || item?.nickname || item?.author || '').trim()

      for (const { rule, test } of activeRules) {
        const dedupeKey = `${rule.id}::${url}`
        if (state.alertedKeys[dedupeKey]) continue
        if (!test(haystack)) continue

        state.alertedKeys[dedupeKey] = nowMs
        const alert = {
          id: randomUUID().slice(0, 12),
          ruleId: rule.id,
          keyword: rule.keyword,
          title,
          url,
          sourceName,
          sourceKind,
          matchedAt: nowMs,
          read: false,
        }
        newAlerts.push(alert)
        if (rule.notifyWebhook) webhookAlerts.push(alert)
      }
    }

    if (newAlerts.length > 0) {
      state.alerts = [...newAlerts, ...state.alerts].slice(0, MAX_ALERTS)
      const keys = Object.keys(state.alertedKeys)
      if (keys.length > MAX_ALERTED_KEYS) {
        keys.sort((a, b) => (state.alertedKeys[a] || 0) - (state.alertedKeys[b] || 0))
        for (const k of keys.slice(0, keys.length - Math.floor(MAX_ALERTED_KEYS * 0.75))) {
          delete state.alertedKeys[k]
        }
      }
      persist()

      if (webhookAlerts.length > 0 && typeof notify === 'function') {
        try { await notify(webhookAlerts) } catch { /* 推送失败不影响记录 */ }
      }
    }

    return { matchedCount: newAlerts.length, newAlerts }
  }

  return { listRules, addRule, removeRule, toggleRule, listAlerts, markRead, getSummary, scanItems }
}
