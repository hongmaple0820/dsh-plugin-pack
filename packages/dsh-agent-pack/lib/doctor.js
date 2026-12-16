import { createHash } from 'node:crypto'
import { accessSync, chmodSync, constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import net from 'node:net'
import { basename, dirname, join, resolve } from 'node:path'
import {
  DEFAULT_PORT,
  PACK_DIR,
  PACK_VERSION,
  WORKSPACE_PACKAGES_DIR,
  configFilePath,
  ensureRuntimeDirs,
  isProcessAlive,
  lockFilePath,
  pluginDataDir,
  readJsonSafe,
  readLockFile,
  removeLockFile,
  resolveHomeDir,
  startupLockPath,
  writeJsonAtomic,
} from './paths.js'
import { DEFAULT_REGISTRY, compareSemver, validateRegistryUrl } from './lifecycle.js'
import { VALID_BUNDLE_NAMES, backupFileIfExists, detectAgentHosts, getHostDefinitions } from './host-connector.js'
import { inspectAllPlatforms } from './platform-lifecycle.js'
import { httpRequest } from './stdio-bridge.js'

const WEB_DIR = resolve(PACK_DIR, 'web')

function checkNodeRuntime() {
  const major = Number(process.versions.node.split('.')[0])
  let sqliteOk = false
  try {
    const req = createRequire(import.meta.url)
    const mod = req('node:sqlite')
    sqliteOk = typeof mod?.DatabaseSync === 'function'
  } catch {
    sqliteOk = false
  }
  const ok = major >= 22 && sqliteOk
  return {
    id: 'node-runtime',
    status: ok ? 'ok' : 'error',
    title: 'Node.js >= 22 & built-in node:sqlite',
    detail: `Node v${process.versions.node}, node:sqlite=${sqliteOk ? 'available' : 'missing'}`,
    fixable: false,
    fixed: false,
    hint: ok ? '' : 'Upgrade to Node.js 22+ to enable native ESM and built-in SQLite storage.',
  }
}

function checkHomeDirs(homeDir, fix) {
  const required = [
    homeDir,
    join(homeDir, 'data'),
    join(homeDir, 'data', 'storage'),
    join(homeDir, 'data', 'plugins'),
    join(homeDir, 'installed', 'versions'),
  ]
  const missingBefore = required.filter((d) => !existsSync(d))
  let fixed = false
  if (missingBefore.length > 0 && fix) {
    ensureRuntimeDirs(homeDir)
    mkdirSync(join(homeDir, 'installed', 'versions'), { recursive: true })
    fixed = required.every((d) => existsSync(d))
  }
  const missingAfter = required.filter((d) => !existsSync(d))

  // Verify read/write permission on the home dir and every plugin data directory (one level deep).
  const permissionTargets = [
    homeDir,
    join(homeDir, 'data'),
    join(homeDir, 'data', 'plugins'),
    join(homeDir, 'data', 'storage'),
  ]
  try {
    for (const entry of readdirSync(join(homeDir, 'data', 'plugins'), { withFileTypes: true })) {
      if (entry.isDirectory()) permissionTargets.push(join(homeDir, 'data', 'plugins', entry.name))
    }
  } catch {
    /* plugins dir missing or unreadable — covered by missingAfter / permission checks below */
  }
  const notWritable = []
  for (const dir of permissionTargets) {
    if (!existsSync(dir)) continue
    try {
      accessSync(dir, constants.R_OK | constants.W_OK)
    } catch {
      notWritable.push(dir)
    }
  }

  const status = notWritable.length > 0 ? 'error' : (missingAfter.length > 0 ? 'warn' : 'ok')
  const detail = notWritable.length > 0
    ? `Plugin data directories not writable (${notWritable.length}): ${notWritable.join(', ')}`
    : (missingAfter.length === 0
      ? `Ready and writable: ${homeDir} (including data/plugins & data/storage)`
      : `Missing directories (${missingAfter.length}) under ${homeDir}`)
  return {
    id: 'home-dirs',
    status,
    title: 'Runtime home & persistent plugin data directories',
    detail,
    fixable: missingAfter.length > 0,
    fixed,
    hint: notWritable.length > 0
      ? 'Fix filesystem permissions for the listed plugin data directories, then re-run `dsh-agent-pack doctor`.'
      : (missingAfter.length > 0 ? 'Run `dsh-agent-pack doctor --fix` or start daemon once to initialize.' : ''),
  }
}

async function checkDaemonAndLocks(homeDir, fix) {
  const lockFile = lockFilePath(homeDir)
  const startLock = startupLockPath(homeDir)
  const lock = readLockFile(homeDir)
  const issues = []
  let fixed = false
  let daemonInfo = { running: false, pid: null, port: null, version: null, origin: null }

  // 1. Check stale startup lock
  if (existsSync(startLock)) {
    const startMeta = readJsonSafe(startLock)
    const alive = startMeta?.pid ? isProcessAlive(startMeta.pid) : false
    if (!alive) {
      if (fix) {
        try { unlinkSync(startLock); fixed = true } catch { /* ignore */ }
      } else {
        issues.push(`Stale startup lock (${startLock}) from dead PID ${startMeta?.pid || 'unknown'}`)
      }
    }
  }

  // 2. Check daemon.lock & live /healthz
  if (lock) {
    const alive = isProcessAlive(lock.pid)
    let healthy = false
    let health = null
    if (alive && lock.port) {
      try {
        const res = await httpRequest({ port: lock.port, path: '/healthz', timeoutMs: 1200 })
        if (res.status === 200) {
          const parsed = JSON.parse(res.text)
          if (parsed?.ok && parsed.pid === lock.pid && resolve(parsed.homeDir || '') === resolve(homeDir)) {
            healthy = true
            health = parsed
          }
        }
      } catch {
        healthy = false
      }
    }

    if (!alive || !healthy) {
      if (fix) {
        removeLockFile(homeDir, lock.pid)
        fixed = true
      } else {
        issues.push(`Stale daemon.lock (pid=${lock.pid}, port=${lock.port}) — process is not reachable`)
      }
    } else {
      daemonInfo = {
        running: true,
        pid: health.pid,
        port: health.port,
        version: health.version || lock.version || null,
        origin: health.origin || lock.origin || null,
        plugins: health.plugins || [],
      }
      if (daemonInfo.version && compareSemver(PACK_VERSION, daemonInfo.version) > 0) {
        issues.push(`Running daemon v${daemonInfo.version} is older than installed CLI v${PACK_VERSION}`)
      }
    }
  }

  const status = issues.length > 0 ? 'warn' : 'ok'
  const detail = daemonInfo.running
    ? `Running pid=${daemonInfo.pid} at ${daemonInfo.origin} (v${daemonInfo.version || 'unknown'})` +
      (issues.length > 0 ? ` — ${issues.join('; ')}` : '')
    : (issues.length > 0
      ? issues.join('; ')
      : (fixed ? 'Cleaned stale lock files; daemon is ready to start cleanly' : 'Daemon is stopped (no stale locks)'))

  return {
    daemonInfo,
    lockPort: lock?.port || null,
    check: {
      id: 'daemon-lock',
      status,
      title: 'Local daemon & lock file health',
      detail,
      fixable: issues.length > 0,
      fixed,
      hint: issues.length > 0 ? 'Run `dsh-agent-pack doctor --fix` (or `dsh-agent-pack start --force` for version upgrade).' : '',
    },
  }
}

function probeTcpPort(port, timeoutMs = 500) {
  return new Promise((resolvePort) => {
    const socket = net.createConnection({ host: '127.0.0.1', port })
    let settled = false
    const finish = (occupied) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolvePort(occupied)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

async function checkDaemonPort(daemonInfo, lockPort) {
  const port = daemonInfo.running && daemonInfo.port ? daemonInfo.port : (lockPort || DEFAULT_PORT)
  const occupied = await probeTcpPort(port)
  if (daemonInfo.running) {
    return {
      id: 'daemon-port',
      status: occupied ? 'ok' : 'warn',
      title: 'Daemon port occupancy',
      detail: occupied
        ? `Port ${port} is served by the running daemon (pid=${daemonInfo.pid})`
        : `Daemon lock reports port ${port} but TCP probe could not connect`,
      fixable: false,
      fixed: false,
      hint: occupied ? '' : 'Restart the daemon with `dsh-agent-pack start --force`.',
    }
  }
  if (occupied) {
    return {
      id: 'daemon-port',
      status: 'warn',
      title: 'Daemon port occupancy',
      detail: `Port ${port} is occupied by another process while the daemon is stopped`,
      fixable: false,
      fixed: false,
      hint: `Stop the conflicting process or use another port: \`dsh-agent-pack start --port=${port + 1}\` (the daemon also falls back automatically when ${port} is busy).`,
    }
  }
  return {
    id: 'daemon-port',
    status: 'ok',
    title: 'Daemon port occupancy',
    detail: `Port ${port} is free`,
    fixable: false,
    fixed: false,
    hint: '',
  }
}

function checkOfflineVendor() {
  const indexHtmlPath = join(WEB_DIR, 'index.html')
  if (!existsSync(indexHtmlPath)) {
    return {
      id: 'offline-vendor',
      status: 'error',
      title: 'Offline Web Workbench React 18 vendor bundle',
      detail: `Missing ${indexHtmlPath}`,
      fixable: false,
      fixed: false,
      hint: 'Reinstall @hongmaple0820/dsh-agent-pack.',
    }
  }
  const html = readFileSync(indexHtmlPath, 'utf8')
  const reactSri = /REACT_SRI\s*=\s*'([^']+)'/.exec(html)?.[1]
  const domSri = /REACT_DOM_SRI\s*=\s*'([^']+)'/.exec(html)?.[1]
  const files = [
    ['react.production.min.js', reactSri],
    ['react-dom.production.min.js', domSri],
  ]
  const problems = []
  for (const [name, expected] of files) {
    const file = join(WEB_DIR, 'vendor', name)
    if (!existsSync(file)) {
      problems.push(`missing web/vendor/${name}`)
      continue
    }
    const buf = readFileSync(file)
    const actual = 'sha384-' + createHash('sha384').update(buf).digest('base64')
    if (expected && actual !== expected) {
      problems.push(`SRI mismatch on ${name}`)
    }
  }
  return {
    id: 'offline-vendor',
    status: problems.length === 0 ? 'ok' : 'error',
    title: 'Offline Web Workbench React 18 vendor bundle',
    detail: problems.length === 0
      ? 'Local React 18.3.1 UMD assets verified against SHA-384 SRI (100% offline-ready)'
      : problems.join('; '),
    fixable: false,
    fixed: false,
    hint: problems.length === 0 ? '' : 'Reinstall @hongmaple0820/dsh-agent-pack to restore web/vendor/*.js.',
  }
}

