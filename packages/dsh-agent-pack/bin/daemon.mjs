#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { startDaemon } from '../lib/daemon.js'
import {
  DEFAULT_PORT,
  acquireStartupLock,
  isProcessAlive,
  readLockFile,
  resolveHomeDir,
} from '../lib/paths.js'
import { exportHostBundles, exportRepoMarketplace } from '../lib/adapters.js'
import { connectAgentHosts, disconnectAgentHosts } from '../lib/host-connector.js'
import { runDoctor } from '../lib/doctor.js'

const VALUE_FLAGS = new Set(['home', 'port', 'panel', 'out', 'plugins', 'bundle', 'id', 'profile', 'registry', 'version', 'mode', 'hosts', 'repo-dir', 'path'])

function parseArgs(argv) {
  const args = { cmd: 'start', target: undefined, flags: {} }
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const idx = token.indexOf('=')
      if (idx > 0) {
        args.flags[token.slice(2, idx)] = token.slice(idx + 1)
      } else {
        const key = token.slice(2)
        if (VALUE_FLAGS.has(key) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
          args.flags[key] = argv[++i]
        } else {
          args.flags[key] = true
        }
      }
    } else {
      positional.push(token)
    }
  }
  if (positional[0]) args.cmd = positional[0]
  if (positional[1]) args.target = positional[1]
  return args
}

function stringFlag(flags, key) {
  return typeof flags[key] === 'string' && flags[key].trim() ? flags[key].trim() : undefined
}

function parsePortFlag(raw) {
  if (raw === undefined) return DEFAULT_PORT
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    throw new Error(`Invalid --port value "${raw}": expected an integer between 0 and 65535`)
  }
  const n = Number(raw.trim())
  if (!Number.isInteger(n) || n < 0 || n > 65535) {
    throw new Error(`Invalid --port value "${raw}": out of range (0..65535)`)
  }
  return n
}

async function probeLock(homeDir) {
  const lock = readLockFile(homeDir)
  if (!lock || !lock.port || !lock.token || !isProcessAlive(lock.pid)) return null
  try {
    const res = await fetch(`http://127.0.0.1:${lock.port}/healthz`, { signal: AbortSignal.timeout(1200) })
    if (!res.ok) return null
    const body = await res.json()
    // Verify identity (pid + homeDir) to guard against PID reuse or unrelated services on the same port.
    if (!body?.ok || body.pid !== lock.pid || resolve(body.homeDir || '') !== resolve(homeDir)) return null
    return { lock, health: body }
  } catch {
    return null
  }
}

function openBrowser(rawUrl) {
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error(`Refusing to open invalid URL: ${rawUrl}`)
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error(`Refusing to open non-loopback URL: ${parsed.href}`)
  }
  const safeHref = parsed.href
  if (process.platform === 'win32') {
    // Avoid `cmd /c start` shell metacharacter injection (`&`, `|`, `%VAR%`).
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', safeHref], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref()
  } else if (process.platform === 'darwin') {
    spawn('open', [safeHref], { detached: true, stdio: 'ignore' }).unref()
  } else {
    spawn('xdg-open', [safeHref], { detached: true, stdio: 'ignore' }).unref()
  }
}

async function stopLiveDaemon(live) {
  const res = await fetch(`http://127.0.0.1:${live.lock.port}/api/agent-pack/shutdown`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${live.lock.token}` },
    signal: AbortSignal.timeout(3000),
  })
  if (!res.ok) {
    throw new Error(`Daemon refused shutdown (HTTP ${res.status})`)
  }
  const deadline = Date.now() + 4000
  while (Date.now() < deadline && isProcessAlive(live.lock.pid)) {
    await new Promise((r) => setTimeout(r, 100))
  }
}

async function callDaemonAdmin(live, path, body = {}) {
  const res = await fetch(`http://127.0.0.1:${live.lock.port}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${live.lock.token}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  })
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `HTTP ${res.status}`)
  }
  return data
}

