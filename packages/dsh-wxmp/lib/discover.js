/**
 * 全网公开热点发现与跨平台话题聚合引擎（零登录、零微信频控、零额外依赖）。
 *
 * 定位：
 * - 当微信公众平台接口触发频控（ret=200013）或尚未同步本地订阅时，
 *   仍可实时拉取全网科技/AI/开发者/商业深度公开热榜与 RSS 源；
 * - 复用 lib/hot.js 的中文词元切分与跨源共振算法，自动识别“跨平台共同热议话题”；
 * - 提供严格域名白名单保护的公开文章正文提取器，支持在阅读抽屉内直接精读并一键喂给 AI。
 */

import { extractTokens } from './hot.js'
import { htmlToMarkdown } from './wechat.js'

const UAPIS_HOTBOARD_BASE = 'https://uapis.cn/api/v1/misc/hotboard?type='
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000
const DEFAULT_SOURCE_TIMEOUT_MS = 8000
const MAX_PUBLIC_HTML_BYTES = 4 * 1024 * 1024
const MAX_REDIRECTS = 3

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

/** 频道定义。 */
export const DISCOVER_CHANNELS = [
  { id: 'ai_tech', label: 'AI 与科技' },
  { id: 'dev', label: '开发者' },
  { id: 'business', label: '商业与深度' },
  { id: 'all', label: '全部来源' },
]

/** 精选公开数据源（免登录、免验证码、已实测稳定可用）。 */
export const DISCOVER_SOURCES = [
  { id: '36kr', name: '36氪', channel: 'ai_tech', kind: 'uapis', type: '36kr', tag: '科技商业' },
  { id: 'qbitai', name: '量子位', channel: 'ai_tech', kind: 'rss', url: 'https://www.qbitai.com/feed', tag: 'AI 前沿' },
  { id: 'ifanr', name: '爱范儿', channel: 'ai_tech', kind: 'uapis', type: 'ifanr', tag: 'AI 数码' },
  { id: 'sspai', name: '少数派', channel: 'ai_tech', kind: 'uapis', type: 'sspai', tag: '效率工具' },
  { id: 'ithome', name: 'IT之家', channel: 'ai_tech', kind: 'uapis', type: 'ithome', tag: '科技资讯' },
  { id: 'juejin', name: '稀土掘金', channel: 'dev', kind: 'uapis', type: 'juejin', tag: '开发者' },
  { id: 'csdn', name: 'CSDN', channel: 'dev', kind: 'uapis', type: 'csdn', tag: '技术开发' },
  { id: 'huxiu', name: '虎嗅', channel: 'business', kind: 'uapis', type: 'huxiu', tag: '深度商业' },
  { id: 'thepaper', name: '澎湃新闻', channel: 'business', kind: 'uapis', type: 'thepaper', tag: '时政财经' },
  { id: 'zhihu', name: '知乎热榜', channel: 'business', kind: 'uapis', type: 'zhihu', tag: '深度讨论' },
  { id: 'weread', name: '微信读书', channel: 'business', kind: 'uapis', type: 'weread', tag: '飙升好书' },
]

const SOURCE_BY_ID = new Map(DISCOVER_SOURCES.map((s) => [s.id, s]))

/** 公开文章正文提取器的严格域名白名单（防 SSRF）。 */
const ALLOWED_PUBLIC_READER_HOSTS = new Set([
  '36kr.com', 'www.36kr.com', 'm.36kr.com', 'eu.36kr.com',
  'qbitai.com', 'www.qbitai.com',
  'ifanr.com', 'www.ifanr.com',
  'sspai.com', 'www.sspai.com',
  'ithome.com', 'www.ithome.com', 'm.ithome.com',
  'juejin.cn', 'www.juejin.cn',
  'blog.csdn.net', 'csdn.net', 'www.csdn.net',
  'huxiu.com', 'www.huxiu.com', 'm.huxiu.com',
  'thepaper.cn', 'www.thepaper.cn', 'm.thepaper.cn',
  'zhihu.com', 'www.zhihu.com', 'zhuanlan.zhihu.com',
  'weread.qq.com',
])

