import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspectPackageTarball, parseArgs, readPackageCatalog, runRelease } from '../scripts/release.mjs'
import { packOfflineRelease, parseOfflineArgs, RELEASE_PACKAGES } from '../scripts/pack-offline.mjs'

const passed = []
const failed = []

async function check(name, fn) {
  try {
    await fn()
    passed.push(name)
  } catch (err) {
    failed.push(`${name}: ${err?.stack || err?.message || err}`)
  }
}

await check('parseArgs resolves mode aliases, enforces dsh-agent-pack first, and rejects invalid flags', async () => {
  assert.equal(parseArgs([]).mode, 'split')
  assert.equal(parseArgs(['--mode', 'all']).mode, 'split')
  assert.equal(parseArgs(['--mode=local']).mode, 'npm-only')
  assert.equal(parseArgs(['--mode', 'github-only']).mode, 'github')
  assert.equal(parseArgs(['--mode', 'pack']).mode, 'pack')
  assert.equal(parseArgs(['--mode', 'verify']).mode, 'verify')
  assert.equal(parseArgs(['--mode=check']).mode, 'verify')

  const reordered = parseArgs(['--packages=dsh-remote,dsh-agent-pack,dsh-aihot'])
  assert.deepEqual(reordered.packages, ['dsh-agent-pack', 'dsh-remote', 'dsh-aihot'])

  assert.throws(() => parseArgs(['--mode', 'invalid']))
  assert.throws(() => parseArgs(['--packages', 'unknown-pkg']))
  assert.throws(() => parseArgs(['--tag', 'bad tag with spaces']))
  assert.throws(() => parseArgs(['--tag', '--delete']))
  assert.throws(() => parseArgs(['--tag', 'v1..2']))
  assert.throws(() => parseArgs(['--otp', '123&calc']))
  assert.throws(() => parseArgs(['--registry', 'http://127.0.0.1:4873']))
  assert.throws(() => parseOfflineArgs(['--version', '../escape']))
})

await check('inspectPackageTarball validates package.json, bin entries, and blocks secret files', async () => {
  const ok = inspectPackageTarball(
    ['package/package.json', 'package/bin/daemon.mjs', 'package/bin/stdio-bridge.mjs'],
    { bin: { 'dsh-agent-pack': 'bin/daemon.mjs', 'dsh-agent-pack-mcp': 'bin/stdio-bridge.mjs' } },
  )
  assert.equal(ok.ok, true)

  const missingBin = inspectPackageTarball(
    ['package/package.json'],
    { bin: { 'dsh-remote': 'bin/mcp.mjs' } },
  )
  assert.equal(missingBin.ok, false)
  assert.deepEqual(missingBin.missingBins, ['package/bin/mcp.mjs'])

  const leakedLock = inspectPackageTarball(
    ['package/package.json', 'package/daemon.lock'],
    {},
  )
  assert.equal(leakedLock.ok, false)
  assert.equal(leakedLock.forbidden.length, 1)
})