function checkPluginsConfig(homeDir, packagesRoot, fix) {
  const cfgPath = configFilePath(homeDir)
  const cfg = readJsonSafe(cfgPath)
  if (!cfg || !Array.isArray(cfg.plugins) || cfg.plugins.length === 0) {
    const hasWorkspace = existsSync(join(packagesRoot, 'dsh-remote', 'index.js'))
    return {
      id: 'plugins-health',
      status: hasWorkspace ? 'ok' : 'warn',
      title: 'Installed plugins & persistent data integrity',
      detail: hasWorkspace
        ? 'No custom plugins.json yet; workspace built-in plugins are available'
        : 'No plugins installed yet in standalone homeDir',
      fixable: false,
      fixed: false,
      hint: hasWorkspace ? '' : 'Run `dsh-agent-pack bootstrap` to install the 4 core plugins.',
    }
  }

  const broken = []
  const legacyMigrations = []
  let fixed = false

  const nextPlugins = []
  for (const p of cfg.plugins) {
    if (!p || typeof p.id !== 'string') continue
    if (p.path && !existsSync(resolve(p.path))) {
      broken.push(`${p.id} (missing path: ${p.path})`)
      if (fix) {
        fixed = true
        continue // prune dead ephemeral/moved path entry so next launch can cleanly reinstall
      }
    }
    if (p.id === 'remote' && p.path) {
      const legacyHosts = join(resolve(p.path), 'hosts.json')
      const targetHosts = join(pluginDataDir(homeDir, 'remote'), 'hosts.json')
      if (existsSync(legacyHosts) && !existsSync(targetHosts)) {
        if (fix) {
          try {
            ensureRuntimeDirs(homeDir)
            mkdirSync(dirname(targetHosts), { recursive: true })
            copyFileSync(legacyHosts, targetHosts)
            try { chmodSync(targetHosts, 0o600) } catch { /* ignore */ }
            fixed = true
          } catch {
            legacyMigrations.push(legacyHosts)
          }
        } else {
          legacyMigrations.push(legacyHosts)
        }
      }
    }
    nextPlugins.push(p)
  }

  if (fix && fixed && nextPlugins.length !== cfg.plugins.length) {
    writeJsonAtomic(cfgPath, { ...cfg, updatedAt: new Date().toISOString(), plugins: nextPlugins })
  }

  const issues = []
  if (broken.length > 0 && !fix) issues.push(`Missing plugin paths: ${broken.join(', ')}`)
  if (legacyMigrations.length > 0) issues.push(`Unmigrated legacy hosts.json: ${legacyMigrations.join(', ')}`)

  return {
    id: 'plugins-health',
    status: issues.length === 0 ? 'ok' : 'warn',
    title: 'Installed plugins & persistent data integrity',
    detail: issues.length === 0
      ? (fixed
        ? `Repaired plugin config / migrated legacy data (${nextPlugins.length} healthy entries)`
        : `${cfg.plugins.length} configured plugins verified on disk`)
      : issues.join('; '),
    fixable: issues.length > 0,
    fixed,
    hint: issues.length > 0 ? 'Run `dsh-agent-pack doctor --fix` to prune broken paths and migrate legacy data.' : '',
  }
}

