import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildBindPlan, ensureDomainAndDns, hostnameOf, inferApexZone,
  parseArgs, resolveTokenAuth, verifyHttps,
} from './bind-domain.mjs'

const jsonRes = (json, status = 200) => ({
  status,
  text: async () => JSON.stringify(json),
})

test('parseArgs: domain/project/account-id/dry-run/verify-only', () => {
  const d = parseArgs([])
  assert.equal(d.domain, 'dsh.hongmaple.top')
  assert.equal(d.project, 'dsh-plugin-pack')
  assert.equal(d.verifyOnly, '')

  const o = parseArgs(['--domain', 'x.example.com', '--project', 'p1', '--account-id', 'acc1', '--dry-run', '--json'])
  assert.equal(o.domain, 'x.example.com')
  assert.equal(o.project, 'p1')
  assert.equal(o.accountId, 'acc1')
  assert.equal(o.dryRun, true)
  assert.equal(o.json, true)

  assert.equal(parseArgs(['--verify-only']).verifyOnly, '__DEFAULT__')
  assert.equal(parseArgs(['--verify-only', 'https://a.test/']).verifyOnly, 'https://a.test/')
  assert.throws(() => parseArgs(['--bogus']), /未知参数/)
})

test('hostnameOf / inferApexZone', () => {
  assert.equal(hostnameOf('https://dsh.hongmaple.top/robots.txt'), 'dsh.hongmaple.top')
  assert.equal(hostnameOf('dsh.hongmaple.top'), 'dsh.hongmaple.top')
  assert.equal(inferApexZone('dsh.hongmaple.top'), 'hongmaple.top')
  assert.equal(inferApexZone('pages.dev'), 'pages.dev')
})

test('buildBindPlan: valid host yields DNS + verify steps; pages.dev rejected', () => {
  const plan = buildBindPlan({ domain: 'dsh.hongmaple.top', project: 'dsh-plugin-pack', tokenPresent: true })
  assert.equal(plan.ok, true)
  assert.equal(plan.host, 'dsh.hongmaple.top')
  assert.equal(plan.pagesHost, 'dsh-plugin-pack.pages.dev')
  assert.equal(plan.zone, 'hongmaple.top')
  assert.ok(plan.steps.some((s) => s.includes('CNAME')))
  assert.ok(plan.steps.some((s) => s.includes('HTTPS 200')))

  const bad = buildBindPlan({ domain: 'foo.pages.dev' })
  assert.equal(bad.ok, false)
})

test('resolveTokenAuth: verifies token and auto-resolves account id', async () => {
  const seen = []
  const fetchImpl = async (url) => {
    seen.push(url)
    if (url.includes('/user/tokens/verify')) return jsonRes({ success: true, result: { status: 'active' } })
    if (url.includes('/accounts?')) return jsonRes({ success: true, result: [{ id: 'acct-1', name: 'Test Account' }] })
    throw new Error(`unexpected url ${url}`)
  }
  const auth = await resolveTokenAuth({ token: 'tok', fetchImpl })
  assert.equal(auth.accountId, 'acct-1')
  assert.equal(auth.accountName, 'Test Account')
  assert.ok(seen.some((u) => u.includes('/user/tokens/verify')))
})

test('resolveTokenAuth: invalid token rejected', async () => {
  const fetchImpl = async () => jsonRes({ success: false }, 400)
  await assert.rejects(() => resolveTokenAuth({ token: 'bad', fetchImpl }), /校验失败/)
})

test('ensureDomainAndDns: binds domain and creates CNAME when absent', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null })
    if (url.includes('/pages/projects/dsh-plugin-pack/domains')) {
      if ((init.method || 'GET') === 'GET') return jsonRes({ success: true, result: [] })
      return jsonRes({ success: true, result: { name: 'dsh.hongmaple.top', status: 'initializing' } })
    }
    if (url.includes('/zones?name=')) return jsonRes({ success: true, result: [{ id: 'zone-1' }] })
    if (url.includes('/dns_records?name=')) return jsonRes({ success: true, result: [] })
    if (url.endsWith('/dns_records') && init.method === 'POST') return jsonRes({ success: true, result: { id: 'rec-1' } })
    throw new Error(`unexpected ${url}`)
  }
  const logs = []
  const r = await ensureDomainAndDns({
    project: 'dsh-plugin-pack', domain: 'dsh.hongmaple.top',
    auth: { token: 'tok', accountId: 'acct-1' }, fetchImpl, log: (m) => logs.push(m),
  })
  assert.equal(r.attached, true)
  assert.equal(r.dnsReady, true)
  const postCname = calls.find((c) => c.url.endsWith('/dns_records') && c.method === 'POST')
  assert.equal(postCname.body.content, 'dsh-plugin-pack.pages.dev')
  assert.equal(postCname.body.proxied, true)
})

test('ensureDomainAndDns: does NOT overwrite existing non-CNAME records', async () => {
  const mutating = []
  const fetchImpl = async (url, init) => {
    const method = init.method || 'GET'
    if (method !== 'GET') mutating.push(url)
    if (url.includes('/domains')) return jsonRes({ success: true, result: [{ name: 'dsh.hongmaple.top', status: 'active' }] })
    if (url.includes('/zones?name=')) return jsonRes({ success: true, result: [{ id: 'zone-1' }] })
    if (url.includes('/dns_records?name=')) return jsonRes({ success: true, result: [{ type: 'A', content: '1.2.3.4' }] })
    throw new Error(`unexpected ${url}`)
  }
  const logs = []
  const r = await ensureDomainAndDns({
    project: 'dsh-plugin-pack', domain: 'dsh.hongmaple.top',
    auth: { token: 'tok', accountId: 'acct-1' }, fetchImpl, log: (m) => logs.push(m),
  })
  assert.equal(r.attached, true)
  assert.equal(r.dnsReady, false)
  assert.deepEqual(mutating, [], 'must not mutate A record')
  assert.ok(logs.some((m) => m.includes('非 CNAME')))
})

test('ensureDomainAndDns: existing correct CNAME is left untouched', async () => {
  const fetchImpl = async (url, init) => {
    const method = init.method || 'GET'
    if (url.includes('/domains')) return jsonRes({ success: true, result: [{ name: 'dsh.hongmaple.top', status: 'active' }] })
    if (url.includes('/zones?name=')) return jsonRes({ success: true, result: [{ id: 'zone-1' }] })
    if (url.includes('/dns_records?name=')) return jsonRes({
      success: true, result: [{ type: 'CNAME', content: 'dsh-plugin-pack.pages.dev', proxied: true }],
    })
    throw new Error(`unexpected mutation ${method} ${url}`)
  }
  const r = await ensureDomainAndDns({
    project: 'dsh-plugin-pack', domain: 'dsh.hongmaple.top',
    auth: { token: 'tok', accountId: 'acct-1' }, fetchImpl,
  })
  assert.equal(r.dnsReady, true)
})

test('verifyHttps: retries until ok and reports failures', async () => {
  let n = 0
  const flaky = async () => ({ ok: n++ >= 2, status: n >= 3 ? 200 : 503 })
  const ok = await verifyHttps('https://dsh.hongmaple.top/', { fetchImpl: flaky, attempts: 4, delayMs: 1 })
  assert.equal(ok.status, 200)
  assert.equal(ok.attempt, 3)

  const down = async () => ({ ok: false, status: 503 })
  await assert.rejects(() => verifyHttps('https://down.test/', { fetchImpl: down, attempts: 2, delayMs: 1 }), /HTTP 503/)
})