await check('changelog-draft classifies commits, renders a draft, inserts it and validates release metadata', async () => {
  const { classifyCommit, renderDraft, insertDraft, validateReleaseMeta } = await import('../scripts/changelog-draft.mjs')
  assert.equal(classifyCommit('feat(site): add filter').section, 'added')
  assert.deepEqual(classifyCommit('feat(site): add filter'), { section: 'added', scope: 'site', text: 'add filter' })
  assert.equal(classifyCommit('fix(docs): hash with LF').section, 'fixed')
  assert.equal(classifyCommit('revert: undo change').section, 'fixed')
  assert.equal(classifyCommit('chore: tidy').section, 'changed')
  assert.equal(classifyCommit('plain message').section, 'changed')

  const draft = renderDraft(
    [{ subject: 'feat(site): add filter' }, { subject: 'fix(docs): hash with LF' }, { subject: 'docs: update guide' }, { subject: 'feat(site): add filter' }],
    { version: '1.2.3', date: '2026-12-16' },
  )
  assert.ok(draft.startsWith('## 1.2.3 - 2026-12-16\n\n### 新增 / Added\n- **site**: add filter\n'))
  assert.ok(draft.includes('### 变更 / Changed\n- update guide'))
  assert.ok(draft.includes('### 修复 / Fixed\n- **docs**: hash with LF'))
  assert.equal(draft.split('add filter').length - 1, 1, 'duplicate commits must be deduplicated')
  assert.throws(() => renderDraft([], { version: 'bad', date: '2026-12-16' }))

  const base = '# 更新日志\n\n**当前版本 / Current version:** `1.0.0` · **最后更新 / Last updated:** 2026-12-02\n\n---\n\n## Unreleased - 2026-12-15\n\n- pending\n\n---\n\n## 1.0.0 - 2026-12-02\n\n- shipped\n'
  const merged = insertDraft(base, draft, { version: '1.2.3', date: '2026-12-16' })
  assert.ok(merged.includes('**当前版本 / Current version:** `1.2.3` · **最后更新 / Last updated:** 2026-12-16'))
  assert.ok(merged.indexOf('## Unreleased') < merged.indexOf('## 1.2.3'))
  assert.ok(merged.indexOf('## 1.2.3') < merged.indexOf('## 1.0.0'))
  assert.throws(() => insertDraft(merged, draft, { version: '1.2.3', date: '2026-12-16' }), /已存在/)
  assert.ok(insertDraft(merged, draft, { version: '1.2.3', date: '2026-12-16', force: true }).includes('## 1.2.3'))

  const meta = validateReleaseMeta()
  assert.equal(meta.ok, true, `release metadata should be consistent: ${meta.errors.join('; ')}`)
})

await check('runRelease --dry-run packs and verifies tarballs without publishing or pushing', async () => {
  const catalog = readPackageCatalog()
  assert.equal(catalog.length, RELEASE_PACKAGES.length)
  assert.equal(catalog[0].dirName, 'dsh-agent-pack')

  const res = await runRelease(['--mode', 'split', '--packages', 'dsh-agent-pack,dsh-aihot', '--dry-run', '--skip-tests', '--skip-sync'])
  assert.equal(res.ok, true)
  assert.equal(res.mode, 'split')
  assert.equal(res.publishResults.length, 2)
  assert.ok(res.publishResults.every((r) => r.status === 'dry-run' || r.status === 'already-published'))
  assert.equal(existsSync(join(process.cwd(), 'dist', 'release')), false, 'dist/release must be cleaned up after --dry-run')
})

