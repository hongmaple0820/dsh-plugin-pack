/**
 * Webhook 通知的纯逻辑层：把事件 payload 逐个 POST 到配置的 URL。
 *
 * 无 Cordis 依赖，fetch 可注入，便于单测。任一 URL 投递失败只记入 failed，
 * 不抛错、不影响其它 URL —— 通知失败绝不能打断轮询或入库。
 */

/**
 * 逐个投递 webhook。
 *
 * @param {object} ctx 上下文（仅用 ctx.logger?.warn 记日志，可传 {})
 * @param {object} options
 * @param {string[]} options.webhooks 目标 URL 数组；空数组表示不投递（直接返回零结果）
 * @param {object} options.payload POST 的 JSON 主题
 * @param {typeof fetch} [options.fetchImpl] 可注入 fetch（默认 globalThis.fetch）
 * @param {number} [options.timeoutMs=5000] 单个投递超时（毫秒）
 * @returns {Promise<{delivered:number, failed:Array<{url:string, error:string}>}>}
 */
const BOT_HOSTS = {
  wecom: new Set(['qyapi.weixin.qq.com']),
  dingtalk: new Set(['oapi.dingtalk.com']),
  feishu: new Set(['open.feishu.cn', 'open.larksuite.com']),
}

function detectBotPlatform(url) {
  try {
    const host = new URL(String(url || '')).hostname.toLowerCase()
    if (BOT_HOSTS.wecom.has(host)) return 'wecom'
    if (BOT_HOSTS.dingtalk.has(host)) return 'dingtalk'
    if (BOT_HOSTS.feishu.has(host)) return 'feishu'
  } catch { /* 非法 URL 当通用处理 */ }
  return ''
}

function escapeMdText(s) {
  return String(s ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[\[\]()*`<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function safeLinkUrl(raw) {
  const s = String(raw || '').trim()
  if (!s || /[\r\n\s<>]/.test(s)) return ''
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    if (u.username || u.password) return ''
    return u.href.replace(/\)/g, '%29')
  } catch {
    return ''
  }
}

/**
 * 根据目标 URL 主机名自动适配平台机器人协议（企业微信 / 飞书 / 钉钉），通用地址保持原始 JSON。
 */
function buildWebhookBody(url, payload) {
  const platform = detectBotPlatform(url)
  const p = payload ?? {}
  if (!platform) return JSON.stringify(p)

  let text = ''
  if (p.event === 'articles_added' && Array.isArray(p.articles)) {
    const lines = [`**公众号更新（新增 ${Number(p.added) || p.articles.length} 篇）**`]
    for (const a of p.articles.slice(0, 10)) {
      const name = a.nickname ? `【${escapeMdText(a.nickname)}】` : ''
      const title = escapeMdText(a.title) || '新文章'
      const href = safeLinkUrl(a.link)
      lines.push(href ? `- ${name}[${title}](${href})` : `- ${name}${title}`)
    }
    text = lines.join('\n')
  } else if (p.event === 'watch_radar_alert' && Array.isArray(p.alerts)) {
    const lines = [`**关注词雷达命中（${p.alerts.length} 条新热点）**`]
    for (const a of p.alerts.slice(0, 10)) {
      const kw = a.keyword ? `【${escapeMdText(a.keyword)}】` : ''
      const src = a.sourceName ? ` · ${escapeMdText(a.sourceName)}` : ''
      const title = escapeMdText(a.title) || '新热点'
      const href = safeLinkUrl(a.url)
      lines.push(href ? `- ${kw}[${title}](${href})${src}` : `- ${kw}${title}${src}`)
    }
    text = lines.join('\n')
  } else if (p.event === 'daily_briefing' && p.briefing) {
    const b = p.briefing
    const lines = [`**每日热点早报 · ${escapeMdText(b.date || '')}**`]
    const topics = (b.sections?.topTopics || []).slice(0, 5).map((t) => escapeMdText(t.label)).filter(Boolean).join(' / ')
    if (topics) lines.push(`> 高频话题：${topics}`)
    const picks = [...(b.sections?.radarHits || []).slice(0, 3), ...(b.sections?.trendMovers || []).slice(0, 4), ...(b.sections?.discoverTop || []).slice(0, 4)]
    const seen = new Set()
    for (const item of picks) {
      const href = safeLinkUrl(item.url || item.link)
      const title = escapeMdText(item.title)
      if (!title || (href && seen.has(href))) continue
      if (href) seen.add(href)
      const tagRaw = item.keyword || item.trendLabel || item.sourceName || ''
      const tag = tagRaw ? `【${escapeMdText(tagRaw)}】` : ''
      lines.push(href ? `- ${tag}[${title}](${href})` : `- ${tag}${title}`)
      if (lines.length >= 11) break
    }
    text = lines.join('\n')
  } else {
    text = `**${escapeMdText(p.message || p.event || '公众号通知')}**\n> 时间：${new Date().toISOString().slice(0, 19).replace('T', ' ')}`
  }

  if (platform === 'wecom') {
    return JSON.stringify({ msgtype: 'markdown', markdown: { content: text } })
  }
  if (platform === 'dingtalk') {
    return JSON.stringify({ msgtype: 'markdown', markdown: { title: '公众号通知', text } })
  }
  // 飞书 / Lark 群机器人
  return JSON.stringify({ msg_type: 'text', content: { text: text.replace(/\*\*/g, '') } })
}

export async function notifyWebhooks(ctx, { webhooks, payload, fetchImpl, timeoutMs = 5000 } = {}) {
  const urls = Array.isArray(webhooks) ? webhooks.filter((u) => typeof u === 'string' && u) : []
  const result = { delivered: 0, failed: [] }
  if (urls.length === 0) return result
  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : globalThis.fetch
  if (typeof doFetch !== 'function') {
    return { delivered: 0, failed: urls.map((url) => ({ url, error: '当前运行环境没有可用的 fetch' })) }
  }
  const limit = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 5000

  for (const url of urls) {
    const body = buildWebhookBody(url, payload)
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), limit) : null
    try {
      const res = await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        signal: controller?.signal,
      })
      const status = Number(res?.status)
      if (Number.isFinite(status) && (status < 200 || status >= 300)) {
        throw new Error('HTTP ' + status)
      }
      result.delivered++
    } catch (error) {
      const msg = error?.name === 'AbortError' ? '投递超时（' + limit + 'ms）' : (error?.message || String(error))
      result.failed.push({ url, error: msg })
      try { ctx?.logger?.warn?.(('dsh-wxmp webhook 投递失败 ' + url + '：' + msg)) } catch { /* 忽略日志错误 */ }
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
  return result
}
