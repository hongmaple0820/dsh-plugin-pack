import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import {
  PACK_VERSION,
  WORKSPACE_PACKAGES_DIR,
  configFilePath,
  lockFilePath,
  readJsonSafe,
  resolveHomeDir,
  startupLockPath,
} from './paths.js'
import {
  backupFileIfExists,
  connectHost,
  detectAgentHosts,
  disconnectHost,
  ensureSourcePluginBundle,
  getHostDefinitions,
  getHostOwnedConfigPaths,
  getInstalledBundleInstallDir,
  listHostRollbackSnapshots,
  readInstallReceipt,
  resolveInstallMode,
  resolveRepoDir,
  resolveRollbackStoreDir,
  sha256File,
} from './host-connector.js'

const CORE_EXPECTED_FILES_BY_FORMAT = Object.freeze({
  'claude-native-plugin': ['.claude-plugin/plugin.json', 'plugin.json', '.mcp.json'],
  'codex-native-plugin': ['.codex-plugin/plugin.json', 'plugin.json', '.mcp.json'],
  'zcode-native-plugin': ['.zcode-plugin/plugin.json', 'plugin.json', '.mcp.json'],
  'antigravity-native-plugin': ['.antigravity-plugin/plugin.json', 'plugin.json', 'mcp_config.json'],
  'dsh-native-plugin': ['plugin.json', 'dsh-install.json'],
  'magpie-native-plugin': ['package.json', 'index.mjs', 'dsh-pack.hooks.mjs', 'lib/daemon-client.mjs', 'page/index.html', 'page/loader.js', '.mcp.json'],
  'orca-native-plugin': ['orca-plugin.json', 'worker/main.mjs', 'panel/index.html', 'lib/daemon-client.mjs'],
  'opencode-native-plugin': ['package.json', 'index.mjs', 'lib/daemon-client.mjs', '.mcp.json'],
})

function shortHash(hash) {
  return typeof hash === 'string' && hash.length > 12 ? hash.slice(0, 12) : (hash || null)
}

function makeDriftDetail({ hostId, bundle, code, severity = 'warn', file = null, expected = null, actual = null, message, hint, suggestedCommand }) {
  return {
    code,
    severity,
    bundle,
    file,
    expected,
    actual,
    message,
    hint,
    suggestedCommand: suggestedCommand || `dsh-agent-pack update-platforms ${hostId}`,
  }
}

function looksLikeLocalBridgePath(arg) {
  if (typeof arg !== 'string') return false
  const s = arg.trim()
  if (!s || s.startsWith('-')) return false
  if (s.endsWith('stdio-bridge.mjs') || s.endsWith('daemon.mjs')) {
    return isAbsolute(s) || /^[a-zA-Z]:[\\/]/.test(s)
  }
  return false
}

function inspectMcpEntryTarget(entry) {
  if (!entry || typeof entry !== 'object') return null
  if (Array.isArray(entry.command)) {
    // OpenCode format: command: [nodeBin, bridgeScript, ...]
    const bridge = entry.command.find((a) => looksLikeLocalBridgePath(a))
    if (bridge && !existsSync(bridge)) return bridge
    return null
  }
  if (Array.isArray(entry.args)) {
    const bridge = entry.args.find((a) => looksLikeLocalBridgePath(a))
    if (bridge && !existsSync(bridge)) return bridge
  }
  return null
}

function checkNativeEntryPathHealth(def, bundleName, installDir) {
  const broken = []
  if (def.format === 'dsh-native-plugin') {
    const dshMeta = readJsonSafe(join(installDir, 'dsh-install.json'))
    if (dshMeta && dshMeta.mode === 'local' && Array.isArray(dshMeta.plugins)) {
      for (const p of dshMeta.plugins) {
        const target = typeof p?.name === 'string' ? p.name : ''
        if ((isAbsolute(target) || /^[a-zA-Z]:[\\/]/.test(target)) && !existsSync(target)) {
          broken.push({ file: 'dsh-install.json', missingPath: target })
        }
      }
    }
    return broken
  }

  if (def.format === 'orca-native-plugin') {
    const manifest = readJsonSafe(join(installDir, 'orca-plugin.json'))
    const servers = Array.isArray(manifest?.contributes?.mcpServers) ? manifest.contributes.mcpServers : []
    for (const srv of servers) {
      const missing = inspectMcpEntryTarget(srv)
      if (missing) broken.push({ file: 'orca-plugin.json', missingPath: missing })
    }
    return broken
  }

  const mcpRel = def.format === 'antigravity-native-plugin' ? 'mcp_config.json' : '.mcp.json'
  const mcpDoc = readJsonSafe(join(installDir, mcpRel))
  const entry = mcpDoc?.mcpServers?.[bundleName]
  const missing = inspectMcpEntryTarget(entry)
  if (missing) broken.push({ file: mcpRel, missingPath: missing })
  return broken
}

