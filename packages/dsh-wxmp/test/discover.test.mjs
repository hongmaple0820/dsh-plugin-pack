/**
 * 全网公开热点发现与公开文章安全精读单元测试（lib/discover.js + /api/plugins/wxmp/hot/discover + /hot/read + wxmp_discover_hot）。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createDiscoverCache,
  discoverHotArticles,
  fetchPublicArticle,
  isAllowedPublicUrl,
  parseRssFeed,
} from '../lib/discover.js'
import { apply } from '../index.js'

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>量子位</title>
    <item>
      <title><![CDATA[DeepSeek R2 架构技术解析：开源推理效率再突破]]></title>
      <link>https://www.qbitai.com/2026/11/deepseek-r2.html</link>
      <pubDate>Mon, 30 Nov 2026 08:00:00 +0800</pubDate>
      <description><![CDATA[<p>量子位深度解读 DeepSeek R2 的推理架构与成本优势。</p>]]></description>
      <content:encoded><![CDATA[<p>量子位第一时间带来 DeepSeek R2 架构技术解析。</p><p>本文详细拆解了多头潜在注意力与稀疏专家路由在长上下文推理中的工程实现，实测吞吐提升超过 40%，推理延迟大幅降低，适合企业私有化部署与复杂 Agent 编排。</p>]]></content:encoded>
    </item>
    <item>
      <title>恶意协议过滤测试</title>
      <link>javascript:alert(1)</link>
      <description>不应被收录</description>
    </item>
  </channel>
</rss>`

test('parseRssFeed：解析 CDATA、正文 Markdown、发布时间并过滤非 http(s) 链接', () => {
  const parsed = parseRssFeed(SAMPLE_RSS, { id: 'qbitai', name: '量子位', channel: 'ai_tech', tag: 'AI 前沿' })
  assert.equal(parsed.items.length, 1)
  const item = parsed.items[0]
  assert.equal(item.title, 'DeepSeek R2 架构技术解析：开源推理效率再突破')
  assert.equal(item.url, 'https://www.qbitai.com/2026/11/deepseek-r2.html')
  assert.ok(item.publishTime > 0)
  assert.equal(item.hasInlineContent, true)
  assert.match(item.contentMarkdown, /稀疏专家路由/)
})

test('discoverHotArticles：多源聚合、跨平台话题共振、单源容错、缓存与强制刷新', async () => {
  let fetchCount = 0
  const mockFetch = async (url) => {
    fetchCount++
    if (url.includes('type=36kr')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          type: '36kr',
          update_time: '2026-11-30T10:00:00Z',
          list: [
            { index: 1, title: '普通商业动态：咖啡品牌出海加速', url: 'https://36kr.com/p/1001', hot_value: '5200' },
            { index: 2, title: 'DeepSeek 开源生态爆发：芯片与云厂商全面跟进', url: 'https://36kr.com/p/1002', hot_value: '18500' },
          ],
        }),
      }
    }
    if (url.includes('qbitai.com/feed')) {
      return { ok: true, status: 200, text: async () => SAMPLE_RSS }
    }
    if (url.includes('type=ifanr')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          type: 'ifanr',
          update_time: '2026-11-30T10:00:00Z',
          list: [
            { index: 1, title: 'DeepSeek 端侧模型实测：手机离线跑满帧', url: 'https://www.ifanr.com/1600001', hot_value: '9600' },
          ],
        }),
      }
    }
    if (url.includes('type=sspai')) {
      throw new Error('模拟单源超时')
    }
    if (url.includes('type=ithome')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          type: 'ithome',
          update_time: '2026-11-30T10:00:00Z',
          list: [
            { index: 1, title: 'Windows 11 最新预览版更新日志', url: 'https://www.ithome.com/0/800/123.htm', hot_value: '3100' },
          ],
        }),
      }
    }
    return { ok: false, status: 404, text: async () => '' }
  }

  const { sourceCache, failCache, hintCache, inFlight } = createDiscoverCache()
  const now = 1796000000000
  const res = await discoverHotArticles({
    channel: 'ai_tech',
    fetchImpl: mockFetch,
    cache: sourceCache,
    failCache,
    hintCache,
    inFlight,
    nowMs: now,
  })

  // 4 个源成功 + 1 个源（sspai）优雅容错不阻塞整体
  assert.equal(res.loadedSources.length, 4)
  assert.equal(res.failedSources.length, 1)
  assert.equal(res.failedSources[0].id, 'sspai')
  assert.equal(res.totalScanned, 5)

  // DeepSeek 被 36氪 + 量子位 + 爱范儿 3 平台共议，应提取为跨平台热点话题并获得共振加分
  const dsTopic = res.topics.find((t) => t.label.toLowerCase() === 'deepseek')
  assert.ok(dsTopic, '应提取出跨平台热点话题 DeepSeek')
  assert.equal(dsTopic.sourceCount, 3)
  assert.equal(res.articles[0].isCrossPlatform, true)
  assert.match(res.articles[0].title, /DeepSeek/)
  assert.match(res.aiBriefing, /<external_hot_data>/)
  assert.match(res.aiBriefing, /DeepSeek/)

  // 第二次调用（30 秒内）：4 个成功源命中 5 分钟缓存 + 失败源 sspai 命中 45 秒冷却负缓存 -> 零网络请求！
  const beforeSecond = fetchCount
  const cachedRes = await discoverHotArticles({
    channel: 'ai_tech',
    topic: 'DeepSeek',
    fetchImpl: mockFetch,
    cache: sourceCache,
    failCache,
    hintCache,
    inFlight,
    nowMs: now + 30_000,
  })
  assert.equal(fetchCount - beforeSecond, 0, '成功缓存 + 失败负缓存应避免点话题时反复等待超时')
  assert.equal(cachedRes.articles.length, 3)

  // 强制 refresh=true 应跳过成功缓存和失败负缓存，重新拉取全部 5 个源
  const beforeRefresh = fetchCount
  await discoverHotArticles({
    channel: 'ai_tech',
    refresh: true,
    fetchImpl: mockFetch,
    cache: sourceCache,
    failCache,
    hintCache,
    inFlight,
    nowMs: now + 40_000,
  })
  assert.equal(fetchCount - beforeRefresh, 5)

  // 量子位 RSS 条目已写入 hintCache，精读时无需二次发网即可拿到正文
  const beforeRead = fetchCount
  const art = await fetchPublicArticle('https://www.qbitai.com/2026/11/deepseek-r2.html', {
    fetchImpl: mockFetch,
    hintCache,
  })
  assert.equal(fetchCount, beforeRead)
  assert.equal(art.isExternal, true)
  assert.match(art.markdown, /稀疏专家路由/)
})

test('isAllowedPublicUrl & fetchPublicArticle：严格域名白名单与重定向 SSRF 防护', async () => {
  assert.equal(isAllowedPublicUrl('https://36kr.com/p/12345'), true)
  assert.equal(isAllowedPublicUrl('https://www.qbitai.com/2026/11/post.html'), true)
  assert.equal(isAllowedPublicUrl('https://zhuanlan.zhihu.com/p/999'), true)
  // 拒绝内网、元数据、非白名单、非标准/错配端口、带凭证及危险协议
  assert.equal(isAllowedPublicUrl('http://127.0.0.1:8080/secret'), false)
  assert.equal(isAllowedPublicUrl('http://169.254.169.254/latest/meta-data/'), false)
  assert.equal(isAllowedPublicUrl('https://evil.example.com/phish'), false)
  assert.equal(isAllowedPublicUrl('https://36kr.com:8443/p/1'), false)
  assert.equal(isAllowedPublicUrl('http://36kr.com:443/p/1'), false)
  assert.equal(isAllowedPublicUrl('https://36kr.com:80/p/1'), false)
  assert.equal(isAllowedPublicUrl('https://user:pass@36kr.com/p/1'), false)
  assert.equal(isAllowedPublicUrl('javascript:alert(1)'), false)

  await assert.rejects(
    () => fetchPublicArticle('http://127.0.0.1/admin', { fetchImpl: async () => { throw new Error('不应触发请求') } }),
    RangeError,
  )

  // 禁止跳转到白名单外域名
  await assert.rejects(
    () => fetchPublicArticle('https://36kr.com/p/redirect', {
      hintCache: new Map(),
      fetchImpl: async () => ({
        ok: false,
        status: 302,
        headers: new Headers({ location: 'http://127.0.0.1/internal' }),
      }),
    }),
    RangeError,
  )

  // 正常 HTML <article> 转为 Markdown
  const okArt = await fetchPublicArticle('https://www.ifanr.com/1600001', {
    hintCache: new Map(),
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: async () => `<html><head><title>爱范儿深度测评</title></head><body><nav>导航栏</nav><article><h1>端侧 AI 模型实测</h1><p>我们在最新旗舰手机上对多款开源量化模型进行了全面基准测试，记录了首字延迟、持续吞吐与功耗表现。测试结果显示，4-bit 量化后的小参数模型已经能够在离线状态下流畅完成文档摘要、信息抽取与本地知识检索任务。</p></article></body></html>`,
    }),
  })
  assert.equal(okArt.title, '爱范儿深度测评')
  assert.equal(okArt.isExternal, true)
  assert.match(okArt.markdown, /首字延迟/)
  assert.ok(!okArt.markdown.includes('导航栏'))

  // 回归：嵌套 <div> 不得在第一个内层 </div> 处提前截断正文
  const nestedArt = await fetchPublicArticle('https://36kr.com/p/nested-div', {
    hintCache: new Map(),
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: async () => `<html><head><title>嵌套容器测试</title></head><body><div class="article-content"><div class="lead"><p>第一段导语介绍背景与核心问题。</p></div><div class="body"><p>第二段核心正文内容依然完整保留，不会被外层非贪婪正则在内层闭合标签处截断，从而保证 AI 研读能看到完整的文章论据与数据。</p></div></div></body></html>`,
    }),
  })
  assert.match(nestedArt.markdown, /第一段导语/)
  assert.match(nestedArt.markdown, /第二段核心正文内容依然完整保留/)

  // 回归：未闭合 <header> 不得跨标签吞噬正文、og:title 含单引号不截断、&copy; 正确解码、javascript: 链接剥离
  const edgeArt = await fetchPublicArticle('https://www.qbitai.com/2026/12/edge.html', {
    hintCache: new Map(),
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: async () => `<html><head><meta property="og:title" content="OpenAI's New Agent Architecture"></head><body><header>顶部横幅<article><p>这里是完整的量子位深度正文内容，讨论多智能体编排与安全隔离机制，确保未闭合头部标签不会吃掉主体段落。<a href="javascript:alert(1)">危险脚本</a>与<a href="https://www.qbitai.com/">官网链接</a>，版权所有&copy;2026。</p></article><footer>底部</footer></body></html>`,
    }),
  })
  assert.equal(edgeArt.title, "OpenAI's New Agent Architecture")
  assert.match(edgeArt.markdown, /版权所有©2026/)
  assert.ok(!edgeArt.markdown.includes('javascript:'))
  assert.match(edgeArt.markdown, /\[官网链接\]\(https:\/\/www\.qbitai\.com\/\)/)

  // 回归：上游 RSS 302 跳转至内网被拦截，CDATA 内 <code>&lt;script&gt;</code> 实体保留不被提前剥离
  const cdataRss = `<rss><channel><item><title>实体测试</title><link>https://www.qbitai.com/2026/12/code.html</link><content:encoded><![CDATA[<p>示例代码如下，展示转义尖括号在代码段内能够完整保留而不被当作标签删除，同时完整解码&copy;符号与破折号&mdash;确保排版准确：</p><pre><code>&lt;script&gt;console.log(1)&lt;/script&gt;</code></pre>]]></content:encoded></item></channel></rss>`
  const parsedCode = parseRssFeed(cdataRss, { id: 'qbitai', name: '量子位', channel: 'ai_tech', tag: 'AI' })
  assert.match(parsedCode.items[0].contentMarkdown, /<script>console\.log\(1\)<\/script>/)
  assert.match(parsedCode.items[0].contentMarkdown, /©符号与破折号—/)

  const ssrfFeedRes = await discoverHotArticles({
    source: '36kr',
    cache: new Map(),
    failCache: new Map(),
    hintCache: new Map(),
    inFlight: new Map(),
    fetchImpl: async () => ({
      ok: false,
      status: 302,
      headers: new Headers({ location: 'http://127.0.0.1/secret' }),
    }),
  })
  assert.equal(ssrfFeedRes.loadedSources.length, 0)
  assert.equal(ssrfFeedRes.failedSources.length, 1)
  assert.match(ssrfFeedRes.failedSources[0].error, /白名单/)
})

test('index.js：/api/plugins/wxmp/hot/discover、/hot/read 与 wxmp_discover_hot 端到端', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wxmp-discover-route-'))
  try {
    const routes = new Map()
    const tools = new Map()
    const ctx = {
      tools: { register: (t) => { tools.set(t.name, t); return () => {} } },
      webServer: { register: (spec) => { routes.set(spec.path, spec.resource); return () => {} } },
      effect: () => {},
      logger: { warn: () => {}, debug: () => {} },
    }
    const mockFetch = async (url) => {
      if (url.includes('type=juejin')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            type: 'juejin',
            update_time: '2026-11-30T10:00:00Z',
            list: [
              { index: 1, title: 'Node.js 22 零依赖高性能网关实践', url: 'https://juejin.cn/post/123456', hot_value: '8900' },
            ],
          }),
        }
      }
      if (url.includes('type=csdn')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            type: 'csdn',
            update_time: '2026-11-30T10:00:00Z',
            list: [
              { index: 1, title: 'Node.js 22 生产环境内存排查手册', url: 'https://blog.csdn.net/u1/article/details/1', hot_value: '4300' },
            ],
          }),
        }
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
        text: async () => '<html><head><title>Node.js 22 实践</title></head><body><article><p>这是一篇详尽的 Node.js 22 零依赖高性能网关实践文章，涵盖原生 fetch、流式代理、背压控制以及内存泄漏排查的完整工程细节，帮助研发团队在生产环境稳定运行。</p></article></body></html>',
      }
    }

    apply(ctx, { dataDir: dir, fetch: mockFetch, pollIntervalMs: 0 })
    const call = (path) => routes.get(path.split('?')[0])(new Request('http://127.0.0.1:18765' + path))

    assert.ok(tools.has('wxmp_discover_hot'))
    const dRes = await (await call('/api/plugins/wxmp/hot/discover?channel=dev')).json()
    assert.equal(dRes.ok, true)
    assert.equal(dRes.loadedSources.length, 2)
    assert.equal(dRes.articles.length, 2)

    const toolOut = JSON.parse(await tools.get('wxmp_discover_hot').execute({ channel: 'dev' }))
    assert.equal(toolOut.channel, 'dev')
    assert.equal(toolOut.articles.length, 2)
    assert.match(toolOut.aiBriefing, /Node\.js/)

    const readRes = await (await call('/api/plugins/wxmp/hot/read?url=' + encodeURIComponent('https://juejin.cn/post/123456'))).json()
    assert.equal(readRes.ok, true)
    assert.match(readRes.article.markdown, /流式代理/)

    // 非白名单 URL 应返回 400
    const badRes = await call('/api/plugins/wxmp/hot/read?url=' + encodeURIComponent('http://127.0.0.1:8080/x'))
    assert.equal(badRes.status, 400)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
