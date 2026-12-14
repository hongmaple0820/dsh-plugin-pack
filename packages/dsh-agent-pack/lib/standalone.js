import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveHomeDir } from './paths.js'
import { ensureDaemon, httpRequest, runStdioBridge } from './stdio-bridge.js'

function parseCliArgs(argv) {
  const flags = {}
  const positional = []
  const valueFlags = new Set(['home', 'profile'])
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token === '-h' || token === '--help') {
      flags.help = true
    } else if (token.startsWith('--')) {
      const idx = token.indexOf('=')
      if (idx > 0) {
        flags[token.slice(2, idx)] = token.slice(idx + 1)
      } else {
        const key = token.slice(2)
        if (valueFlags.has(key) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
          flags[key] = argv[++i]
        } else {
          flags[key] = true
        }
      }
    } else {
      positional.push(token)
    }
  }
  return { cmd: positional[0] || 'mcp', flags }
}

function openLoopbackBrowser(rawUrl) {
  const parsed = new URL(rawUrl)
  if (!['http:', 'https:'].includes(parsed.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error(`Refusing to open non-loopback URL: ${parsed.href}`)
  }
  if (process.platform === 'win32') {
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', parsed.href], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref()
  } else if (process.platform === 'darwin') {
    spawn('open', [parsed.href], { detached: true, stdio: 'ignore' }).unref()
  } else {
    spawn('xdg-open', [parsed.href], { detached: true, stdio: 'ignore' }).unref()
  }
}

async function daemonPost(daemon, path, body) {
  const buf = Buffer.from(JSON.stringify(body || {}), 'utf8')
  const res = await httpRequest({
    port: daemon.port,
    path,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': String(buf.length),
      authorization: `Bearer ${daemon.token}`,
    },
    body: buf,
  })
  const data = res.text ? JSON.parse(res.text) : {}
  if (res.status < 200 || res.status >= 300 || data.ok === false) {
    throw new Error(data.error || `Daemon returned HTTP ${res.status} on ${path}`)
  }
  return data
}

function isEphemeralNpmDir(dir) {
  const norm = resolve(dir).replace(/\\/g, '/').toLowerCase()
  return norm.includes('/_npx/') || norm.includes('/node_modules/')
}

async function ensurePluginMounted(daemon, { id, dir, packageName, toolProfile }) {
  const statusRes = await httpRequest({
    port: daemon.port,
    path: '/api/agent-pack/status',
    method: 'GET',
    headers: { authorization: `Bearer ${daemon.token}` },
  })
  if (statusRes.status !== 200) {
    throw new Error(`Failed to query daemon status (HTTP ${statusRes.status})`)
  }
  const status = JSON.parse(statusRes.text)
  const existing = (status.plugins || []).find((p) => p.id === id)
  const resolvedDir = resolve(dir)
  const brokenPath = existing && (!existing.dir || !existsSync(existing.dir) || existing.status === 'error')
  if (!existing || brokenPath) {
    const source = isEphemeralNpmDir(resolvedDir) ? 'npx' : 'local'
    await daemonPost(daemon, '/api/agent-pack/plugins/install', {
      source,
      id,
      packageName,
      path: resolvedDir,
      toolProfile: toolProfile || 'core',
    })
  } else if (!existing.enabled) {
    await daemonPost(daemon, '/api/agent-pack/plugins/toggle', {
      pluginId: id,
      enabled: true,
    })
  }
}

/**
 * Thin standalone CLI runner used by individual `@hongmaple0820/dsh-*` plugin packages
 * so users can run `npx -y @hongmaple0820/dsh-remote` (MCP stdio) or
 * `npx -y @hongmaple0820/dsh-remote open` (Visual Workbench panel) out of the box,
 * automatically sharing the single local `@hongmaple0820/dsh-agent-pack` daemon.
 */
export async function runStandalonePluginCli({ id, dir, argv = process.argv.slice(2) }) {
  if (!id || !dir) throw new Error('runStandalonePluginCli requires { id, dir }')
  const { cmd, flags } = parseCliArgs(argv)
  const pkgLabel = `@hongmaple0820/dsh-${id}`

  if (flags.help) {
    console.error([
      `${pkgLabel} — Multi-Agent MCP & Visual Workbench CLI`,
      '',
      'Usage:',
      `  npx -y ${pkgLabel}                   Start MCP stdio server (for Antigravity, Claude Code, Codex, ZCode)`,
      `  npx -y ${pkgLabel} open              Open the interactive visual Web Workbench for "${id}"`,
      `  npx -y ${pkgLabel} --profile=full    Expose all tools instead of the token-lean core subset`,
      `  npx -y ${pkgLabel} --all             Expose all enabled plugins on the shared local daemon`,
      '',
    ].join('\n'))
    return
  }

  const homeDir = resolveHomeDir(typeof flags.home === 'string' ? flags.home : undefined)
  const profile = typeof flags.profile === 'string' ? flags.profile : 'core'
  const daemon = await ensureDaemon(homeDir)

  await ensurePluginMounted(daemon, { id, dir, packageName: pkgLabel, toolProfile: profile })

  if (cmd === 'open' || flags.open) {
    const minted = await daemonPost(daemon, '/api/agent-pack/auth/mint-code', { panel: id })
    openLoopbackBrowser(minted.url)
    console.error(`[${pkgLabel}] opened visual Workbench for "${id}" at ${daemon.origin}`)
    return
  }

  await runStdioBridge({
    homeDir,
    plugins: flags.all ? undefined : id,
    profile,
  })
}
