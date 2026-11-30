/**
 * 微信公众号热门文章自动分析、话题雷达与同题聚合引擎（纯函数、零外部依赖）。
 *
 * 微信公众平台公开接口不提供文章私密阅读量/点赞数，因此采用 4 维真实可验证信号透明打分（0–100）：
 * 1. 跨号话题共振（最高 40 分）：多个不同公众号在时间窗内共同报道同一实体/关键词（最强行业热点信号）
 * 2. 头条推荐位（最高 22 分）：aid 以 _1 结尾或链接 idx=1（公众号编辑钦定的当日主推头条）
 * 3. 发布时效衰减（最高 20 分）：基于发布距今小时数的平滑衰减
 * 4. 内容深度与结构（最高 18 分）：正文长度、摘要完整度、封面图
 *
 * 同时支持：
 * - 自动提取 Top 热点话题词（支持中英文混合、技术名词/品牌名与 2-4 字中文词组）
 * - 同题报道自动去重聚合（基于标题词集 Jaccard 相似度，保留最高分主篇并附带关联报道）
 * - 一键生成面向 AI 的热点研报 Markdown
 */

/** 常见中文停用词与公众号标题套话（不进入热点话题雷达）。 */
const STOPWORDS = new Set([
  '我们', '你们', '他们', '它们', '这个', '那个', '这些', '那些', '什么', '怎么', '如何', '为什么',
  '一个', '一篇', '一种', '一些', '已经', '正在', '可以', '可能', '不是', '没有', '就是', '还是',
  '因为', '所以', '但是', '如果', '虽然', '而且', '以及', '或者', '关于', '通过', '使用', '进行',
  '今天', '昨天', '明天', '最近', '今年', '去年', '最新', '刚刚', '重磅', '突发', '深度', '全面',
  '解析', '详解', '指南', '教程', '分享', '总结', '干货', '推荐', '合集', '盘点', '评测', '体验',
  '实战', '实践', '思考', '观点', '观察', '报告', '分析', '趋势', '未来', '时代', '世界', '中国',
  '问题', '方法', '技巧', '方案', '系统', '平台', '工具', '产品', '功能', '版本', '更新', '发布',
  '上线', '开源', '免费', '终于', '真的', '到底', '居然', '竟然', '原来', '其实', '开始', '结束',
  '文章', '内容', '视频', '图片', '阅读', '点击', '关注', '公众号', '微信', '大家', '所有', '全部',
  '这里', '那里', '这样', '那样', '这么', '那么', '非常', '特别', '比较', '应该', '需要', '必须',
  '第一', '第二', '第三', '史上', '最强', '最佳', '必备', '完整', '彻底', '真正', '核心', '关键',
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'have', 'will', 'what', 'how',
  'why', 'new', 'top', 'best', 'guide', 'into', 'about', 'more', 'most', 'not', 'are', 'was',
  'http', 'https', 'www', 'com', 'cn', 'html', 'mp', 'weixin',
])

/** 从 aid（如 2247485712_1）或链接 query（idx=1）提取推送槽位（1=头条，2=二条…，0=未知）。 */
export function extractSlotIndex(article) {
  const aid = String(article?.aid || '').trim()
  const mAid = aid.match(/_(\d+)$/)
  if (mAid) {
    const n = Number(mAid[1])
    if (Number.isInteger(n) && n >= 1 && n <= 20) return n
  }
  const link = String(article?.link || article?.sourceUrl || '')
  const mIdx = link.match(/[?&]idx=(\d+)/i)
  if (mIdx) {
    const n = Number(mIdx[1])
    if (Number.isInteger(n) && n >= 1 && n <= 20) return n
  }
  return 0
}

/** 规范化 Unix 秒时间戳。 */
function toSec(ts) {
  const n = Number(ts)
  if (!Number.isFinite(n) || n <= 0) return 0
  return n > 1e11 ? Math.floor(n / 1000) : Math.floor(n)
}

const zhSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
  : null

/**
 * 从中英文文本中提取关键词/话题候选：
 * - 英文/数字组合词（如 DeepSeek, GPT-5, Claude, MCP, Agent, NVIDIA, K8s）保留原大小写展示名、按小写归一
 * - 中文优先使用 Node 内置零依赖 Intl.Segmenter('zh-CN') 词粒度切分，避免重叠 n-gram 噪声与长标题截断
 * 返回 Map<normKey, { label, count }>
 */