/** 校验并规范化公开 http(s) URL。 */
export function safeHttpUrl(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    if (u.username || u.password) return ''
    return u.href
  } catch {
    return ''
  }
}

/** 校验 URL 是否在公开文章精读器的严格域名白名单内（拒绝内网/非标准端口/凭证/未知域名）。 */
export function isAllowedPublicUrl(raw) {
  const s = String(raw || '').trim()
  if (!s) return false
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    if (u.username || u.password) return false
    if (u.port && u.port !== '80' && u.port !== '443') return false
    const host = u.hostname.toLowerCase()
    return ALLOWED_PUBLIC_READER_HOSTS.has(host)
  } catch {
    return false
  }
}

function unwrapCdata(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
}

/** 解码基础 HTML/XML 实体。 */
function decodeEntities(s) {
  return unwrapCdata(s)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
}

function stripTags(html) {
  return decodeEntities(unwrapCdata(html).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanMdInline(s) {
  return String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/\*\*/g, '').trim()
}

function extractXmlTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i')
  const m = block.match(re)
  return m ? m[1] : ''
}

/** 解析标准 RSS 2.0 / Atom XML 源为统一热点条目。 */
export function parseRssFeed(xmlText, source) {
  const xml = String(xmlText || '')
  const items = []
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || []
  itemMatches.forEach((block, idx) => {
    const title = stripTags(extractXmlTag(block, 'title'))
    const rawLink = decodeEntities(extractXmlTag(block, 'link')).trim()
    const url = safeHttpUrl(rawLink)
    if (!title || !url) return

    const pubRaw = stripTags(extractXmlTag(block, 'pubDate'))
    const parsedDate = pubRaw ? Date.parse(pubRaw) : NaN
    const publishTime = Number.isFinite(parsedDate) && parsedDate > 0 ? Math.floor(parsedDate / 1000) : 0
    const publishTimeStr = publishTime ? new Date(publishTime * 1000).toISOString() : ''

    const encodedHtml = decodeEntities(extractXmlTag(block, 'content:encoded'))
    const descRaw = decodeEntities(extractXmlTag(block, 'description'))
    const richHtml = encodedHtml.length > descRaw.length ? encodedHtml : descRaw
    const digest = stripTags(descRaw || encodedHtml).slice(0, 180)
    const contentMarkdown = richHtml && richHtml.length > 80 ? htmlToMarkdown(richHtml) : ''

    let cover = ''
    const encImg = block.match(/<(?:enclosure|media:content)[^>]+url=["']([^"']+)["'][^>]*>/i)
    if (encImg) cover = safeHttpUrl(decodeEntities(encImg[1]))
    if (!cover && richHtml) {
      const imgM = richHtml.match(/<img[^>]+src=["']([^"']+)["']/i)
      if (imgM) cover = safeHttpUrl(decodeEntities(imgM[1]))
    }

    items.push({
      id: `${source.id}:${idx + 1}`,
      sourceId: source.id,
      sourceName: source.name,
      sourceTag: source.tag || '',
      channel: source.channel,
      sourceRank: idx + 1,
      title,
      url,
      hotValue: '',
      digest,
      contentMarkdown,
      hasInlineContent: contentMarkdown.length >= 100,
      publishTime,
      publishTimeStr,
      cover,
    })
  })
  return {
    updateTime: items[0]?.publishTimeStr || new Date().toISOString(),
    items,
  }
}

/** 格式化 uapis hot_value 为可读简短标签（如 12500 -> 1.3万）。 */
function formatHotValue(val) {
  if (val == null || val === '') return ''
  const str = String(val).trim()
  if (!str) return ''
  if (/^\d+$/.test(str)) {
    const n = Number(str)
    if (n >= 100000000) return (n / 100000000).toFixed(1) + '亿'
    if (n >= 10000) return (n / 10000).toFixed(1) + '万'
    return String(n)
  }
  return str.slice(0, 20)
}