function checkConnectorDrift(def, bundleName) {
  const details = []
  const driftedFiles = []
  const reasons = []
  if (!existsSync(def.configPath)) {
    return {
      bundle: bundleName,
      installDir: null,
      installed: false,
      drifted: false,
      reasons,
      driftedFiles,
      driftDetails: details,
      receipt: null,
    }
  }
  const doc = readJsonSafe(def.configPath)
  const container = def.format === 'json-opencode' ? doc?.mcp : doc?.mcpServers
  const entry = container?.[bundleName]
  const missingBridge = inspectMcpEntryTarget(entry)
  if (missingBridge) {
    reasons.push('broken-entry-path')
    driftedFiles.push(basename(def.configPath))
    details.push(makeDriftDetail({
      hostId: def.id,
      bundle: bundleName,
      code: 'broken-entry-path',
      severity: 'error',
      file: def.configPath,
      expected: 'existing stdio-bridge.mjs',
      actual: missingBridge,
      message: `${def.name} MCP config points to missing local bridge: ${missingBridge}`,
      hint: `Re-connect ${def.id} so its MCP config points to the current local stdio-bridge.mjs or portable npx.`,
      suggestedCommand: `dsh-agent-pack connect ${def.id} --bundle=${bundleName}`,
    }))
  }
  return {
    bundle: bundleName,
    installDir: null,
    installed: true,
    installedVersion: PACK_VERSION,
    availableVersion: PACK_VERSION,
    coreVersion: PACK_VERSION,
    mode: missingBridge ? 'local' : null,
    installedAt: null,
    drifted: details.length > 0,
    reasons,
    driftedFiles,
    driftDetails: details,
    receipt: null,
  }
}

