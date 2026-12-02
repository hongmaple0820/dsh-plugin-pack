/** A preview binds selected archive bytes, current file hashes and live settings revisions. */
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createArchive, readArchive } from './archive.js'
import { collectFiles, inspectProfileStats, selection, PROFILE_FILES } from './collect.js'
import { createRestoreManager } from './restore.js'
import { prepareSettings, prepareSettingsRollback, verifySettings, applySettings } from './settings.js'
import { uniqueArchivePaths } from './paths.js'
import { prepareProfileFile } from './profile.js'

/** The adapter supplies active profile facts and session admission; requests cannot choose filesystem roots. */
export async function createDataManager({ profile, settings, sessionFormatVersion, isSessionActive, isSessionRetained,
  ttlMs = 300000, maxPlans = 8 }) {
  const recoveryDirectory = join(profile.home, 'user-data-recovery')
  const sessionRoot = join(profile.home, 'sessions')
  await mkdir(recoveryDirectory, { recursive: true, mode: 0o700 })
  await mkdir(sessionRoot, { recursive: true })
  const restore = await createRestoreManager({ roots: { profile: profile.dir, sessions: sessionRoot, credentials: profile.home },
    recoveryDirectory, isSessionActive: isSessionRetained, prepareFile: prepareProfileFile, ttlMs, maxPlans })
  const plans = new Map()
  let disposed = false
  let applying = false
  let preparing = false
  async function prepare(task) {
    assertActive()
    if (preparing || applying) throw new Error('Another data operation is running')
    preparing = true
    try { return await task() } finally { preparing = false }
  }
  const assertActive = () => { if (disposed) throw new Error('Data management is unavailable') }
  const expire = () => { for (const [id, plan] of plans) if (plan.expiresAt <= Date.now()) plans.delete(id) }
  function selected(options = {}) {
    const components = selection(options.components ?? ['profile', 'settings'])
    if (components.includes('credentials') && options.credentialsConfirmed !== true) throw new Error('Credentials require explicit confirmation: exported bytes are not encrypted')
    if (components.includes('sessions') && !Number.isSafeInteger(sessionFormatVersion)) throw new Error('Session format is unavailable')
    return components
  }
  return {
    context() { assertActive(); return { profile: profile.name, components: ['profile', ...(settings === undefined ? [] : ['settings']), 'sessions', 'credentials'], recoveryDirectory } },
    async summary() {
      assertActive()
      const [stats, recoveries] = await Promise.all([
        inspectProfileStats({ profile, settings, isSessionActive }),
        restore.listRecoveries(),
      ])
      return { ...this.context(), stats: { ...stats, recoveryCount: recoveries.length }, recoveries }
    },
    export(options) { return prepare(async () => {
      const components = selected(options)
      const files = await collectFiles({ profile, settings, components, isSessionActive })
      assertActive()
      const skippedActiveSessions = files.skippedActiveSessions?.length ?? 0
      const archive = createArchive(files, {
        profile: profile.name,
        ...(components.includes('sessions') ? { sessionFormatVersion } : {}),
        ...(skippedActiveSessions > 0 ? { skippedActiveSessions } : {}),
      })
      return { ...archive, skippedActiveSessions }
    }) },
    preview(bytes, options = {}) { return prepare(async () => {
      expire()
      if (plans.size >= maxPlans) throw new Error('Too many pending restore previews')
      const components = selected(options)
      const archive = await readArchive(bytes)
      const entries = uniqueArchivePaths(archive.files.map(file => file.name))
      const archiveComponents = [...new Set(entries.map(entry => entry.component))]
      const files = archive.files.filter((_file, index) => components.includes(entries[index].component))
      if (files.length === 0) {
        const available = archiveComponents.length > 0 ? ` (archive contains: ${archiveComponents.join(', ')})` : ''
        throw new Error(`Backup contains none of the selected components${available}`)
      }
      let settingsPlan = []
      const restoredFiles = []
      for (const file of files) {
        const entry = uniqueArchivePaths([file.name])[0]
        if (entry.component === 'settings') {
          if (entry.relative !== 'sections.json' || settings === undefined) throw new Error('Settings snapshot is unsupported')
          settingsPlan = prepareSettings(settings, JSON.parse(Buffer.from(file.bytes).toString('utf8')))
        } else {
          if (entry.component === 'profile' && !PROFILE_FILES.includes(entry.relative)) throw new Error('Profile file is not allowed')
          if (entry.component === 'credentials' && entry.relative !== '.credentials.yaml') throw new Error('Credential file is not allowed')
          if (entry.component === 'sessions' && archive.manifest.sessionFormatVersion !== sessionFormatVersion) throw new Error('Session format differs from this Host')
          restoredFiles.push(file)
        }
      }
      const filePlan = restoredFiles.length === 0 ? null : await restore.preview(restoredFiles)
      assertActive()
      const planId = randomUUID()
      const expiresAt = Math.min(Date.now() + ttlMs, filePlan?.expiresAt ?? Infinity)
      const source = typeof options.source === 'string' && options.source.length > 0 ? options.source : null
      plans.set(planId, { kind: 'restore', source, filePlan, settingsPlan, expiresAt, archiveDigest: archive.digest })
      return {
        planId,
        kind: 'restore',
        expiresAt,
        archiveDigest: archive.digest,
        archiveMeta: {
          profile: archive.manifest.profile ?? null,
          createdAt: archive.manifest.createdAt ?? null,
          components: archiveComponents,
          totalFiles: archive.files.length,
          skippedActiveSessions: archive.manifest.skippedActiveSessions ?? 0,
        },
        files: filePlan?.files ?? [],
        settings: settingsPlan.map(item => ({ namespace: item.ns, revision: item.revision, keyCount: Object.keys(item.values ?? {}).length })),
        warningCodes: ['warningPartial',
          ...(restoredFiles.some(file => file.name.startsWith('profile/')) ? ['warningExecutable', 'warningProfileSecrets'] : []),
          ...(restoredFiles.some(file => file.name.startsWith('credentials/')) ? ['warningCredentials'] : [])],
        warnings: ['Restore preserves a private recovery copy and may report partial completion.',
          ...(restoredFiles.some(file => file.name.startsWith('profile/')) ? ['Profile configuration is applied on the next restart; review executable configuration before importing.', 'Masked profile values preserve current target values; sequences containing masked values remain unchanged. Missing target values prevent preview.'] : []),
          ...(restoredFiles.some(file => file.name.startsWith('credentials/')) ? ['Credentials in this backup and recovery copy are not encrypted.'] : [])],
      }
    }) },
    listRecoveries() {
      assertActive()
      return restore.listRecoveries()
    },
    previewRecovery(operationId) { return prepare(async () => {
      expire()
      if (plans.size >= maxPlans) throw new Error('Too many pending restore previews')
      const snapshot = await restore.readRecovery(operationId)
      if (snapshot.files.length === 0 && snapshot.settingsBefore.length === 0) {
        throw new Error('Recovery snapshot contains no restorable items')
      }
      for (const file of snapshot.files) {
        const entry = uniqueArchivePaths([file.name])[0]
        if (entry.component === 'profile' && !PROFILE_FILES.includes(entry.relative)) throw new Error('Profile file is not allowed')
        if (entry.component === 'credentials' && entry.relative !== '.credentials.yaml') throw new Error('Credential file is not allowed')
        if (entry.component === 'settings') throw new Error('Settings files cannot be restored directly')
      }
      const settingsPlan = snapshot.settingsBefore.length > 0 && settings !== undefined
        ? prepareSettingsRollback(settings, snapshot.settingsBefore)
        : []
      const rawFilePlan = snapshot.files.length === 0 ? null : await restore.preview(snapshot.files)
      const filePlan = rawFilePlan && rawFilePlan.planId !== null ? rawFilePlan : null
      if ((filePlan?.files.length ?? 0) === 0 && settingsPlan.length === 0) {
        throw new Error('Recovery snapshot has no remaining changes to roll back')
      }
      assertActive()
      const planId = randomUUID()
      const expiresAt = Math.min(Date.now() + ttlMs, filePlan?.expiresAt ?? Infinity)
      plans.set(planId, { kind: 'rollback', source: `recovery:${operationId}`, filePlan, settingsPlan, expiresAt, archiveDigest: null })
      return {
        planId,
        kind: 'rollback',
        recoveryId: operationId,
        expiresAt,
        archiveDigest: null,
        files: filePlan?.files ?? [],
        settings: settingsPlan.map(item => ({ namespace: item.ns, revision: item.revision, keyCount: Object.keys(item.values ?? {}).length })),
        warningCodes: ['warningPartial',
          ...(snapshot.files.some(file => file.name.startsWith('profile/')) ? ['warningExecutable'] : []),
          ...(snapshot.files.some(file => file.name.startsWith('credentials/')) ? ['warningCredentials'] : [])],
        warnings: ['Rolling back creates a new private recovery snapshot before restoring previous values.'],
      }
    }) },
    deleteRecovery(operationId) { return prepare(async () => restore.deleteRecovery(operationId)) },
    async apply(planId) {
      assertActive()
      expire()
      if (applying || preparing) throw new Error('Another data operation is running')
      const plan = plans.get(planId)
      if (plan === undefined) throw new Error('Restore preview has expired')
      plans.delete(planId)
      applying = true
      try {
        if (plan.settingsPlan.length > 0) verifySettings(settings, plan.settingsPlan)
        const operationId = randomUUID()
        const fileResult = plan.filePlan === null
          ? { operationId, complete: true, results: [] }
          : await restore.apply(plan.filePlan.planId, { operationId, source: plan.source })
        const restartRequired = fileResult.results.length > 0
        if (!fileResult.complete) {
          if (fileResult.recovery !== undefined) {
            await restore.writeSnapshotMeta(fileResult.recovery, {
              operationId,
              createdAt: new Date().toISOString(),
              kind: plan.kind ?? 'restore',
              source: plan.source ?? null,
              complete: false,
            }).catch(() => { /* Partial failure details are already returned. */ })
          }
          return { complete: false, files: fileResult, settings: { complete: false, results: [], skipped: true }, restartRequired }
        }
        assertActive()
        let sharedRecovery = fileResult.recovery
        if (sharedRecovery === undefined && plan.settingsPlan.length > 0) {
          const allocated = await restore.allocateRecoveryDirectory(operationId)
          sharedRecovery = allocated.directory
        }
        const settingsResult = await applySettings(settings, plan.settingsPlan, restore.checkRecoveryDirectory,
          sharedRecovery !== undefined ? { recoveryDirectory: sharedRecovery } : {})
        if (sharedRecovery !== undefined) {
          await restore.writeSnapshotMeta(sharedRecovery, {
            operationId,
            createdAt: new Date().toISOString(),
            kind: plan.kind ?? 'restore',
            source: plan.source ?? null,
            complete: settingsResult.complete,
          }).catch(() => { /* Core restore already completed; metadata is advisory. */ })
        }
        return { complete: settingsResult.complete, files: fileResult, settings: settingsResult, restartRequired }
      } finally { applying = false }
    },
    dispose() { disposed = true; plans.clear(); restore.dispose() },
  }
}
