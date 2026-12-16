import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { PACK_DIR, PACK_VERSION, WORKSPACE_PACKAGES_DIR, readJsonSafe, writeJsonAtomic } from './paths.js'
import { exportRepoMarketplace } from './adapters.js'
import {
  writeMagpiePlatformBundle,
  writeOpenCodePlatformBundle,
  writeOrcaPlatformBundle,
} from './platform-bridges.js'

const BRIDGE_SCRIPT = resolve(PACK_DIR, 'bin', 'stdio-bridge.mjs')
const DAEMON_SCRIPT = resolve(PACK_DIR, 'bin', 'daemon.mjs')
const REPO_ROOT = resolve(PACK_DIR, '..', '..')

export const INSTALL_RECEIPT_FILE = '.dsh-install.json'

const PLUGIN_PACKAGE_MAP = Object.freeze({
  aihot: '@hongmaple0820/dsh-aihot',
  remote: '@hongmaple0820/dsh-remote',
  wxmp: '@hongmaple0820/dsh-wxmp',
  cicd: '@hongmaple0820/dsh-cicd',
})

const DSH_BUNDLE_TARGETS = Object.freeze({
  'dsh-aihot': [{ id: 'dsh-aihot', packageName: '@hongmaple0820/dsh-aihot', packageSlug: 'dsh-aihot', fallbackVersion: '2.3.0' }],
  'dsh-remote': [{ id: 'dsh-remote', packageName: '@hongmaple0820/dsh-remote', packageSlug: 'dsh-remote', fallbackVersion: '2.10.0' }],
  'dsh-wxmp': [{ id: 'dsh-wxmp', packageName: '@hongmaple0820/dsh-wxmp', packageSlug: 'dsh-wxmp', fallbackVersion: '1.1.1' }],
  'dsh-cicd': [{ id: 'dsh-cicd', packageName: '@hongmaple0820/dsh-cicd', packageSlug: 'dsh-cicd', fallbackVersion: '3.1.1' }],
  'dsh-pack-all': [
    { id: 'dsh-aihot', packageName: '@hongmaple0820/dsh-aihot', packageSlug: 'dsh-aihot', fallbackVersion: '2.3.0' },
    { id: 'dsh-remote', packageName: '@hongmaple0820/dsh-remote', packageSlug: 'dsh-remote', fallbackVersion: '2.10.0' },
    { id: 'dsh-wxmp', packageName: '@hongmaple0820/dsh-wxmp', packageSlug: 'dsh-wxmp', fallbackVersion: '1.1.1' },
    { id: 'dsh-cicd', packageName: '@hongmaple0820/dsh-cicd', packageSlug: 'dsh-cicd', fallbackVersion: '3.1.1' },
  ],
})

export const VALID_BUNDLE_NAMES = new Set(['dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd', 'dsh-pack-all'])
export const BUNDLE_ORDER = ['dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd', 'dsh-pack-all']

const DSH_MANAGED_START = '# --- dsh-agent-pack managed plugins (auto-generated) ---'
const DSH_MANAGED_END = '# --- end dsh-agent-pack managed plugins ---'

export function normalizeBundleName(raw) {
  const s = String(raw || '').trim()
  if (!s) return 'dsh-pack-all'
  const aliasMap = {
    all: 'dsh-pack-all',
    pack: 'dsh-pack-all',
    'dsh-pack-all': 'dsh-pack-all',
    aihot: 'dsh-aihot',
    'dsh-aihot': 'dsh-aihot',
    remote: 'dsh-remote',
    'dsh-remote': 'dsh-remote',
    wxmp: 'dsh-wxmp',
    'dsh-wxmp': 'dsh-wxmp',
    cicd: 'dsh-cicd',
    'dsh-cicd': 'dsh-cicd',
  }
  const normalized = aliasMap[s.toLowerCase()] || s
  if (!VALID_BUNDLE_NAMES.has(normalized)) {
    throw new Error(`Unsupported bundle "${raw}". Supported: dsh-aihot, dsh-remote, dsh-wxmp, dsh-cicd, dsh-pack-all`)
  }
  return normalized
}

export function resolveTargetBundle(options = {}) {
  if (options.bundle) {
    return normalizeBundleName(options.bundle)
  }
  const cleanPlugins = String(options.plugins || '').split(',').map((s) => s.trim()).filter(Boolean)
  if (cleanPlugins.length === 1) {
    return normalizeBundleName(cleanPlugins[0])
  }
  return 'dsh-pack-all'
}

function resolveAppDataDir(userHome, platform, env) {
  if (platform === 'win32') {
    return env?.APPDATA || join(userHome, 'AppData', 'Roaming')
  }
  if (platform === 'darwin') {
    return join(userHome, 'Library', 'Application Support')
  }
  return env?.XDG_CONFIG_HOME || join(userHome, '.config')
}

export function resolveRepoDir({ repoDir, packagesRoot } = {}) {
  if (repoDir) {
    const abs = resolve(repoDir)
    if (existsSync(join(abs, 'plugins')) || existsSync(join(abs, 'packages'))) return abs
  }
  if (packagesRoot) {
    const candidate = resolve(packagesRoot, '..')
    if (existsSync(join(candidate, 'plugins')) || existsSync(join(candidate, 'packages'))) return candidate
  }
  if (existsSync(join(REPO_ROOT, 'plugins')) || existsSync(join(REPO_ROOT, 'packages'))) return REPO_ROOT
  return REPO_ROOT
}

function resolveBridgeScript({ repoDir, packagesRoot, bridgeScript } = {}) {
  if (bridgeScript) return resolve(bridgeScript)
  const root = resolveRepoDir({ repoDir, packagesRoot })
  const fromRepo = join(root, 'packages', 'dsh-agent-pack', 'bin', 'stdio-bridge.mjs')
  if (existsSync(fromRepo)) return fromRepo
  if (packagesRoot) {
    const fromPkg = join(resolve(packagesRoot), 'dsh-agent-pack', 'bin', 'stdio-bridge.mjs')
    if (existsSync(fromPkg)) return fromPkg
  }
  return BRIDGE_SCRIPT
}

export function resolveDaemonBin({ repoDir, packagesRoot } = {}) {
  const root = resolveRepoDir({ repoDir, packagesRoot })
  const fromRepo = join(root, 'packages', 'dsh-agent-pack', 'bin', 'daemon.mjs')
  if (existsSync(fromRepo)) return fromRepo
  if (packagesRoot) {
    const fromPkg = join(resolve(packagesRoot), 'dsh-agent-pack', 'bin', 'daemon.mjs')
    if (existsSync(fromPkg)) return fromPkg
  }
  return DAEMON_SCRIPT
}

/**
 * Prioritizes local / repository directory installation whenever a local path
 * or local workspace repo is available, unless `mode: 'portable'` is explicitly requested.
 */
export function resolveInstallMode(options = {}) {
  if (options.mode === 'portable') return 'portable'
  if (options.mode === 'local') return 'local'
  if (options.path) return 'local'
  const bridge = resolveBridgeScript(options)
  if (existsSync(bridge)) return 'local'
  return 'portable'
}

/**
 * Built-in host definitions (14 hosts):
 *  - Native plugin platforms (8): claude-code, codex, zcode, antigravity, dsh, magpie, orca, opencode
 *  - MCP connector hosts (6): workbuddy, claude-desktop, cursor, windsurf, gemini-cli, cline
 */
