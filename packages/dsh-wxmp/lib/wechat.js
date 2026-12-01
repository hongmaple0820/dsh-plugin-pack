/**
 * 微信公众平台接口的纯逻辑层（无 Cordis 依赖、无全局状态）。
 *
 * 所有请求经注入的 fetchImpl（参数 { fetchImpl, timeoutMs, signal }），便于单测。
 * 端点依据 mp.weixin.qq.com 逆向分析结果：
 * - searchbiz：搜索公众号
 * - appmsgpublish：历史文章列表，publish_page / publish_info 是双层 JSON 字符串
 * - authorinfo：账号认证信息
 * - 文章页：无 cookie 抓正文，标题/作者/时间/正文多层正则兜底
 */

export const BASE = 'https://mp.weixin.qq.com'

/** 微信后台浏览器 UA（公众平台页面要求，缺失会被风控）。 */
export const WXMP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

/** 登录已过期（ret=-1 / 200003 invalid session / 200040 invalid csrf token）。 */
export class LoginExpiredError extends Error {
  constructor(message = '微信公众平台登录已过期，请重新扫码登录') {
    super(message)
    this.name = 'LoginExpiredError'
  }
}

/** fakeid 无效（ret=200002）。 */
export class InvalidFakeidError extends Error {
  constructor(fakeid) {
    super('fakeid 无效：' + (fakeid ?? '') + '（微信返回 200002 / invalid arg）')
    this.name = 'InvalidFakeidError'
  }
}

/** 微信接口频控（ret=200013 freq control）。 */
export class FreqControlError extends Error {
  constructor(message = '触发微信接口频控（ret=200013 freq control）：当前公众号文章列表接口暂时受限，请等待 30–60 分钟后再试；期间仍可直接粘贴文章链接阅读') {
    super(message)
    this.name = 'FreqControlError'
    this.code = 'freq_control'
  }
}

/** 触发微信文章页安全验证（可重试，需在浏览器完成验证）。 */
export class CaptchaRequiredError extends Error {
  constructor(url = '') {
    super('触发微信安全验证（环境异常），请在浏览器打开原文链接完成验证后重试')
    this.name = 'CaptchaRequiredError'
    this.code = 'captcha_required'
    this.verifyUrl = url
  }
}

/** 文章在微信侧永久不可用（已删除/违规/隐私设置/辟谣）。 */
export class ArticleUnavailableError extends Error {
  constructor(reason = '内容暂时无法查看') {
    super('文章不可用：' + reason)
    this.name = 'ArticleUnavailableError'
    this.code = 'unavailable'
    this.reason = reason
  }
}

/* ---------------------------------------------------------------- 校验 */

function assertNonEmpty(value, name) {
  if (value === undefined || value === null || String(value).trim() === '') {
    throw new RangeError('参数 ' + name + ' 必填')
  }
  return String(value)
}

function pickInt(value, { min, max, def }, name) {
  if (value === undefined || value === null || value === '') return def
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new RangeError('参数 ' + name + ' 必须是 ' + min + '-' + max + ' 之间的整数')
  }
  return n
}

/* ---------------------------------------------------------------- 请求封装 */

/**
 * 统一 GET 请求：拼 query、带 UA/Cookie、解析 JSON（f=json）或返回文本。
 * @param {object} opts { url, query?, credentials?{token,cookie}, headers? }
 * @param {object} ctx 注入项 { fetchImpl, timeoutMs, signal }
 * @returns {Promise<{status:number, text:string, json:object|null}>}
 */
export async function requestWechat(url, { query, credentials, headers } = {}, ctx = {}) {
  const { fetchImpl, timeoutMs = 15000, signal } = ctx
  if (typeof fetchImpl !== 'function') {
    throw new Error('缺少 fetchImpl：请通过 ctx 注入（纯逻辑层不访问全局 fetch）')
  }
  const full = url.startsWith('http') ? url : BASE + url
  const u = new URL(full)
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null) u.searchParams.set(k, String(v))
  }
  const h = { 'User-Agent': WXMP_UA, ...(headers || {}) }
  if (credentials?.cookie) h.Cookie = credentials.cookie
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), timeoutMs)
  const onOuter = () => ac.abort()
  if (signal) {
    if (signal.aborted) { clearTimeout(timer); throw new Error('请求已取消') }
    signal.addEventListener('abort', onOuter, { once: true })
  }
  try {
    const res = await fetchImpl(u.toString(), { method: 'GET', headers: h, redirect: 'manual', signal: ac.signal })
    // 同时保留原始字节与文本：text() 是 UTF-8 解码，二进制（登录二维码图片）经它会损坏。
    const buf = typeof res.arrayBuffer === 'function' ? await res.arrayBuffer() : null
    const text = buf ? new TextDecoder('utf-8', { fatal: false }).decode(buf) : String(res.text)
    let json = null
    const t = text.trim()
    if (t.startsWith('{') || t.startsWith('[')) {
      try { json = JSON.parse(t) } catch { /* 容忍非 JSON */ }
    }
    return { status: res.status, headers: res.headers, text, json, buf }
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onOuter)
  }
}

/** 校验 ret 字段并抛出对应错误（LoginExpiredError / InvalidFakeidError / FreqControlError）。 */
function assertRet(json, label) {
  if (!json) throw new Error(label + '：返回不是合法 JSON')
  const ret = json.base_resp?.ret ?? json.ret
  if (ret === 0) return
  const errMsg = String(json.base_resp?.err_msg ?? json.err_msg ?? '')
  if (ret === 200013 || /freq\s*control/i.test(errMsg)) throw new FreqControlError()
  if (ret === -1 || ret === 200003 || ret === 200040 || /invalid\s*session|csrf/i.test(errMsg)) {
    throw new LoginExpiredError()
  }
  if (ret === 200002) throw new InvalidFakeidError(errMsg)
  throw new Error(label + '失败：ret=' + ret + '，err_msg=' + (errMsg || '未知'))
}