function inspectBundleDrift(def, bundleName, options = {}) {
  const installDir = getInstalledBundleInstallDir(def, bundleName)
  if (!installDir || !existsSync(installDir)) {
    return {
      bundle: bundleName,
      installDir,
      installed: false,
      drifted: false,
      reasons: [],
      driftedFiles: [],
      driftDetails: [],
      receipt: null,
    }
  }

  const receipt = readInstallReceipt(installDir)
  const reasons = []
  const driftedFiles = []
  const driftDetails = []

  if (!receipt) {
    reasons.push('missing-install-receipt')
    driftDetails.push(makeDriftDetail({
      hostId: def.id,
      bundle: bundleName,
      code: 'missing-install-receipt',
      severity: 'warn',
      file: '.dsh-install.json',
      expected: `v${PACK_VERSION} receipt`,
      actual: 'missing',
      message: `Missing .dsh-install.json receipt in ${installDir}`,
      hint: `Run update-platforms to refresh ${def.id} (${bundleName}) in-place and write SHA-256 verification receipts.`,
      suggestedCommand: `dsh-agent-pack update-platforms ${def.id}`,
    }))
  } else {
    if (receipt.coreVersion && receipt.coreVersion !== PACK_VERSION) {
      reasons.push(`core-version-mismatch:${receipt.coreVersion}->${PACK_VERSION}`)
      driftDetails.push(makeDriftDetail({
        hostId: def.id,
        bundle: bundleName,
        code: 'core-version-mismatch',
        severity: 'warn',
        file: '.dsh-install.json',
        expected: PACK_VERSION,
        actual: receipt.coreVersion,
        message: `Installed runtime version v${receipt.coreVersion} lags behind current core v${PACK_VERSION}`,
        hint: `Sync ${def.id} to upgrade its thin bundle to core v${PACK_VERSION} (your personal data is preserved).`,
        suggestedCommand: `dsh-agent-pack update-platforms ${def.id}`,
      }))
    }
    const recorded = receipt.filesSha256 && typeof receipt.filesSha256 === 'object' ? receipt.filesSha256 : {}
    for (const [rel, expectedHash] of Object.entries(recorded)) {
      const actualHash = sha256File(join(installDir, rel))
      if (!actualHash || actualHash !== expectedHash) {
        driftedFiles.push(rel)
        driftDetails.push(makeDriftDetail({
          hostId: def.id,
          bundle: bundleName,
          code: actualHash ? 'sha256-mismatch' : 'missing-required-file',
          severity: 'error',
          file: rel,
          expected: shortHash(expectedHash),
          actual: actualHash ? shortHash(actualHash) : 'missing',
          message: actualHash
            ? `${rel} SHA-256 mismatch (expected ${shortHash(expectedHash)}, actual ${shortHash(actualHash)})`
            : `${rel} was deleted or moved from ${installDir}`,
          hint: `Repair ${rel} in-place via update-platforms, or rollback ${def.id} to a previous snapshot.`,
          suggestedCommand: `dsh-agent-pack update-platforms ${def.id}`,
        }))
      }
    }
    if (driftedFiles.length > 0 && !reasons.includes('sha256-mismatch')) {
      reasons.push('sha256-mismatch')
    }
  }

  // Verify core required files exist even if receipt was absent
  const requiredFiles = CORE_EXPECTED_FILES_BY_FORMAT[def.format] || []
  for (const rel of requiredFiles) {
    if (!existsSync(join(installDir, rel))) {
      if (!driftedFiles.includes(rel)) driftedFiles.push(rel)
      if (!reasons.includes('missing-required-file')) reasons.push('missing-required-file')
      if (!driftDetails.some((d) => d.file === rel && d.code === 'missing-required-file')) {
        driftDetails.push(makeDriftDetail({
          hostId: def.id,
          bundle: bundleName,
          code: 'missing-required-file',
          severity: 'error',
          file: rel,
          expected: 'present',
          actual: 'missing',
          message: `Required plugin file missing: ${rel}`,
          hint: `Re-sync ${def.id} to restore missing bundle files.`,
          suggestedCommand: `dsh-agent-pack update-platforms ${def.id}`,
        }))
      }
    }
  }

  // Verify local bridge / local package paths declared inside installed bundle still exist
  for (const broken of checkNativeEntryPathHealth(def, bundleName, installDir)) {
    if (!driftedFiles.includes(broken.file)) driftedFiles.push(broken.file)
    if (!reasons.includes('broken-entry-path')) reasons.push('broken-entry-path')
    driftDetails.push(makeDriftDetail({
      hostId: def.id,
      bundle: bundleName,
      code: 'broken-entry-path',
      severity: 'error',
      file: broken.file,
      expected: 'existing local path',
      actual: broken.missingPath,
      message: `${broken.file} references missing local path: ${broken.missingPath}`,
      hint: `Repo or offline directory may have moved. Run update-platforms ${def.id} --force to rebind paths.`,
      suggestedCommand: `dsh-agent-pack update-platforms ${def.id} --force`,
    }))
  }

  // Check if source bundle version is newer than installed receipt version
  let availableVersion = PACK_VERSION
  try {
    const srcInfo = ensureSourcePluginBundle(bundleName, options)
    availableVersion = srcInfo.version || PACK_VERSION
    if (receipt?.version && receipt.version !== availableVersion) {
      reasons.push(`bundle-version-mismatch:${receipt.version}->${availableVersion}`)
      driftDetails.push(makeDriftDetail({
        hostId: def.id,
        bundle: bundleName,
        code: 'bundle-version-mismatch',
        severity: 'warn',
        file: 'plugin.json',
        expected: availableVersion,
        actual: receipt.version,
        message: `Installed bundle ${bundleName} v${receipt.version} differs from available v${availableVersion}`,
        hint: `Sync ${def.id} to update ${bundleName} to v${availableVersion}.`,
        suggestedCommand: `dsh-agent-pack update-platforms ${def.id}`,
      }))
    }
    if (['claude-native-plugin', 'codex-native-plugin', 'zcode-native-plugin', 'antigravity-native-plugin'].includes(def.format)) {
      const srcManifestHash = sha256File(join(srcInfo.srcDir, 'plugin.json'))
      const dstManifestHash = sha256File(join(installDir, 'plugin.json'))
      if (srcManifestHash && dstManifestHash && srcManifestHash !== dstManifestHash) {
        if (!driftedFiles.includes('plugin.json')) driftedFiles.push('plugin.json')
        if (!reasons.includes('source-manifest-changed')) reasons.push('source-manifest-changed')
        driftDetails.push(makeDriftDetail({
          hostId: def.id,
          bundle: bundleName,
          code: 'source-manifest-changed',
          severity: 'warn',
          file: 'plugin.json',
          expected: shortHash(srcManifestHash),
          actual: shortHash(dstManifestHash),
          message: `Source plugin.json changed (${shortHash(dstManifestHash)} -> ${shortHash(srcManifestHash)})`,
          hint: `Run update-platforms ${def.id} to propagate updated manifest metadata.`,
          suggestedCommand: `dsh-agent-pack update-platforms ${def.id}`,
        }))
      }
    }
  } catch {
    /* source bundle optional in standalone npm environments */
  }

  return {
    bundle: bundleName,
    installDir,
    installed: true,
    installedVersion: receipt?.version || null,
    availableVersion,
    coreVersion: receipt?.coreVersion || null,
    mode: receipt?.mode || null,
    installedAt: receipt?.installedAt || null,
    drifted: reasons.length > 0,
    reasons,
    driftedFiles,
    driftDetails,
    receipt,
  }
}