export function getHostDefinitions({
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
} = {}) {
  const home = resolve(userHome)
  const appData = resolveAppDataDir(home, platform, env)
  const xdgConfig = env?.XDG_CONFIG_HOME || join(home, '.config')
  const workbuddyHome = join(home, '.workbuddy')
  const magpieConfigDir = join(home, '.config', 'magpie')
  const opencodeConfigDir = join(xdgConfig, 'opencode')

  return [
    // ---- Native plugin platforms (8) ----
    {
      id: 'claude-code',
      name: 'Claude Code',
      kind: 'native-plugin',
      format: 'claude-native-plugin',
      uiMode: 'browser-workbench',
      restartRequired: false,
      configPath: join(home, '.claude', 'plugins', 'installed_plugins.json'),
      marketplacesPath: join(home, '.claude', 'plugins', 'known_marketplaces.json'),
      settingsPath: join(home, '.claude', 'settings.json'),
      cacheDir: join(home, '.claude', 'plugins', 'cache'),
      marketplacesDir: join(home, '.claude', 'plugins', 'marketplaces'),
      detectPaths: [join(home, '.claude', 'plugins'), join(home, '.claude.json'), join(home, '.claude')],
    },
    {
      id: 'codex',
      name: 'Codex CLI / Desktop',
      kind: 'native-plugin',
      format: 'codex-native-plugin',
      uiMode: 'mcp-apps',
      restartRequired: true,
      configPath: join(home, '.codex', 'config.toml'),
      pluginsDir: join(home, '.codex', 'plugins'),
      skillsDir: join(home, '.codex', 'skills'),
      detectPaths: [join(home, '.codex')],
    },
    {
      id: 'zcode',
      name: 'ZCode',
      kind: 'native-plugin',
      format: 'zcode-native-plugin',
      uiMode: 'mcp-apps',
      restartRequired: true,
      configPath: join(home, '.zcode', 'plugins', 'manifest.json'),
      mcpConfigPath: join(home, '.zcode', 'mcp.json'),
      pluginsDir: join(home, '.zcode', 'plugins'),
      skillsDir: join(home, '.zcode', 'skills'),
      detectPaths: [join(home, '.zcode')],
    },
    {
      id: 'antigravity',
      name: 'Antigravity (agy)',
      kind: 'native-plugin',
      format: 'antigravity-native-plugin',
      uiMode: 'mcp-apps',
      restartRequired: false,
      configPath: join(home, '.gemini', 'antigravity', 'mcp_config.json'),
      pluginsDir: join(home, '.gemini', 'antigravity', 'plugins'),
      skillsDir: join(home, '.gemini', 'antigravity', 'global_skills'),
      detectPaths: [join(home, '.gemini', 'antigravity')],
    },
    {
      id: 'dsh',
      name: 'DeepSeek Harness (DSH)',
      kind: 'native-plugin',
      format: 'dsh-native-plugin',
      uiMode: 'cordis-panel',
      restartRequired: true,
      configPath: join(home, '.dsh', 'cordis.patch.yml'),
      desktopProfileDir: join(home, '.dsh', 'profiles', 'desktop'),
      desktopProfilePkgPath: join(home, '.dsh', 'profiles', 'desktop', 'package.json'),
      desktopProfilePatchPath: join(home, '.dsh', 'profiles', 'desktop', 'cordis.patch.yml'),
      bundlesDir: join(home, '.dsh', 'local-bundles'),
      detectPaths: [join(home, '.dsh', 'profiles', 'desktop'), join(home, '.dsh', 'cordis.patch.yml'), join(home, '.dsh')],
    },
    {
      id: 'magpie',
      name: 'Magpie (Page & Tools)',
      kind: 'native-plugin',
      format: 'magpie-native-plugin',
      uiMode: 'magpie-page',
      restartRequired: false,
      configPath: join(magpieConfigDir, 'plugins.json'),
      libraryPath: join(magpieConfigDir, 'library.json'),
      pluginsDir: join(magpieConfigDir, 'dsh-plugins'),
      detectPaths: [magpieConfigDir],
    },
    {
      id: 'orca',
      name: 'Orca (Agent IDE)',
      kind: 'native-plugin',
      format: 'orca-native-plugin',
      uiMode: 'orca-panel',
      restartRequired: true,
      configPath: join(home, '.orca', 'plugins'),
      pluginsDir: join(home, '.orca', 'plugins'),
      detectPaths: [join(home, '.orca')],
    },
    {
      id: 'opencode',
      name: 'OpenCode (Native Plugin)',
      kind: 'native-plugin',
      format: 'opencode-native-plugin',
      uiMode: 'browser-workbench',
      restartRequired: true,
      configPath: join(opencodeConfigDir, 'opencode.json'),
      pluginsDir: join(opencodeConfigDir, 'plugins'),
      detectPaths: [opencodeConfigDir],
    },

    // ---- MCP connector hosts (6) ----
    {
      id: 'workbuddy',
      name: 'WorkBuddy (MCP)',
      kind: 'mcp-connector',
      format: 'json-workbuddy',
      uiMode: 'browser-workbench',
      restartRequired: true,
      configPath: join(workbuddyHome, 'mcp.json'),
      detectPaths: [workbuddyHome, join(appData, 'WorkBuddy')],
    },
    {
      id: 'claude-desktop',
      name: 'Claude Desktop (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      uiMode: 'browser-workbench',
      restartRequired: true,
      configPath: join(appData, 'Claude', 'claude_desktop_config.json'),
      detectPaths: [join(appData, 'Claude')],
    },
    {
      id: 'cursor',
      name: 'Cursor (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      uiMode: 'browser-workbench',
      restartRequired: false,
      configPath: join(home, '.cursor', 'mcp.json'),
      detectPaths: [join(home, '.cursor')],
    },
    {
      id: 'windsurf',
      name: 'Windsurf (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      uiMode: 'browser-workbench',
      restartRequired: false,
      configPath: join(home, '.codeium', 'windsurf', 'mcp_config.json'),
      detectPaths: [join(home, '.codeium', 'windsurf')],
    },
    {
      id: 'gemini-cli',
      name: 'Gemini CLI (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      uiMode: 'browser-workbench',
      restartRequired: false,
      configPath: join(home, '.gemini', 'settings.json'),
      detectPaths: [join(home, '.gemini', 'settings.json')],
    },
    {
      id: 'cline',
      name: 'Cline (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      uiMode: 'browser-workbench',
      restartRequired: false,
      configPath: join(appData, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
      detectPaths: [join(appData, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev')],
    },
  ]
}

export function buildServerSpec(options = {}) {
  const effectiveMode = resolveInstallMode(options)
  const bundleName = resolveTargetBundle(options)
  const cleanProfile = ['core', 'full', 'workbench-only'].includes(options.profile) ? options.profile : 'core'
  const singleId = bundleName === 'dsh-pack-all' ? null : bundleName.replace(/^dsh-/, '')
  const serverName = bundleName
  const bootstrap = options.bootstrap !== false
  const homeDir = options.homeDir

  if (effectiveMode === 'local') {
    const bridge = resolveBridgeScript(options)
    const args = [bridge, `--profile=${cleanProfile}`]
    if (singleId) args.push(`--plugins=${singleId}`)
    if (bootstrap && !singleId) args.push('--bootstrap')
    const env = {}
    if (homeDir) env.DSH_AGENT_PACK_HOME = resolve(homeDir)
    return {
      mode: effectiveMode,
      serverName,
      entry: {
        command: process.execPath,
        args,
        ...(Object.keys(env).length > 0 ? { env } : {}),
      },
    }
  }

  if (singleId && PLUGIN_PACKAGE_MAP[singleId]) {
    const args = ['-y', PLUGIN_PACKAGE_MAP[singleId], `--profile=${cleanProfile}`]
    const env = homeDir ? { DSH_AGENT_PACK_HOME: resolve(homeDir) } : undefined
    return {
      mode: effectiveMode,
      serverName,
      entry: {
        command: 'npx',
        args,
        ...(env ? { env } : {}),
      },
    }
  }

  const args = ['-y', '-p', '@hongmaple0820/dsh-agent-pack', 'dsh-agent-pack-mcp', `--profile=${cleanProfile}`]
  if (bootstrap) args.push('--bootstrap')
  const env = homeDir ? { DSH_AGENT_PACK_HOME: resolve(homeDir) } : undefined
  return {
    mode: effectiveMode,
    serverName,
    entry: {
      command: 'npx',
      args,
      ...(env ? { env } : {}),
    },
  }
}

/* ---------------------------------------------------------------- File, Hash & Safe Copy Helpers */

function writeTextAtomic(file, content) {
  mkdirSync(dirname(file), { recursive: true })
  const suffix = randomBytes(6).toString('hex')
  const tmp = `${file}.${process.pid}.${Date.now()}.${suffix}.tmp`
  try {
    writeFileSync(tmp, content, 'utf8')
    let lastErr = null
    const maxAttempts = process.platform === 'win32' ? 6 : 1
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        renameSync(tmp, file)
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

export function backupFileIfExists(file) {
  if (!isFileSafe(file)) return null
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = `${file}.dsh-backup.${stamp}`
  copyFileSync(file, backupPath)
  return backupPath
}

function createBackupTracker() {
  const entries = []
  const seen = new Set()
  return {
    capture(file) {
      if (!file) return null
      const abs = resolve(file)
      if (seen.has(abs)) {
        return entries.find((e) => e.path === abs)?.backupPath || null
      }
      seen.add(abs)
      const existedBefore = existsSync(abs)
      const backupPath = existedBefore ? backupFileIfExists(abs) : null
      entries.push({ path: abs, backupPath, existedBefore })
      return backupPath
    },
    record(file, backupPath, existedBefore) {
      if (!file) return
      const abs = resolve(file)
      if (seen.has(abs)) return
      seen.add(abs)
      entries.push({ path: abs, backupPath: backupPath || null, existedBefore: Boolean(existedBefore) })
    },
    list() {
      return entries
    },
    firstBackup() {
      return entries.find((e) => e.backupPath)?.backupPath || null
    },
  }
}

export function getHostOwnedConfigPaths(def, bundleName = 'dsh-pack-all') {
  if (!def) return []
  const candidates = []
  if (def.format === 'claude-native-plugin') {
    candidates.push(def.configPath, def.marketplacesPath, def.settingsPath)
  } else if (def.format === 'zcode-native-plugin') {
    candidates.push(def.configPath, def.mcpConfigPath)
  } else if (def.format === 'dsh-native-plugin') {
    candidates.push(def.configPath, def.desktopProfilePkgPath, def.desktopProfilePatchPath)
  } else if (def.format === 'magpie-native-plugin') {
    candidates.push(def.configPath, def.libraryPath)
  } else if (def.format === 'orca-native-plugin') {
    candidates.push(join(def.pluginsDir, bundleName, 'orca-plugin.json'))
  } else {
    candidates.push(def.configPath)
  }
  return [...new Set(candidates.filter(Boolean).map((p) => resolve(p)))]
}

export function resolveRollbackStoreDir({ userHome, homeDir } = {}) {
  if (homeDir) return join(resolve(homeDir), 'rollbacks')
  if (userHome && resolve(userHome) !== resolve(homedir())) {
    return join(resolve(userHome), '.dsh-agent-pack', 'rollbacks')
  }
  return join(resolve(homedir()), '.dsh-agent-pack', 'rollbacks')
}

export function listHostRollbackSnapshots(hostId, { userHome, homeDir } = {}) {
  const dir = resolveRollbackStoreDir({ userHome, homeDir })
  const file = join(dir, `${hostId}.json`)
  const doc = readJsonSafe(file)
  const list = Array.isArray(doc?.snapshots) ? doc.snapshots : []
  return list.map((snap) => ({
    ...snap,
    files: Array.isArray(snap.files)
      ? snap.files.map((f) => ({
        ...f,
        backupExists: Boolean(f.backupPath && existsSync(f.backupPath)),
      }))
      : [],
  }))
}

function recordHostRollbackSnapshot({
  def,
  bundleName,
  mode,
  action = 'connect',
  backups = [],
  installPath = null,
  installDirExistedBefore = false,
  userHome,
  homeDir,
}) {
  const dir = resolveRollbackStoreDir({ userHome, homeDir })
  const file = join(dir, `${def.id}.json`)
  const existing = readJsonSafe(file)
  const prev = Array.isArray(existing?.snapshots) ? existing.snapshots : []
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const snapshot = {
    id: `rb-${stamp}-${randomBytes(2).toString('hex')}`,
    createdAt: new Date().toISOString(),
    hostId: def.id,
    hostName: def.name,
    kind: def.kind,
    bundle: bundleName,
    mode,
    action,
    installPath: installPath ? resolve(installPath) : null,
    installDirExistedBefore: Boolean(installDirExistedBefore),
    files: backups,
  }
  const next = [snapshot, ...prev].slice(0, 10)
  writeJsonAtomic(file, {
    schemaVersion: 1,
    hostId: def.id,
    hostName: def.name,
    updatedAt: snapshot.createdAt,
    snapshots: next,
  })
  return snapshot
}

function readdirSyncSafe(dir) {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

function isDirSafe(p) {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

function isFileSafe(p) {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

export function sha256File(filePath) {
  if (!isFileSafe(filePath)) return null
  try {
    return createHash('sha256').update(readFileSync(filePath)).digest('hex')
  } catch {
    return null
  }
}

export function computeFilesSha256(baseDir, relPaths = []) {
  const out = {}
  for (const rel of relPaths) {
    const cleanRel = String(rel).replace(/\\/g, '/')
    const digest = sha256File(join(baseDir, cleanRel))
    if (digest) out[cleanRel] = digest
  }
  return out
}

export function readInstallReceipt(installDir) {
  if (!installDir) return null
  return readJsonSafe(join(installDir, INSTALL_RECEIPT_FILE))
}

function writeInstallReceipt(installDir, { platform, bundle, version, mode, sourceDir, driftFiles = [] }) {
  const filesSha256 = computeFilesSha256(installDir, driftFiles)
  const receipt = {
    schemaVersion: 1,
    platform,
    bundle,
    version,
    coreVersion: PACK_VERSION,
    mode,
    sourceDir: sourceDir || null,
    installedAt: new Date().toISOString(),
    filesSha256,
  }
  writeJsonAtomic(join(installDir, INSTALL_RECEIPT_FILE), receipt)
  return receipt
}

/**
 * In-place directory synchronization that avoids removing the root directory itself
 * (preventing Windows EBUSY when an Agent IDE holds a handle / CWD on the plugin folder).
 */
export function copyDirectoryInPlaceSafe(srcDir, dstDir, preserveNames = new Set([INSTALL_RECEIPT_FILE])) {
  mkdirSync(dstDir, { recursive: true })
  const srcItems = readdirSyncSafe(srcDir)
  const srcSet = new Set(srcItems)

  for (const existing of readdirSyncSafe(dstDir)) {
    if (srcSet.has(existing) || preserveNames.has(existing)) continue
    try {
      rmSync(join(dstDir, existing), { recursive: true, force: true })
    } catch {
      /* ignore Windows handle lock on non-critical stale entry */
    }
  }

  for (const item of srcItems) {
    const sPath = join(srcDir, item)
    const dPath = join(dstDir, item)
    if (isDirSafe(sPath)) {
      copyDirectoryInPlaceSafe(sPath, dPath, new Set())
    } else if (isFileSafe(sPath)) {
      mkdirSync(dirname(dPath), { recursive: true })
      copyFileSync(sPath, dPath)
    }
  }
}

function copyPluginBundleTree(src, dest) {
  mkdirSync(dest, { recursive: true })
  const allowedTop = new Set([
    'plugin.json', '.mcp.json', 'mcp_config.json', 'README.md',
    '.claude-plugin', '.codex-plugin', '.antigravity-plugin', '.zcode-plugin', 'rules', 'skills',
    INSTALL_RECEIPT_FILE, 'dsh-install.json',
  ])
  for (const existing of readdirSyncSafe(dest)) {
    if (!allowedTop.has(existing)) {
      try { rmSync(join(dest, existing), { recursive: true, force: true }) } catch { /* ignore */ }
    }
  }
  for (const name of ['plugin.json', '.mcp.json', 'mcp_config.json', 'README.md']) {
    const s = join(src, name)
    if (isFileSafe(s)) copyFileSync(s, join(dest, name))
  }
  for (const sub of ['.claude-plugin', '.codex-plugin', '.antigravity-plugin', '.zcode-plugin', 'rules', 'skills']) {
    const sDir = join(src, sub)
    if (isDirSafe(sDir)) copyDirectoryInPlaceSafe(sDir, join(dest, sub), new Set())
  }
}

function writeEffectiveBundleMcpConfigs(destDir, bundleName, entry) {
  writeJsonAtomic(join(destDir, '.mcp.json'), {
    mcpServers: { [bundleName]: entry },
  })
  writeJsonAtomic(join(destDir, 'mcp_config.json'), {
    $schema: 'https://antigravity.google/schemas/mcp_config.json',
    mcpServers: { [bundleName]: entry },
  })
}

function readBundleVersion(bundleDir, bundleName) {
  for (const rel of ['plugin.json', '.claude-plugin/plugin.json', 'package.json']) {
    const data = readJsonSafe(join(bundleDir, rel))
    if (typeof data?.version === 'string' && data.version.trim()) return data.version.trim()
  }
  if (bundleName === 'dsh-remote') return '2.10.0'
  if (bundleName === 'dsh-aihot') return '2.3.0'
  if (bundleName === 'dsh-wxmp') return '1.1.1'
  if (bundleName === 'dsh-cicd') return '3.1.1'
  return PACK_VERSION
}

export function ensureSourcePluginBundle(bundleName, options = {}) {
  const root = resolveRepoDir(options)
  let srcDir
  if (options.path) {
    const custom = resolve(options.path)
    if (!existsSync(custom)) {
      throw new Error(`Local plugin path does not exist: ${custom}`)
    }
    if (existsSync(join(custom, 'plugins', bundleName, 'plugin.json'))) {
      srcDir = join(custom, 'plugins', bundleName)
    } else if (existsSync(join(custom, 'plugin.json'))) {
      srcDir = custom
    } else {
      srcDir = join(root, 'plugins', bundleName)
    }
  } else {
    srcDir = join(root, 'plugins', bundleName)
  }

  if (!existsSync(join(srcDir, 'plugin.json'))) {
    exportRepoMarketplace({
      repoDir: root,
      mode: 'portable',
      homeDir: options.homeDir,
    })
    srcDir = join(root, 'plugins', bundleName)
  }
  if (!existsSync(join(srcDir, 'plugin.json'))) {
    throw new Error(`Native plugin bundle "${bundleName}" not found at ${srcDir}`)
  }
  const pkgJson = readJsonSafe(join(srcDir, 'plugin.json')) || {}
  return {
    bundleName,
    srcDir,
    version: readBundleVersion(srcDir, bundleName),
    description: pkgJson.description || '',
    repoRoot: root,
    packagesRoot: resolve(options.packagesRoot || join(root, 'packages') || WORKSPACE_PACKAGES_DIR),
  }
}

/* ---------------------------------------------------------------- Codex TOML Helpers */

function tomlString(value) {
  return JSON.stringify(String(value))
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function renderCodexTomlSection(serverName, entry) {
  const safeKey = /^[A-Za-z0-9_-]+$/.test(serverName) ? serverName : tomlString(serverName)
  const lines = [
    `[mcp_servers.${safeKey}]`,
    `command = ${tomlString(entry.command)}`,
    `args = [${(entry.args || []).map(tomlString).join(', ')}]`,
  ]
  if (entry.env && Object.keys(entry.env).length > 0) {
    lines.push('')
    lines.push(`[mcp_servers.${safeKey}.env]`)
    for (const [k, v] of Object.entries(entry.env)) {
      const envKey = /^[A-Za-z0-9_-]+$/.test(k) ? k : tomlString(k)
      lines.push(`${envKey} = ${tomlString(v)}`)
    }
  }
  return lines.join('\n')
}

function hasCodexServer(rawToml, serverName) {
  const safeKey = /^[A-Za-z0-9_-]+$/.test(serverName) ? serverName : tomlString(serverName)
  const re = new RegExp(`^\\s*\\[mcp_servers\\.${escapeRegExp(safeKey)}\\]\\s*$`, 'm')
  return re.test(rawToml)
}

function removeCodexServer(rawToml, serverName) {
  const safeKey = /^[A-Za-z0-9_-]+$/.test(serverName) ? serverName : tomlString(serverName)
  const headerMain = `[mcp_servers.${safeKey}]`
  const headerPrefix = `[mcp_servers.${safeKey}.`
  const lines = rawToml.split(/\r?\n/)
  const out = []
  let skipping = false
  let removed = false

  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      if (trimmed === headerMain || trimmed.startsWith(headerPrefix)) {
        skipping = true
        removed = true
        continue
      }
      skipping = false
    }
    if (!skipping) out.push(line)
  }

  const cleaned = out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return { content: cleaned ? `${cleaned}\n` : '', removed }
}

function upsertCodexServer(rawToml, serverName, entry) {
  const { content: stripped } = removeCodexServer(rawToml || '', serverName)
  const section = renderCodexTomlSection(serverName, entry)
  return stripped.trim() ? `${stripped.trim()}\n\n${section}\n` : `${section}\n`
}

/* ---------------------------------------------------------------- DSH Cordis Patch & Desktop Profile Helpers */

function parseDshManagedBlock(raw) {
  const text = String(raw || '')
  const startIdx = text.indexOf(DSH_MANAGED_START)
  const endIdx = text.indexOf(DSH_MANAGED_END)
  if (startIdx < 0 || endIdx < startIdx) {
    return { before: text.replace(/\s+$/, ''), entries: [], after: '' }
  }
  const before = text.slice(0, startIdx).replace(/\s+$/, '')
  const inner = text.slice(startIdx + DSH_MANAGED_START.length, endIdx)
  const after = text.slice(endIdx + DSH_MANAGED_END.length).replace(/^\s+/, '')
  const entries = []
  const re = /- id:\s*([^\r\n]+)\r?\n\s+name:\s*([^\r\n]+)/g
  let m
  while ((m = re.exec(inner)) !== null) {
    entries.push({
      id: m[1].trim().replace(/^['"]|['"]$/g, ''),
      name: m[2].trim().replace(/^['"]|['"]$/g, ''),
    })
  }
  return { before, entries, after }
}

function buildDshPatchContent({ before, entries, after }) {
  const parts = []
  if (before) parts.push(before)
  if (entries.length > 0) {
    const body = entries.map((e) => `    - id: ${e.id}\n      name: '${e.name.replace(/'/g, "''")}'`).join('\n')
    parts.push(`${DSH_MANAGED_START}\n- insert:\n${body}\n${DSH_MANAGED_END}`)
  }
  if (after) parts.push(after)
  return parts.length > 0 ? `${parts.join('\n\n')}\n` : ''
}

function toPosixPath(p) {
  return String(p || '').replace(/\\/g, '/')
}

function readLocalPackageVersion(pkgDir, fallbackVersion) {
  const pkg = readJsonSafe(join(pkgDir, 'package.json'))
  if (typeof pkg?.version === 'string' && pkg.version.trim()) return pkg.version.trim()
  return fallbackVersion || '1.0.0'
}

/**
 * Aligns DSH installation with real DSH desktop profile (`~/.dsh/profiles/desktop/package.json`):
 * safely patches `dependencies` + `dsh.profile.bundles` without touching any unrelated bundles.
 */
function patchDshDesktopProfile(def, action, resolvedTargets, dryRun) {
  const profileDir = def.desktopProfileDir
  const pkgPath = def.desktopProfilePkgPath
  if (!profileDir || !pkgPath) return { patched: false, backupPath: null }
  if (!existsSync(profileDir) && action === 'disconnect') return { patched: false, backupPath: null }
  if (!existsSync(pkgPath) && action === 'disconnect') return { patched: false, backupPath: null }
  // Only auto-create desktop profile if `.dsh/profiles/desktop` exists (or when installing into an existing desktop profile)
  if (!existsSync(profileDir) && !existsSync(pkgPath)) {
    return { patched: false, backupPath: null }
  }

  const existing = readJsonSafe(pkgPath)
  const root = (existing && typeof existing === 'object' && !Array.isArray(existing))
    ? existing
    : { name: 'dsh-profile-desktop', private: true, dependencies: {}, dsh: { profile: { bundles: [] } } }
  if (!root.dependencies || typeof root.dependencies !== 'object' || Array.isArray(root.dependencies)) {
    root.dependencies = {}
  }
  if (!root.dsh || typeof root.dsh !== 'object' || Array.isArray(root.dsh)) {
    root.dsh = {}
  }
  if (!root.dsh.profile || typeof root.dsh.profile !== 'object' || Array.isArray(root.dsh.profile)) {
    root.dsh.profile = {}
  }
  const bundles = Array.isArray(root.dsh.profile.bundles) ? [...root.dsh.profile.bundles] : []
  let changed = false

  if (action === 'connect') {
    for (const item of resolvedTargets) {
      const prevDep = root.dependencies[item.packageName]
      if (prevDep !== item.dependencySpec) {
        root.dependencies[item.packageName] = item.dependencySpec
        changed = true
      }
      if (!bundles.includes(item.packageName)) {
        bundles.push(item.packageName)
        changed = true
      }
    }
    root.dsh.profile.bundles = bundles
  } else {
    const removePkgNames = new Set(resolvedTargets.map((t) => t.packageName))
    for (const pkgName of removePkgNames) {
      if (Object.prototype.hasOwnProperty.call(root.dependencies, pkgName)) {
        delete root.dependencies[pkgName]
        changed = true
      }
    }
    const nextBundles = bundles.filter((b) => !removePkgNames.has(b))
    if (nextBundles.length !== bundles.length) {
      root.dsh.profile.bundles = nextBundles
      changed = true
    }
  }

  let backupPath = null
  if (changed && !dryRun) {
    backupPath = backupFileIfExists(pkgPath)
    writeJsonAtomic(pkgPath, root)
  }
  return { patched: changed, backupPath, pkgPath }
}

/* ---------------------------------------------------------------- Skills Sync Helpers */

function listBundleSkills(bundleDir) {
  const skillsRoot = join(bundleDir, 'skills')
  if (!isDirSafe(skillsRoot)) return []
  return readdirSyncSafe(skillsRoot).filter((name) => isDirSafe(join(skillsRoot, name)))
}

function syncSkillsIntoDir(srcBundleDir, targetSkillsDir, dryRun) {
  const synced = []
  for (const skillName of listBundleSkills(srcBundleDir)) {
    const fromSkill = join(srcBundleDir, 'skills', skillName)
    const toSkill = join(targetSkillsDir, skillName)
    if (!dryRun) {
      copyDirectoryInPlaceSafe(fromSkill, toSkill, new Set())
    }
    synced.push(toSkill)
  }
  return synced
}

function removeUnusedSkillsForBundle(srcBundleDir, pluginsDir, targetSkillsDir, removedBundleName, dryRun) {
  if (!targetSkillsDir || !existsSync(targetSkillsDir)) return
  const stillNeeded = new Set()
  if (pluginsDir && existsSync(pluginsDir)) {
    for (const other of readdirSyncSafe(pluginsDir)) {
      if (other === removedBundleName || !VALID_BUNDLE_NAMES.has(other)) continue
      for (const s of listBundleSkills(join(pluginsDir, other))) {
        stillNeeded.add(s)
      }
    }
  }
  for (const skillName of listBundleSkills(srcBundleDir)) {
    if (stillNeeded.has(skillName)) continue
    const toSkill = join(targetSkillsDir, skillName)
    if (!dryRun && existsSync(toSkill)) {
      rmSync(toSkill, { recursive: true, force: true })
    }
  }
}

/* ---------------------------------------------------------------- Native Plugin Installers */

function installClaudeNativePlugin(def, bundleInfo, entry, effectiveMode, dryRun) {
  const pluginKey = `${bundleInfo.bundleName}@dsh-plugin-pack`
  const installPath = join(def.cacheDir, 'dsh-plugin-pack', bundleInfo.bundleName, bundleInfo.version)
  const marketplacePath = join(def.marketplacesDir, 'dsh-plugin-pack')
  const knownPath = def.marketplacesPath
  const settingsPath = def.settingsPath
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(installPath)

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, installPath)
    writeEffectiveBundleMcpConfigs(installPath, bundleInfo.bundleName, entry)
    receipt = writeInstallReceipt(installPath, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles: ['.claude-plugin/plugin.json', 'plugin.json', '.mcp.json'],
    })

    mkdirSync(join(marketplacePath, '.claude-plugin'), { recursive: true })
    const rootMkt = join(bundleInfo.repoRoot, '.claude-plugin', 'marketplace.json')
    if (isFileSafe(rootMkt)) {
      copyFileSync(rootMkt, join(marketplacePath, '.claude-plugin', 'marketplace.json'))
    }
    const mktBundleDir = join(marketplacePath, 'plugins', bundleInfo.bundleName)
    copyPluginBundleTree(bundleInfo.srcDir, mktBundleDir)
    writeEffectiveBundleMcpConfigs(mktBundleDir, bundleInfo.bundleName, entry)

    const knownExisting = readJsonSafe(knownPath)
    const knownDoc = (knownExisting && typeof knownExisting === 'object' && !Array.isArray(knownExisting))
      ? knownExisting
      : {}
    knownDoc['dsh-plugin-pack'] = {
      source: { source: 'directory', path: bundleInfo.repoRoot },
      installLocation: marketplacePath,
      lastUpdated: new Date().toISOString(),
    }
    const bKnown = tracker.capture(knownPath)
    if (bKnown) backupPath = bKnown
    writeJsonAtomic(knownPath, knownDoc)

    const instExisting = readJsonSafe(def.configPath)
    const instDoc = (instExisting && typeof instExisting === 'object' && !Array.isArray(instExisting))
      ? instExisting
      : { version: 2, plugins: {} }
    if (!instDoc.plugins || typeof instDoc.plugins !== 'object' || Array.isArray(instDoc.plugins)) {
      instDoc.plugins = {}
    }
    const nowIso = new Date().toISOString()
    const prevList = Array.isArray(instDoc.plugins[pluginKey])
      ? instDoc.plugins[pluginKey].filter((item) => item?.scope !== 'user')
      : []
    prevList.unshift({
      scope: 'user',
      installPath,
      version: bundleInfo.version,
      installedAt: nowIso,
      lastUpdated: nowIso,
      source: effectiveMode === 'local' ? bundleInfo.srcDir : 'dsh-plugin-pack',
    })
    instDoc.plugins[pluginKey] = prevList
    const bInst = tracker.capture(def.configPath)
    if (bInst) backupPath = bInst
    writeJsonAtomic(def.configPath, instDoc)

    if (settingsPath) {
      const settingsExisting = readJsonSafe(settingsPath)
      const settingsDoc = (settingsExisting && typeof settingsExisting === 'object' && !Array.isArray(settingsExisting))
        ? settingsExisting
        : {}
      if (!settingsDoc.enabledPlugins || typeof settingsDoc.enabledPlugins !== 'object' || Array.isArray(settingsDoc.enabledPlugins)) {
        settingsDoc.enabledPlugins = {}
      }
      settingsDoc.enabledPlugins[pluginKey] = true
      tracker.capture(settingsPath)
      writeJsonAtomic(settingsPath, settingsDoc)
    }
  }

  return { installPath, pluginKey, backupPath, backups: tracker.list(), installDirExistedBefore, receipt }
}

function uninstallClaudeNativePlugin(def, bundleName, dryRun) {
  const pluginKey = `${bundleName}@dsh-plugin-pack`
  const cacheBase = join(def.cacheDir, 'dsh-plugin-pack', bundleName)
  const instDoc = readJsonSafe(def.configPath)
  let removed = existsSync(cacheBase)
  let backupPath = null

  if (instDoc?.plugins && Object.prototype.hasOwnProperty.call(instDoc.plugins, pluginKey)) {
    removed = true
    delete instDoc.plugins[pluginKey]
    if (!dryRun) {
      backupPath = backupFileIfExists(def.configPath)
      writeJsonAtomic(def.configPath, instDoc)
    }
  }
  if (!dryRun && existsSync(cacheBase)) {
    rmSync(cacheBase, { recursive: true, force: true })
  }
  if (def.settingsPath && existsSync(def.settingsPath)) {
    const settingsDoc = readJsonSafe(def.settingsPath)
    if (settingsDoc?.enabledPlugins && Object.prototype.hasOwnProperty.call(settingsDoc.enabledPlugins, pluginKey)) {
      removed = true
      delete settingsDoc.enabledPlugins[pluginKey]
      if (!dryRun) {
        backupFileIfExists(def.settingsPath)
        writeJsonAtomic(def.settingsPath, settingsDoc)
      }
    }
  }
  return { removed, backupPath }
}

function installCodexNativePlugin(def, bundleInfo, entry, effectiveMode, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(destDir)

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, destDir)
    writeEffectiveBundleMcpConfigs(destDir, bundleInfo.bundleName, entry)
    syncSkillsIntoDir(bundleInfo.srcDir, def.skillsDir, false)
    receipt = writeInstallReceipt(destDir, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles: ['.codex-plugin/plugin.json', 'plugin.json', '.mcp.json'],
    })

    const existingToml = existsSync(def.configPath) ? readFileSync(def.configPath, 'utf8') : ''
    const nextToml = upsertCodexServer(existingToml, bundleInfo.bundleName, entry)
    backupPath = tracker.capture(def.configPath)
    writeTextAtomic(def.configPath, nextToml)
  }
  return { installPath: destDir, backupPath, backups: tracker.list(), installDirExistedBefore, receipt }
}

function uninstallCodexNativePlugin(def, bundleInfo, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let removed = existsSync(destDir)
  let backupPath = null

  if (!dryRun) {
    if (existsSync(destDir)) {
      rmSync(destDir, { recursive: true, force: true })
      removed = true
    }
    removeUnusedSkillsForBundle(bundleInfo.srcDir, def.pluginsDir, def.skillsDir, bundleInfo.bundleName, false)
    if (existsSync(def.configPath)) {
      const raw = readFileSync(def.configPath, 'utf8')
      const res = removeCodexServer(raw, bundleInfo.bundleName)
      if (res.removed) {
        removed = true
        backupPath = backupFileIfExists(def.configPath)
        writeTextAtomic(def.configPath, res.content)
      }
    }
  }
  return { removed, backupPath }
}

function installZcodeNativePlugin(def, bundleInfo, entry, effectiveMode, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(destDir)

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, destDir)
    writeEffectiveBundleMcpConfigs(destDir, bundleInfo.bundleName, entry)
    syncSkillsIntoDir(bundleInfo.srcDir, def.skillsDir, false)
    receipt = writeInstallReceipt(destDir, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles: ['.zcode-plugin/plugin.json', 'plugin.json', '.mcp.json'],
    })

    const existingMan = readJsonSafe(def.configPath)
    const man = (existingMan && typeof existingMan === 'object' && !Array.isArray(existingMan))
      ? existingMan
      : { marketplace: 'dsh-plugin-pack', installed: [] }
    const list = Array.isArray(man.installed) ? man.installed.filter((x) => x?.name !== bundleInfo.bundleName) : []
    list.push({
      name: bundleInfo.bundleName,
      version: bundleInfo.version,
      path: destDir,
      sourcePath: bundleInfo.srcDir,
      enabled: true,
      installedAt: new Date().toISOString(),
    })
    man.installed = list
    backupPath = tracker.capture(def.configPath)
    writeJsonAtomic(def.configPath, man)

    const mcpExisting = readJsonSafe(def.mcpConfigPath)
    const mcpDoc = (mcpExisting && typeof mcpExisting === 'object' && !Array.isArray(mcpExisting)) ? mcpExisting : {}
    if (!mcpDoc.mcpServers || typeof mcpDoc.mcpServers !== 'object' || Array.isArray(mcpDoc.mcpServers)) {
      mcpDoc.mcpServers = {}
    }
    mcpDoc.mcpServers[bundleInfo.bundleName] = entry
    const bMcp = tracker.capture(def.mcpConfigPath)
    if (!backupPath && bMcp) backupPath = bMcp
    writeJsonAtomic(def.mcpConfigPath, mcpDoc)
  }

  return { installPath: destDir, backupPath, backups: tracker.list(), installDirExistedBefore, receipt }
}

function uninstallZcodeNativePlugin(def, bundleInfo, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let removed = existsSync(destDir)
  let backupPath = null

  if (!dryRun) {
    if (existsSync(destDir)) {
      rmSync(destDir, { recursive: true, force: true })
      removed = true
    }
    removeUnusedSkillsForBundle(bundleInfo.srcDir, def.pluginsDir, def.skillsDir, bundleInfo.bundleName, false)
    const man = readJsonSafe(def.configPath)
    if (man && Array.isArray(man.installed)) {
      const nextList = man.installed.filter((x) => x?.name !== bundleInfo.bundleName)
      if (nextList.length !== man.installed.length) {
        removed = true
        man.installed = nextList
        backupPath = backupFileIfExists(def.configPath)
        writeJsonAtomic(def.configPath, man)
      }
    }
    const mcpDoc = readJsonSafe(def.mcpConfigPath)
    if (mcpDoc?.mcpServers && Object.prototype.hasOwnProperty.call(mcpDoc.mcpServers, bundleInfo.bundleName)) {
      removed = true
      delete mcpDoc.mcpServers[bundleInfo.bundleName]
      backupFileIfExists(def.mcpConfigPath)
      writeJsonAtomic(def.mcpConfigPath, mcpDoc)
    }
  }
  return { removed, backupPath }
}

function installAntigravityNativePlugin(def, bundleInfo, entry, effectiveMode, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(destDir)

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, destDir)
    writeEffectiveBundleMcpConfigs(destDir, bundleInfo.bundleName, entry)
    syncSkillsIntoDir(bundleInfo.srcDir, def.skillsDir, false)
    receipt = writeInstallReceipt(destDir, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles: ['.antigravity-plugin/plugin.json', 'plugin.json', 'mcp_config.json'],
    })

    const existingMcp = readJsonSafe(def.configPath)
    const mcpDoc = (existingMcp && typeof existingMcp === 'object' && !Array.isArray(existingMcp)) ? existingMcp : {}
    if (!mcpDoc.mcpServers || typeof mcpDoc.mcpServers !== 'object' || Array.isArray(mcpDoc.mcpServers)) {
      mcpDoc.mcpServers = {}
    }
    mcpDoc.mcpServers[bundleInfo.bundleName] = entry
    backupPath = tracker.capture(def.configPath)
    writeJsonAtomic(def.configPath, mcpDoc)
  }

  return { installPath: destDir, backupPath, backups: tracker.list(), installDirExistedBefore, receipt }
}