/** 深层字段可能是 JSON 字符串，安全解析。 */
export function parseMaybeJson(v) {
  if (v === undefined || v === null) return null
  if (typeof v === 'object') return v
  try { return JSON.parse(v) } catch { return null }
}

/* ---------------------------------------------------------------- 接口 */

/**
 * 搜索公众号。GET /cgi-bin/searchbiz?action=search_biz
 * @returns {Promise<{list:{fakeid,nickname,alias,roundHeadImg,serviceType}[], total:number}>}
 */
export async function searchBiz({ query, begin = 0, count = 5, credentials } = {}, ctx = {}) {
  const q = assertNonEmpty(query, 'query')
  const b = pickInt(begin, { min: 0, max: 1e9, def: 0 }, 'begin')
  const c = pickInt(count, { min: 1, max: 20, def: 5 }, 'count')
  const cred = credentials ?? ctx.credentials
  const res = await requestWechat('/cgi-bin/searchbiz', {
    query: {
      action: 'search_biz',
      token: cred?.token,
      lang: 'zh_CN',
      f: 'json',
      ajax: 1,
      random: Math.random().toString(36).slice(2),
      query: q,
      begin: b,
      count: c,
    },
    // credentials 既可放第一个参数（index.js 的调用形态），也可放 ctx（poll.js/测试的形态）。
    credentials: credentials ?? ctx.credentials,
    headers: { Referer: BASE + '/' },
  }, ctx)
  assertRet(res.json, '搜索公众号')
  const list = Array.isArray(res.json.list) ? res.json.list : []
  return {
    list: list.map((it) => ({
      fakeid: it.fakeid,
      nickname: it.nickname,
      alias: it.alias ?? '',
      roundHeadImg: it.round_head_img ?? '',
      serviceType: it.service_type ?? 0,
    })),
    total: res.json.total ?? list.length,
  }
}

/**
 * 公众号历史文章列表。GET /cgi-bin/appmsgpublish?sub=list|search
 * publish_page 与每个 publish_list[].publish_info 都是 JSON 字符串，需双层解析。
 * @returns {Promise<{articles:{aid,title,link,updateTime,createTime,digest,cover,author}[], nextBegin:number, hasMore:boolean}>}
 */
export async function listArticles({ fakeid, begin = 0, count = 10, keyword = '', credentials } = {}, ctx = {}) {
  const fid = assertNonEmpty(fakeid, 'fakeid')
  const b = pickInt(begin, { min: 0, max: 1e9, def: 0 }, 'begin')
  const c = pickInt(count, { min: 1, max: 100, def: 10 }, 'count')
  const isSearch = String(keyword ?? '') !== ''
  const cred = credentials ?? ctx.credentials
  const res = await requestWechat('/cgi-bin/appmsgpublish', {
    query: {
      sub: isSearch ? 'search' : 'list',
      search_field: isSearch ? '7' : 'null',
      begin: b,
      count: c,
      query: isSearch ? String(keyword) : '',
      fakeid: fid,
      type: '101_1',
      free_publish_type: 1,
      sub_action: 'list_ex',
      token: cred?.token,
      lang: 'zh_CN',
      f: 'json',
      ajax: 1,
    },
    credentials: cred,
    headers: { Referer: BASE + '/' },
  }, ctx)
  assertRet(res.json, '拉取文章列表')
  const page = parseMaybeJson(res.json.publish_page) || {}
  const publishList = Array.isArray(page.publish_list) ? page.publish_list : []
  const articles = []
  for (const item of publishList) {
    const info = parseMaybeJson(item.publish_info)
    const msgs = info?.appmsgex
    if (Array.isArray(msgs)) {
      for (const m of msgs) {
        articles.push({
          aid: m.aid,
          title: m.title ?? '',
          link: m.link ?? '',
          updateTime: m.update_time,
          createTime: m.create_time,
          digest: m.digest ?? '',
          cover: m.cover ?? '',
          author: m.author ?? '',
        })
      }
    }
  }
  const total = Number(page.total_count ?? 0)
  return {
    articles,
    total,
    nextBegin: b + c,
    hasMore: articles.length > 0 && (page.is_continue === 1 || (total > 0 && b + publishList.length < total)),
  }
}

/**
 * 账号认证信息。GET /mp/authorinfo?wxtoken=777&biz=fakeid&__biz=fakeid&x5=0&f=json
 * @returns {Promise<{identityName:string,isVerify:boolean,verifyType:number,originalCount:number}>}
 */
export async function accountInfo({ fakeid, credentials } = {}, ctx = {}) {
  const fid = assertNonEmpty(fakeid, 'fakeid')
  const res = await requestWechat('/mp/authorinfo', {
    query: { wxtoken: '777', biz: fid, __biz: fid, x5: '0', f: 'json' },
    credentials: credentials ?? ctx.credentials,
    headers: { Referer: BASE + '/', Origin: BASE },
  }, ctx)
  assertRet(res.json, '查询账号信息')
  const d = res.json
  const verifyType = Number(d.is_verify ?? 0)
  return {
    identityName: d.identity_name ?? '',
    isVerify: Boolean(verifyType),
    verifyType,
    originalCount: Number(d.original_article_count ?? 0),
  }
}

/* ---------------------------------------------------------------- 免频控合集（appmsgalbum）与微信读书备用通道 */