/** 合并外部信号与超时信号。 */
function withTimeoutSignal(parentSignal, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('请求超时')), timeoutMs)
  const onParentAbort = () => controller.abort(parentSignal.reason)
  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timer)
      controller.abort(parentSignal.reason)
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true })
    }
  }
  const cleanup = () => {
    clearTimeout(timer)
    if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort)
  }
  return { signal: controller.signal, cleanup }
}

/** 读取单个公开数据源。 */
async function fetchSingleSource(source, { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_SOURCE_TIMEOUT_MS, signal } = {}) {
  const { signal: reqSignal, cleanup } = withTimeoutSignal(signal, timeoutMs)
  try {
    if (source.kind === 'rss') {
      const res = await fetchImpl(source.url, {
        signal: reqSignal,
        headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8' },
      })
      if (!res || !res.ok) throw new Error(`HTTP ${res?.status || 'ERR'}`)
      const xml = await res.text()
      const parsed = parseRssFeed(xml, source)
      if (!parsed.items.length) throw new Error('RSS 源返回为空')
      return parsed
    }

    const res = await fetchImpl(UAPIS_HOTBOARD_BASE + encodeURIComponent(source.type), {
      signal: reqSignal,
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    })
    if (!res || !res.ok) throw new Error(`HTTP ${res?.status || 'ERR'}`)
    const data = typeof res.json === 'function' ? await res.json() : JSON.parse(await res.text())
    const rawList = Array.isArray(data?.list) ? data.list : []
    const items = []
    rawList.forEach((entry, idx) => {
      const title = stripTags(entry?.title || '')
      let url = safeHttpUrl(entry?.url || entry?.mobileUrl || entry?.link || '')
      if (!url && title && source.id === 'weread') {
        url = `https://weread.qq.com/web/search/books?keyword=${encodeURIComponent(title)}`
      }
      if (!title || !url) return
      const extra = entry?.extra && typeof entry.extra === 'object' ? entry.extra : {}
      const rawDigest = stripTags(extra.desc || extra.summary || extra.excerpt || extra.content || '').slice(0, 180)
      const digest = rawDigest || (extra.author ? `作者：${stripTags(extra.author).slice(0, 120)}` : '')
      const cover = safeHttpUrl(extra.cover || extra.pic || extra.img || extra.thumbnail || '')
      const rankNum = Number.isInteger(entry?.index) && entry.index > 0 ? entry.index : (idx + 1)
      items.push({
        id: `${source.id}:${rankNum}`,
        sourceId: source.id,
        sourceName: source.name,
        sourceTag: source.tag || '',
        channel: source.channel,
        sourceRank: rankNum,
        title,
        url,
        hotValue: formatHotValue(entry?.hot_value ?? extra.hot ?? ''),
        digest,
        contentMarkdown: '',
        hasInlineContent: false,
        publishTime: 0,
        publishTimeStr: '',
        cover,
      })
    })
    if (!items.length) throw new Error('热榜返回为空')
    return {
      updateTime: String(data?.update_time || new Date().toISOString()),
      items,
    }
  } finally {
    cleanup()
  }
}

/** 清理被更长高频词完全包含的碎片话题词。 */
function pruneSubsumedDiscoverTopics(topics) {
  return topics.filter((t) => !topics.some((other) =>
    other.norm !== t.norm
    && other.norm.length > t.norm.length
    && other.norm.includes(t.norm)
    && other.sourceCount >= t.sourceCount
    && other.articleCount >= Math.ceil(t.articleCount * 0.75)))
}

/** 默认模块级 5 分钟源缓存（sourceId -> { fetchedAt, updateTime, items }）。 */
const defaultSourceCache = new Map()
/** 默认已缓存条目索引（url -> { title, sourceName, digest, contentMarkdown, publishTime, publishTimeStr }），加速 RSS 精读。 */
const defaultArticleHintCache = new Map()

export function createDiscoverCache() {
  return {
    sourceCache: new Map(),
    hintCache: new Map(),
  }
}

export function clearDiscoverCache() {
  defaultSourceCache.clear()
  defaultArticleHintCache.clear()
}

export function getCachedDiscoverArticle(url, hintCache = defaultArticleHintCache) {
  const clean = safeHttpUrl(url)
  return clean ? (hintCache.get(clean) || null) : null
}

