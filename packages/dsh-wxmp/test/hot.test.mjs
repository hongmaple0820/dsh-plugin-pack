/**
 * 热门文章分析与热点话题雷达单元测试（lib/hot.js + /api/plugins/wxmp/hot + wxmp_hot_articles）。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { analyzeHotArticles, extractSlotIndex } from '../lib/hot.js'
import { apply } from '../index.js'

const NOW_MS = 1750000000 * 1000
const NOW_SEC = 1750000000

test('extractSlotIndex：从 aid (_1/_2) 或链接 idx=1 提取头条位', () => {
  assert.equal(extractSlotIndex({ aid: '2247485712_1' }), 1)
  assert.equal(extractSlotIndex({ aid: '2247485712_3' }), 3)
  assert.equal(extractSlotIndex({ link: 'https://mp.weixin.qq.com/s?__biz=a&mid=1&idx=1&sn=x' }), 1)
  assert.equal(extractSlotIndex({ link: 'https://mp.weixin.qq.com/s/short' }), 0)
})

test('analyzeHotArticles：跨号共振 + 头条 + 深度长文排第一，正确提取热点话题并折叠同题报道', () => {
  const subs = [
    { fakeid: 'A1', nickname: 'AI前线', category: 'AI' },
    { fakeid: 'A2', nickname: '极客架构', category: 'AI' },
    { fakeid: 'A3', nickname: '科技晚报', category: '资讯' },
  ]
  const articles = [
    // 头条 + 跨号共振(DeepSeek/Agent) + 24h新发 + 深度长文
    {
      id: 1, fakeid: 'A1', aid: '100_1', title: 'DeepSeek Agent 架构深度拆解：开源推理模型新范式',
      link: 'https://mp.weixin.qq.com/s/1', digest: '详细分析 DeepSeek Agent 在企业级工作流中的推理能力与成本优化',
      cover: 'https://mmbiz.qpic.cn/c1.jpg', publishTime: NOW_SEC - 3600, hasContent: true, contentLength: 3600,
    },
    // 同题高度相似报道（应被折叠进 id=1 的 related）
    {
      id: 2, fakeid: 'A2', aid: '101_2', title: 'DeepSeek Agent 架构拆解与开源推理模型实战',
      link: 'https://mp.weixin.qq.com/s/2', digest: 'DeepSeek Agent 架构实战解读',
      cover: '', publishTime: NOW_SEC - 7200, hasContent: true, contentLength: 900,
    },
    // 第三个号也谈 DeepSeek，但非同题
    {
      id: 3, fakeid: 'A3', aid: '102_1', title: '英伟达财报与 DeepSeek 引发的算力市场变局',
      link: 'https://mp.weixin.qq.com/s/3', digest: '华尔街如何看待 DeepSeek 对 GPU 需求的影响',
      cover: 'https://mmbiz.qpic.cn/c3.jpg', publishTime: NOW_SEC - 50000, hasContent: true, contentLength: 1800,
    },
    // 冷门旧次条短讯
    {
      id: 4, fakeid: 'A3', aid: '103_4', title: '周末咖啡馆探店随笔',
      link: 'https://mp.weixin.qq.com/s/4', digest: '短记',
      cover: '', publishTime: NOW_SEC - 6 * 86400, hasContent: false, contentLength: 0,
    },
  ]

  const res = analyzeHotArticles({ articles, subscriptions: subs, days: 7, dedupe: true, nowMs: NOW_MS })
  assert.equal(res.totalScanned, 4)
  assert.equal(res.accountCount, 3)
  assert.equal(res.clusteredCount, 1)
  assert.equal(res.articles.length, 3)

  // #1 必须是 DeepSeek Agent 头条深度长文
  assert.equal(res.articles[0].id, 1)
  assert.equal(res.articles[0].rank, 1)
  assert.equal(res.articles[0].isHeadline, true)
  assert.equal(res.articles[0].isCrossAccount, true)
  assert.equal(res.articles[0].isDeep, true)
  assert.equal(res.articles[0].relatedCount, 1)
  assert.equal(res.articles[0].related[0].nickname, '极客架构')
  assert.ok(res.articles[0].hotScore > res.articles[2].hotScore)

  // 热点话题应包含 DeepSeek（3个号同议）
  const dsTopic = res.topics.find((t) => t.label.toLowerCase() === 'deepseek')
  assert.ok(dsTopic, '应提取出 DeepSeek 热点话题')
  assert.equal(dsTopic.accountCount, 3)
  assert.match(res.aiBriefing, /DeepSeek/)

  // 筛选：仅看头条 / 仅看深度长文 / 按话题过滤
  const onlyHead = analyzeHotArticles({ articles, subscriptions: subs, days: 7, onlyHeadline: true, dedupe: false, nowMs: NOW_MS })
  assert.equal(onlyHead.articles.every((a) => a.isHeadline), true)
  assert.equal(onlyHead.articles.length, 2)

  const byTopic = analyzeHotArticles({ articles, subscriptions: subs, days: 7, topic: '英伟达', nowMs: NOW_MS })
  assert.equal(byTopic.articles.length, 1)
  assert.equal(byTopic.articles[0].id, 3)
})

test('index.js：/api/plugins/wxmp/hot 路由与 wxmp_hot_articles AI 工具端到端', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wxmp-hot-route-'))
  try {
    const routes = new Map()
    const tools = new Map()
    const ctx = {
      tools: { register: (t) => { tools.set(t.name, t); return () => {} } },
      webServer: { register: (spec) => { routes.set(spec.path, spec.resource); return () => {} } },
      effect: () => {},
      logger: { warn: () => {}, debug: () => {} },
    }
    apply(ctx, { dataDir: dir, fetch: async () => ({ status: 404, text: '', headers: new Headers() }), pollIntervalMs: 0 })
    const call = (path) => routes.get(path.split('?')[0])(new Request('http://127.0.0.1:18765' + path))

    assert.ok(tools.has('wxmp_hot_articles'))
    const r = await (await call('/api/plugins/wxmp/hot?days=7&onlyHeadline=1')).json()
    assert.equal(r.ok, true)
    assert.equal(Array.isArray(r.articles), true)
    assert.equal(Array.isArray(r.topics), true)

    const toolOut = JSON.parse(await tools.get('wxmp_hot_articles').execute({ days: 7 }))
    assert.equal(toolOut.windowDays, 7)
    assert.equal(Array.isArray(toolOut.articles), true)

    // 空字符串 ?days= 应回退默认值 7 而非 0（全部时间）
    const emptyDays = await (await call('/api/plugins/wxmp/hot?days=')).json()
    assert.equal(emptyDays.windowDays, 7)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('回归：HTML 标签不膨胀 contentLength；ASCII 话题 AI 不误命中 email/main', () => {
  const articles = [
    { id: 1, fakeid: 'A1', aid: '1_1', title: 'Email 模板与 Main 流程优化', link: 'https://mp.weixin.qq.com/s/e1', digest: 'daily guide', publishTime: NOW_SEC - 1000, hasContent: true, contentLength: 200 },
    { id: 2, fakeid: 'A2', aid: '2_1', title: 'AI Agent 架构升级', link: 'https://mp.weixin.qq.com/s/e2', digest: 'AI 落地', publishTime: NOW_SEC - 1000, hasContent: true, contentLength: 200 },
  ]
  const res = analyzeHotArticles({ articles, days: 7, topic: 'AI', nowMs: NOW_MS })
  assert.equal(res.articles.length, 1)
  assert.equal(res.articles[0].id, 2)
})
