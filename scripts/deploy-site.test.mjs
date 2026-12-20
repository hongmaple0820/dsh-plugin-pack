import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDeployPlan, detectCloudflareTool, parseArgs, REPO_ROOT, runCmd, verifyHttps200 } from './deploy-site.mjs'

test('deploy-site parses dual-host targets and rejects unknown values', () => {
  const defaults = parseArgs([])
  assert.equal(defaults.target, 'github-pages')
  assert.equal(defaults.project, 'dsh-plugin-pack')
  assert.equal(defaults.dryRun, false)

  const both = parseArgs(['--target', 'both', '--domain', 'docs.example.com', '--dry-run', '--json'])
  assert.equal(both.target, 'both')
  assert.equal(both.domain, 'docs.example.com')
  assert.equal(both.dryRun, true)
  assert.equal(both.json, true)

  assert.throws(() => parseArgs(['--target', 'vercel']), /无效 --target/)
  assert.throws(() => parseArgs(['--unknown']), /未知参数/)
})

test('cloudflare tool red line: cf CLI by default, wrangler only with config', () => {
  assert.equal(detectCloudflareTool(REPO_ROOT), 'cf')
})

test('deploy plan covers GitHub Pages mirror and Cloudflare custom domain', () => {
  const both = buildDeployPlan({
    target: 'both',
    project: 'dsh-plugin-pack',
    domain: 'docs.example.com',
    pagesDomain: '',
    dir: 'E:/project/maple/dsh-plugin-pack/docs',
    verifyUrl: '',
    dryRun: true,
    json: true,
    skipVerify: false,
  })
  // Cloudflare 端统一走 CI 工作流（gh workflow run），不再依赖本机 cf/wrangler CLI。
  assert.equal(both.tool, 'gh+gh')
  assert.equal(both.domain, 'docs.example.com')
  assert.equal(both.pagesDomain, null)
  assert.deepEqual(
    both.commands.map((c) => c.cmd),
    ['gh', 'gh'],
  )
  assert.deepEqual(both.commands[0].args.slice(0, 2), ['workflow', 'run'])
  assert.ok(both.commands[0].args.includes('deploy-cloudflare-pages.yml'))
  assert.ok(both.commands[0].args.includes('domain=docs.example.com'))
  assert.match(both.steps.join('\n'), /docs.example.com/)
  assert.match(both.steps.join('\n'), /github\.io\/dsh-plugin-pack/)
  assert.equal(both.urls.length, 2)

  const pagesOnly = buildDeployPlan({
    target: 'github-pages',
    project: 'dsh-plugin-pack',
    domain: 'docs.example.com',
    pagesDomain: '',
    dir: 'E:/project/maple/dsh-plugin-pack/docs',
    verifyUrl: '',
    dryRun: true,
    json: false,
    skipVerify: false,
  })
  assert.equal(pagesOnly.pagesDomain, 'docs.example.com')
  assert.deepEqual(
    pagesOnly.commands.map((c) => c.cmd),
    ['gh'],
  )

  // 双端时 --domain 专指 Cloudflare 主站，不得把同一域名写到 GitHub Pages CNAME。
  const bothWithPagesDomain = buildDeployPlan({
    target: 'both',
    project: 'dsh-plugin-pack',
    domain: 'docs.example.com',
    pagesDomain: 'mirror.example.com',
    dir: 'E:/project/maple/dsh-plugin-pack/docs',
    verifyUrl: '',
    dryRun: true,
    json: false,
    skipVerify: false,
  })
  assert.equal(bothWithPagesDomain.domain, 'docs.example.com')
  assert.equal(bothWithPagesDomain.pagesDomain, 'mirror.example.com')
})

test('runCmd falls back to .cmd shim on Windows ENOENT (fixes spawnSync ENOENT)', () => {
  const calls = []
  const realPlatform = process.platform
  Object.defineProperty(process, 'platform', { value: 'win32', configurable: true })
  try {
    const fakeExec = (cmd, args, opts) => {
      calls.push(cmd)
      if (cmd === 'cf') {
        const err = new Error('spawnSync cf ENOENT')
        err.code = 'ENOENT'
        throw err
      }
      return undefined
    }
    runCmd({ cmd: 'cf', args: ['pages', 'deploy'] }, fakeExec)
    assert.deepEqual(calls, ['cf', 'cf.cmd'])
  } finally {
    Object.defineProperty(process, 'platform', { value: realPlatform, configurable: true })
  }
})

test('verifyHttps200 retries and reports a failed check', async () => {
  let call = 0
  const flaky = async () => ({ ok: call++ >= 2, status: call >= 3 ? 200 : 503 })
  const ok = await verifyHttps200('https://example.test/', flaky, 4)
  assert.equal(ok.status, 200)
  assert.equal(ok.attempt, 3)

  const alwaysDown = async () => ({ ok: false, status: 503 })
  await assert.rejects(() => verifyHttps200('https://down.test/', alwaysDown, 2), /HTTP 503/)
})