function checkSsh2Runtime(packagesRoot) {
  const candidates = [
    join(packagesRoot, 'dsh-remote', 'package.json'),
    join(PACK_DIR, 'package.json'),
  ]
  let resolvedPath = null
  for (const base of candidates) {
    if (!existsSync(base)) continue
    try {
      const req = createRequire(base)
      resolvedPath = req.resolve('ssh2')
      break
    } catch {
      /* try next */
    }
  }
  return {
    id: 'ssh2-runtime',
    status: resolvedPath ? 'ok' : 'warn',
    title: 'SSH runtime dependency (ssh2) for dsh-remote',
    detail: resolvedPath ? `Resolvable at ${resolvedPath}` : 'ssh2 not resolved from local workspace (will be installed with @hongmaple0820/dsh-remote)',
    fixable: false,
    fixed: false,
    hint: resolvedPath ? '' : 'Install @hongmaple0820/dsh-remote via npm or run `npm install` in workspace.',
  }
}

async function checkRegistryConnectivity(registry, fetchImpl) {
  const reg = validateRegistryUrl(registry || DEFAULT_REGISTRY)
  const started = Date.now()
  try {
    const res = await fetchImpl(`${reg}/@hongmaple0820/dsh-agent-pack/latest`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    })
    const ms = Date.now() - started
    const ok = res.status === 200 || res.status === 404
    return {
      id: 'registry-network',
      status: ok ? 'ok' : 'warn',
      title: 'npm registry connectivity',
      detail: `${reg} responded HTTP ${res.status} in ${ms}ms`,
      fixable: false,
      fixed: false,
      hint: ok ? '' : 'Switch to https://registry.npmmirror.com if official npmjs is slow or blocked.',
    }
  } catch (err) {
    return {
      id: 'registry-network',
      status: 'warn',
      title: 'npm registry connectivity',
      detail: `Failed to reach ${reg}: ${err?.message || err}`,
      fixable: false,
      fixed: false,
      hint: 'Check network/proxy or use `--registry=https://registry.npmmirror.com`.',
    }
  }
}