/* ---------------------------------------------------------------- Per-Host Rollback Helpers */

function scanLegacyBackupsForHost(def) {
  const owned = getHostOwnedConfigPaths(def)
  const latestPerFile = []
  for (const cfgPath of owned) {
    const dir = dirname(cfgPath)
    const base = basename(cfgPath)
    if (!existsSync(dir)) continue
    let entries = []
    try { entries = readdirSync(dir) } catch { continue }
    const prefix = `${base}.dsh-backup.`
    const matches = entries
      .filter((name) => name.startsWith(prefix))
      .sort()
      .reverse()
    if (matches.length > 0) {
      const backupPath = join(dir, matches[0])
      const stamp = matches[0].slice(prefix.length)
      latestPerFile.push({
        path: cfgPath,
        backupPath,
        existedBefore: true,
        backupExists: true,
        stamp,
      })
    }
  }
  if (latestPerFile.length === 0) return []
  return [{
    id: 'legacy-latest',
    createdAt: latestPerFile[0].stamp,
    hostId: def.id,
    hostName: def.name,
    kind: def.kind,
    bundle: 'dsh-pack-all',
    mode: 'unknown',
    action: 'legacy-backup',
    installPath: null,
    installDirExistedBefore: true,
    files: latestPerFile.map(({ path, backupPath, existedBefore, backupExists }) => ({
      path,
      backupPath,
      existedBefore,
      backupExists,
    })),
  }]
}

function getSnapshotsForDef(def, { userHome, homeDir }) {
  const structured = listHostRollbackSnapshots(def.id, { userHome, homeDir })
  const usable = structured.filter((snap) => {
    const hasRestorable = snap.files.some((f) => (f.existedBefore && f.backupExists) || !f.existedBefore)
    const hasRemovableDir = Boolean(snap.installPath && !snap.installDirExistedBefore)
    return hasRestorable || hasRemovableDir
  })
  if (usable.length > 0) return usable
  return scanLegacyBackupsForHost(def)
}

function copyFileAtomic(src, dst) {
  mkdirSync(dirname(dst), { recursive: true })
  const tmp = `${dst}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`
  try {
    copyFileSync(src, tmp)
    const maxAttempts = process.platform === 'win32' ? 6 : 1
    let lastErr = null
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        renameSync(tmp, dst)
        return
      } catch (err) {
        lastErr = err
        if (process.platform === 'win32' && ['EPERM', 'EBUSY', 'EACCES'].includes(err?.code) && attempt < maxAttempts - 1) {
          const until = Date.now() + 25 * (attempt + 1)
          while (Date.now() < until) { /* spin */ }
          continue
        }
        throw err
      }
    }
    if (lastErr) throw lastErr
  } catch (err) {
    try { if (existsSync(tmp)) unlinkSync(tmp) } catch { /* ignore */ }
    throw err
  }
}

