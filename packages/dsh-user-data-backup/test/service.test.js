import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createDataManager } from '../src/service.js'
import { createArchive, readArchive } from '../src/archive.js'
import { mergeSettings } from '../src/settings.js'

async function fixture(t, isSessionRetained = () => false) {
  await mkdir('.debug/tests', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.debug/tests/service-'))
  const dir = join(home, 'profiles', 'web')
  await mkdir(dir, { recursive: true })
  t.after(() => rm(home, { recursive: true, force: true }))
  const manager = await createDataManager({ profile: { name: 'web', home, dir }, sessionFormatVersion: 4,
    isSessionActive: () => false, isSessionRetained })
  t.after(() => manager.dispose())
  return { manager, dir, home }
}

test('export and one-use restore use only selected profile files', async t => {
  const { manager, dir } = await fixture(t)
  await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'profile', token: 'private' }))
  await writeFile(join(dir, 'unrelated.txt'), 'not exported')
  const archive = await manager.export({ components: ['profile'] })
  const snapshot = await readArchive(archive.bytes)
  assert.deepEqual(snapshot.files.map(file => file.name), ['profile/package.json'])
  assert.equal(Buffer.from(snapshot.files[0].bytes).toString().includes('private'), false)
  const plan = await manager.preview(archive.bytes, { components: ['profile'] })
  assert.equal(plan.files[0].action, 'replace')
  const result = await manager.apply(plan.planId)
  assert.equal(result.complete, true)
  const restored = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  assert.equal(restored.name, 'profile')
  assert.equal(restored.token, 'private')
  await assert.rejects(manager.apply(plan.planId), /expired/)
})

test('preview rejects unexpected profile files and incompatible session generations', async t => {
  const { manager } = await fixture(t)
  const profile = createArchive([{ name: 'profile/arbitrary.js', bytes: Buffer.from('x') }], { profile: 'web' })
  await assert.rejects(manager.preview(profile.bytes, { components: ['profile'] }), /not allowed/)
  const sessions = createArchive([{ name: 'sessions/s1/log.jsonl', bytes: Buffer.from('x') }], { profile: 'web', sessionFormatVersion: 3 })
  await assert.rejects(manager.preview(sessions.bytes, { components: ['sessions'] }), /format differs/)
})

test('credential export requires explicit confirmation and manager disposal closes admission', async t => {
  const { manager } = await fixture(t)
  await assert.rejects(manager.export({ components: ['credentials'] }), /explicit confirmation/)
  manager.dispose()
  await assert.rejects(manager.export({ components: ['profile'] }), /unavailable/)
})

test('archive preparation excludes overlapping previews and restores', async t => {
  const { manager, dir } = await fixture(t)
  await writeFile(join(dir, 'package.json'), '{"name":"profile"}')
  const archive = await manager.export({ components: ['profile'] })
  const first = manager.preview(archive.bytes, { components: ['profile'] })
  await assert.rejects(manager.preview(archive.bytes, { components: ['profile'] }), /operation is running/)
  await assert.rejects(manager.apply('not-a-plan'), /operation is running/)
  const plan = await first
  assert.equal((await manager.apply(plan.planId)).complete, true)
  assert.ok((await manager.export({ components: ['profile'] })).bytes.length > 0)
})

test('profile secret merging is bound to preview target revisions', async t => {
  const { manager, dir } = await fixture(t)
  const path = join(dir, 'cordis.patch.yml')
  await writeFile(path, 'enabled: false\npassword: old-private\n')
  const archive = await manager.export({ components: ['profile'] })
  await writeFile(path, 'enabled: true\npassword: current-private\n')
  const plan = await manager.preview(archive.bytes, { components: ['profile'] })
  assert.equal((await manager.apply(plan.planId)).complete, true)
  const restored = await readFile(path, 'utf8')
  assert.match(restored, /enabled: false/)
  assert.match(restored, /password: current-private/)
  assert.equal(restored.includes('[redacted]'), false)
  const next = await manager.preview(archive.bytes, { components: ['profile'] })
  await writeFile(path, 'enabled: true\npassword: newest-private\n')
  const refused = await manager.apply(next.planId)
  assert.equal(refused.complete, false)
  assert.deepEqual(refused.files.results, [])
  assert.match(await readFile(path, 'utf8'), /newest-private/)
})