/** 构造合集订阅的唯一 fakeid：album:<biz>:<albumId>。 */
export function makeAlbumFakeid(biz, albumId) {
  const b = String(biz || '').trim()
  const a = String(albumId || '').trim()
  if (!/^[A-Za-z0-9+/=_-]{6,64}$/.test(b) || !/^\d{6,30}$/.test(a)) {
    throw new RangeError('合集参数非法：需要有效的 __biz 与数字 album_id')
  }
  return `album:${b}:${a}`
}

/** 解析合集 fakeid，非合集返回 null。 */
export function parseAlbumFakeid(fakeid) {
  const s = String(fakeid || '').trim()
  const m = s.match(/^album:([A-Za-z0-9+/=_-]{6,64}):(\d{6,30})$/)
  return m ? { biz: m[1], albumId: m[2] } : null
}

export function isAlbumFakeid(fakeid) {
  return parseAlbumFakeid(fakeid) !== null
}

/** 严格校验微信公众号链接（仅允许 https/http 的 mp.weixin.qq.com，无自定义端口与认证信息，防 SSRF）。 */
export function safeWechatArticleUrl(raw) {
  const clean = decodeEntities(String(raw || '')).replace(/\\x26amp;/g, '&').replace(/\\x26/g, '&').replace(/#rd$/i, '').trim()
  if (!clean) return ''
  try {
    const u = new URL(clean)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    if (u.hostname.toLowerCase() !== 'mp.weixin.qq.com') return ''
    if (u.port || u.username || u.password) return ''
    u.protocol = 'https:'
    return u.href
  } catch {
    return ''
  }
}

/** 校验 HTTP Cookie 头值是否安全（禁止 CR/LF、控制字符与非 ASCII 字符）。 */
export function isSafeHeaderCookie(raw) {
  const s = String(raw || '').trim()
  if (!s || s.length > 4096) return false
  return !/[\x00-\x1f\x7f]|[^\x20-\x7e]/.test(s)
}

/** 解析微信合集/专辑链接（mp.weixin.qq.com/mp/appmsgalbum?__biz=...&album_id=...）。 */
export function parseAlbumUrl(rawUrl) {
  const s = String(rawUrl || '').trim()
  if (!s) return null
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (u.hostname.toLowerCase() !== 'mp.weixin.qq.com') return null
    if (u.port || u.username || u.password) return null
    if (u.pathname.replace(/\/+$/, '').toLowerCase() !== '/mp/appmsgalbum') return null
    const biz = (u.searchParams.get('__biz') || '').trim()
    const albumId = (u.searchParams.get('album_id') || '').trim()
    if (!/^[A-Za-z0-9+/=_-]{6,64}$/.test(biz) || !/^\d{6,30}$/.test(albumId)) return null
    return { biz, albumId }
  } catch {
    return null
  }
}

/**
 * 从微信公众号公开「合集/专辑」接口拉取文章列表（免登录、免 Cookie、不触发 200013 频控）。
 * GET /mp/appmsgalbum?action=getalbum&__biz=...&album_id=...&count=10&f=json
 */
export async function fetchAlbumArticles({
  biz,
  albumId,
  beginMsgid = '',
  beginItemidx = '',
  count = 10,
} = {}, ctx = {}) {
  const b = assertNonEmpty(biz, 'biz')
  const aid = assertNonEmpty(albumId, 'albumId')
  if (!/^[A-Za-z0-9+/=_-]{6,64}$/.test(b)) throw new RangeError('参数 biz 格式非法')
  if (!/^\d{6,30}$/.test(aid)) throw new RangeError('参数 albumId 必须为数字')
  const c = Math.max(1, Math.min(Number(count) || 10, 20))
  const query = {
    action: 'getalbum',
    __biz: b,
    album_id: aid,
    count: c,
    f: 'json',
  }
  const cleanMsgid = String(beginMsgid || '').trim()
  const cleanItemidx = String(beginItemidx || '').trim()
  if (cleanMsgid) {
    if (!/^\d{1,30}$/.test(cleanMsgid)) throw new RangeError('参数 beginMsgid 必须为数字')
    query.begin_msgid = cleanMsgid
    if (cleanItemidx) {
      if (!/^\d{1,10}$/.test(cleanItemidx)) throw new RangeError('参数 beginItemidx 必须为数字')
      query.begin_itemidx = cleanItemidx
    }
  }
  const res = await requestWechat('/mp/appmsgalbum', {
    query,
    headers: { Referer: BASE + '/' },
  }, ctx)
  assertRet(res.json, '拉取合集文章列表')
  const resp = res.json?.getalbum_resp || {}
  const rawList = Array.isArray(resp.article_list) ? resp.article_list : (resp.article_list ? [resp.article_list] : [])
  const albumTitle = decodeEntities(String(resp.base_info?.title || '').trim())
  const articles = rawList
    .filter((a) => a && (a.url || a.title))
    .map((a) => {
      const safeLink = safeWechatArticleUrl(a.url || '')
      const ts = Number(a.create_time) || 0
      const msgid = String(a.msgid || '')
      const itemidx = String(a.itemidx || '1')
      return {
        aid: msgid ? `${msgid}_${itemidx}` : String(a.key || ''),
        msgid,
        itemidx,
        title: decodeEntities(String(a.title || '').trim()),
        link: safeLink,
        updateTime: ts,
        createTime: ts,
        publishTime: ts,
        digest: '',
        cover: safeHttpUrl(a.cover_img_1_1 || a.cover || '', true),
        author: albumTitle,
      }
    })
    .filter((a) => Boolean(a.link))
  const last = articles[articles.length - 1]
  const continueFlag = String(resp.continue_flag ?? '0') === '1'
  return {
    albumTitle,
    biz: b,
    albumId: aid,
    articles,
    total: Number(resp.base_info?.article_count || articles.length),
    hasMore: continueFlag && articles.length > 0 && Boolean(last?.msgid),
    nextBeginMsgid: last?.msgid || '',
    nextBeginItemidx: last?.itemidx || '',
  }
}