await check('packOfflineRelease builds all 7 .tgz + .zip + .tar.gz + SHA256SUMS.txt and passes offline self-test', async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'dsh-offline-test-'))
  try {
    // Seed a stale unrelated .tgz to verify SHA256SUMS.txt never mixes stale files.
    const staleFile = join(outDir, 'stale-old-0.0.1.tgz')
    const { writeFileSync } = await import('node:fs')
    writeFileSync(staleFile, 'stale', 'utf8')

    const res = packOfflineRelease(['--version', '0.1.0-test', '--out-dir', outDir])
    assert.equal(res.ok, true)
    assert.ok(res.selftest.includes('offline-selftest-ok:'))
    assert.equal(res.tarballs.length, 7)
    assert.ok(existsSync(res.zipPath), 'Missing offline .zip bundle')
    assert.ok(existsSync(res.tgzPath), 'Missing offline .tar.gz bundle')
    assert.ok(existsSync(res.sumsPath), 'Missing SHA256SUMS.txt')

    const sums = readFileSync(res.sumsPath, 'utf8').trim().split('\n')
    // Strictly 7 .tgz + 1 .zip + 1 .tar.gz = 9 lines (stale-old-0.0.1.tgz excluded)
    assert.equal(sums.length, 9, `Expected 9 checksum lines, got ${sums.length}`)
    assert.ok(!sums.some((line) => line.includes('stale-old-0.0.1.tgz')), 'Stale artifact leaked into SHA256SUMS.txt')
    assert.ok(sums.every((line) => /^[0-9a-f]{64}  \S+$/.test(line)))

    // Offline bundle must be genuinely offline: every bundled plugin manifest launches the bundle's
    // OWN bridge script via node, never `npx` (which would require network access).
    const { execFileSync } = await import('node:child_process')
    const unpackDir = mkdtempSync(join(tmpdir(), 'dsh-offline-unpack-'))
    try {
      execFileSync('tar', ['-xzf', res.tgzPath, '-C', unpackDir], { stdio: 'pipe', windowsHide: true })
      const bundleRoot = join(unpackDir, 'dsh-plugin-pack-v0.1.0-test-offline')
      for (const name of ['dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd', 'dsh-pack-all']) {
        const mcp = JSON.parse(readFileSync(join(bundleRoot, 'plugins', name, '.mcp.json'), 'utf8'))
        const srv = mcp.mcpServers[name]
        assert.equal(srv.command, 'node', `Offline bundle plugin ${name} must launch via node, got ${srv.command}`)
        assert.ok(
          String(srv.args[0]).replace(/\\/g, '/').endsWith('packages/dsh-agent-pack/bin/stdio-bridge.mjs'),
          `Offline bundle plugin ${name} must point at its own bundled stdio-bridge.mjs, got ${srv.args[0]}`,
        )
      }
      // Verify Phase 0 tarball contracts: offline React vendor bundled in dsh-agent-pack & ssh2 declared in dsh-remote
      const agentTgz = res.tarballs.find((t) => t.name === '@hongmaple0820/dsh-agent-pack')
      const remoteTgz = res.tarballs.find((t) => t.name === '@hongmaple0820/dsh-remote')
      assert.ok(agentTgz && remoteTgz, 'Expected agent-pack and remote tarballs')
      const agentEntries = execFileSync('tar', ['-tzf', agentTgz.path], { encoding: 'utf8', windowsHide: true })
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
      assert.ok(agentEntries.includes('package/web/vendor/react.production.min.js'), 'dsh-agent-pack tarball missing offline react.production.min.js')
      assert.ok(agentEntries.includes('package/web/vendor/react-dom.production.min.js'), 'dsh-agent-pack tarball missing offline react-dom.production.min.js')

      const remoteUnpack = join(unpackDir, 'remote-pkg')
      const { mkdirSync } = await import('node:fs')
      mkdirSync(remoteUnpack, { recursive: true })
      execFileSync('tar', ['-xzf', remoteTgz.path, '-C', remoteUnpack, 'package/package.json'], { stdio: 'pipe', windowsHide: true })
      const remotePkg = JSON.parse(readFileSync(join(remoteUnpack, 'package', 'package.json'), 'utf8'))
      assert.ok(remotePkg.dependencies?.ssh2, 'dsh-remote tarball package.json must declare ssh2 dependency')

      // Verify offline guided installer assets, BUNDLE-SHA256SUMS.txt, air-gapped connect & tamper rejection
      assert.ok(existsSync(join(bundleRoot, 'offline-setup.mjs')), 'Offline bundle missing offline-setup.mjs')
      assert.ok(existsSync(join(bundleRoot, 'install-offline.cmd')), 'Offline bundle missing install-offline.cmd')
      assert.ok(existsSync(join(bundleRoot, 'install-offline.sh')), 'Offline bundle missing install-offline.sh')
      assert.ok(existsSync(join(bundleRoot, 'BUNDLE-SHA256SUMS.txt')), 'Offline bundle missing BUNDLE-SHA256SUMS.txt')

      const { spawnSync } = await import('node:child_process')
      const verifyOk = spawnSync(process.execPath, [join(bundleRoot, 'offline-setup.mjs'), '--verify-only', '--json'], {
        encoding: 'utf8',
        windowsHide: true,
      })
      assert.equal(verifyOk.status, 0, `offline-setup --verify-only failed: ${verifyOk.stderr || verifyOk.stdout}`)
      const verifyPayload = JSON.parse(verifyOk.stdout)
      assert.equal(verifyPayload.ok, true)
      assert.ok(verifyPayload.checksums.verifiedFiles >= 20)

      // Air-gapped non-interactive host connect into an isolated userHome + homeDir
      const airGapUser = join(unpackDir, 'airgap-user')
      const airGapPackHome = join(unpackDir, 'airgap-pack-home')
      mkdirSync(join(airGapUser, '.workbuddy'), { recursive: true })
      mkdirSync(join(airGapUser, '.config', 'magpie'), { recursive: true })
      const setupRes = spawnSync(
        process.execPath,
        [
          join(bundleRoot, 'offline-setup.mjs'),
          '--hosts=magpie,workbuddy',
          '--bundle=dsh-pack-all',
          '--yes',
          '--json',
          `--user-home=${airGapUser}`,
          `--home=${airGapPackHome}`,
        ],
        { encoding: 'utf8', windowsHide: true },
      )
      assert.equal(setupRes.status, 0, `offline-setup connect failed: ${setupRes.stderr || setupRes.stdout}`)
      const setupJson = JSON.parse(setupRes.stdout)
      assert.equal(setupJson.ok, true)
      assert.equal(setupJson.offline, true)
      assert.equal(setupJson.connect.mode, 'local')
      assert.equal(setupJson.connect.connected.length, 2)
      assert.ok(setupJson.doctor?.ok, 'offline doctor should pass after air-gapped connect')
      const wbCfg = JSON.parse(readFileSync(join(airGapUser, '.workbuddy', 'mcp.json'), 'utf8'))
      assert.ok(
        String(wbCfg.mcpServers['dsh-pack-all'].args[0]).startsWith(bundleRoot),
        `Offline WorkBuddy bridge must point inside unpacked bundle root (${bundleRoot}), got ${wbCfg.mcpServers['dsh-pack-all'].args[0]}`,
      )

      // Tampering a file inside the unpacked bundle must fail checksum verification and block setup
      writeFileSync(join(bundleRoot, 'OFFLINE-README.txt'), 'tampered-offline-bundle\n', 'utf8')
      const verifyTampered = spawnSync(process.execPath, [join(bundleRoot, 'offline-setup.mjs'), '--verify-only', '--json'], {
        encoding: 'utf8',
        windowsHide: true,
      })
      assert.equal(verifyTampered.status, 1, 'Tampered offline bundle must exit with status 1')
      const tamperedJson = JSON.parse(verifyTampered.stdout)
      assert.equal(tamperedJson.ok, false)
      assert.ok(tamperedJson.checksums.mismatchedFiles.some((m) => m.file === 'OFFLINE-README.txt'))
    } finally {
      rmSync(unpackDir, { recursive: true, force: true })
    }
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
})