test('partial restore reports written files, recovery bytes and the need to restart', async t => {
  let intervene = false
  let profilePath
  let sessionPath
  const { manager, dir, home } = await fixture(t, async () => {
    if (intervene && await readFile(profilePath, 'utf8') === '{"name":"restored"}') {
      intervene = false
      await writeFile(sessionPath, 'external edit')
    }
    return false
  })
  profilePath = join(dir, 'package.json')
  sessionPath = join(home, 'sessions', 's1', 'log.jsonl')
  await mkdir(join(home, 'sessions', 's1'))
  await writeFile(profilePath, '{"name":"original"}')
  await writeFile(sessionPath, 'original log')
  const archive = createArchive([
    { name: 'profile/package.json', bytes: Buffer.from('{"name":"restored"}') },
    { name: 'sessions/s1/log.jsonl', bytes: Buffer.from('restored log') },
  ], { profile: 'web', sessionFormatVersion: 4 })
  const plan = await manager.preview(archive.bytes, { components: ['profile', 'sessions'] })
  intervene = true
  const result = await manager.apply(plan.planId)
  assert.equal(result.complete, false)
  assert.equal(result.restartRequired, true)
  assert.equal(result.settings.skipped, true)
  assert.deepEqual(result.files.results, [{ name: 'profile/package.json', status: 'written' }])
  assert.match(result.files.error, /changed during apply/)
  assert.equal(await readFile(join(result.files.recovery, 'profile', 'package.json'), 'utf8'), '{"name":"original"}')
  assert.equal(await readFile(sessionPath, 'utf8'), 'external edit')
})

test('settings patches preserve omitted and declared secrets and never relocate array secrets', () => {
  const current = { password: 'private', enabled: false, accounts: [{ name: 'one', value: 'secret' }], retained: true }
  const patch = { password: 'hostile', enabled: true, accounts: [{ name: 'two', value: 'new' }] }
  const merged = mergeSettings(current, patch, [['password'], ['accounts', '0', 'value']])
  assert.deepEqual(merged, { ...current, enabled: true })
  assert.deepEqual(mergeSettings(current, { password: '[redacted]' }), current)
  assert.throws(() => mergeSettings({}, JSON.parse('{"__proto__":{"x":1}}')), /reserved/)
})

