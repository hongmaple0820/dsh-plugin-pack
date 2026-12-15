import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { PACK_DIR, PACK_VERSION, WORKSPACE_PACKAGES_DIR, readJsonSafe, writeJsonAtomic } from './paths.js'
import { exportRepoMarketplace } from './adapters.js'

const BRIDGE_SCRIPT = resolve(PACK_DIR, 'bin', 'stdio-bridge.mjs')
const REPO_ROOT = resolve(PACK_DIR, '..', '..')

const PLUGIN_PACKAGE_MAP = Object.freeze({
  aihot: '@hongmaple0820/dsh-aihot',
  remote: '@hongmaple0820/dsh-remote',
  wxmp: '@hongmaple0820/dsh-wxmp',
  cicd: '@hongmaple0820/dsh-cicd',
})

const DSH_BUNDLE_TARGETS = Object.freeze({
  'dsh-aihot': [{ id: 'dsh-aihot', packageName: '@hongmaple0820/dsh-aihot', packageSlug: 'dsh-aihot' }],
  'dsh-remote': [{ id: 'dsh-remote', packageName: '@hongmaple0820/dsh-remote', packageSlug: 'dsh-remote' }],
  'dsh-wxmp': [{ id: 'dsh-wxmp', packageName: '@hongmaple0820/dsh-wxmp', packageSlug: 'dsh-wxmp' }],
  'dsh-cicd': [{ id: 'dsh-cicd', packageName: '@hongmaple0820/dsh-cicd', packageSlug: 'dsh-cicd' }],
  'dsh-pack-all': [
    { id: 'dsh-aihot', packageName: '@hongmaple0820/dsh-aihot', packageSlug: 'dsh-aihot' },
    { id: 'dsh-remote', packageName: '@hongmaple0820/dsh-remote', packageSlug: 'dsh-remote' },
    { id: 'dsh-wxmp', packageName: '@hongmaple0820/dsh-wxmp', packageSlug: 'dsh-wxmp' },
    { id: 'dsh-cicd', packageName: '@hongmaple0820/dsh-cicd', packageSlug: 'dsh-cicd' },
  ],
})