/**
 * 微信读书（WeRead）备用公众号增量接口：当 mp.weixin.qq.com 返回 200013 时，
 * 若用户提供了微信读书 Cookie（含 wr_vid / wr_skey），尝试读取目标公众号最新一期文章。
 */
export async function fetchWeReadLatest({ fakeid, wereadCookie } = {}, ctx = {}) {
  const fid = assertNonEmpty(fakeid, 'fakeid')
  const ck = String(wereadCookie || '').trim()
  if (!ck) throw new RangeError('缺少微信读书 Cookie')
  if (!isSafeHeaderCookie(ck)) throw new RangeError('微信读书 Cookie 包含非法控制字符或非 ASCII 字符')
  let bizNum = ''
  try {
    const decoded = Buffer.from(fid, 'base64').toString('utf8').trim()
    if (/^\d{6,20}$/.test(decoded)) bizNum = decoded
  } catch { /* ignore */ }
  if (!bizNum) throw new RangeError('无法从 fakeid 解析微信读书书号')
  const fetchImpl = ctx.fetchImpl
  if (typeof fetchImpl !== 'function') throw new Error('缺少 fetchImpl')
  const url = `https://weread.qq.com/api/mp/cover?bookId=MP_WXS_${encodeURIComponent(bizNum)}`
  const ac = new AbortController()
  const onParentAbort = () => ac.abort()
  if (ctx.signal) {
    if (ctx.signal.aborted) ac.abort()
    else ctx.signal.addEventListener('abort', onParentAbort, { once: true })
  }
  const timer = setTimeout(() => ac.abort(), Number(ctx.timeoutMs) > 0 ? Number(ctx.timeoutMs) : 15000)
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'manual',
      signal: ac.signal,
      headers: {
        'User-Agent': WXMP_UA,
        Referer: 'https://weread.qq.com/',
        Cookie: ck,
        Accept: 'application/json',
      },
    })
    const text = typeof res.text === 'function' ? await res.text() : ''
    let data = null
    try { data = JSON.parse(text) } catch { data = null }
    if (!res.ok || !data || data.errCode || data.errcode) {
      const code = Number(data?.errCode ?? data?.errcode ?? 0)
      const msg = data?.errMsg || data?.errmsg || data?.data?.errmsg || `HTTP ${res.status}`
      const err = new Error(`微信读书备用通道不可用：${msg}`)
      if (res.status === 401 || code === -2010 || code === -2012 || /login/i.test(String(msg))) {
        err.authFailed = true
      }
      throw err
    }
    const items = Array.isArray(data?.items) ? data.items : (data?.title ? [data] : [])
    const articles = items
      .map((it) => {
        const safe = safeWechatArticleUrl(it?.url || it?.contentUrl || it?.link || '')
        if (!safe || !it?.title) return null
        const ts = Number(it.publishTime || it.createTime || it.updateTime || 0)
        return {
          aid: String(it.reviewId || it.id || ''),
          title: decodeEntities(String(it.title).trim()),
          link: safe,
          publishTime: ts > 1e11 ? Math.floor(ts / 1000) : ts,
          updateTime: ts > 1e11 ? Math.floor(ts / 1000) : ts,
          digest: decodeEntities(String(it.abstract || it.digest || '').trim()),
          cover: safeHttpUrl(it.cover || '', true),
          author: decodeEntities(String(it.author || '').trim()),
        }
      })
      .filter(Boolean)
    return { articles, source: 'weread' }
  } finally {
    clearTimeout(timer)
    if (ctx.signal) ctx.signal.removeEventListener('abort', onParentAbort)
  }
}

/* ---------------------------------------------------------------- 文章页解析 */

/** 检测微信安全验证页面（环境异常，可重试）。 */
export function isVerificationPage(html) {
  if (typeof html !== 'string' || !html) return false
  return html.includes('环境异常') && (html.includes('完成验证后即可继续访问') || html.includes('去验证'))
}