function isRegularFile(file) {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

function hostConfigFiles(def, hostInfo) {
  if (def.format === 'orca-native-plugin') {
    if (!def.pluginsDir) return []
    let bundleNames = []
    if (Array.isArray(hostInfo?.installedBundles) && hostInfo.installedBundles.length > 0) {
      bundleNames = hostInfo.installedBundles
    } else {
      try {
        bundleNames = readdirSync(def.pluginsDir, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && VALID_BUNDLE_NAMES.has(entry.name))
          .map((entry) => entry.name)
      } catch {
        bundleNames = []
      }
    }
    return bundleNames
      .map((bundle) => join(def.pluginsDir, bundle, 'orca-plugin.json'))
      .filter((file) => isRegularFile(file))
  }
  return [
    def.configPath,
    def.settingsPath,
    def.mcpConfigPath,
    def.libraryPath,
    def.desktopProfilePatchPath,
    def.desktopProfilePkgPath,
  ].filter(Boolean)
}

export function checkHostBackups({ userHome, platform, env, fix, hosts, backupFn = backupFileIfExists }) {
  const definitions = getHostDefinitions({ userHome, platform, env })
  const hostById = new Map((hosts || []).map((h) => [h.id, h]))
  const connectedIds = new Set((hosts || []).filter((h) => h.anyConnected || h.connected).map((h) => h.id))
  const connectedDefs = definitions.filter((d) => connectedIds.has(d.id))
  if (connectedDefs.length === 0) {
    return {
      id: 'host-backups',
      status: 'ok',
      title: 'Host config backups',
      detail: 'No connected hosts yet — nothing to back up',
      fixable: false,
      fixed: false,
      hint: '',
    }
  }

  const present = []
  const missing = []
  let created = 0
  for (const def of connectedDefs) {
    const hostInfo = hostById.get(def.id)
    for (const file of hostConfigFiles(def, hostInfo)) {
      if (!isRegularFile(file)) continue
      let names = []
      try {
        names = readdirSync(dirname(file)).filter((n) => n.startsWith(`${basename(file)}.dsh-backup.`))
      } catch {
        names = []
      }
      if (names.length > 0) {
        present.push({ file, latest: join(dirname(file), names.sort().at(-1)), count: names.length })
        continue
      }
      if (fix) {
        try {
          const backupPath = backupFn(file)
          if (backupPath) {
            created += 1
            present.push({ file, latest: backupPath, count: 1 })
            continue
          }
        } catch {
          /* fall through to missing */
        }
      }
      missing.push(file)
    }
  }

  const fixed = created > 0
  const status = missing.length > 0 ? 'warn' : 'ok'
  const detail = missing.length > 0
    ? `Connected host configs without a backup (${missing.length}): ${missing.join(', ')}`
    : (created > 0
      ? `Created ${created} host config backup(s); ${present.length} config(s) protected`
      : `${present.length} host config backup(s) verified for ${connectedDefs.length} connected host(s)`)
  return {
    id: 'host-backups',
    status,
    title: 'Host config backups',
    detail,
    fixable: missing.length > 0,
    fixed,
    hint: missing.length > 0
      ? 'Run `dsh-agent-pack doctor --fix` to snapshot connected host configs (backups stay next to each config as *.dsh-backup.<timestamp>).'
      : '',
  }
}

export async function runDoctor({
  homeDir: rawHome,
  packagesRoot = WORKSPACE_PACKAGES_DIR,
  fix = false,
  registry = DEFAULT_REGISTRY,
  probeNetwork = false,
  fetchImpl = globalThis.fetch,
  userHome,
  platform,
  env,
} = {}) {
  const homeDir = resolveHomeDir(rawHome)
  const checks = []
  const hosts = detectAgentHosts({ userHome, platform, env })

  checks.push(checkNodeRuntime())
  checks.push(checkHomeDirs(homeDir, fix))
  const daemonRes = await checkDaemonAndLocks(homeDir, fix)
  checks.push(daemonRes.check)
  checks.push(await checkDaemonPort(daemonRes.daemonInfo, daemonRes.lockPort))
  checks.push(checkOfflineVendor())
  checks.push(checkPluginsConfig(homeDir, packagesRoot, fix))
  checks.push(checkSsh2Runtime(packagesRoot))
  checks.push(checkHostBackups({ userHome, platform, env, fix, hosts }))

  const platformStatus = inspectAllPlatforms({ userHome, platform, env, packagesRoot, homeDir })
  const detectedCount = hosts.filter((h) => h.detected).length
  const connectedCount = hosts.filter((h) => h.anyConnected || h.connected).length
  const nativeConnected = hosts.filter((h) => h.kind === 'native-plugin' && (h.anyConnected || h.connected)).length
  const mcpConnected = hosts.filter((h) => h.kind === 'mcp-connector' && (h.anyConnected || h.connected)).length
  const driftedCount = platformStatus.summary.drifted
  const hostStatus = driftedCount > 0 ? 'warn' : (detectedCount === 0 || connectedCount > 0 ? 'ok' : 'warn')
  checks.push({
    id: 'hosts-detected',
    status: hostStatus,
    title: 'Multi-Agent host integrations',
    detail: `${detectedCount} Agent host(s) detected on this machine, ${connectedCount} active (${nativeConnected} native plugin, ${mcpConnected} MCP connector${driftedCount > 0 ? `, ${driftedCount} drifted` : ''})`,
    fixable: detectedCount > connectedCount || driftedCount > 0,
    fixed: false,
    hint: driftedCount > 0
      ? 'Run `dsh-agent-pack update-platforms` to sync drifted native plugin bundles in-place.'
      : (detectedCount > connectedCount ? 'Run `dsh-agent-pack connect` to install native plugins & connect MCP hosts (local-first).' : ''),
  })

  if (probeNetwork) {
    checks.push(await checkRegistryConnectivity(registry, fetchImpl))
  }

  const summary = {
    ok: checks.filter((c) => c.status === 'ok').length,
    warn: checks.filter((c) => c.status === 'warn').length,
    error: checks.filter((c) => c.status === 'error').length,
    fixed: checks.filter((c) => c.fixed).length,
  }

  return {
    ok: summary.error === 0,
    version: PACK_VERSION,
    homeDir,
    daemon: daemonRes.daemonInfo,
    summary,
    checks,
    hosts,
    checkedAt: new Date().toISOString(),
  }
}
