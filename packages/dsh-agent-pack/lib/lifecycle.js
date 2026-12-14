import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { isIP } from 'node:net'
import { dirname, join, resolve, sep } from 'node:path'
import { WORKSPACE_PACKAGES_DIR, pluginDataDir, readJsonSafe, writeJsonAtomic } from './paths.js'

export const DEFAULT_REGISTRY = 'https://registry.npmjs.org'
export const NPMMIRROR_REGISTRY = 'https://registry.npmmirror.com'

// Strict npm package specifier validator (rejects flags like `-x`, URLs, git refs, shell metacharacters).
const VALID_NPM_NAME_RE = /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?[a-z0-9][a-z0-9._-]{0,127}$/
const VALID_VERSION_TAG_RE = /^[a-z0-9][a-z0-9._+-]{0,63}$/i

export const CATALOG_PLUGINS = Object.freeze([
  {
    id: 'aihot',
    dirName: 'dsh-aihot',
    packageName: '@hongmaple0820/dsh-aihot',
    category: 'info',
    title: { zh: 'AI 热点资讯雷达', en: 'AIHot News & Radar' },
    description: {
      zh: 'AIHot 最新/热门/专题/深度/周报月报、正文免跳出阅读、免费额度卡册、大模型重置日历与排行榜。',
      en: 'AIHot latest/hot/daily/weekly/monthly digests, inline reader, free quota cards, reset calendar, and leaderboards.',
    },
    tags: ['ai-news', 'calendar', 'read-only'],
  },
  {
    id: 'remote',
    dirName: 'dsh-remote',
    packageName: '@hongmaple0820/dsh-remote',
    category: 'ops',
    title: { zh: '远程运维工作台', en: 'Remote Ops Workbench' },
    description: {
      zh: 'SSH 执行、10 台并发巡检、SFTP 在线编辑与分块上传下载、本地端口转发、多标签 PTY 与 noVNC 远程桌面。',
      en: 'SSH exec, cluster commands, SFTP browser/editor, port forwarding, multi-tab PTY terminal, and embedded noVNC.',
    },
    tags: ['ssh', 'sftp', 'pty', 'novnc'],
  },
  {
    id: 'wxmp',
    dirName: 'dsh-wxmp',
    packageName: '@hongmaple0820/dsh-wxmp',
    category: 'content',
    title: { zh: '微信公众号追踪雷达', en: 'WeChat MP Tracker' },
    description: {
      zh: '免登录合集直采、全网热文探测、全文 Markdown 解析、关注词雷达、每日早报、7 种格式导出与 Webhook 推送。',
      en: 'Login-free album subscriptions, trending discovery, full Markdown parser, watch radar, daily briefing, 7-format export.',
    },
    tags: ['wechat', 'rss', 'radar', 'export'],
  },
  {
    id: 'cicd',
    dirName: 'dsh-cicd',
    packageName: '@hongmaple0820/dsh-cicd',
    category: 'devops',
    title: { zh: '本地优先轻量 CI/CD', en: 'Local-First CI/CD' },
    description: {
      zh: 'pipe.yml 编排与三栏预览、本地/云端 Runner v2 构建、CAS 制品库、5 种发布策略、一键回滚、RBAC 与审计链。',
      en: 'pipe.yml DAG pipelines, local & Runner v2 builds, CAS artifacts, canary/rollback deploys, RBAC, and hash-chain audit.',
    },
    tags: ['ci-cd', 'deploy', 'pipeline', 'rbac'],
  },
])

export const DEFAULT_AUTO_UPDATE_SETTINGS = Object.freeze({
  enabled: true,
  mode: 'notify', // 'notify' | 'patch-minor' | 'all'
  intervalHours: 6, // 1 | 6 | 12 | 24
  registry: DEFAULT_REGISTRY,
})

/* ---------------------------------------------------------------- Semver */

export function parseSemver(raw) {
  const clean = String(raw || '').trim().replace(/^v/i, '')
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(clean)
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
    raw: clean,
  }
}

export function compareSemver(a, b) {
  const pa = typeof a === 'string' ? parseSemver(a) : a
  const pb = typeof b === 'string' ? parseSemver(b) : b
  if (!pa && !pb) return 0
  if (!pa) return -1
  if (!pb) return 1
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1
  if (pa.prerelease.length === 0 && pb.prerelease.length > 0) return 1
  if (pa.prerelease.length > 0 && pb.prerelease.length === 0) return -1
  const maxLen = Math.max(pa.prerelease.length, pb.prerelease.length)
  for (let i = 0; i < maxLen; i++) {
    const ia = pa.prerelease[i]
    const ib = pb.prerelease[i]
    if (ia === undefined) return -1
    if (ib === undefined) return 1
    if (ia === ib) continue
    const na = /^\d+$/.test(ia) ? Number(ia) : null
    const nb = /^\d+$/.test(ib) ? Number(ib) : null
    if (na !== null && nb !== null) return na > nb ? 1 : -1
    if (na !== null) return -1
    if (nb !== null) return 1
    return ia > ib ? 1 : -1
  }
  return 0
}