const VALID_BUNDLE_NAMES = new Set(['dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd', 'dsh-pack-all'])
const BUNDLE_ORDER = ['dsh-aihot', 'dsh-remote', 'dsh-wxmp', 'dsh-cicd', 'dsh-pack-all']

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
 * Built-in host definitions:
 *  - Native plugin platforms (5): claude-code, codex, zcode, antigravity, dsh
 *  - MCP connector hosts (7): workbuddy, claude-desktop, cursor, windsurf, gemini-cli, cline, opencode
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

  return [
    // ---- Native plugin platforms (5) ----
    {
      id: 'claude-code',
      name: 'Claude Code',
      kind: 'native-plugin',
      format: 'claude-native-plugin',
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
      configPath: join(home, '.dsh', 'cordis.patch.yml'),
      bundlesDir: join(home, '.dsh', 'local-bundles'),
      detectPaths: [join(home, '.dsh', 'cordis.patch.yml'), join(home, '.dsh')],
    },

    // ---- MCP connector hosts (WorkBuddy + MCP clients) ----
    {
      id: 'workbuddy',
      name: 'WorkBuddy (MCP)',
      kind: 'mcp-connector',
      format: 'json-workbuddy',
      configPath: join(workbuddyHome, 'mcp.json'),
      detectPaths: [workbuddyHome, join(appData, 'WorkBuddy')],
    },
    {
      id: 'claude-desktop',
      name: 'Claude Desktop (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      configPath: join(appData, 'Claude', 'claude_desktop_config.json'),
      detectPaths: [join(appData, 'Claude')],
    },
    {
      id: 'cursor',
      name: 'Cursor (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      configPath: join(home, '.cursor', 'mcp.json'),
      detectPaths: [join(home, '.cursor')],
    },
    {
      id: 'windsurf',
      name: 'Windsurf (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      configPath: join(home, '.codeium', 'windsurf', 'mcp_config.json'),
      detectPaths: [join(home, '.codeium', 'windsurf')],
    },
    {
      id: 'gemini-cli',
      name: 'Gemini CLI (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      configPath: join(home, '.gemini', 'settings.json'),
      detectPaths: [join(home, '.gemini', 'settings.json')],
    },
    {
      id: 'cline',
      name: 'Cline (MCP)',
      kind: 'mcp-connector',
      format: 'json-mcpServers',
      configPath: join(appData, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
      detectPaths: [join(appData, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev')],
    },
    {
      id: 'opencode',
      name: 'OpenCode (MCP)',
      kind: 'mcp-connector',
      format: 'json-opencode',
      configPath: join(xdgConfig, 'opencode', 'opencode.json'),
      detectPaths: [join(xdgConfig, 'opencode')],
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

/* ---------------------------------------------------------------- File & Atomic Helpers */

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

function backupFileIfExists(file) {
  if (!existsSync(file)) return null
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = `${file}.dsh-backup.${stamp}`
  copyFileSync(file, backupPath)
  return backupPath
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

function copyWholeTree(fromPath, toPath) {
  mkdirSync(toPath, { recursive: true })
  for (const item of readdirSyncSafe(fromPath)) {
    const srcChild = join(fromPath, item)
    const dstChild = join(toPath, item)
    if (isDirSafe(srcChild)) copyWholeTree(srcChild, dstChild)
    else if (isFileSafe(srcChild)) copyFileSync(srcChild, dstChild)
  }
}

function copyPluginBundleTree(src, dest) {
  rmSync(dest, { recursive: true, force: true })
  mkdirSync(dest, { recursive: true })
  for (const name of ['plugin.json', '.mcp.json', 'mcp_config.json', 'README.md']) {
    const s = join(src, name)
    if (isFileSafe(s)) copyFileSync(s, join(dest, name))
  }
  for (const sub of ['.claude-plugin', '.codex-plugin', '.antigravity-plugin', '.zcode-plugin', 'rules', 'skills']) {
    const sDir = join(src, sub)
    if (isDirSafe(sDir)) copyWholeTree(sDir, join(dest, sub))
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

function ensureSourcePluginBundle(bundleName, options = {}) {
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

/* ---------------------------------------------------------------- DSH Cordis Patch Helpers */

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
      rmSync(toSkill, { recursive: true, force: true })
      copyWholeTree(fromSkill, toSkill)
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

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, installPath)
    writeEffectiveBundleMcpConfigs(installPath, bundleInfo.bundleName, entry)

    // Stage local marketplace mirror so Claude Code sees the full marketplace cleanly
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
    const bKnown = backupFileIfExists(knownPath)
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
    const bInst = backupFileIfExists(def.configPath)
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
      backupFileIfExists(settingsPath)
      writeJsonAtomic(settingsPath, settingsDoc)
    }
  }

  return { installPath, pluginKey, backupPath }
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

function installCodexNativePlugin(def, bundleInfo, entry, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let backupPath = null

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, destDir)
    writeEffectiveBundleMcpConfigs(destDir, bundleInfo.bundleName, entry)
    syncSkillsIntoDir(bundleInfo.srcDir, def.skillsDir, false)

    const existingToml = existsSync(def.configPath) ? readFileSync(def.configPath, 'utf8') : ''
    const nextToml = upsertCodexServer(existingToml, bundleInfo.bundleName, entry)
    backupPath = backupFileIfExists(def.configPath)
    writeTextAtomic(def.configPath, nextToml)
  }
  return { installPath: destDir, backupPath }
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

function installZcodeNativePlugin(def, bundleInfo, entry, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let backupPath = null

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, destDir)
    writeEffectiveBundleMcpConfigs(destDir, bundleInfo.bundleName, entry)
    syncSkillsIntoDir(bundleInfo.srcDir, def.skillsDir, false)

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
    backupPath = backupFileIfExists(def.configPath)
    writeJsonAtomic(def.configPath, man)

    const mcpExisting = readJsonSafe(def.mcpConfigPath)
    const mcpDoc = (mcpExisting && typeof mcpExisting === 'object' && !Array.isArray(mcpExisting)) ? mcpExisting : {}
    if (!mcpDoc.mcpServers || typeof mcpDoc.mcpServers !== 'object' || Array.isArray(mcpDoc.mcpServers)) {
      mcpDoc.mcpServers = {}
    }
    mcpDoc.mcpServers[bundleInfo.bundleName] = entry
    backupFileIfExists(def.mcpConfigPath)
    writeJsonAtomic(def.mcpConfigPath, mcpDoc)
  }

  return { installPath: destDir, backupPath }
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

function installAntigravityNativePlugin(def, bundleInfo, entry, dryRun) {
  const destDir = join(def.pluginsDir, bundleInfo.bundleName)
  let backupPath = null

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, destDir)
    writeEffectiveBundleMcpConfigs(destDir, bundleInfo.bundleName, entry)
    syncSkillsIntoDir(bundleInfo.srcDir, def.skillsDir, false)

    const existingMcp = readJsonSafe(def.configPath)
    const mcpDoc = (existingMcp && typeof existingMcp === 'object' && !Array.isArray(existingMcp)) ? existingMcp : {}
    if (!mcpDoc.mcpServers || typeof mcpDoc.mcpServers !== 'object' || Array.isArray(mcpDoc.mcpServers)) {
      mcpDoc.mcpServers = {}
    }
    mcpDoc.mcpServers[bundleInfo.bundleName] = entry
    backupPath = backupFileIfExists(def.configPath)
    writeJsonAtomic(def.configPath, mcpDoc)
  }

  return { installPath: destDir, backupPath }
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

  const resolvedEntries = targets.map((t) => {
    let targetName = t.packageName
    if (effectiveMode === 'local') {
      const localPkgDir = options.path && targets.length === 1 && existsSync(join(resolve(options.path), 'index.js'))
        ? resolve(options.path)
        : join(bundleInfo.packagesRoot, t.packageSlug)
      if (existsSync(join(localPkgDir, 'index.js'))) {
        targetName = toPosixPath(localPkgDir)
      }
    }
    return { id: t.id, name: targetName }
  })

  if (!dryRun) {
    copyPluginBundleTree(bundleInfo.srcDir, localBundleDir)
    writeJsonAtomic(join(localBundleDir, 'dsh-install.json'), {
      bundle: bundleInfo.bundleName,
      version: bundleInfo.version,
      mode: effectiveMode,
      plugins: resolvedEntries,
      installedAt: new Date().toISOString(),
    })

    const existingRaw = existsSync(def.configPath) ? readFileSync(def.configPath, 'utf8') : ''
    const parsed = parseDshManagedBlock(existingRaw)
    const byId = new Map(parsed.entries.map((e) => [e.id, e]))
    for (const item of resolvedEntries) {
      byId.set(item.id, item)
    }
    const nextPatch = buildDshPatchContent({
      before: parsed.before,
      entries: [...byId.values()],
      after: parsed.after,
    })
    backupPath = backupFileIfExists(def.configPath)
    writeTextAtomic(def.configPath, nextPatch)
  }

  return { installPath: localBundleDir, backupPath, plugins: resolvedEntries }
}

function uninstallDshNativePlugin(def, bundleName, dryRun) {
  const localBundleDir = join(def.bundlesDir, bundleName)
  const removeIds = new Set((DSH_BUNDLE_TARGETS[bundleName] || []).map((t) => t.id))
  let removed = existsSync(localBundleDir)
  let backupPath = null

  // Preserve plugin IDs still referenced by other installed DSH bundles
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
  }
  return { removed, backupPath }
}

/* ---------------------------------------------------------------- Detection & Connect / Disconnect */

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

  if (def.format === 'claude-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installClaudeNativePlugin(def, bInfo, entry, effectiveMode, dryRun)
    return {
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, dryRun, entry,
    }
  }

  if (def.format === 'codex-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installCodexNativePlugin(def, bInfo, entry, dryRun)
    return {
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, dryRun, entry,
    }
  }

  if (def.format === 'zcode-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installZcodeNativePlugin(def, bInfo, entry, dryRun)
    return {
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, dryRun, entry,
    }
  }

  if (def.format === 'antigravity-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installAntigravityNativePlugin(def, bInfo, entry, dryRun)
    return {
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, dryRun, entry,
    }
  }

  if (def.format === 'dsh-native-plugin') {
    const bInfo = ensureSourcePluginBundle(serverName, options)
    const r = installDshNativePlugin(def, bInfo, effectiveMode, options, dryRun)
    return {
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, installPath: r.installPath, configPath: def.configPath,
      backupPath: r.backupPath, plugins: r.plugins, dryRun, entry,
    }
  }

  // MCP connector hosts (WorkBuddy / Claude Desktop / Cursor / Windsurf / Gemini CLI / Cline / OpenCode)
  if (def.format === 'toml-codex') {
    const existingRaw = existsSync(def.configPath) ? readFileSync(def.configPath, 'utf8') : ''
    const nextContent = upsertCodexServer(existingRaw, serverName, entry)
    if (!dryRun) {
      backupPath = backupFileIfExists(def.configPath)
      writeTextAtomic(def.configPath, nextContent)
    }
    return {
      ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
      serverName, bundle: serverName, configPath: def.configPath, backupPath, dryRun, entry,
    }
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

  if (def.format === 'json-opencode') {
    if (!doc.mcp || typeof doc.mcp !== 'object' || Array.isArray(doc.mcp)) doc.mcp = {}
    doc.mcp[serverName] = {
      type: 'local',
      command: [entry.command, ...(entry.args || [])],
      enabled: true,
      ...(entry.env ? { environment: entry.env } : {}),
    }
  } else if (def.format === 'json-workbuddy') {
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
    backupPath = backupFileIfExists(def.configPath)
    writeJsonAtomic(def.configPath, doc)
  }

  return {
    ok: true, hostId: def.id, name: def.name, kind: def.kind, mode: effectiveMode,
    serverName, bundle: serverName, configPath: def.configPath, backupPath, dryRun, entry,
  }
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