test('recovery snapshots support full rollback of replaced files, newly created files, settings, and cleanup', async t => {
  await mkdir('.debug/tests', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.debug/tests/rollback-'))
  const dir = join(home, 'profiles', 'web')
  await mkdir(dir, { recursive: true })
  t.after(() => rm(home, { recursive: true, force: true }))
  const state = { general: { revision: 1, user: { theme: 'light' } } }
  const settings = {
    describe() { return [{ ns: 'general', revision: state.general.revision, user: structuredClone(state.general.user), secrets: [] }] },
    async replace(ns, values, rev) {
      assert.equal(rev, state[ns].revision)
      state[ns] = { revision: rev + 1, user: structuredClone(values) }
    },
  }
  const manager = await createDataManager({ profile: { name: 'web', home, dir }, settings, sessionFormatVersion: 4,
    isSessionActive: () => false, isSessionRetained: () => false })
  t.after(() => manager.dispose())

  await writeFile(join(dir, 'package.json'), '{"name":"before"}')
  const incoming = createArchive([
    { name: 'profile/package.json', bytes: Buffer.from('{"name":"after"}') },
    { name: 'profile/cordis.patch.yml', bytes: Buffer.from('enabled: true\n') },
    { name: 'settings/sections.json', bytes: Buffer.from(JSON.stringify({ version: 1, sections: [{ ns: 'general', values: { theme: 'dark' }, secrets: [] }] })) },
  ], { profile: 'other' })
  const plan = await manager.preview(incoming.bytes, { components: ['profile', 'settings'], source: 'incoming.zip' })
  assert.equal(plan.archiveMeta.profile, 'other')
  assert.equal(plan.files.find(f => f.name === 'profile/package.json').beforeBytes, 17)
  const applied = await manager.apply(plan.planId)
  assert.equal(applied.complete, true)
  assert.equal(JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')).name, 'after')
  assert.equal(await readFile(join(dir, 'cordis.patch.yml'), 'utf8'), 'enabled: true\n')
  assert.equal(state.general.user.theme, 'dark')

  const summary = await manager.summary()
  assert.equal(summary.stats.profileFiles, 2)
  assert.equal(summary.stats.settingsSections, 1)
  assert.equal(summary.recoveries.length, 1)
  const snapshot = summary.recoveries[0]
  assert.equal(snapshot.source, 'incoming.zip')
  assert.equal(snapshot.fileCount, 2)
  assert.equal(snapshot.settingsCount, 1)

  // Rollback preview restores replaced file, removes newly created file, and restores previous settings.
  const rollbackPlan = await manager.previewRecovery(snapshot.operationId)
  assert.equal(rollbackPlan.kind, 'rollback')
  assert.equal(rollbackPlan.files.find(f => f.name === 'profile/cordis.patch.yml').action, 'delete')
  assert.equal(rollbackPlan.files.find(f => f.name === 'profile/package.json').action, 'replace')
  const rolledBack = await manager.apply(rollbackPlan.planId)
  assert.equal(rolledBack.complete, true)
  assert.equal(JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')).name, 'before')
  await assert.rejects(readFile(join(dir, 'cordis.patch.yml')), { code: 'ENOENT' })
  assert.equal(state.general.user.theme, 'light')

  // Cleanup removes the selected snapshot cleanly.
  await manager.deleteRecovery(snapshot.operationId)
  assert.equal((await manager.listRecoveries()).some(s => s.operationId === snapshot.operationId), false)
})

test('failed-before-first-write restore is not listed as rollable and partial settings failure only rolls back written sections', async t => {
  await mkdir('.debug/tests', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.debug/tests/partial-rec-'))
  const dir = join(home, 'profiles', 'web')
  await mkdir(dir, { recursive: true })
  t.after(() => rm(home, { recursive: true, force: true }))
  const state = {
    a: { revision: 1, user: { v: 'a1' } },
    b: { revision: 1, user: { v: 'b1' } },
  }
  let failSecond = false
  const settings = {
    describe() {
      return Object.entries(state).map(([ns, s]) => ({ ns, revision: s.revision, user: structuredClone(s.user), secrets: [] }))
    },
    async replace(ns, values, rev) {
      if (failSecond && ns === 'b') {
        state.b = { revision: 2, user: { v: 'b-external' } }
        throw new Error('Concurrent edit on b')
      }
      state[ns] = { revision: rev + 1, user: structuredClone(values) }
    },
  }
  const manager = await createDataManager({ profile: { name: 'web', home, dir }, settings, sessionFormatVersion: 4,
    isSessionActive: () => false, isSessionRetained: () => false })
  t.after(() => manager.dispose())

  // 1. File restore that aborts before writing the first file creates no rollable recovery snapshot.
  await writeFile(join(dir, 'package.json'), '{"name":"orig"}')
  const fileZip = createArchive([{ name: 'profile/package.json', bytes: Buffer.from('{"name":"new"}') }], { profile: 'web' })
  const filePlan = await manager.preview(fileZip.bytes, { components: ['profile'] })
  await writeFile(join(dir, 'package.json'), '{"name":"concurrent"}')
  const aborted = await manager.apply(filePlan.planId)
  assert.equal(aborted.complete, false)
  assert.deepEqual(await manager.listRecoveries(), [])

  // 2. Partial settings apply: only namespace 'a' was written before 'b' failed; rollback must not touch 'b'.
  const settingsZip = createArchive([{
    name: 'settings/sections.json',
    bytes: Buffer.from(JSON.stringify({
      version: 1,
      sections: [
        { ns: 'a', values: { v: 'a2' }, secrets: [] },
        { ns: 'b', values: { v: 'b2' }, secrets: [] },
      ],
    })),
  }], { profile: 'web' })
  const sPlan = await manager.preview(settingsZip.bytes, { components: ['settings'] })
  failSecond = true
  const partial = await manager.apply(sPlan.planId)
  assert.equal(partial.complete, false)
  assert.equal(state.a.user.v, 'a2')
  assert.equal(state.b.user.v, 'b-external')
  const recs = await manager.listRecoveries()
  assert.equal(recs.length, 1)
  assert.equal(recs[0].settingsCount, 1)
  assert.equal(recs[0].complete, false)
  failSecond = false
  const rbPlan = await manager.previewRecovery(recs[0].operationId)
  assert.deepEqual(rbPlan.settings.map(s => s.namespace), ['a'])
  const rbRes = await manager.apply(rbPlan.planId)
  assert.equal(rbRes.complete, true)
  assert.equal(state.a.user.v, 'a1')
  assert.equal(state.b.user.v, 'b-external')
})

test('registerBackupTools exposes backup_status, backup_recoveries, backup_remote_test, and backup_sync_now with structured errors', async t => {
  const { registerBackupTools } = await import('../src/host.js')
  const { manager, dir } = await fixture(t)
  await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'profile-tool-test' }))

  const tools = new Map()
  let remoteCfg = { kind: 'webdav', endpoint: 'https://dav.example.com/root', prefix: 'dsh-backups', keep: 3, intervalMs: 60000 }
  const mockRemote = {
    status: () => ({ config: remoteCfg, busy: false, last: null, nextAt: null }),
    async run(action) {
      if (action === 'test') return [{ name: 'b1.zip' }, { name: 'b2.zip' }]
      if (action === 'push') return { name: 'b3.zip', bytes: 512, digest: 'abc', removed: [], retentionFailed: false, skippedActiveSessions: 0 }
      return null
    },
  }
  const dispose = registerBackupTools({
    register(def) {
      tools.set(def.name, def)
      return () => tools.delete(def.name)
    },
  }, manager, mockRemote)
  t.after(dispose)

  assert.deepEqual([...tools.keys()].sort(), ['backup_recoveries', 'backup_remote_test', 'backup_status', 'backup_sync_now'])

  const status = await tools.get('backup_status').execute({})
  assert.equal(status.profile, 'web')
  assert.equal(status.remote.configured, true)
  assert.equal(status.remote.target, 'https://dav.example.com/root/dsh-backups')

  const rec = await tools.get('backup_recoveries').execute({})
  assert.equal(rec.profile, 'web')
  assert.equal(rec.count, 0)
  assert.deepEqual(rec.recoveries, [])

  const tested = await tools.get('backup_remote_test').execute({})
  assert.equal(tested.ok, true)
  assert.equal(tested.reachable, true)
  assert.equal(tested.itemCount, 2)

  remoteCfg = null
  await assert.rejects(
    tools.get('backup_remote_test').execute({}),
    err => err.code === 'REMOTE_NOT_CONFIGURED' && err.suggestedNextTool === 'backup_status' && err.retryable === false,
  )
  await assert.rejects(
    tools.get('backup_sync_now').execute({}),
    err => err.code === 'REMOTE_NOT_CONFIGURED' && err.suggestedNextTool === 'backup_status',
  )
})