export function classifyUpdateKind(currentVersion, latestVersion) {
  const cur = parseSemver(currentVersion)
  const lat = parseSemver(latestVersion)
  if (!cur || !lat || compareSemver(lat, cur) <= 0) return 'none'
  if (lat.major > cur.major) return 'major'
  if (lat.minor > cur.minor) return 'minor'
  return 'patch'
}

export function shouldAutoApply(mode, updateKind) {
  if (updateKind === 'none') return false
  if (mode === 'all') return true
  if (mode === 'patch-minor') return updateKind === 'patch' || updateKind === 'minor'
  return false
}

/* ---------------------------------------------------------------- Validation */

export function parseNpmSpec(rawSpec) {
  const trimmed = String(rawSpec || '').trim()
  if (!trimmed || trimmed.length > 214) {
    throw new Error('Package specifier is empty or too long')
  }
  if (trimmed.startsWith('-') || trimmed.includes('..') || /\s/.test(trimmed)) {
    throw new Error(`Invalid npm package specifier: "${trimmed}"`)
  }
  let name = trimmed
  let version = 'latest'
  const lastAt = trimmed.lastIndexOf('@')
  if (lastAt > 0) {
    name = trimmed.slice(0, lastAt)
    version = trimmed.slice(lastAt + 1)
  }
  if (!VALID_NPM_NAME_RE.test(name)) {
    throw new Error(`Invalid npm package name: "${name}"`)
  }
  if (!VALID_VERSION_TAG_RE.test(version)) {
    throw new Error(`Invalid version or dist-tag: "${version}"`)
  }
  return { name, version, spec: `${name}@${version}` }
}

function isPrivateOrLoopbackHost(hostname) {
  const h = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase()
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true
  const ipVer = isIP(h)
  if (ipVer === 4) {
    const parts = h.split('.').map(Number)
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true
    if (parts[0] === 169 && parts[1] === 254) return true
    if (parts[0] === 192 && parts[1] === 168) return true
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true
  } else if (ipVer === 6) {
    if (h === '::1' || h === '::' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('::ffff:')) {
      return true
    }
  }
  return false
}

export function validateRegistryUrl(rawUrl, { allowLoopback = false } = {}) {
  const str = String(rawUrl || DEFAULT_REGISTRY).trim().replace(/\/+$/, '')
  let parsed
  try {
    parsed = new URL(str)
  } catch {
    throw new Error(`Invalid registry URL: "${str}"`)
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Registry URL must not contain credentials, query strings, or fragments')
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  const isLoopback = host === '127.0.0.1' || host === 'localhost' || host === '::1'
  if (allowLoopback && isLoopback && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) {
    return str
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Registry URL must use https://')
  }
  if (isPrivateOrLoopbackHost(host)) {
    throw new Error('Registry URL must not target loopback or private network addresses')
  }
  return str
}

export function derivePluginIdFromPackage(pkgName) {
  const base = String(pkgName || '').split('/').pop() || 'plugin'
  const stripped = base.replace(/^dsh-/, '').replace(/[^a-z0-9_-]/gi, '-').toLowerCase()
  return stripped || 'plugin'
}

/* ---------------------------------------------------------------- Safe npm runner */

function resolveNpmCliScript() {
  const candidates = []
  if (process.env.npm_execpath && process.env.npm_execpath.endsWith('.js')) {
    candidates.push(process.env.npm_execpath)
  }
  candidates.push(
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(dirname(process.execPath), '..', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  )
  for (const c of candidates) {
    if (c && existsSync(c)) return c
  }
  return null
}

/**
 * Runs npm inside an isolated versioned slot WITHOUT shell interpolation and with `--ignore-scripts`.
 * Invokes `node <npm-cli.js>` directly (never `npm.cmd` with `shell: false`, avoiding Windows EINVAL).
 */
export function runIsolatedNpm({ cwd, args, timeoutMs = 120_000 }) {
  mkdirSync(cwd, { recursive: true })
  const pkgFile = join(cwd, 'package.json')
  if (!existsSync(pkgFile)) {
    writeFileSync(pkgFile, JSON.stringify({
      name: 'dsh-agent-pack-plugin-slot',
      version: '1.0.0',
      private: true,
      dependencies: {},
    }, null, 2) + '\n', 'utf8')
  }

  const npmCli = resolveNpmCliScript()
  if (process.platform === 'win32' && !npmCli) {
    return Promise.reject(new Error('Could not locate npm-cli.js alongside Node.js executable; please ensure npm is installed with Node.'))
  }
  const execCmd = npmCli ? process.execPath : 'npm'
  const execArgs = npmCli ? [npmCli, ...args] : args

  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(execCmd, execArgs, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        npm_config_audit: 'false',
        npm_config_fund: 'false',
        npm_config_update_notifier: 'false',
      },
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        try { child.kill() } catch { /* ignore */ }
        rejectRun(new Error(`npm ${args[0]} timed out after ${Math.round(timeoutMs / 1000)}s`))
      }
    }, timeoutMs)

    child.stdout.on('data', (c) => { stdout += c.toString('utf8').slice(0, 64 * 1024 - stdout.length) })
    child.stderr.on('data', (c) => { stderr += c.toString('utf8').slice(0, 64 * 1024 - stderr.length) })
    child.on('error', (err) => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        rejectRun(err)
      }
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code === 0) {
        resolveRun({ code, stdout, stderr })
      } else {
        const msg = (stderr || stdout || `npm exited with code ${code}`).trim().split('\n').slice(-4).join(' | ')
        rejectRun(new Error(`npm ${args[0]} failed: ${msg}`))
      }
    })
  })
}

