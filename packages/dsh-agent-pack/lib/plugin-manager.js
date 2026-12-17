import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  WORKSPACE_PACKAGES_DIR,
  configFilePath,
  pluginDataDir,
  readJsonSafe,
  writeJsonAtomic,
} from './paths.js'
import { createPluginContext } from './universal-ctx.js'

export const BUILTIN_PLUGINS = Object.freeze([
  {
    id: 'aihot',
    dirName: 'dsh-aihot',
    packageName: '@hongmaple0820/dsh-aihot',
    defaultEnabled: true,
    defaultProfile: 'core',
    order: 50,
    routePrefix: '/api/plugins/aihot',
    coreTools: ['aihot_latest', 'aihot_search', 'aihot_hot', 'aihot_story', 'aihot_resets'],
    readOnlyTools: ['aihot_latest', 'aihot_search', 'aihot_hot', 'aihot_daily', 'aihot_weekly', 'aihot_monthly', 'aihot_resets', 'aihot_story'],
    destructiveTools: [],
  },
  {
    id: 'remote',
    dirName: 'dsh-remote',
    packageName: '@hongmaple0820/dsh-remote',
    defaultEnabled: true,
    defaultProfile: 'core',
    order: 60,
    routePrefix: '/api/plugins/remote',
    coreTools: ['remote_hosts', 'remote_host_save', 'remote_host_test', 'remote_import_ssh_config', 'remote_exec', 'remote_ls', 'remote_download', 'remote_upload', 'remote_write'],
    readOnlyTools: ['remote_hosts', 'remote_host_test', 'remote_ls', 'remote_download', 'remote_file_search', 'remote_tunnel_list'],
    destructiveTools: ['remote_host_save', 'remote_host_delete', 'remote_host_reset', 'remote_host_adopt', 'remote_import_ssh_config', 'remote_exec', 'remote_cluster_exec', 'remote_upload', 'remote_write', 'remote_file_op', 'remote_mkdir', 'remote_desktop', 'remote_shell_send'],
  },
  {
    id: 'wxmp',
    dirName: 'dsh-wxmp',
    packageName: '@hongmaple0820/dsh-wxmp',
    defaultEnabled: true,
    defaultProfile: 'core',
    order: 65,
    routePrefix: '/api/plugins/wxmp',
    coreTools: ['wxmp_discover_hot', 'wxmp_read_article', 'wxmp_list_subscriptions', 'wxmp_local_articles', 'wxmp_daily_briefing'],
    readOnlyTools: [
      'wxmp_login_status', 'wxmp_search_accounts', 'wxmp_list_articles', 'wxmp_read_article',
      'wxmp_list_subscriptions', 'wxmp_local_articles', 'wxmp_get_rss_url', 'wxmp_hot_articles',
      'wxmp_discover_hot', 'wxmp_watch_radar', 'wxmp_daily_briefing', 'wxmp_ai_digest', 'wxmp_account_info',
    ],
    destructiveTools: ['wxmp_unsubscribe', 'wxmp_blacklist'],
  },
  {
    id: 'cicd',
    dirName: 'dsh-cicd',
    packageName: '@hongmaple0820/dsh-cicd',
    defaultEnabled: true,
    defaultProfile: 'core',
    order: 70,
    routePrefix: '/api/plugins/cicd',
    dependsOn: ['remote'],
    coreTools: ['cicd_projects', 'cicd_plan', 'cicd_run', 'cicd_status', 'cicd_logs', 'cicd_releases'],
    readOnlyTools: [
      'cicd_projects', 'cicd_project_meta', 'cicd_templates', 'cicd_validate', 'cicd_plan',
      'cicd_status', 'cicd_logs', 'cicd_releases', 'cicd_targets', 'cicd_runners', 'cicd_dora',
      'cicd_metrics', 'cicd_cache_stats', 'cicd_storage', 'cicd_audit', 'cicd_locks', 'cicd_artifacts',
    ],
    destructiveTools: ['cicd_run', 'cicd_rollback', 'cicd_pipe_save', 'cicd_approve', 'cicd_secrets', 'cicd_rbac'],
  },
])

