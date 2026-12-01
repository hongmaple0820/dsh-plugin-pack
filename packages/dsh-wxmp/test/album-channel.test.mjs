/**
 * 免频控合集直采（mp.weixin.qq.com/mp/appmsgalbum）+ 文章合集自动发现 + 微信读书备用通道单测。
 * 运行：node --test packages/dsh-wxmp/test/album-channel.test.mjs
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  makeAlbumFakeid,
  parseAlbumFakeid,
  isAlbumFakeid,
  parseAlbumUrl,
  safeWechatArticleUrl,
  fetchArticle,
  fetchAlbumArticles,
  fetchWeReadLatest,
  parseArticleHtml,
  FreqControlError,
} from '../lib/wechat.js'
import { pollSubscriptions } from '../lib/poll.js'
import { openStore } from '../lib/store.js'
import { apply } from '../index.js'

const mkDir = () => mkdtempSync(join(tmpdir(), 'wxmp-album-'))

function makeMockCtx() {
  const routes = new Map()
  const prefixRoutes = []
  const tools = new Map()
  const cleanups = []
  const ctx = {
    logger: { info() {}, warn() {}, debug() {} },
    effect(fn) { cleanups.push(fn) },
    inject(deps, cb) {
      if (deps.includes('webServer')) cb(ctx)
    },
    webServer: {
      register(def) {
        if (def.kind === 'exact') routes.set(def.path, def.resource)
        else if (def.kind === 'prefix') prefixRoutes.push(def)
        return () => { routes.delete(def.path) }
      },
    },
    tools: {
      register(def) {
        tools.set(def.name, def)
        return () => { tools.delete(def.name) }
      },
    },
    async request(pathAndQuery, init = {}) {
      const full = 'http://127.0.0.1:18765' + pathAndQuery
      const pathname = new URL(full).pathname
      const req = new Request(full, init)
      const exact = routes.get(pathname)
      if (exact) return exact(req)
      for (const p of prefixRoutes) {
        if (pathname.startsWith(p.path)) return p.resource(req)
      }
      return new Response(JSON.stringify({ ok: false, error: 'not found' }), { status: 404 })
    },
    toolsMap: tools,
    dispose() { for (const f of cleanups) { try { const d = f(); if (typeof d === 'function') d() } catch {} } },
  }
  return ctx
}

/* ---------------------------------------------------------------- URL & ID helpers */

test('合集 fakeid 构造/解析与链接识别（含非法输入拒绝）', () => {
  const fid = makeAlbumFakeid('MzA3MDM3NjE5NQ==', '1375870284640911361')
  assert.equal(fid, 'album:MzA3MDM3NjE5NQ==:1375870284640911361')
  assert.equal(isAlbumFakeid(fid), true)
  assert.deepEqual(parseAlbumFakeid(fid), { biz: 'MzA3MDM3NjE5NQ==', albumId: '1375870284640911361' })

  assert.equal(isAlbumFakeid('MzA3MDM3NjE5NQ=='), false)
  assert.equal(parseAlbumFakeid('album:bad:notanumber'), null)
  assert.throws(() => makeAlbumFakeid('../evil', '1234567890'), RangeError)
  assert.throws(() => makeAlbumFakeid('MzA3MDM3NjE5NQ==', 'abc'), RangeError)

  const parsed = parseAlbumUrl('https://mp.weixin.qq.com/mp/appmsgalbum?action=getalbum&__biz=MzA3MDM3NjE5NQ==&album_id=1375870284640911361#wechat_redirect')
  assert.deepEqual(parsed, { biz: 'MzA3MDM3NjE5NQ==', albumId: '1375870284640911361' })

  // 拒绝非 mp.weixin.qq.com 域名与非 http(s) 协议
  assert.equal(parseAlbumUrl('https://evil.example.com/mp/appmsgalbum?__biz=MzA3MDM3NjE5NQ==&album_id=1375870284640911361'), null)
  assert.equal(parseAlbumUrl('javascript:alert(1)'), null)
  assert.equal(parseAlbumUrl('https://mp.weixin.qq.com/s/abcdef'), null)
})

/* ---------------------------------------------------------------- parseArticleHtml album discovery */