export function resolveInstalledPackageDir(slotDir, packageName) {
  const base = resolve(slotDir, 'node_modules')
  const target = resolve(base, ...packageName.split('/'))
  if (!target.startsWith(base + sep)) {
    throw new Error(`Refusing out-of-bounds package path for ${packageName}`)
  }
  return target
}

function makeVersionSlotDir(versionsDir, packageName, versionHint) {
  const slug = `${packageName}-${versionHint}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    .replace(/[^a-z0-9._-]/gi, '_')
  const target = resolve(versionsDir, slug)
  if (!target.startsWith(versionsDir + sep)) {
    throw new Error('Invalid version slot directory')
  }
  return target
}

function safeRemoveSlot(versionsDir, slotDir) {
  if (!slotDir) return false
  const resolved = resolve(slotDir)
  if (!resolved.startsWith(versionsDir + sep)) return false
  try {
    if (existsSync(resolved)) rmSync(resolved, { recursive: true, force: true })
    return true
  } catch {
    return false
  }
}

/* ---------------------------------------------------------------- Registry lookup */

export async function fetchLatestPackageMetadata({
  packageName,
  registry = DEFAULT_REGISTRY,
  fetchImpl = globalThis.fetch,
  timeoutMs = 8000,
  allowLoopback = false,
}) {
  const parsedName = parseNpmSpec(packageName).name
  const safeRegistry = validateRegistryUrl(registry, { allowLoopback })
  const encodedName = parsedName.startsWith('@')
    ? `@${encodeURIComponent(parsedName.slice(1))}`.replace('%2F', '/')
    : encodeURIComponent(parsedName)
  const url = `${safeRegistry}/${encodedName}/latest`
  // Disallow HTTP redirects to prevent HTTPS -> internal HTTP SSRF bypasses.
  const res = await fetchImpl(url, {
    method: 'GET',
    redirect: 'error',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (res.status === 404) {
    return { found: false, packageName: parsedName, latestVersion: null }
  }
  if (!res.ok) {
    throw new Error(`Registry returned HTTP ${res.status} for ${parsedName}`)
  }
  const data = await res.json()
  return {
    found: true,
    packageName: parsedName,
    latestVersion: typeof data?.version === 'string' ? data.version : null,
    description: typeof data?.description === 'string' ? data.description : '',
    homepage: typeof data?.homepage === 'string' ? data.homepage : '',
  }
}

/* ---------------------------------------------------------------- Lifecycle & Auto-Update Manager */

export function createLifecycleManager({
  homeDir,
  packagesRoot = WORKSPACE_PACKAGES_DIR,
  pluginManager,
  fetchImpl = globalThis.fetch,
  npmRunner = runIsolatedNpm,
  allowLoopbackRegistry = false,
}) {
  const installedDir = resolve(homeDir, 'installed')
  const versionsDir = resolve(installedDir, 'versions')
  const storageRoot = resolve(homeDir, 'data', 'storage')
  const stateFile = resolve(homeDir, 'lifecycle.json')
  mkdirSync(versionsDir, { recursive: true })

  let state = loadState()
  let mutationChain = Promise.resolve()
  let activeOps = 0
  let schedulerStarted = false
  let scheduleTimer = null
  let initialTimer = null

  function serializeMutation(fn) {
    const next = mutationChain.catch(() => {}).then(async () => {
      activeOps++
      try {
        return await fn()
      } finally {
        activeOps--
      }
    })
    mutationChain = next
    return next
  }

  function loadState() {
    const saved = readJsonSafe(stateFile) || {}
    const rawAuto = saved.autoUpdate || {}
    const intervalHours = [1, 6, 12, 24].includes(Number(rawAuto.intervalHours))
      ? Number(rawAuto.intervalHours)
      : DEFAULT_AUTO_UPDATE_SETTINGS.intervalHours
    const mode = ['notify', 'patch-minor', 'all'].includes(rawAuto.mode)
      ? rawAuto.mode
      : DEFAULT_AUTO_UPDATE_SETTINGS.mode
    let registry = DEFAULT_AUTO_UPDATE_SETTINGS.registry
    try {
      if (rawAuto.registry) registry = validateRegistryUrl(rawAuto.registry, { allowLoopback: allowLoopbackRegistry })
    } catch {
      registry = DEFAULT_AUTO_UPDATE_SETTINGS.registry
    }
    return {
      autoUpdate: {
        enabled: typeof rawAuto.enabled === 'boolean' ? rawAuto.enabled : DEFAULT_AUTO_UPDATE_SETTINGS.enabled,
        mode,
        intervalHours,
        registry,
      },
      lastCheckedAt: saved.lastCheckedAt || null,
      availableUpdates: (saved.availableUpdates && typeof saved.availableUpdates === 'object') ? saved.availableUpdates : {},
      history: Array.isArray(saved.history) ? saved.history.slice(-60) : [],
    }
  }

  function saveState() {
    writeJsonAtomic(stateFile, state)
  }

  function recordHistory(entry) {
    state.history.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      at: new Date().toISOString(),
      ...entry,
    })
    if (state.history.length > 60) state.history.length = 60
    saveState()
  }

  function getSettings() {
    return {
      autoUpdate: { ...state.autoUpdate },
      lastCheckedAt: state.lastCheckedAt,
      availableUpdates: { ...state.availableUpdates },
      history: [...state.history],
      installedDir,
      busy: activeOps > 0,
    }
  }

  function updateAutoUpdateSettings(patch = {}) {
    const next = { ...state.autoUpdate }
    if (typeof patch.enabled === 'boolean') next.enabled = patch.enabled
    if (typeof patch.mode === 'string') {
      if (!['notify', 'patch-minor', 'all'].includes(patch.mode)) {
        throw new Error(`Invalid auto-update mode: ${patch.mode}`)
      }
      next.mode = patch.mode
    }
    if (patch.intervalHours !== undefined) {
      const h = Number(patch.intervalHours)
      if (![1, 6, 12, 24].includes(h)) {
        throw new Error('intervalHours must be one of 1, 6, 12, 24')
      }
      next.intervalHours = h
    }
    if (typeof patch.registry === 'string') {
      next.registry = validateRegistryUrl(patch.registry, { allowLoopback: allowLoopbackRegistry })
    }
    state.autoUpdate = next
    saveState()
    if (schedulerStarted) reschedule()
    return getSettings()
  }

  function resolveSlotDirFromPkgDir(pkgDir) {
    if (!pkgDir) return null
    const resolved = resolve(pkgDir)
    if (!resolved.startsWith(versionsDir + sep)) return null
    const rel = resolved.slice(versionsDir.length + 1)
    const slotName = rel.split(sep)[0]
    return slotName ? resolve(versionsDir, slotName) : null
  }

  async function installPluginInner({ source = 'npm', spec, id, path: localPath, packageName: explicitPkgName, toolProfile = 'core', registry }) {
    // 1. Restore a built-in workspace plugin directly from local repo packages/
    if (source === 'workspace') {
      const cat = CATALOG_PLUGINS.find((c) => c.id === id)
      if (!cat) throw new Error(`Unknown workspace catalog plugin: ${id}`)
      const wsDir = resolve(packagesRoot, cat.dirName)
      if (!existsSync(join(wsDir, 'index.js'))) {
        throw new Error(`Workspace package not found at ${wsDir}`)
      }
      const plugin = await pluginManager.registerPlugin({
        id: cat.id,
        path: wsDir,
        packageName: cat.packageName,
        sourceType: 'workspace',
        enabled: true,
        toolProfile,
        allowReplaceBuiltin: true,
      })
      if (plugin.status === 'error') {
        await pluginManager.unregisterPlugin(plugin.id).catch(() => {})
        throw new Error(plugin.error || `Failed to mount workspace plugin ${cat.id}`)
      }
      delete state.availableUpdates[plugin.id]
      recordHistory({
        action: 'install',
        sourceType: 'workspace',
        pluginId: plugin.id,
        packageName: plugin.packageName,
        toVersion: plugin.version,
        ok: true,
        message: `Restored built-in workspace plugin ${cat.id} (v${plugin.version})`,
      })
      return plugin
    }

    // 2. Link a local development directory (never copies or deletes source)
    if (source === 'local') {
      if (!localPath) throw new Error('Local plugin path is required')
      const resolvedDir = resolve(localPath)
      const pkg = readJsonSafe(join(resolvedDir, 'package.json')) || {}
      const pluginId = (id && String(id).trim()) || derivePluginIdFromPackage(pkg.name || resolvedDir.split(/[\\/]/).pop())
      const plugin = await pluginManager.registerPlugin({
        id: pluginId,
        path: resolvedDir,
        sourceType: 'local',
        enabled: true,
        toolProfile,
      })
      if (plugin.status === 'error') {
        await pluginManager.unregisterPlugin(plugin.id).catch(() => {})
        throw new Error(plugin.error || `Failed to mount local plugin from ${resolvedDir}`)
      }
      recordHistory({
        action: 'install',
        sourceType: 'local',
        pluginId: plugin.id,
        packageName: plugin.packageName,
        toVersion: plugin.version,
        ok: true,
        message: `Mounted local plugin from ${resolvedDir}`,
      })
      return plugin
    }

    // 2b. Mount an npx-executed standalone package so it participates in checkUpdates & seamless npm-slot upgrades.
    if (source === 'npx') {
      if (!localPath) throw new Error('npx plugin path is required')
      const resolvedDir = resolve(localPath)
      const pkg = readJsonSafe(join(resolvedDir, 'package.json')) || {}
      const resolvedPkgName = explicitPkgName || pkg.name || (id ? `@hongmaple0820/dsh-${id}` : null)
      const parsedPkg = resolvedPkgName ? parseNpmSpec(resolvedPkgName) : null
      const pluginId = (id && String(id).trim()) || derivePluginIdFromPackage(parsedPkg?.name || resolvedDir.split(/[\\/]/).pop())
      const plugin = await pluginManager.registerPlugin({
        id: pluginId,
        path: resolvedDir,
        packageName: parsedPkg?.name || pkg.name || pluginId,
        sourceType: 'npx',
        enabled: true,
        toolProfile,
        allowReplaceBuiltin: true,
      })
      if (plugin.status === 'error') {
        await pluginManager.unregisterPlugin(plugin.id).catch(() => {})
        throw new Error(plugin.error || `Failed to mount npx plugin from ${resolvedDir}`)
      }
      delete state.availableUpdates[plugin.id]
      recordHistory({
        action: 'install',
        sourceType: 'npx',
        pluginId: plugin.id,
        packageName: plugin.packageName,
        toVersion: plugin.version,
        ok: true,
        message: `Mounted standalone npx package ${plugin.packageName}@${plugin.version}`,
      })
      return plugin
    }

    if (source !== 'npm') {
      throw new Error(`Unsupported install source: ${source}`)
    }

    // 3. Isolated version-slot npm install (`--ignore-scripts` + `--` end-of-options)
    const parsed = parseNpmSpec(spec)
    const reg = validateRegistryUrl(registry || state.autoUpdate.registry, { allowLoopback: allowLoopbackRegistry })
    const slotDir = makeVersionSlotDir(versionsDir, parsed.name, parsed.version)

    try {
      await npmRunner({
        cwd: slotDir,
        args: ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--registry', reg, '--save-exact', '--', parsed.spec],
      })
      const pkgDir = resolveInstalledPackageDir(slotDir, parsed.name)
      if (!existsSync(join(pkgDir, 'index.js'))) {
        throw new Error(`Package ${parsed.name} does not contain a valid plugin entry (index.js)`)
      }
      const pkgJson = readJsonSafe(join(pkgDir, 'package.json')) || {}
      const pluginId = (id && String(id).trim()) || derivePluginIdFromPackage(parsed.name)
      const existing = pluginManager.getPlugin(pluginId)
      const prevSlot = existing?.sourceType === 'npm' ? resolveSlotDirFromPkgDir(existing.dir) : null

      const plugin = await pluginManager.registerPlugin({
        id: pluginId,
        path: pkgDir,
        packageName: parsed.name,
        sourceType: 'npm',
        enabled: true,
        toolProfile,
        allowReplaceBuiltin: true,
      })
      if (plugin.status === 'error') {
        await pluginManager.unregisterPlugin(plugin.id).catch(() => {})
        throw new Error(plugin.error || `Plugin ${parsed.name} failed to initialize`)
      }

      if (prevSlot && prevSlot !== slotDir) safeRemoveSlot(versionsDir, prevSlot)
      delete state.availableUpdates[plugin.id]
      recordHistory({
        action: 'install',
        sourceType: 'npm',
        pluginId: plugin.id,
        packageName: parsed.name,
        toVersion: pkgJson.version || plugin.version,
        ok: true,
        message: `Installed ${parsed.name}@${pkgJson.version || parsed.version}`,
      })
      return plugin
    } catch (error) {
      // Clean up orphaned slot directory on any install/mount failure
      safeRemoveSlot(versionsDir, slotDir)
      recordHistory({
        action: 'install',
        sourceType: 'npm',
        pluginId: (id && String(id).trim()) || derivePluginIdFromPackage(parsed.name),
        packageName: parsed.name,
        toVersion: parsed.version,
        ok: false,
        message: error?.message || String(error),
      })
      throw error
    }
  }

  async function uninstallPluginInner(pluginId, { purgeData = false } = {}) {
    const rec = pluginManager.getPlugin(pluginId)
    if (!rec) throw new Error(`Unknown plugin: ${pluginId}`)
    const snapshot = {
      id: rec.id,
      packageName: rec.packageName,
      version: rec.version,
      sourceType: rec.sourceType || 'workspace',
      dir: rec.dir,
    }

    await pluginManager.unregisterPlugin(pluginId)
    delete state.availableUpdates[snapshot.id]

    let removedFiles = false
    if (snapshot.sourceType === 'npm') {
      const slotDir = resolveSlotDirFromPkgDir(snapshot.dir)
      if (slotDir) {
        removedFiles = safeRemoveSlot(versionsDir, slotDir)
      }
      if (!removedFiles && snapshot.packageName) {
        // Legacy fallback if an older install lived directly in `installedDir`
        const validated = parseNpmSpec(snapshot.packageName)
        await npmRunner({
          cwd: installedDir,
          args: ['uninstall', '--ignore-scripts', '--no-audit', '--no-fund', '--', validated.name],
        })
        removedFiles = true
      }
    }

    let purgedData = false
    if (purgeData) {
      let allRemoved = true
      const safeFile = `${String(snapshot.id).replace(/[^a-zA-Z0-9._-]/g, '_')}.sqlite3`
      const dbPath = resolve(storageRoot, safeFile)
      if (dbPath.startsWith(storageRoot + sep)) {
        for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
          if (existsSync(f)) {
            try { rmSync(f, { force: true }) } catch { allRemoved = false }
          }
        }
      }
      const pluginsDataRoot = resolve(homeDir, 'data', 'plugins')
      const pDataDir = pluginDataDir(homeDir, snapshot.id)
      if (pDataDir.startsWith(pluginsDataRoot + sep) && existsSync(pDataDir)) {
        try { rmSync(pDataDir, { recursive: true, force: true }) } catch { allRemoved = false }
      }
      purgedData = allRemoved
    }

    recordHistory({
      action: 'uninstall',
      sourceType: snapshot.sourceType,
      pluginId: snapshot.id,
      packageName: snapshot.packageName,
      fromVersion: snapshot.version,
      ok: true,
      message: snapshot.sourceType === 'npm'
        ? `Uninstalled npm package ${snapshot.packageName}${purgedData ? ' (data purged)' : ''}`
        : `Unmounted ${snapshot.sourceType} plugin (source files preserved on disk)`,
    })

    return {
      uninstalled: true,
      pluginId: snapshot.id,
      sourceType: snapshot.sourceType,
      removedFiles,
      purgedData,
    }
  }

  async function checkUpdatesInner({ registry } = {}) {
    const reg = validateRegistryUrl(registry || state.autoUpdate.registry, { allowLoopback: allowLoopbackRegistry })
    const snapshot = pluginManager.listPlugins().map((p) => ({
      id: p.id,
      packageName: p.packageName,
      version: p.version,
      sourceType: p.sourceType,
    }))

    const fetched = await Promise.all(
      snapshot.map(async (p) => {
        if (!p.packageName || p.sourceType === 'local') {
          return {
            pluginId: p.id,
            packageName: p.packageName,
            currentVersion: p.version,
            latestVersion: p.version,
            hasUpdate: false,
            updateKind: 'none',
            sourceType: p.sourceType,
            checkedAt: new Date().toISOString(),
          }
        }
        try {
          const meta = await fetchLatestPackageMetadata({
            packageName: p.packageName,
            registry: reg,
            fetchImpl,
            allowLoopback: allowLoopbackRegistry,
          })
          const latest = meta.found && meta.latestVersion ? meta.latestVersion : p.version
          const updateKind = classifyUpdateKind(p.version, latest)
          return {
            pluginId: p.id,
            packageName: p.packageName,
            currentVersion: p.version,
            latestVersion: latest,
            hasUpdate: updateKind !== 'none',
            updateKind,
            sourceType: p.sourceType,
            checkedAt: new Date().toISOString(),
          }
        } catch (err) {
          return {
            pluginId: p.id,
            packageName: p.packageName,
            currentVersion: p.version,
            latestVersion: null,
            hasUpdate: false,
            updateKind: 'none',
            sourceType: p.sourceType,
            error: err?.message || String(err),
            checkedAt: new Date().toISOString(),
          }
        }
      }),
    )

    // Merge only for plugins that are still installed at the same version (never resurrect stale entries).
    const nextUpdates = {}
    for (const item of fetched) {
      const live = pluginManager.getPlugin(item.pluginId)
      if (!live) continue
      if (live.version !== item.currentVersion) continue
      nextUpdates[item.pluginId] = item
    }

    state.lastCheckedAt = new Date().toISOString()
    state.availableUpdates = nextUpdates
    saveState()
    return {
      checkedAt: state.lastCheckedAt,
      registry: reg,
      updates: nextUpdates,
      updatableCount: Object.values(nextUpdates).filter((u) => u.hasUpdate).length,
    }
  }

  /**
   * Version-isolated upgrade:
   *  1. Installs target version into a brand-new `versions/<pkg>-<ver>-<ts>/` slot so ALL relative ESM
   *     submodules (`./lib/*.js`) load fresh without Node ESM cache staleness.
   *  2. If `npm install` fails BEFORE touching the running plugin, cleans up the new slot and throws
   *     without disturbing the live plugin.
   *  3. If mounting the new version fails, instantly switches back to the untouched previous directory
   *     (zero network required!) and verifies `status === 'active'` before reporting `rolledBack: true`.
   */
  async function updatePluginInner(pluginId, { targetVersion = 'latest', registry, trigger = 'manual' } = {}) {
    const rec = pluginManager.getPlugin(pluginId)
    if (!rec) throw new Error(`Unknown plugin: ${pluginId}`)
    if (rec.sourceType === 'local') {
      throw new Error(`Plugin "${pluginId}" is linked from a local directory; edit locally and click Reload.`)
    }
    if (!rec.packageName) {
      throw new Error(`Plugin "${pluginId}" has no npm packageName`)
    }

    const parsed = parseNpmSpec(`${rec.packageName}@${targetVersion}`)
    const reg = validateRegistryUrl(registry || state.autoUpdate.registry, { allowLoopback: allowLoopbackRegistry })
    const previous = {
      version: rec.version,
      dir: rec.dir,
      sourceType: rec.sourceType,
      packageName: rec.packageName,
      slotDir: rec.sourceType === 'npm' ? resolveSlotDirFromPkgDir(rec.dir) : null,
    }

    // Stage 1: Download into isolated version slot (live plugin untouched!)
    const newSlotDir = makeVersionSlotDir(versionsDir, parsed.name, parsed.version)
    let newPkgDir
    let newPkgJson
    try {
      await npmRunner({
        cwd: newSlotDir,
        args: ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--registry', reg, '--save-exact', '--', parsed.spec],
      })
      newPkgDir = resolveInstalledPackageDir(newSlotDir, parsed.name)
      if (!existsSync(join(newPkgDir, 'index.js'))) {
        throw new Error(`Updated package ${parsed.name} missing index.js`)
      }
      newPkgJson = readJsonSafe(join(newPkgDir, 'package.json')) || {}
    } catch (stageErr) {
      safeRemoveSlot(versionsDir, newSlotDir)
      recordHistory({
        action: trigger === 'auto' ? 'auto-update' : 'update',
        sourceType: 'npm',
        pluginId,
        packageName: parsed.name,
        fromVersion: previous.version,
        toVersion: targetVersion,
        ok: false,
        rolledBack: false,
        message: `Download failed (live plugin untouched): ${stageErr?.message || stageErr}`,
      })
      throw stageErr
    }

    // Stage 2: Atomic swap to new version slot with instant offline rollback on mount failure
    try {
      const updated = await pluginManager.upgradePluginSource(pluginId, {
        path: newPkgDir,
        sourceType: 'npm',
        packageName: parsed.name,
      })
      if (updated.status === 'error') {
        throw new Error(updated.error || 'Updated plugin failed to mount')
      }

      // Success! Clean up superseded npm version slot (never touches workspace dir)
      if (previous.slotDir && previous.slotDir !== newSlotDir) {
        safeRemoveSlot(versionsDir, previous.slotDir)
      }
      delete state.availableUpdates[pluginId]
      const toVersion = newPkgJson.version || updated.version
      recordHistory({
        action: trigger === 'auto' ? 'auto-update' : 'update',
        sourceType: 'npm',
        pluginId,
        packageName: parsed.name,
        fromVersion: previous.version,
        toVersion,
        ok: true,
        message: `Updated ${previous.version} → ${toVersion}`,
      })
      return {
        updated: true,
        rolledBack: false,
        fromVersion: previous.version,
        toVersion,
        plugin: updated,
      }
    } catch (swapErr) {
      let rolledBack = false
      try {
        if (previous.dir && existsSync(previous.dir)) {
          const rb = await pluginManager.upgradePluginSource(pluginId, {
            path: previous.dir,
            sourceType: previous.sourceType || 'workspace',
            packageName: previous.packageName,
          })
          rolledBack = rb.status === 'active' || !rb.enabled
        }
      } catch {
        rolledBack = false
      }
      safeRemoveSlot(versionsDir, newSlotDir)

      recordHistory({
        action: trigger === 'auto' ? 'auto-update' : 'update',
        sourceType: 'npm',
        pluginId,
        packageName: parsed.name,
        fromVersion: previous.version,
        toVersion: newPkgJson?.version || targetVersion,
        ok: false,
        rolledBack,
        message: `${swapErr?.message || swapErr}${rolledBack ? ` (rolled back to ${previous.version})` : ' (rollback failed)'}`,
      })
      const wrapped = new Error(
        `Update failed for ${pluginId}: ${swapErr?.message || swapErr}` +
        (rolledBack ? ` (automatically rolled back to ${previous.version})` : ''),
      )
      wrapped.rolledBack = rolledBack
      throw wrapped
    }
  }

  async function updateAllInner({ trigger = 'manual', respectAutoPolicy = false, registry } = {}) {
    const checkRes = await checkUpdatesInner({ registry })
    const applied = []
    const failed = []
    for (const item of Object.values(checkRes.updates)) {
      if (!item.hasUpdate) continue
      const rec = pluginManager.getPlugin(item.pluginId)
      if (!rec) continue
      if (respectAutoPolicy) {
        if (rec.autoUpdate === 'off') continue
        const allowByMode = rec.autoUpdate === 'on'
          ? true
          : shouldAutoApply(state.autoUpdate.mode, item.updateKind)
        if (!allowByMode) continue
      }
      try {
        const res = await updatePluginInner(item.pluginId, {
          targetVersion: item.latestVersion || 'latest',
          registry,
          trigger,
        })
        applied.push({ pluginId: item.pluginId, fromVersion: res.fromVersion, toVersion: res.toVersion })
      } catch (err) {
        failed.push({ pluginId: item.pluginId, error: err?.message || String(err), rolledBack: Boolean(err?.rolledBack) })
      }
    }
    return { skipped: false, checkedAt: checkRes.checkedAt, applied, failed }
  }

  async function bootstrapCorePluginsInner({ ids, registry, toolProfile = 'core' } = {}) {
    const requested = Array.isArray(ids) && ids.length > 0
      ? new Set(ids.map((s) => String(s).trim()).filter(Boolean))
      : null
    const targets = CATALOG_PLUGINS.filter((item) => !requested || requested.has(item.id))
    const installed = []
    const skipped = []
    const failed = []

    for (const item of targets) {
      const existing = pluginManager.getPlugin(item.id)
      if (existing && existing.status === 'active') {
        skipped.push({ pluginId: item.id, version: existing.version, sourceType: existing.sourceType })
        continue
      }
      const wsIndex = join(packagesRoot, item.dirName, 'index.js')
      try {
        const plugin = existsSync(wsIndex)
          ? await installPluginInner({ source: 'workspace', id: item.id, toolProfile })
          : await installPluginInner({ source: 'npm', spec: item.packageName, id: item.id, toolProfile, registry })
        installed.push({ pluginId: plugin.id, version: plugin.version, sourceType: plugin.sourceType })
      } catch (err) {
        failed.push({ pluginId: item.id, packageName: item.packageName, error: err?.message || String(err) })
      }
    }

    return {
      ok: failed.length === 0,
      installed,
      skipped,
      failed,
    }
  }

  // Serialized public lifecycle APIs
  const installPlugin = (opts) => serializeMutation(() => installPluginInner(opts))
  const uninstallPlugin = (pluginId, opts) => serializeMutation(() => uninstallPluginInner(pluginId, opts))
  const checkUpdates = (opts) => serializeMutation(() => checkUpdatesInner(opts))
  const updatePlugin = (pluginId, opts) => serializeMutation(() => updatePluginInner(pluginId, opts))
  const updateAll = (opts) => serializeMutation(() => updateAllInner(opts))
  const bootstrapCorePlugins = (opts) => serializeMutation(() => bootstrapCorePluginsInner(opts))

  async function runScheduledTick() {
    if (!state.autoUpdate.enabled) return
    try {
      // Always route through updateAll with respectAutoPolicy: true so per-plugin `autoUpdate: 'on'`
      // overrides still work even when the global mode is 'notify'.
      await updateAll({ trigger: 'auto', respectAutoPolicy: true })
    } catch {
      /* background ticks must never crash daemon */
    }
  }

  function reschedule() {
    if (scheduleTimer) {
      clearInterval(scheduleTimer)
      scheduleTimer = null
    }
    if (!state.autoUpdate.enabled) return
    const ms = state.autoUpdate.intervalHours * 60 * 60 * 1000
    scheduleTimer = setInterval(() => { runScheduledTick().catch(() => {}) }, ms)
    if (typeof scheduleTimer.unref === 'function') scheduleTimer.unref()
  }

  function startScheduler({ initialDelayMs = 15_000 } = {}) {
    schedulerStarted = true
    reschedule()
    if (state.autoUpdate.enabled && initialDelayMs > 0) {
      initialTimer = setTimeout(() => { runScheduledTick().catch(() => {}) }, initialDelayMs)
      if (typeof initialTimer.unref === 'function') initialTimer.unref()
    }
  }

  function stopScheduler() {
    schedulerStarted = false
    if (initialTimer) {
      clearTimeout(initialTimer)
      initialTimer = null
    }
    if (scheduleTimer) {
      clearInterval(scheduleTimer)
      scheduleTimer = null
    }
  }

  function getCatalog() {
    const installed = new Map(pluginManager.listPlugins().map((p) => [p.id, p]))
    return CATALOG_PLUGINS.map((item) => {
      const cur = installed.get(item.id)
      const upd = state.availableUpdates[item.id]
      const workspaceAvailable = existsSync(join(packagesRoot, item.dirName, 'index.js'))
      return {
        ...item,
        installed: Boolean(cur),
        installedVersion: cur?.version || null,
        enabled: cur?.enabled ?? false,
        hasClient: cur?.hasClient ?? false,
        status: cur?.status || 'not-installed',
        sourceType: cur?.sourceType || null,
        workspaceAvailable,
        hasUpdate: Boolean(upd?.hasUpdate),
        latestVersion: upd?.latestVersion || null,
        updateKind: upd?.updateKind || 'none',
      }
    })
  }

  return {
    getSettings,
    getCatalog,
    updateAutoUpdateSettings,
    installPlugin,
    uninstallPlugin,
    checkUpdates,
    updatePlugin,
    updateAll,
    bootstrapCorePlugins,
    startScheduler,
    stopScheduler,
  }
}