const BUILTIN_MAP = new Map(BUILTIN_PLUGINS.map((b) => [b.id, b]))
const VALID_PROFILES = new Set(['core', 'full', 'workbench-only'])
const VALID_AUTO_POLICIES = new Set(['inherit', 'on', 'off'])
const VALID_SOURCE_TYPES = new Set(['workspace', 'npm', 'local', 'npx'])

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

function readLocaleMeta(dir, lang) {
  const file = join(dir, 'locale', `${lang}.json`)
  const data = readJsonSafe(file)
  return {
    title: data?.meta?.title || '',
    description: data?.meta?.description || '',
  }
}

export function createToolRegistry() {
  const byName = new Map()

  function register(pluginId, definition, options = {}) {
    if (!definition || typeof definition.name !== 'string') {
      throw new Error(`Plugin ${pluginId} attempted to register unnamed tool`)
    }
    const record = { pluginId, definition, options }
    byName.set(definition.name, record)
    return () => {
      if (byName.get(definition.name) === record) byName.delete(definition.name)
    }
  }

  function list(pluginId) {
    const out = []
    for (const rec of byName.values()) {
      if (!pluginId || rec.pluginId === pluginId) out.push(rec)
    }
    return out
  }

  function get(name) {
    return byName.get(name) || null
  }

  return { register, list, get }
}

function resolvePluginDir(spec, packagesRoot) {
  if (spec.path && existsSync(resolve(spec.path))) {
    return resolve(spec.path)
  }
  if (spec.dirName) {
    const candidate = join(packagesRoot, spec.dirName)
    if (existsSync(candidate)) return candidate
  }
  const byId = join(packagesRoot, `dsh-${spec.id}`)
  if (existsSync(byId)) return byId
  return null
}

/**
 * Wraps fetch so intra-daemon loopback calls (e.g. dsh-cicd -> dsh-remote) attach the
 * daemon Bearer token ONLY to the local daemon origin, never leaking it externally.
 */
function createLoopbackAuthFetch(httpGateway, internalToken) {
  return (input, init = {}) => {
    try {
      const urlStr = typeof input === 'string' ? input : input?.url
      const target = new URL(urlStr)
      const localOrigin = httpGateway.getOrigin()
      if (localOrigin && target.origin === localOrigin && target.pathname.startsWith('/api/plugins/')) {
        const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined))
        if (!headers.has('authorization')) {
          headers.set('authorization', `Bearer ${internalToken}`)
        }
        return globalThis.fetch(input, { ...init, headers })
      }
    } catch {
      /* fall through */
    }
    return globalThis.fetch(input, init)
  }
}

/**
 * Dynamic plugin manager that mounts DSH-compatible plugins into `UniversalCtx`
 * with fault isolation, per-plugin lifecycle serialization, install/uninstall/upgrade,
 * cache-busting ESM reload, and tool profile control.
 */
