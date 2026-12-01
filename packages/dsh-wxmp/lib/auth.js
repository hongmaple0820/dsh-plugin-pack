/**
 * 微信公众平台扫码登录的纯逻辑层。
 *
 * 四步流程（端点经逆向验证）：
 *  1. POST /cgi-bin/bizlogin?action=startlogin —— 种会话 cookie（body 需完整字段集：userlang/redirect_url/login_type/sessionid/token/lang/f/aj4x，否则 ret=200009）
 *  2. GET  /cgi-bin/scanloginqrcode?action=getqrcode&random=... —— 返回二维码 PNG + Set-Cookie
 *  3. 轮询 GET /cgi-bin/scanloginqrcode?action=ask&token=<uuid> —— status 1=成功，4/6=已扫待确认
 *  4. POST /cgi-bin/bizlogin?action=login —— redirect_url 的 query 里提 token，合并浏览器 cookie 与响应新 cookie
 *
 * fakeid：登录后 GET /cgi-bin/home?t=home/index 用正则提 nick_name，再走 searchbiz 精确匹配。
 * 凭证落盘 dataDir/.credentials.json（token/cookie/fakeid/nickname/expireAtMs，now+4 天）。
 * 无 Cordis 依赖、无全局状态，fetchImpl 必须注入。
 */

