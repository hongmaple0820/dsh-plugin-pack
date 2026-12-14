import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { PACK_DIR, readJsonSafe, writeJsonAtomic } from './paths.js'

const BRIDGE_SCRIPT = resolve(PACK_DIR, 'bin', 'stdio-bridge.mjs')

const PLUGIN_PACKAGE_MAP = Object.freeze({
  aihot: '@hongmaple0820/dsh-aihot',
  remote: '@hongmaple0820/dsh-remote',
  wxmp: '@hongmaple0820/dsh-wxmp',
  cicd: '@hongmaple0820/dsh-cicd',
})

function resolveAppDataDir(userHome, platform, env) {
  if (platform === 'win32') {
    return env?.APPDATA || join(userHome, 'AppData', 'Roaming')
  }
  if (platform === 'darwin') {
    return join(userHome, 'Library', 'Application Support')
  }
  return env?.XDG_CONFIG_HOME || join(userHome, '.config')
}

/**
 * Built-in host definitions covering major AI coding & Agent platforms.
 * Paths are computed dynamically from (userHome, platform, env) for testability.
 */
export function getHostDefinitions({
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
} = {}) {
  const home = resolve(userHome)
  const appData = resolveAppDataDir(home, platform, env)
  const xdgConfig = env?.XDG_CONFIG_HOME || join(home, '.config')

  return [
    {
      id: 'claude-code',
      name: 'Claude Code',
      format: 'json-mcpServers',
      configPath: join(home, '.claude.json'),
      detectPaths: [join(home, '.claude.json'), join(home, '.claude')],
    },
    {
      id: 'claude-desktop',
      name: 'Claude Desktop',
      format: 'json-mcpServers',
      configPath: join(appData, 'Claude', 'claude_desktop_config.json'),
      detectPaths: [join(appData, 'Claude')],
    },
    {
      id: 'cursor',
      name: 'Cursor',
      format: 'json-mcpServers',
      configPath: join(home, '.cursor', 'mcp.json'),
      detectPaths: [join(home, '.cursor')],
    },
    {
      id: 'windsurf',
      name: 'Windsurf',
      format: 'json-mcpServers',
      configPath: join(home, '.codeium', 'windsurf', 'mcp_config.json'),
      detectPaths: [join(home, '.codeium', 'windsurf')],
    },
    {
      id: 'antigravity',
      name: 'Antigravity (agy)',
      format: 'json-mcpServers',
      configPath: join(home, '.gemini', 'antigravity', 'mcp_config.json'),
      detectPaths: [join(home, '.gemini', 'antigravity')],
    },
    {
      id: 'gemini-cli',
      name: 'Gemini CLI',
      format: 'json-mcpServers',
      configPath: join(home, '.gemini', 'settings.json'),
      detectPaths: [join(home, '.gemini', 'settings.json'), join(home, '.gemini')],
    },
    {
      id: 'codex',
      name: 'Codex CLI / Desktop',
      format: 'toml-codex',
      configPath: join(home, '.codex', 'config.toml'),
      detectPaths: [join(home, '.codex')],
    },
    {
      id: 'zcode',
      name: 'ZCode',
      format: 'json-mcpServers',
      configPath: join(home, '.zcode', 'mcp.json'),
      detectPaths: [join(home, '.zcode')],
    },
    {
      id: 'cline',
      name: 'Cline (VS Code)',
      format: 'json-mcpServers',
      configPath: join(appData, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
      detectPaths: [join(appData, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev')],
    },
    {
      id: 'opencode',
      name: 'OpenCode',
      format: 'json-opencode',
      configPath: join(xdgConfig, 'opencode', 'opencode.json'),
      detectPaths: [join(xdgConfig, 'opencode')],
    },
  ]
}

export function buildServerSpec({
  mode = 'portable',
  plugins = '',
  profile = 'core',
  homeDir,
  bootstrap = true,
  bridgeScript = BRIDGE_SCRIPT,
} = {}) {
  const cleanPlugins = String(plugins || '').split(',').map((s) => s.trim()).filter(Boolean)
  const cleanProfile = ['core', 'full', 'workbench-only'].includes(profile) ? profile : 'core'
  const singleId = cleanPlugins.length === 1 ? cleanPlugins[0] : null
  const serverName = singleId ? `dsh-${singleId}` : 'dsh-pack-all'

  if (mode === 'local') {
    const args = [bridgeScript, `--profile=${cleanProfile}`]
    if (cleanPlugins.length > 0) args.push(`--plugins=${cleanPlugins.join(',')}`)
    if (bootstrap && cleanPlugins.length === 0) args.push('--bootstrap')
    const env = {}
    if (homeDir) env.DSH_AGENT_PACK_HOME = resolve(homeDir)
    return {
      serverName,
      entry: {
        command: process.execPath,
        args,
        ...(Object.keys(env).length > 0 ? { env } : {}),
      },
    }
  }

  // Portable npx entry works across Windows / macOS / Linux without machine-specific paths.
  if (singleId && PLUGIN_PACKAGE_MAP[singleId]) {
    const args = ['-y', PLUGIN_PACKAGE_MAP[singleId], `--profile=${cleanProfile}`]
    const env = homeDir ? { DSH_AGENT_PACK_HOME: resolve(homeDir) } : undefined
    return {
      serverName,
      entry: {
        command: 'npx',
        args,
        ...(env ? { env } : {}),
      },
    }
  }

  const args = ['-y', '-p', '@hongmaple0820/dsh-agent-pack', 'dsh-agent-pack-mcp', `--profile=${cleanProfile}`]
  if (cleanPlugins.length > 0) args.push(`--plugins=${cleanPlugins.join(',')}`)
  if (bootstrap && cleanPlugins.length === 0) args.push('--bootstrap')
  const env = homeDir ? { DSH_AGENT_PACK_HOME: resolve(homeDir) } : undefined
  return {
    serverName,
    entry: {
      command: 'npx',
      args,
      ...(env ? { env } : {}),
    },
  }
}

/* ---------------------------------------------------------------- Atomic text & backup helpers */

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

/* ---------------------------------------------------------------- Codex TOML helpers */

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
  const combined = stripped.trim() ? `${stripped.trim()}\n\n${section}\n` : `${section}\n`
  return combined
}

/* ---------------------------------------------------------------- Detection & Connect / Disconnect */

function isServerConnectedInHost(def, serverName) {
  if (!existsSync(def.configPath)) return false
  if (def.format === 'toml-codex') {
    try {
      const raw = readFileSync(def.configPath, 'utf8')
      return hasCodexServer(raw, serverName)
    } catch {
      return false
    }
  }
  const doc = readJsonSafe(def.configPath)
  if (!doc || typeof doc !== 'object') return false
  if (def.format === 'json-opencode') {
    return Boolean(doc.mcp && typeof doc.mcp === 'object' && Object.prototype.hasOwnProperty.call(doc.mcp, serverName))
  }
  return Boolean(doc.mcpServers && typeof doc.mcpServers === 'object' && Object.prototype.hasOwnProperty.call(doc.mcpServers, serverName))
}

export function detectAgentHosts({
  userHome = homedir(),
  platform = process.platform,
  env = process.env,
  serverName = 'dsh-pack-all',
} = {}) {
  const defs = getHostDefinitions({ userHome, platform, env })
  return defs.map((def) => {
    const detected = def.detectPaths.some((p) => existsSync(p))
    const configExists = existsSync(def.configPath)
    const connected = isServerConnectedInHost(def, serverName)
    return {
      id: def.id,
      name: def.name,
      format: def.format,
      configPath: def.configPath,
      detected,
      configExists,
      connected,
    }
  })
}

export function connectHost(hostId, options = {}) {
  const defs = getHostDefinitions(options)
  const def = defs.find((d) => d.id === hostId)
  if (!def) {
    throw new Error(`Unknown host "${hostId}". Supported: ${defs.map((d) => d.id).join(', ')}`)
  }
  const { serverName, entry } = buildServerSpec(options)
  const dryRun = Boolean(options.dryRun)
  let backupPath = null

  if (def.format === 'toml-codex') {
    const existingRaw = existsSync(def.configPath) ? readFileSync(def.configPath, 'utf8') : ''
    const nextContent = upsertCodexServer(existingRaw, serverName, entry)
    if (!dryRun) {
      backupPath = backupFileIfExists(def.configPath)
      writeTextAtomic(def.configPath, nextContent)
    }
    return {
      ok: true,
      hostId: def.id,
      name: def.name,
      serverName,
      configPath: def.configPath,
      backupPath,
      dryRun,
      entry,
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
  } else {
    if (!doc.mcpServers || typeof doc.mcpServers !== 'object' || Array.isArray(doc.mcpServers)) doc.mcpServers = {}
    doc.mcpServers[serverName] = entry
  }

  if (!dryRun) {
    backupPath = backupFileIfExists(def.configPath)
    writeJsonAtomic(def.configPath, doc)
  }

  return {
    ok: true,
    hostId: def.id,
    name: def.name,
    serverName,
    configPath: def.configPath,
    backupPath,
    dryRun,
    entry,
  }
}

export function disconnectHost(hostId, options = {}) {
  const defs = getHostDefinitions(options)
  const def = defs.find((d) => d.id === hostId)
  if (!def) {
    throw new Error(`Unknown host "${hostId}". Supported: ${defs.map((d) => d.id).join(', ')}`)
  }
  const { serverName } = buildServerSpec(options)
  const dryRun = Boolean(options.dryRun)

  if (!existsSync(def.configPath)) {
    return {
      ok: true,
      hostId: def.id,
      name: def.name,
      serverName,
      configPath: def.configPath,
      removed: false,
      backupPath: null,
      dryRun,
    }
  }

  if (def.format === 'toml-codex') {
    const raw = readFileSync(def.configPath, 'utf8')
    const { content, removed } = removeCodexServer(raw, serverName)
    let backupPath = null
    if (removed && !dryRun) {
      backupPath = backupFileIfExists(def.configPath)
      writeTextAtomic(def.configPath, content)
    }
    return {
      ok: true,
      hostId: def.id,
      name: def.name,
      serverName,
      configPath: def.configPath,
      removed,
      backupPath,
      dryRun,
    }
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

  return {
    ok: true,
    hostId: def.id,
    name: def.name,
    serverName,
    configPath: def.configPath,
    removed: existed,
    backupPath,
    dryRun,
  }
}

export function connectAgentHosts({ targets, ...options } = {}) {
  const { serverName } = buildServerSpec(options)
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
    serverName,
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
    disconnected: results,
    errors,
  }
}