await check('publish:npm refuses --mode/--skip-tests escalation', async () => {
  const { spawnSync } = await import('node:child_process')
  for (const bad of [['--mode=github'], ['--skip-tests'], ['--allow-dirty']]) {
    const res = spawnSync(process.execPath, ['scripts/publish-npm.mjs', ...bad], { encoding: 'utf8', windowsHide: true })
    assert.equal(res.status, 1, `publish:npm must reject ${bad.join(' ')}`)
    assert.ok(String(res.stderr).includes('拒绝执行'), `Expected refusal for ${bad.join(' ')}, got: ${res.stderr}`)
  }
})

await check('isValidGitTag matches the CI validator (no slash, no leading dash)', async () => {
  const { isValidGitTag } = await import('../scripts/release.mjs')
  for (const ok of ['agent-pack-v0.1.0', 'v1.2.3', 'release-2026.12.05']) assert.equal(isValidGitTag(ok), true, ok)
  for (const bad of ['a/b', '--delete', '-f', 'v1..2', 'v1.', 'v1.lock', '', 'bad tag']) {
    assert.equal(isValidGitTag(bad), false, `Should reject tag: ${bad}`)
  }
})

await check('R12 CI-First: GitHub CI + asset verification run before npm publish', async () => {
  const src = readFileSync(new URL('../scripts/release.mjs', import.meta.url), 'utf8')
  const triggerIdx = src.indexOf('await triggerGithubRelease(')
  const verifyIdx = src.indexOf('await verifyGithubReleaseAssets(')
  const publishIdx = src.indexOf('await publishTarball(')
  assert.ok(triggerIdx > 0 && verifyIdx > 0 && publishIdx > 0, 'release.mjs must keep the trigger/verify/publish calls')
  assert.ok(triggerIdx < verifyIdx, 'GitHub CI must be triggered before release assets are verified')
  assert.ok(verifyIdx < publishIdx, 'Release assets must be verified before npm publish')
})