function uninstallAntigravityNativePlugin(def, bundleInfo, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let removed = existsSync(destDir)
  let backupPath = null

  if (!dryRun) {
    if (existsSync(destDir)) {
      rmSync(destDir, { recursive: true, force: true })
      removed = true
    }
    removeUnusedSkillsForBundle(bundleInfo.srcDir, def.pluginsDir, def.skillsDir, bundleInfo.bundleName, false)
    const mcpDoc = readJsonSafe(def.configPath)
    if (mcpDoc?.mcpServers && Object.prototype.hasOwnProperty.call(mcpDoc.mcpServers, bundleInfo.bundleName)) {
      removed = true
      delete mcpDoc.mcpServers[bundleInfo.bundleName]
      backupFileIfExists(def.configPath)
      writeJsonAtomic(def.configPath, mcpDoc)
    }
  }
  return { removed, backupPath }
}

function installDshNativePlugin(def, bundleInfo, effectiveMode, options, dryRun) {
  const targets = DSH_BUNDLE_TARGETS[bundleInfo.bundleName] || []
  const localBundleDir = join(def.bundlesDir, bundleInfo.bundleName)
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(localBundleDir)

  const resolvedEntries = targets.map((t) => {
    let targetName = t.packageName
    const localPkgDir = options.path && targets.length === 1 && existsSync(join(resolve(options.path), 'index.js'))
      ? resolve(options.path)
      : join(bundleInfo.packagesRoot, t.packageSlug)
    const hasLocalPkg = existsSync(join(localPkgDir, 'index.js'))
    const pkgVer = hasLocalPkg ? readLocalPackageVersion(localPkgDir, t.fallbackVersion) : t.fallbackVersion
    if (effectiveMode === 'local' && hasLocalPkg) {
      targetName = toPosixPath(localPkgDir)
    }
    const dependencySpec = effectiveMode === 'local' && hasLocalPkg
      ? `file:${toPosixPath(localPkgDir)}`
      : pkgVer
    return {
      id: t.id,
      name: targetName,
      packageName: t.packageName,
      dependencySpec,
    }
  })

  let desktopProfileResult = { patched: false, backupPath: null }
  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, localBundleDir)
    writeJsonAtomic(join(localBundleDir, 'dsh-install.json'), {
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      plugins: resolvedEntries.map(({ id, name, packageName, dependencySpec }) => ({ id, name, packageName, dependencySpec })),
      installedAt: new Date().toISOString(),
    })
    receipt = writeInstallReceipt(localBundleDir, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles: ['plugin.json', 'dsh-install.json'],
    })

    // 1. Update ~/.dsh/cordis.patch.yml
    const existingRaw = existsSync(def.configPath) ? readFileSync(def.configPath, 'utf8') : ''
    const parsed = parseDshManagedBlock(existingRaw)
    const byId = new Map(parsed.entries.map((e) => [e.id, e]))
    for (const item of resolvedEntries) {
      byId.set(item.id, { id: item.id, name: item.name })
    }
    const nextPatch = buildDshPatchContent({
      before: parsed.before,
      entries: [...byId.values()],
      after: parsed.after,
    })
    backupPath = tracker.capture(def.configPath)
    writeTextAtomic(def.configPath, nextPatch)

    // 2. Align with real DSH desktop profile (~/.dsh/profiles/desktop/package.json + cordis.patch.yml) if present
    const desktopPkgExistedBefore = Boolean(def.desktopProfilePkgPath && existsSync(def.desktopProfilePkgPath))
    desktopProfileResult = patchDshDesktopProfile(def, 'connect', resolvedEntries, false)
    if (desktopProfileResult.patched && desktopProfileResult.pkgPath) {
      tracker.record(desktopProfileResult.pkgPath, desktopProfileResult.backupPath, desktopPkgExistedBefore)
      if (!backupPath && desktopProfileResult.backupPath) backupPath = desktopProfileResult.backupPath
    }
    if (def.desktopProfileDir && existsSync(def.desktopProfileDir) && def.desktopProfilePatchPath) {
      const desktopRaw = existsSync(def.desktopProfilePatchPath) ? readFileSync(def.desktopProfilePatchPath, 'utf8') : ''
      const dParsed = parseDshManagedBlock(desktopRaw)
      const dById = new Map(dParsed.entries.map((e) => [e.id, e]))
      for (const item of resolvedEntries) {
        dById.set(item.id, { id: item.id, name: item.packageName })
      }
      const nextDesktopPatch = buildDshPatchContent({
        before: dParsed.before,
        entries: [...dById.values()],
        after: dParsed.after,
      })
      tracker.capture(def.desktopProfilePatchPath)
      writeTextAtomic(def.desktopProfilePatchPath, nextDesktopPatch)
    }
  }

  return {
    installPath: localBundleDir,
    backupPath,
    backups: tracker.list(),
    installDirExistedBefore,
    desktopProfilePatched: desktopProfileResult.patched,
    desktopProfilePkgPath: def.desktopProfilePkgPath,
    plugins: resolvedEntries.map(({ id, name, packageName, dependencySpec }) => ({ id, name, packageName, dependencySpec })),
    receipt,
  }
}

