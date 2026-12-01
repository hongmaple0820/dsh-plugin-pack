/**
 * 订阅定时增量抓取的纯逻辑层（v5 智能防频控版）。
 *
 * 能力：
 * 1. 按历史发文时段优先排序：优先拉取当前小时 ±2h 内高频发文的公众号 + 上轮因 200013 中断的断点队列；
 * 2. 撞到 ret=200013 频控时：先标记当前凭证冷却，若凭证池存在其他未冷却有效账号则自动轮换并无缝续抓；
 *    若所有账号均受限，记录剩余 pendingFakeids 供冷却后断点续传；
 * 3. 实时进度回调 onProgress 与新文章回调 onNewArticles（驱动关注词雷达即时提醒）。
 * 无 Cordis 依赖，store/auth/wx/sleep 全部依赖注入，可单测。
 */

import { LoginExpiredError, InvalidFakeidError, FreqControlError } from './wechat.js'
import { notifyWebhooks as defaultNotifyWebhook } from './webhook.js'

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** 计算环形小时差（0–12）。 */
function circularHourDiff(h1, h2) {
  const d = Math.abs(h1 - h2) % 24
  return Math.min(d, 24 - d)
}

/**
 * 基于历史发文时段与断点续传队列，为订阅列表智能排优先级。
 * 返回排序后的新数组，并附带 `_windowScore`（调试/状态透出用）。
 */
export function prioritizeSubscriptions(subs, store, { nowMs = Date.now(), resumeFakeids = [] } = {}) {
  const list = Array.isArray(subs) ? [...subs] : []
  if (list.length <= 1) return list
  const currentHour = new Date(nowMs).getHours()
  const resumeSet = new Set((Array.isArray(resumeFakeids) ? resumeFakeids : []).map(String))

  const scored = list.map((sub, origIdx) => {
    const fid = String(sub.fakeid)
    const isResume = resumeSet.has(fid)
    let windowHitRatio = 0
    let sampleCount = 0
    try {
      const recent = store.listArticles(fid, { since: null, limit: 40 })?.articles || []
      let hits = 0
      for (const a of recent) {
        const pt = Number(a.publishTime)
        if (!Number.isFinite(pt) || pt <= 0) continue
        sampleCount++
        const h = new Date(pt < 1e11 ? pt * 1000 : pt).getHours()
        if (circularHourDiff(h, currentHour) <= 2) hits++
      }
      if (sampleCount >= 2) windowHitRatio = hits / sampleCount
    } catch { /* 单号历史查询异常不影响排序 */ }

    const lastPollMs = Number(sub.lastPoll) || 0
    const staleHours = lastPollMs > 0 ? Math.min(24, Math.max(0, (nowMs - lastPollMs) / 3600_000)) : 24
    // 断点队列最高优先(+1000)，其次发文时段命中率(+0..100)，再按距上次拉取时长(+0..24)
    const priority = (isResume ? 1000 : 0) + Math.round(windowHitRatio * 100) + staleHours
    return { sub, origIdx, priority }
  })

  scored.sort((a, b) => (b.priority - a.priority) || (a.origIdx - b.origIdx))
  return scored.map((x) => x.sub)
}

/**
 * 轮询所有订阅。
 *
 * @param {object} ctx 上下文（仅用 ctx.logger?.warn 记日志，可传 {})
 * @param {object} options
 * @param {object} options.store openStore() 返回值
 * @param {object} options.auth createAuth() 返回值
 * @param {object} options.wx { listArticles, fetchArticle, htmlToMarkdown }
 * @param {number} [options.limit=10] 每个订阅单次抓取条数
 * @param {number} [options.intervalMs=3000] 订阅间限频间隔
 * @param {Function} [options.sleep] 限频等待函数（测试注入零延迟）
 * @param {string[]} [options.webhooks=[]] 本轮有新文章时通知的 webhook URL 列表
 * @param {Function} [options.notifyWebhook] 通知函数，默认 lib/webhook.js 的 notifyWebhooks
 * @param {string[]} [options.resumeFakeids=[]] 上轮被 200013 中断的断点队列
 * @param {Function} [options.onProgress] 进度回调 ({ done, total, currentFakeid, currentNickname, added, rotatedCount })
 * @param {Function} [options.onNewArticles] 新文章入库回调 (newItems)
 * @param {number} [options.nowMs=Date.now()] 当前毫秒时间戳（测试可注入）
 */