function assertSafeRollbackRemoval(targetPath, userHome, homeDir) {
  const resolved = resolve(targetPath)
  const safeUserHome = resolve(userHome)
  const safeDataDir = join(resolveHomeDir(homeDir), 'data')
  if (resolved === safeUserHome || resolved === resolve(dirname(resolved)) || resolved === safeDataDir || resolved.startsWith(safeDataDir + (process.platform === 'win32' ? '\\' : '/'))) {
    throw new Error(`Refusing unsafe rollback removal path: ${resolved}`)
  }
}

/**
 * Lists available rollback snapshots for one host (or all hosts if hostId is omitted).
 */
export function listPlatformRollbacks({
  hostId,
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  homeDir,
} = {}) {
  const home = resolve(userHome)
  const defs = getHostDefinitions({ userHome: home, platform, env })
  const targets = hostId ? defs.filter((d) => d.id === hostId) : defs
  if (hostId && targets.length === 0) {
    throw new Error(`Unknown host "${hostId}". Supported: ${defs.map((d) => d.id).join(', ')}`)
  }
  const byHost = targets.map((def) => {
    const snapshots = getSnapshotsForDef(def, { userHome: home, homeDir })
    return {
      hostId: def.id,
      name: def.name,
      kind: def.kind,
      count: snapshots.length,
      latestId: snapshots[0]?.id || null,
      snapshots,
    }
  })
  return {
    ok: true,
    rollbackStoreDir: resolveRollbackStoreDir({ userHome: home, homeDir }),
    hosts: byHost,
    totalSnapshots: byHost.reduce((s, h) => s + h.count, 0),
  }
}

/**
 * Rolls back a single host to a recorded backup snapshot (or the newest legacy `*.dsh-backup.*`).
 * Creates a pre-rollback safety backup of current files and NEVER touches `~/.dsh-agent-pack/data`.
 */
export function rollbackPlatform(hostId, {
  backupId,
  dryRun = false,
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  homeDir,
} = {}) {
  const home = resolve(userHome)
  const defs = getHostDefinitions({ userHome: home, platform, env })
  const def = defs.find((d) => d.id === hostId)
  if (!def) {
    throw new Error(`Unknown host "${hostId}". Supported: ${defs.map((d) => d.id).join(', ')}`)
  }

  const snapshots = getSnapshotsForDef(def, { userHome: home, homeDir })
  if (snapshots.length === 0) {
    throw new Error(`No rollback snapshot or backup found for host "${hostId}". Run \`dsh-agent-pack connect ${hostId}\` or \`doctor --fix\` first.`)
  }

  const snapshot = backupId
    ? snapshots.find((s) => s.id === backupId)
    : snapshots[0]
  if (!snapshot) {
    throw new Error(`Rollback snapshot "${backupId}" not found for host "${hostId}". Available: ${snapshots.map((s) => s.id).join(', ')}`)
  }

  const actions = []
  for (const f of snapshot.files || []) {
    if (f.existedBefore && f.backupPath && existsSync(f.backupPath)) {
      actions.push({ type: 'restore-file', from: f.backupPath, to: f.path })
    } else if (!f.existedBefore && existsSync(f.path)) {
      actions.push({ type: 'remove-created-file', path: f.path })
    }
  }
  if (snapshot.installPath && !snapshot.installDirExistedBefore && existsSync(snapshot.installPath)) {
    actions.push({ type: 'remove-created-dir', path: snapshot.installPath })
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      hostId: def.id,
      name: def.name,
      snapshotId: snapshot.id,
      snapshotCreatedAt: snapshot.createdAt,
      bundle: snapshot.bundle,
      actions,
      dataPreserved: true,
    }
  }

  const restoredFiles = []
  const removedPaths = []
  const safetyBackups = []
  const errors = []

  for (const act of actions) {
    try {
      if (act.type === 'restore-file') {
        if (existsSync(act.to)) {
          const stamp = new Date().toISOString().replace(/[:.]/g, '-')
          const preBak = `${act.to}.dsh-pre-rollback.${stamp}`
          copyFileSync(act.to, preBak)
          safetyBackups.push(preBak)
        }
        copyFileAtomic(act.from, act.to)
        restoredFiles.push({ path: act.to, fromBackup: act.from })
      } else if (act.type === 'remove-created-file') {
        assertSafeRollbackRemoval(act.path, home, homeDir)
        if (existsSync(act.path)) {
          const bak = backupFileIfExists(act.path)
          if (bak) safetyBackups.push(bak)
          rmSync(act.path, { force: true })
          removedPaths.push(act.path)
        }
      } else if (act.type === 'remove-created-dir') {
        assertSafeRollbackRemoval(act.path, home, homeDir)
        if (existsSync(act.path)) {
          rmSync(act.path, { recursive: true, force: true })
          removedPaths.push(act.path)
        }
      }
    } catch (err) {
      errors.push({ action: act, error: err?.message || String(err) })
    }
  }

  return {
    ok: errors.length === 0,
    dryRun: false,
    hostId: def.id,
    name: def.name,
    snapshotId: snapshot.id,
    snapshotCreatedAt: snapshot.createdAt,
    bundle: snapshot.bundle,
    restoredFiles,
    removedPaths,
    safetyBackups,
    errors,
    dataPreserved: true,
  }
}