function uninstallDshNativePlugin(def, bundleName, dryRun) {
  const targets = DSH_BUNDLE_TARGETS[bundleName] || []
  const localBundleDir = join(def.bundlesDir, bundleName)
  const removeIds = new Set(targets.map((t) => t.id))
  let removed = existsSync(localBundleDir)
  let backupPath = null

  const retainedIds = new Set()
  if (existsSync(def.bundlesDir)) {
    for (const other of readdirSyncSafe(def.bundlesDir)) {
      if (other === bundleName || !VALID_BUNDLE_NAMES.has(other)) continue
      if (!existsSync(join(def.bundlesDir, other, 'plugin.json'))) continue
      for (const t of DSH_BUNDLE_TARGETS[other] || []) {
        retainedIds.add(t.id)
      }
    }
  }

  const targetsToActuallyRemove = targets.filter((t) => !retainedIds.has(t.id))

  if (!dryRun) {
    if (existsSync(localBundleDir)) {
      rmSync(localBundleDir, { recursive: true, force: true })
      removed = true
    }
    if (existsSync(def.configPath)) {
      const raw = readFileSync(def.configPath, 'utf8')
      const parsed = parseDshManagedBlock(raw)
      const remaining = parsed.entries.filter((e) => !removeIds.has(e.id) || retainedIds.has(e.id))
      if (remaining.length !== parsed.entries.length) {
        removed = true
        backupPath = backupFileIfExists(def.configPath)
        const nextText = buildDshPatchContent({
          before: parsed.before,
          entries: remaining,
          after: parsed.after,
        })
        writeTextAtomic(def.configPath, nextText)
      }
    }
    if (targetsToActuallyRemove.length > 0) {
      const dpRes = patchDshDesktopProfile(def, 'disconnect', targetsToActuallyRemove, false)
      if (dpRes.patched) removed = true
      if (def.desktopProfilePatchPath && existsSync(def.desktopProfilePatchPath)) {
        const dRaw = readFileSync(def.desktopProfilePatchPath, 'utf8')
        const dParsed = parseDshManagedBlock(dRaw)
        const dRemaining = dParsed.entries.filter((e) => !removeIds.has(e.id) || retainedIds.has(e.id))
        if (dRemaining.length !== dParsed.entries.length) {
          removed = true
          backupFileIfExists(def.desktopProfilePatchPath)
          writeTextAtomic(
            def.desktopProfilePatchPath,
            buildDshPatchContent({ before: dParsed.before, entries: dRemaining, after: dParsed.after }),
          )
        }
      }
    }
  }
  return { removed, backupPath }
}