test('parseArticleHtml 自动提取公众号 biz 与所属合集列表（去重 + JsDecode 反转义）', () => {
  const sampleHtml = `<!doctype html><html><body>
    <h1 class="rich_media_title">测试深度文章</h1>
    <span id="js_name">某科技媒体</span>
    <div id="js_content"><p>这是真实正文段落内容。</p></div>
    <script>
      var biz = "MzA3MDM3NjE5NQ==";
      var publish_time = "1730000000";
      var cgiData = {
        appmsgalbuminfo: {
          album_id: '1375870284640911361',
          title: '李想主义'
        },
        appmsg_album_info: [
          { id: '2999999999999999999', title: JsDecode('AI\\x20前瞻观察') }
        ]
      };
    </script>
    <a href="https://mp.weixin.qq.com/mp/appmsgalbum?action=getalbum&amp;__biz=MzA3MDM3NjE5NQ==&amp;album_id=1375870284640911361">同合集重复链接</a>
  </body></html>`

  const art = parseArticleHtml(sampleHtml)
  assert.ok(art)
  assert.equal(art.biz, 'MzA3MDM3NjE5NQ==')
  assert.equal(art.author, '某科技媒体')
  assert.equal(art.albums.length, 2)
  assert.equal(art.albums[0].albumId, '1375870284640911361')
  assert.equal(art.albums[0].title, '李想主义')
  assert.equal(art.albums[1].albumId, '2999999999999999999')
  assert.equal(art.albums[1].title, 'AI 前瞻观察')
})

/* ---------------------------------------------------------------- fetchAlbumArticles & fetchWeReadLatest */

