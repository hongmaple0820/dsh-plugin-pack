import { existsSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  PACK_VERSION,
  WORKSPACE_PACKAGES_DIR,
  configFilePath,
  lockFilePath,
  resolveHomeDir,
  startupLockPath,
} from './paths.js'
import {
  connectHost,
  detectAgentHosts,
  disconnectHost,
  ensureSourcePluginBundle,
  getHostDefinitions,
  getInstalledBundleInstallDir,
  readInstallReceipt,
  resolveInstallMode,
  resolveRepoDir,
  sha256File,
} from './host-connector.js'

const CORE_EXPECTED_FILES_BY_FORMAT = Object.freeze({
  'claude-native-plugin': ['.claude-plugin/plugin.json', 'plugin.json', '.mcp.json'],
  'codex-native-plugin': ['.codex-plugin/plugin.json', 'plugin.json', '.mcp.json'],
  'zcode-native-plugin': ['.zcode-plugin/plugin.json', 'plugin.json', '.mcp.json'],
  'antigravity-native-plugin': ['.antigravity-plugin/plugin.json', 'plugin.json', 'mcp_config.json'],
  'dsh-native-plugin': ['plugin.json', 'dsh-install.json'],
  'magpie-native-plugin': ['package.json', 'index.mjs', 'dsh-pack.hooks.mjs', 'lib/daemon-client.mjs', 'page/index.html', '.mcp.json'],
  'orca-native-plugin': ['orca-plugin.json', 'worker/main.mjs', 'panel/index.html', 'lib/daemon-client.mjs'],
  'opencode-native-plugin': ['package.json', 'index.mjs', 'lib/daemon-client.mjs', '.mcp.json'],
})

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
      receipt: null,
    }
  }

  const receipt = readInstallReceipt(installDir)
  const reasons = []
  const driftedFiles = []

  if (!receipt) {
    reasons.push('missing-install-receipt')
  } else {
    if (receipt.coreVersion && receipt.coreVersion !== PACK_VERSION) {
      reasons.push(`core-version-mismatch:${receipt.coreVersion}->${PACK_VERSION}`)
    }
    const recorded = receipt.filesSha256 && typeof receipt.filesSha256 === 'object' ? receipt.filesSha256 : {}
    for (const [rel, expectedHash] of Object.entries(recorded)) {
      const actualHash = sha256File(join(installDir, rel))
      if (!actualHash || actualHash !== expectedHash) {
        driftedFiles.push(rel)
      }
    }
    if (driftedFiles.length > 0) {
      reasons.push('sha256-mismatch')
    }
  }

  // Verify core required files exist even if receipt was absent
  const requiredFiles = CORE_EXPECTED_FILES_BY_FORMAT[def.format] || []
  for (const rel of requiredFiles) {
    if (!existsSync(join(installDir, rel))) {
      if (!driftedFiles.includes(rel)) driftedFiles.push(rel)
      if (!reasons.includes('missing-required-file')) reasons.push('missing-required-file')
    }
  }

  // Check if source bundle version is newer than installed receipt version
  let availableVersion = PACK_VERSION
  try {
    const srcInfo = ensureSourcePluginBundle(bundleName, options)
    availableVersion = srcInfo.version || PACK_VERSION
    if (receipt?.version && receipt.version !== availableVersion) {
      reasons.push(`bundle-version-mismatch:${receipt.version}->${availableVersion}`)
    }
    // Also check source plugin.json hash drift for standard universal bundles
    if (['claude-native-plugin', 'codex-native-plugin', 'zcode-native-plugin', 'antigravity-native-plugin'].includes(def.format)) {
      const srcManifestHash = sha256File(join(srcInfo.srcDir, 'plugin.json'))
      const dstManifestHash = sha256File(join(installDir, 'plugin.json'))
      if (srcManifestHash && dstManifestHash && srcManifestHash !== dstManifestHash) {
        if (!driftedFiles.includes('plugin.json')) driftedFiles.push('plugin.json')
        if (!reasons.includes('source-manifest-changed')) reasons.push('source-manifest-changed')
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
    receipt,
  }
}

/**
 * Inspects all 14 supported hosts (8 native plugin platforms + 6 MCP connectors),
 * including installed bundles, install receipts, versions, and SHA-256 drift status.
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
      : installedBundles.map((b) => ({
        bundle: b,
        installDir: null,
        installed: true,
        installedVersion: PACK_VERSION,
        availableVersion: PACK_VERSION,
        coreVersion: PACK_VERSION,
        mode: null,
        installedAt: null,
        drifted: false,
        reasons: [],
        driftedFiles: [],
        receipt: null,
      }))

    // Native platforms where a bundle is detected only by config (e.g. DSH cordis.patch.yml) without receipt
    const driftedBundles = bundleDetails.filter((d) => d.drifted)
    const drifted = driftedBundles.length > 0
    const primaryBundle = bundleDetails.find((d) => d.bundle === 'dsh-pack-all') || bundleDetails[0] || null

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
 * refreshing files and `.dsh-install.json` SHA-256 receipts without disturbing user data.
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

    // For DSH, if dsh-pack-all is installed alongside its expanded 4 singles, syncing dsh-pack-all refreshes all 4 cleanly
    const deduped = plat.id === 'dsh' && bundlesToSync.some((b) => b.bundle === 'dsh-pack-all')
      ? bundlesToSync.filter((b) => b.bundle === 'dsh-pack-all')
      : bundlesToSync

    for (const detail of deduped) {
      try {
        const effectiveMode = mode === 'auto' ? (detail.mode || 'auto') : mode
        const res = connectHost(plat.id, {
          bundle: detail.bundle,
          mode: effectiveMode,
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
          dryRun,
        })
      } catch (err) {
        errors.push({ hostId: plat.id, bundle: detail.bundle, error: err?.message || String(err) })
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
