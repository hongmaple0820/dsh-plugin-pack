import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveHomeDir } from './paths.js'
import { ensureDaemon, httpRequest, runStdioBridge } from './stdio-bridge.js'

function parseCliArgs(argv) {
  const flags = {}
  const positional = []
  const valueFlags = new Set(['home', 'profile', 'args', 'json'])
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
  return { cmd: positional[0] || 'mcp', positional, flags }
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
async function daemonGet(daemon, path) {
  const res = await httpRequest({
    port: daemon.port,
    path,
    method: 'GET',
    headers: { authorization: `Bearer ${daemon.token}` },
  })
  const data = res.text ? JSON.parse(res.text) : {}
  if (res.status < 200 || res.status >= 300 || data.ok === false) {
    throw new Error(data.error || `Daemon returned HTTP ${res.status} on ${path}`)
  }
  return data
}

export async function runStandalonePluginCli({ id, dir, argv = process.argv.slice(2) }) {
  if (!id || !dir) throw new Error('runStandalonePluginCli requires { id, dir }')
  const { cmd, positional, flags } = parseCliArgs(argv)
  const pkgLabel = `@hongmaple0820/dsh-${id}`

  if (flags.help) {
    console.error([
      `${pkgLabel} — Multi-Agent MCP, CLI & Visual Workbench`,
      '',
      'Usage:',
      `  npx -y ${pkgLabel}                           Start MCP stdio server`,
      `  npx -y ${pkgLabel} open                      Open the interactive visual Web Workbench for "${id}"`,
      `  npx -y ${pkgLabel} tools --json [--all]      List available tools as JSON for terminal agents`,
      `  npx -y ${pkgLabel} call <tool> --json '{...}' Invoke a tool directly and print structured JSON`,
      `  npx -y ${pkgLabel} doctor --json             Inspect daemon & plugin diagnostics`,
      `  npx -y ${pkgLabel} --profile=full            Expose all tools instead of the token-lean core subset`,
      '',
    ].join('\n'))
    return
  }

  const homeDir = resolveHomeDir(typeof flags.home === 'string' ? flags.home : undefined)
  const profile = typeof flags.profile === 'string' ? flags.profile : 'core'
  const daemon = await ensureDaemon(homeDir)

  await ensurePluginMounted(daemon, { id, dir, packageName: pkgLabel, toolProfile: profile })

  if (cmd === 'tools') {
    const qs = new URLSearchParams()
    if (!flags.all) qs.set('plugins', id)
    if (flags.all || profile === 'full') qs.set('profile', 'full')
    const data = await daemonGet(daemon, `/api/agent-pack/tools?${qs.toString()}`)
    if (flags.json) {
      process.stdout.write(JSON.stringify(data, null, 2) + '\n')
    } else {
      for (const tool of data.tools || []) {
        process.stdout.write(`${tool.name.padEnd(28)} [${tool.pluginId}] ${tool.description || ''}\n`)
      }
    }
    return
  }

  if (cmd === 'call') {
    const toolName = positional[1]
    if (!toolName) {
      console.error(`Usage: ${pkgLabel} call <toolName> --json '{"..."}'`)
      process.exitCode = 1
      return
    }
    const rawArgs = typeof flags.json === 'string'
      ? flags.json
      : (typeof flags.args === 'string' ? flags.args : (positional[2] || '{}'))
    let parsedArgs = {}
    try {
      parsedArgs = JSON.parse(rawArgs)
    } catch (err) {
      process.stdout.write(JSON.stringify({ ok: false, code: 'INVALID_JSON', error: `Invalid JSON args: ${err.message}` }, null, 2) + '\n')
      process.exitCode = 1
      return
    }
    try {
      const res = await daemonPost(daemon, '/api/agent-pack/tools/call', {
        name: toolName,
        arguments: parsedArgs,
        profile: 'full',
      })
      process.stdout.write(JSON.stringify(res, null, 2) + '\n')
    } catch (err) {
      process.stdout.write(JSON.stringify({ ok: false, code: 'TOOL_ERROR', error: err?.message || String(err) }, null, 2) + '\n')
      process.exitCode = 1
    }
    return
  }

  if (cmd === 'doctor') {
    const data = await daemonGet(daemon, '/api/agent-pack/doctor')
    process.stdout.write(JSON.stringify(data, null, 2) + '\n')
    return
  }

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