/* ---------------------------------------------------------------- Stage 2: Magpie / Orca / OpenCode Native Installers */

function isMatchingMagpiePluginEntry(entry, destDir, bundleName, pkgName) {
  if (!entry || typeof entry !== 'object') return false
  const rawSpec = typeof entry.spec === 'string' ? entry.spec.trim() : ''
  if (!rawSpec) return false
  const norm = rawSpec.replace(/\\/g, '/').toLowerCase()
  const destNorm = resolve(destDir).replace(/\\/g, '/').toLowerCase()
  const pkgNorm = String(pkgName || '').toLowerCase()
  return (
    norm === destNorm ||
    (pkgNorm && (norm === pkgNorm || norm.startsWith(`${pkgNorm}@`))) ||
    norm.endsWith(`/dsh-plugins/${bundleName}`)
  )
}

function installMagpieNativePlugin(def, bundleInfo, entry, effectiveMode, options, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  const daemonBin = resolveDaemonBin(options)
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(destDir)

  if (!dryRun) {
    mkdirSync(destDir, { recursive: true })
    const skillsSrc = join(bundleInfo.srcDir, 'skills')
    if (isDirSafe(skillsSrc)) {
      copyDirectoryInPlaceSafe(skillsSrc, join(destDir, 'skills'), new Set())
    }
    const { pkgName, driftFiles } = writeMagpiePlatformBundle({
      destDir,
      bundleName: bundleInfo.bundleName,
      version: bundleInfo.version,
      daemonBin: effectiveMode === 'local' ? daemonBin : '',
      homeDir: options.homeDir || '',
      entry,
    })
    receipt = writeInstallReceipt(destDir, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles,
    })

    // 1. Patch ~/.config/magpie/plugins.json
    const existingPluginsDoc = readJsonSafe(def.configPath)
    const pluginsDoc = (existingPluginsDoc && typeof existingPluginsDoc === 'object' && !Array.isArray(existingPluginsDoc))
      ? existingPluginsDoc
      : {}
    const existingList = Array.isArray(pluginsDoc.plugins) ? pluginsDoc.plugins : []
    const filtered = existingList.filter((item) => !isMatchingMagpiePluginEntry(item, destDir, bundleInfo.bundleName, pkgName))
    const specValue = effectiveMode === 'local' ? destDir : `${pkgName}@latest`
    filtered.push({ spec: specValue })
    pluginsDoc.plugins = filtered
    backupPath = tracker.capture(def.configPath)
    writeJsonAtomic(def.configPath, pluginsDoc)

    // 2. Patch ~/.config/magpie/library.json (MCP entry sharing the same local daemon)
    const existingLib = readJsonSafe(def.libraryPath)
    const libDoc = (existingLib && typeof existingLib === 'object' && !Array.isArray(existingLib)) ? existingLib : {}
    const existingMcp = Array.isArray(libDoc.mcp) ? libDoc.mcp : []
    const nextMcp = existingMcp.filter((item) => item && item.name !== bundleInfo.bundleName)
    nextMcp.push({
      name: bundleInfo.bundleName,
      transport: 'stdio',
      command: entry.command,
      args: entry.args || [],
      ...(entry.env && Object.keys(entry.env).length > 0 ? { env: entry.env } : {}),
      agents: [],
    })
    libDoc.mcp = nextMcp
    const bLib = tracker.capture(def.libraryPath)
    if (!backupPath && bLib) backupPath = bLib
    writeJsonAtomic(def.libraryPath, libDoc)
  }

  return { installPath: destDir, backupPath, backups: tracker.list(), installDirExistedBefore, receipt }
}

