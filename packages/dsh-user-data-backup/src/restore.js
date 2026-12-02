/** Restore plans bind bytes and target revisions; each replacement has a recovery copy. */
import { createHash, randomUUID } from 'node:crypto'
import { lstat, realpath, mkdir, open, rename, unlink, readdir, rm } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { uniqueArchivePaths } from './paths.js'
import { DEFAULT_LIMITS } from './archive.js'
import { stableFile } from './collect.js'

const RECOVERY_ID = /^(?:settings-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
async function inspect(path) {
  try {
    const stat = await lstat(path)
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Restore target is not a regular file')
    if (stat.size > DEFAULT_LIMITS.fileBytes) throw new Error('Restore target exceeds file limit')
    const bytes = await stableFile(path, DEFAULT_LIMITS.fileBytes)
    return { revision: digest(bytes), bytes: bytes.length }
  } catch (error) { if (error.code === 'ENOENT') return { revision: null, bytes: null }; throw error }
}
async function target(root, relative) {
  const path = resolve(root, relative)
  if (!path.startsWith(root + sep)) throw new Error('Restore target escapes component directory')
  let parent = dirname(path)
  while (parent !== root) {
    try {
      const stat = await lstat(parent)
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Restore parent is not a directory')
    } catch (error) { if (error.code !== 'ENOENT') throw error }
    parent = dirname(parent)
  }
  return path
}
async function atomicWrite(path, bytes) {
  await mkdir(dirname(path), { recursive: true })
  const staging = join(dirname(path), `.dsh-restore-${randomUUID()}`)
  try {
    const file = await open(staging, 'wx', 0o600)
    try { await file.writeFile(bytes); await file.sync() } finally { await file.close() }
    await rename(staging, path)
  } finally { await unlink(staging).catch(error => { if (error.code !== 'ENOENT') throw error }) }
}

/** Roots and active-session checks are supplied by the Host, never by a request. */
export async function createRestoreManager({ roots, recoveryDirectory, isSessionActive, prepareFile = file => file.bytes, ttlMs = 300000, maxPlans = 8 }) {
  const resolved = Object.fromEntries(await Promise.all(Object.entries(roots).map(async ([key, path]) => [key, await realpath(path)])))
  const identities = new Map(await Promise.all(Object.values(resolved).map(async root => [root, await lstat(root)])))
  const recoveryRoot = await realpath(recoveryDirectory)
  const recoveryIdentity = await lstat(recoveryDirectory)
  if (!recoveryIdentity.isDirectory() || recoveryIdentity.isSymbolicLink()) throw new Error('Recovery directory is not a directory')
  async function checkRecoveryDirectory() {
    const stat = await lstat(recoveryDirectory)
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.dev !== recoveryIdentity.dev || stat.ino !== recoveryIdentity.ino
      || await realpath(recoveryDirectory) !== recoveryRoot) throw new Error('Recovery directory changed')
    return recoveryRoot
  }
  async function resolveRecoveryEntry(operationId) {
    if (typeof operationId !== 'string' || !RECOVERY_ID.test(operationId)) throw new Error('Invalid recovery snapshot identifier')
    const base = await checkRecoveryDirectory()
    const path = resolve(base, operationId)
    if (!path.startsWith(base + sep)) throw new Error('Invalid recovery snapshot path')
    const stat = await lstat(path)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Recovery snapshot is unavailable')
    return { path, stat }
  }
  const plans = new Map()
  let applying = false
  const expire = () => { for (const [id, plan] of plans) if (plan.expiresAt <= Date.now()) plans.delete(id) }
  async function guard(entry) {
    const root = resolved[entry.component]
    if (root === undefined) throw new Error('Backup component is unavailable')
    const rootStat = await lstat(root)
    const identity = identities.get(root)
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || rootStat.dev !== identity.dev || rootStat.ino !== identity.ino
      || await realpath(root) !== root) throw new Error('Restore component directory changed')
    if (entry.component === 'sessions' && await isSessionActive(entry.relative)) throw new Error('A running session cannot be overwritten')
    const path = await target(root, entry.relative)
    const info = await inspect(path)
    return { path, revision: info.revision, beforeBytes: info.bytes }
  }
  return {
    checkRecoveryDirectory,
    async allocateRecoveryDirectory(operationId = randomUUID()) {
      const directory = join(await checkRecoveryDirectory(), operationId)
      await mkdir(directory, { mode: 0o700 })
      return { operationId, directory }
    },
    async preview(files) {
      expire()
      if (plans.size >= maxPlans) throw new Error('Too many pending restore plans')
      const entries = uniqueArchivePaths(files.map(file => file.name))
      const prepared = []
      let preparedBytes = 0
      for (let index = 0; index < entries.length; index++) {
        const entry = entries[index]
        const spec = files[index]
        const current = await guard(entry)
        if (spec.action === 'delete') {
          if (current.revision === null) continue
          if (typeof spec.expectedDigest !== 'string' || spec.expectedDigest.length === 0) {
            throw new Error(`Cannot roll back ${entry.name}: missing expected digest`)
          }
          if (current.revision !== spec.expectedDigest) {
            throw new Error(`Cannot roll back ${entry.name}: file was modified after restore`)
          }
          prepared.push({ ...entry, action: 'delete', bytes: null, digest: null, ...current })
          continue
        }
        const original = current.revision === null ? null : await stableFile(current.path, DEFAULT_LIMITS.fileBytes)
        if (original !== null && digest(original) !== current.revision) throw new Error('Restore target changed during preview')
        const bytes = spec.raw === true
          ? Buffer.from(spec.bytes)
          : Buffer.from(await prepareFile({ name: entry.name, bytes: Buffer.from(spec.bytes), original }))
        preparedBytes += bytes.length
        if (bytes.length > DEFAULT_LIMITS.fileBytes || preparedBytes > DEFAULT_LIMITS.expandedBytes) throw new Error('Merged restore exceeds size limit')
        if ((await guard(entry)).revision !== current.revision) throw new Error('Restore target changed during preview')
        prepared.push({ ...entry, action: current.revision === null ? 'create' : 'replace', bytes, digest: digest(bytes), ...current })
      }
      if (prepared.length === 0) return { planId: null, expiresAt: Infinity, files: [] }
      const id = randomUUID()
      const expiresAt = Date.now() + ttlMs
      plans.set(id, { entries: prepared, expiresAt })
      return { planId: id, expiresAt, files: prepared.map(entry => ({ name: entry.name,
        bytes: entry.action === 'delete' ? 0 : entry.bytes.length,
        beforeBytes: entry.beforeBytes,
        action: entry.action, digest: entry.digest })) }
    },
    async apply(planId, options = {}) {
      expire()
      if (applying) throw new Error('Another restore is running')
      const plan = plans.get(planId)
      if (plan === undefined) throw new Error('Restore preview has expired')
      plans.delete(planId)
      applying = true
      const operationId = options.operationId ?? randomUUID()
      let recovery
      const results = []
      try {
        // Preflight the entire plan before the first write, then recheck each file immediately before replacing it.
        for (const entry of plan.entries) if ((await guard(entry)).revision !== entry.revision) throw new Error('Restore target changed after preview')
        if (options.recoveryDirectory !== undefined) {
          await checkRecoveryDirectory()
          recovery = options.recoveryDirectory
        } else {
          const directory = join(await checkRecoveryDirectory(), operationId)
          await mkdir(directory, { mode: 0o700 })
          recovery = directory
        }
        await atomicWrite(join(recovery, 'operation.json'), Buffer.from(JSON.stringify({
          operationId,
          createdAt: new Date().toISOString(),
          source: options.source ?? null,
          files: plan.entries.map(entry => ({
            name: entry.name,
            action: entry.action,
            revision: entry.revision,
            afterDigest: entry.digest,
          })),
        }, null, 2)))
        await atomicWrite(join(recovery, 'results.json'), Buffer.from('[]'))
        for (const entry of plan.entries) {
          const current = await guard(entry)
          if (current.revision !== entry.revision) throw new Error('Restore target changed during apply')
          if (entry.revision !== null) {
            const original = await stableFile(current.path, DEFAULT_LIMITS.fileBytes)
            if (digest(original) !== entry.revision) throw new Error('Restore target changed during backup')
            await atomicWrite(join(recovery, entry.name), original)
          }
          if ((await guard(entry)).revision !== entry.revision) throw new Error('Restore target changed before replacement')
          if (entry.action === 'delete') {
            await unlink(current.path)
            results.push({ name: entry.name, status: 'deleted' })
          } else {
            await atomicWrite(current.path, entry.bytes)
            results.push({ name: entry.name, status: 'written' })
          }
          await atomicWrite(join(recovery, 'results.json'), Buffer.from(JSON.stringify(results)))
        }
        return { operationId, recovery, complete: true, results }
      } catch (error) {
        return { operationId, recovery, complete: false, results, error: error.message }
      } finally { applying = false }
    },
    async listRecoveries() {
      const readJsonBounded = async filePath => JSON.parse((await stableFile(filePath, DEFAULT_LIMITS.manifestBytes)).toString('utf8'))
      const base = await checkRecoveryDirectory()
      const entries = await readdir(base, { withFileTypes: true })
      const snapshots = []
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.isSymbolicLink() || !RECOVERY_ID.test(entry.name)) continue
        const dir = join(base, entry.name)
        try {
          const stat = await lstat(dir)
          if (!stat.isDirectory() || stat.isSymbolicLink()) continue
          let operation = null
          let results = null
          let settingsBefore = null
          let settingsResults = null
          let meta = null
          try { meta = await readJsonBounded(join(dir, 'snapshot.json')) } catch {}
          try { operation = await readJsonBounded(join(dir, 'operation.json')) } catch {}
          try { results = await readJsonBounded(join(dir, 'results.json')) } catch {}
          try { settingsBefore = await readJsonBounded(join(dir, 'settings-before.json')) } catch {
            try { settingsBefore = await readJsonBounded(join(dir, 'before.json')) } catch {}
          }
          try { settingsResults = await readJsonBounded(join(dir, 'settings-results.json')) } catch {}
          const writtenNames = new Set((Array.isArray(results) ? results : []).map(item => item?.name).filter(Boolean))
          const files = (Array.isArray(operation?.files) ? operation.files : []).filter(item => writtenNames.has(item.name))
          const writtenNs = Array.isArray(settingsResults) ? new Set(settingsResults.map(item => item?.namespace).filter(Boolean)) : null
          const restorableSettings = Array.isArray(settingsBefore)
            ? (writtenNs !== null ? settingsBefore.filter(item => writtenNs.has(item?.ns)) : (meta?.complete === false ? [] : settingsBefore))
            : []
          if (files.length === 0 && restorableSettings.length === 0) continue
          snapshots.push({
            operationId: entry.name,
            createdAt: meta?.createdAt ?? operation?.createdAt ?? stat.mtime.toISOString(),
            source: meta?.source ?? operation?.source ?? null,
            kind: meta?.kind ?? 'restore',
            fileCount: files.length,
            settingsCount: restorableSettings.length,
            hasCredentials: files.some(item => item.name.startsWith('credentials/')),
            complete: meta?.complete ?? true,
          })
        } catch { /* Ignore unreadable or partially cleaned folders. */ }
      }
      return snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async readRecovery(operationId) {
      const readJsonBounded = async filePath => JSON.parse((await stableFile(filePath, DEFAULT_LIMITS.manifestBytes)).toString('utf8'))
      const { path: dir } = await resolveRecoveryEntry(operationId)
      let operation = null
      let results = null
      let settingsBefore = null
      let settingsResults = null
      let meta = null
      try { meta = await readJsonBounded(join(dir, 'snapshot.json')) } catch {}
      try { operation = await readJsonBounded(join(dir, 'operation.json')) } catch {}
      try { results = await readJsonBounded(join(dir, 'results.json')) } catch {}
      try { settingsBefore = await readJsonBounded(join(dir, 'settings-before.json')) } catch {
        try { settingsBefore = await readJsonBounded(join(dir, 'before.json')) } catch {}
      }
      try { settingsResults = await readJsonBounded(join(dir, 'settings-results.json')) } catch {}
      const writtenNames = new Set((Array.isArray(results) ? results : []).map(item => item?.name).filter(Boolean))
      const fileEntries = []
      let totalBytes = 0
      for (const item of Array.isArray(operation?.files) ? operation.files : []) {
        if (!writtenNames.has(item.name)) continue
        if (fileEntries.length >= DEFAULT_LIMITS.files) throw new Error('Recovery snapshot exceeds file count limit')
        if (item.revision !== null) {
          const backupPath = await target(dir, item.name)
          const bytes = await stableFile(backupPath, DEFAULT_LIMITS.fileBytes)
          totalBytes += bytes.length
          if (totalBytes > DEFAULT_LIMITS.expandedBytes) throw new Error('Recovery snapshot exceeds size limit')
          fileEntries.push({ name: item.name, bytes, raw: true })
        } else if (item.action === 'create') {
          fileEntries.push({ name: item.name, action: 'delete', expectedDigest: item.afterDigest })
        }
      }
      const writtenNs = Array.isArray(settingsResults) ? new Set(settingsResults.map(item => item?.namespace).filter(Boolean)) : null
      const restorableSettings = Array.isArray(settingsBefore)
        ? (writtenNs !== null ? settingsBefore.filter(item => writtenNs.has(item?.ns)) : (meta?.complete === false ? [] : settingsBefore))
        : []
      return { operationId, files: fileEntries, settingsBefore: restorableSettings }
    },
    async deleteRecovery(operationId) {
      const { path: dir } = await resolveRecoveryEntry(operationId)
      await rm(dir, { recursive: true, force: false })
      return { deleted: operationId }
    },
    async writeSnapshotMeta(directory, meta) {
      await checkRecoveryDirectory()
      await atomicWrite(join(directory, 'snapshot.json'), Buffer.from(JSON.stringify(meta, null, 2)))
    },
    dispose() { plans.clear() },
  }
}