export function extractTokens(text, weight = 1) {
  const s = String(text || '')
  const map = new Map()
  const add = (norm, label, w) => {
    if (!norm || STOPWORDS.has(norm)) return
    if (/^\d+$/.test(norm)) return
    const prev = map.get(norm)
    if (prev) {
      prev.count += w
      // 优先保留含大写字母的规范拼写（如 DeepSeek / Claude / MCP）
      if (/[A-Z]/.test(label) && !/[A-Z]/.test(prev.label)) prev.label = label
    } else {
      map.set(norm, { label, count: w })
    }
  }

  // 1) 英文 / 技术品牌 / 型号词（长度 >= 2，如 AI / LLM / GPT-4o / DeepSeek / MCP）
  for (const m of s.matchAll(/[A-Za-z][A-Za-z0-9.+#-]{1,23}/g)) {
    const raw = m[0].replace(/[.-]+$/, '')
    if (raw.length < 2) continue
    const norm = raw.toLowerCase()
    add(norm, raw, weight)
  }

  // 2) 中文词切分：优先 Intl.Segmenter 真实中文分词；无 Intl.Segmenter 时退化为短块提取
  if (zhSegmenter) {
    for (const seg of zhSegmenter.segment(s)) {
      if (!seg.isWordLike) continue
      const w = seg.segment.trim()
      if (/^[\u4e00-\u9fff]{2,8}$/.test(w)) {
        add(w, w, weight)
      }
    }
  } else {
    const cjkBlocks = s.match(/[\u4e00-\u9fff]{2,}/g) || []
    for (const block of cjkBlocks) {
      if (block.length <= 4) {
        add(block, block, weight)
      } else {
        for (let i = 0; i <= block.length - 2; i += 2) {
          add(block.slice(i, i + 2), block.slice(i, i + 2), weight * 0.7)
        }
      }
    }
  }
  return map
}

/** 合并两份 token map。 */
function mergeTokenMaps(a, b) {
  const out = new Map()
  for (const [k, v] of a) out.set(k, { label: v.label, count: v.count })
  for (const [k, v] of b) {
    const prev = out.get(k)
    if (prev) prev.count += v.count
    else out.set(k, { label: v.label, count: v.count })
  }
  return out
}

/** 计算标题词集的 Dice 相似度（真实词元切分下要求至少共享 3 个词元且 Dice >= 0.45，避免不同主体误合并）。 */
function isSameStory(setA, setB) {
  if (setA.size < 2 || setB.size < 2) return false
  let inter = 0
  for (const x of setA) if (setB.has(x)) inter++
  if (inter < 3) return false
  const dice = (2 * inter) / (setA.size + setB.size)
  return dice >= 0.45
}

/** 清理被更长高频词完全包含的冗余碎片词（全量比对所有更长候选，避免排序靠前的短词误留）。 */
function pruneSubsumedTopics(topics) {
  return topics.filter((t) => !topics.some((other) =>
    other.norm !== t.norm
    && other.norm.length > t.norm.length
    && other.norm.includes(t.norm)
    && other.accountCount >= t.accountCount
    && other.articleCount >= Math.ceil(t.articleCount * 0.75)))
}

/** 清理单行 Markdown 文本，防止嵌入换行或星号注入破坏 AI 研报格式。 */
function cleanMdInline(s) {
  return String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/\*\*/g, '').trim()
}

/**
 * 自动分析并筛选热门文章与热点话题。
 *
 * @param {object} options
 * @param {Array} options.articles 文章数组（含 id/fakeid/aid/title/link/digest/cover/author/publishTime/hasContent/contentLength/category）
 * @param {Array} [options.subscriptions=[]] 订阅列表（映射 fakeid -> nickname）
 * @param {number} [options.days=7] 时间窗口天数（0 表示全部）
 * @param {string} [options.topic=''] 按指定热点话题过滤
 * @param {boolean} [options.onlyHeadline=false] 仅看头条（idx=1）
 * @param {boolean} [options.onlyCrossAccount=false] 仅看跨号热点（多号同议）
 * @param {boolean} [options.onlyDeep=false] 仅看深度长文（正文 >= 1500 字）
 * @param {boolean} [options.dedupe=true] 是否同题聚合去重
 * @param {number} [options.limit=30] 返回最多篇数
 * @param {number} [options.nowMs=Date.now()] 当前毫秒时间戳（测试可注入）
 */
export function analyzeHotArticles({
  articles = [],
  subscriptions = [],
  days = 7,
  topic = '',
  onlyHeadline = false,
  onlyCrossAccount = false,
  onlyDeep = false,
  dedupe = true,
  limit = 30,
  nowMs = Date.now(),
} = {}) {
  const nowSec = Math.floor(nowMs / 1000)
  const cutoffSec = days > 0 ? nowSec - Number(days) * 86400 : 0
  const subName = new Map((subscriptions || []).map((s) => [String(s.fakeid), s.nickname || s.fakeid]))

  // 1. 时间窗过滤 + 预提取每篇文章的标题词集与综合词集
  const pool = []
  const distinctAccounts = new Set()
  for (const a of Array.isArray(articles) ? articles : []) {
    if (!a || !a.link) continue
    const pt = toSec(a.publishTime)
    if (cutoffSec > 0 && pt > 0 && pt < cutoffSec) continue
    const fid = String(a.fakeid || '')
    if (fid) distinctAccounts.add(fid)
    const titleTokens = extractTokens(a.title || '', 3)
    const digestTokens = extractTokens(a.digest || '', 1)
    const allTokens = mergeTokenMaps(titleTokens, digestTokens)
    pool.push({
      raw: a,
      fakeid: fid,
      nickname: subName.get(fid) || a.author || fid,
      publishTime: pt,
      slotIndex: extractSlotIndex(a),
      titleTokens,
      titleSet: new Set(titleTokens.keys()),
      allTokens,
    })
  }

  // 2. 跨号话题聚合统计
  const termStats = new Map() // norm -> { norm, label, accounts:Set, articles:number, scoreSum:number }
  for (const item of pool) {
    const ageHours = item.publishTime > 0 ? Math.max(0, (nowSec - item.publishTime) / 3600) : 72
    const recency = 1 / Math.pow(ageHours / 24 + 1, 0.45)
    for (const [norm, info] of item.allTokens) {
      let st = termStats.get(norm)
      if (!st) {
        st = { norm, label: info.label, accounts: new Set(), articleCount: 0, weightSum: 0 }
        termStats.set(norm, st)
      } else if (/[A-Z]/.test(info.label) && !/[A-Z]/.test(st.label)) {
        st.label = info.label
      }
      if (item.fakeid) st.accounts.add(item.fakeid)
      st.articleCount += 1
      st.weightSum += Math.min(info.count, 4) * recency
    }
  }

  const multiAccountMode = distinctAccounts.size >= 2
  const rawTopics = [...termStats.values()]
    .filter((t) => (multiAccountMode ? t.accounts.size >= 2 : t.articleCount >= 2))
    .map((t) => ({
      norm: t.norm,
      label: t.label,
      accountCount: t.accounts.size,
      articleCount: t.articleCount,
      heat: Math.round((t.accounts.size * 18 + t.articleCount * 6 + t.weightSum * 5) * 10) / 10,
    }))
    .sort((a, b) => (b.accountCount - a.accountCount) || (b.heat - a.heat) || (b.articleCount - a.articleCount))

  const prunedTopics = pruneSubsumedTopics(rawTopics)
  const hotTopics = prunedTopics.slice(0, 12)
  // 用全量合格话题建立查找表，避免 Top 12 截断导致第 13+ 个跨号热点被漏算或过滤掉
  const topicLookup = new Map(prunedTopics.map((t) => [t.norm, t]))

  // 3. 逐篇多维度透明打分（总分 0-100）
  const scored = pool.map((item) => {
    const a = item.raw
    const reasons = []

    // 3.1 跨号热点共振（最高 40 分）
    const matchedTopics = []
    let maxAccountResonance = 0
    for (const norm of item.allTokens.keys()) {
      const hit = topicLookup.get(norm)
      if (hit) {
        matchedTopics.push(hit)
        if (hit.accountCount > maxAccountResonance) maxAccountResonance = hit.accountCount
      }
    }
    matchedTopics.sort((x, y) => (y.accountCount - x.accountCount) || (y.heat - x.heat))
    const topMatched = matchedTopics.slice(0, 3)
    let resonanceScore = 0
    if (topMatched.length > 0) {
      if (maxAccountResonance >= 2) {
        resonanceScore = Math.min(40, 16 + (maxAccountResonance - 1) * 10 + (topMatched.length - 1) * 4)
        reasons.push(`${maxAccountResonance}个号同议 · ${topMatched[0].label}`)
      } else {
        resonanceScore = Math.min(20, 10 + topMatched[0].articleCount * 3)
        reasons.push(`高频话题 · ${topMatched[0].label}`)
      }
    }

    // 3.2 头条位权重（最高 22 分）
    let headlineScore = 0
    const isHeadline = item.slotIndex === 1
    if (isHeadline) {
      headlineScore = 22
      reasons.push('头条')
    } else if (item.slotIndex === 2) {
      headlineScore = 10
    } else if (item.slotIndex > 2) {
      headlineScore = 4
    } else {
      // 无法判断槽位（如单篇剪藏）给中性分
      headlineScore = 8
    }

    // 3.3 时效衰减（最高 20 分）
    const ageHours = item.publishTime > 0 ? Math.max(0, (nowSec - item.publishTime) / 3600) : 168
    let freshnessScore = 4
    if (ageHours <= 24) {
      freshnessScore = 20
      reasons.push('24h新发')
    } else if (ageHours <= 72) {
      freshnessScore = 15
      reasons.push('近3天')
    } else if (ageHours <= 168) {
      freshnessScore = 10
    } else if (ageHours <= 720) {
      freshnessScore = 6
    }

    // 3.4 内容深度与结构质量（最高 18 分）
    const contentLen = Math.max(0, Number(a.contentLength) || (typeof a.content === 'string' ? a.content.length : 0))
    const isDeep = contentLen >= 1500
    let depthScore = 0
    if (contentLen >= 3000) {
      depthScore += 14
      reasons.push(`深度长文 ${(contentLen / 1000).toFixed(1)}k字`)
    } else if (contentLen >= 1500) {
      depthScore += 10
      reasons.push(`深度长文 ${(contentLen / 1000).toFixed(1)}k字`)
    } else if (contentLen >= 600) {
      depthScore += 6
    } else if (a.hasContent) {
      depthScore += 4
    }
    if (a.digest && String(a.digest).trim().length >= 20) depthScore += 2
    if (a.cover) depthScore += 2
    depthScore = Math.min(18, depthScore)

    const score = Math.min(100, Math.round(resonanceScore + headlineScore + freshnessScore + depthScore))
    const isCrossAccount = maxAccountResonance >= 2

    return {
      ...a,
      nickname: item.nickname,
      slotIndex: item.slotIndex,
      isHeadline,
      isCrossAccount,
      isDeep,
      contentLength: contentLen,
      hotScore: score,
      scoreBreakdown: {
        resonance: resonanceScore,
        headline: headlineScore,
        freshness: freshnessScore,
        depth: depthScore,
      },
      reasons,
      matchedTopics: topMatched.map((t) => t.label),
      _titleSet: item.titleSet,
      _allKeys: new Set(item.allTokens.keys()),
    }
  })

  // 4. 筛选过滤（纯英文词按精确词元匹配，避免搜 AI 误命中 email/main/daily）
  const wantTopic = String(topic || '').trim().toLowerCase()
  const isAsciiToken = /^[a-z0-9.+#-]+$/.test(wantTopic)
  let filtered = scored.filter((item) => {
    if (onlyHeadline && !item.isHeadline) return false
    if (onlyCrossAccount && !item.isCrossAccount) return false
    if (onlyDeep && !item.isDeep) return false
    if (wantTopic) {
      if (item._allKeys.has(wantTopic)) return true
      if (isAsciiToken) return false
      const hay = `${item.title || ''}\n${item.digest || ''}`.toLowerCase()
      if (!hay.includes(wantTopic)) return false
    }
    return true
  })

  // 5. 按热度分倒序，同分按发布时间倒序
  filtered.sort((a, b) => (b.hotScore - a.hotScore) || ((b.publishTime || 0) - (a.publishTime || 0)))

  // 6. 可选同题聚合去重：使用词元倒排索引加速，仅比较共享词元的主篇，避免 O(N^2) 阻塞事件循环
  const lim = Math.max(1, Math.min(Number(limit) || 30, 100))
  let finalItems = filtered
  if (dedupe && filtered.length > 1) {
    const primaries = []
    const tokenIndex = new Map() // token -> primary[]
    for (const cand of filtered) {
      const candidatePrimaries = new Set()
      for (const tok of cand._titleSet) {
        const bucket = tokenIndex.get(tok)
        if (bucket) for (const p of bucket) candidatePrimaries.add(p)
      }
      let merged = false
      for (const p of candidatePrimaries) {
        if (p.link === cand.link) { merged = true; break }
        if (isSameStory(p._titleSet, cand._titleSet)) {
          p.related.push({
            title: cand.title || '',
            nickname: cand.nickname || '',
            link: cand.link || '',
            publishTime: cand.publishTime || null,
            hotScore: cand.hotScore,
          })
          merged = true
          break
        }
      }
      if (!merged) {
        const entry = { ...cand, related: [] }
        primaries.push(entry)
        for (const tok of cand._titleSet) {
          let bucket = tokenIndex.get(tok)
          if (!bucket) { bucket = []; tokenIndex.set(tok, bucket) }
          bucket.push(entry)
        }
      }
    }
    finalItems = primaries
  } else {
    finalItems = filtered.map((x) => ({ ...x, related: [] }))
  }

  const ranked = finalItems.slice(0, lim).map((item, idx) => {
    const clean = { ...item, rank: idx + 1, relatedCount: item.related.length }
    delete clean._titleSet
    delete clean._allKeys
    return clean
  })
  // 只统计可见榜单里实际折叠的同题报道数，与界面展示严格一致
  const clusteredCount = ranked.reduce((sum, a) => sum + (a.relatedCount || 0), 0)

  // 7. 生成 AI 热点研报 Markdown（单行清理防换行/标题注入，件数与实际列出条数严格一致）
  const safeDays = Math.max(0, Math.min(365, Number(days) || 0))
  const windowLabel = safeDays > 0 ? `近 ${safeDays} 天` : '全部时间'
  const briefList = ranked.slice(0, 15)
  const briefingLines = [
    `请作为资深行业分析师，基于以下「${windowLabel}」微信公众号热点雷达筛选出的 Top ${briefList.length} 热门文章与高频话题，为我生成一份结构化热点研报（包含：1. 核心热点趋势 Top 3；2. 跨号共振事件拆解；3. 必读精推 3 篇及推荐理由）：`,
    '',
  ]
  if (hotTopics.length > 0) {
    briefingLines.push('## 高频热点话题')
    briefingLines.push(hotTopics.slice(0, 8).map((t) => `- **${cleanMdInline(t.label)}**（${t.accountCount} 个公众号 · ${t.articleCount} 篇文章）`).join('\n'))
    briefingLines.push('')
  }
  briefingLines.push('## 热门文章榜单')
  briefList.forEach((a) => {
    const tags = a.reasons.length ? ` [${a.reasons.map(cleanMdInline).join(' / ')}]` : ''
    const rel = a.relatedCount > 0 ? `（另有 ${a.relatedCount} 篇同题报道）` : ''
    briefingLines.push(`${a.rank}. **${cleanMdInline(a.title) || '（无标题）'}** — ${cleanMdInline(a.nickname)} · 热度 ${a.hotScore}${tags}${rel}`)
    if (a.digest) briefingLines.push(`   - 摘要：${cleanMdInline(a.digest)}`)
    briefingLines.push(`   - 链接：${cleanMdInline(a.link)}`)
  })

  return {
    windowDays: safeDays,
    totalScanned: pool.length,
    accountCount: distinctAccounts.size,
    clusteredCount,
    topics: hotTopics.map(({ label, accountCount, articleCount, heat }) => ({ label, accountCount, articleCount, heat })),
    articles: ranked,
    aiBriefing: briefingLines.join('\n'),
  }
}