function uninstallMagpieNativePlugin(def, bundleName, dryRun) {
  const destDir = join(def.pluginsDir, bundleName)
  const pkgName = bundleName === 'dsh-pack-all' ? '@hongmaple0820/magpie-dsh-pack' : `@hongmaple0820/magpie-${bundleName}`
  let removed = existsSync(destDir)
  let backupPath = null

  if (!dryRun) {
    if (existsSync(destDir)) {
      rmSync(destDir, { recursive: true, force: true })
      removed = true
    }
    if (existsSync(def.configPath)) {
      const doc = readJsonSafe(def.configPath)
      if (doc && Array.isArray(doc.plugins)) {
        const next = doc.plugins.filter((item) => !isMatchingMagpiePluginEntry(item, destDir, bundleName, pkgName))
        if (next.length !== doc.plugins.length) {
          removed = true
          doc.plugins = next
          backupPath = backupFileIfExists(def.configPath)
          writeJsonAtomic(def.configPath, doc)
        }
      }
    }
    if (def.libraryPath && existsSync(def.libraryPath)) {
      const lib = readJsonSafe(def.libraryPath)
      if (lib && Array.isArray(lib.mcp)) {
        const nextMcp = lib.mcp.filter((item) => item && item.name !== bundleName)
        if (nextMcp.length !== lib.mcp.length) {
          removed = true
          lib.mcp = nextMcp
          backupFileIfExists(def.libraryPath)
          writeJsonAtomic(def.libraryPath, lib)
        }
      }
    }
  }
  return { removed, backupPath }
}

