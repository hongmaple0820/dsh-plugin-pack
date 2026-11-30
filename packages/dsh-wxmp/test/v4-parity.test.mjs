/**
 * V4 全面对标 wechat-download-api 回归测试：
 * - 5 种微信内容类型解析（图文 type=8 / 短内容 type=10 / 音频分享 type=7 / 纯图 / 标准）
 * - 验证页（CaptchaRequiredError）与永久不可用状态（ArticleUnavailableError）
 * - ret=200013 FreqControlError 与 ret=200003/200040 LoginExpiredError
 * - 黑名单增删查与轮询跳过、频控立即中止
 * - 图片代理（白名单 + 非微信域名 403）、主体信息、实时线上列表、增量 Feed + 单篇 .md、/stats、RSS 图片代理改写
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  listArticles, searchBiz, fetchArticle, parseArticleHtml,
  LoginExpiredError, FreqControlError, CaptchaRequiredError, ArticleUnavailableError,
} from '../lib/wechat.js'
import { openStore } from '../lib/store.js'
import { pollSubscriptions } from '../lib/poll.js'
import { generateRss } from '../lib/rss.js'
import { apply } from '../index.js'

test('wechat.js：ret=200013 抛 FreqControlError，ret=200003/200040 抛 LoginExpiredError，且携带 search_field 与 lang', async () => {
  const urls = []
  const mkFetch = (payload) => async (u) => {
    urls.push(u)
    return { status: 200, text: JSON.stringify(payload), headers: new Headers() }
  }
  await assert.rejects(
    listArticles({ fakeid: 'F1', keyword: 'AI' }, { fetchImpl: mkFetch({ base_resp: { ret: 200013, err_msg: 'freq control' } }), credentials: { token: 'T', cookie: 'c=1' } }),
    (e) => e instanceof FreqControlError,
  )
  assert.match(urls[0], /search_field=7/)
  assert.match(urls[0], /lang=zh_CN/)

  await assert.rejects(
    listArticles({ fakeid: 'F1' }, { fetchImpl: mkFetch({ base_resp: { ret: 200003, err_msg: 'invalid session' } }), credentials: { token: 'T', cookie: 'c=1' } }),
    (e) => e instanceof LoginExpiredError,
  )
  assert.match(urls[1], /search_field=null/)

  await assert.rejects(
    searchBiz({ query: '测试' }, { fetchImpl: mkFetch({ base_resp: { ret: 200040, err_msg: 'invalid csrf token' } }), credentials: { token: 'T', cookie: 'c=1' } }),
    (e) => e instanceof LoginExpiredError,
  )
  assert.match(urls[2], /lang=zh_CN/)
  assert.match(urls[2], /f=json/)
})

test('wechat.js：支持图文 type=8 / 短内容 type=10 / 音频分享 type=7 / 纯图文章', () => {
  const type8 = `<html><head><meta property="og:title" content="小绿书图文"><meta name="description" content="第一行\\x0a第二行"></head><body><script>
    window.item_show_type = '8';
    var nickname = '图文号';
    var picture_page_info_list = [
      {
        width: 800,
        cdn_url: 'https://mmbiz.qpic.cn/pic1.jpg'
      },
      {
        width: 800,
        cdn_url: 'https://mmbiz.qpic.cn/pic2.jpg'
      }
    ];
  </script></body></html>`
  const a8 = parseArticleHtml(type8)
  assert.equal(a8.contentType, 'image_text')
  assert.equal(a8.title, '小绿书图文')
  assert.equal(a8.images.length, 2)
  assert.match(a8.plainText, /第一行/)

  const type10 = `<html><head><meta property="og:title" content="短内容动态"></head><body><script>
    window.item_show_type = '10';
    var data = { content_noencode: '这是一条超过十个字的微信短内容转发消息，包含核心观点。' };
  </script></body></html>`
  const a10 = parseArticleHtml(type10)
  assert.equal(a10.contentType, 'short_content')
  assert.match(a10.plainText, /微信短内容转发消息/)

  const type7 = `<html><head><meta property="og:title" content="播客音频"><meta property="og:image" content="https://mmbiz.qpic.cn/audio.jpg"></head><body><script>window.item_show_type = '7';</script></body></html>`
  const a7 = parseArticleHtml(type7)
  assert.equal(a7.contentType, 'audio_share')
  assert.equal(a7.images[0], 'https://mmbiz.qpic.cn/audio.jpg')

  const pureImg = `<html><body><h1 class="rich_media_title">纯图相册</h1><div id="js_content"><p><img data-src="https://mmbiz.qpic.cn/p1.jpg"><img data-src="https://mmbiz.qpic.cn/p2.jpg"></p></div></body></html>`
  const ap = parseArticleHtml(pureImg)
  assert.equal(ap.contentType, 'pure_image')
  assert.equal(ap.plainText, '[纯图片文章，共 2 张图片]')
})

test('wechat.js：识别验证页（CaptchaRequiredError）与永久不可用（ArticleUnavailableError）', async () => {
  const verifyHtml = '<html><body><div>环境异常，完成验证后即可继续访问</div><a href="#">去验证</a></body></html>'
  await assert.rejects(
    fetchArticle('https://mp.weixin.qq.com/s/verify1', { fetchImpl: async () => ({ status: 200, text: verifyHtml, headers: new Headers() }) }),
    (e) => e instanceof CaptchaRequiredError && e.verifyUrl === 'https://mp.weixin.qq.com/s/verify1',
  )

  const deletedHtml = '<html><body><div>该内容已被发布者删除</div></body></html>'
  await assert.rejects(
    fetchArticle('https://mp.weixin.qq.com/s/del1', { fetchImpl: async () => ({ status: 200, text: deletedHtml, headers: new Headers() }) }),
    (e) => e instanceof ArticleUnavailableError && e.reason === '已被发布者删除',
  )

  // 正常文章正文中引用“内容已删除 / 环境异常 / 去验证”不应误判为不可用或验证页
  const normalQuoting = '<html><body><h1 class="rich_media_title">风控指南</h1><div id="js_content"><p>遇到环境异常、去验证或内容已删除时的排查步骤。</p></div></body></html>'
  const okArt = await fetchArticle('https://mp.weixin.qq.com/s/ok1', { fetchImpl: async () => ({ status: 200, text: normalQuoting, headers: new Headers() }) })
  assert.equal(okArt.title, '风控指南')
  assert.match(okArt.plainText, /排查步骤/)
})

test('pollSubscriptions：跳过黑名单公众号，且遇 FreqControlError 立即中止本轮', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wxmp-v4-poll-'))
  try {
    const store = openStore(dir)
    store.addSubscription({ fakeid: 'BL1', nickname: '黑名单号' })
    store.addSubscription({ fakeid: 'OK1', nickname: '正常号1' })
    store.addSubscription({ fakeid: 'OK2', nickname: '正常号2' })
    store.addBlacklist({ fakeid: 'BL1', nickname: '黑名单号', reason: 'manual' })

    const called = []
    const res = await pollSubscriptions({}, {
      store,
      auth: { getCredentials: () => ({ token: 'T', cookie: 'c=1' }) },
      wx: {
        listArticles: async ({ fakeid }) => {
          called.push(fakeid)
          throw new FreqControlError()
        },
        fetchArticle: async () => ({}),
        htmlToMarkdown: (s) => s,
      },
      intervalMs: 0,
    })
    assert.equal(res.skippedBlacklisted, 1)
    assert.equal(res.freqControl, true)
    assert.equal(called.length, 1, '命中频控应立刻中止，不再请求第二个公众号')
    assert.notEqual(called[0], 'BL1')
    assert.equal(res.failed.length, 1)
    assert.equal(res.failed[0].code, 'freq_control')
    store.close?.()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('generateRss：有 siteUrl 时自动将微信 CDN 图片改写为图片代理路径', () => {
  const xml = generateRss({
    subscriptions: { fakeid: 'F1', nickname: '测试号', headImg: 'https://mmbiz.qpic.cn/head.png' },
    articles: [{ title: '文章1', link: 'https://mp.weixin.qq.com/s/a1', cover: 'https://mmbiz.qpic.cn/c1.jpg', content: '<p><img src="https://mmbiz.qpic.cn/b1.jpg"/></p>', publishTime: 1750000000 }],
    siteUrl: 'http://127.0.0.1:18765',
  })
  assert.match(xml, /\/api\/plugins\/wxmp\/image\?url=https%3A%2F%2Fmmbiz\.qpic\.cn%2Fhead\.png/)
  assert.match(xml, /\/api\/plugins\/wxmp\/image\?url=https%3A%2F%2Fmmbiz\.qpic\.cn%2Fc1\.jpg/)
  assert.match(xml, /\/api\/plugins\/wxmp\/image\?url=https%3A%2F%2Fmmbiz\.qpic\.cn%2Fb1\.jpg/)
})

test('index.js：图片代理、主体信息、在线列表、黑名单、增量 Feed + 单篇 .md、/stats 路由端到端', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wxmp-v4-idx-'))
  try {
    writeFileSync(join(dir, '.credentials.json'), JSON.stringify({
      token: 'T123', cookie: 'slave_sid=ok', fakeid: 'SELF', nickname: '测试后台', expireAtMs: Date.now() + 86400000,
    }))
    const routes = new Map()
    const tools = new Map()
    const ctx = {
      tools: { register: (t) => { tools.set(t.name, t); return () => {} } },
      webServer: { register: (spec) => { routes.set(spec.path, spec.resource); return () => {} } },
      effect: () => {},
      logger: { warn: () => {}, debug: () => {} },
    }
    const fetchImpl = async (url, init = {}) => {
      if (url.includes('mmbiz.qpic.cn')) {
        assert.equal(init.headers?.Referer, 'https://mp.weixin.qq.com/')
        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
        return { status: 200, headers: new Headers({ 'content-type': 'image/jpeg', 'content-length': '4' }), arrayBuffer: async () => bytes.buffer }
      }
      if (url.includes('/mp/authorinfo')) {
        return { status: 200, text: JSON.stringify({ base_resp: { ret: 0 }, identity_name: '某科技公司', is_verify: 1, original_article_count: 88 }), headers: new Headers() }
      }
      if (url.includes('/cgi-bin/appmsgpublish')) {
        const publishPage = JSON.stringify({
          total_count: 1,
          is_continue: 0,
          publish_list: [{
            publish_info: JSON.stringify({
              appmsgex: [{ aid: '1_1', title: '线上新文', link: 'https://mp.weixin.qq.com/s/live1', update_time: 1750000100, create_time: 1750000100, digest: '摘要', cover: 'https://mmbiz.qpic.cn/c.jpg', author: '作者A' }],
            }),
          }],
        })
        return { status: 200, text: JSON.stringify({ base_resp: { ret: 0 }, publish_page: publishPage }), headers: new Headers() }
      }
      if (url.includes('mp.weixin.qq.com/s/live1')) {
        return { status: 200, text: '<html><body><h1 class="rich_media_title">线上新文</h1><a id="js_name">作者A</a><div id="js_content"><p>正文内容</p></div></body></html>', headers: new Headers() }
      }
      return { status: 404, text: '', headers: new Headers() }
    }

    apply(ctx, { dataDir: dir, fetch: fetchImpl, pollIntervalMs: 0 })
    const call = (path) => routes.get(path.split('?')[0])(new Request('http://127.0.0.1:18765' + path))

    // 1. 图片代理：允许微信 CDN 光栅图 + 安全响应头，拒绝非微信域名、带端口/认证、非光栅 MIME (SVG/HTML)
    const imgOk = await call('/api/plugins/wxmp/image?url=' + encodeURIComponent('https://mmbiz.qpic.cn/demo.jpg'))
    assert.equal(imgOk.status, 200)
    assert.equal(imgOk.headers.get('content-type'), 'image/jpeg')
    assert.equal(imgOk.headers.get('x-content-type-options'), 'nosniff')
    assert.match(imgOk.headers.get('content-security-policy') || '', /sandbox/)
    const imgDeny = await call('/api/plugins/wxmp/image?url=' + encodeURIComponent('https://evil.example.com/a.jpg'))
    assert.equal(imgDeny.status, 403)
    const imgPortDeny = await call('/api/plugins/wxmp/image?url=' + encodeURIComponent('https://mmbiz.qpic.cn:8443/a.jpg'))
    assert.equal(imgPortDeny.status, 403)

    // 2. 主体信息
    const infoRes = await (await call('/api/plugins/wxmp/account/info?fakeid=F_TEST')).json()
    assert.equal(infoRes.ok, true)
    assert.equal(infoRes.identityName, '某科技公司')
    assert.equal(infoRes.originalCount, 88)

    // 3. 在线列表（自动落库元数据）
    await call('/api/plugins/wxmp/subscribe?_method=post&fakeid=F_TEST&nickname=测试号')
    const onlineRes = await (await call('/api/plugins/wxmp/online/articles?fakeid=F_TEST')).json()
    assert.equal(onlineRes.ok, true)
    assert.equal(onlineRes.articles.length, 1)

    // 4. 增量 Feed + 单篇 .md 下载
    const feedRes = await (await call('/api/plugins/wxmp/feed/articles.json?since=0')).json()
    assert.equal(feedRes.ok, true)
    assert.equal(feedRes.articles.length, 1)
    assert.equal(feedRes.next_since, 1750000100)
    // 通过 link 触发单篇 .md 下载（若库内缺正文先实时读取回填）
    await call('/api/plugins/wxmp/article?link=' + encodeURIComponent('https://mp.weixin.qq.com/s/live1'))
    const mdRes = await call('/api/plugins/wxmp/feed/article.md?link=' + encodeURIComponent('https://mp.weixin.qq.com/s/live1'))
    assert.equal(mdRes.status, 200)
    const mdText = await mdRes.text()
    assert.match(mdText, /^---\n/)
    assert.match(mdText, /title: "线上新文"/)
    assert.match(mdText, /正文内容/)

    // 5. 黑名单路由
    const blAdd = await (await call('/api/plugins/wxmp/blacklist?_method=add&fakeid=F_BAD&nickname=坏号')).json()
    assert.equal(blAdd.ok, true)
    assert.equal(blAdd.blacklist.length, 1)
    const blDel = await (await call('/api/plugins/wxmp/blacklist?_method=remove&fakeid=F_BAD')).json()
    assert.equal(blDel.ok, true)
    assert.equal(blDel.blacklist.length, 0)

    // 6. 系统 /stats 路由 + 新增 AI 工具
    const statsRes = await (await call('/api/plugins/wxmp/stats')).json()
    assert.equal(statsRes.ok, true)
    assert.equal(statsRes.library.subscriptions, 1)
    assert.equal(statsRes.library.totalArticles, 1)
    assert.ok(tools.has('wxmp_account_info'))
    assert.ok(tools.has('wxmp_blacklist'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('回归：index.js /rss/poll?_method=post 必须向 appmsgpublish 转发 token 与 Cookie，不得漏传导致 200003 误登出', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wxmp-v4-pollcred-'))
  try {
    writeFileSync(join(dir, '.credentials.json'), JSON.stringify({
      token: 'REAL_TOKEN_999', cookie: 'slave_sid=REAL_COOKIE', fakeid: 'SELF', nickname: '主号', expireAtMs: Date.now() + 86400000,
    }))
    const routes = new Map()
    const prefixRoutes = []
    const ctx = {
      tools: { register: () => () => {} },
      webServer: {
        register: (spec) => {
          if (spec.kind === 'prefix') prefixRoutes.push(spec)
          else routes.set(spec.path, spec.resource)
          return () => {}
        },
      },
      effect: () => {},
      logger: { warn: () => {}, debug: () => {} },
    }
    let sawToken = ''
    let sawCookie = ''
    const fetchImpl = async (url, init = {}) => {
      if (url.includes('/cgi-bin/appmsgpublish')) {
        sawToken = new URL(url).searchParams.get('token') || ''
        sawCookie = String(init.headers?.Cookie || '')
        const publishPage = JSON.stringify({
          total_count: 1,
          is_continue: 0,
          publish_list: [{
            publish_info: JSON.stringify({
              appmsgex: [{ aid: '2_1', title: '轮询拉到的文章', link: 'https://mp.weixin.qq.com/s/polled1', update_time: 1750000200, create_time: 1750000200, digest: '摘要', cover: '', author: '作者' }],
            }),
          }],
        })
        return { status: 200, text: JSON.stringify({ base_resp: { ret: 0 }, publish_page: publishPage }), headers: new Headers() }
      }
      if (url.includes('mp.weixin.qq.com/s/polled1')) {
        return { status: 200, text: '<html><body><h1 class="rich_media_title">轮询拉到的文章</h1><div id="js_content"><p>真实正文</p></div></body></html>', headers: new Headers() }
      }
      return { status: 404, text: '', headers: new Headers() }
    }
    apply(ctx, { dataDir: dir, fetch: fetchImpl, pollIntervalMs: 0, articleIntervalMs: 0 })
    const call = (path) => {
      const p = path.split('?')[0]
      const h = routes.get(p) || prefixRoutes.find((r) => p.startsWith(r.path))?.resource
      return h(new Request('http://127.0.0.1:18765' + path))
    }
    await call('/api/plugins/wxmp/subscribe?_method=post&fakeid=F_POLL&nickname=测试号')
    const pollRes = await (await call('/api/plugins/wxmp/rss/poll?_method=post')).json()
    assert.equal(pollRes.ok, true)
    assert.equal(pollRes.loginExpired, false)
    assert.equal(pollRes.added, 1)
    assert.equal(sawToken, 'REAL_TOKEN_999')
    assert.match(sawCookie, /slave_sid=REAL_COOKIE/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
