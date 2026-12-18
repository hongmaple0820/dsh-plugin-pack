/**
 * @hongmaple0820/dsh-wxmp · Host 半边。
 *
 * 交付：
 * 1. 7 个 wxmp_* 工具：登录状态 / 搜公众号 / 文章列表 / 读正文 / 订阅管理 / 本地库增量读取 / 手动同步。
 * 2. /api/plugins/wxmp/* HTTP 路由：登录流程（二维码透传）、订阅与本地文章库，给「公众号」页面用。
 *    webServer carrier 只服务 GET/HEAD，POST/DELETE 用 ?_method= 查询参数模拟。
 *
 * 数据来源：微信公众平台（需公众号管理员扫码登录，凭证 4 天有效）。
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import http from 'node:http'
import https from 'node:https'
import { createAuth } from './lib/auth.js'
import {
  LoginExpiredError,
  InvalidFakeidError,
  FreqControlError,
  CaptchaRequiredError,
  ArticleUnavailableError,
  fetchArticle,
  htmlToMarkdown,
  searchBiz,
  accountInfo as wxAccountInfo,
  listArticles as wxListArticles,
  makeAlbumFakeid,
  parseAlbumFakeid,
  isAlbumFakeid,
  parseAlbumUrl,
  safeWechatArticleUrl,
  isSafeHeaderCookie,
  fetchAlbumArticles,
  fetchWeReadLatest,
} from './lib/wechat.js'
import { openStore } from './lib/store.js'
import { generateRss } from './lib/rss.js'
import { exportAccount } from './lib/export.js'
import { pollSubscriptions } from './lib/poll.js'
import { notifyWebhooks } from './lib/webhook.js'
import { analyzeHotArticles } from './lib/hot.js'
import { createDiscoverCache, discoverHotArticles, fetchPublicArticle } from './lib/discover.js'
import { createTrendTracker } from './lib/trends.js'
import { createWatchRadar } from './lib/radar.js'
import { buildDailyBriefing, createBriefingStore, formatDateKey } from './lib/briefing.js'
import { SUBSCRIPTION_PACKS } from './lib/packs.js'

const ALLOWED_IMAGE_HOSTS = new Set(['mmbiz.qpic.cn', 'mmbiz.qlogo.cn', 'wx.qlogo.cn', 'res.wx.qq.com'])
const SAFE_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/bmp', 'image/x-icon'])
const MAX_IMAGE_BYTES = 30 * 1024 * 1024

/** 当默认 globalThis.fetch 在代理 Fake-IPv4（如 198.18.x.x）上发生 TLS ECONNRESET 时，自动回退 IPv6 直连。 */
function httpsFallback(urlStr, init = {}, family = 6) {
  return new Promise((resolve, reject) => {
    if (init.signal?.aborted) { reject(new Error('请求已取消')); return }
    const u = new URL(urlStr)
    const mod = u.protocol === 'https:' ? https : http
    const headers = { ...(init.headers || {}) }
    const body = init.body ? (typeof init.body === 'string' ? Buffer.from(init.body, 'utf8') : Buffer.from(init.body)) : null
    if (body && !headers['Content-Length'] && !headers['content-length']) headers['Content-Length'] = String(body.length)
    let settled = false
    const onAbort = () => r.destroy(new Error('请求已取消'))
    const done = (fn, val) => {
      if (settled) return
      settled = true
      if (init.signal) init.signal.removeEventListener('abort', onAbort)
      fn(val)
    }
    const maxBytes = Number.isFinite(init.maxBytes) && init.maxBytes > 0 ? Math.min(init.maxBytes, MAX_IMAGE_BYTES) : MAX_IMAGE_BYTES
    const r = mod.request(u, { method: init.method || 'GET', headers, family, timeout: 15000 }, (res) => {
      const chunks = []
      let total = 0
      res.on('data', (c) => {
        total += c.length
        if (total > maxBytes) {
          r.destroy(new Error(`响应超过 ${(maxBytes / (1024 * 1024)).toFixed(0)}MB 上限`))
          return
        }
        chunks.push(c)
      })
      res.on('error', (err) => done(reject, err))
      res.on('end', () => {
        const buf = Buffer.concat(chunks)
        const setCookies = Array.isArray(res.headers['set-cookie'])
          ? res.headers['set-cookie']
          : (res.headers['set-cookie'] ? [res.headers['set-cookie']] : [])
        const hdrMap = new Map()
        for (const [k, v] of Object.entries(res.headers)) {
          if (k.toLowerCase() === 'set-cookie') continue
          hdrMap.set(k.toLowerCase(), Array.isArray(v) ? v.join(', ') : String(v))
        }
        done(resolve, {
          status: res.statusCode || 0,
          ok: (res.statusCode || 0) >= 200 && (res.statusCode || 0) < 300,
          headers: {
            get: (name) => {
              const lk = String(name).toLowerCase()
              if (lk === 'set-cookie') return setCookies.join(', ') || null
              return hdrMap.get(lk) ?? null
            },
            getSetCookie: () => setCookies,
          },
          arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
          text: async () => buf.toString('utf8'),
        })
      })
    })
    r.on('error', (err) => done(reject, err))
    r.on('timeout', () => r.destroy(new Error('请求超时')))
    if (init.signal) init.signal.addEventListener('abort', onAbort, { once: true })
    if (body) r.write(body)
    r.end()
  })
}

async function resilientDefaultFetch(urlStr, init = {}) {
  try {
    return await globalThis.fetch(urlStr, init)
  } catch (err) {
    const code = err?.cause?.code || err?.code || ''
    if (init?.signal?.aborted) throw err
    if (
      code === 'ECONNRESET' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      /fetch failed|socket disconnected|TLS|ECONNRESET/i.test(err?.message || '') ||
      /socket disconnected|TLS|ECONNRESET/i.test(err?.cause?.message || '')
    ) {
      return httpsFallback(urlStr, init, 6)
    }
    throw err
  }
}

class NotFoundError extends Error {
  constructor(message = '资源不存在') {
    super(message)
    this.name = 'NotFoundError'
  }
}

const MAX_OUTPUT_BYTES = 48 * 1024

/** 浏览器 UA（微信公众平台后台）。 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

export const inject = ['tools']

/** Safely read an optional Cordis service/property without ever invoking Cordis's Proxy `get` trap on uninjected keys. */
function readCtxProp(ctx, key) {
  if (!ctx || (typeof ctx !== 'object' && typeof ctx !== 'function')) return undefined
  if (typeof ctx.get === 'function') {
    try {
      const value = ctx.get(key)
      if (value !== undefined) return value
    } catch { /* ignore */ }
    if (typeof ctx.inject === 'function') return undefined
  }
  try {
    return ctx[key]
  } catch {
    return undefined
  }
}

/**
 * Host 插件入口。
 * @param {import('cordis').Context} ctx
 * @param {object} [config]
 * @param {number} [config.timeoutMs] 上游请求超时，默认 15000
 * @param {number} [config.rateLimitGlobalPerMin] 全局每分钟微信接口调用上限，默认 10
 * @param {number} [config.articleIntervalMs] 文章正文两次抓取最小间隔，默认 3000
 * @param {number} [config.cacheTtlMs] 进程内缓存，默认 60000（0 关闭）
 * @param {string} [config.dataDir] 数据目录（凭证 + SQLite），默认 DSH 数据目录下 dsh-wxmp
 * @param {typeof fetch} [config.fetch] 可注入 fetch（测试用）
 * @param {string[]} [config.webhooks] webhook 通知 URL 列表（默认 []；轮询有新文章时 POST 通知）
 */
