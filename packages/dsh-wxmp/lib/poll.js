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

import { LoginExpiredError, InvalidFakeidError, FreqControlError, parseAlbumFakeid } from './wechat.js'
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
  skipMp = false,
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
  let albumPolled = 0
  let wereadFallbackCount = 0
  let mpFreqControlled = false
  let wereadAuthFailed = false
  let pendingFakeids = skipMp ? [...(Array.isArray(resumeFakeids) ? resumeFakeids : [])] : []
  const triedAccountIds = new Set()

  const allSubs = store.listSubscriptions().filter((s) => String(s.fakeid) !== '__clipped__')
  const isBl = typeof store.isBlacklisted === 'function' ? (fid) => store.isBlacklisted(fid) : () => false
  const eligible = allSubs.filter((s) => !isBl(s.fakeid))
  const skippedBlacklisted = allSubs.length - eligible.length

  const albumEligible = eligible.filter((s) => parseAlbumFakeid(s.fakeid) !== null)
  const mpEligible = skipMp ? [] : eligible.filter((s) => parseAlbumFakeid(s.fakeid) === null)

  // 登录态检查：合集直采（album:*）免登录且不受 200013 频控影响；仅在需要拉取普通 MP 订阅或无合集订阅时校验凭证。
  let credentials = null
  const needMpAuth = !skipMp && (mpEligible.length > 0 || albumEligible.length === 0)
  if (needMpAuth) {
    try {
      credentials = auth.getCredentials()
    } catch (error) {
      const fallback = typeof auth.rotateAccount === 'function' ? auth.rotateAccount(triedAccountIds) : null
      if (fallback) {
        credentials = fallback
        rotatedCount++
      } else {
        loginExpired = true
        if (albumEligible.length === 0) {
          log('dsh-wxmp 轮询跳过：' + (error?.message || '未登录'))
          return { added: 0, failed: [], loginExpired: true, polled: 0, pendingFakeids: [] }
        }
        log('dsh-wxmp 未登录微信公众平台，跳过普通订阅，继续执行免登录合集直采')
      }
    }
  }
  if (credentials?.id) triedAccountIds.add(credentials.id)
  if (credentials?.fakeid) triedAccountIds.add(credentials.fakeid)

  const orderedAlbums = prioritizeSubscriptions(albumEligible, store, { nowMs, resumeFakeids })
  const orderedMp = credentials ? prioritizeSubscriptions(mpEligible, store, { nowMs, resumeFakeids }) : []
  const subs = [...orderedAlbums, ...orderedMp]

  const listArticles = wx.listArticles
  const listAlbumArticles = wx.listAlbumArticles
  const fetchWeReadLatest = wx.fetchWeReadLatest
  const fetchArticle = wx.fetchArticle
  const htmlToMarkdown = wx.htmlToMarkdown

  const enrichAndSave = async (fakeid, nickname, rawList) => {
    const list = Array.isArray(rawList) ? rawList.slice(0, limit) : []
    // 入库前先查本地已知链接与是否已有正文：已入库且有正文的文章不再重复抓微信正文页（降 10 倍无效请求防封控）。
    const existingRows = store.listArticles(String(fakeid), { since: null, limit: 2000 }).articles || []
    const known = new Set(existingRows.map((a) => a.link))
    const hasContentSet = new Set(existingRows.filter((a) => a.hasContent).map((a) => a.link))
    for (const item of list) {
      if (item?.link && hasContentSet.has(item.link)) continue
      if (typeof fetchArticle !== 'function' || !item?.link) continue
      try {
        const detail = await fetchArticle(item.link)
        if (detail?.contentHtml && typeof htmlToMarkdown === 'function') {
          item.content = htmlToMarkdown(detail.contentHtml)
        }
        if (detail?.publishTime) item.publishTime = detail.publishTime
        if (detail?.author && !item.author) item.author = detail.author
        if (detail?.plainText && !item.digest) item.digest = detail.plainText.slice(0, 140)
      } catch (error) {
        log('dsh-wxmp 轮询抓正文失败 ' + fakeid + '：' + (error?.message || error))
      }
    }
    added += store.saveArticles(fakeid, list)
    for (const item of list) {
      if (!item?.link || known.has(item.link)) continue
      newItems.push({
        fakeid, nickname: nickname ?? '', title: item.title ?? '',
        digest: item.digest ?? '', link: item.link, publishTime: item.publishTime ?? null,
      })
    }
    store.touchSubscription(fakeid)
  }

  let completed = 0
  for (let i = 0; i < subs.length; i++) {
    const sub = subs[i]
    const fakeid = String(sub.fakeid)
    const albumInfo = parseAlbumFakeid(fakeid)
    try { onProgress?.({ done: completed, total: subs.length, currentFakeid: fakeid, currentNickname: sub.nickname || fakeid, added, rotatedCount }) } catch { /* ignore */ }

    const runWeReadFallback = async (mpErrorMessage) => {
      if (typeof fetchWeReadLatest !== 'function' || wereadAuthFailed) return 'unavailable'
      try {
        const wr = await fetchWeReadLatest({ fakeid })
        if (Array.isArray(wr?.articles) && wr.articles.length > 0) {
          await enrichAndSave(fakeid, sub.nickname, wr.articles)
          wereadFallbackCount++
          completed++
          return 'ok'
        }
        failed.push({
          fakeid,
          nickname: sub.nickname ?? '',
          code: 'weread_empty',
          error: `微信读书备用通道未返回该号文章（MP 接口受 200013 频控限制）`,
        })
        completed++
        return 'miss'
      } catch (wrErr) {
        log('dsh-wxmp 微信读书备用通道回退失败 ' + fakeid + '：' + (wrErr?.message || wrErr))
        if (wrErr?.authFailed) {
          wereadAuthFailed = true
          failed.push({
            fakeid,
            nickname: sub.nickname ?? '',
            code: 'weread_auth_failed',
            error: `${wrErr.message || '微信读书 Cookie 已失效'}（${mpErrorMessage || 'MP 接口受 200013 频控'}）`,
          })
          return 'auth_failed'
        }
        failed.push({
          fakeid,
          nickname: sub.nickname ?? '',
          code: 'weread_error',
          error: `${wrErr?.message || String(wrErr)}（MP 接口受 200013 频控）`,
        })
        completed++
        return 'miss'
      }
    }

    try {
      if (albumInfo) {
        if (typeof listAlbumArticles !== 'function') {
          throw new Error('未配置合集直采能力（listAlbumArticles）')
        }
        const page = await listAlbumArticles({ biz: albumInfo.biz, albumId: albumInfo.albumId, count: limit })
        albumPolled++
        await enrichAndSave(fakeid, sub.nickname, page?.articles)
        completed++
      } else if (mpFreqControlled) {
        // 本轮 MP 凭证已确认受 200013 频控且无备用 MP 号，不再重复冲击 MP 接口，直接走微信读书回退
        const outcome = await runWeReadFallback('MP 接口已触发 200013 频控')
        if (outcome === 'unavailable' || outcome === 'auth_failed') {
          freqControl = true
          pendingFakeids = subs.slice(i).filter((s) => !parseAlbumFakeid(s.fakeid)).map((s) => String(s.fakeid))
          break
        }
      } else {
        const page = await listArticles({ fakeid, begin: 0, count: limit }, { credentials })
        await enrichAndSave(fakeid, sub.nickname, page?.articles)
        completed++
      }
    } catch (error) {
      if (!albumInfo && error instanceof LoginExpiredError) {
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
        pendingFakeids = subs.slice(i).filter((s) => !parseAlbumFakeid(s.fakeid)).map((s) => String(s.fakeid))
        break
      }
      if (!albumInfo && error instanceof FreqControlError) {
        // 触发微信频控 200013：标记当前账号冷却，先尝试轮换备用号无缝继续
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
        mpFreqControlled = true
        const outcome = await runWeReadFallback(error.message)
        if (outcome === 'ok' || outcome === 'miss') {
          if (i < subs.length - 1 && intervalMs > 0) await sleep(intervalMs)
          continue
        }
        freqControl = true
        if (outcome === 'unavailable') {
          failed.push({ fakeid, nickname: sub.nickname ?? '', code: 'freq_control', error: error.message })
        }
        pendingFakeids = subs.slice(i).filter((s) => !parseAlbumFakeid(s.fakeid)).map((s) => String(s.fakeid))
        break
      }
      if (!albumInfo && error instanceof InvalidFakeidError) {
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
    ...(albumPolled ? { albumPolled } : {}),
    ...(wereadFallbackCount ? { wereadFallbackCount } : {}),
    pendingFakeids,
    polled: subs.length,
    completed,
    ...(webhook ? { webhook } : {}),
  }
}