function installOrcaNativePlugin(def, bundleInfo, entry, effectiveMode, options, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  const daemonBin = resolveDaemonBin(options)
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(destDir)

  if (!dryRun) {
    mkdirSync(destDir, { recursive: true })
    const manifestPath = join(destDir, 'orca-plugin.json')
    backupPath = tracker.capture(manifestPath)
    const skillsSrc = join(bundleInfo.srcDir, 'skills')
    if (isDirSafe(skillsSrc)) {
      copyDirectoryInPlaceSafe(skillsSrc, join(destDir, 'skills'), new Set())
    }
    const { driftFiles } = writeOrcaPlatformBundle({
      destDir,
      bundleName: bundleInfo.bundleName,
      version: bundleInfo.version,
      daemonBin: effectiveMode === 'local' ? daemonBin : '',
      homeDir: options.homeDir || '',
      entry,
    })
    receipt = writeInstallReceipt(destDir, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles,
    })
  }

  return { installPath: destDir, backupPath, backups: tracker.list(), installDirExistedBefore, receipt }
}

function uninstallOrcaNativePlugin(def, bundleName, dryRun) {
  const destDir = join(def.pluginsDir, bundleName)
  const existed = existsSync(destDir)
  if (!dryRun && existed) {
    rmSync(destDir, { recursive: true, force: true })
  }
  return { removed: existed, backupPath: null }
}

function isMatchingOpenCodePluginEntry(item, destDir, bundleName, pkgName) {
  if (typeof item !== 'string') return false
  const norm = item.trim().replace(/\\/g, '/').toLowerCase()
  const destNorm = resolve(destDir).replace(/\\/g, '/').toLowerCase()
  const pkgNorm = String(pkgName || '').toLowerCase()
  return (
    norm === destNorm ||
    (pkgNorm && (norm === pkgNorm || norm.startsWith(`${pkgNorm}@`))) ||
    norm.endsWith(`/opencode/plugins/${bundleName}`)
  )
}

function installOpenCodeNativePlugin(def, bundleInfo, entry, effectiveMode, options, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  const daemonBin = resolveDaemonBin(options)
  let backupPath = null
  let receipt = null
  const tracker = createBackupTracker()
  const installDirExistedBefore = existsSync(destDir)

  if (!dryRun) {
    mkdirSync(destDir, { recursive: true })
    const skillsSrc = join(bundleInfo.srcDir, 'skills')
    if (isDirSafe(skillsSrc)) {
      copyDirectoryInPlaceSafe(skillsSrc, join(destDir, 'skills'), new Set())
    }
    const { pkgName, driftFiles } = writeOpenCodePlatformBundle({
      destDir,
      bundleName: bundleInfo.bundleName,
      version: bundleInfo.version,
      daemonBin: effectiveMode === 'local' ? daemonBin : '',
      homeDir: options.homeDir || '',
      entry,
    })
    receipt = writeInstallReceipt(destDir, {
      platform: def.id,
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      sourceDir: bundleInfo.srcDir,
      driftFiles,
    })

    const existing = readJsonSafe(def.configPath)
    const doc = (existing && typeof existing === 'object' && !Array.isArray(existing)) ? existing : {}
    if (!doc.mcp || typeof doc.mcp !== 'object' || Array.isArray(doc.mcp)) doc.mcp = {}
    doc.mcp[bundleInfo.bundleName] = {
      type: 'local',
      command: [entry.command, ...(entry.args || [])],
      enabled: true,
      ...(entry.env ? { environment: entry.env } : {}),
    }
    const existingPlugins = Array.isArray(doc.plugin) ? doc.plugin : []
    const nextPlugins = existingPlugins.filter((item) => !isMatchingOpenCodePluginEntry(item, destDir, bundleInfo.bundleName, pkgName))
    nextPlugins.push(effectiveMode === 'local' ? destDir : `${pkgName}@latest`)
    doc.plugin = nextPlugins

    backupPath = tracker.capture(def.configPath)
    writeJsonAtomic(def.configPath, doc)
  }

  return { installPath: destDir, backupPath, backups: tracker.list(), installDirExistedBefore, receipt }
}

function uninstallOpenCodeNativePlugin(def, bundleName, dryRun) {
  const destDir = join(def.pluginsDir, bundleName)
  const pkgName = bundleName === 'dsh-pack-all' ? '@hongmaple0820/opencode-dsh-pack' : `@hongmaple0820/opencode-${bundleName}`
  let removed = existsSync(destDir)
  let backupPath = null

  if (!dryRun) {
    if (existsSync(destDir)) {
      rmSync(destDir, { recursive: true, force: true })
      removed = true
    }
    if (existsSync(def.configPath)) {
      const doc = readJsonSafe(def.configPath)
      if (doc && typeof doc === 'object' && !Array.isArray(doc)) {
        let changed = false
        if (doc.mcp && typeof doc.mcp === 'object' && Object.prototype.hasOwnProperty.call(doc.mcp, bundleName)) {
          delete doc.mcp[bundleName]
          changed = true
        }
        if (Array.isArray(doc.plugin)) {
          const next = doc.plugin.filter((item) => !isMatchingOpenCodePluginEntry(item, destDir, bundleName, pkgName))
          if (next.length !== doc.plugin.length) {
            doc.plugin = next
            changed = true
          }
        }
        if (changed) {
          removed = true
          backupPath = backupFileIfExists(def.configPath)
          writeJsonAtomic(def.configPath, doc)
        }
      }
    }
  }
  return { removed, backupPath }
}

/* ---------------------------------------------------------------- Detection & Connect / Disconnect */

export function getInstalledBundleInstallDir(def, bundleName) {
  if (def.format === 'claude-native-plugin') {
    const doc = readJsonSafe(def.configPath)
    const entry = doc?.plugins?.[`${bundleName}@dsh-plugin-pack`]?.[0]
    return entry?.installPath || null
  }
  if (def.format === 'codex-native-plugin' || def.format === 'zcode-native-plugin' || def.format === 'antigravity-native-plugin' || def.format === 'magpie-native-plugin' || def.format === 'orca-native-plugin' || def.format === 'opencode-native-plugin') {
    return join(def.pluginsDir, bundleName)
  }
  if (def.format === 'dsh-native-plugin') {
    return join(def.bundlesDir, bundleName)
  }
  return null
}

function getInstalledBundleKeysInHost(def) {
  if (def.format === 'claude-native-plugin') {
    const doc = readJsonSafe(def.configPath)
    const plugins = doc?.plugins && typeof doc.plugins === 'object' ? doc.plugins : {}
    return Object.keys(plugins)
      .filter((key) => key.endsWith('@dsh-plugin-pack'))
      .map((key) => key.slice(0, -'@dsh-plugin-pack'.length))
      .filter((b) => VALID_BUNDLE_NAMES.has(b))
  }

  if (def.format === 'codex-native-plugin') {
    if (!existsSync(def.pluginsDir)) return []
    return readdirSyncSafe(def.pluginsDir).filter((name) =>
      VALID_BUNDLE_NAMES.has(name) && existsSync(join(def.pluginsDir, name, 'plugin.json')),
    )
  }

  if (def.format === 'zcode-native-plugin') {
    const doc = readJsonSafe(def.configPath)
    const list = Array.isArray(doc?.installed) ? doc.installed : []
    return list.map((item) => item?.name).filter((n) => VALID_BUNDLE_NAMES.has(n))
  }

  if (def.format === 'antigravity-native-plugin') {
    if (!existsSync(def.pluginsDir)) return []
    return readdirSyncSafe(def.pluginsDir).filter((name) =>
      VALID_BUNDLE_NAMES.has(name) && existsSync(join(def.pluginsDir, name, 'plugin.json')),
    )
  }

  if (def.format === 'dsh-native-plugin') {
    const found = new Set()
    if (existsSync(def.bundlesDir)) {
      for (const name of readdirSyncSafe(def.bundlesDir)) {
        if (VALID_BUNDLE_NAMES.has(name) && existsSync(join(def.bundlesDir, name, 'plugin.json'))) {
          found.add(name)
        }
      }
    }
    if (existsSync(def.configPath)) {
      const raw = readFileSync(def.configPath, 'utf8')
      const { entries } = parseDshManagedBlock(raw)
      const present = new Set(entries.map((e) => e.id))
      for (const b of BUNDLE_ORDER) {
        const targets = DSH_BUNDLE_TARGETS[b] || []
        if (targets.length > 0 && targets.every((t) => present.has(t.id))) {
          found.add(b)
        }
      }
    }
    return BUNDLE_ORDER.filter((b) => found.has(b))
  }

  if (def.format === 'magpie-native-plugin') {
    if (!existsSync(def.pluginsDir)) return []
    return readdirSyncSafe(def.pluginsDir).filter((name) =>
      VALID_BUNDLE_NAMES.has(name) && existsSync(join(def.pluginsDir, name, 'package.json')),
    )
  }

  if (def.format === 'orca-native-plugin') {
    if (!existsSync(def.pluginsDir)) return []
    return readdirSyncSafe(def.pluginsDir).filter((name) =>
      VALID_BUNDLE_NAMES.has(name) && existsSync(join(def.pluginsDir, name, 'orca-plugin.json')),
    )
  }

  if (def.format === 'opencode-native-plugin') {
    const found = new Set()
    if (existsSync(def.pluginsDir)) {
      for (const name of readdirSyncSafe(def.pluginsDir)) {
        if (VALID_BUNDLE_NAMES.has(name) && existsSync(join(def.pluginsDir, name, 'package.json'))) {
          found.add(name)
        }
      }
    }
    const doc = readJsonSafe(def.configPath)
    if (doc?.mcp && typeof doc.mcp === 'object') {
      for (const b of BUNDLE_ORDER) {
        if (Object.prototype.hasOwnProperty.call(doc.mcp, b)) found.add(b)
      }
    }
    return BUNDLE_ORDER.filter((b) => found.has(b))
  }

  // MCP connector hosts
  if (!existsSync(def.configPath)) return []
  if (def.format === 'toml-codex') {
    const raw = readFileSync(def.configPath, 'utf8')
    return BUNDLE_ORDER.filter((b) => hasCodexServer(raw, b))
  }
  const doc = readJsonSafe(def.configPath)
  if (!doc || typeof doc !== 'object') return []
  const container = def.format === 'json-opencode' ? doc.mcp : doc.mcpServers
  if (!container || typeof container !== 'object') return []
  return BUNDLE_ORDER.filter((b) => Object.prototype.hasOwnProperty.call(container, b))
}