export function apply(ctx, config = {}) {
  const timeoutMs = Number.isFinite(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : 15000
  const perMin = Number.isFinite(config.rateLimitGlobalPerMin) && config.rateLimitGlobalPerMin > 0 ? config.rateLimitGlobalPerMin : 10
  const articleIntervalMs = Number.isFinite(config.articleIntervalMs) && config.articleIntervalMs >= 0 ? config.articleIntervalMs : 3000
  const cacheTtlMs = Number.isFinite(config.cacheTtlMs) && config.cacheTtlMs >= 0 ? config.cacheTtlMs : 60000
  const fetchImpl = typeof config.fetch === 'function' ? config.fetch : resilientDefaultFetch
  const pollIntervalMs = Number.isFinite(config.pollIntervalMs) && config.pollIntervalMs >= 0 ? config.pollIntervalMs : 600000
  const pollLimit = Number.isInteger(config.pollLimit) && config.pollLimit > 0 ? config.pollLimit : 10
  // webhook 列表是运行期可维护的内存态，初值来自 config，路由可增删。
  const webhookUrls = new Set((Array.isArray(config.webhooks) ? config.webhooks : []).filter((u) => typeof u === 'string' && u))
  const listWebhooks = () => [...webhookUrls]
  const notifyChange = (kind, detail = {}) => {
    try {
      const notify = readCtxProp(ctx, 'notifyChange')
      if (typeof notify === 'function') notify.call(ctx, { pluginId: 'wxmp', kind, ...detail })
    } catch { /* best effort */ }
  }

  const rawCtxDataDir = readCtxProp(ctx, 'dataDir')
  const ctxDataDir = typeof rawCtxDataDir === 'string' && rawCtxDataDir.trim()
    ? rawCtxDataDir.trim()
    : null
  const profileCtx = readCtxProp(ctx, 'profileContext')
  const profileDir = typeof profileCtx?.dir === 'string' && profileCtx.dir.trim() ? profileCtx.dir.trim() : null
  const dataDir = (typeof config.dataDir === 'string' && config.dataDir.trim())
    || ctxDataDir
    || (profileDir ? join(profileDir, 'data', 'dsh-wxmp') : join(homedir(), '.dsh-wxmp'))
  const wereadCookieFile = join(dataDir, '.weread-cookie.json')
  const readWereadCookie = () => {
    try {
      if (!existsSync(wereadCookieFile)) return null
      const parsed = JSON.parse(readFileSync(wereadCookieFile, 'utf8'))
      if (parsed && typeof parsed.cookie === 'string' && parsed.cookie.trim()) {
        return { cookie: parsed.cookie.trim(), updatedAt: Number(parsed.updatedAt) || 0 }
      }
      return null
    } catch { return null }
  }
  const saveWereadCookie = (raw) => {
    const cleaned = String(raw || '').trim()
    if (!cleaned) throw new RangeError('微信读书 Cookie 不能为空')
    if (cleaned.length > 4096) throw new RangeError('微信读书 Cookie 过长（≤4096 字符）')
    if (!isSafeHeaderCookie(cleaned)) {
      throw new RangeError('微信读书 Cookie 包含非法控制字符、换行或非 ASCII 字符，请仅复制纯 ASCII 的 Cookie 值')
    }
    if (!/(?:^|;\s*)(?:wr_vid|wr_skey|wr_rt)=/i.test(cleaned)) {
      throw new RangeError('Cookie 需包含微信读书登录字段（wr_vid / wr_skey）')
    }
    mkdirSync(dataDir, { recursive: true })
    const now = Date.now()
    const payload = JSON.stringify({ cookie: cleaned, updatedAt: now }, null, 2)
    const tmp = `${wereadCookieFile}.${process.pid}.${now}.tmp`
    writeFileSync(tmp, payload, { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, wereadCookieFile)
    return { configured: true, updatedAt: now }
  }
  const clearWereadCookie = () => {
    try { if (existsSync(wereadCookieFile)) unlinkSync(wereadCookieFile) } catch { /* ignore */ }
    return { configured: false, updatedAt: 0 }
  }
  const wereadStatus = () => {
    const rec = readWereadCookie()
    return { configured: Boolean(rec?.cookie), updatedAt: rec?.updatedAt || 0 }
  }

  const discoverCache = createDiscoverCache()
  const trendTracker = createTrendTracker({ dataDir })
  const watchRadar = createWatchRadar({ dataDir })
  const briefingStore = createBriefingStore({ dataDir })
  const pushRadarAlerts = async (alerts) => {
    if (!Array.isArray(alerts) || !alerts.length) return null
    const urls = listWebhooks()
    if (!urls.length) return null
    return notifyWebhooks(ctx, { webhooks: urls, payload: { event: 'watch_radar_alert', alerts }, fetchImpl })
  }
  const auth = createAuth({ dataDir, fetchImpl, timeoutMs })
  // 优先 DSH storage 域持久化；取不到时 openStore 内部退回 sqlite/内存（独立无 inject 宿主具备 dataDir/profileContext 或显式配置时启用内置 node:sqlite）。
  const storage = readCtxProp(ctx, 'storage')
  const preferNodeSqlite = typeof config.preferNodeSqlite === 'boolean'
    ? config.preferNodeSqlite
    : (!storage && typeof ctx.inject !== 'function' && Boolean(ctxDataDir || profileDir))
  const store = openStore(dataDir, { storage, preferNodeSqlite })
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => { try { store.close() } catch { /* ignore */ } })
  }
  // 冷启动时 storage 服务可能晚于 apply 可用：到货后把内存后端升级为 storage 域后端。
  if (typeof ctx.inject === 'function' && store.backend === 'memory') {
    ctx.inject(['storage'], (scope) => {
      store.upgrade(readCtxProp(scope, 'storage'))
    })
  }

  /* -------------------------------------------------------------- 限频 */

  const windowStart = { at: Date.now(), count: 0 }
  const quota = () => {
    const now = Date.now()
    if (now - windowStart.at >= 60000) { windowStart.at = now; windowStart.count = 0 }
    return windowStart.count >= perMin ? (windowStart.at + 60000 - now) : 0
  }
  const takeQuota = () => { windowStart.count += 1 }

  let lastArticleAt = 0

  async function guard(next) {
    const waitMs = quota()
    if (waitMs > 0) throw new Error(`触发微信接口限频（每分钟 ${perMin} 次），请 ${Math.ceil(waitMs / 1000)} 秒后再试`)
    takeQuota()
    return next()
  }

  async function guardArticle(next) {
    const gap = articleIntervalMs - (Date.now() - lastArticleAt)
    if (gap > 0) await new Promise((r) => setTimeout(r, gap))
    lastArticleAt = Date.now()
    return next()
  }

  const req = (signal) => ({ fetchImpl, timeoutMs, signal })

  const credentials = () => {
    if (auth.isExpired()) throw new LoginExpiredError('微信登录凭证已过期，请在「公众号」页面重新扫码登录')
    return auth.getCredentials()
  }

  /* -------------------------------------------------------------- 缓存 */

  const cache = new Map()
  const cacheGet = (key) => {
    if (cacheTtlMs <= 0) return undefined
    const hit = cache.get(key)
    if (!hit) return undefined
    if (Date.now() - hit.at > cacheTtlMs) { cache.delete(key); return undefined }
    return hit.value
  }
  const cacheSet = (key, value) => {
    if (cacheTtlMs <= 0) return
    if (cache.size >= 64) cache.delete(cache.keys().next().value)
    cache.set(key, { at: Date.now(), value })
  }

  /* -------------------------------------------------------------- 业务动作 */

  const actions = {
    async loginStatus(sessionId) {
      // 必须先执行 pollScan（确认成功时内部会落盘 .credentials.json），再读 summary 才能带上 nickname/headImg/expireAt。
      if (sessionId) {
        const status = await auth.pollScan(sessionId)
        return { ...auth.summary(), status }
      }
      return auth.summary()
    },

    async search(query, exec) {
      const key = 'search:' + query
      const hit = cacheGet(key)
      if (hit) return hit
      const value = await guard(() => searchBiz({ query, credentials: credentials() }, req(exec?.signal)))
      cacheSet(key, value)
      return value
    },
    async articles({ fakeid, begin = 0, count = 10, keyword, beginMsgid = '', beginItemidx = '' }, exec) {
      if (!fakeid) throw new RangeError('参数 fakeid 必填')
      const albumInfo = parseAlbumFakeid(fakeid)
      if (albumInfo) {
        const res = await fetchAlbumArticles({
          biz: albumInfo.biz,
          albumId: albumInfo.albumId,
          beginMsgid,
          beginItemidx,
          count: Math.max(1, Math.min(Number(count) || 10, 20)),
        }, req(exec?.signal))
        const kw = String(keyword || '').trim().toLowerCase()
        const filtered = kw
          ? res.articles.filter((a) => `${a.title || ''}\n${a.author || ''}`.toLowerCase().includes(kw))
          : res.articles
        if (res.articles.length > 0) {
          try { store.saveArticles(String(fakeid), res.articles) } catch { /* 忽略 */ }
        }
        return {
          ...res,
          articles: filtered,
          nextBegin: (Number(begin) || 0) + res.articles.length,
        }
      }
      const res = await guard(() => wxListArticles({ fakeid, begin, count, keyword, credentials: credentials() }, req(exec?.signal)))
      // 在线拉取到的列表顺手落库（仅元数据），方便后续本地筛选/增量/导出；不影响返回结果。
      if (Array.isArray(res?.articles) && res.articles.length > 0) {
        try { store.saveArticles(String(fakeid), res.articles) } catch { /* 忽略 */ }
      }
      return res
    },
    async accountInfo(fakeid, exec) {
      if (!fakeid) throw new RangeError('参数 fakeid 必填')
      const key = 'acctinfo:' + fakeid
      const hit = cacheGet(key)
      if (hit) return hit
      const value = await guard(() => wxAccountInfo({ fakeid, credentials: credentials() }, req(exec?.signal)))
      cacheSet(key, value)
      return value
    },
    blacklist({ method = 'list', fakeid, nickname, reason, note } = {}) {
      const m = String(method || 'list').toLowerCase()
      if (m === 'list') return { blacklist: typeof store.listBlacklist === 'function' ? store.listBlacklist() : [] }
      if (m === 'add') {
        if (!fakeid) throw new RangeError('参数 fakeid 必填')
        const rec = store.addBlacklist?.({ fakeid, nickname: nickname || '', reason: reason || 'manual', note: note || '手动添加' })
        notifyChange('blacklist-add', { fakeid })
        return { added: rec, blacklist: store.listBlacklist?.() || [] }
      }
      if (m === 'remove') {
        if (!fakeid) throw new RangeError('参数 fakeid 必填')
        const removed = store.removeBlacklist?.(fakeid)
        if (!removed) throw new NotFoundError('黑名单中无此公众号：' + fakeid)
        notifyChange('blacklist-remove', { fakeid })
        return { removed: String(fakeid), blacklist: store.listBlacklist?.() || [] }
      }
      throw new RangeError('_method 需为 list、add 或 remove')
    },
    feedArticles({ since = 0, fakeid, limit = 50, origin = '' } = {}) {
      const s = Number.isFinite(Number(since)) && Number(since) >= 0 ? Number(since) : 0
      const lim = Math.max(1, Math.min(Number(limit) || 50, 200))
      const raw = store.listArticles(fakeid || undefined, { since: null, limit: 5000 }).articles || []
      const subs = new Map(store.listSubscriptions().map((sub) => [String(sub.fakeid), sub.nickname || '']))
      const base = String(origin || '').replace(/\/+$/, '')
      const proxyCover = (c) => {
        if (!c || !base) return c || ''
        try { return ALLOWED_IMAGE_HOSTS.has(new URL(c).hostname) ? `${base}/api/plugins/wxmp/image?url=${encodeURIComponent(c)}` : c } catch { return c }
      }
      const asc = raw
        .filter((a) => (a.publishTime || 0) > s)
        .sort((a, b) => (a.publishTime || 0) - (b.publishTime || 0))
        .slice(0, lim)
        .map((a) => ({
          id: a.id,
          fakeid: a.fakeid,
          nickname: subs.get(String(a.fakeid)) || '',
          title: a.title || '',
          digest: a.digest || '',
          author: a.author || '',
          publish_time: a.publishTime || 0,
          link: a.link || '',
          cover: proxyCover(a.cover),
          content_fetched: Boolean(a.hasContent),
          markdown_path: a.id ? `/api/plugins/wxmp/feed/article.md?id=${a.id}` : `/api/plugins/wxmp/feed/article.md?link=${encodeURIComponent(a.link || '')}`,
        }))
      const next_since = asc.length ? asc[asc.length - 1].publish_time : s
      return { articles: asc, next_since }
    },
    stats() {
      const subs = store.listSubscriptions()
      const artStats = typeof store.getArticleStats === 'function'
        ? store.getArticleStats()
        : (() => {
            const allArts = store.listArticles(undefined, { since: null, limit: 100000 }).articles || []
            return {
              total: allArts.length,
              withContent: allArts.filter((a) => a.hasContent).length,
              clipped: allArts.filter((a) => a.fakeid === '__clipped__').length,
            }
          })()
      const bl = typeof store.listBlacklist === 'function' ? store.listBlacklist() : []
      const now = Date.now()
      const windowElapsed = now - windowStart.at
      const usedThisMinute = windowElapsed >= 60000 ? 0 : windowStart.count
      const resetInSec = windowElapsed >= 60000 ? 0 : Math.ceil((60000 - windowElapsed) / 1000)
      const radarSummary = watchRadar.getSummary()
      const briefingHistory = briefingStore.history()
      return {
        auth: auth.summary(),
        poller: {
          paused: pollState.paused,
          pollIntervalMs,
          pollLimit,
          lastPollAt: pollState.lastPollAt,
          lastPollAdded: pollState.lastPollAdded,
          lastPollFailed: pollState.lastPollFailed,
          freqControlAt: pollState.freqControlAt,
          backoffUntil: pollState.backoffUntil,
          nextPollAt: pollState.nextPollAt,
          pendingCount: pollState.pendingFakeids.length,
          rotatedCount: pollState.rotatedCount,
          progress: { ...pollState.progress },
          timerRegistered: pollState.timerService,
        },
        radar: {
          rulesCount: radarSummary.rules.length,
          unreadCount: radarSummary.unreadCount,
          totalAlerts: radarSummary.totalAlerts,
        },
        briefing: {
          latestDate: briefingHistory[0]?.date || '',
          historyCount: briefingHistory.length,
        },
        rateLimit: {
          usedThisMinute,
          limitPerMin: perMin,
          resetInSec,
          articleIntervalMs,
        },
        library: {
          subscriptions: subs.filter((s) => s.fakeid !== '__clipped__').length,
          albumSubscriptions: subs.filter((s) => isAlbumFakeid(s.fakeid)).length,
          clippedCount: artStats.clipped,
          totalArticles: artStats.total,
          withContent: artStats.withContent,
          categories: [...new Set(subs.map((s) => String(s.category || '').trim()).filter(Boolean))].length,
          blacklisted: bl.filter((b) => b.active).length,
          webhooks: listWebhooks().length,
          wereadConfigured: wereadStatus().configured,
          storageBackend: store.backend,
        },
        tools: registeredToolNames.slice(),
      }
    },
    async readArticle(url, exec) {
      if (!/^https:\/\/mp\.weixin\.qq\.com\//.test(url || '')) throw new RangeError('参数 url 需为 mp.weixin.qq.com 文章链接')
      const hit = cacheGet('article:' + url)
      if (hit) return hit
      const value = await guardArticle(() => fetchArticle(url, req(exec?.signal)))
      value.markdown = htmlToMarkdown(value.contentHtml)
      cacheSet('article:' + url, value)
      return value
    },
    subscribe(info) {
      if (!info?.fakeid) throw new RangeError('参数 fakeid 必填')
      store.addSubscription(info)
      notifyChange('subscribe', { fakeid: info.fakeid })
      return { ok: true }
    },
    setCategory(fakeid, category) {
      if (!fakeid) throw new RangeError('参数 fakeid 必填')
      if (!store.setSubscriptionCategory(fakeid, category ?? '')) {
        throw new NotFoundError('未订阅该公众号：' + fakeid)
      }
      notifyChange('category-changed', { fakeid: String(fakeid) })
      return { ok: true, fakeid: String(fakeid), category: String(category ?? '') }
    },
    unsubscribe(fakeid) {
      if (!fakeid) throw new RangeError('参数 fakeid 必填')
      store.removeSubscription(fakeid)
      notifyChange('unsubscribe', { fakeid: String(fakeid) })
      return { ok: true }
    },
    subscriptions({ category } = {}) {
      const normalized = String(category ?? '')
      // 前端订阅行要显示「上次同步」与「文章数」：store 只存 lastPoll，条数按库内实际文章算。
      const all = store.listSubscriptions()
      const counts = new Map()
      for (const s of all) counts.set(String(s.fakeid), store.listArticles(String(s.fakeid), { since: null, limit: 100000 }).articles.length)
      const list = (normalized ? all.filter((s) => (s.category ?? '') === normalized) : all)
        .map((s) => ({ ...s, articleCount: counts.get(String(s.fakeid)) ?? 0 }))
      return { list, category: normalized, categories: [...new Set(all.map((s) => s.category ?? ''))] }
    },
    async webhooks({ method = 'list', url } = {}) {
      const m = String(method || 'list').toLowerCase()
      if (m === 'list') return { webhooks: listWebhooks() }
      if (m === 'add') {
        const cleaned = String(url || '').trim()
        if (!cleaned) throw new RangeError('参数 url 必填')
        if (!/^https?:\/\/\S+/i.test(cleaned)) throw new RangeError('Webhook URL 需以 http:// 或 https:// 开头')
        webhookUrls.add(cleaned)
        return { webhooks: listWebhooks(), added: cleaned }
      }
      if (m === 'remove') {
        if (!url) throw new RangeError('参数 url 必填')
        const removed = webhookUrls.delete(String(url))
        if (!removed) throw new NotFoundError('webhook 不存在：' + url)
        return { webhooks: listWebhooks(), removed: String(url) }
      }
      if (m === 'test') {
        const cleaned = String(url || '').trim()
        if (!cleaned) throw new RangeError('参数 url 必填')
        if (!/^https?:\/\/\S+/i.test(cleaned)) throw new RangeError('Webhook URL 需以 http:// 或 https:// 开头')
        const res = await notifyWebhooks(ctx, {
          webhooks: [cleaned],
          payload: { event: 'test', message: '来自 dsh-wxmp 的测试通知', timestamp: Date.now() },
          fetchImpl,
        })
        return { url: cleaned, ...res }
      }
      throw new RangeError('_method 需为 list、add、remove 或 test')
    },
    localArticles({ fakeid, category, keyword, since, limit }) {
      const lim = Math.max(1, Math.min(Number(limit) || 50, 200))
      const want = category == null ? '' : String(category).trim()
      const kw = keyword == null ? '' : String(keyword).trim().toLowerCase()
      const cats = new Map(store.listSubscriptions().map((s) => [String(s.fakeid), s.category ?? '']))
      // 需要按分类或关键词过滤时，先在库中取足量候选再截断，避免先截断后过滤导致空页。
      if (want || kw) {
        const raw = store.listArticles(fakeid, { since, limit: 2000 })
        const filtered = raw.articles
          .map((a) => ({ ...a, category: cats.get(String(a.fakeid)) ?? '' }))
          .filter((a) => {
            if (want && a.category !== want) return false
            if (kw) {
              const hay = `${a.title || ''}\n${a.digest || ''}\n${a.author || ''}`.toLowerCase()
              if (!hay.includes(kw)) return false
            }
            return true
          })
        const page = filtered.slice(0, lim)
        const nextSince = filtered.length > lim ? page[page.length - 1].publishTime : null
        return { articles: page, nextSince }
      }
      const result = store.listArticles(fakeid, { since, limit: lim })
      const articles = result.articles.map((a) => ({ ...a, category: cats.get(String(a.fakeid)) ?? '' }))
      return { ...result, articles }
    },
    async sync(exec) {
      const isBl = typeof store.isBlacklisted === 'function' ? (fid) => store.isBlacklisted(fid) : () => false
      const rawSubs = store.listSubscriptions().filter((s) => String(s.fakeid) !== '__clipped__' && !isBl(s.fakeid))
      // 免频控合集订阅优先执行，避免普通 MP 账号触发登录过期或 200013 中断合集同步
      const subs = [
        ...rawSubs.filter((s) => isAlbumFakeid(s.fakeid)),
        ...rawSubs.filter((s) => !isAlbumFakeid(s.fakeid)),
      ]
      let added = 0
      for (let i = 0; i < subs.length; i++) {
        const sub = subs[i]
        const albumInfo = parseAlbumFakeid(sub.fakeid)
        try {
          const page = albumInfo
            ? await fetchAlbumArticles({ biz: albumInfo.biz, albumId: albumInfo.albumId, count: 10 }, req(exec?.signal))
            : await guard(() => wxListArticles({ fakeid: sub.fakeid, begin: 0, count: 10, credentials: credentials() }, req(exec?.signal)))
          added += store.saveArticles(sub.fakeid, page.articles || [])
          store.touchSubscription(sub.fakeid)
          if (i < subs.length - 1) await new Promise((r) => setTimeout(r, albumInfo ? 600 : 3000))
        } catch (error) {
          if (!albumInfo && error instanceof InvalidFakeidError) {
            store.removeSubscription(sub.fakeid)
            try { store.addBlacklist?.({ fakeid: sub.fakeid, nickname: sub.nickname ?? '', reason: 'invalid_fakeid', note: '微信返回 200002 invalid args，账号已失效' }) } catch { /* 忽略 */ }
          } else throw error
        }
      }
      notifyChange('sync-complete', { added, subscriptions: subs.length })
      return { added, subscriptions: subs.length }
    },

    /** 从任意微信公众号文章链接或合集链接自动识别合集信息（免登录、免 200013）。 */
    async discoverAlbumsFromUrl(rawUrl, exec) {
      const cleaned = safeWechatArticleUrl(rawUrl)
      if (!cleaned) {
        throw new RangeError('请粘贴微信公众号文章链接（mp.weixin.qq.com/s/…）或合集链接（mp.weixin.qq.com/mp/appmsgalbum?…）')
      }
      const parsedAlbum = parseAlbumUrl(cleaned)
      if (parsedAlbum) {
        const page = await fetchAlbumArticles({
          biz: parsedAlbum.biz,
          albumId: parsedAlbum.albumId,
          count: 10,
        }, req(exec?.signal))
        let nickname = ''
        if (page.articles.length > 0 && page.articles[0].link) {
          try {
            const firstArt = await actions.readArticle(page.articles[0].link, exec)
            if (firstArt?.author) nickname = firstArt.author
          } catch { /* 首篇正文解析失败不阻断合集发现 */ }
        }
        const title = page.albumTitle || `合集 ${parsedAlbum.albumId}`
        return {
          kind: 'album',
          biz: parsedAlbum.biz,
          albumId: parsedAlbum.albumId,
          nickname: nickname || title,
          albumTitle: title,
          total: page.total,
          albums: [{
            biz: parsedAlbum.biz,
            albumId: parsedAlbum.albumId,
            title,
            url: `https://mp.weixin.qq.com/mp/appmsgalbum?action=getalbum&__biz=${encodeURIComponent(parsedAlbum.biz)}&album_id=${parsedAlbum.albumId}`,
          }],
          sampleArticles: page.articles.slice(0, 5),
        }
      }
      const art = await actions.readArticle(cleaned, exec)
      return {
        kind: 'article',
        biz: art.biz || '',
        nickname: art.author || '',
        albums: Array.isArray(art.albums) ? art.albums : [],
        article: {
          title: art.title || '',
          author: art.author || '',
          link: cleaned,
          publishTime: art.publishTime || null,
          publishTimeStr: art.publishTimeStr || null,
        },
      }
    },

    /** 订阅微信公众号合集（免登录、免 200013），并可立即同步最新真实文章与正文入库。 */
    async subscribeAlbum({
      biz = '',
      albumId = '',
      url = '',
      nickname = '',
      albumTitle = '',
      category = '',
      fetchNow = true,
      count = 10,
    } = {}, exec) {
      let resolvedBiz = String(biz || '').trim()
      let resolvedAlbumId = String(albumId || '').trim()
      let resolvedNick = String(nickname || '').trim()
      let resolvedTitle = String(albumTitle || '').trim()

      if ((!resolvedBiz || !resolvedAlbumId) && url) {
        const discovered = await actions.discoverAlbumsFromUrl(url, exec)
        if (!discovered.albums || discovered.albums.length === 0) {
          throw new RangeError('该文章未归属任何微信公众号合集，无法按合集订阅；可先点击「剪藏此文」保存单篇，或换一篇带底部「合集」标签的文章链接')
        }
        const first = discovered.albums[0]
        resolvedBiz = first.biz
        resolvedAlbumId = first.albumId
        if (!resolvedNick && discovered.nickname) resolvedNick = discovered.nickname
        if (!resolvedTitle && first.title) resolvedTitle = first.title
      }

      const fakeid = makeAlbumFakeid(resolvedBiz, resolvedAlbumId)
      const fetchLimit = Math.max(1, Math.min(Number(count) || 10, 20))
      const page = await fetchAlbumArticles({
        biz: resolvedBiz,
        albumId: resolvedAlbumId,
        count: fetchLimit,
      }, req(exec?.signal))

      const finalAlbumTitle = resolvedTitle || page.albumTitle || `合集 ${resolvedAlbumId}`
      const list = Array.isArray(page.articles) ? page.articles.slice(0, fetchLimit) : []

      let contentFetched = 0
      const existingRows = store.listArticles(fakeid, { since: null, limit: 2000 }).articles || []
      const known = new Set(existingRows.map((a) => a.link))
      const hasContentSet = new Set(existingRows.filter((a) => a.hasContent).map((a) => a.link))

      if (fetchNow && list.length > 0) {
        // 首次订阅优先补全最新 3 篇完整 Markdown 正文（控制响应在数秒内），其余文章点开阅读或定时轮询自动补全
        let enriched = 0
        for (const item of list) {
          if (enriched >= 3) break
          if (!item?.link || hasContentSet.has(item.link)) continue
          try {
            const detail = await guardArticle(() => fetchArticle(item.link, req(exec?.signal)))
            if (detail?.contentHtml) {
              item.content = htmlToMarkdown(detail.contentHtml)
              contentFetched++
            }
            if (detail?.publishTime) item.publishTime = detail.publishTime
            if (detail?.author) {
              item.author = detail.author
              if (!resolvedNick) resolvedNick = detail.author
            }
            if (detail?.plainText && !item.digest) item.digest = detail.plainText.slice(0, 140)
            enriched++
          } catch { /* 单篇正文拉取失败不阻断合集入库 */ }
        }
      }

      const displayName = (resolvedNick && finalAlbumTitle && resolvedNick !== finalAlbumTitle)
        ? `${resolvedNick} · ${finalAlbumTitle}`
        : (finalAlbumTitle || resolvedNick || fakeid)

      store.addSubscription({
        fakeid,
        nickname: displayName,
        alias: `album:${resolvedAlbumId}`,
        headImg: list[0]?.cover || '',
        category: String(category || '').trim(),
      })

      let added = 0
      if (fetchNow && list.length > 0) {
        added = store.saveArticles(fakeid, list)
        store.touchSubscription(fakeid)
        const newlyAdded = list.filter((it) => it?.link && !known.has(it.link))
        if (newlyAdded.length > 0) {
          try {
            await watchRadar.scanItems(
              newlyAdded.map((it) => ({ title: it.title, digest: it.digest || '', url: it.link, sourceName: displayName })),
              { sourceKind: 'wechat', notify: pushRadarAlerts },
            )
          } catch { /* 关注词扫描异常不影响主流程 */ }
        }
      }

      notifyChange('album-subscribed', { fakeid, added })
      return {
        ok: true,
        fakeid,
        biz: resolvedBiz,
        albumId: resolvedAlbumId,
        nickname: displayName,
        albumTitle: finalAlbumTitle,
        fetched: list.length,
        added,
        contentFetched,
        total: page.total,
      }
    },

    /** 微信读书（WeRead）备用通道 Cookie 管理（仅用于普通 MP 订阅撞到 200013 时的回退拉取，绝不回显原文）。 */
    wereadCookie({ method = 'status', cookie = '' } = {}) {
      const m = String(method || 'status').toLowerCase()
      if (m === 'status') return wereadStatus()
      if (m === 'set') return { ok: true, ...saveWereadCookie(cookie) }
      if (m === 'clear') return { ok: true, ...clearWereadCookie() }
      throw new RangeError('_method 需为 status、set 或 clear')
    },

    /** 深度拉取指定公众号的历史文章（合集订阅走免频控游标翻页；普通号按偏移量向后翻页）。 */
    async fetchHistory({ fakeid, count = 10, begin, beginMsgid = '', beginItemidx = '', fetchContent = true } = {}, exec) {
      if (!fakeid) throw new RangeError('参数 fakeid 必填')
      const sub = store.listSubscriptions().find((s) => String(s.fakeid) === String(fakeid))
      if (!sub) throw new NotFoundError('未订阅该公众号：' + fakeid)
      const targetCount = Math.max(1, Math.min(Number(count) || 10, 100))
      const existing = store.listArticles(String(fakeid), { since: null, limit: 2000 }).articles || []
      const hasContentSet = new Set(existing.filter((a) => a.hasContent).map((a) => a.link))

      const albumInfo = parseAlbumFakeid(fakeid)
      if (albumInfo) {
        let fetched = 0
        let added = 0
        let contentFetched = 0
        let cursorMsgid = String(beginMsgid || '').trim()
        let cursorItemidx = String(beginItemidx || '').trim()
        // 未显式指定游标且非从头拉取（begin !== 0）时，从本地最旧文章的 mid/idx 继续向更早历史翻页
        if (!cursorMsgid && begin !== 0 && existing.length > 0) {
          const oldest = existing.reduce((min, cur) => ((cur.publishTime || Infinity) < (min.publishTime || Infinity) ? cur : min), existing[existing.length - 1])
          const aidMatch = String(oldest?.aid || '').match(/^(\d{6,30})_(\d{1,10})$/)
          if (aidMatch) {
            cursorMsgid = aidMatch[1]
            cursorItemidx = aidMatch[2]
          } else if (oldest?.link) {
            try {
              const u = new URL(oldest.link)
              const mid = u.searchParams.get('mid') || ''
              const idx = u.searchParams.get('idx') || '1'
              if (/^\d{6,30}$/.test(mid)) {
                cursorMsgid = mid
                cursorItemidx = /^\d{1,10}$/.test(idx) ? idx : '1'
              }
            } catch { /* ignore */ }
          }
        }
        const seenCursors = new Set()
        if (cursorMsgid) seenCursors.add(`${cursorMsgid}_${cursorItemidx || '1'}`)
        let pages = 0
        while (fetched < targetCount && pages < 10) {
          const step = Math.min(20, targetCount - fetched)
          const page = await fetchAlbumArticles({
            biz: albumInfo.biz,
            albumId: albumInfo.albumId,
            beginMsgid: cursorMsgid,
            beginItemidx: cursorItemidx,
            count: step,
          }, req(exec?.signal))
          pages++
          const list = Array.isArray(page?.articles) ? page.articles : []
          if (list.length === 0) break
          if (fetchContent) {
            for (const item of list) {
              if (item?.link && !hasContentSet.has(item.link)) {
                try {
                  const detail = await guardArticle(() => fetchArticle(item.link, req(exec?.signal)))
                  if (detail?.contentHtml) {
                    item.content = htmlToMarkdown(detail.contentHtml)
                    hasContentSet.add(item.link)
                    contentFetched++
                  }
                  if (detail?.publishTime) item.publishTime = detail.publishTime
                  if (detail?.author && !item.author) item.author = detail.author
                  if (detail?.plainText && !item.digest) item.digest = detail.plainText.slice(0, 140)
                } catch { /* 单篇失败保留元数据 */ }
              }
            }
          }
          added += store.saveArticles(String(fakeid), list)
          fetched += list.length
          const nextCursorKey = page.nextBeginMsgid ? `${page.nextBeginMsgid}_${page.nextBeginItemidx || '1'}` : ''
          if (!page.hasMore || !nextCursorKey || seenCursors.has(nextCursorKey)) break
          seenCursors.add(nextCursorKey)
          cursorMsgid = page.nextBeginMsgid
          cursorItemidx = page.nextBeginItemidx || '1'
        }
        store.touchSubscription(String(fakeid))
        return { ok: true, fakeid: String(fakeid), nickname: sub.nickname, fetched, added, contentFetched, nextBegin: existing.length + added }
      }

      let offset = Number.isInteger(Number(begin)) && Number(begin) >= 0 ? Number(begin) : existing.length
      let fetched = 0
      let added = 0
      let contentFetched = 0
      while (fetched < targetCount) {
        const step = Math.min(10, targetCount - fetched)
        const page = await guard(() => wxListArticles({ fakeid, begin: offset, count: step, credentials: credentials() }, req(exec?.signal)))
        const list = Array.isArray(page?.articles) ? page.articles : []
        if (list.length === 0) break
        if (fetchContent) {
          for (const item of list) {
            if (item?.link && !hasContentSet.has(item.link)) {
              try {
                const detail = await guardArticle(() => fetchArticle(item.link, req(exec?.signal)))
                if (detail?.contentHtml) {
                  item.content = htmlToMarkdown(detail.contentHtml)
                  contentFetched++
                }
                if (detail?.publishTime) item.publishTime = detail.publishTime
              } catch { /* 单篇失败保留元数据 */ }
            }
          }
        }
        added += store.saveArticles(String(fakeid), list)
        fetched += list.length
        offset += step
        if (!page.hasMore) break
      }
      store.touchSubscription(String(fakeid))
      return { ok: true, fakeid: String(fakeid), nickname: sub.nickname, fetched, added, contentFetched, nextBegin: offset }
    },

    /** 将任意单篇微信文章剪藏入本地库（未订阅该作者时自动归入「剪藏文章」分组）。 */
    async clipArticle(url, exec) {
      const detail = await actions.readArticle(url, exec)
      const subs = store.listSubscriptions()
      const matchedSub = detail.author ? subs.find((s) => s.nickname === detail.author) : null
      let fakeid = matchedSub ? matchedSub.fakeid : '__clipped__'
      if (!matchedSub && !subs.some((s) => s.fakeid === '__clipped__')) {
        store.addSubscription({ fakeid: '__clipped__', nickname: '剪藏文章', alias: 'clipped', category: '剪藏' })
      }
      const added = store.saveArticles(fakeid, [{
        title: detail.title || '微信文章',
        link: url,
        author: detail.author || '',
        digest: (detail.plainText || '').slice(0, 140),
        content: detail.contentHtml || detail.markdown || '',
        publishTime: detail.publishTime || Math.floor(Date.now() / 1000),
      }])
      notifyChange('article-clipped', { fakeid, added })
      return { ok: true, added, fakeid, article: { ...detail, link: url, sourceUrl: url, cached: true } }
    },

    /** 自动分析并筛选热门文章与跨号热点话题（基于跨号共振 + 头条位 + 时效衰减 + 内容深度透明打分）。 */
    hotArticles({
      days = 7,
      category = '',
      fakeid = '',
      topic = '',
      onlyHeadline = false,
      onlyCrossAccount = false,
      onlyDeep = false,
      dedupe = true,
      limit = 30,
    } = {}) {
      const subs = store.listSubscriptions()
      const wantCat = String(category || '').trim().slice(0, 64)
      const wantTopic = String(topic || '').trim().slice(0, 64)
      const parsedDays = Number(days)
      const safeDays = Number.isFinite(parsedDays) && parsedDays >= 0 ? Math.min(365, Math.floor(parsedDays)) : 7
      const catMap = new Map(subs.map((s) => [String(s.fakeid), s.category ?? '']))
      const raw = store.listArticles(fakeid || undefined, { since: null, limit: 2000 }).articles || []
      const pool = raw
        .map((a) => ({ ...a, category: catMap.get(String(a.fakeid)) ?? '' }))
        .filter((a) => !wantCat || a.category === wantCat)
      return analyzeHotArticles({
        articles: pool,
        subscriptions: subs,
        days: safeDays,
        topic: wantTopic,
        onlyHeadline: Boolean(onlyHeadline),
        onlyCrossAccount: Boolean(onlyCrossAccount),
        onlyDeep: Boolean(onlyDeep),
        dedupe: dedupe !== false,
        limit: Math.max(1, Math.min(Number(limit) || 30, 100)),
      })
    },

    /** 拉取全网公开热榜与跨平台话题雷达（免登录、不受微信 200013 频控限制），并自动标注热度趋势与扫描关注词。 */
    async discoverHot({
      channel = 'ai_tech',
      source = '',
      topic = '',
      keyword = '',
      limit = 40,
      refresh = false,
    } = {}, exec) {
      const res = await discoverHotArticles({
        channel,
        source,
        topic,
        keyword,
        limit: Math.max(1, Math.min(Number(limit) || 40, 100)),
        refresh: Boolean(refresh),
        fetchImpl,
        timeoutMs: Math.min(timeoutMs, 10000),
        cache: discoverCache.sourceCache,
        failCache: discoverCache.failCache,
        hintCache: discoverCache.hintCache,
        inFlight: discoverCache.inFlight,
        signal: exec?.signal,
      })
      const scope = res.source ? `source:${res.source}` : `channel:${res.channel}`
      const isFiltered = Boolean(String(topic || '').trim() || String(keyword || '').trim())
      // 仅在未加话题/关键词过滤时落盘趋势快照，避免子集污染排名基准
      const { articles: annotated, trendSummary } = trendTracker.recordAndAnnotate(res.articles, {
        scope,
        saveSnapshot: !isFiltered,
        forceSnapshot: Boolean(refresh) && !isFiltered,
      })
      let radarScan = { matchedCount: 0, newAlerts: [] }
      if (!isFiltered && annotated.length > 0) {
        try {
          radarScan = await watchRadar.scanItems(annotated, { sourceKind: 'discover', notify: pushRadarAlerts })
        } catch { /* 关注词扫描异常不阻断热榜展示 */ }
      }
      return {
        ...res,
        articles: annotated,
        trendSummary,
        radarUnreadCount: watchRadar.getSummary().unreadCount,
        radarNewCount: radarScan.matchedCount,
      }
    },

    /** 多账号凭证池管理（查看 / 切换激活号 / 移除单号）。 */
    accounts({ method = 'list', id } = {}) {
      const m = String(method || 'list').toLowerCase()
      if (m === 'list') return { ...auth.summary(), accounts: auth.listAccounts() }
      if (m === 'switch') return auth.switchAccount(id)
      if (m === 'remove') {
        const removed = auth.removeAccount(id)
        if (!removed) throw new NotFoundError('凭证池中无此账号：' + id)
        return { removed: String(id), ...auth.summary() }
      }
      throw new RangeError('_method 需为 list、switch 或 remove')
    },

    /** 关注词雷达管理与全量扫描（同时扫描本地订阅新文与全网热榜）。 */
    async radar({ method = 'list', keyword, id, notifyWebhook = true, enabled = true } = {}, exec) {
      const m = String(method || 'list').toLowerCase()
      if (m === 'list') return watchRadar.getSummary()
      if (m === 'add') {
        const rule = watchRadar.addRule({ keyword, notifyWebhook: Boolean(notifyWebhook) })
        // 添加后顺手扫描一次本地最近文章，让用户立刻看到命中结果
        const localRecent = store.listArticles(undefined, { since: null, limit: 200 }).articles || []
        const subsMap = new Map(store.listSubscriptions().map((s) => [String(s.fakeid), s.nickname || '']))
        await watchRadar.scanItems(
          localRecent.map((a) => ({ title: a.title, digest: a.digest, url: a.link, sourceName: subsMap.get(String(a.fakeid)) || a.author || '' })),
          { sourceKind: 'wechat' },
        )
        notifyChange('radar-add', { id: rule?.id || '' })
        return { rule, ...watchRadar.getSummary() }
      }
      if (m === 'remove') {
        const ok = watchRadar.removeRule(id || keyword)
        if (!ok) throw new NotFoundError('未找到该关注词')
        notifyChange('radar-remove', { id: String(id || keyword) })
        return { removed: String(id || keyword), ...watchRadar.getSummary() }
      }
      if (m === 'toggle') {
        const updated = watchRadar.toggleRule(id || keyword, Boolean(enabled))
        if (!updated) throw new NotFoundError('未找到该关注词')
        notifyChange('radar-toggle', { id: String(id || keyword) })
        return { rule: updated, ...watchRadar.getSummary() }
      }
      if (m === 'read') {
        const marked = watchRadar.markRead(id || 'all')
        notifyChange('radar-read', { marked })
        return { marked, ...watchRadar.getSummary() }
      }
      if (m === 'scan') {
        const localRecent = store.listArticles(undefined, { since: null, limit: 200 }).articles || []
        const subsMap = new Map(store.listSubscriptions().map((s) => [String(s.fakeid), s.nickname || '']))
        const localScan = await watchRadar.scanItems(
          localRecent.map((a) => ({ title: a.title, digest: a.digest, url: a.link, sourceName: subsMap.get(String(a.fakeid)) || a.author || '' })),
          { sourceKind: 'wechat', notify: pushRadarAlerts },
        )
        let discoverScan = { matchedCount: 0, newAlerts: [] }
        try {
          const d = await actions.discoverHot({ channel: 'all', limit: 80 }, exec)
          discoverScan = { matchedCount: d.radarNewCount || 0, newAlerts: [] }
        } catch { /* 外网不可用时保留本地扫描结果 */ }
        return {
          scannedLocal: localRecent.length,
          newMatches: localScan.matchedCount + discoverScan.matchedCount,
          ...watchRadar.getSummary(),
        }
      }
      throw new RangeError('_method 需为 list、add、remove、toggle、read 或 scan')
    },

    /** 每日 AI 早报：汇总本地订阅热点 + 全网热榜 + 热度异动 + 关注词命中，支持归档与推送 Webhook。 */
    async dailyBriefing({ date = '', refresh = false, push = false } = {}, exec) {
      const nowMs = Date.now()
      const todayKey = formatDateKey(nowMs)
      const wantDate = String(date || '').trim()
      let briefing = null
      if (wantDate && wantDate !== todayKey) {
        briefing = briefingStore.getByDate(wantDate)
        if (!briefing) throw new NotFoundError('未找到该日期的早报归档：' + wantDate)
      } else {
        briefing = !refresh ? briefingStore.getByDate(todayKey) : null
        if (!briefing) {
          const localHot = actions.hotArticles({ days: 3, limit: 15 })
          let discoverData = null
          try {
            discoverData = await actions.discoverHot({ channel: 'all', limit: 60, refresh: Boolean(refresh) }, exec)
          } catch { /* 外部源失败时仍基于本地生成早报 */ }
          const radarAlerts = watchRadar.listAlerts({ limit: 40 })
          briefing = buildDailyBriefing({ localHot, discoverData, radarAlerts, nowMs })
          briefingStore.save(briefing)
        }
      }
      let pushed = null
      if (push) {
        const urls = listWebhooks()
        if (!urls.length) throw new RangeError('尚未配置 Webhook，请先到「系统」页添加飞书/企微/钉钉或自定义 Webhook 地址')
        pushed = await notifyWebhooks(ctx, { webhooks: urls, payload: { event: 'daily_briefing', briefing }, fetchImpl })
      }
      return { briefing, history: briefingStore.history(), ...(pushed ? { pushed } : {}) }
    },

    /** 返回精选领域订阅包列表，并标注已订阅个数。 */
    packs() {
      const subs = store.listSubscriptions()
      const subscribedNames = new Set(subs.map((s) => String(s.nickname || '').trim().toLowerCase()))
      return {
        packs: SUBSCRIPTION_PACKS.map((p) => ({
          ...p,
          subscribedCount: p.accounts.filter((n) => subscribedNames.has(n.toLowerCase())).length,
        })),
      }
    },

    /** 安全精读精选公开热点源文章正文（白名单校验；若为微信文章则走微信解析）。 */
    async readPublicArticle(url, exec) {
      if (typeof url !== 'string' || !url.trim()) throw new RangeError('url 必填')
      let normalized = url.trim()
      try { normalized = new URL(normalized).href } catch { throw new RangeError('url 格式不正确') }
      if (/^https:\/\/mp\.weixin\.qq\.com\//.test(normalized)) {
        return actions.readArticle(normalized, exec)
      }
      return fetchPublicArticle(normalized, {
        fetchImpl,
        timeoutMs: Math.min(timeoutMs, 12000),
        signal: exec?.signal,
        hintCache: discoverCache.hintCache,
      })
    },

    /** 生成供 AI 直接研读的结构化简报（一次调用即可掌握多号近期动态）。 */
    aiDigest({ fakeid, category, keyword, days = 7, limit = 20 } = {}) {
      const lim = Math.max(1, Math.min(Number(limit) || 20, 60))
      const cutoff = days > 0 ? Math.floor(Date.now() / 1000) - Number(days) * 86400 : 0
      const { articles } = actions.localArticles({ fakeid, category, keyword, since: null, limit: 200 })
      const filtered = articles.filter((a) => !cutoff || !a.publishTime || a.publishTime >= cutoff).slice(0, lim)
      const subs = new Map(store.listSubscriptions().map((s) => [String(s.fakeid), s.nickname || s.fakeid]))
      const lines = [
        `# 微信公众号文章研读简报（共 ${filtered.length} 篇）`,
        '',
      ]
      filtered.forEach((a, idx) => {
        const account = subs.get(String(a.fakeid)) || a.author || a.fakeid
        const dateStr = a.publishTimeStr ? a.publishTimeStr.slice(0, 16).replace('T', ' ') : '未知时间'
        lines.push(`## ${idx + 1}. ${a.title || '（无标题）'}`)
        lines.push(`- 公众号：${account}${a.category ? `（${a.category}）` : ''} | 作者：${a.author || account} | 时间：${dateStr}`)
        lines.push(`- 链接：${a.link}`)
        if (a.digest) lines.push(`- 摘要：${a.digest}`)
        if (typeof store.getArticleByLink === 'function') {
          const full = store.getArticleByLink(a.link)
          if (full?.markdown) {
            const excerpt = full.markdown.replace(/\s+/g, ' ').trim().slice(0, 360)
            if (excerpt) lines.push(`- 正文节选：${excerpt}${full.markdown.length > 360 ? '…' : ''}`)
          }
        }
        lines.push('')
      })
      return { count: filtered.length, markdown: lines.join('\n') }
    },

    async poll(exec, { skipMp = false } = {}) {
      const wrRec = readWereadCookie()
      return pollSubscriptions(ctx, {
        store,
        auth,
        wx: {
          // pollSubscriptions 把 { credentials } 作为第二参传入，必须转发给 wxListArticles 否则会漏发 token/Cookie 触发 200003！
          listArticles: (args, wxCtx) => guard(() => wxListArticles(
            { ...args, credentials: args?.credentials ?? wxCtx?.credentials ?? credentials() },
            req(exec?.signal),
          )),
          listAlbumArticles: (args) => fetchAlbumArticles(args, req(exec?.signal)),
          ...(wrRec?.cookie
            ? {
                fetchWeReadLatest: ({ fakeid }) => fetchWeReadLatest(
                  { fakeid, wereadCookie: wrRec.cookie },
                  req(exec?.signal),
                ),
              }
            : {}),
          fetchArticle: (url) => guardArticle(() => fetchArticle(url, req(exec?.signal))),
          htmlToMarkdown,
        },
        limit: pollLimit,
        intervalMs: 3000,
        sleep: (ms) => new Promise((r) => setTimeout(r, exec?.signal?.aborted ? 0 : ms)),
        webhooks: listWebhooks(),
        resumeFakeids: pollState.pendingFakeids,
        skipMp,
        onProgress: (p) => { pollState.progress = { running: p.running !== false, ...p } },
        onNewArticles: async (items) => {
          await watchRadar.scanItems(
            items.map((it) => ({ title: it.title, digest: it.digest, url: it.link, sourceName: it.nickname })),
            { sourceKind: 'wechat', notify: pushRadarAlerts },
          )
        },
      })
    },
    rssStatus(fakeid) {
      const rssUrl = (fakeid, origin) => origin + '/api/plugins/wxmp/rss/' + encodeURIComponent(fakeid) + '.xml'
      const subs = store.listSubscriptions()
      return {
        pollIntervalMs, pollLimit, paused: pollState.paused, lastPollAt: pollState.lastPollAt,
        backoffUntil: pollState.backoffUntil, nextPollAt: pollState.nextPollAt,
        pendingCount: pollState.pendingFakeids.length, rotatedCount: pollState.rotatedCount,
        progress: { ...pollState.progress },
        subscriptions: subs.length,
        rssUrl: fakeid ? rssUrl(fakeid, '') : undefined,
        rssUrls: subs.map((s) => ({ fakeid: s.fakeid, nickname: s.nickname, url: '/api/plugins/wxmp/rss/' + encodeURIComponent(s.fakeid) + '.xml' })),
      }
    },
  }

  /* -------------------------------------------------------------- 定时轮询 */

  const BACKOFF_MINUTES = [30, 45, 60]
  const pollState = {
    paused: false,
    lastPollAt: null,
    lastPollAdded: 0,
    lastPollFailed: [],
    freqControlAt: null,
    backoffUntil: null,
    backoffLevel: 0,
    nextPollAt: null,
    pendingFakeids: [],
    rotatedCount: 0,
    progress: { running: false, done: 0, total: 0, currentFakeid: '', currentNickname: '', added: 0, rotatedCount: 0 },
    timerService: false,
  }
  let pollBusy = false

  const pollStatusPayload = () => ({
    pollIntervalMs,
    paused: pollState.paused,
    lastPollAt: pollState.lastPollAt,
    lastPollAdded: pollState.lastPollAdded,
    lastPollFailed: pollState.lastPollFailed,
    freqControlAt: pollState.freqControlAt,
    backoffUntil: pollState.backoffUntil,
    nextPollAt: pollState.nextPollAt,
    pendingCount: pollState.pendingFakeids.length,
    rotatedCount: pollState.rotatedCount,
    progress: { ...pollState.progress },
    accountsCount: auth.listAccounts().length,
    albumCount: store.listSubscriptions().filter((s) => isAlbumFakeid(s.fakeid)).length,
    wereadConfigured: wereadStatus().configured,
  })

  const pollOnce = async ({ manual = false, exec } = {}) => {
    if (pollBusy) return { added: 0, failed: [], skipped: true, reason: 'busy' }
    if (!manual && pollState.paused) return { added: 0, failed: [], skipped: true, reason: 'paused' }
    const now = Date.now()
    const inMpBackoff = Boolean(!manual && pollState.backoffUntil && now < pollState.backoffUntil)
    const hasAlbums = store.listSubscriptions().some((s) => isAlbumFakeid(s.fakeid))
    if (inMpBackoff && !hasAlbums) {
      return { added: 0, failed: [], skipped: true, reason: 'backoff', backoffUntil: pollState.backoffUntil }
    }
    pollBusy = true
    pollState.progress = { running: true, done: 0, total: 0, currentFakeid: '', currentNickname: '', added: 0, rotatedCount: 0 }
    try {
      const result = await actions.poll(exec, { skipMp: inMpBackoff })
      const doneAt = Date.now()
      pollState.lastPollAt = doneAt
      pollState.lastPollAdded = Number(result?.added) || 0
      if (!inMpBackoff) {
        pollState.lastPollFailed = Array.isArray(result?.failed) ? result.failed : []
        pollState.rotatedCount = Number(result?.rotatedCount) || 0
      }

      // 登录态前置失败（尚未开始拉取）时保留原有断点与冷却态，不丢失续传队列
      if (result?.loginExpired && result.polled === 0) {
        return result
      }

      // 仅在非 MP 退避期间更新 MP 断点与退避窗口，确保合集定时直采不会清掉 MP 退避状态
      if (!inMpBackoff) {
        pollState.pendingFakeids = Array.isArray(result?.pendingFakeids) ? result.pendingFakeids : []

        if (result?.freqControl) {
          pollState.freqControlAt = doneAt
          pollState.backoffLevel = Math.min(BACKOFF_MINUTES.length, (pollState.backoffLevel || 0) + 1)
          const waitMs = BACKOFF_MINUTES[pollState.backoffLevel - 1] * 60 * 1000
          pollState.backoffUntil = doneAt + waitMs
          pollState.nextPollAt = pollState.backoffUntil
        } else {
          pollState.backoffLevel = 0
          pollState.backoffUntil = null
          if (pollState.lastPollFailed.length === 0) pollState.freqControlAt = null
          pollState.nextPollAt = pollIntervalMs > 0 && !pollState.paused ? doneAt + pollIntervalMs : null
        }
      }
      return result
    } finally {
      pollBusy = false
      pollState.progress = { ...pollState.progress, running: false, currentFakeid: '', currentNickname: '' }
    }
  }

  const startPollTimer = () => {
    if (pollIntervalMs <= 0) return
    let dispose = null
    try {
      // DSH timer 服务（若提供）：setInterval(ms, fn) 风格
      const timer = readCtxProp(ctx, 'timer')
      const ctxSetInterval = timer ? null : readCtxProp(ctx, 'setInterval')
      if (timer && typeof timer.setInterval === 'function') {
        dispose = timer.setInterval(pollIntervalMs, () => pollOnce({ manual: false }))
        pollState.timerService = true
      } else if (typeof ctxSetInterval === 'function') {
        // Cordis ctx.setInterval：插件卸载时自动清理
        dispose = ctxSetInterval.call(ctx, pollIntervalMs, () => pollOnce({ manual: false }))
      }
    } catch (error) {
      ctx.logger?.warn?.('dsh-wxmp 定时轮询注册失败：' + (error?.message || error))
    }
    if (dispose) {
      pollState.nextPollAt = Date.now() + pollIntervalMs
      try { ctx.effect(() => () => { try { dispose() } catch { /* 忽略 */ } }) } catch { /* 测试 ctx 无 effect */ }
    } else {
      ctx.logger?.debug?.('dsh-wxmp 未找到 timer 服务，定时轮询未注册（手动同步仍可用）')
    }
  }
  startPollTimer()

  /* -------------------------------------------------------------- 工具 */

  const registeredToolNames = []

  function enrichWxmpError(err) {
    if (!err || typeof err !== 'object') return err
    if (err instanceof LoginExpiredError) {
      err.code = err.code || 'LOGIN_EXPIRED'
      err.retryable = false
      err.fixHint = err.fixHint || 'WeChat MP session expired or not logged in. Scan QR in the wxmp Workbench panel, or use login-free tools (wxmp_discover_hot, wxmp_subscribe_album, wxmp_daily_briefing).'
      err.suggestedNextTool = err.suggestedNextTool || 'wxmp_login_status'
    } else if (err instanceof FreqControlError) {
      err.code = err.code || 'FREQ_CONTROL'
      err.retryable = true
      err.fixHint = err.fixHint || 'WeChat rate limit hit; wait for cooldown or read cached local articles via wxmp_read_articles.'
      err.suggestedNextTool = err.suggestedNextTool || 'wxmp_read_articles'
    } else if (err instanceof CaptchaRequiredError) {
      err.code = err.code || 'CAPTCHA_REQUIRED'
      err.retryable = false
      err.fixHint = err.fixHint || 'WeChat requires manual verification in browser before fetching live content.'
    } else if (err instanceof InvalidFakeidError) {
      err.code = err.code || 'INVALID_FAKEID'
      err.retryable = false
      err.fixHint = err.fixHint || 'Search for a valid account fakeid with wxmp_search_accounts or inspect existing subscriptions via wxmp_list_subscriptions.'
      err.suggestedNextTool = err.suggestedNextTool || 'wxmp_search_accounts'
    } else if (err instanceof NotFoundError && !err.code) {
      err.code = 'NOT_FOUND'
      err.retryable = false
    } else if (err instanceof RangeError && !err.code) {
      err.code = 'INVALID_ARGUMENT'
      err.retryable = false
    }
    return err
  }

  function registerTool({ name, description, parameters, run }) {
    registeredToolNames.push(name)
    const dispose = ctx.tools.register({
      name,
      description,
      parameters,
      output: {
        schema: { type: 'string', description: '中文 Markdown 结果（≤48KB）' },
        render(_args, value) {
          return [{ type: 'text', text: String(value ?? '') }]
        },
      },
      async execute(args = {}, exec) {
        let value
        try {
          value = await run(args || {}, exec)
        } catch (error) {
          throw enrichWxmpError(error)
        }
        const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
        return text.length > MAX_OUTPUT_BYTES ? text.slice(0, MAX_OUTPUT_BYTES) + '\n…（已截断）' : text
      },
    })
    ctx.effect(() => dispose)
  }

  registerTool({
    name: 'wxmp_login_status',
    description: '查询微信公众号登录凭证状态（是否已登录、账号昵称、过期时间）。wxmp_discover_hot / wxmp_subscribe_album / wxmp_daily_briefing / wxmp_read_articles / wxmp_watch_radar / wxmp_trends 等工具免登录可用；搜索与同步普通公众号（wxmp_search_accounts / wxmp_list_articles / wxmp_sync）需先扫码登录。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    run: () => actions.loginStatus(),
  })
  registerTool({
    name: 'wxmp_search_accounts',
    description: '按名称搜索微信公众号，返回 fakeid（后续列表/订阅使用）、昵称、微信号、头像。需已扫码登录。',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string', minLength: 1, maxLength: 64, description: '公众号名称关键词（必填）' } },
      required: ['query'],
      additionalProperties: false,
    },
    run: (a, exec) => actions.search(a.query, exec),
  })

  registerTool({
    name: 'wxmp_list_articles',
    description: '获取指定公众号已发布的文章列表（标题/链接/摘要/时间），支持分页与号内关键词搜索。需已扫码登录。',
    parameters: {
      type: 'object',
      properties: {
        fakeid: { type: 'string', description: '公众号 fakeid（必填，来自 wxmp_search_accounts）' },
        begin: { type: 'integer', minimum: 0, default: 0, description: '偏移量' },
        count: { type: 'integer', minimum: 1, maximum: 100, default: 10, description: '条数（≤100）' },
        keyword: { type: 'string', maxLength: 64, description: '号内搜索关键词（可选）' },
      },
      required: ['fakeid'],
      additionalProperties: false,
    },
    run: (a, exec) => actions.articles(a, exec),
  })

  registerTool({
    name: 'wxmp_read_article',
    description: '抓取微信公众号文章正文（mp.weixin.qq.com 链接），返回标题、作者、发布时间、Markdown 正文与图片列表。无需登录。',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', description: '文章链接（https://mp.weixin.qq.com/s/...）' } },
      required: ['url'],
      additionalProperties: false,
    },
    run: (a, exec) => actions.readArticle(a.url, exec),
  })

  registerTool({
    name: 'wxmp_subscribe',
    description: '订阅公众号（入库，供 wxmp_sync 增量拉取）。需先 wxmp_search_accounts 拿 fakeid。',
    parameters: {
      type: 'object',
      properties: {
        fakeid: { type: 'string', description: '必填' },
        nickname: { type: 'string', description: '公众号名称' },
        alias: { type: 'string', description: '微信号' },
        headImg: { type: 'string', description: '头像 URL' },
        category: { type: 'string', maxLength: 64, description: '订阅分类（可选，默认空）' },
      },
      required: ['fakeid'],
      additionalProperties: false,
    },
    run: (a) => actions.subscribe(a),
  })

  registerTool({
    name: 'wxmp_unsubscribe',
    description: '取消订阅公众号。',
    parameters: {
      type: 'object',
      properties: { fakeid: { type: 'string' } },
      required: ['fakeid'],
      additionalProperties: false,
    },
    run: (a) => actions.unsubscribe(a.fakeid),
  })

  registerTool({
    name: 'wxmp_list_subscriptions',
    description: '列出当前已订阅的所有公众号（含 fakeid、昵称、分类、文章数、上次同步时间与 RSS 链接）。支持按分类过滤。',
    parameters: {
      type: 'object',
      properties: {
        category: { type: 'string', maxLength: 64, description: '只看某个分类（可选）' },
      },
      additionalProperties: false,
    },
    run: (a) => {
      const r = actions.subscriptions({ category: a.category ?? '' })
      return {
        ...r,
        allRssPath: '/api/plugins/wxmp/rss/all.xml',
        list: r.list.map((s) => ({
          ...s,
          rssPath: '/api/plugins/wxmp/rss/' + encodeURIComponent(s.fakeid) + '.xml',
        })),
      }
    },
  })

  registerTool({
    name: 'wxmp_local_articles',
    description: '读取本地已入库的文章（订阅同步过的），支持 since 时间游标增量与按公众号/分类/关键词过滤，返回 next_since 供下次增量。',
    parameters: {
      type: 'object',
      properties: {
        fakeid: { type: 'string', description: '只看某个公众号（可选）' },
        category: { type: 'string', maxLength: 64, description: '只看某个订阅分类下的公众号（可选）' },
        keyword: { type: 'string', maxLength: 64, description: '按标题/摘要/作者关键词过滤（可选）' },
        since: { type: 'integer', minimum: 0, default: 0, description: 'Unix 秒，返回 publish_time < since 的文章' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      },
      additionalProperties: false,
    },
    run: (a) => actions.localArticles(a),
  })

  registerTool({
    name: 'wxmp_sync',
    description: '手动同步：遍历所有订阅，从微信拉最新文章入库（限频保护，订阅多时较慢）。返回新增条数。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    run: (_a, exec) => actions.sync(exec),
  })

  registerTool({
    name: 'wxmp_poll',
    description: '手动触发一轮订阅增量轮询（同定时任务，带防重入锁、200013 智能退避与断点续传），返回新增条数与失败列表。需已扫码登录。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    run: async (_a, exec) => pollOnce({ manual: true, exec }),
  })

  registerTool({
    name: 'wxmp_get_rss_url',
    description: '返回 RSS 订阅链接（/api/plugins/wxmp/rss/{fakeid}.xml）与轮询状态（间隔、暂停、最近轮询时间）。传 fakeid 返回该号链接，不传返回全部订阅链接。',
    parameters: {
      type: 'object',
      properties: { fakeid: { type: 'string', description: '公众号 fakeid（可选）' } },
      additionalProperties: false,
    },
    run: (a) => {
      const subs = store.listSubscriptions()
      const rssPath = (fakeid) => '/api/plugins/wxmp/rss/' + encodeURIComponent(fakeid) + '.xml'
      const status = { pollIntervalMs, paused: pollState.paused, lastPollAt: pollState.lastPollAt, timerRegistered: pollState.timerService }
      if (a.fakeid) {
        const sub = subs.find((s) => String(s.fakeid) === String(a.fakeid))
        if (!sub) throw new NotFoundError('未订阅该公众号：' + a.fakeid)
        return { ...status, fakeid: sub.fakeid, nickname: sub.nickname, rssPath: rssPath(sub.fakeid) }
      }
      return { ...status, allRssPath: '/api/plugins/wxmp/rss/all.xml', subscriptions: subs.map((s) => ({ fakeid: s.fakeid, nickname: s.nickname, rssPath: rssPath(s.fakeid), lastPoll: s.lastPoll })) }
    },
  })

  registerTool({
    name: 'wxmp_fetch_history',
    description: '深度拉取已订阅公众号的更多历史文章并补全正文入库（自动从当前库内篇数向后翻页）。需已扫码登录。',
    parameters: {
      type: 'object',
      properties: {
        fakeid: { type: 'string', description: '公众号 fakeid（必填）' },
        count: { type: 'integer', minimum: 1, maximum: 50, default: 10, description: '本次拉取篇数（1-50，默认 10）' },
        begin: { type: 'integer', minimum: 0, description: '起始偏移量（可选，缺省自动接着本地已有篇数往后拉）' },
      },
      required: ['fakeid'],
      additionalProperties: false,
    },
    run: (a, exec) => actions.fetchHistory(a, exec),
  })

  registerTool({
    name: 'wxmp_hot_articles',
    description: '自动分析筛选热门微信公众号文章与高频热点话题：综合跨号热点共振（多号同议）、微信头条位（idx=1）、内容深度与时效衰减透明打分（0-100），支持同题去重聚合与一键生成 AI 热点研报。',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 0, maximum: 365, default: 7, description: '时间窗口天数（1/3/7/30，0 表示全部）' },
        category: { type: 'string', maxLength: 64, description: '只看某个分类（可选）' },
        fakeid: { type: 'string', description: '只看某个公众号（可选）' },
        topic: { type: 'string', maxLength: 64, description: '按热点话题关键词筛选（可选）' },
        onlyHeadline: { type: 'boolean', default: false, description: '是否仅看头条文章（idx=1）' },
        onlyCrossAccount: { type: 'boolean', default: false, description: '是否仅看多个公众号共同报道的跨号热点' },
        onlyDeep: { type: 'boolean', default: false, description: '是否仅看深度长文（正文 >= 1500 字）' },
        dedupe: { type: 'boolean', default: true, description: '是否自动折叠同题重复报道（默认 true）' },
        limit: { type: 'integer', minimum: 1, maximum: 60, default: 20, description: '最多返回篇数' },
      },
      additionalProperties: false,
    },
    run: (a) => {
      const r = actions.hotArticles({ ...a, limit: Math.min(Number(a.limit) || 20, 30) })
      // 工具输出紧凑字段投影，避免 limit 较大时 JSON 超过 48KB 被截断
      return {
        windowDays: r.windowDays,
        totalScanned: r.totalScanned,
        accountCount: r.accountCount,
        clusteredCount: r.clusteredCount,
        topics: r.topics,
        articles: r.articles.map((x) => ({
          rank: x.rank,
          hotScore: x.hotScore,
          title: x.title,
          nickname: x.nickname,
          link: x.link,
          publishTimeStr: x.publishTimeStr,
          reasons: x.reasons,
          relatedCount: x.relatedCount,
          digest: x.digest ? String(x.digest).slice(0, 120) : '',
        })),
        aiBriefing: r.aiBriefing,
      }
    },
  })

  registerTool({
    name: 'wxmp_discover_hot',
    description: '实时拉取全网科技/AI/开发者/商业深度公开热榜与跨平台热点话题雷达（36氪/量子位/虎嗅/爱范儿/少数派/稀土掘金/CSDN/知乎/澎湃/IT之家/微信读书），免登录且不受微信 200013 频控影响。返回跨平台热点话题、精选榜单与 AI 研报。',
    parameters: {
      type: 'object',
      properties: {
        channel: { type: 'string', enum: ['ai_tech', 'dev', 'business', 'all'], default: 'ai_tech', description: '频道：ai_tech（AI与科技）/ dev（开发者）/ business（商业与深度）/ all（全部来源）' },
        source: { type: 'string', maxLength: 32, description: '只看单个数据源 ID（如 36kr/qbitai/huxiu/ifanr/sspai/juejin/zhihu/thepaper/ithome/weread/csdn）' },
        topic: { type: 'string', maxLength: 64, description: '按跨平台热点话题过滤（可选）' },
        keyword: { type: 'string', maxLength: 64, description: '按标题或摘要关键词过滤（可选）' },
        limit: { type: 'integer', minimum: 1, maximum: 30, default: 25, description: '最多返回条数（1–30）' },
        refresh: { type: 'boolean', default: false, description: '是否强制忽略 5 分钟缓存重新拉取' },
      },
      additionalProperties: false,
    },
    run: async (a, exec) => {
      const r = await actions.discoverHot({ ...a, limit: Math.min(Number(a.limit) || 25, 30) }, exec)
      return {
        channel: r.channel,
        source: r.source,
        loadedSources: r.loadedSources.map((s) => ({ id: s.id, name: s.name, count: s.count })),
        failedSources: r.failedSources,
        totalScanned: r.totalScanned,
        topics: r.topics,
        articles: r.articles.map((x) => ({
          rank: x.rank,
          discoverScore: x.discoverScore,
          sourceName: x.sourceName,
          sourceRank: x.sourceRank,
          title: x.title,
          url: x.url,
          hotValue: x.hotValue,
          reasons: x.reasons,
          digest: x.digest ? String(x.digest).slice(0, 120) : '',
        })),
        aiBriefing: r.aiBriefing,
        trendSummary: r.trendSummary,
        fetchedAt: r.fetchedAt,
      }
    },
  })

  registerTool({
    name: 'wxmp_watch_radar',
    description: '管理关注词雷达（list 查看规则与未读命中 / add 添加关注词 / remove 删除 / read 标记已读 / scan 立即扫描本地订阅与全网热榜）。支持自动推送 Webhook 提醒。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'remove', 'read', 'scan'], default: 'list' },
        keyword: { type: 'string', maxLength: 48, description: '关注词/话题（add/remove 时必填，如 DeepSeek / 具身智能）' },
        id: { type: 'string', description: '规则或提醒 ID（remove/read 可选，read 传 all 表示全部已读）' },
        notifyWebhook: { type: 'boolean', default: true, description: '命中时是否同步推送到已配置 Webhook' },
      },
      additionalProperties: false,
    },
    run: (a, exec) => actions.radar({ method: a.action || 'list', keyword: a.keyword, id: a.id, notifyWebhook: a.notifyWebhook !== false }, exec),
  })

  registerTool({
    name: 'wxmp_daily_briefing',
    description: '生成或获取今日《每日 AI 热点早报》（综合本地订阅精选 + 全网热点 + 新上榜/飙升异动 + 关注词命中），返回结构化统计、Markdown 早报与 AI 分析提示词。',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: '查询指定历史日期 YYYY-MM-DD（可选，默认今日）' },
        refresh: { type: 'boolean', default: false, description: '是否重新拉取最新数据生成今日早报' },
        push: { type: 'boolean', default: false, description: '是否将今日早报推送到已配置的 Webhook' },
      },
      additionalProperties: false,
    },
    run: async (a, exec) => {
      const r = await actions.dailyBriefing({ date: a.date, refresh: Boolean(a.refresh), push: Boolean(a.push) }, exec)
      return {
        date: r.briefing.date,
        generatedAt: r.briefing.generatedAt,
        stats: r.briefing.stats,
        markdown: r.briefing.markdown,
        ...(r.pushed ? { pushed: r.pushed } : {}),
        history: r.history,
      }
    },
  })

  registerTool({
    name: 'wxmp_ai_digest',
    description: '一键生成本地公众号文章的结构化 Markdown 研读简报（含标题、公众号、时间、摘要与正文节选），适合快速总结近期动态或专题分析。',
    parameters: {
      type: 'object',
      properties: {
        fakeid: { type: 'string', description: '只看某公众号（可选）' },
        category: { type: 'string', description: '只看某分类（可选）' },
        keyword: { type: 'string', description: '关键词过滤（可选）' },
        days: { type: 'integer', minimum: 0, maximum: 365, default: 7, description: '最近 N 天（0 为不限）' },
        limit: { type: 'integer', minimum: 1, maximum: 60, default: 20, description: '最多包含篇数（1-60）' },
      },
      additionalProperties: false,
    },
    run: (a) => actions.aiDigest(a),
  })

  registerTool({
    name: 'wxmp_subscribe_album',
    description: '免登录、免 200013 频控订阅微信公众号合集：粘贴任意微信文章链接（mp.weixin.qq.com/s/...）或合集链接（mp.weixin.qq.com/mp/appmsgalbum?...），自动识别合集并立即拉取最新真实公众号文章入库。',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '微信公众号文章链接或合集链接（与 biz+albumId 二选一）' },
        biz: { type: 'string', description: '公众号 __biz（可选，直接指定合集时必填）' },
        albumId: { type: 'string', description: '数字 album_id（可选，直接指定合集时必填）' },
        nickname: { type: 'string', description: '公众号名称（可选）' },
        albumTitle: { type: 'string', description: '合集标题（可选）' },
        category: { type: 'string', maxLength: 64, description: '订阅分类（可选）' },
        count: { type: 'integer', minimum: 1, maximum: 20, default: 10, description: '首次立即拉取篇数（1-20，默认 10）' },
      },
      additionalProperties: false,
    },
    run: (a, exec) => actions.subscribeAlbum({
      url: a.url || '',
      biz: a.biz || '',
      albumId: a.albumId || '',
      nickname: a.nickname || '',
      albumTitle: a.albumTitle || '',
      category: a.category || '',
      fetchNow: true,
      count: a.count || 10,
    }, exec),
  })

  registerTool({
    name: 'wxmp_account_info',
    description: '获取指定公众号的主体认证信息（认证主体名称、认证类型、原创文章总数）。需已扫码登录。',
    parameters: {
      type: 'object',
      properties: { fakeid: { type: 'string', description: '公众号 fakeid（必填）' } },
      required: ['fakeid'],
      additionalProperties: false,
    },
    run: (a, exec) => actions.accountInfo(a.fakeid, exec),
  })

  registerTool({
    name: 'wxmp_blacklist',
    description: '管理公众号黑名单（list 查看 / add 加入 / remove 移出）；黑名单中的公众号在定时轮询时会自动跳过。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'remove'], default: 'list' },
        fakeid: { type: 'string', description: '公众号 fakeid（add/remove 时必填）' },
        nickname: { type: 'string', description: '公众号名称（可选）' },
        note: { type: 'string', description: '备注原因（可选）' },
      },
      additionalProperties: false,
    },
    run: (a) => actions.blacklist({ method: a.action || 'list', fakeid: a.fakeid, nickname: a.nickname, note: a.note }),
  })

  registerTool({
    name: 'wxmp_export_account',
    description: '导出整个公众号的本地文章为 md/html/json/xlsx/docx/epub/pdf（纯读本地库，不触发微信抓取；docx/epub/pdf 会现抓微信图片内嵌）。返回导出信息与下载链接。',
    parameters: {
      type: 'object',
      properties: {
        fakeid: { type: 'string', description: '公众号 fakeid（必填）' },
        format: { type: 'string', enum: ['md', 'html', 'json', 'xlsx', 'docx', 'epub', 'pdf'], description: '导出格式（必填）' },
        range: { description: '范围：all | days:N | {since,until}（Unix 秒，since 下界）| incremental。默认 all' },
      },
      required: ['fakeid', 'format'],
      additionalProperties: false,
    },
    run: async (a) => actions.exportAccount(a),
  })

  // 导出：调 exportAccount，结果缓存在内存（token → Buffer），供下载路由取出。
  const exportCache = new Map() // token -> { buf, contentType, filename, expires }
  const EXPORT_CACHE_MS = 10 * 60 * 1000
  actions.exportAccount = async (a) => {
    const range = a.range == null ? "all" : a.range
    const r = await exportAccount(store, a.fakeid, a.format, { range, timeoutMs: 20000, fetchImpl })
    if (!r || !r.ok) return { ok: false, error: (r && r.reason) || "导出失败" }
    const token = String(Date.now()) + "-" + Math.random().toString(36).slice(2, 10)
    const sub = store.listSubscriptions().find((s) => String(s.fakeid) === String(a.fakeid))
    const nickname = (sub && sub.nickname) || r.nickname || a.fakeid
    const filename = encodeURIComponent(nickname) + "-" + a.format + "." + (r.ext || a.format)
    exportCache.set(token, { buf: r.buf, contentType: r.contentType, filename, expires: Date.now() + EXPORT_CACHE_MS })
    if (exportCache.size > 8) {
      const now = Date.now()
      for (const [k, v] of exportCache) if (v.expires < now) exportCache.delete(k)
    }
    return {
      ok: true, format: r.format, fakeid: r.fakeid, nickname: r.nickname, count: r.count, truncated: r.truncated,
      nextSince: r.nextSince, bytes: r.buf.length, contentType: r.contentType, filename,
      downloadPath: '/api/plugins/wxmp/export/' + encodeURIComponent(a.fakeid) + '.' + a.format + '?token=' + token,
    }
  }

  /* -------------------------------------------------------------- 路由 */

  const registerRoutes = (ctx) => {
    const web = readCtxProp(ctx, 'webServer')
    if (!web || typeof web.register !== 'function') {
      throw new Error('dsh-wxmp 路由需要 webServer 服务：webServer.register 不可用')
    }
    const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

    const handle = async (path, request, fn) => {
      const url = new URL(request.url)
      if (request.method !== 'GET' && request.method !== 'HEAD') return json({ ok: false, error: '只支持 GET' }, 405)
      try {
        return json({ ok: true, ...(await fn(url.searchParams, request)) })
      } catch (error) {
        if (error instanceof RangeError) return json({ ok: false, error: error.message }, 400)
        if (error instanceof NotFoundError) return json({ ok: false, error: error.message }, 404)
        if (error instanceof LoginExpiredError) return json({ ok: false, error: error.message, loginExpired: true, code: 'login_expired' }, 401)
        if (error instanceof FreqControlError) {
          pollState.freqControlAt = Date.now()
          return json({ ok: false, error: error.message, code: 'freq_control', freqControl: true }, 429)
        }
        if (error instanceof CaptchaRequiredError) {
          return json({ ok: false, error: error.message, code: 'captcha_required', verifyUrl: error.verifyUrl || '' }, 429)
        }
        if (error instanceof ArticleUnavailableError) {
          return json({ ok: false, error: error.message, code: 'unavailable', reason: error.reason }, 410)
        }
        return json({ ok: false, error: error?.message || String(error) }, 502)
      }
    }

    const route = (path, fn) => {
      const dispose = web.register({
        kind: 'exact',
        path,
        resource: (request) => handle(path, request, fn),
      })
      ctx.effect(() => dispose)
    }

    route('/api/plugins/wxmp/login/status', async (q) => {
      const sessionId = q.get('sessionId') || undefined
      return actions.loginStatus(sessionId)
    })
    route('/api/plugins/wxmp/login/start', async (q) => {
      if ((q.get('_method') || 'post').toLowerCase() !== 'post') throw new RangeError('只支持 _method=post')
      return auth.startLogin()
    })
    route('/api/plugins/wxmp/login/logout', async (q) => {
      auth.logout(q.get('id') || undefined)
      return auth.summary()
    })
    route('/api/plugins/wxmp/login/accounts', async (q) => actions.accounts({
      method: q.get('_method') || 'list',
      id: q.get('id') || '',
    }))
    route('/api/plugins/wxmp/login/manual', async (q) => {
      if ((q.get('_method') || 'post').toLowerCase() !== 'post') throw new RangeError('只支持 _method=post')
      return auth.manualLogin({
        token: q.get('token') || '',
        cookie: q.get('cookie') || '',
        nickname: q.get('nickname') || '',
        fakeid: q.get('fakeid') || '',
      })
    })

    // 二维码：透传微信 PNG（带微信种下的 cookie），浏览器 <img> 直连。
    const disposeQrcode = web.register({
      kind: 'exact',
      path: '/api/plugins/wxmp/login/qrcode',
      resource: async (request) => {
        const sessionId = new URL(request.url).searchParams.get('sessionId') || ''
        try {
          const { body, contentType } = await auth.qrcode(sessionId)
          // body 是原始二进制（ArrayBuffer），构造 Response 会做 UTF-8 重编码损坏图片，必须走 Uint8Array 视图。
          return new Response(body instanceof ArrayBuffer ? new Uint8Array(body) : body, { headers: { 'content-type': contentType || 'image/png', 'cache-control': 'no-store' } })
        } catch (error) {
          return json({ ok: false, error: error?.message || String(error) }, 502)
        }
      },
    })
    ctx.effect(() => disposeQrcode)

    route('/api/plugins/wxmp/search', async (q) => {
      const query = q.get('query') || ''
      if (query.length < 1) throw new RangeError('query 必填')
      return actions.search(query)
    })
    //   GET /subscriptions               → 订阅列表（带 category 与 categories 汇总）
    //   GET /subscriptions?category=…    → 按分类过滤（分类为空时不过滤）
    //   GET /subscriptions?_method=set_category&fakeid=&category=  → 改分类（未订阅 404）
    //   GET /subscriptions?_method=opml|csv → 导出全部订阅为 OPML 2.0 或 CSV
    const disposeSubs = web.register({
      kind: 'exact',
      path: '/api/plugins/wxmp/subscriptions',
      resource: async (request) => {
        const url = new URL(request.url)
        if (request.method !== 'GET' && request.method !== 'HEAD') return json({ ok: false, error: '只支持 GET' }, 405)
        const q = url.searchParams
        const method = (q.get('_method') || '').toLowerCase()
        if (method === 'opml') {
          const { list } = actions.subscriptions({})
          const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
          const outlines = list.filter((s) => s.fakeid !== '__clipped__').map((s) => {
            const name = esc(s.nickname || s.fakeid)
            const xmlUrl = esc(`${url.origin}/api/plugins/wxmp/rss/${encodeURIComponent(s.fakeid)}.xml`)
            return `      <outline type="rss" text="${name}" title="${name}" xmlUrl="${xmlUrl}" htmlUrl="https://mp.weixin.qq.com" category="${esc(s.category || '')}"/>`
          }).join('\n')
          const opml = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>WeChat MP Subscriptions (dsh-wxmp)</title>\n    <dateCreated>${new Date().toUTCString()}</dateCreated>\n  </head>\n  <body>\n    <outline text="微信公众号" title="微信公众号">\n${outlines}\n    </outline>\n  </body>\n</opml>\n`
          return new Response(opml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'content-disposition': 'attachment; filename="wxmp-subscriptions.opml"', 'cache-control': 'no-store' } })
        }
        if (method === 'csv') {
          const { list } = actions.subscriptions({})
          const escCsv = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`
          const rows = ['\ufeff公众号名称,FakeID,分类,文章数,RSS链接']
          for (const s of list.filter((x) => x.fakeid !== '__clipped__')) {
            const rssUrl = `${url.origin}/api/plugins/wxmp/rss/${encodeURIComponent(s.fakeid)}.xml`
            rows.push([s.nickname || s.fakeid, s.fakeid, s.category || '', s.articleCount || 0, rssUrl].map(escCsv).join(','))
          }
          return new Response(rows.join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="wxmp-subscriptions.csv"', 'cache-control': 'no-store' } })
        }
        return handle('/api/plugins/wxmp/subscriptions', request, async () => {
          if (!method) return actions.subscriptions({ category: q.get('category') ?? '' })
          if (method === 'set_category') return actions.setCategory(q.get('fakeid'), q.get('category') ?? '')
          throw new RangeError('_method 需为 set_category、opml、csv，或不传 _method 直接列表')
        })
      },
    })
    ctx.effect(() => disposeSubs)
    //   GET /webhooks?_method=            → list / add / remove（url=），运行期维护 webhook 列表
    route('/api/plugins/wxmp/webhooks', async (q) => actions.webhooks({
      method: q.get('_method') || 'list',
      url: q.get('url') || undefined,
    }))
    route('/api/plugins/wxmp/subscribe', async (q) => {
      const method = (q.get('_method') || '').toLowerCase()
      if (method === 'delete') return actions.unsubscribe(q.get('fakeid'))
      if (method === 'post') {
        return actions.subscribe({
          fakeid: q.get('fakeid'),
          nickname: q.get('nickname') || '',
          alias: q.get('alias') || '',
          headImg: q.get('headImg') || '',
          category: q.get('category') || '',
        })
      }
      throw new RangeError('_method 需为 post 或 delete')
    })
    route('/api/plugins/wxmp/articles', async (q) => actions.localArticles({
      fakeid: q.get('fakeid') || undefined,
      category: q.get('category') || undefined,
      keyword: q.get('keyword') || undefined,
      // since 缺省是 null 而不是 0：0 会被当成 publish_time < 0 的游标，整页文章全被过滤掉。
      since: q.get('since') ? Number(q.get('since')) : null,
      limit: Number(q.get('limit')) || 50,
    }))
    route('/api/plugins/wxmp/hot', async (q) => {
      const rawDays = (q.get('days') || '').trim()
      return actions.hotArticles({
        days: rawDays !== '' ? Number(rawDays) : 7,
        category: q.get('category') || '',
        fakeid: q.get('fakeid') || '',
        topic: q.get('topic') || '',
        onlyHeadline: q.get('onlyHeadline') === '1' || q.get('onlyHeadline') === 'true',
        onlyCrossAccount: q.get('onlyCrossAccount') === '1' || q.get('onlyCrossAccount') === 'true',
        onlyDeep: q.get('onlyDeep') === '1' || q.get('onlyDeep') === 'true',
        dedupe: q.get('dedupe') !== '0' && q.get('dedupe') !== 'false',
        limit: q.get('limit') ? Number(q.get('limit')) : 30,
      })
    })
    route('/api/plugins/wxmp/hot/discover', async (q, request) => actions.discoverHot({
      channel: q.get('channel') || 'ai_tech',
      source: q.get('source') || '',
      topic: q.get('topic') || '',
      keyword: q.get('keyword') || '',
      limit: q.get('limit') ? Number(q.get('limit')) : 40,
      refresh: q.get('refresh') === '1' || q.get('refresh') === 'true',
    }, { signal: request?.signal }))
    route('/api/plugins/wxmp/hot/read', async (q, request) => {
      const url = q.get('url') || ''
      const article = await actions.readPublicArticle(url, { signal: request?.signal })
      return { article }
    })
    route('/api/plugins/wxmp/radar', async (q, request) => actions.radar({
      method: q.get('_method') || 'list',
      keyword: q.get('keyword') || '',
      id: q.get('id') || '',
      notifyWebhook: q.get('notifyWebhook') !== '0' && q.get('notifyWebhook') !== 'false',
      enabled: q.get('enabled') !== '0' && q.get('enabled') !== 'false',
    }, { signal: request?.signal }))
    route('/api/plugins/wxmp/briefing', async (q, request) => actions.dailyBriefing({
      date: q.get('date') || '',
      refresh: q.get('refresh') === '1' || q.get('refresh') === 'true',
      push: q.get('push') === '1' || q.get('push') === 'true',
    }, { signal: request?.signal }))
    route('/api/plugins/wxmp/packs', async () => actions.packs())
    route('/api/plugins/wxmp/album/discover', async (q, request) => actions.discoverAlbumsFromUrl(
      q.get('url') || '',
      { signal: request?.signal },
    ))
    route('/api/plugins/wxmp/album/subscribe', async (q, request) => {
      if ((q.get('_method') || 'post').toLowerCase() !== 'post') throw new RangeError('只支持 _method=post')
      return actions.subscribeAlbum({
        biz: q.get('biz') || '',
        albumId: q.get('albumId') || '',
        url: q.get('url') || '',
        nickname: q.get('nickname') || '',
        albumTitle: q.get('albumTitle') || '',
        category: q.get('category') || '',
        fetchNow: q.get('fetchNow') !== '0' && q.get('fetchNow') !== 'false',
        count: q.get('count') ? Number(q.get('count')) : 10,
      }, { signal: request?.signal })
    })
    route('/api/plugins/wxmp/weread/cookie', async (q, request) => actions.wereadCookie({
      method: q.get('_method') || 'status',
      cookie: request?.headers?.get?.('x-weread-cookie') || q.get('cookie') || '',
    }))
    //   GET /article?link=…             → 优先读本地已存正文（refresh=1 强制现抓）；现抓成功后若该文已在库中则自动回填正文。
    //   GET /article?_method=clip&link=… → 抓取任意微信文章并剪藏入本地库。
    //   GET /article?id=N                → 读本地库单篇（仅 sqlite 后端有该 id）
    route('/api/plugins/wxmp/article', async (q) => {
      const link = q.get('link') || ''
      const method = (q.get('_method') || '').toLowerCase()
      if (method === 'clip') {
        if (!/^https:\/\/mp\.weixin\.qq\.com\//.test(link)) throw new RangeError('link 需为 mp.weixin.qq.com 文章链接')
        return actions.clipArticle(link)
      }
      if (link) {
        if (!/^https:\/\/mp\.weixin\.qq\.com\//.test(link)) throw new RangeError('link 需为 mp.weixin.qq.com 文章链接')
        const refresh = q.get('refresh') === '1'
        const local = typeof store.getArticleByLink === 'function' ? store.getArticleByLink(link) : null
        if (!refresh && local && local.markdown && local.markdown.trim()) {
          return { article: { ...local, link, sourceUrl: link, cached: true, inLibrary: true } }
        }
        const article = await actions.readArticle(link)
        // 若该链接已在本地库中但此前缺正文（例如仅做过列表同步），顺手回填正文入库，后续阅读与整号导出即可秒出。
        let inLibrary = Boolean(local)
        if (local) {
          const allRows = store.listArticles(undefined, { since: null, limit: 2000 }).articles || []
          const hit = allRows.find((r) => r.link === link)
          if (hit?.fakeid) {
            store.saveArticles(hit.fakeid, [{
              title: article.title || hit.title,
              link,
              author: article.author || hit.author,
              content: article.contentHtml || article.markdown || '',
              publishTime: article.publishTime || hit.publishTime,
            }])
          }
        }
        return { article: { ...article, link, sourceUrl: link, cached: false, inLibrary } }
      }
      const id = Number(q.get('id'))
      if (!Number.isInteger(id) || id <= 0) throw new RangeError('需要 link 或正整数 id')
      const article = store.getArticle(id)
      if (!article) throw new NotFoundError('文章不存在')
      return { article }
    })
    route('/api/plugins/wxmp/history', async (q) => {
      if ((q.get('_method') || 'post').toLowerCase() !== 'post') throw new RangeError('只支持 _method=post')
      return actions.fetchHistory({
        fakeid: q.get('fakeid') || '',
        count: q.get('count') ? Number(q.get('count')) : 10,
        begin: q.get('begin') ? Number(q.get('begin')) : undefined,
        fetchContent: q.get('fetchContent') !== '0',
      })
    })
    route('/api/plugins/wxmp/online/articles', async (q) => actions.articles({
      fakeid: q.get('fakeid') || '',
      begin: q.get('begin') ? Number(q.get('begin')) : 0,
      count: q.get('count') ? Number(q.get('count')) : 10,
      keyword: q.get('keyword') || '',
      beginMsgid: q.get('beginMsgid') || '',
      beginItemidx: q.get('beginItemidx') || '',
    }))
    route('/api/plugins/wxmp/account/info', async (q) => actions.accountInfo(q.get('fakeid') || ''))
    route('/api/plugins/wxmp/blacklist', async (q) => actions.blacklist({
      method: q.get('_method') || 'list',
      fakeid: q.get('fakeid') || undefined,
      nickname: q.get('nickname') || undefined,
      reason: q.get('reason') || undefined,
      note: q.get('note') || undefined,
    }))
    route('/api/plugins/wxmp/stats', async () => actions.stats())
    route('/api/plugins/wxmp/feed/articles.json', async (q, request) => {
      const origin = new URL(request.url).origin
      return actions.feedArticles({
        since: q.get('since') ? Number(q.get('since')) : 0,
        fakeid: q.get('fakeid') || undefined,
        limit: q.get('limit') ? Number(q.get('limit')) : 50,
        origin,
      })
    })

    // 单篇 Markdown 下载（带 YAML frontmatter，支持 ?id=N 或 ?link=...，方便 Obsidian / Logseq 直接导入）。
    const disposeFeedMd = web.register({
      kind: 'exact',
      path: '/api/plugins/wxmp/feed/article.md',
      resource: async (request) => {
        const url = new URL(request.url)
        if (request.method !== 'GET' && request.method !== 'HEAD') return json({ ok: false, error: '只支持 GET' }, 405)
        try {
          const id = Number(url.searchParams.get('id'))
          const link = url.searchParams.get('link') || ''
          let article = null
          if (Number.isInteger(id) && id > 0) article = store.getArticle(id)
          else if (link) {
            article = typeof store.getArticleByLink === 'function' ? store.getArticleByLink(link) : null
            if ((!article || !article.markdown || !article.markdown.trim()) && /^https:\/\/mp\.weixin\.qq\.com\//.test(link)) {
              const live = await actions.readArticle(link)
              if (article && article.fakeid) {
                try {
                  store.saveArticles(article.fakeid, [{
                    title: live.title || article.title,
                    link,
                    author: live.author || article.author,
                    content: live.contentHtml || live.markdown || '',
                    publishTime: live.publishTime || article.publishTime,
                  }])
                } catch { /* 忽略回填失败 */ }
              }
              article = { ...(article || {}), ...live, link, sourceUrl: link, markdown: live.markdown || '' }
            }
          }
          if (!article) return json({ ok: false, error: '文章不存在' }, 404)
          if (!article.markdown || !article.markdown.trim()) {
            return json({ ok: false, error: '文章正文尚未抓取，请先打开阅读或同步' }, 422)
          }
          const sub = article.fakeid ? store.listSubscriptions().find((s) => String(s.fakeid) === String(article.fakeid)) : null
          const nickname = (sub && sub.nickname) || article.author || ''
          const pt = Number(article.publishTime) || 0
          const dateStr = article.publishTimeStr ? String(article.publishTimeStr).slice(0, 16).replace('T', ' ') : ''
          const safeTitle = String(article.title || 'wechat-article').replace(/[\r\n]+/g, ' ').trim()
          const yq = (v) => JSON.stringify(String(v ?? '').replace(/[\r\n]+/g, ' '))
          const fm = [
            '---',
            `title: ${yq(safeTitle)}`,
            `author: ${yq(article.author || nickname)}`,
            `nickname: ${yq(nickname)}`,
            ...(article.fakeid ? [`fakeid: ${yq(article.fakeid)}`] : []),
            ...(dateStr ? [`date: ${yq(dateStr)}`] : []),
            ...(pt ? [`publish_time: ${pt}`] : []),
            `source_url: ${yq(article.link || article.sourceUrl || '')}`,
            '---',
            '',
            `# ${safeTitle}`,
            '',
            article.markdown,
            '',
          ].join('\n')
          const cleanName = safeTitle.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 72) || 'article'
          const rfc5987 = encodeURIComponent(cleanName + '.md').replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
          return new Response(fm, {
            headers: {
              'content-type': 'text/markdown; charset=utf-8',
              'content-disposition': `attachment; filename="article.md"; filename*=UTF-8''${rfc5987}`,
              'cache-control': 'no-store',
            },
          })
        } catch (error) {
          if (error instanceof RangeError) return json({ ok: false, error: error.message }, 400)
          if (error instanceof CaptchaRequiredError) return json({ ok: false, error: error.message, code: 'captcha_required', verifyUrl: error.verifyUrl || '' }, 429)
          if (error instanceof ArticleUnavailableError) return json({ ok: false, error: error.message, code: 'unavailable' }, 410)
          return json({ ok: false, error: error?.message || String(error) }, 502)
        }
      },
    })
    ctx.effect(() => disposeFeedMd)

    // 微信 CDN 图片代理（仅允许微信官方图床白名单 + 安全光栅 MIME 白名单 + 禁止重定向防 SSRF + nosniff/sandbox 防 XSS + 流式 30MB 上限）。
    const disposeImage = web.register({
      kind: 'exact',
      path: '/api/plugins/wxmp/image',
      resource: async (request) => {
        const reqUrl = new URL(request.url)
        if (request.method !== 'GET' && request.method !== 'HEAD') return json({ ok: false, error: '只支持 GET' }, 405)
        const target = reqUrl.searchParams.get('url') || ''
        if (!target) return json({ ok: false, error: '参数 url 必填' }, 400)
        let parsed
        try { parsed = new URL(target) } catch { return json({ ok: false, error: '图片 URL 非法' }, 400) }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return json({ ok: false, error: '仅支持 HTTP/HTTPS' }, 400)
        if (parsed.port || parsed.username || parsed.password) return json({ ok: false, error: '图片 URL 不允许携带端口或认证信息' }, 403)
        if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) return json({ ok: false, error: '仅允许代理微信 CDN 图片域名' }, 403)
        const ac = new AbortController()
        const timer = setTimeout(() => ac.abort(), timeoutMs)
        try {
          const up = await fetchImpl(parsed.href, {
            method: 'GET',
            redirect: 'manual',
            signal: ac.signal,
            headers: { 'User-Agent': UA, Referer: 'https://mp.weixin.qq.com/' },
          })
          if (up.status !== 200) return json({ ok: false, error: '上游图片拉取失败：HTTP ' + up.status }, 502)
          const rawCt = String(up.headers.get?.('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase()
          if (!SAFE_IMAGE_MIMES.has(rawCt)) {
            return json({ ok: false, error: '不允许的响应类型：' + rawCt }, 415)
          }
          const cl = Number(up.headers.get?.('content-length') || 0)
          if (cl > MAX_IMAGE_BYTES) return json({ ok: false, error: '图片超过 30MB 上限' }, 413)
          let outBytes
          if (up.body && typeof up.body.getReader === 'function') {
            const reader = up.body.getReader()
            const parts = []
            let total = 0
            while (true) {
              const { done, value } = await reader.read()
              if (done) break
              if (value) {
                total += value.byteLength
                if (total > MAX_IMAGE_BYTES) {
                  try { await reader.cancel() } catch { /* 忽略 */ }
                  return json({ ok: false, error: '图片超过 30MB 上限' }, 413)
                }
                parts.push(value)
              }
            }
            outBytes = Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength)))
          } else {
            const ab = await up.arrayBuffer()
            if (ab.byteLength > MAX_IMAGE_BYTES) return json({ ok: false, error: '图片超过 30MB 上限' }, 413)
            outBytes = new Uint8Array(ab)
          }
          return new Response(outBytes instanceof Uint8Array ? outBytes : new Uint8Array(outBytes), {
            headers: {
              'content-type': rawCt === 'image/jpg' ? 'image/jpeg' : rawCt,
              'x-content-type-options': 'nosniff',
              'content-security-policy': "default-src 'none'; sandbox",
              'cache-control': 'public, max-age=86400',
            },
          })
        } catch (error) {
          return json({ ok: false, error: '图片代理失败：' + (error?.message || String(error)) }, 502)
        } finally {
          clearTimeout(timer)
        }
      },
    })
    ctx.effect(() => disposeImage)
    route('/api/plugins/wxmp/sync', async (q) => {
      if ((q.get('_method') || '').toLowerCase() !== 'post') throw new RangeError('只支持 _method=post')
      return actions.sync()
    })

    // RSS 2.0 订阅输出（prefix 段路由统一分发）：
    //   GET /rss/{fakeid}.xml    → RSS 2.0 XML（未订阅返 404）
    //   GET /rss/poll?_method=   → post 手动轮询 / pause / resume / status（_method 模拟 POST 惯例）
    const disposeRss = web.register({
      kind: 'prefix',
      path: '/api/plugins/wxmp/rss/',
      resource: async (request) => {
        const url = new URL(request.url)
        if (request.method !== 'GET' && request.method !== 'HEAD') return json({ ok: false, error: '只支持 GET' }, 405)
        try {
          const rest = url.pathname.slice('/api/plugins/wxmp/rss/'.length)
          if (rest === 'poll') {
            const method = (url.searchParams.get('_method') || 'post').toLowerCase()
            if (method === 'pause') {
              pollState.paused = true
              pollState.nextPollAt = null
              return json({ ok: true, ...pollStatusPayload() })
            }
            if (method === 'resume') {
              pollState.paused = false
              if (pollIntervalMs > 0) pollState.nextPollAt = Math.max(Date.now() + pollIntervalMs, pollState.backoffUntil || 0)
              return json({ ok: true, ...pollStatusPayload() })
            }
            if (method === 'status') return json({ ok: true, ...pollStatusPayload() })
            if (method === 'post') {
              const result = await pollOnce({ manual: true })
              return json({ ok: true, ...result, ...pollStatusPayload() })
            }
            throw new RangeError('_method 需为 post、pause、resume 或 status')
          }
          const fakeid = decodeURIComponent(rest.replace(/\.xml$/i, ''))
          if (!fakeid) throw new NotFoundError('RSS 路径需为 /rss/{fakeid}.xml')
          const limit = Math.min(Number(url.searchParams.get('limit')) || 30, 50)
          if (fakeid === 'all') {
            const cat = url.searchParams.get('category') || ''
            const { articles } = actions.localArticles({ category: cat || undefined, since: null, limit })
            const title = cat ? `公众号聚合 · ${cat}` : '全部订阅公众号'
            const xml = generateRss({ subscriptions: { fakeid: 'all', nickname: title }, articles, siteUrl: url.origin, buildTime: Date.now(), limit })
            return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=600' } })
          }
          const sub = store.listSubscriptions().find((s) => String(s.fakeid) === String(fakeid))
          if (!sub) throw new NotFoundError('未订阅该公众号：' + fakeid)
          const { articles } = store.listArticles(String(sub.fakeid), { since: null, limit })
          const xml = generateRss({ subscriptions: sub, articles, siteUrl: url.origin, buildTime: Date.now(), limit })
          return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=600' } })
        } catch (error) {
          if (error instanceof RangeError) return json({ ok: false, error: error.message }, 400)
          if (error instanceof NotFoundError) return json({ ok: false, error: error.message }, 404)
          if (error instanceof LoginExpiredError) return json({ ok: false, error: error.message, loginExpired: true }, 401)
          return json({ ok: false, error: error?.message || String(error) }, 502)
        }
      },
    })
    ctx.effect(() => disposeRss)

    // 导出下载：GET /export/{fakeid}.{format}?token=…（token 由工具/prepare 生成，有效期内可下载）
    //          GET /export/{fakeid}.{format}?_method=prepare&range=… 生成缓存并返回 JSON 下载链接与统计
    //          GET /export/{fakeid}.{format}?_method=export&range=… 直接触发二进制附件下载
    const disposeExport = web.register({
      kind: 'prefix',
      path: '/api/plugins/wxmp/export/',
      resource: async (request) => {
        const url = new URL(request.url)
        if (request.method !== 'GET' && request.method !== 'HEAD') return json({ ok: false, error: '只支持 GET' }, 405)
        try {
          const rest = url.pathname.slice('/api/plugins/wxmp/export/'.length)
          const dot = rest.lastIndexOf('.')
          if (dot <= 0) throw new RangeError('路径需为 /export/{fakeid}.{format}')
          const fakeid = decodeURIComponent(rest.slice(0, dot))
          const format = rest.slice(dot + 1).toLowerCase()
          const token = url.searchParams.get('token') || ''
          if (token && exportCache.has(token)) {
            const hit = exportCache.get(token)
            return new Response(new Uint8Array(hit.buf), { headers: { 'content-type': hit.contentType, 'content-disposition': 'attachment; filename="' + hit.filename + '"', 'cache-control': 'no-store' } })
          }
          const method = (url.searchParams.get('_method') || '').toLowerCase()
          if (method !== 'export' && method !== 'prepare') throw new NotFoundError('需要 token 或 _method=export|prepare')
          const qRange = url.searchParams.get('range')
          let range = 'all'
          if (qRange === 'incremental') range = 'incremental'
          else if (qRange && qRange.startsWith('days:')) range = qRange
          else if (qRange) {
            const since = Number(url.searchParams.get('since'))
            const until = Number(url.searchParams.get('until'))
            range = { since: Number.isFinite(since) && url.searchParams.has('since') ? since : null, until: Number.isFinite(until) && url.searchParams.has('until') ? until : null }
          }
          if (method === 'prepare') {
            const r = await actions.exportAccount({ fakeid, format, range })
            if (!r || !r.ok) return json({ ok: false, error: (r && r.error) || '导出失败' }, 400)
            return json(r)
          }
          const r = await exportAccount(store, fakeid, format, { range, timeoutMs: 20000, fetchImpl })
          if (!r || !r.ok) return json({ ok: false, error: (r && r.reason) || '导出失败' }, 400)
          const sub = store.listSubscriptions().find((s) => String(s.fakeid) === String(fakeid))
          const nickname = (sub && sub.nickname) || r.nickname || fakeid
          const filename = encodeURIComponent(nickname) + '-' + format + '.' + (r.ext || format)
          return new Response(new Uint8Array(r.buf), { headers: { 'content-type': r.contentType, 'content-disposition': 'attachment; filename="' + filename + '"', 'cache-control': 'no-store' } })
        } catch (error) {
          if (error instanceof RangeError) return json({ ok: false, error: error.message }, 400)
          if (error instanceof NotFoundError) return json({ ok: false, error: error.message }, 404)
          return json({ ok: false, error: error?.message || String(error) }, 502)
        }
      },
    })
    ctx.effect(() => disposeExport)
  }

  try {
    if (typeof ctx.inject === 'function') ctx.inject(['webServer'], registerRoutes)
    else registerRoutes(ctx)
  } catch (error) {
    ctx.logger?.warn?.('dsh-wxmp 路由注册失败：' + (error?.message || error))
  }
}