await check('R12 CI-First: waitCi defaults on for split/github, explicit flags override', async () => {
  const { parseArgs } = await import('../scripts/release.mjs')
  assert.equal(parseArgs(['--mode', 'split']).waitCi, true, 'split must wait CI by default')
  assert.equal(parseArgs(['--mode', 'github']).waitCi, true, 'github must wait CI by default')
  assert.equal(parseArgs(['--mode', 'npm-only']).waitCi, false)
  assert.equal(parseArgs(['--mode', 'pack']).waitCi, false)
  assert.equal(parseArgs(['--mode', 'split', '--no-wait-ci']).waitCi, false, '--no-wait-ci overrides default')
  assert.equal(parseArgs(['--mode', 'pack', '--wait-ci']).waitCi, true, '--wait-ci explicit enable')
  assert.equal(parseArgs(['--mode', 'split']).skipReleaseVerify, false)
  assert.equal(parseArgs(['--mode', 'split', '--skip-release-verify']).skipReleaseVerify, true)
  assert.throws(() => parseArgs(['--unknown-r12-flag']))
})

await check('R12 verifyGithubReleaseAssets passes with all assets, blocks on missing / HTTP 404', async () => {
  const { REQUIRED_RELEASE_ASSETS, verifyGithubReleaseAssets } = await import('../scripts/release.mjs')
  const version = '9.9.9'
  const expected = REQUIRED_RELEASE_ASSETS(version)
  assert.ok(expected.includes('dsh-plugin-pack-v9.9.9-offline.zip'))
  assert.ok(expected.includes('dsh-plugin-pack-v9.9.9-offline.tar.gz'))
  assert.ok(expected.includes('SHA256SUMS.txt'))
  assert.ok(expected.includes('hongmaple0820-dsh-agent-pack-9.9.9.tgz'))

  const sumsBody = expected
    .filter((n) => n.endsWith('.zip') || n.endsWith('.tar.gz'))
    .map((n) => `${'a'.repeat(64)}  ${n}`)
    .join('\n')
  const assetList = expected.map((name) => ({ name, browser_download_url: `https://example.test/${name}` }))
  const okFetch = async (url) => {
    if (String(url).includes('/releases/tags/')) return { ok: true, status: 200, json: async () => ({ assets: assetList }) }
    return { ok: true, status: 200, text: async () => sumsBody }
  }
  const ok = await verifyGithubReleaseAssets({ version, fetchImpl: okFetch })
  assert.equal(ok.ok, true)
  assert.equal(ok.required, expected.length)

  // Authenticated token must be forwarded to avoid anonymous API rate limits (HTTP 403).
  const seenHeaders = []
  const authFetch = async (url, init = {}) => {
    seenHeaders.push(init.headers || {})
    if (String(url).includes('/releases/tags/')) return { ok: true, status: 200, json: async () => ({ assets: assetList }) }
    return { ok: true, status: 200, text: async () => sumsBody }
  }
  await verifyGithubReleaseAssets({ version, fetchImpl: authFetch, token: 'test-token' })
  assert.ok(seenHeaders.length >= 2 && seenHeaders.every((h) => h.Authorization === 'Bearer test-token'))

  // Missing a required asset must block.
  const missingFetch = async (url) => {
    if (String(url).includes('/releases/tags/')) {
      return { ok: true, status: 200, json: async () => ({ assets: assetList.filter((a) => a.name !== 'SHA256SUMS.txt') }) }
    }
    return { ok: true, status: 200, text: async () => sumsBody }
  }
  await assert.rejects(() => verifyGithubReleaseAssets({ version, fetchImpl: missingFetch }), /缺少必需资产/)

  // HTTP 404 must block.
  const notFoundFetch = async () => ({ ok: false, status: 404 })
  await assert.rejects(() => verifyGithubReleaseAssets({ version, fetchImpl: notFoundFetch }), /HTTP 404/)

  // Malformed SHA256SUMS.txt must block.
  const badSumsFetch = async (url) => {
    if (String(url).includes('/releases/tags/')) return { ok: true, status: 200, json: async () => ({ assets: assetList }) }
    return { ok: true, status: 200, text: async () => 'not-a-checksum\n' }
  }
  await assert.rejects(() => verifyGithubReleaseAssets({ version, fetchImpl: badSumsFetch }), /缺少合法摘要/)
})

console.log('--- Release & Offline Pack 验收通过 ---')
for (const p of passed) console.log('  ✓ ' + p)
if (failed.length > 0) {
  console.log('--- 失败 ---')
  for (const f of failed) console.log('  ✗ ' + f)
  process.exitCode = 1
} else {
  console.log(`\n全部通过：${passed.length} 项发版自动化校验。`)
}