export function detectAgentHosts({
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  serverName = 'dsh-pack-all',
  bundle,
  plugins = '',
} = {}) {
  const home = resolve(userHome)
  const explicitFilter = Boolean(bundle || plugins)
  const targetBundle = bundle
    ? normalizeBundleName(bundle)
    : (plugins ? resolveTargetBundle({ plugins }) : normalizeBundleName(serverName))
  const defs = getHostDefinitions({ userHome: home, platform, env })
  return defs.map((def) => {
    const detected = def.detectPaths.some((p) => existsSync(p))
    const configExists = existsSync(def.configPath)
    const installedBundles = getInstalledBundleKeysInHost(def)
    const connected = explicitFilter
      ? installedBundles.includes(targetBundle)
      : (installedBundles.includes(targetBundle) || installedBundles.length > 0)
    return {
      id: def.id,
      name: def.name,
      kind: def.kind,
      format: def.format,
      uiMode: def.uiMode,
      restartRequired: Boolean(def.restartRequired),
      configPath: def.configPath,
      detected,
      configExists,
      connected,
      installedBundles,
    }
  })
}

export function connectHost(hostId, options = {}) {
  const userHome = resolve(options.userHome || homedir())
  const platform = options.platform || process.platform
  const env = options.env || process.env
  const defs = getHostDefinitions({ userHome, platform, env })
  const def = defs.find((d) => d.id === hostId)
  if (!def) {
    throw new Error(`Unknown host "${hostId}". Supported: ${defs.map((d) => d.id).join(', ')}`)
  }
  const { mode: effectiveMode, serverName, entry } = buildServerSpec(options)
  const dryRun = Boolean(options.dryRun)
  let backupPath = null
  const finalize = (payload, extra = {}) => {
    let rollbackId = null
    if (!dryRun) {
      const snap = recordHostRollbackSnapshot({
        def,
        bundleName: serverName,
        mode: effectiveMode,
        action: options.actionLabel || 'connect',
        backups: extra.backups || [],
        installPath: payload.installPath || null,
        installDirExistedBefore: Boolean(extra.installDirExistedBefore),
        userHome,
        homeDir: options.homeDir,
      })
      rollbackId = snap.id
    }
    return { ...payload, backups: extra.backups || [], rollbackId }
  }

  if (def.format === 'claude-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installClaudeNativePlugin(def, bInfo, entry, effectiveMode, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  if (def.format === 'codex-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installCodexNativePlugin(def, bInfo, entry, effectiveMode, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  if (def.format === 'zcode-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installZcodeNativePlugin(def, bInfo, entry, effectiveMode, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  if (def.format === 'antigravity-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installAntigravityNativePlugin(def, bInfo, entry, effectiveMode, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  if (def.format === 'dsh-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installDshNativePlugin(def, bInfo, effectiveMode, options, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, desktopProfilePatched: r.desktopProfilePatched,
      plugins: r.plugins, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  if (def.format === 'magpie-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installMagpieNativePlugin(def, bInfo, entry, effectiveMode, options, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  if (def.format === 'orca-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installOrcaNativePlugin(def, bInfo, entry, effectiveMode, options, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: join(r.installPath, 'orca-plugin.json'),
      backupPath: r.backupPath, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  if (def.format === 'opencode-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installOpenCodeNativePlugin(def, bInfo, entry, effectiveMode, options, dryRun)
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, receipt: r.receipt, dryRun, entry,
    }, r)
  }

  // MCP connector hosts (WorkBuddy / Claude Desktop / Cursor / Windsurf / Gemini CLI / Cline)
  const tracker = createBackupTracker()
  if (def.format === 'toml-codex') {
    const existingRaw = existsSync(def.configPath) ? readFileSync(def.configPath, 'utf8') : ''
    const nextContent = upsertCodexServer(existingRaw, serverName, entry)
    if (!dryRun) {
      backupPath = tracker.capture(def.configPath)
      writeTextAtomic(def.configPath, nextContent)
    }
    return finalize({
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, configPath: def.configPath, backupPath, dryRun, entry,
    }, { backups: tracker.list(), installDirExistedBefore: false })
  }

  let doc = {}
  if (existsSync(def.configPath)) {
    const raw = readFileSync(def.configPath, 'utf8').trim()
    if (raw) {
      try {
        doc = JSON.parse(raw)
      } catch (err) {
        throw new Error(`Existing config ${def.configPath} is not valid JSON: ${err.message}`)
      }
      if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
        throw new Error(`Existing config ${def.configPath} must be a JSON object`)
      }
    }
  }

  if (def.format === 'json-workbuddy') {
    if (!doc.mcpServers || typeof doc.mcpServers !== 'object' || Array.isArray(doc.mcpServers)) doc.mcpServers = {}
    doc.mcpServers[serverName] = {
      type: 'stdio',
      command: entry.command,
      args: entry.args || [],
      env: entry.env || {},
    }
  } else {
    if (!doc.mcpServers || typeof doc.mcpServers !== 'object' || Array.isArray(doc.mcpServers)) doc.mcpServers = {}
    doc.mcpServers[serverName] = entry
  }

  if (!dryRun) {
    backupPath = tracker.capture(def.configPath)
    writeJsonAtomic(def.configPath, doc)
  }

  return finalize({
    ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
    serverName, bundle: serverName, configPath: def.configPath, backupPath, dryRun, entry,
  }, { backups: tracker.list(), installDirExistedBefore: false })
}

export function disconnectHost(hostId, options = {}) {
  const userHome = resolve(options.userHome || homedir())
  const platform = options.platform || process.platform
  const env = options.env || process.env
  const defs = getHostDefinitions({ userHome, platform, env })
  const def = defs.find((d) => d.id === hostId)
  if (!def) {
    throw new Error(`Unknown host "${hostId}". Supported: ${defs.map((d) => d.id).join(', ')}`)
  }
  const { serverName } = buildServerSpec(options)
  const dryRun = Boolean(options.dryRun)

  if (def.format === 'claude-native-plugin') {
    const r = uninstallClaudeNativePlugin(def, serverName, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (def.format === 'codex-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = uninstallCodexNativePlugin(def, bInfo, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (def.format === 'zcode-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = uninstallZcodeNativePlugin(def, bInfo, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (def.format === 'antigravity-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = uninstallAntigravityNativePlugin(def, bInfo, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (def.format === 'dsh-native-plugin') {
    const r = uninstallDshNativePlugin(def, serverName, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (def.format === 'magpie-native-plugin') {
    const r = uninstallMagpieNativePlugin(def, serverName, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (def.format === 'orca-native-plugin') {
    const r = uninstallOrcaNativePlugin(def, serverName, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (def.format === 'opencode-native-plugin') {
    const r = uninstallOpenCodeNativePlugin(def, serverName, dryRun)
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: r.removed, backupPath: r.backupPath, dryRun }
  }

  if (!existsSync(def.configPath)) {
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: false, backupPath: null, dryRun }
  }

  if (def.format === 'toml-codex') {
    const raw = readFileSync(def.configPath, 'utf8')
    const { content, removed } = removeCodexServer(raw, serverName)
    let backupPath = null
    if (removed && !dryRun) {
      backupPath = backupFileIfExists(def.configPath)
      writeTextAtomic(def.configPath, content)
    }
    return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed, backupPath, dryRun }
  }

  const raw = readFileSync(def.configPath, 'utf8').trim()
  const doc = raw ? JSON.parse(raw) : {}
  const containerKey = def.format === 'json-opencode' ? 'mcp' : 'mcpServers'
  const container = doc?.[containerKey]
  const existed = Boolean(container && typeof container === 'object' && Object.prototype.hasOwnProperty.call(container, serverName))
  let backupPath = null
  if (existed) {
    delete container[serverName]
    if (!dryRun) {
      backupPath = backupFileIfExists(def.configPath)
      writeJsonAtomic(def.configPath, doc)
    }
  }

  return { ok: true, hostId: def.id, name: def.name, kind: def.kind, serverName, configPath: def.configPath, removed: existed, backupPath, dryRun }
}

export function connectAgentHosts({ targets, ...options } = {}) {
  const { mode: effectiveMode, serverName } = buildServerSpec(options)
  const detected = detectAgentHosts({ ...options, serverName })
  let selectedIds
  if (!targets || targets.length === 0 || (targets.length === 1 && targets[0] === 'auto')) {
    selectedIds = detected.filter((h) => h.detected).map((h) => h.id)
  } else if (targets.length === 1 && targets[0] === 'all') {
    selectedIds = detected.map((h) => h.id)
  } else {
    selectedIds = targets
  }

  const results = []
  const errors = []
  for (const id of selectedIds) {
    try {
      results.push(connectHost(id, options))
    } catch (err) {
      errors.push({ hostId: id, error: err?.message || String(err) })
    }
  }
  return {
    ok: errors.length === 0,
    mode: effectiveMode,
    serverName,
    bundle: serverName,
    connected: results,
    errors,
    detectedHosts: detected,
  }
}

export function disconnectAgentHosts({ targets, ...options } = {}) {
  const { serverName } = buildServerSpec(options)
  const detected = detectAgentHosts({ ...options, serverName })
  let selectedIds
  if (!targets || targets.length === 0 || (targets.length === 1 && targets[0] === 'all')) {
    selectedIds = detected.filter((h) => h.connected).map((h) => h.id)
  } else {
    selectedIds = targets
  }

  const results = []
  const errors = []
  for (const id of selectedIds) {
    try {
      results.push(disconnectHost(id, options))
    } catch (err) {
      errors.push({ hostId: id, error: err?.message || String(err) })
    }
  }
  return {
    ok: errors.length === 0,
    serverName,
    bundle: serverName,
    disconnected: results,
    errors,
  }
}