/* ---------------------------------------------------------------- Platform Inspection, Sync & Uninstall */

function dedupeRemediationHints(details) {
  const seen = new Set()
  const out = []
  for (const d of details) {
    const key = `${d.code}|${d.suggestedCommand}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      code: d.code,
      severity: d.severity,
      hint: d.hint,
      suggestedCommand: d.suggestedCommand,
    })
  }
  return out
}

/**
 * Inspects all 14 supported hosts (8 native plugin platforms + 6 MCP connectors),
 * including installed bundles, install receipts, versions, fine-grained SHA-256/path
 * drift diagnostics, remediation hints, and rollback snapshot availability.
 */
export function inspectAllPlatforms({
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  repoDir,
  packagesRoot = WORKSPACE_PACKAGES_DIR,
  homeDir,
} = {}) {
  const home = resolve(userHome)
  const defs = getHostDefinitions({ userHome: home, platform, env })
  const detectedHosts = detectAgentHosts({ userHome: home, platform, env })
  const byId = new Map(detectedHosts.map((h) => [h.id, h]))
  const resolvedRepo = resolveRepoDir({ repoDir, packagesRoot })
  const defaultMode = resolveInstallMode({ repoDir: resolvedRepo, packagesRoot })

  const platforms = defs.map((def) => {
    const h = byId.get(def.id)
    const installedBundles = h?.installedBundles || []
    const bundleDetails = def.kind === 'native-plugin'
      ? installedBundles.map((b) => inspectBundleDrift(def, b, { repoDir: resolvedRepo, packagesRoot, homeDir }))
      : installedBundles.map((b) => checkConnectorDrift(def, b))

    const driftedBundles = bundleDetails.filter((d) => d.drifted)
    const drifted = driftedBundles.length > 0
    const primaryBundle = bundleDetails.find((d) => d.bundle === 'dsh-pack-all') || bundleDetails[0] || null
    const driftDetails = driftedBundles.flatMap((d) => d.driftDetails || [])
    const remediationHints = dedupeRemediationHints(driftDetails)
    const snapshots = getSnapshotsForDef(def, { userHome: home, homeDir })

    return {
      id: def.id,
      name: def.name,
      kind: def.kind,
      format: def.format,
      uiMode: def.uiMode,
      restartRequired: Boolean(def.restartRequired),
      configPath: def.configPath,
      detected: Boolean(h?.detected),
      configExists: Boolean(h?.configExists),
      installed: installedBundles.length > 0,
      installedBundles,
      installedVersion: primaryBundle?.installedVersion || null,
      availableVersion: primaryBundle?.availableVersion || PACK_VERSION,
      installMode: primaryBundle?.mode || null,
      drifted,
      driftedBundles: driftedBundles.map((d) => d.bundle),
      driftedFiles: driftedBundles.flatMap((d) => d.driftedFiles.map((f) => `${d.bundle}:${f}`)),
      driftedReasons: [...new Set(driftedBundles.flatMap((d) => d.reasons))],
      driftDetails,
      remediationHints,
      rollbackCount: snapshots.length,
      latestRollbackId: snapshots[0]?.id || null,
      bundleDetails,
    }
  })

  const summary = {
    total: platforms.length,
    detected: platforms.filter((p) => p.detected).length,
    installed: platforms.filter((p) => p.installed).length,
    nativePlatforms: platforms.filter((p) => p.kind === 'native-plugin').length,
    nativeInstalled: platforms.filter((p) => p.kind === 'native-plugin' && p.installed).length,
    connectors: platforms.filter((p) => p.kind === 'mcp-connector').length,
    connectorInstalled: platforms.filter((p) => p.kind === 'mcp-connector' && p.installed).length,
    drifted: platforms.filter((p) => p.drifted).length,
    rollbackReady: platforms.filter((p) => p.rollbackCount > 0).length,
    restartRecommended: platforms.some((p) => p.installed && p.drifted && p.restartRequired),
  }

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    coreVersion: PACK_VERSION,
    defaultMode,
    repoDir: resolvedRepo,
    summary,
    platforms,
  }
}

/**
 * Safely updates all drifted / outdated (or force-selected) installed platform bundles in-place,
 * refreshing files and `.dsh-install.json` SHA-256 receipts, recording per-host rollback snapshots,
 * and returning fine-grained drift diagnostics & actionable repair hints.
 */
export function syncUpdatedPlatforms({
  targets,
  mode = 'auto',
  force = false,
  dryRun = false,
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  repoDir,
  packagesRoot = WORKSPACE_PACKAGES_DIR,
  homeDir,
} = {}) {
  const report = inspectAllPlatforms({ userHome, platform, env, repoDir, packagesRoot, homeDir })
  const targetSet = Array.isArray(targets) && targets.length > 0 && !targets.includes('all')
    ? new Set(targets)
    : null

  const updated = []
  const skipped = []
  const errors = []

  for (const plat of report.platforms) {
    if (targetSet && !targetSet.has(plat.id)) continue
    if (!plat.installed) continue

    const bundlesToSync = force
      ? plat.bundleDetails
      : plat.bundleDetails.filter((d) => d.drifted)

    if (bundlesToSync.length === 0) {
      skipped.push({ hostId: plat.id, reason: 'up-to-date', installedBundles: plat.installedBundles })
      continue
    }

    const deduped = plat.id === 'dsh' && bundlesToSync.some((b) => b.bundle === 'dsh-pack-all')
      ? bundlesToSync.filter((b) => b.bundle === 'dsh-pack-all')
      : bundlesToSync

    for (const detail of deduped) {
      try {
        const effectiveMode = mode === 'auto' ? (detail.mode || 'auto') : mode
        const res = connectHost(plat.id, {
          bundle: detail.bundle,
          mode: effectiveMode,
          actionLabel: 'update-platforms',
          dryRun,
          userHome,
          platform,
          env,
          repoDir,
          packagesRoot,
          homeDir,
        })
        updated.push({
          hostId: plat.id,
          name: plat.name,
          bundle: detail.bundle,
          mode: res.mode,
          installPath: res.installPath || null,
          previousReasons: detail.reasons,
          driftDetails: detail.driftDetails || [],
          rollbackId: res.rollbackId || null,
          backups: res.backups || [],
          dryRun,
        })
      } catch (err) {
        errors.push({
          hostId: plat.id,
          bundle: detail.bundle,
          error: err?.message || String(err),
          hint: `Check file permissions for ${plat.configPath} or run \`dsh-agent-pack rollback-platform ${plat.id} --dry-run\`.`,
        })
      }
    }
  }

  return {
    ok: errors.length === 0,
    dryRun,
    force,
    updated,
    skipped,
    errors,
    beforeSummary: report.summary,
  }
}