async function main() {
  const { cmd, target, flags } = parseArgs(process.argv.slice(2))
  const homeDir = resolveHomeDir(typeof flags.home === 'string' ? flags.home : undefined)

  if (cmd === 'doctor') {
    const report = await runDoctor({
      homeDir,
      fix: Boolean(flags.fix),
      probeNetwork: Boolean(flags.network),
      registry: stringFlag(flags, 'registry'),
    })
    if (flags.json) {
      console.log(JSON.stringify(report, null, 2))
    } else {
      console.log(`DSH Agent Pack Doctor v${report.version} (${report.homeDir})`)
      for (const c of report.checks) {
        const icon = c.status === 'ok' ? '✓' : c.status === 'warn' ? '!' : '✗'
        console.log(`  ${icon} [${c.id}] ${c.title}: ${c.detail}${c.fixed ? ' (fixed)' : ''}`)
        if (c.hint && c.status !== 'ok') console.log(`      -> ${c.hint}`)
      }
      console.log(`Summary: ${report.summary.ok} ok, ${report.summary.warn} warn, ${report.summary.error} error, ${report.summary.fixed} fixed`)
    }
    if (!report.ok) process.exitCode = 1
    return
  }

  if (cmd === 'connect') {
    const rawTargets = target || stringFlag(flags, 'hosts') || 'auto'
    const targets = rawTargets.split(',').map((s) => s.trim()).filter(Boolean)
    const mode = stringFlag(flags, 'mode') || 'auto'
    const result = connectAgentHosts({
      targets,
      mode,
      bundle: stringFlag(flags, 'bundle') || '',
      plugins: stringFlag(flags, 'plugins') || '',
      profile: stringFlag(flags, 'profile') || 'core',
      repoDir: stringFlag(flags, 'repo-dir'),
      path: stringFlag(flags, 'path'),
      homeDir: typeof flags.home === 'string' ? homeDir : undefined,
      dryRun: Boolean(flags['dry-run']),
    })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exitCode = 1
    return
  }

  if (cmd === 'disconnect') {
    const rawTargets = target || stringFlag(flags, 'hosts') || 'all'
    const targets = rawTargets.split(',').map((s) => s.trim()).filter(Boolean)
    const result = disconnectAgentHosts({
      targets,
      bundle: stringFlag(flags, 'bundle') || '',
      plugins: stringFlag(flags, 'plugins') || '',
      repoDir: stringFlag(flags, 'repo-dir'),
      path: stringFlag(flags, 'path'),
      dryRun: Boolean(flags['dry-run']),
    })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exitCode = 1
    return
  }

  if (cmd === 'bootstrap') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running. Run `dsh-agent-pack start` first.')
      process.exitCode = 1
      return
    }
    const ids = stringFlag(flags, 'plugins')?.split(',').map((s) => s.trim()).filter(Boolean)
    const data = await callDaemonAdmin(live, '/api/agent-pack/bootstrap', {
      ids,
      registry: stringFlag(flags, 'registry'),
      toolProfile: stringFlag(flags, 'profile') || 'core',
    })
    console.log(JSON.stringify(data, null, 2))
    if (!data.ok) process.exitCode = 1
    return
  }

  if (cmd === 'install') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running. Run `dsh-agent-pack start` first.')
      process.exitCode = 1
      return
    }
    const isLocal = Boolean(flags.local)
    if (!target) {
      console.error('Usage: dsh-agent-pack install <npm-spec | local-dir> [--local] [--id=<id>] [--registry=<url>]')
      process.exitCode = 1
      return
    }
    const body = isLocal
      ? { source: 'local', path: target, id: stringFlag(flags, 'id'), toolProfile: stringFlag(flags, 'profile') || 'core' }
      : { source: 'npm', spec: target, id: stringFlag(flags, 'id'), toolProfile: stringFlag(flags, 'profile') || 'core', registry: stringFlag(flags, 'registry') }
    const data = await callDaemonAdmin(live, '/api/agent-pack/plugins/install', body)
    console.log(JSON.stringify(data.plugin, null, 2))
    return
  }

  if (cmd === 'uninstall') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running.')
      process.exitCode = 1
      return
    }
    if (!target) {
      console.error('Usage: dsh-agent-pack uninstall <pluginId> [--purge-data]')
      process.exitCode = 1
      return
    }
    const data = await callDaemonAdmin(live, '/api/agent-pack/plugins/uninstall', {
      pluginId: target,
      purgeData: Boolean(flags['purge-data']),
    })
    console.log(JSON.stringify(data, null, 2))
    return
  }

  if (cmd === 'check-updates') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running.')
      process.exitCode = 1
      return
    }
    const data = await callDaemonAdmin(live, '/api/agent-pack/updates/check', { registry: stringFlag(flags, 'registry') })
    console.log(JSON.stringify(data, null, 2))
    return
  }

  if (cmd === 'update') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running.')
      process.exitCode = 1
      return
    }
    const registry = stringFlag(flags, 'registry')
    const body = (flags.all || !target)
      ? { all: true, registry }
      : { pluginId: target, targetVersion: stringFlag(flags, 'version') || 'latest', registry }
    const data = await callDaemonAdmin(live, '/api/agent-pack/updates/apply', body)
    console.log(JSON.stringify(data, null, 2))
    return
  }

  if (cmd === 'status') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.log(JSON.stringify({ running: false, homeDir }, null, 2))
      process.exitCode = 1
      return
    }
    console.log(JSON.stringify({ running: true, ...live.health }, null, 2))
    return
  }

  if (cmd === 'stop') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.log('[dsh-agent-pack] daemon is not running.')
      return
    }
    await stopLiveDaemon(live)
    console.log(`[dsh-agent-pack] stopped daemon pid ${live.lock.pid} (port ${live.lock.port}).`)
    return
  }

  if (cmd === 'open') {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running. Run `dsh-agent-pack start` first.')
      process.exitCode = 1
      return
    }
    const panel = typeof flags.panel === 'string' ? flags.panel : 'plugins'
    const res = await fetch(`http://127.0.0.1:${live.lock.port}/api/agent-pack/auth/mint-code`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${live.lock.token}`,
      },
      body: JSON.stringify({ panel }),
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) {
      throw new Error(`Failed to mint Workbench bootstrap link (HTTP ${res.status})`)
    }
    const data = await res.json()
    openBrowser(data.url)
    console.log(`[dsh-agent-pack] opened authenticated Workbench for panel "${panel}" at ${live.lock.origin}`)
    return
  }

  if (cmd === 'export-adapters') {
    const live = await probeLock(homeDir)
    const outDir = resolve(typeof flags.out === 'string' ? flags.out : resolve(process.cwd(), 'dist', 'adapters'))
    const mode = flags.mode === 'local' ? 'local' : 'portable'
    const result = exportHostBundles({
      outDir,
      origin: live?.lock?.origin || `http://127.0.0.1:${DEFAULT_PORT}`,
      homeDir: typeof flags.home === 'string' ? homeDir : undefined,
      mode,
    })
    console.log(`[dsh-agent-pack] exported ${result.count} host plugin bundles (${result.mode}) to ${result.outDir}`)
    return
  }

  if (cmd === 'sync-marketplace') {
    const repoDir = resolve(typeof flags.out === 'string' ? flags.out : process.cwd())
    const mode = flags.mode === 'local' ? 'local' : 'portable'
    const result = exportRepoMarketplace({
      repoDir,
      mode,
      homeDir: typeof flags.home === 'string' ? homeDir : undefined,
    })
    console.log(`[dsh-agent-pack] synced ${result.count} universal plugin bundles + ${result.marketplaces.length} host marketplaces (${result.mode}) in ${result.repoDir}`)
    return
  }

  if (cmd === 'start') {
    const port = parsePortFlag(flags.port)
    const releaseStartLock = acquireStartupLock(homeDir)
    if (!releaseStartLock) {
      // Another daemon process is currently booting in the same homeDir; wait for it to come up.
      const deadline = Date.now() + 8000
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 150))
        const ready = await probeLock(homeDir)
        if (ready) {
          console.error(`[dsh-agent-pack] daemon already started on ${ready.lock.origin} (pid ${ready.lock.pid})`)
          return
        }
      }
      throw new Error(`Another daemon startup lock is active in ${homeDir} and did not become ready`)
    }

    let daemon = null
    try {
      const existing = await probeLock(homeDir)
      if (existing) {
        if (flags.force) {
          await stopLiveDaemon(existing)
        } else {
          console.error(`[dsh-agent-pack] daemon already running on ${existing.lock.origin} (pid ${existing.lock.pid})`)
          releaseStartLock()
          return
        }
      }
      const plugins = typeof flags.plugins === 'string'
        ? flags.plugins.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined

      daemon = await startDaemon({ homeDir, port, plugins })
    } finally {
      releaseStartLock()
    }

    console.error(`[dsh-agent-pack] daemon ready at ${daemon.origin} (pid ${process.pid})`)
    console.error(`[dsh-agent-pack] MCP Streamable HTTP: ${daemon.origin}/mcp`)
    console.error(`[dsh-agent-pack] loaded plugins: ${daemon.pluginManager.listPlugins().map((p) => `${p.id}(${p.status}:${p.exposedTools}/${p.totalTools})`).join(', ')}`)

    if (flags.open) {
      const url = daemon.mintPanelUrl('plugins')
      openBrowser(url)
      console.error(`[dsh-agent-pack] opened authenticated Workbench in browser`)
    } else {
      console.error(`[dsh-agent-pack] run \`npx -y @hongmaple0820/dsh-agent-pack open\` (or \`dsh-agent-pack open\`) to launch authenticated Workbench`)
    }

    const shutdown = async () => {
      await daemon.stop()
      process.exitCode = 0
    }
    process.on('SIGINT', shutdown)
    process.on('SIGTERM', shutdown)
    return
  }

  console.error(`Unknown command: ${cmd}. Supported: start | stop | status | open | doctor | connect | disconnect | bootstrap | install | uninstall | update | check-updates | export-adapters | sync-marketplace`)
  process.exitCode = 1
}

main().catch((err) => {
  console.error('[dsh-agent-pack] fatal:', err?.stack || err)
  process.exitCode = 1
})