/**
 * 聚合拉取并分析全网公开热点榜单与跨平台话题雷达。
 *
 * @param {object} [options]
 * @param {string} [options.channel='ai_tech'] 频道：ai_tech | dev | business | all
 * @param {string} [options.source=''] 指定单个来源 ID（优先于 channel）
 * @param {string} [options.topic=''] 按话题词过滤
 * @param {string} [options.keyword=''] 按关键词过滤
 * @param {number} [options.limit=40] 返回最多条数（1–100）
 * @param {boolean} [options.refresh=false] 是否忽略缓存强制刷新
 * @param {typeof fetch} [options.fetchImpl=globalThis.fetch] 可注入 fetch
 * @param {number} [options.timeoutMs=8000] 单源超时毫秒数
 * @param {number} [options.cacheTtlMs=300000] 缓存有效期毫秒数
 * @param {Map} [options.cache] 可注入源缓存（实例隔离/测试用）
 * @param {Map} [options.hintCache] 可注入文章提示缓存（实例隔离/测试用）
 * @param {number} [options.nowMs=Date.now()] 当前毫秒时间戳
 * @param {AbortSignal} [options.signal] 取消信号
 */
export async function discoverHotArticles({
  channel = 'ai_tech',
  source = '',
  topic = '',
  keyword = '',
  limit = 40,
  refresh = false,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_SOURCE_TIMEOUT_MS,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  cache = defaultSourceCache,
  hintCache = defaultArticleHintCache,
  nowMs = Date.now(),
  signal,
} = {}) {
  const wantSource = String(source || '').trim().toLowerCase()
  const wantChannel = DISCOVER_CHANNELS.some((c) => c.id === channel) ? channel : 'ai_tech'
  const wantTopic = String(topic || '').trim().slice(0, 64).toLowerCase()
  const wantKeyword = String(keyword || '').trim().slice(0, 64).toLowerCase()
  const lim = Math.max(1, Math.min(Number(limit) || 40, 100))

  let targets = []
  if (wantSource) {
    const matched = SOURCE_BY_ID.get(wantSource)
    if (!matched) throw new RangeError(`未知数据源：${wantSource}`)
    targets = [matched]
  } else if (wantChannel === 'all') {
    targets = [...DISCOVER_SOURCES]
  } else {
    targets = DISCOVER_SOURCES.filter((s) => s.channel === wantChannel)
  }

  // 1. 并发拉取各公开源（命中缓存则零网络开销）
  const settled = await Promise.allSettled(targets.map(async (src) => {
    const cached = !refresh && cacheTtlMs > 0 ? cache.get(src.id) : null
    if (cached && (nowMs - cached.fetchedAt) < cacheTtlMs) {
      return { source: src, ...cached, fromCache: true }
    }
    const fresh = await fetchSingleSource(src, { fetchImpl, timeoutMs, signal })
    const entry = { fetchedAt: nowMs, updateTime: fresh.updateTime, items: fresh.items }
    if (cacheTtlMs > 0) cache.set(src.id, entry)
    if (hintCache) {
      for (const it of fresh.items) {
        hintCache.set(it.url, {
          title: it.title,
          sourceName: it.sourceName,
          sourceId: it.sourceId,
          digest: it.digest,
          contentMarkdown: it.contentMarkdown,
          publishTime: it.publishTime,
          publishTimeStr: it.publishTimeStr,
          cover: it.cover,
        })
      }
      if (hintCache.size > 1200) {
        let drop = hintCache.size - 800
        for (const k of hintCache.keys()) {
          hintCache.delete(k)
          if (--drop <= 0) break
        }
      }
    }
    return { source: src, ...entry, fromCache: false }
  }))

  const loadedSources = []
  const failedSources = []
  const rawItems = []
  const seenUrl = new Set()

  settled.forEach((res, idx) => {
    const src = targets[idx]
    if (res.status === 'fulfilled') {
      loadedSources.push({
        id: src.id,
        name: src.name,
        tag: src.tag,
        count: res.value.items.length,
        updateTime: res.value.updateTime,
        fromCache: res.value.fromCache,
      })
      for (const item of res.value.items) {
        if (seenUrl.has(item.url)) continue
        seenUrl.add(item.url)
        rawItems.push(item)
      }
    } else {
      failedSources.push({
        id: src.id,
        name: src.name,
        error: res.reason?.message || String(res.reason || '抓取失败'),
      })
    }
  })

  // 2. 跨平台话题雷达提取
  const topicStats = new Map() // norm -> { norm, label, sources: Set<string>, sourceNames: Set<string>, articleCount, rankSum }
  const enriched = rawItems.map((item) => {
    const tMap = extractTokens(item.title, 3)
    const dMap = item.digest ? extractTokens(item.digest, 1) : new Map()
    const keys = new Set([...tMap.keys(), ...dMap.keys()])
    for (const [norm, info] of tMap) {
      let st = topicStats.get(norm)
      if (!st) {
        st = { norm, label: info.label, sources: new Set(), sourceNames: new Set(), articleCount: 0, rankWeight: 0 }
        topicStats.set(norm, st)
      }
      if (/[A-Z]/.test(info.label) && !/[A-Z]/.test(st.label)) st.label = info.label
      st.sources.add(item.sourceId)
      st.sourceNames.add(item.sourceName)
      st.articleCount += 1
      st.rankWeight += Math.max(1, 21 - item.sourceRank)
    }
    return { ...item, _titleKeys: new Set(tMap.keys()), _allKeys: keys }
  })

  const rawTopics = [...topicStats.values()]
    .filter((st) => st.sources.size >= 2 || st.articleCount >= 2)
    .map((st) => ({
      norm: st.norm,
      label: st.label,
      sourceCount: st.sources.size,
      articleCount: st.articleCount,
      sources: [...st.sourceNames],
      heat: st.sources.size * 20 + st.articleCount * 4 + Math.min(20, Math.round(st.rankWeight / 5)),
    }))
    .sort((a, b) => (b.sourceCount - a.sourceCount) || (b.heat - a.heat) || (b.articleCount - a.articleCount))

  const prunedTopics = pruneSubsumedDiscoverTopics(rawTopics)
  const topicLookup = new Map(prunedTopics.map((t) => [t.norm, t]))
  const hotTopics = prunedTopics.slice(0, 12)

  // 3. 综合透明打分：源榜排名分（最高 60）+ 跨平台共振加分（最高 40）
  const scored = enriched.map((item) => {
    const rankScore = Math.round(60 * Math.exp(-(Math.max(1, item.sourceRank) - 1) / 14))
    let maxSourceCount = 1
    let crossTopicCount = 0
    let topCrossTopic = null
    for (const k of item._titleKeys) {
      const t = topicLookup.get(k)
      if (t && t.sourceCount >= 2) {
        crossTopicCount++
        if (t.sourceCount > maxSourceCount) {
          maxSourceCount = t.sourceCount
          topCrossTopic = t
        }
      }
    }
    const resonanceScore = maxSourceCount >= 2
      ? Math.min(40, (maxSourceCount - 1) * 18 + Math.min(12, crossTopicCount * 4))
      : 0
    const discoverScore = Math.min(100, rankScore + resonanceScore)

    const reasons = [`${item.sourceName} #${item.sourceRank}`]
    if (topCrossTopic) reasons.push(`${topCrossTopic.sourceCount}平台共议·${topCrossTopic.label}`)
    if (item.hotValue) reasons.push(`热度 ${item.hotValue}`)
    if (item.hasInlineContent) reasons.push('含完整摘要')

    return {
      ...item,
      discoverScore,
      isCrossPlatform: maxSourceCount >= 2,
      reasons,
      scoreBreakdown: {
        rank: rankScore,
        resonance: resonanceScore,
      },
    }
  })

  // 4. 话题与关键词过滤
  const isAsciiTopic = wantTopic && /^[a-z0-9.+#-]+$/i.test(wantTopic)
  const filtered = scored.filter((item) => {
    if (wantTopic) {
      if (!item._allKeys.has(wantTopic)) {
        if (isAsciiTopic) return false
        const hay = `${item.title}\n${item.digest}`.toLowerCase()
        if (!hay.includes(wantTopic)) return false
      }
    }
    if (wantKeyword) {
      const hay = `${item.title}\n${item.digest}\n${item.sourceName}`.toLowerCase()
      if (!hay.includes(wantKeyword)) return false
    }
    return true
  })

  // 5. 排序（跨平台热点自然上浮，同分按源榜名次）
  filtered.sort((a, b) =>
    (b.discoverScore - a.discoverScore)
    || (a.sourceRank - b.sourceRank)
    || a.sourceId.localeCompare(b.sourceId))

  const ranked = filtered.slice(0, lim).map((item, idx) => {
    const out = {
      rank: idx + 1,
      id: item.id,
      sourceId: item.sourceId,
      sourceName: item.sourceName,
      sourceTag: item.sourceTag,
      channel: item.channel,
      sourceRank: item.sourceRank,
      title: item.title,
      url: item.url,
      hotValue: item.hotValue,
      digest: item.digest,
      hasInlineContent: item.hasInlineContent,
      publishTime: item.publishTime || null,
      publishTimeStr: item.publishTimeStr || '',
      cover: item.cover || '',
      discoverScore: item.discoverScore,
      isCrossPlatform: item.isCrossPlatform,
      reasons: item.reasons,
      scoreBreakdown: item.scoreBreakdown,
    }
    return out
  })

  // 6. 生成 AI 全网热点研报指令
  const channelLabel = wantSource
    ? (SOURCE_BY_ID.get(wantSource)?.name || wantSource)
    : (DISCOVER_CHANNELS.find((c) => c.id === wantChannel)?.label || '全网热点')
  const briefList = ranked.slice(0, 15)
  const briefLines = [
    `请作为资深科技与商业行业分析师，基于以下「${cleanMdInline(channelLabel)}」全网实时热榜汇总（覆盖 ${loadedSources.length} 个公开平台，精选 Top ${briefList.length} 条），生成一份结构化今日热点研报（包含：1. 跨平台爆发的核心事件 Top 3；2. 行业趋势与值得深挖的选题方向；3. 最值得优先精读的 3 篇及理由）：`,
    '',
  ]
  if (hotTopics.length > 0) {
    briefLines.push('## 跨平台高频热点话题')
    briefLines.push(hotTopics.slice(0, 8).map((t) =>
      `- **${cleanMdInline(t.label)}**（${t.sourceCount} 个平台 · ${t.articleCount} 条：${t.sources.map(cleanMdInline).join(' / ')}）`).join('\n'))
    briefLines.push('')
  }
  briefLines.push('## 全网热点精选榜单')
  briefList.forEach((a) => {
    const tags = a.reasons.length ? ` [${a.reasons.map(cleanMdInline).join(' · ')}]` : ''
    briefLines.push(`${a.rank}. **${cleanMdInline(a.title)}**${tags}`)
    if (a.digest) briefLines.push(`   - 摘要：${cleanMdInline(a.digest)}`)
    briefLines.push(`   - 原文：${cleanMdInline(a.url)}`)
  })

  return {
    channel: wantChannel,
    source: wantSource,
    channels: DISCOVER_CHANNELS,
    availableSources: DISCOVER_SOURCES.map(({ id, name, channel: ch, tag }) => ({ id, name, channel: ch, tag })),
    loadedSources,
    failedSources,
    totalScanned: rawItems.length,
    topics: hotTopics.map(({ label, sourceCount, articleCount, sources, heat }) => ({
      label, sourceCount, articleCount, sources, heat,
    })),
    articles: ranked,
    aiBriefing: briefLines.join('\n'),
    fetchedAt: new Date(nowMs).toISOString(),
  }
}

/** 从响应中安全读取有限字节数（防 OOM）。 */
async function readBoundedText(res, maxBytes = MAX_PUBLIC_HTML_BYTES) {
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader()
    const chunks = []
    let total = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        total += value.byteLength
        if (total > maxBytes) {
          try { await reader.cancel() } catch { /* ignore */ }
          throw new Error('页面体积过大，已中止读取')
        }
        chunks.push(Buffer.from(value))
      }
    }
    return Buffer.concat(chunks).toString('utf8')
  }
  const text = await res.text()
  if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('页面体积过大，已中止读取')
  return text
}