/**
 * Computes a transparent full-uninstall plan separating:
 *  - Integrations & runtime artifacts that will be removed
 *  - User data paths (`~/.dsh-agent-pack/data`, `plugins.json`, `profiles/`) strictly preserved by default
 */
export function planFullUninstall({
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  homeDir: rawHomeDir,
  repoDir,
  packagesRoot = WORKSPACE_PACKAGES_DIR,
} = {}) {
  const homeDir = resolveHomeDir(rawHomeDir)
  const report = inspectAllPlatforms({ userHome, platform, env, repoDir, packagesRoot, homeDir })

  const installedPlatforms = report.platforms
    .filter((p) => p.kind === 'native-plugin' && p.installed)
    .map((p) => ({
      id: p.id,
      name: p.name,
      configPath: p.configPath,
      installedBundles: p.installedBundles,
      installDirs: p.bundleDetails.map((d) => d.installDir).filter(Boolean),
    }))

  const connectedConnectors = report.platforms
    .filter((p) => p.kind === 'mcp-connector' && p.installed)
    .map((p) => ({
      id: p.id,
      name: p.name,
      configPath: p.configPath,
      installedBundles: p.installedBundles,
    }))

  const sharedRuntimePaths = [
    lockFilePath(homeDir),
    startupLockPath(homeDir),
    join(homeDir, 'adapters'),
  ].filter((p) => existsSync(p))

  const preservedDataPaths = [
    join(homeDir, 'data'),
    join(homeDir, 'profiles'),
    configFilePath(homeDir),
  ].filter((p) => existsSync(p))

  return {
    ok: true,
    homeDir,
    installedPlatforms,
    connectedConnectors,
    sharedRuntimePaths,
    preservedDataPaths,
  }
}