export async function pollSubscriptions(ctx, {
  store,
  auth,
  wx,
  limit = 10,
  intervalMs = 3000,
  sleep = defaultSleep,
  webhooks = [],
  notifyWebhook = defaultNotifyWebhook,
  resumeFakeids = [],
  onProgress,
  onNewArticles,
  nowMs = Date.now(),
} = {}) {
  if (!store || !auth || !wx) throw new RangeError('pollSubscriptions 需要 store/auth/wx 依赖')
  const log = (...args) => { try { ctx?.logger?.warn?.(...args) } catch { /* 忽略日志错误 */ } }

  const failed = []
  const newItems = []
  let added = 0
  let loginExpired = false
  let freqControl = false
  let rotatedCount = 0
  let pendingFakeids = []
  const triedAccountIds = new Set()

  // 登录态前置检查：auth.getCredentials 在未登录/过期时抛普通 Error（非 LoginExpiredError）
  let credentials
  try {
    credentials = auth.getCredentials()
  } catch (error) {
    // 若当前激活账号过期，尝试从多账号池切到有效备用号
    const fallback = typeof auth.rotateAccount === 'function' ? auth.rotateAccount(triedAccountIds) : null
    if (fallback) {
      credentials = fallback
      rotatedCount++
    } else {
      loginExpired = true
      log('dsh-wxmp 轮询跳过：' + (error?.message || '未登录'))
      return { added: 0, failed: [], loginExpired: true, polled: 0, pendingFakeids: [] }
    }
  }
  if (credentials?.id) triedAccountIds.add(credentials.id)
  if (credentials?.fakeid) triedAccountIds.add(credentials.fakeid)

  const allSubs = store.listSubscriptions().filter((s) => String(s.fakeid) !== '__clipped__')
  const isBl = typeof store.isBlacklisted === 'function' ? (fid) => store.isBlacklisted(fid) : () => false
  const eligible = allSubs.filter((s) => !isBl(s.fakeid))
  const skippedBlacklisted = allSubs.length - eligible.length
  const subs = prioritizeSubscriptions(eligible, store, { nowMs, resumeFakeids })

  const listArticles = wx.listArticles
  const fetchArticle = wx.fetchArticle
  const htmlToMarkdown = wx.htmlToMarkdown

  let completed = 0
  for (let i = 0; i < subs.length; i++) {
    const sub = subs[i]
    const fakeid = String(sub.fakeid)
    try { onProgress?.({ done: completed, total: subs.length, currentFakeid: fakeid, currentNickname: sub.nickname || fakeid, added, rotatedCount }) } catch { /* ignore */ }
    try {
      const page = await listArticles({ fakeid, begin: 0, count: limit }, { credentials })
      const list = Array.isArray(page?.articles) ? page.articles.slice(0, limit) : []
      // 入库前先查本地已知链接与是否已有正文：已入库且有正文的文章不再重复抓微信正文页（降 10 倍无效请求防封控）。
      const existingRows = store.listArticles(String(fakeid), { since: null, limit: 2000 }).articles || []
      const known = new Set(existingRows.map((a) => a.link))
      const hasContentSet = new Set(existingRows.filter((a) => a.hasContent).map((a) => a.link))
      for (const item of list) {
        if (item?.link && hasContentSet.has(item.link)) continue
        try {
          const detail = await fetchArticle(item.link)
          if (detail?.contentHtml && typeof htmlToMarkdown === 'function') {
            item.content = htmlToMarkdown(detail.contentHtml)
          }
          if (detail?.publishTime) item.publishTime = detail.publishTime
        } catch (error) {
          log('dsh-wxmp 轮询抓正文失败 ' + fakeid + '：' + (error?.message || error))
        }
      }
      added += store.saveArticles(fakeid, list)
      for (const item of list) {
        if (!item?.link || known.has(item.link)) continue
        newItems.push({
          fakeid, nickname: sub.nickname ?? '', title: item.title ?? '',
          digest: item.digest ?? '', link: item.link, publishTime: item.publishTime ?? null,
        })
      }
      store.touchSubscription(fakeid)
      completed++
    } catch (error) {
      if (error instanceof LoginExpiredError) {
        // 先尝试从多账号池切换到另一个有效账号
        const rotated = typeof auth.rotateAccount === 'function' ? auth.rotateAccount(triedAccountIds) : null
        if (rotated) {
          if (credentials?.id && typeof auth.removeAccount === 'function') auth.removeAccount(credentials.id)
          credentials = rotated
          if (rotated.id) triedAccountIds.add(rotated.id)
          if (rotated.fakeid) triedAccountIds.add(rotated.fakeid)
          rotatedCount++
          i-- // 用新凭证重试当前订阅
          continue
        }
        loginExpired = true
        try { auth.logout?.(credentials?.id) } catch { /* 清理失败不阻塞 */ }
        failed.push({ fakeid, nickname: sub.nickname ?? '', error: '登录已过期：' + (error.message || '请重新扫码登录') })
        pendingFakeids = subs.slice(i).map((s) => String(s.fakeid))
        break
      }
      if (error instanceof FreqControlError) {
        // 触发微信频控 200013：标记当前账号冷却，尝试轮换备用号无缝继续；无备用号则保存断点中止本轮
        try { auth.markFreqControl?.(credentials?.id || credentials?.fakeid) } catch { /* ignore */ }
        const rotated = typeof auth.rotateAccount === 'function' ? auth.rotateAccount(triedAccountIds) : null
        if (rotated) {
          credentials = rotated
          if (rotated.id) triedAccountIds.add(rotated.id)
          if (rotated.fakeid) triedAccountIds.add(rotated.fakeid)
          rotatedCount++
          log(`dsh-wxmp 触发 200013 频控，已自动轮换至备用账号「${rotated.nickname || rotated.id}」继续同步`)
          i-- // 用备用号重试当前订阅
          continue
        }
        freqControl = true
        failed.push({ fakeid, nickname: sub.nickname ?? '', code: 'freq_control', error: error.message })
        pendingFakeids = subs.slice(i).map((s) => String(s.fakeid))
        break
      }
      if (error instanceof InvalidFakeidError) {
        try { store.removeSubscription(fakeid) } catch { /* 忽略 */ }
        try { store.addBlacklist?.({ fakeid, nickname: sub.nickname ?? '', reason: 'invalid_fakeid', note: '微信返回 200002 invalid args，账号已注销或失效' }) } catch { /* 忽略 */ }
        failed.push({ fakeid, nickname: sub.nickname ?? '', error: '订阅已失效，已移除：' + (error.message || String(error)) })
        completed++
      } else {
        failed.push({ fakeid, nickname: sub.nickname ?? '', error: error?.message || String(error) })
        completed++
      }
    }
    if (i < subs.length - 1 && intervalMs > 0) await sleep(intervalMs)
  }

  try { onProgress?.({ running: false, done: completed, total: subs.length, currentFakeid: '', currentNickname: '', added, rotatedCount }) } catch { /* ignore */ }

  if (newItems.length > 0 && typeof onNewArticles === 'function') {
    try { await onNewArticles(newItems) } catch (err) { log('dsh-wxmp 新文章回调失败：' + (err?.message || err)) }
  }

  let webhook
  if (added > 0 && Array.isArray(webhooks) && webhooks.length > 0 && typeof notifyWebhook === 'function') {
    try {
      webhook = await notifyWebhook(ctx, {
        webhooks,
        payload: { event: 'articles_added', added, articles: newItems },
      })
    } catch (error) {
      log('dsh-wxmp webhook 通知失败：' + (error?.message || error))
      webhook = { delivered: 0, failed: [{ url: '', error: error?.message || String(error) }] }
    }
  }

  return {
    added,
    newItems,
    failed,
    loginExpired,
    ...(freqControl ? { freqControl: true } : {}),
    ...(skippedBlacklisted ? { skippedBlacklisted } : {}),
    ...(rotatedCount ? { rotatedCount } : {}),
    pendingFakeids,
    polled: subs.length,
    completed,
    ...(webhook ? { webhook } : {}),
  }
}
