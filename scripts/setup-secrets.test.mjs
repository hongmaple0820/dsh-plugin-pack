import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dispatchGithubWorkflow,
  encryptSecretWithPyNaCl,
  fetchGithubAdminAndPublicKey,
  parseArgs,
  parseGithubRepoFromRemote,
  putGithubRepoSecret,
  resolveCfToken,
  verifyCloudflareTokenAndAccount,
} from './setup-secrets.mjs'

test('parseArgs handles defaults and explicit flags', () => {
  const def = parseArgs([])
  assert.equal(def.dryRun, false)
  assert.equal(def.workflow, 'deploy-cloudflare-pages.yml')
  assert.equal(def.ref, 'main')

  const custom = parseArgs(['--repo', 'hongmaple0820/dsh-plugin-pack', '--account-id=acct_1', '--dry-run', '--json'])
  assert.equal(custom.repo, 'hongmaple0820/dsh-plugin-pack')
  assert.equal(custom.accountId, 'acct_1')
  assert.equal(custom.dryRun, true)
  assert.equal(custom.json, true)
})

test('resolveCfToken prefers env token over hidden input', () => {
  const fromEnv = resolveCfToken('  env-token  ', () => 'hidden-token')
  assert.equal(fromEnv.token, 'env-token')
  assert.equal(fromEnv.source, 'env')
  const fromInput = resolveCfToken('   ', () => 'hidden-token')
  assert.equal(fromInput.token, 'hidden-token')
  assert.equal(fromInput.source, 'hidden-input')
})

test('parseGithubRepoFromRemote handles https, ssh, and rejects non-github remotes', () => {
  assert.equal(parseGithubRepoFromRemote('https://github.com/hongmaple0820/dsh-plugin-pack.git'), 'hongmaple0820/dsh-plugin-pack')
  assert.equal(parseGithubRepoFromRemote('git@github.com:hongmaple0820/dsh-plugin-pack.git'), 'hongmaple0820/dsh-plugin-pack')
  assert.throws(() => parseGithubRepoFromRemote('https://gitee.com/hongmaple/dsh-plugin-pack.git'), /无法从 origin 解析/)
  assert.throws(() => parseGithubRepoFromRemote(''), /origin 为空/)
})

test('verifyCloudflareTokenAndAccount checks token status and resolves account id', async () => {
  const okFetch = async (url) => {
    if (String(url).includes('/tokens/verify')) return { ok: true, status: 200, json: async () => ({ success: true, result: { status: 'active' } }) }
    return { ok: true, status: 200, json: async () => ({ success: true, result: [{ id: 'acct-123', name: 'HongMaple' }] }) }
  }
  const info = await verifyCloudflareTokenAndAccount({ token: 'cf-token', fetchImpl: okFetch })
  assert.equal(info.accountId, 'acct-123')

  await assert.rejects(
    () => verifyCloudflareTokenAndAccount({ token: 'bad', fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ success: false }) }) }),
    /校验失败/,
  )

  const ipRestrictedFetch = async (url) => {
    if (String(url).includes('/tokens/verify')) return { ok: true, status: 200, json: async () => ({ success: true, result: { status: 'active' } }) }
    return {
      ok: false, status: 403,
      json: async () => ({ success: false, errors: [{ code: 9109, message: 'Cannot use the access token from location: 3.42.157.143' }] }),
    }
  }
  await assert.rejects(
    () => verifyCloudflareTokenAndAccount({ token: 'ip-restricted', fetchImpl: ipRestrictedFetch }),
    /Client IP 地址限制/,
  )
})

test('fetchGithubAdminAndPublicKey requires admin permission and returns public key', async () => {
  const base = { repo: 'hongmaple0820/dsh-plugin-pack', ghToken: 'tok' }
  const noAdminFetch = async (url) => {
    if (String(url).includes('/actions/secrets/public-key')) return { ok: true, json: async () => ({ key_id: 'kid', key: 'pk' }) }
    return { ok: true, json: async () => ({ permissions: { admin: false } }) }
  }
  await assert.rejects(() => fetchGithubAdminAndPublicKey({ ...base, fetchImpl: noAdminFetch }), /缺少 repo admin 权限/)

  const adminFetch = async (url) => {
    if (String(url).includes('/actions/secrets/public-key')) return { ok: true, json: async () => ({ key_id: 'kid_1', key: 'cGtfYmFzZTY0' }) }
    return { ok: true, json: async () => ({ permissions: { admin: true } }) }
  }
  const out = await fetchGithubAdminAndPublicKey({ ...base, fetchImpl: adminFetch })
  assert.equal(out.keyId, 'kid_1')
  assert.equal(out.publicKey, 'cGtfYmFzZTY0')
})

test('encryptSecretWithPyNaCl passes secret exclusively via stdin JSON and never via argv', () => {
  let capturedArgs = null
  let capturedInput = ''
  const mockExec = (_cmd, args, opts) => {
    capturedArgs = args
    capturedInput = opts.input
    return 'encrypted_b64_payload\n'
  }
  const cipher = encryptSecretWithPyNaCl({
    publicKeyBase64: 'cGtfYmFzZTY0',
    secretValue: 'super-secret-value',
    pyCmd: { cmd: 'py', prefixArgs: ['-3.12'] },
    execFileSyncImpl: mockExec,
  })
  assert.equal(cipher, 'encrypted_b64_payload')
  assert.equal(capturedArgs.join(' ').includes('super-secret-value'), false)
  assert.deepEqual(JSON.parse(capturedInput), {
    public_key: 'cGtfYmFzZTY0',
    value: 'super-secret-value',
  })
})

test('putGithubRepoSecret and dispatchGithubWorkflow handle success and HTTP failures', async () => {
  const putOk = await putGithubRepoSecret({
    repo: 'hongmaple0820/dsh-plugin-pack',
    name: 'CLOUDFLARE_API_TOKEN',
    encryptedValue: 'abc',
    keyId: 'kid_1',
    ghToken: 'tok',
    fetchImpl: async () => ({ status: 204 }),
  })
  assert.equal(putOk.stored, true)

  await assert.rejects(
    () => putGithubRepoSecret({
      repo: 'hongmaple0820/dsh-plugin-pack',
      name: 'CLOUDFLARE_API_TOKEN',
      encryptedValue: 'abc',
      keyId: 'kid_1',
      ghToken: 'tok',
      fetchImpl: async () => ({ status: 403 }),
    }),
    /HTTP 403/,
  )

  const triggered = await dispatchGithubWorkflow({
    repo: 'hongmaple0820/dsh-plugin-pack',
    workflow: 'deploy-cloudflare-pages.yml',
    ref: 'main',
    ghToken: 'tok',
    fetchImpl: async () => ({ status: 204 }),
  })
  assert.equal(triggered.triggered, true)
})