test('fetchAlbumArticles 解析列表、游标与安全链接规范化', async () => {
  let calledUrl = ''
  const fetchImpl = async (url) => {
    calledUrl = String(url)
    return new Response(JSON.stringify({
      base_resp: { ret: 0, err_msg: 'ok' },
      getalbum_resp: {
        base_info: { title: '李想主义', article_count: 15 },
        continue_flag: '1',
        article_list: [
          {
            title: '第一篇 &amp; 洞察',
            url: 'http://mp.weixin.qq.com/s?__biz=MzA3MDM3NjE5NQ==&amp;mid=1001&amp;idx=1&amp;sn=abc#rd',
            create_time: '1730001000',
            msgid: '1001',
            itemidx: '1',
            cover_img_1_1: 'https://mmbiz.qpic.cn/mmbiz_jpg/abc/0',
          },
          {
            title: '第二篇',
            url: 'https://mp.weixin.qq.com/s?__biz=MzA3MDM3NjE5NQ==&mid=1000&idx=1&sn=def',
            create_time: '1730000000',
            msgid: '1000',
            itemidx: '1',
            cover_theme_color: 'rgb(12,34,56)',
          },
        ],
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }

  const res = await fetchAlbumArticles({
    biz: 'MzA3MDM3NjE5NQ==',
    albumId: '1375870284640911361',
    count: 5,
  }, { fetchImpl })

  assert.match(calledUrl, /\/mp\/appmsgalbum\?/)
  assert.match(calledUrl, /action=getalbum/)
  assert.equal(res.albumTitle, '李想主义')
  assert.equal(res.total, 15)
  assert.equal(res.hasMore, true)
  assert.equal(res.nextBeginMsgid, '1000')
  assert.equal(res.nextBeginItemidx, '1')
  assert.equal(res.articles.length, 2)
  assert.equal(res.articles[0].title, '第一篇 & 洞察')
  assert.equal(res.articles[0].link, 'https://mp.weixin.qq.com/s?__biz=MzA3MDM3NjE5NQ==&mid=1001&idx=1&sn=abc')
  assert.equal(res.articles[0].cover, 'https://mmbiz.qpic.cn/mmbiz_jpg/abc/0')
  assert.equal(res.articles[1].cover, '') // 忽略非 URL 的 cover_theme_color
})

test('fetchWeReadLatest 解码 fakeid 并解析最新文章', async () => {
  let reqUrl = ''
  let reqCookie = ''
  const fetchImpl = async (url, init) => {
    reqUrl = String(url)
    reqCookie = init?.headers?.Cookie || ''
    return new Response(JSON.stringify({
      title: '量子位头条文章',
      url: 'http://mp.weixin.qq.com/s/wr-latest-1',
      publishTime: 1730009000,
      abstract: '微信读书回退摘要',
      author: '量子位',
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  // MzIzNjc1NzUzMw== -> 3236757533
  const res = await fetchWeReadLatest({
    fakeid: 'MzIzNjc1NzUzMw==',
    wereadCookie: 'wr_vid=12345; wr_skey=secret',
  }, { fetchImpl })
  assert.equal(reqUrl, 'https://weread.qq.com/api/mp/cover?bookId=MP_WXS_3236757533')
  assert.equal(reqCookie, 'wr_vid=12345; wr_skey=secret')
  assert.equal(res.articles.length, 1)
  assert.equal(res.articles[0].link, 'https://mp.weixin.qq.com/s/wr-latest-1')
  assert.equal(res.articles[0].title, '量子位头条文章')
})

/* ---------------------------------------------------------------- pollSubscriptions zero-login + fallback */

test('pollSubscriptions：合集订阅免登录零频控拉取，且 MP 订阅撞 200013 时可自动回退微信读书', async () => {
  const dir = mkDir()
  try {
    const store = openStore(dir)
    const albumFid = makeAlbumFakeid('MzA3MDM3NjE5NQ==', '1375870284640911361')
    store.addSubscription({ fakeid: albumFid, nickname: '李想 · 李想主义' })

    // 场景 1：完全未登录 MP，依然能正常同步合集订阅！
    const unauth = { getCredentials: () => { throw new Error('尚未登录') } }
    const res1 = await pollSubscriptions({}, {
      store,
      auth: unauth,
      wx: {
        listArticles: async () => { throw new Error('不应调用 MP listArticles') },
        listAlbumArticles: async ({ biz, albumId }) => ({
          albumTitle: '李想主义',
          articles: [{
            aid: '101_1',
            title: '免登录合集第一篇',
            link: 'https://mp.weixin.qq.com/s/album-1',
            publishTime: 1730005000,
          }],
        }),
        fetchArticle: async () => ({
          contentHtml: '<p>完整合集正文内容</p>',
          plainText: '完整合集正文内容',
          author: '李想',
          publishTime: 1730005000,
        }),
        htmlToMarkdown: (h) => h.replace(/<\/?p>/g, ''),
      },
      sleep: async () => {},
    })
    assert.equal(res1.added, 1)
    assert.equal(res1.albumPolled, 1)
    assert.equal(res1.loginExpired, false)
    assert.equal(res1.failed.length, 0)

    // 场景 2：加入一个普通 MP 订阅，当 MP 报 200013 且无备用号时，自动走微信读书回退成功
    store.addSubscription({ fakeid: 'MzIzNjc1NzUzMw==', nickname: '量子位' })
    const res2 = await pollSubscriptions({}, {
      store,
      auth: { getCredentials: () => ({ id: 'a1', token: 'T', cookie: 'C' }) },
      wx: {
        listAlbumArticles: async () => ({ albumTitle: '李想主义', articles: [] }),
        listArticles: async () => { throw new FreqControlError() },
        fetchWeReadLatest: async ({ fakeid }) => ({
          articles: [{
            aid: 'wr-1',
            title: '微信读书回退拉取的文章',
            link: 'https://mp.weixin.qq.com/s/wr-1',
            publishTime: 1730008000,
          }],
        }),
        fetchArticle: async () => ({ contentHtml: '<p>正文</p>', plainText: '正文', publishTime: 1730008000 }),
        htmlToMarkdown: (h) => h.replace(/<\/?p>/g, ''),
      },
      sleep: async () => {},
    })
    assert.equal(res2.added, 1)
    assert.equal(res2.wereadFallbackCount, 1)
    assert.equal(res2.failed.length, 0)
    assert.ok(!res2.freqControl)
    store.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/* ---------------------------------------------------------------- index.js routes & tool */

test('index.js：/album/discover、/album/subscribe、/weread/cookie 与 wxmp_subscribe_album 端到端', async () => {
  const dir = mkDir()
  const ctx = makeMockCtx()
  const fetchImpl = async (url) => {
    const u = String(url)
    if (u.includes('/mp/appmsgalbum')) {
      return new Response(JSON.stringify({
        base_resp: { ret: 0, err_msg: 'ok' },
        getalbum_resp: {
          base_info: { title: 'AI深度合集', article_count: 2 },
          continue_flag: '0',
          article_list: [
            { title: '合集文章 A', url: 'https://mp.weixin.qq.com/s/artA', create_time: '1730010000', msgid: '201', itemidx: '1' },
            { title: '合集文章 B', url: 'https://mp.weixin.qq.com/s/artB', create_time: '1730009000', msgid: '200', itemidx: '1' },
          ],
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (u.includes('mp.weixin.qq.com/s/')) {
      return new Response(`<!doctype html><html><body>
        <h1 class="rich_media_title">源文章标题</h1>
        <span id="js_name">前沿观察</span>
        <div id="js_content"><p>真实公众号正文段落内容。</p></div>
        <script>
          var biz = "MzA3MDM3NjE5NQ==";
          var publish_time = "1730010000";
          var cgiData = { appmsg_album_info: [{ id: '1375870284640911361', title: 'AI深度合集' }] };
        </script>
      </body></html>`, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    return new Response('not found', { status: 404 })
  }

  try {
    apply(ctx, { dataDir: dir, fetch: fetchImpl, articleIntervalMs: 0, pollIntervalMs: 0 })

    // 1. 通过文章链接自动发现合集（免登录）
    const discRes = await ctx.request('/api/plugins/wxmp/album/discover?url=' + encodeURIComponent('https://mp.weixin.qq.com/s/source1'))
    assert.equal(discRes.status, 200)
    const disc = await discRes.json()
    assert.equal(disc.ok, true)
    assert.equal(disc.kind, 'article')
    assert.equal(disc.nickname, '前沿观察')
    assert.equal(disc.albums.length, 1)
    assert.equal(disc.albums[0].albumId, '1375870284640911361')

    // 2. 通过 URL 一键订阅合集并立即拉取入库（免登录）
    const subRes = await ctx.request(
      '/api/plugins/wxmp/album/subscribe?_method=post&url=' +
      encodeURIComponent('https://mp.weixin.qq.com/s/source1') +
      '&category=' + encodeURIComponent('AI科技'),
    )
    assert.equal(subRes.status, 200)
    const subData = await subRes.json()
    assert.equal(subData.ok, true)
    assert.equal(subData.fakeid, 'album:MzA3MDM3NjE5NQ==:1375870284640911361')
    assert.equal(subData.added, 2)
    assert.equal(subData.contentFetched, 2)

    // 3. 在线拉取接口对 album:* 无需登录
    const onlineRes = await ctx.request('/api/plugins/wxmp/online/articles?fakeid=' + encodeURIComponent(subData.fakeid))
    assert.equal(onlineRes.status, 200)
    const onlineData = await onlineRes.json()
    assert.equal(onlineData.ok, true)
    assert.equal(onlineData.articles.length, 2)

    // 4. 历史拉取接口对 album:* 无需登录
    const histRes = await ctx.request('/api/plugins/wxmp/history?_method=post&fakeid=' + encodeURIComponent(subData.fakeid) + '&count=5&fetchContent=0')
    assert.equal(histRes.status, 200)
    const histData = await histRes.json()
    assert.equal(histData.ok, true)
    assert.equal(histData.fetched, 2)

    // 5. 微信读书 Cookie 保存与状态查询（绝不回显原始 Cookie）
    const wrBad = await ctx.request('/api/plugins/wxmp/weread/cookie?_method=set&cookie=invalid_token')
    assert.equal(wrBad.status, 400)
    const wrSet = await ctx.request('/api/plugins/wxmp/weread/cookie?_method=set&cookie=' + encodeURIComponent('wr_vid=999; wr_skey=supersecret'))
    assert.equal(wrSet.status, 200)
    const wrSetText = await wrSet.text()
    assert.doesNotMatch(wrSetText, /supersecret/)
    const wrStatus = await (await ctx.request('/api/plugins/wxmp/weread/cookie?_method=status')).json()
    assert.equal(wrStatus.configured, true)
    assert.equal('cookie' in wrStatus, false)
    await ctx.request('/api/plugins/wxmp/weread/cookie?_method=clear')
    const wrCleared = await (await ctx.request('/api/plugins/wxmp/weread/cookie?_method=status')).json()
    assert.equal(wrCleared.configured, false)

    // 6. AI 工具 wxmp_subscribe_album 已注册且可用
    assert.ok(ctx.toolsMap.has('wxmp_subscribe_album'))
    const toolOut = await ctx.toolsMap.get('wxmp_subscribe_album').execute({
      url: 'https://mp.weixin.qq.com/mp/appmsgalbum?action=getalbum&__biz=MzA3MDM3NjE5NQ==&album_id=1375870284640911361',
    })
    const parsedTool = JSON.parse(toolOut)
    assert.equal(parsedTool.ok, true)
    assert.equal(parsedTool.fetched, 2)
  } finally {
    ctx.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

/* ---------------------------------------------------------------- Code-review regression tests */

test('安全回归：SSRF 域名校验（fetchArticle / fetchAlbumArticles / fetchWeReadLatest）与 Cookie 头注入防护', async () => {
  // 1. safeWechatArticleUrl & fetchArticle 严格只允许 mp.weixin.qq.com 无端口无认证
  assert.equal(safeWechatArticleUrl('http://127.0.0.1/admin'), '')
  assert.equal(safeWechatArticleUrl('https://mp.weixin.qq.com:8443/s/abc'), '')
  assert.equal(safeWechatArticleUrl('https://user:pass@mp.weixin.qq.com/s/abc'), '')
  assert.equal(safeWechatArticleUrl('https://evil.com/s/abc'), '')
  assert.equal(safeWechatArticleUrl('http://mp.weixin.qq.com/s/abc#rd'), 'https://mp.weixin.qq.com/s/abc')

  let fetched = 0
  await assert.rejects(
    () => fetchArticle('http://127.0.0.1:8080/internal', { fetchImpl: async () => { fetched++; return new Response('') } }),
    RangeError,
  )
  assert.equal(fetched, 0)

  // 2. fetchAlbumArticles 过滤掉非 mp.weixin.qq.com 的恶意链接，且校验数字游标
  await assert.rejects(
    () => fetchAlbumArticles({ biz: 'MzA3MDM3NjE5NQ==', albumId: '1375870284640911361', beginMsgid: '123&evil=1' }, { fetchImpl: async () => new Response('') }),
    RangeError,
  )
  const albRes = await fetchAlbumArticles({ biz: 'MzA3MDM3NjE5NQ==', albumId: '1375870284640911361' }, {
    fetchImpl: async () => new Response(JSON.stringify({
      base_resp: { ret: 0 },
      getalbum_resp: {
        base_info: { title: '合集' },
        article_list: [
          { title: 'SSRF 恶意链接', url: 'http://169.254.169.254/latest/meta-data/', msgid: '1', itemidx: '1' },
          { title: '正常微信链接', url: 'https://mp.weixin.qq.com/s/safe1', msgid: '2', itemidx: '1' },
        ],
      },
    }), { status: 200 }),
  })
  assert.equal(albRes.articles.length, 1)
  assert.equal(albRes.articles[0].link, 'https://mp.weixin.qq.com/s/safe1')

  // 3. fetchWeReadLatest 拒绝非 ASCII/控制字符 Cookie，并过滤非微信链接与非微信图床封面
  await assert.rejects(
    () => fetchWeReadLatest({ fakeid: 'MzIzNjc1NzUzMw==', wereadCookie: 'wr_vid=1\r\nX-Injected: bad' }, { fetchImpl: async () => new Response('') }),
    RangeError,
  )
  await assert.rejects(
    () => fetchWeReadLatest({ fakeid: 'MzIzNjc1NzUzMw==', wereadCookie: 'wr_vid=1; note=中文' }, { fetchImpl: async () => new Response('') }),
    RangeError,
  )
  const wrRes = await fetchWeReadLatest({ fakeid: 'MzIzNjc1NzUzMw==', wereadCookie: 'wr_vid=1; wr_skey=ok' }, {
    fetchImpl: async () => new Response(JSON.stringify({
      items: [
        { title: '恶意', url: 'http://127.0.0.1/x', cover: 'https://evil.com/a.jpg' },
        { title: '合法', url: 'https://mp.weixin.qq.com/s/ok1', cover: 'https://evil.com/a.jpg' },
      ],
    }), { status: 200 }),
  })
  assert.equal(wrRes.articles.length, 1)
  assert.equal(wrRes.articles[0].cover, '')

  // 4. parseAlbumUrl 拒绝端口与非精确路径
  assert.equal(parseAlbumUrl('https://mp.weixin.qq.com:8443/mp/appmsgalbum?__biz=MzA3MDM3NjE5NQ==&album_id=1375870284640911361'), null)
  assert.equal(parseAlbumUrl('https://mp.weixin.qq.com/other/appmsgalbum/fake?__biz=MzA3MDM3NjE5NQ==&album_id=1375870284640911361'), null)
})

test('解析与轮询回归：extractArticleAlbums 精准作用域 + WeRead 不重复冲击 200013 MP 接口 + X-WeRead-Cookie 头传输', async () => {
  // 1. 忽略正文代码/视频对象里的 id+title，支持双引号键与 title 在前的合集对象
  const trickyHtml = `<!doctype html><html><body>
    <div id="js_content"><pre><code>const demo = { id: '9999999999999999999', title: '假合集代码' }</code></pre></div>
    <script>
      var biz = "MzA3MDM3NjE5NQ==";
      var videoInfo = { id: '8888888888888888888', title: '假视频标题' };
      var cgiData = {
        "appmsg_album_info": [
          { "title": "真合集一", "album_id": "1375870284640911361" }
        ]
      };
    </script>
  </body></html>`
  const parsed = parseArticleHtml(trickyHtml)
  assert.equal(parsed.albums.length, 1)
  assert.equal(parsed.albums[0].albumId, '1375870284640911361')
  assert.equal(parsed.albums[0].title, '真合集一')

  // 2. 多 MP 订阅撞 200013 后直接切换 WeRead，不再重复调用 listArticles；单号 miss 不中断后续账号
  const dir = mkDir()
  const ctx = makeMockCtx()
  try {
    const store = openStore(dir)
    store.addSubscription({ fakeid: 'MzIzNjc1NzUzMw==', nickname: '号一' })
    store.addSubscription({ fakeid: 'MzA3MDM3NjE5NQ==', nickname: '号二' })
    store.addSubscription({ fakeid: 'MzI3MTA0MTk1MA==', nickname: '号三' })
    let mpCalls = 0
    const wrCalls = []
    const res = await pollSubscriptions({}, {
      store,
      auth: { getCredentials: () => ({ id: 'a1', token: 'T', cookie: 'C' }) },
      wx: {
        listArticles: async () => { mpCalls++; throw new FreqControlError() },
        fetchWeReadLatest: async ({ fakeid }) => {
          wrCalls.push(fakeid)
          if (fakeid === 'MzA3MDM3NjE5NQ==') return { articles: [] } // 中间单号 miss
          return { articles: [{ aid: fakeid + '_1', title: '文 ' + fakeid, link: 'https://mp.weixin.qq.com/s/' + encodeURIComponent(fakeid), publishTime: 1730001000 }] }
        },
        fetchArticle: async () => ({ contentHtml: '<p>ok</p>', plainText: 'ok', publishTime: 1730001000 }),
        htmlToMarkdown: (h) => h.replace(/<\/?p>/g, ''),
      },
      sleep: async () => {},
    })
    assert.equal(mpCalls, 1) // 仅首号探测一次 MP，确认 200013 后不再冲击 MP
    assert.equal(wrCalls.length, 3) // 全部 3 号均尝试 WeRead，中间单号 miss 不中断第 3 号
    assert.equal(res.added, 2)
    assert.equal(res.wereadFallbackCount, 2)
    assert.equal(res.failed.length, 1)
    assert.equal(res.failed[0].code, 'weread_empty')
    store.close()

    // 3. /weread/cookie 支持 X-WeRead-Cookie 请求头传输（URL 中零凭据）
    apply(ctx, { dataDir: dir, fetch: async () => new Response(''), articleIntervalMs: 0, pollIntervalMs: 0 })
    const hdrRes = await ctx.request('/api/plugins/wxmp/weread/cookie?_method=set', {
      headers: { 'x-weread-cookie': 'wr_vid=12345; wr_skey=headersecret' },
    })
    assert.equal(hdrRes.status, 200)
    const hdrJson = await hdrRes.json()
    assert.equal(hdrJson.configured, true)
    assert.equal('cookie' in hdrJson, false)
  } finally {
    ctx.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