export function createPluginManager({
  homeDir,
  packagesRoot = WORKSPACE_PACKAGES_DIR,
  services,
  httpGateway,
  toolRegistry,
  internalToken,
  initialPlugins,
  persistConfig = true,
  onChange,
}) {
  const entries = new Map() // id -> runtime record
  const removedBuiltins = new Set()
  const opQueues = new Map() // id -> Promise chain
  const logs = []
  const MAX_LOGS = 200

  function appendLog(item) {
    logs.push(item)
    if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS)
  }

  function enqueuePluginOp(id, fn) {
    const prev = opQueues.get(id) || Promise.resolve()
    const next = prev.catch(() => {}).then(fn)
    opQueues.set(id, next)
    next.finally(() => {
      if (opQueues.get(id) === next) opQueues.delete(id)
    })
    return next
  }

  function loadStoredConfig() {
    const saved = persistConfig ? readJsonSafe(configFilePath(homeDir)) : null
    if (saved && Array.isArray(saved.removedBuiltins)) {
      for (const rid of saved.removedBuiltins) {
        if (typeof rid === 'string') removedBuiltins.add(rid)
      }
    }
    const savedMap = new Map()
    if (saved && Array.isArray(saved.plugins)) {
      for (const item of saved.plugins) {
        if (item && typeof item.id === 'string') savedMap.set(item.id, item)
      }
    }

    const list = []
    const seen = new Set()

    const baseList = Array.isArray(initialPlugins) && initialPlugins.length > 0
      ? initialPlugins
      : BUILTIN_PLUGINS

    for (const builtin of baseList) {
      const id = typeof builtin === 'string' ? builtin : builtin.id
      if (removedBuiltins.has(id) && !savedMap.has(id)) continue
      const def = BUILTIN_MAP.get(id) || (typeof builtin === 'object' ? builtin : { id })
      const savedEntry = savedMap.get(id)
      const sourceType = VALID_SOURCE_TYPES.has(savedEntry?.sourceType)
        ? savedEntry.sourceType
        : (savedEntry?.path ? 'local' : 'workspace')
      list.push({
        id: def.id,
        dirName: def.dirName || `dsh-${def.id}`,
        packageName: savedEntry?.packageName || def.packageName || `@hongmaple0820/dsh-${def.id}`,
        path: savedEntry?.path || def.path || null,
        sourceType,
        enabled: typeof savedEntry?.enabled === 'boolean' ? savedEntry.enabled : (def.defaultEnabled !== false),
        toolProfile: VALID_PROFILES.has(savedEntry?.toolProfile) ? savedEntry.toolProfile : (def.defaultProfile || 'core'),
        autoUpdate: VALID_AUTO_POLICIES.has(savedEntry?.autoUpdate) ? savedEntry.autoUpdate : 'inherit',
        config: isPlainObject(savedEntry?.config)
          ? savedEntry.config
          : (typeof builtin === 'object' && isPlainObject(builtin?.config) ? builtin.config : (def.config || {})),
        order: def.order ?? 100,
        routePrefix: def.routePrefix || `/api/plugins/${def.id}`,
        dependsOn: Array.isArray(def.dependsOn) ? [...def.dependsOn] : [],
        coreTools: def.coreTools || [],
        readOnlyTools: def.readOnlyTools || [],
        destructiveTools: def.destructiveTools || [],
      })
      seen.add(id)
    }

    for (const [id, savedEntry] of savedMap.entries()) {
      if (seen.has(id)) continue
      const builtinDef = BUILTIN_MAP.get(id)
      list.push({
        id,
        dirName: savedEntry.dirName || builtinDef?.dirName || id,
        packageName: savedEntry.packageName || builtinDef?.packageName || id,
        path: savedEntry.path || null,
        sourceType: VALID_SOURCE_TYPES.has(savedEntry.sourceType) ? savedEntry.sourceType : 'local',
        enabled: savedEntry.enabled !== false,
        toolProfile: VALID_PROFILES.has(savedEntry.toolProfile) ? savedEntry.toolProfile : 'core',
        autoUpdate: VALID_AUTO_POLICIES.has(savedEntry.autoUpdate) ? savedEntry.autoUpdate : 'inherit',
        config: isPlainObject(savedEntry.config) ? savedEntry.config : {},
        order: savedEntry.order ?? builtinDef?.order ?? 120,
        routePrefix: savedEntry.routePrefix || builtinDef?.routePrefix || `/api/plugins/${id}`,
        dependsOn: Array.isArray(builtinDef?.dependsOn) ? [...builtinDef.dependsOn] : [],
        coreTools: Array.isArray(savedEntry.coreTools) ? savedEntry.coreTools : (builtinDef?.coreTools || []),
        readOnlyTools: Array.isArray(savedEntry.readOnlyTools) ? savedEntry.readOnlyTools : (builtinDef?.readOnlyTools || []),
        destructiveTools: Array.isArray(savedEntry.destructiveTools) ? savedEntry.destructiveTools : (builtinDef?.destructiveTools || []),
      })
    }

    return list
  }

  function saveConfig() {
    if (!persistConfig) return
    const existing = readJsonSafe(configFilePath(homeDir)) || {}
    const plugins = [...entries.values()].map((rec) => ({
      id: rec.id,
      packageName: rec.packageName,
      path: rec.customPath || undefined,
      sourceType: rec.sourceType,
      enabled: rec.enabled,
      toolProfile: rec.toolProfile,
      autoUpdate: rec.autoUpdate,
      config: rec.config,
    }))
    writeJsonAtomic(configFilePath(homeDir), {
      ...existing,
      updatedAt: new Date().toISOString(),
      removedBuiltins: [...removedBuiltins],
      plugins,
    })
  }

  function inspectPluginDir(spec) {
    const dir = resolvePluginDir(spec, packagesRoot)
    if (!dir) return null
    const pkg = readJsonSafe(join(dir, 'package.json')) || {}
    const indexPath = join(dir, 'index.js')
    const clientPath = join(dir, 'client.js')
    const iconPath = join(dir, 'icon.svg')
    const metaZh = readLocaleMeta(dir, 'zh')
    const metaEn = readLocaleMeta(dir, 'en')
    return {
      dir,
      pkg,
      version: pkg.version || '0.0.0',
      packageName: pkg.name || spec.packageName,
      indexPath: existsSync(indexPath) ? indexPath : null,
      clientPath: existsSync(clientPath) ? clientPath : null,
      iconPath: existsSync(iconPath) ? iconPath : null,
      title: { zh: metaZh.title || spec.id, en: metaEn.title || spec.id },
      description: { zh: metaZh.description || pkg.description || '', en: metaEn.description || pkg.description || '' },
      agentPack: pkg.agentPack || null,
    }
  }

  async function mountEntry(rec, { bustCache = false } = {}) {
    if (rec.dispose) {
      await rec.dispose()
      rec.dispose = null
    }
    rec.status = 'loading'
    rec.error = null
    if (!rec.indexPath) {
      rec.status = 'error'
      rec.error = `Plugin entry index.js not found in ${rec.dir || '(unresolved)'}`
      return rec
    }
    const dataDir = pluginDataDir(homeDir, rec.id)
    try { mkdirSync(dataDir, { recursive: true }) } catch { /* ignore */ }
    // One-time migration: preserve legacy in-package hosts.json before upgrades replace the slot dir.
    if (rec.id === 'remote' && rec.dir) {
      const targetHosts = join(dataDir, 'hosts.json')
      const legacyHosts = join(rec.dir, 'hosts.json')
      if (!existsSync(targetHosts) && existsSync(legacyHosts)) {
        try {
          copyFileSync(legacyHosts, targetHosts)
          try { chmodSync(targetHosts, 0o600) } catch { /* best effort on Windows */ }
          appendLog({ pluginId: rec.id, level: 'info', message: `Migrated legacy hosts.json to ${targetHosts}`, ts: Date.now() })
        } catch (err) {
          appendLog({ pluginId: rec.id, level: 'warn', message: `Legacy hosts.json migration skipped: ${err?.message || err}`, ts: Date.now() })
        }
      }
    }
    rec.dataDir = dataDir
    const { ctx, dispose } = createPluginContext({
      pluginId: rec.id,
      dataDir,
      services,
      toolRegistry,
      httpGateway,
      onLog: appendLog,
      onChange,
    })
    try {
      const baseUrl = pathToFileURL(rec.indexPath).href
      const importUrl = bustCache ? `${baseUrl}?reload=${Date.now()}-${Math.random().toString(36).slice(2, 6)}` : baseUrl
      const mod = await import(importUrl)
      if (typeof mod.apply !== 'function') {
        throw new Error('Plugin module does not export apply(ctx, config)')
      }
      const runtimeConfig = { ...(rec.config || {}) }
      if (rec.id === 'cicd' && internalToken && typeof runtimeConfig.fetch !== 'function') {
        runtimeConfig.fetch = createLoopbackAuthFetch(httpGateway, internalToken)
      }
      await mod.apply(ctx, runtimeConfig)
      rec.dispose = dispose
      rec.status = 'active'
      rec.loadedAt = new Date().toISOString()
    } catch (error) {
      await dispose()
      rec.status = 'error'
      rec.error = error?.stack || error?.message || String(error)
      appendLog({ pluginId: rec.id, level: 'error', message: `Mount failed: ${error?.message || error}`, ts: Date.now() })
    }
    return rec
  }

  async function unmountEntry(rec) {
    if (rec.dispose) {
      await rec.dispose()
      rec.dispose = null
    }
    rec.status = 'disabled'
    rec.error = null
  }

  async function init() {
    const specs = loadStoredConfig()
    for (const spec of specs) {
      const meta = inspectPluginDir(spec)
      // In standalone npm installs (outside the monorepo), workspace built-in dirs do not exist;
      // skip them cleanly so the user starts with 0 errors and can install from Store in 1 click.
      if (!meta?.indexPath && spec.sourceType === 'workspace') continue
      const rec = {
        id: spec.id,
        dirName: spec.dirName,
        customPath: spec.path || null,
        sourceType: spec.sourceType || 'workspace',
        dir: meta?.dir || null,
        packageName: meta?.packageName || spec.packageName,
        version: meta?.version || '0.0.0',
        indexPath: meta?.indexPath || null,
        clientPath: meta?.clientPath || null,
        iconPath: meta?.iconPath || null,
        title: meta?.title || { zh: spec.id, en: spec.id },
        description: meta?.description || { zh: '', en: '' },
        enabled: spec.enabled,
        toolProfile: VALID_PROFILES.has(spec.toolProfile) ? spec.toolProfile : 'core',
        autoUpdate: VALID_AUTO_POLICIES.has(spec.autoUpdate) ? spec.autoUpdate : 'inherit',
        config: spec.config || {},
        order: spec.order,
        routePrefix: meta?.agentPack?.routePrefix || spec.routePrefix,
        dependsOn: Array.isArray(meta?.agentPack?.dependsOn) ? meta.agentPack.dependsOn : (spec.dependsOn || []),
        coreTools: meta?.agentPack?.toolProfiles?.core || spec.coreTools,
        readOnlyTools: spec.readOnlyTools || [],
        destructiveTools: spec.destructiveTools || [],
        status: spec.enabled ? 'loading' : 'disabled',
        error: null,
        loadedAt: null,
        dispose: null,
      }
      entries.set(rec.id, rec)
    }

    for (const rec of entries.values()) {
      if (rec.enabled) await mountEntry(rec)
    }
    saveConfig()
  }

  function getExposedToolsForPlugin(rec, profileOverride) {
    if (rec.status !== 'active') return []
    const profile = profileOverride || rec.toolProfile || 'core'
    if (profile === 'workbench-only') return []
    const all = toolRegistry.list(rec.id)
    if (profile === 'full' || !rec.coreTools || rec.coreTools.length === 0) return all
    const coreSet = new Set(rec.coreTools)
    return all.filter((item) => coreSet.has(item.definition.name))
  }

  function summarize(rec) {
    const allTools = toolRegistry.list(rec.id)
    const activeTools = getExposedToolsForPlugin(rec)
    const activeNames = new Set(activeTools.map((t) => t.definition.name))
    const coreSet = new Set(rec.coreTools || [])
    const routes = httpGateway.listRoutes(rec.id)
    const dependsOn = Array.isArray(rec.dependsOn) ? rec.dependsOn : []
    const missingDependencies = dependsOn.filter((depId) => {
      const dep = entries.get(depId)
      return !dep || !dep.enabled || dep.status !== 'active'
    })
    return {
      id: rec.id,
      packageName: rec.packageName,
      version: rec.version,
      sourceType: rec.sourceType,
      dir: rec.dir,
      dataDir: rec.dataDir || pluginDataDir(homeDir, rec.id),
      title: rec.title,
      description: rec.description,
      enabled: rec.enabled,
      status: rec.status,
      error: rec.error,
      dependsOn,
      missingDependencies,
      toolProfile: rec.toolProfile,
      autoUpdate: rec.autoUpdate,
      totalTools: allTools.length,
      exposedTools: activeTools.length,
      tools: allTools.map((t) => ({
        name: t.definition.name,
        description: t.definition.description,
        isCore: coreSet.size === 0 || coreSet.has(t.definition.name),
        exposed: activeNames.has(t.definition.name),
      })),
      routeCount: routes.length,
      hasClient: Boolean(rec.clientPath),
      hasIcon: Boolean(rec.iconPath),
      order: rec.order,
      routePrefix: rec.routePrefix,
      loadedAt: rec.loadedAt,
      config: rec.config,
    }
  }

  function listPlugins() {
    return [...entries.values()]
      .sort((a, b) => a.order - b.order)
      .map(summarize)
  }

  function getPlugin(id) {
    return entries.get(id) || null
  }

  function setEnabled(id, enabled) {
    return enqueuePluginOp(id, async () => {
      const rec = entries.get(id)
      if (!rec) throw new Error(`Unknown plugin: ${id}`)
      rec.enabled = Boolean(enabled)
      if (rec.enabled) await mountEntry(rec)
      else await unmountEntry(rec)
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'enabled' })
      return summarize(rec)
    })
  }

  function setToolProfile(id, toolProfile) {
    return enqueuePluginOp(id, async () => {
      const rec = entries.get(id)
      if (!rec) throw new Error(`Unknown plugin: ${id}`)
      if (!VALID_PROFILES.has(toolProfile)) {
        throw new Error(`Invalid toolProfile "${toolProfile}"; expected core | full | workbench-only`)
      }
      rec.toolProfile = toolProfile
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'toolProfile' })
      return summarize(rec)
    })
  }

  function setAutoUpdatePolicy(id, policy) {
    return enqueuePluginOp(id, async () => {
      const rec = entries.get(id)
      if (!rec) throw new Error(`Unknown plugin: ${id}`)
      if (!VALID_AUTO_POLICIES.has(policy)) {
        throw new Error(`Invalid autoUpdate policy "${policy}"; expected inherit | on | off`)
      }
      rec.autoUpdate = policy
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'autoUpdate' })
      return summarize(rec)
    })
  }

  function updateConfig(id, config) {
    return enqueuePluginOp(id, async () => {
      const rec = entries.get(id)
      if (!rec) throw new Error(`Unknown plugin: ${id}`)
      if (!isPlainObject(config)) {
        throw new Error('config must be a JSON object')
      }
      rec.config = config
      if (rec.enabled) await mountEntry(rec)
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'config' })
      return summarize(rec)
    })
  }

  function reloadPlugin(id) {
    return enqueuePluginOp(id, async () => {
      const rec = entries.get(id)
      if (!rec) throw new Error(`Unknown plugin: ${id}`)
      const meta = inspectPluginDir({ id: rec.id, dirName: rec.dirName, path: rec.customPath || rec.dir, packageName: rec.packageName })
      if (meta) {
        rec.version = meta.version
        rec.title = meta.title
        rec.description = meta.description
        rec.indexPath = meta.indexPath
        rec.clientPath = meta.clientPath
        rec.iconPath = meta.iconPath
      }
      if (rec.enabled) await mountEntry(rec, { bustCache: true })
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'reload' })
      return summarize(rec)
    })
  }

  function registerPlugin({
    id,
    path: pluginPath,
    packageName,
    sourceType = 'local',
    enabled = true,
    toolProfile = 'core',
    autoUpdate = 'inherit',
    config = {},
    allowReplaceBuiltin = false,
  }) {
    if (!id || !/^[a-z0-9][a-z0-9_-]*$/i.test(id)) {
      return Promise.reject(new Error('Invalid plugin id'))
    }
    if (BUILTIN_MAP.has(id) && !allowReplaceBuiltin && entries.has(id)) {
      return Promise.reject(new Error(`Cannot overwrite active built-in plugin id: ${id}`))
    }
    if (!VALID_PROFILES.has(toolProfile)) {
      return Promise.reject(new Error(`Invalid toolProfile "${toolProfile}"; expected core | full | workbench-only`))
    }
    if (!VALID_AUTO_POLICIES.has(autoUpdate)) {
      return Promise.reject(new Error(`Invalid autoUpdate policy "${autoUpdate}"`))
    }
    if (!VALID_SOURCE_TYPES.has(sourceType)) {
      return Promise.reject(new Error(`Invalid sourceType "${sourceType}"`))
    }
    if (!isPlainObject(config)) {
      return Promise.reject(new Error('config must be a JSON object'))
    }
    if (!pluginPath || !existsSync(resolve(pluginPath))) {
      return Promise.reject(new Error(`Plugin path does not exist: ${pluginPath}`))
    }

    return enqueuePluginOp(id, async () => {
      const builtinDef = BUILTIN_MAP.get(id)
      const resolvedPath = resolve(pluginPath)
      const spec = {
        id,
        path: resolvedPath,
        packageName: packageName || builtinDef?.packageName || id,
      }
      const meta = inspectPluginDir(spec)
      if (!meta?.indexPath) throw new Error(`No index.js found at ${resolvedPath}`)

      const existing = entries.get(id)
      const preservedConfig = existing?.config && Object.keys(config).length === 0 ? existing.config : config
      if (existing) await unmountEntry(existing)

      removedBuiltins.delete(id)
      const rec = {
        id,
        dirName: builtinDef?.dirName || id,
        customPath: resolvedPath,
        sourceType,
        dir: meta.dir,
        packageName: ((sourceType === 'npm' || sourceType === 'npx') && packageName) ? packageName : meta.packageName,
        version: meta.version,
        indexPath: meta.indexPath,
        clientPath: meta.clientPath,
        iconPath: meta.iconPath,
        title: meta.title,
        description: meta.description,
        enabled: Boolean(enabled),
        toolProfile,
        autoUpdate,
        config: preservedConfig,
        order: builtinDef?.order ?? 150,
        routePrefix: meta.agentPack?.routePrefix || builtinDef?.routePrefix || `/api/plugins/${id}`,
        coreTools: meta.agentPack?.toolProfiles?.core || builtinDef?.coreTools || [],
        readOnlyTools: builtinDef?.readOnlyTools || [],
        destructiveTools: builtinDef?.destructiveTools || [],
        status: 'disabled',
        error: null,
        loadedAt: null,
        dispose: null,
      }
      entries.set(id, rec)
      if (rec.enabled) await mountEntry(rec, { bustCache: true })
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'register' })
      return summarize(rec)
    })
  }

  function upgradePluginSource(id, { path: nextPath, sourceType, packageName }) {
    return enqueuePluginOp(id, async () => {
      const rec = entries.get(id)
      if (!rec) throw new Error(`Unknown plugin: ${id}`)
      const resolvedPath = resolve(nextPath)
      const meta = inspectPluginDir({ id, path: resolvedPath, packageName: packageName || rec.packageName })
      if (!meta?.indexPath) throw new Error(`No index.js found in upgraded directory ${resolvedPath}`)
      rec.customPath = sourceType === 'workspace' ? null : resolvedPath
      rec.sourceType = sourceType || rec.sourceType
      rec.dir = meta.dir
      // For npm installs, keep the validated authoritative npm package name rather than trusting pkg.json.
      rec.packageName = (rec.sourceType === 'npm' && packageName) ? packageName : meta.packageName
      rec.version = meta.version
      rec.indexPath = meta.indexPath
      rec.clientPath = meta.clientPath
      rec.iconPath = meta.iconPath
      rec.title = meta.title
      rec.description = meta.description
      if (meta.agentPack?.routePrefix) rec.routePrefix = meta.agentPack.routePrefix
      if (Array.isArray(meta.agentPack?.toolProfiles?.core)) rec.coreTools = meta.agentPack.toolProfiles.core
      if (rec.enabled) {
        await mountEntry(rec, { bustCache: true })
      }
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'upgrade' })
      return summarize(rec)
    })
  }

  function unregisterPlugin(id) {
    return enqueuePluginOp(id, async () => {
      const rec = entries.get(id)
      if (!rec) throw new Error(`Unknown plugin: ${id}`)
      await unmountEntry(rec)
      entries.delete(id)
      if (BUILTIN_MAP.has(id)) removedBuiltins.add(id)
      saveConfig()
      if (typeof onChange === 'function') onChange({ pluginId: id, reason: 'unregister' })
      return { removed: true, id }
    })
  }

  // Backward-compatible alias
  const registerExternalPlugin = (opts) => registerPlugin({ ...opts, sourceType: 'local', allowReplaceBuiltin: false })

  function readPluginClientCode(id) {
    const rec = entries.get(id)
    if (!rec || !rec.clientPath || !existsSync(rec.clientPath)) return null
    return readFileSync(rec.clientPath, 'utf8')
  }

  function readPluginIcon(id) {
    const rec = entries.get(id)
    if (!rec || !rec.enabled || !rec.iconPath || !existsSync(rec.iconPath)) return null
    return readFileSync(rec.iconPath, 'utf8')
  }

  async function disposeAll() {
    for (const rec of entries.values()) {
      await unmountEntry(rec)
    }
  }

  return {
    init,
    listPlugins,
    getPlugin,
    getExposedToolsForPlugin,
    setEnabled,
    setToolProfile,
    setAutoUpdatePolicy,
    updateConfig,
    reloadPlugin,
    registerPlugin,
    registerExternalPlugin,
    upgradePluginSource,
    unregisterPlugin,
    readPluginClientCode,
    readPluginIcon,
    getLogs: () => [...logs],
    disposeAll,
  }
}