/** 提取从 matchIndex 开始的平衡 <div>...</div> 内部 HTML（正确处理任意层嵌套 <div>）。 */
function extractBalancedTagInner(html, openMatch, tagName = 'div') {
  const start = openMatch.index + openMatch[0].length
  const tokenRe = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, 'gi')
  tokenRe.lastIndex = start
  let depth = 1
  let m
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[1] === '/') {
      depth--
      if (depth === 0) return html.slice(start, m.index)
    } else if (!/\/\s*>$/.test(m[0])) {
      depth++
    }
  }
  return html.slice(start, Math.min(html.length, start + 120000))
}

/** 提取公开网页中的主体 HTML 片段。 */
function extractMainHtml(html) {
  const cleaned = String(html || '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
    .replace(/<(?:nav|header|footer|aside)\b[\s\S]*?<\/(?:nav|header|footer|aside)>/gi, '')

  let best = ''
  let bestLen = 0
  const consider = (frag) => {
    if (!frag) return
    const len = stripTags(frag).length
    if (len > bestLen) {
      best = frag
      bestLen = len
    }
  }

  // 1) 优先匹配常见语义容器（<article> / <main>）
  for (const tag of ['article', 'main']) {
    const openRe = new RegExp(`<${tag}\\b[^>]*>`, 'gi')
    let m
    while ((m = openRe.exec(cleaned)) !== null) {
      consider(extractBalancedTagInner(cleaned, m, tag))
    }
  }

  // 2) 匹配常见文章正文 <div> 容器（带嵌套深度计数，不提前截断）
  const divOpenRe = /<div\b[^>]+(?:id|class)=["'][^"']*(?:article-content|article_content|post-content|entry-content|markdown-body|rich_media_content|detail-content|news_txt|content_views|articleDetailContent)[^"']*["'][^>]*>/gi
  let dm
  while ((dm = divOpenRe.exec(cleaned)) !== null) {
    consider(extractBalancedTagInner(cleaned, dm, 'div'))
  }

  if (bestLen >= 120) return best

  // 3) 回退：收集页面里所有实质段落 <p>
  const paragraphs = [...cleaned.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => m[0])
    .filter((p) => stripTags(p).length >= 18)
  if (paragraphs.length >= 2) return paragraphs.join('\n')
  return best
}

function extractMetaContent(html, attrName, attrVal) {
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']*)["']`, 'i')
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+${attrName}=["']${attrVal}["']`, 'i')
  const m = html.match(re1) || html.match(re2)
  return m ? decodeEntities(m[1]).trim() : ''
}