/** 检测文章永久不可用原因（已删除 / 违规 / 隐私设置 / 暂时无法查看 / 辟谣）；正常或可重试返回 null。 */
export function getUnavailableReason(html) {
  if (typeof html !== 'string' || !html) return null
  if (isVerificationPage(html)) return null
  if (html.includes('该内容已被发布者删除') || html.includes('内容已删除')) return '已被发布者删除'
  if (html.includes('此内容因违规无法查看') || html.includes('接相关投诉，此内容违反')) return '因违规无法查看'
  if (html.includes('涉嫌违反相关法律法规和政策')) return '涉嫌违规被限制'
  if (html.includes('此内容发送失败无法查看')) return '发送失败无法查看'
  if (html.includes('该文章已被第三方辟谣')) return '已被第三方辟谣'
  if (/<title>\s*该内容暂时无法查看\s*<\/title>/i.test(html)) return '暂时无法查看'
  // 隐私设置页：空 Vue 壳 + 空 title + 无正文容器（10-30KB）
  const hasContentContainer = /id=["'](?:js_content|page-content)["']|class=["'][^"']*rich_media_content/i.test(html)
  if (!hasContentContainer && html.includes('<div id="app"></div>') && /<title>\s*<\/title>/i.test(html) && html.length >= 4000 && html.length <= 40000) {
    return '根据作者隐私设置不可查看'
  }
  return null
}

/** JsDecode 字符串反转义（\xNN + 双重 HTML 实体）。 */
function unescapeJsDecode(s) {
  const unhex = String(s || '').replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  return decodeEntities(decodeEntities(unhex)).replace(/\\n/g, '\n')
}

/** 提取 item_show_type（'0' | '7' | '8' | '10' | null）。 */
function getItemShowType(html) {
  const m = html.match(/window\.item_show_type\s*=\s*['"](\d+)['"]/)
  return m ? m[1] : null
}

/** 检测音频文章（严格匹配 HTML 标签，避免误判 JS 代码）。 */
function isAudioMessage(html) {
  return html.includes('<mpvoice')
    || /<mp-common-mpaudio[^>]*>/i.test(html)
    || /<div[^>]+id=["']js_editor_audio[^"']*["']/i.test(html)
}

const WX_IMAGE_HOSTS = new Set(['mmbiz.qpic.cn', 'mmbiz.qlogo.cn', 'wx.qlogo.cn'])

/** HTML 属性/文本转义，防止合成 HTML 时注入标签或破坏正文。 */
function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 校验并规范化图片 URL（仅允许 http/https，可选限制微信 CDN 域名）。 */
function safeHttpUrl(raw, wxOnly = false) {
  const clean = String(raw || '').replace(/\\x26amp;/g, '&').replace(/\\x26/g, '&').trim()
  if (!clean) return ''
  try {
    const u = new URL(clean)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    if (wxOnly && !WX_IMAGE_HOSTS.has(u.hostname)) return ''
    return u.href
  } catch {
    return ''
  }
}

/** 提取 item_show_type=8 图文消息（小绿书多图+短文）。 */
function extractImageText(html) {
  const images = []
  const addImg = (u) => {
    const clean = safeHttpUrl(u, true)
    if (clean && !images.includes(clean)) images.push(clean)
  }
  const simpleIdx = html.indexOf('picture_page_info_list = [')
  if (simpleIdx >= 0) {
    const block = extractBracketBlock(html, html.indexOf('[', simpleIdx))
    for (const part of block.split(/\n\s{2,12}\{/).slice(1)) {
      const m = part.match(/cdn_url:\s*['"]([^'"]+)['"]/)
      if (m) addImg(m[1])
    }
  }
  if (!images.length) {
    const jsd = html.match(/picture_page_info_list:\s*\[/)
    if (jsd && jsd.index != null) {
      const block = extractBracketBlock(html, jsd.index + jsd[0].length - 1)
      for (const part of block.split(/\n\s{4,32}\{(?=\s*\n\s*cdn_url)/)) {
        const m = part.match(/cdn_url:\s*JsDecode\('([^']+)'\)/)
        if (m) addImg(m[1])
      }
    }
  }
  let desc = ''
  const metaDesc = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i)
  if (metaDesc) desc = stripTags(unescapeJsDecode(metaDesc[1])).trim()
  if (!desc) {
    const cd = html.match(/content_desc:\s*JsDecode\('([^']*)'\)/)
    if (cd) desc = stripTags(unescapeJsDecode(cd[1])).trim()
  }
  if (!images.length && !desc) return null
  const parts = []
  for (const img of images) {
    const esc = escapeHtml(img)
    parts.push(`<p><img src="${esc}" data-src="${esc}" alt=""/></p>`)
  }
  for (const line of desc.split(/\n+/)) {
    const t = line.trim()
    if (t) parts.push(`<p>${escapeHtml(t)}</p>`)
  }
  return {
    contentType: 'image_text',
    contentHtml: parts.join('\n'),
    plainText: desc || `[图文消息，共 ${images.length} 张图片]`,
    images,
  }
}

function extractBracketBlock(html, start) {
  if (start < 0) return ''
  let depth = 0
  const maxEnd = Math.min(html.length, start + 30000)
  for (let i = start; i < maxEnd; i++) {
    if (html[i] === '[') depth++
    else if (html[i] === ']') {
      depth--
      if (depth === 0) return html.slice(start, i + 1)
    }
  }
  return html.slice(start, maxEnd)
}

/** 提取 item_show_type=10 短内容/转发消息。 */
function extractShortContent(html) {
  let text = ''
  for (const key of ['content_noencode', 'content']) {
    const mJs = html.match(new RegExp(`\\b${key}\\s*:\\s*JsDecode\\('([^']*)'\\)`))
    if (mJs && mJs[1].length > 10) {
      text = unescapeJsDecode(mJs[1]).trim()
      break
    }
    const cands = [...html.matchAll(new RegExp(`\\b${key}\\s*:\\s*'([^']*)'`, 'g'))].map((m) => m[1])
    if (cands.length) {
      const longest = cands.reduce((a, b) => (b.length > a.length ? b : a), '')
      if (longest.length > 10) {
        text = unescapeJsDecode(longest).trim()
        break
      }
    }
  }
  if (!text) {
    const og = html.match(/<meta\s+property=["']og:(?:title|description)["']\s+content=["']([^"']{20,})["']/i)
    if (og) text = unescapeJsDecode(og[1]).trim()
  }
  if (!text) return null
  const contentHtml = text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => `<p>${escapeHtml(l)}</p>`).join('\n')
  return { contentType: 'short_content', contentHtml, plainText: text, images: [] }
}

/** 提取 item_show_type=7 音频/视频分享页。 */
function extractAudioShare(html) {
  const rawCover = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || ''
  const cover = safeHttpUrl(decodeEntities(rawCover))
  const images = cover ? [cover] : []
  const parts = []
  if (cover) parts.push(`<p><img src="${escapeHtml(cover)}" alt=""/></p>`)
  parts.push('<p>🎵 音频/视频分享内容：微信通过动态脚本加载音频播放器，请在微信原文中收听完整音频。</p>')
  return {
    contentType: 'audio_share',
    contentHtml: parts.join('\n'),
    plainText: '🎵 音频/视频分享内容（动态加载，请在微信中查看完整内容）',
    images,
  }
}

/**
 * 抓取文章正文（无 cookie，仅 Referer）。
 * 先尝试正常解析正文（避免正常文章引用“内容已删除/环境异常”字样时误判），仅在无正文容器时分类为验证页或不可用状态。
 * @returns {Promise<{title,author,contentHtml,plainText,images:string[],publishTime,publishTimeStr,contentType:string}>}
 */
export async function fetchArticle(url, ctx = {}) {
  const safeUrl = safeWechatArticleUrl(assertNonEmpty(url, 'url'))
  if (!safeUrl) throw new RangeError('参数 url 必须是有效的 mp.weixin.qq.com 文章链接')
  const res = await requestWechat(safeUrl, { headers: { Referer: BASE + '/' } }, ctx)
  if (res.status !== 200) throw new Error('抓取文章失败：HTTP ' + res.status + '（' + safeUrl + '）')
  const article = parseArticleHtml(res.text)
  if (article && (article.plainText || article.images.length > 0)) return article
  if (isVerificationPage(res.text)) throw new CaptchaRequiredError(safeUrl)
  const unavailable = getUnavailableReason(res.text)
  if (unavailable) throw new ArticleUnavailableError(unavailable)
  if (article) return article
  throw new Error('解析文章失败：页面中找不到正文容器（js_content / rich_media_content），可能文章已被删除：' + safeUrl)
}

/**
 * 按 <div> 嵌套深度精确提取容器内部 HTML，避免正文中嵌套 <div> 导致正则提前截断。
 */
function extractDivInner(html, openRe) {
  const m = html.match(openRe)
  if (!m || m.index == null) return null
  const start = m.index + m[0].length
  let depth = 1
  const tagRe = /<div(?=[\s>/])|<\/div\s*>/gi
  tagRe.lastIndex = start
  let next
  while ((next = tagRe.exec(html)) !== null) {
    if (next[0][1] === '/') {
      depth -= 1
      if (depth === 0) return html.slice(start, next.index)
    } else {
      depth += 1
    }
  }
  return html.slice(start)
}

/** 从文章页 HTML 中提取公众号 __biz。 */
function extractArticleBiz(html) {
  const direct =
    html.match(/\bvar\s+biz\s*=\s*["']([A-Za-z0-9+/=_-]{6,64})["']/)?.[1] ??
    html.match(/\bwindow\.biz\s*=\s*["']([A-Za-z0-9+/=_-]{6,64})["']/)?.[1] ??
    html.match(/\b__biz\s*=\s*["']([A-Za-z0-9+/=_-]{6,64})["']/)?.[1]
  if (direct && /^[A-Za-z0-9+/=_-]{6,64}$/.test(direct)) return direct
  const qs = html.match(/[?&]__biz=([A-Za-z0-9+/=_%-]{6,80})/)?.[1]
  if (qs) {
    try {
      const dec = decodeURIComponent(qs).trim()
      if (/^[A-Za-z0-9+/=_-]{6,64}$/.test(dec)) return dec
    } catch { /* ignore */ }
  }
  return ''
}

/** 提取配对的 { ... } 或 [ ... ] 代码块（限制扫描长度防大文件退化）。 */
function extractDelimitedBlock(html, start, openCh, closeCh, maxLen = 30000) {
  if (start < 0 || html[start] !== openCh) return ''
  let depth = 0
  let inQuote = ''
  let escaped = false
  const maxEnd = Math.min(html.length, start + maxLen)
  for (let i = start; i < maxEnd; i++) {
    const ch = html[i]
    if (inQuote) {
      if (escaped) { escaped = false; continue }
      if (ch === '\\') { escaped = true; continue }
      if (ch === inQuote) inQuote = ''
      continue
    }
    if (ch === '"' || ch === "'") { inQuote = ch; continue }
    if (ch === openCh) depth++
    else if (ch === closeCh) {
      depth--
      if (depth === 0) return html.slice(start, i + 1)
    }
  }
  return html.slice(start, maxEnd)
}

/** 从文章页 HTML 中自动发现该文章所属的微信合集/专辑列表（用于免登录、免 200013 持续订阅）。 */
function extractArticleAlbums(html, fallbackBiz = '') {
  if (typeof html !== 'string' || !html) return []
  const byId = new Map()
  const add = (biz, albumId, rawTitle) => {
    const b = String(biz || fallbackBiz || '').trim()
    const aid = String(albumId || '').trim()
    if (!/^[A-Za-z0-9+/=_-]{6,64}$/.test(b) || !/^\d{6,30}$/.test(aid)) return
    const cleanedTitle = stripTags(unescapeJsDecode(String(rawTitle || ''))).replace(/^#+/, '').trim().slice(0, 80)
    const existing = byId.get(aid)
    if (existing) {
      if (!existing.hasRealTitle && cleanedTitle) {
        existing.title = cleanedTitle
        existing.hasRealTitle = true
      }
      return
    }
    byId.set(aid, {
      biz: b,
      albumId: aid,
      title: cleanedTitle || `合集 ${aid}`,
      hasRealTitle: Boolean(cleanedTitle),
      url: `${BASE}/mp/appmsgalbum?action=getalbum&__biz=${encodeURIComponent(b)}&album_id=${aid}`,
    })
  }

  const parseAlbumObject = (objText) => {
    const idMatch = objText.match(/(?:['"])?\b(?:album_id|id)\b(?:['"])?\s*:\s*['"](\d{10,30})['"]/)
    if (!idMatch) return
    const titleMatch =
      objText.match(/(?:['"])?\btitle\b(?:['"])?\s*:\s*(?:JsDecode\(\s*)?'([^'\\]*(?:\\.[^'\\]*)*)'/) ??
      objText.match(/(?:['"])?\btitle\b(?:['"])?\s*:\s*(?:JsDecode\(\s*)?"([^"\\]*(?:\\.[^"\\]*)*)"/)
    add(fallbackBiz, idMatch[1], titleMatch ? titleMatch[1] : '')
  }

  // 1) 仅在 appmsgalbuminfo / appmsg_album_info / album_list 作用域块内提取合集对象（避免误命中视频/广告/代码块中的 id+title）
  for (const m of html.matchAll(/(?:['"])?\b(?:appmsgalbuminfo|appmsg_album_info|album_list)\b(?:['"])?\s*[:=]\s*([\[{])/gi)) {
    const openIdx = m.index + m[0].length - 1
    const openCh = m[1]
    const block = extractDelimitedBlock(html, openIdx, openCh, openCh === '[' ? ']' : '}', 24000)
    if (!block) continue
    if (openCh === '{') {
      parseAlbumObject(block)
    } else {
      // 逐个抽取数组内的顶层 { ... } 对象，绝不跨对象边界匹配
      let pos = 0
      while (pos < block.length) {
        const braceIdx = block.indexOf('{', pos)
        if (braceIdx < 0) break
        const obj = extractDelimitedBlock(block, braceIdx, '{', '}', 4000)
        if (obj) parseAlbumObject(obj)
        pos = braceIdx + Math.max(1, obj.length)
      }
    }
  }
  // 2) HTML 标签属性 data-album_id / data-albumid
  for (const m of html.matchAll(/data-album[_-]?id=["'](\d{10,30})["'][^>]*>([\s\S]{1,160}?)<\/(?:span|a|div)/gi)) {
    add(fallbackBiz, m[1], m[2])
  }
  // 3) 页面内嵌的 appmsgalbum 链接
  for (const m of html.matchAll(/https?:\/\/mp\.weixin\.qq\.com\/mp\/appmsgalbum\?[^"'\s<>]+/gi)) {
    const cleaned = decodeEntities(m[0].replace(/\\x26amp;/g, '&').replace(/\\x26/g, '&'))
    const parsed = parseAlbumUrl(cleaned)
    if (parsed) add(parsed.biz, parsed.albumId, '')
  }

  return [...byId.values()]
    .slice(0, 10)
    .map(({ biz, albumId, title, url }) => ({ biz, albumId, title, url }))
}

/**
 * 从文章页 HTML 提取结构化正文。找不到正文容器时返回 null（由 fetchArticle 转成中文错误）。
 */
export function parseArticleHtml(html) {
  const title =
    matchOr(html, /<h1[^>]*class="[^"]*rich_media_title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i) ??
    matchOr(html, /window\.msg_title\s*=\s*'([^']*)'/) ??
    matchOr(html, /window\.msg_title\s*=\s*"([^"]*)"/) ??
    matchOr(html, /<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i)
  const author =
    matchOr(html, /<(?:span|a)[^>]*id="js_name"[^>]*>([\s\S]*?)<\/(?:span|a)>/i) ??
    matchOr(html, /var\s+nickname\s*=\s*'([^']*)'/) ??
    matchOr(html, /var\s+nickname\s*=\s*"([^"]*)"/) ??
    matchOr(html, /<meta[^>]+property="og:article:author"[^>]+content="([^"]*)"/i)
  let timeSec = matchOr(html, /var\s+publish_time\s*=\s*["']?(\d{9,11})/)
  if (timeSec === null) timeSec = matchOr(html, /var\s+ct\s*=\s*["']?(\d{9,11})/)
  if (timeSec === null) timeSec = matchOr(html, /[?&]ct=(\d{9,11})/)
  const biz = extractArticleBiz(html)
  const albums = extractArticleAlbums(html, biz)

  const baseMeta = {
    title: decodeEntities((title ?? '').trim()),
    author: decodeEntities((author ?? '').trim()),
    publishTime: timeSec ? Number(timeSec) : null,
    publishTimeStr: timeSec ? new Date(Number(timeSec) * 1000).toISOString() : null,
    ...(biz ? { biz } : {}),
    albums,
  }

  const showType = getItemShowType(html)
  if (showType === '8') {
    const it = extractImageText(html)
    if (it) return { ...baseMeta, ...it }
  }
  if (showType === '10') {
    const sc = extractShortContent(html)
    if (sc) return { ...baseMeta, ...sc }
  }
  if (showType === '7') {
    return { ...baseMeta, ...extractAudioShare(html) }
  }

  const rawInner =
    extractDivInner(html, /<div[^>]*\bid=["']js_content["'][^>]*>/i) ??
    extractDivInner(html, /<div[^>]*\bclass=["'][^"']*rich_media_content[^"']*["'][^>]*>/i) ??
    extractDivInner(html, /<div[^>]*\bid=["']page-content["'][^>]*>/i)
  if (rawInner === null) {
    // 兜底：部分无 item_show_type 标记的音频页或短文页
    if (isAudioMessage(html)) return { ...baseMeta, ...extractAudioShare(html), contentType: 'audio' }
    return null
  }
  // 保留 HTML 实体，避免把代码块里的 &lt;div&gt; 提前反转义成真标签而被后续 stripTags 删掉。
  const contentHtml = stripTags(rawInner, 'script|style').trim()
  let plainText = decodeEntities(stripTags(contentHtml)).replace(/[ \t\r]+/g, ' ').trim()
  const images = []
  for (const tag of contentHtml.match(/<img[^>]*>/gi) || []) {
    const rawSrc = tag.match(/data-src=["']([^"']+)["']/)?.[1] ?? tag.match(/\ssrc=["']([^"']+)["']/)?.[1]
    const src = rawSrc ? safeHttpUrl(decodeEntities(rawSrc)) : ''
    if (src && !images.includes(src)) images.push(src)
  }
  let contentType = 'article'
  if (isAudioMessage(html)) {
    contentType = 'audio'
  } else if (!plainText && images.length > 0) {
    contentType = 'pure_image'
    plainText = `[纯图片文章，共 ${images.length} 张图片]`
  }
  return {
    ...baseMeta,
    contentHtml,
    plainText,
    images,
    contentType,
  }
}

function matchOr(text, re) {
  const m = text.match(re)
  if (!m) return null
  return decodeEntities(m[1].replace(/<[^>]+>/g, '')).trim() || null
}

/** 去掉指定标签（含内容）或全部标签。 */
function stripTags(html, names) {
  if (names) return html.replace(new RegExp('<\\s*(?:' + names + ')[\\s\\S]*?<\\s*\\/\\s*(?:' + names + ')\\s*>', 'gi'), '')
  return html.replace(/<[^>]+>/g, '')
}

/** 常见 HTML 实体反转义。 */
export function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&copy;/gi, '©')
    .replace(/&reg;/gi, '®')
    .replace(/&trade;/gi, '™')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rsquo;/gi, '’')
    .replace(/&middot;/gi, '·')
    .replace(/&amp;/g, '&')
}

/* ---------------------------------------------------------------- HTML -> Markdown */

const MD_FENCE = '\x60\x60\x60'

/**
 * 简单 HTML -> Markdown 转换，覆盖 h1-h6/p/strong/em/a/img/ul/ol/li/blockquote/code/pre。
 * 不追求完整：未覆盖的标签剥壳保留文字。
 */
export function htmlToMarkdown(contentHtml) {
  if (typeof contentHtml !== 'string' || !contentHtml.trim()) return ''
  let s = contentHtml.replace(/<\s*(?:script|style)[\s\S]*?<\s*\/\s*(?:script|style)\s*>/gi, '')
  const codePlaceholders = []
  const stashCode = (text) => {
    const token = `\x00WXCODE${codePlaceholders.length}\x00`
    codePlaceholders.push(text)
    return token
  }
  s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, code) => {
    return stashCode('\n\n' + MD_FENCE + '\n' + decodeEntities(stripTags(code)).replace(/\n{3,}/g, '\n\n').trim() + '\n' + MD_FENCE + '\n\n')
  })
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, c) => stashCode('\x60' + decodeEntities(stripTags(c)).trim() + '\x60'))
  for (let i = 1; i <= 6; i++) {
    s = s.replace(new RegExp('<h' + i + '[^>]*>([\\s\\S]*?)<\\/h' + i + '>', 'gi'),
      (_, t) => '\n\n' + '#'.repeat(i) + ' ' + decodeEntities(stripTags(t)).trim() + '\n\n')
  }
  s = s.replace(/<img[^>]*>/gi, (tag) => {
    const rawSrc = tag.match(/data-src=["']([^"']+)["']/)?.[1] ?? tag.match(/\ssrc=["']([^"']+)["']/)?.[1] ?? ''
    const decodedSrc = decodeEntities(rawSrc).trim()
    const src = safeHttpUrl(decodedSrc) ? decodedSrc.replace(/\s+/g, '').replace(/\)/g, '%29') : ''
    const alt = decodeEntities(tag.match(/alt=["']([^"']*)["']/)?.[1] ?? '').replace(/[\[\]\r\n]+/g, ' ').trim()
    return src ? '\n\n![' + alt + '](' + src + ')\n\n' : ''
  })
  s = s.replace(/<a[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, rawHref, t) => {
    const label = decodeEntities(stripTags(t)).replace(/[\[\]\r\n]+/g, ' ').trim()
    const decodedHref = decodeEntities(rawHref).trim()
    const href = safeHttpUrl(decodedHref) ? decodedHref.replace(/\s+/g, '').replace(/\)/g, '%29') : ''
    if (!href) return label
    return '[' + (label || href) + '](' + href + ')'
  })
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, b) =>
    '\n\n' + decodeEntities(stripTags(b)).trim().split(/\n+/).map((l) => '> ' + l.trim()).join('\n') + '\n\n')
  s = s.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, ul) =>
    '\n' + [...ul.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((li) => '- ' + decodeEntities(stripTags(li[1])).trim()).join('\n') + '\n')
  s = s.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, ol) => {
    const items = [...ol.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    return '\n' + items.map((li, i) => (i + 1) + '. ' + decodeEntities(stripTags(li[1])).trim()).join('\n') + '\n'
  })
  s = s.replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, (_, t) => '**' + decodeEntities(stripTags(t)).trim() + '**')
  s = s.replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, (_, t) => '*' + decodeEntities(stripTags(t)).trim() + '*')
  s = s.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, t) => '\n\n' + decodeEntities(stripTags(t)).trim() + '\n\n')
  s = s.replace(/<\/(?:section|div)>/gi, '\n\n')
  s = s.replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<hr\s*\/?>/gi, '\n\n---\n\n')
  s = decodeEntities(stripTags(s))
  s = s.replace(/[ \t]+/g, ' ').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (codePlaceholders.length) {
    s = s.replace(/\x00WXCODE(\d+)\x00/g, (_, idx) => codePlaceholders[Number(idx)] ?? '')
    s = s.replace(/\n{3,}/g, '\n\n').trim()
  }
  return s
}