import { mkdirSync, readFileSync, writeFileSync, unlinkSync, existsSync, renameSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { BASE, WXMP_UA, searchBiz } from './wechat.js'

/** 凭证有效期：4 天（微信后台实际约 4 天过期）。 */
const EXPIRE_MS = 4 * 24 * 3600 * 1000

/** 从 Set-Cookie 数组/字符串提取“名=值”合并进 cookieJar；过滤掉 EXPIRED / 过期的删除指令。 */
function collectCookies(jar, setCookie) {
  const list = Array.isArray(setCookie) ? setCookie : (setCookie ? [setCookie] : [])
  for (const line of list) {
    const parts = String(line).split(';')
    const m = parts[0].trim().match(/^([^=\s]+)=([^]*)$/)
    if (!m) continue
    const [, name, value] = m
    const expiresPart = parts.slice(1).find((p) => /^\s*expires\s*=/i.test(p))
    const expired = value === 'EXPIRED' || value === '' || (expiresPart && Date.parse(expiresPart.split('=').slice(1).join('=').trim()) <= Date.now())
    if (expired) delete jar[name]
    else jar[name] = value
  }
}

/** cookieJar -> Cookie 头字符串。 */
function jarToHeader(jar) {
  return Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ')
}

/** 简易 JSON body 提取（微信老接口常返回 xxx(json) 或纯 JSON）。 */
function looseJsonParse(text) {
  if (typeof text !== 'string') return null
  const s = text.trim()
  try { return JSON.parse(s) } catch { /* 继续 */ }
  const m = s.match(/^[^(]*\((\{[\s\S]*\})\)\s*;?\s*$/)
  if (m) { try { return JSON.parse(m[1]) } catch { /* 继续 */ } }
  return null
}

/**
 * 创建登录/凭证管理器。
 * @param {object} options { dataDir, fetchImpl, timeoutMs?, signal? }
 * @returns {object} { startLogin, qrcode, pollScan, summary, getCredentials, isExpired, logout }
 */
export function createAuth(options = {}) {
  const { dataDir, fetchImpl, timeoutMs = 15000, signal } = options
  if (!dataDir) throw new RangeError('参数 dataDir 必填')
  if (typeof fetchImpl !== 'function') throw new RangeError('参数 fetchImpl 必须是函数')
  const dir = resolve(dataDir)
  const credPath = join(dir, '.credentials.json')
  const poolPath = join(dir, '.credentials-pool.json')
  /** 会话态：sessionId -> { cookieJar, uuid }（纯内存，重启即失效，可重新 startLogin）。 */
  const sessions = new Map()

  const ctx = { fetchImpl, timeoutMs, signal }

  async function req(url, { method = 'GET', query, headers, body } = {}) {
    const u = new URL(url.startsWith('http') ? url : BASE + url)
    for (const [k, v] of Object.entries(query || {})) {
      if (v !== undefined && v !== null) u.searchParams.set(k, String(v))
    }
    const h = { 'User-Agent': WXMP_UA, ...(headers || {}) }
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), timeoutMs)
    const onOuter = () => ac.abort()
    if (signal) {
      if (signal.aborted) { clearTimeout(timer); throw new Error('请求已取消') }
      signal.addEventListener('abort', onOuter, { once: true })
    }
    try {
      const res = await fetchImpl(u.toString(), { method, headers: h, body, redirect: 'manual', signal: ac.signal })
      // 保留原始字节：二维码是二进制 JPG，text() 的 UTF-8 解码会损坏它
      const buf = typeof res.arrayBuffer === 'function' ? await res.arrayBuffer() : null
      const text = buf ? new TextDecoder('utf-8', { fatal: false }).decode(buf) : String(res.text)
      return { status: res.status, text, headers: res.headers, buf }
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', onOuter)
    }
  }

  function accountIdFor(c) {
    if (c?.id && !String(c.id).startsWith('tk:')) return String(c.id)
    if (c?.fakeid) return String(c.fakeid)
    const nick = String(c?.nickname || '').trim()
    if (nick && nick !== '已登录公众号') return 'nick:' + nick
    return 'tk:' + createHash('sha256').update(String(c?.token || '')).digest('hex').slice(0, 12)
  }

  function writeJsonAtomic(filePath, data) {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, filePath)
  }

  /** 读取单文件 .credentials.json（兼容旧版与直接写文件单测）。 */
  function readSingleCredFile() {
    try {
      if (!existsSync(credPath)) return null
      const c = JSON.parse(readFileSync(credPath, 'utf8'))
      return c && c.token && c.cookie ? { ...c, id: accountIdFor(c) } : null
    } catch {
      return null
    }
  }

  /** 读取多账号凭证池，并自动兼容单独写入的 .credentials.json（避免删除后被旧单文件复活）。 */
  function readPool() {
    let pool = { activeId: '', accounts: [] }
    let poolExists = false
    let poolMtime = 0
    try {
      if (existsSync(poolPath)) {
        poolExists = true
        try { poolMtime = statSync(poolPath).mtimeMs } catch { poolMtime = 0 }
        const raw = JSON.parse(readFileSync(poolPath, 'utf8'))
        if (raw && Array.isArray(raw.accounts)) {
          pool = {
            activeId: String(raw.activeId || ''),
            accounts: raw.accounts.filter((a) => a && a.token && a.cookie).map((a) => ({ ...a, id: accountIdFor(a) })),
          }
        }
      }
    } catch { /* 忽略损坏池文件，回退单凭证文件 */ }

    let shouldImportSingle = !poolExists
    if (poolExists && existsSync(credPath)) {
      try {
        if (statSync(credPath).mtimeMs > poolMtime + 20) shouldImportSingle = true
      } catch { /* ignore */ }
    }
    if (shouldImportSingle) {
      const single = readSingleCredFile()
      if (single) {
        const idx = pool.accounts.findIndex((a) => a.id === single.id || a.token === single.token)
        if (idx >= 0) {
          pool.accounts[idx] = { ...pool.accounts[idx], ...single, id: accountIdFor(single) }
          if (!pool.activeId) pool.activeId = pool.accounts[idx].id
        } else {
          pool.accounts.push(single)
          if (!pool.activeId) pool.activeId = single.id
        }
      }
    }
    if (pool.activeId && !pool.accounts.some((a) => a.id === pool.activeId)) {
      pool.activeId = pool.accounts[0]?.id || ''
    }
    return pool
  }

  function writePool(pool) {
    mkdirSync(dir, { recursive: true })
    const active = pool.accounts.find((a) => a.id === pool.activeId) || pool.accounts[0] || null
    const cleanPool = { activeId: active ? active.id : '', accounts: pool.accounts }
    if (active) {
      writeJsonAtomic(credPath, active)
    } else {
      try { unlinkSync(credPath) } catch { /* 忽略 */ }
    }
    if (cleanPool.accounts.length > 0) {
      writeJsonAtomic(poolPath, cleanPool)
    } else {
      try { unlinkSync(poolPath) } catch { /* 忽略 */ }
    }
  }

  function upsertAccount(cred) {
    const id = accountIdFor(cred)
    const entry = { ...cred, id, cooldownUntilMs: 0 }
    const pool = readPool()
    const idx = pool.accounts.findIndex((a) => a.id === id || (cred.fakeid && a.fakeid === cred.fakeid))
    if (idx >= 0) pool.accounts[idx] = entry
    else pool.accounts.push(entry)
    pool.activeId = id
    writePool(pool)
    return entry
  }

  /** 读取当前激活凭证；不存在或字段缺失返回 null。 */
  function readCred() {
    const pool = readPool()
    if (!pool.accounts.length) return null
    return pool.accounts.find((a) => a.id === pool.activeId) || pool.accounts[0] || null
  }

  /** 判断当前激活凭证是否已过期。 */
  function isExpired() {
    const c = readCred()
    if (!c) return true
    return !(c.expireAtMs > Date.now())
  }

  /**
   * 第一步：startlogin 种 cookie，返回 sessionId（后续 qrcode/pollScan 都用它取会话）。
   * @returns {Promise<{sessionId:string}>}
   */
  async function startLogin() {
    const sessionId = randomUUID()
    const jar = {}
    // 1) 模拟浏览器先访问公众平台首页种下 ua_id Cookie（测试假 fetch 未 mock 首页时静默跳过）。
    try {
      const pre = await req('/', { headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' } })
      collectCookies(jar, pre.headers.getSetCookie?.() ?? pre.headers.get?.('set-cookie'))
    } catch { /* 忽略首页预热失败，继续 startlogin */ }

    const res = await req('/cgi-bin/bizlogin', {
      query: { action: 'startlogin' },
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: BASE + '/',
        Origin: BASE,
        ...(Object.keys(jar).length ? { Cookie: jarToHeader(jar) } : {}),
      },
      // 完整字段集照微信前端（缺 redirect_url/token/userlang/lang 会返回 ret=200009 not found）。
      body: new URLSearchParams({
        userlang: 'zh_CN', redirect_url: '', login_type: '3',
        sessionid: String(Date.now()) + String(Math.floor(Math.random() * 100)).padStart(2, '0'),
        token: '', lang: 'zh_CN', f: 'json', ajax: '1',
      }).toString(),
    })
    collectCookies(jar, res.headers.getSetCookie?.() ?? res.headers.get?.('set-cookie'))
    // 清理超过 15 分钟的过期扫码会话，防止内存累积
    const now = Date.now()
    for (const [k, v] of sessions) {
      if (v.createdAt && now - v.createdAt > 15 * 60 * 1000) sessions.delete(k)
    }
    sessions.set(sessionId, { jar, uuid: jar.uuid || null, qrReady: false, createdAt: now })
    return { sessionId }
  }

  /**
   * 第二步：取二维码 PNG/JPEG 原始字节（同时吸收 Set-Cookie）。
   * @returns {Promise<{body:ArrayBuffer|Buffer, contentType:string}>}
   */
  async function qrcode(sessionId) {
    const s = sessions.get(String(sessionId))
    if (!s) throw new RangeError('会话不存在或已失效，请重新调用 startLogin()')
    const res = await req('/cgi-bin/scanloginqrcode', {
      query: { action: 'getqrcode', random: Date.now(), login_appid: '' },
      headers: { Referer: BASE + '/', Cookie: jarToHeader(s.jar) },
    })
    collectCookies(s.jar, res.headers.getSetCookie?.() ?? res.headers.get?.('set-cookie'))
    const ct = res.headers.get('content-type') ?? 'image/png'
    // 二进制必须走 res.buf（原始字节），text() 是 UTF-8 解码会损坏 JPG/PNG
    if (!res.buf) throw new Error('二维码获取失败：底层 fetch 未返回二进制内容')
    const bytes = new Uint8Array(res.buf)
    const isPng = bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    if (!isPng && !isJpeg && !ct.includes('image')) {
      throw new Error('微信返回非图片内容，请刷新二维码重试')
    }
    s.qrReady = true
    return { body: res.buf, contentType: isPng ? 'image/png' : isJpeg ? 'image/jpeg' : ct }
  }

  /**
   * 第三步：ask 轮询单次调用。
   * 微信官方状态码（已核对 loginpage.js）：
   *   0 = 等待扫码 (pending)
   *   4 / 6 = 已扫码待手机确认/选号 (scanned)
   *   1 = 手机已确认 (logged_in，内部完成第四步并落盘)
   *   2 = 二维码已过期 (expired)
   *   3 / 5 = 扫码取消或失败 (failed)
   * @returns {Promise<'pending'|'scanned'|'logged_in'|'expired'|'failed'>}
   */
  async function pollScan(sessionId) {
    const s = sessions.get(String(sessionId))
    if (!s) throw new RangeError('会话不存在或已失效，请重新调用 startLogin()')
    // 若客户端尚在加载二维码图片，先回 pending，避免抢在 getqrcode 之前打 ask 返回 ret=1。
    if (!s.qrReady) return 'pending'
    // token 固定空串：微信用 startlogin 种下的 uuid cookie 关联会话；各参数独立传参避免 & 被 URL 编码进 token。
    const res = await req('/cgi-bin/scanloginqrcode', {
      query: { action: 'ask', token: '', lang: 'zh_CN', f: 'json', ajax: '1' },
      headers: { Referer: BASE + '/', Origin: BASE, Cookie: jarToHeader(s.jar) },
    })
    collectCookies(s.jar, res.headers.getSetCookie?.() ?? res.headers.get?.('set-cookie'))
    const data = looseJsonParse(res.text)
    if (typeof data?.status === 'number') {
      const status = data.status
      if (status === 0) return 'pending'
      if (status === 4 || status === 6) return 'scanned'
      if (status === 1) {
        await finishLogin(s)
        sessions.delete(String(sessionId))
        return 'logged_in'
      }
      if (status === 2) {
        sessions.delete(String(sessionId))
        return 'expired'
      }
      if (status === 3 || status === 5) {
        sessions.delete(String(sessionId))
        return 'failed'
      }
    }
    return 'pending'
  }

  /** 第四步：bizlogin login，提 token、合 cookie、找 fakeid、落盘。 */
  async function finishLogin(s) {
    const res = await req('/cgi-bin/bizlogin', {
      query: { action: 'login' },
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: BASE + '/',
        Origin: BASE,
        Cookie: jarToHeader(s.jar)
      },
      // 完整字段集照微信前端（缺 cookie_forbidden/cookie_cleaned/plugin_used 时会跳不到 redirect_url）。
      body: new URLSearchParams({
        userlang: 'zh_CN', redirect_url: '', cookie_forbidden: '0', cookie_cleaned: '0',
        plugin_used: '0', login_type: '3', token: '', lang: 'zh_CN', f: 'json', ajax: '1',
      }).toString(),
    })
    collectCookies(s.jar, res.headers.getSetCookie?.() ?? res.headers.get?.('set-cookie'))
    const data = looseJsonParse(res.text)
    let redirect = data?.redirect_url ?? data?.base_resp?.redirect_url ?? ''
    // 兜底：某些响应把 redirect_url 塞在文本里
    if (!redirect) redirect = res.text.match(/redirect_url["'\s:=]+([^"'\s]+)/)?.[1] ?? ''
    const token = new URL(redirect, BASE).searchParams.get('token')
    if (!token) throw new Error('扫码登录失败：响应中找不到 redirect_url 里的 token，请重试')
    // fakeid：先从首页正则提 nick_name，再 searchbiz 精确匹配
    let nickname = null
    let fakeid = null
    let headImg = ''
    const credentials = { token, cookie: jarToHeader(s.jar) }
    try {
      const home = await req('/cgi-bin/home', {
        query: { t: 'home/index', lang: 'zh_CN', token },
        headers: { Cookie: credentials.cookie, Referer: BASE + '/' },
      })
      const m = home.text.match(/nick_name[^\n]*?["']([^"']{1,64})["']/)
      nickname = m ? decodeURIComponent(m[1]) : null
    } catch { /* 首页失败不阻塞登录，稍后由调用方补 fakeid */ }
    if (nickname) {
      try {
        const found = await searchBiz({ query: nickname }, { fetchImpl, timeoutMs, signal, credentials })
        const hit = found.list.find((it) => it.nickname === nickname)
        if (hit) { fakeid = hit.fakeid; headImg = hit.roundHeadImg }
      } catch { /* 搜索失败不阻塞登录 */ }
    }
    const cred = upsertAccount({
      token,
      cookie: jarToHeader(s.jar),
      fakeid: fakeid ?? '',
      nickname: nickname ?? '',
      headImg,
      expireAtMs: Date.now() + EXPIRE_MS,
      savedAtMs: Date.now(),
    })
    return cred
  }

  /** 列出凭证池中所有账号的安全概要（不含 token/cookie）。 */
  function listAccounts() {
    const now = Date.now()
    const pool = readPool()
    return pool.accounts.map((a) => ({
      id: a.id,
      fakeid: a.fakeid || '',
      nickname: a.nickname || '已登录公众号',
      headImg: a.headImg || '',
      expireAt: Math.floor((a.expireAtMs || 0) / 1000),
      expired: !(a.expireAtMs > now),
      active: a.id === pool.activeId,
      cooldownUntil: a.cooldownUntilMs && a.cooldownUntilMs > now ? Math.floor(a.cooldownUntilMs / 1000) : 0,
      inCooldown: Boolean(a.cooldownUntilMs && a.cooldownUntilMs > now),
    }))
  }

  /** 切换当前激活账号。 */
  function switchAccount(id) {
    const target = String(id || '').trim()
    if (!target) throw new RangeError('参数 id 必填')
    const pool = readPool()
    const found = pool.accounts.find((a) => a.id === target || a.fakeid === target)
    if (!found) throw new RangeError('凭证池中不存在该账号：' + target)
    pool.activeId = found.id
    writePool(pool)
    return summary()
  }

  /** 从凭证池移除指定账号；若移除的是当前激活账号，则自动切到其他有效账号。 */
  function removeAccount(id) {
    const target = String(id || '').trim()
    if (!target) throw new RangeError('参数 id 必填')
    const pool = readPool()
    const before = pool.accounts.length
    pool.accounts = pool.accounts.filter((a) => a.id !== target && a.fakeid !== target)
    if (pool.accounts.length === before) return false
    if (!pool.accounts.some((a) => a.id === pool.activeId)) {
      const now = Date.now()
      const nextValid = pool.accounts.find((a) => a.expireAtMs > now) || pool.accounts[0]
      pool.activeId = nextValid ? nextValid.id : ''
    }
    writePool(pool)
    return true
  }

  /** 标记某账号触发微信 200013 频控冷却。 */
  function markFreqControl(idOrFakeid, cooldownMs = 30 * 60 * 1000) {
    const pool = readPool()
    const target = String(idOrFakeid || pool.activeId || '').trim()
    const hit = pool.accounts.find((a) => a.id === target || a.fakeid === target)
    if (!hit) return null
    hit.cooldownUntilMs = Date.now() + Math.max(60_000, Number(cooldownMs) || 30 * 60 * 1000)
    writePool(pool)
    return hit.cooldownUntilMs
  }

  /** 尝试轮换到另一个未过期且未处于 200013 冷却期的备用账号；无可用返回 null。 */
  function rotateAccount(excludeIds = new Set()) {
    const now = Date.now()
    const pool = readPool()
    const skip = excludeIds instanceof Set ? excludeIds : new Set(Array.isArray(excludeIds) ? excludeIds : [])
    const candidate = pool.accounts.find((a) =>
      a.id !== pool.activeId
      && !skip.has(a.id)
      && (!a.fakeid || !skip.has(a.fakeid))
      && a.expireAtMs > now
      && !(a.cooldownUntilMs > now))
    if (!candidate) return null
    pool.activeId = candidate.id
    writePool(pool)
    return { id: candidate.id, token: candidate.token, cookie: candidate.cookie, fakeid: candidate.fakeid, nickname: candidate.nickname }
  }

  /** 凭证概要：status 'logged_in' | 'none' | 'expired'。expireAt 为 Unix 秒。 */
  function summary() {
    const accounts = listAccounts()
    const c = readCred()
    if (!c) return { status: 'none', accounts, activeAccountId: '' }
    if (!(c.expireAtMs > Date.now())) return { status: 'expired', accounts, activeAccountId: c.id }
    return {
      status: 'logged_in',
      nickname: c.nickname || undefined,
      headImg: c.headImg || undefined,
      expireAt: Math.floor(c.expireAtMs / 1000),
      fakeid: c.fakeid || undefined,
      activeAccountId: c.id,
      accounts,
    }
  }

  /** 取当前凭证 {id, token, cookie, fakeid, nickname}；未登录或已过期抛中文错误。 */
  function getCredentials() {
    const c = readCred()
    if (!c) throw new Error('尚未登录微信公众平台，请先扫码登录')
    if (!(c.expireAtMs > Date.now())) throw new Error('微信公众平台登录已过期，请重新扫码登录')
    return { id: c.id, token: c.token, cookie: c.cookie, fakeid: c.fakeid, nickname: c.nickname }
  }

  /** 登出：传 id 仅移除该账号，不传清空当前激活凭证与凭证池。 */
  function logout(id) {
    if (id) { removeAccount(id); return }
    try { unlinkSync(credPath) } catch { /* 文件不存在视为已登出 */ }
    try { unlinkSync(poolPath) } catch { /* 忽略 */ }
  }

  /**
   * 手动导入凭证（从浏览器已登录的 mp.weixin.qq.com 提取 token 与 cookie）。
   * 会尝试访问公众平台首页校验并补全昵称/fakeid/头像；失败时仍允许在 token+cookie 非空时报错提示。
   */
  async function manualLogin({ token, cookie, nickname: inputNick, fakeid: inputFakeid } = {}) {
    const tk = String(token || '').trim()
    const ck = String(cookie || '').trim()
    if (!tk) throw new RangeError('缺少 token（可从公众平台登录后地址栏 token= 参数获取）')
    if (!ck) throw new RangeError('缺少 cookie（需包含 slave_sid / slave_user 等登录态 Cookie）')
    let nickname = inputNick ? String(inputNick).trim() : null
    let fakeid = inputFakeid ? String(inputFakeid).trim() : null
    let headImg = ''
    const credentials = { token: tk, cookie: ck }
    try {
      const home = await req('/cgi-bin/home', {
        query: { t: 'home/index', lang: 'zh_CN', token: tk },
        headers: { Cookie: ck, Referer: BASE + '/' },
      })
      if (home.status === 302 || /action=startlogin|scanloginqrcode/.test(home.text)) {
        throw new Error('凭证无效或已过期，请重新从已登录的 mp.weixin.qq.com 复制 Cookie 与 Token')
      }
      if (!nickname) {
        const m = home.text.match(/nick_name[^\n]*?["']([^"']{1,64})["']/)
        nickname = m ? decodeURIComponent(m[1]) : null
      }
    } catch (err) {
      if (/凭证无效/.test(err?.message || '')) throw err
    }
    if (nickname && !fakeid) {
      try {
        const found = await searchBiz({ query: nickname }, { fetchImpl, timeoutMs, signal, credentials })
        const hit = found.list.find((it) => it.nickname === nickname) || found.list[0]
        if (hit) { fakeid = hit.fakeid; headImg = hit.roundHeadImg }
      } catch { /* 搜号补全失败不阻塞导入 */ }
    }
    upsertAccount({
      token: tk,
      cookie: ck,
      fakeid: fakeid ?? '',
      nickname: nickname ?? '已登录公众号',
      headImg,
      expireAtMs: Date.now() + EXPIRE_MS,
      savedAtMs: Date.now(),
    })
    return summary()
  }

  return {
    startLogin, qrcode, pollScan, manualLogin, summary, getCredentials, isExpired, logout,
    listAccounts, switchAccount, removeAccount, markFreqControl, rotateAccount,
  }
}