/**
 * Executes full uninstall across all connected hosts and shared runtime files.
 * Strictly preserves user data (`~/.dsh-agent-pack/data`, SSH hosts, WeChat articles, CI/CD history)
 * unless BOTH `purgeData: true` and `confirmPurge: true` are explicitly provided.
 */
export function executeFullUninstall({
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  homeDir: rawHomeDir,
  repoDir,
  packagesRoot = WORKSPACE_PACKAGES_DIR,
  dryRun = true,
  purgeData = false,
  confirmPurge = false,
} = {}) {
  const plan = planFullUninstall({ userHome, platform, env, homeDir: rawHomeDir, repoDir, packagesRoot })
  const willPurgeData = Boolean(purgeData && confirmPurge)

  if (purgeData && !confirmPurge) {
    throw new Error('Refusing to purge user data without explicit confirmation (pass confirmPurge: true / --yes)')
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      plan,
      removedPlatforms: [],
      disconnectedConnectors: [],
      removedRuntimePaths: [],
      purgedDataPaths: [],
      preservedDataPaths: willPurgeData ? [] : plan.preservedDataPaths,
      dataPreserved: !willPurgeData,
    }
  }

  const removedPlatforms = []
  const disconnectedConnectors = []
  const errors = []

  for (const plat of plan.installedPlatforms) {
    for (const bundle of plat.installedBundles) {
      try {
        const res = disconnectHost(plat.id, { bundle, userHome, platform, env, repoDir, packagesRoot })
        removedPlatforms.push({ hostId: plat.id, bundle, removed: res.removed })
      } catch (err) {
        errors.push({ hostId: plat.id, bundle, error: err?.message || String(err) })
      }
    }
  }

  for (const conn of plan.connectedConnectors) {
    for (const bundle of conn.installedBundles) {
      try {
        const res = disconnectHost(conn.id, { bundle, userHome, platform, env, repoDir, packagesRoot })
        disconnectedConnectors.push({ hostId: conn.id, bundle, removed: res.removed })
      } catch (err) {
        errors.push({ hostId: conn.id, bundle, error: err?.message || String(err) })
      }
    }
  }

  const removedRuntimePaths = []
  for (const rtPath of plan.sharedRuntimePaths) {
    try {
      if (existsSync(rtPath)) {
        rmSync(rtPath, { recursive: true, force: true })
        removedRuntimePaths.push(rtPath)
      }
    } catch (err) {
      errors.push({ path: rtPath, error: err?.message || String(err) })
    }
  }

  const purgedDataPaths = []
  if (willPurgeData) {
    for (const dataPath of plan.preservedDataPaths) {
      try {
        if (existsSync(dataPath)) {
          rmSync(dataPath, { recursive: true, force: true })
          purgedDataPaths.push(dataPath)
        }
      } catch (err) {
        errors.push({ path: dataPath, error: err?.message || String(err) })
      }
    }
  }

  return {
    ok: errors.length === 0,
    dryRun: false,
    removedPlatforms,
    disconnectedConnectors,
    removedRuntimePaths,
    purgedDataPaths,
    preservedDataPaths: willPurgeData ? [] : plan.preservedDataPaths,
    dataPreserved: !willPurgeData,
    errors,
  }
}
