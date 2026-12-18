import { mkdirSync } from 'node:fs'
import { format } from 'node:util'

function normalizeDisposer(handle) {
  if (typeof handle === 'function') return handle
  if (handle && typeof handle.dispose === 'function') return () => handle.dispose()
  return null
}

function createLogger(pluginId, onLog) {
  const emit = (level, ...args) => {
    let line
    try {
      line = format(...args)
    } catch {
      line = '[unformattable log entry]'
    }
    if (typeof onLog === 'function') onLog({ pluginId, level, message: line, ts: Date.now() })
    if (level === 'error' || level === 'warn') {
      console.error(`[dsh-agent-pack:${pluginId}:${level}] ${line}`)
    }
  }
  const fn = (...args) => emit('info', ...args)
  return Object.assign(fn, {
    debug: (...args) => emit('debug', ...args),
    info: (...args) => emit('info', ...args),
    warn: (...args) => emit('warn', ...args),
    error: (...args) => emit('error', ...args),
    success: (...args) => emit('info', ...args),
  })
}

/**
 * Creates a Cordis / DSH-compatible plugin context backed by the universal runtime.
 * Supports deferred `ctx.inject(deps, fn)` activation and full deterministic `dispose()`.
 */
export function createPluginContext({
  pluginId,
  dataDir,
  services,
  toolRegistry,
  httpGateway,
  onLog,
  onChange,
}) {
  if (typeof dataDir === 'string' && dataDir.trim()) {
    try { mkdirSync(dataDir, { recursive: true }) } catch { /* ignore */ }
  }
  const disposers = []
  let disposed = false

  function trackDisposer(handle) {
    const fn = normalizeDisposer(handle)
    if (!fn) return () => {}
    if (disposed) {
      try { fn() } catch { /* ignore */ }
      return () => {}
    }
    disposers.push(fn)
    return () => {
      const idx = disposers.indexOf(fn)
      if (idx >= 0) disposers.splice(idx, 1)
      try { fn() } catch { /* ignore */ }
    }
  }

  const toolsService = {
    register(definition, options) {
      const dispose = toolRegistry.register(pluginId, definition, options)
      return trackDisposer(dispose)
    },
  }

  const webServerService = {
    get port() {
      return httpGateway.port
    },
    getOrigin() {
      return httpGateway.getOrigin()
    },
    register(route) {
      const dispose = httpGateway.registerRoute(pluginId, route)
      return trackDisposer(dispose)
    },
    registerUpgrade(upgradeSpec) {
      const dispose = httpGateway.registerUpgrade(pluginId, upgradeSpec)
      return trackDisposer(dispose)
    },
    tapIndex() {
      return () => {}
    },
  }

  function normalizeTimerArgs(a, b) {
    if (typeof a === 'function') return [a, Number(b) || 0]
    if (typeof b === 'function') return [b, Number(a) || 0]
    throw new TypeError('timer callback must be a function')
  }

  const timerService = {
    setInterval(a, b) {
      const [fn, ms] = normalizeTimerArgs(a, b)
      const handle = setInterval(fn, ms)
      if (typeof handle.unref === 'function') handle.unref()
      return trackDisposer(() => clearInterval(handle))
    },
    setTimeout(a, b) {
      const [fn, ms] = normalizeTimerArgs(a, b)
      let cleanup = () => {}
      const handle = setTimeout(() => {
        // Remove fired timeout disposer to prevent unbounded disposers[] growth.
        const idx = disposers.indexOf(cancelFn)
        if (idx >= 0) disposers.splice(idx, 1)
        fn()
      }, ms)
      if (typeof handle.unref === 'function') handle.unref()
      const cancelFn = () => clearTimeout(handle)
      cleanup = trackDisposer(cancelFn)
      return cleanup
    },
  }

  // Track SQLite storage domains opened by this plugin so `dispose()` closes handles cleanly
  // (preventing Windows EBUSY errors during `uninstall --purge-data`).
  const baseStorage = services.storage
  const trackedStorage = baseStorage
    ? (() => {
      const wrapFacility = (facility) => ({
        async open(spec) {
          const domain = await facility.open(spec)
          trackDisposer(() => domain.close())
          return domain
        },
      })
      const wrappedFacility = wrapFacility(baseStorage.domain || baseStorage)
      return {
        domain: wrappedFacility,
        open: (spec) => wrappedFacility.open(spec),
        form(kind) {
          if (kind === 'domain') return wrappedFacility
          return baseStorage.form(kind)
        },
      }
    })()
    : undefined

  const resolvedServices = {
    tools: toolsService,
    webServer: webServerService,
    storage: trackedStorage,
    profileContext: services.profileContext,
    timer: timerService,
    ...(typeof dataDir === 'string' && dataDir.trim() ? { dataDir } : {}),
  }

  const settingsStore = new Map()

  const ctx = {
    tools: toolsService,
    webServer: webServerService,
    storage: trackedStorage,
    timer: timerService,
    ...(typeof dataDir === 'string' && dataDir.trim() ? { dataDir } : {}),
    connection: {
      fetch: { register: () => () => {} },
    },
    settings: {
      get: (key) => settingsStore.get(key),
      set: (key, value) => { settingsStore.set(key, value) },
      update: (patch) => {
        if (patch && typeof patch === 'object') {
          for (const [k, v] of Object.entries(patch)) settingsStore.set(k, v)
        }
      },
      subscribe: () => () => {},
    },
    agents: {
      get: () => undefined,
    },
    get(name) {
      if (name === 'webServerOrigin') return httpGateway.getOrigin()
      if (name === 'notifyChange') return ctx.notifyChange
      return Object.prototype.hasOwnProperty.call(resolvedServices, name)
        ? resolvedServices[name]
        : undefined
    },
    effect(fn) {
      if (disposed || typeof fn !== 'function') return () => {}
      const handle = fn()
      return trackDisposer(handle)
    },
    inject(deps, fn) {
      if (disposed || typeof fn !== 'function') return () => {}
      const list = Array.isArray(deps) ? deps : []
      const ready = list.every((dep) => ctx.get(dep) !== undefined)
      if (!ready) return () => {}
      const handle = fn(ctx)
      return trackDisposer(handle)
    },
    on() {
      return () => {}
    },
    notifyChange(event) {
      if (typeof onChange === 'function') {
        try {
          onChange({ pluginId, ...(event && typeof event === 'object' ? event : { kind: 'change' }) })
        } catch { /* ignore */ }
      }
    },
    command() {},
    logger: createLogger(pluginId, onLog),
  }

  async function dispose() {
    if (disposed) return
    disposed = true
    const list = disposers.splice(0, disposers.length).reverse()
    for (const fn of list) {
      try {
        await fn()
      } catch {
        /* isolate cleanup errors */
      }
    }
  }

  return { ctx, dispose }
}
