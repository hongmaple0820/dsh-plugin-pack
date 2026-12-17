import { randomBytes } from 'node:crypto'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const PACK_DIR = resolve(HERE, '..')
export const WORKSPACE_PACKAGES_DIR = resolve(PACK_DIR, '..')
export const DEFAULT_PORT = 47320

const _packPkg = (() => {
  try {
    return JSON.parse(readFileSync(join(PACK_DIR, 'package.json'), 'utf8'))
  } catch {
    return {}
  }
})()
export const PACK_VERSION = typeof _packPkg.version === 'string' ? _packPkg.version : '0.4.0'

export function resolveHomeDir(override) {
  const dir = override || process.env.DSH_AGENT_PACK_HOME || join(homedir(), '.dsh-agent-pack')
  return resolve(dir)
}

export function ensureRuntimeDirs(homeDir) {
  const dirs = {
    home: homeDir,
    data: join(homeDir, 'data'),
    pluginsData: join(homeDir, 'data', 'plugins'),
    profile: join(homeDir, 'profiles', 'default'),
    storage: join(homeDir, 'data', 'storage'),
    adapters: join(homeDir, 'adapters'),
  }
  for (const dir of Object.values(dirs)) {
    mkdirSync(dir, { recursive: true })
  }
  return dirs
}

export function pluginDataDir(homeDir, pluginId) {
  const safeId = String(pluginId || 'plugin').replace(/[^a-zA-Z0-9._-]/g, '_') || 'plugin'
  return resolve(homeDir, 'data', 'plugins', safeId)
}

export function lockFilePath(homeDir) {
  return join(homeDir, 'daemon.lock')
}

export function startupLockPath(homeDir) {
  return join(homeDir, 'daemon.starting')
}

export function configFilePath(homeDir) {
  return join(homeDir, 'plugins.json')
}

export function readJsonSafe(file) {
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

export function writeJsonAtomic(file, value, mode) {
  mkdirSync(dirname(file), { recursive: true })
  const suffix = randomBytes(6).toString('hex')
  const tmp = `${file}.${process.pid}.${Date.now()}.${suffix}.tmp`
  const payload = JSON.stringify(value, null, 2) + '\n'
  try {
    writeFileSync(tmp, payload, mode ? { encoding: 'utf8', mode } : { encoding: 'utf8' })
    let lastErr = null
    const maxAttempts = process.platform === 'win32' ? 6 : 1
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        renameSync(tmp, file)
        return
      } catch (err) {
        lastErr = err
        if (process.platform === 'win32' && ['EPERM', 'EBUSY', 'EACCES'].includes(err?.code) && attempt < maxAttempts - 1) {
          // Brief busy-wait for Windows concurrent reader/AV release
          const until = Date.now() + 25 * (attempt + 1)
          while (Date.now() < until) { /* spin */ }
          continue
        }
        throw err
      }
    }
    if (lastErr) throw lastErr
  } catch (error) {
    try {
      if (existsSync(tmp)) unlinkSync(tmp)
    } catch {
      /* ignore cleanup error */
    }
    throw error
  }
}

export function writeLockFile(homeDir, info) {
  writeJsonAtomic(lockFilePath(homeDir), info, 0o600)
}

export function readLockFile(homeDir) {
  return readJsonSafe(lockFilePath(homeDir))
}

export function removeLockFile(homeDir, expectedPid) {
  const file = lockFilePath(homeDir)
  if (!existsSync(file)) return
  if (expectedPid !== undefined) {
    const current = readJsonSafe(file)
    if (current && current.pid !== expectedPid) return
  }
  try {
    unlinkSync(file)
  } catch {
    /* ignore */
  }
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err?.code === 'EPERM'
  }
}

/**
 * Acquires an exclusive atomic startup lock (`O_CREAT | O_EXCL`) to prevent
 * multi-bridge cold-start TOCTOU races from spawning duplicate daemons.
 * Automatically reclaims stale locks from dead processes or locks older than 15s.
 * Returns a release function on success, or null if another live process holds the lock.
 */
export function acquireStartupLock(homeDir) {
  mkdirSync(homeDir, { recursive: true })
  const file = startupLockPath(homeDir)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(file, 'wx', 0o600)
      try {
        writeFileSync(fd, JSON.stringify({ pid: process.pid, ts: Date.now() }) + '\n', 'utf8')
      } finally {
        closeSync(fd)
      }
      let released = false
      return () => {
        if (released) return
        released = true
        try {
          const cur = readJsonSafe(file)
          if (!cur || cur.pid === process.pid) unlinkSync(file)
        } catch {
          /* ignore */
        }
      }
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err
      const existing = readJsonSafe(file)
      let stale = false
      if (existing && typeof existing.pid === 'number') {
        if (!isProcessAlive(existing.pid)) stale = true
        else if (typeof existing.ts === 'number' && Date.now() - existing.ts > 15_000) stale = true
      } else {
        try {
          if (Date.now() - statSync(file).mtimeMs > 15_000) stale = true
        } catch {
          stale = true
        }
      }
      if (stale) {
        try { unlinkSync(file) } catch { /* raced with another cleaner */ }
        continue
      }
      return null
    }
  }
  return null
}