/**
 * 安全抓取精选公开热榜源的文章正文并转为 Markdown（严格域名白名单 + 禁止任意重定向 SSRF）。
 * 若 RSS 缓存已有完整正文，优先直接返回；若目标站为纯前端渲染/反爬页，优雅回退摘要与原文链接。
 */
export async function fetchPublicArticle(rawUrl, { fetchImpl = globalThis.fetch, timeoutMs = 10000, signal, hint, hintCache = defaultArticleHintCache } = {}) {
  const cleanUrl = safeHttpUrl(rawUrl)
  if (!cleanUrl || !isAllowedPublicUrl(cleanUrl)) {
    throw new RangeError('仅支持精读受信任公开热点源（36氪/量子位/爱范儿/少数派/IT之家/掘金/CSDN/虎嗅/澎湃/知乎/微信读书）文章链接')
  }

  const cachedHint = hint || getCachedDiscoverArticle(cleanUrl, hintCache)
  if (cachedHint?.contentMarkdown && cachedHint.contentMarkdown.length >= 100) {
    return {
      title: cachedHint.title || '全网热点文章',
      author: cachedHint.sourceName || new URL(cleanUrl).hostname,
      publishTime: cachedHint.publishTime || null,
      publishTimeStr: cachedHint.publishTimeStr || '',
      markdown: cachedHint.contentMarkdown,
      sourceUrl: cleanUrl,
      isExternal: true,
      cached: true,
    }
  }

  const { signal: reqSignal, cleanup } = withTimeoutSignal(signal, timeoutMs)
  try {
    let currentUrl = cleanUrl
    let res = null
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      res = await fetchImpl(currentUrl, {
        signal: reqSignal,
        redirect: 'manual',
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9',
        },
      })
      if (res && res.status >= 300 && res.status < 400) {
        const loc = res.headers?.get?.('location')
        if (!loc || hop === MAX_REDIRECTS) throw new Error('重定向次数过多或缺少目标地址')
        const nextUrl = new URL(loc, currentUrl).href
        if (!isAllowedPublicUrl(nextUrl)) throw new RangeError('重定向目标不在允许的公开媒体域名白名单内')
        currentUrl = nextUrl
        continue
      }
      break
    }

    if (!res || !res.ok) {
      if (cachedHint?.digest) {
        return {
          title: cachedHint.title || '全网热点文章',
          author: cachedHint.sourceName || new URL(cleanUrl).hostname,
          publishTime: cachedHint.publishTime || null,
          publishTimeStr: cachedHint.publishTimeStr || '',
          markdown: `> 该站点暂限制直接抓取（HTTP ${res?.status || 'ERR'}），以下为公开摘要，请点击右上角「查看原文」阅读全文。\n\n${cachedHint.digest}`,
          sourceUrl: cleanUrl,
          isExternal: true,
          fallbackOnly: true,
        }
      }
      throw new Error(`源站返回 HTTP ${res?.status || 'ERR'}，请直接点击「查看原文」阅读`)
    }

    const ct = String(res.headers?.get?.('content-type') || '').toLowerCase()
    if (ct && !ct.includes('text/html') && !ct.includes('application/xhtml')) {
      throw new Error('目标链接不是可解析的网页正文')
    }

    const html = await readBoundedText(res)
    const ogTitle = extractMetaContent(html, 'property', 'og:title')
    const tagTitle = stripTags((html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')
    const title = cachedHint?.title || ogTitle || tagTitle || '全网热点文章'
    const ogDesc = extractMetaContent(html, 'property', 'og:description') || extractMetaContent(html, 'name', 'description')
    const authorMeta = extractMetaContent(html, 'name', 'author') || cachedHint?.sourceName || new URL(currentUrl).hostname
    const mainHtml = extractMainHtml(html)
    let markdown = mainHtml ? htmlToMarkdown(mainHtml).trim() : ''

    // 检测反爬/登录拦截/SPA 空壳：不尝试绕过，优雅返回公开摘要并引导查看原文
    // 仅在正文偏短且出现明确拦截提示时判定，避免技术文章提及“实验验证/安全验证”误判
    const looksBlocked = markdown.length < 60
      || (markdown.length < 400 && /(?:人机验证|滑动验证|安全验证|完成验证|请先登录|登录后查看|开启\s*JavaScript|访问受限|环境异常|Access Denied)/i.test(markdown))
    if (looksBlocked) {
      const summary = cachedHint?.digest || ogDesc || ''
      markdown = summary
        ? `> 该来源采用动态渲染或需要站内验证，以下为页面公开摘要，可点击右上角「查看原文」阅读完整正文。\n\n${summary}`
        : '> 该来源采用动态渲染或需要站内验证，请点击右上角「查看原文」直接在浏览器中阅读完整正文。'
      return {
        title,
        author: authorMeta,
        publishTime: cachedHint?.publishTime || null,
        publishTimeStr: cachedHint?.publishTimeStr || '',
        markdown,
        sourceUrl: cleanUrl,
        isExternal: true,
        fallbackOnly: true,
      }
    }

    return {
      title,
      author: authorMeta,
      publishTime: cachedHint?.publishTime || null,
      publishTimeStr: cachedHint?.publishTimeStr || '',
      markdown: markdown.slice(0, 60000),
      sourceUrl: cleanUrl,
      isExternal: true,
      cached: false,
    }
  } finally {
    cleanup()
  }
}
