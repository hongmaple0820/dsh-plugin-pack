import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import net from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startSshFixture } from '../harness/ssh-fixture.mjs'
import { createTempSshConfig, startAgentPackHost, startDshPatchHost } from '../harness/dual-host.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const REMOTE_BIN = join(ROOT, 'packages', 'dsh-remote', 'bin', 'mcp.mjs')

const passed = []
const failed = []

async function check(name, fn) {
  try {
    await fn()
    passed.push(name)
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed.push(`${name}: ${err?.stack || err?.message || err}`)
    console.error(`  ✗ ${name}: ${err?.message || err}`)
  }
}

function runCli(args) {
  return new Promise((resolveCli, rejectCli) => {
    const child = spawn(process.execPath, [REMOTE_BIN, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      rejectCli(new Error(`CLI timed out: ${args.join(' ')}; stderr=${stderr}`))
    }, 20_000)
    child.stdout.on('data', (c) => { stdout += c.toString('utf8') })
    child.stderr.on('data', (c) => { stderr += c.toString('utf8') })
    child.on('error', (err) => { clearTimeout(timer); rejectCli(err) })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolveCli({ code, stdout, stderr })
    })
  })
}

const fx = await startSshFixture()
const sshCfg = createTempSshConfig([
  { alias: 'cfg-imported', host: fx.host, port: fx.port, user: fx.user, identityFile: fx.privateKeyPath },
])

let apHost = null
let dshHost = null

try {
  const inlineHosts = {
    seed: {
      host: fx.host,
      port: fx.port,
      user: fx.user,
      password: fx.password,
      env: 'prod',
      group: 'core',
      tags: ['seed'],
    },
  }

  apHost = await startAgentPackHost({ inlineHosts, toolProfile: 'core', plugins: ['remote'] })
  dshHost = await startDshPatchHost({ inlineHosts, getOnlyCarrier: true })

  await check('MCP initialize declares prompts/tools/resources capabilities and lean core profile', async () => {
    const init = await apHost.mcpCall('initialize', {
      protocolVersion: '2025-03-26',
      clientInfo: { name: 'e2e-agent', version: '1.0' },
    })
    assert.equal(init.status, 200)
    assert.ok(init.body.result.capabilities.prompts)
    assert.ok(init.body.result.capabilities.tools)

    const list = await apHost.mcpCall('tools/list', {}, 2)
    const names = list.body.result.tools.map((t) => t.name)
    assert.equal(names.length, 15, `Expected 9 remote core + 6 meta = 15, got ${names.length}`)
    assert.ok(names.includes('remote_write'))
    assert.ok(names.includes('agent_pack_discover_tools'))
    assert.ok(names.includes('agent_pack_call_tool'))
  })

  await check('Layer Overlay over inline config.hosts: list -> save -> override -> hide -> reset -> adopt', async () => {
    const listed1 = await apHost.mcpCall('tools/call', { name: 'remote_hosts', arguments: {} }, 10)
    const sc1 = listed1.body.result.structuredContent
    assert.equal(sc1.source, 'config')
    assert.equal(sc1.writable, true)
    assert.equal(sc1.hasPatchBase, true)
    assert.equal(sc1.hosts.find((h) => h.alias === 'seed')?.origin, 'patch')

    // Add new host over inline config.hosts without touching cordis.patch.yml
    const added = await apHost.mcpCall('tools/call', {
      name: 'remote_host_save',
      arguments: {
        alias: 'app-key',
        host: fx.host,
        port: fx.port,
        user: fx.user,
        auth: 'key',
        privateKeyPath: fx.privateKeyPath,
        env: 'staging',
        group: 'app',
      },
    }, 11)
    assert.equal(added.body.result.isError, undefined)
    assert.equal(added.body.result.structuredContent.source, 'layered')
    assert.equal(added.body.result.structuredContent.hosts.find((h) => h.alias === 'app-key')?.origin, 'file')

    // Override patch host `seed`
    const overridden = await apHost.mcpCall('tools/call', {
      name: 'remote_host_save',
      arguments: {
        alias: 'seed',
        host: fx.host,
        port: fx.port,
        user: fx.user,
        auth: 'password',
        secret: fx.password,
        note: 'overridden-by-agent',
      },
    }, 12)
    assert.equal(overridden.body.result.structuredContent.hosts.find((h) => h.alias === 'seed')?.origin, 'override')

    // Hide patch host `seed` via hidden meta tool `remote_host_delete`
    const hidden = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_host_delete', arguments: { alias: 'seed' } },
    }, 13)
    assert.equal(hidden.body.result.isError, undefined)
    assert.deepEqual(hidden.body.result.structuredContent.hiddenPatchAliases, ['seed'])
    assert.equal(hidden.body.result.structuredContent.hosts.some((h) => h.alias === 'seed'), false)

    // Restore patch host `seed` via `remote_host_reset`
    const reset = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_host_reset', arguments: { alias: 'seed' } },
    }, 14)
    assert.equal(reset.body.result.structuredContent.hosts.find((h) => h.alias === 'seed')?.origin, 'patch')
    assert.deepEqual(reset.body.result.structuredContent.hiddenPatchAliases, [])

    // Adopt patch host into hosts.json
    const adopted = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_host_adopt', arguments: { overwrite: false } },
    }, 15)
    assert.equal(adopted.body.result.structuredContent.adoptedCount, 1)
    assert.equal(adopted.body.result.structuredContent.hosts.find((h) => h.alias === 'seed')?.origin, 'override')

    // Reset `seed` back to clean patch baseline
    await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_host_reset', arguments: { alias: 'seed' } },
    }, 16)
  })

  await check('Real SSH fixture operations: test, exec (truncation), cluster_exec, SFTP write/read/op/search, shell, tunnel, ssh import', async () => {
    const okTest = await apHost.mcpCall('tools/call', {
      name: 'remote_host_test',
      arguments: { host: 'app-key' },
    }, 20)
    assert.equal(okTest.body.result.structuredContent.ok, true)

    await apHost.mcpCall('tools/call', {
      name: 'remote_host_save',
      arguments: { alias: 'bad-auth', host: fx.host, port: fx.port, user: fx.user, auth: 'password', secret: 'wrong-pass' },
    }, 21)
    const badTest = await apHost.mcpCall('tools/call', {
      name: 'remote_host_test',
      arguments: { host: 'bad-auth' },
    }, 22)
    assert.equal(badTest.body.result.structuredContent.ok, false)
    assert.match(badTest.body.result.structuredContent.detail, /authentication/i)

    const execRes = await apHost.mcpCall('tools/call', {
      name: 'remote_exec',
      arguments: { host: 'seed', command: 'echo HELLO_AGENT' },
    }, 23)
    assert.equal(execRes.body.result.structuredContent.exitCode, 0)
    assert.match(execRes.body.result.structuredContent.stdout, /HELLO_AGENT/)

    const bigRes = await apHost.mcpCall('tools/call', {
      name: 'remote_exec',
      arguments: { host: 'seed', command: 'bigout' },
    }, 24)
    assert.equal(bigRes.body.result.structuredContent.truncated.stdout, true)

    const clusterRes = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_cluster_exec', arguments: { hosts: ['seed', 'app-key'], command: 'uname -a' } },
    }, 25)
    assert.equal(clusterRes.body.result.structuredContent.succeeded, 2)

    // SFTP write + ls + download + op + search
    const wr = await apHost.mcpCall('tools/call', {
      name: 'remote_write',
      arguments: { host: 'seed', path: '/agent-note.txt', content: 'line-1\n', mode: 'overwrite' },
    }, 26)
    assert.equal(wr.body.result.structuredContent.bytes, 7)

    const rd = await apHost.mcpCall('tools/call', {
      name: 'remote_download',
      arguments: { host: 'seed', path: '/agent-note.txt' },
    }, 27)
    assert.equal(rd.body.result.structuredContent.content, 'line-1\n')

    const st = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_file_op', arguments: { host: 'seed', action: 'stat', path: '/agent-note.txt' } },
    }, 28)
    assert.equal(st.body.result.structuredContent.size, 7)

    await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_file_op', arguments: { host: 'seed', action: 'rename', path: '/agent-note.txt', to: '/agent-renamed.txt' } },
    }, 29)
    const found = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_file_search', arguments: { host: 'seed', dir: '/', query: 'renamed' } },
    }, 30)
    assert.equal(found.body.result.structuredContent.total, 1)

    await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_file_op', arguments: { host: 'seed', action: 'delete', path: '/agent-renamed.txt' } },
    }, 31)

    // PTY shell open -> send -> close
    const shOpen = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_shell_open', arguments: { host: 'seed' } },
    }, 32)
    const sid = shOpen.body.result.structuredContent.sessionId
    assert.ok(sid)
    const shSend = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_shell_send', arguments: { sessionId: sid, input: 'echo SHELL_OK\n', waitMs: 120 } },
    }, 33)
    assert.match(shSend.body.result.structuredContent.output, /SHELL_OK/)
    await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_shell_close', arguments: { sessionId: sid } },
    }, 34)

    // Local port forward real TCP echo roundtrip
    const tnOpen = await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_tunnel_open', arguments: { host: 'seed', remoteHost: '127.0.0.1', remotePort: fx.echoPort } },
    }, 35)
    const tunnel = tnOpen.body.result.structuredContent
    const echo = await new Promise((res, rej) => {
      const sock = net.connect(tunnel.localPort, '127.0.0.1', () => sock.write('E2E_ECHO'))
      sock.on('data', (d) => { sock.destroy(); res(d.toString('utf8')) })
      sock.on('error', rej)
    })
    assert.equal(echo, 'E2E_ECHO')
    await apHost.mcpCall('tools/call', {
      name: 'agent_pack_call_tool',
      arguments: { name: 'remote_tunnel_close', arguments: { tunnelId: tunnel.tunnelId } },
    }, 36)

    // Import SSH config
    const imp = await apHost.mcpCall('tools/call', {
      name: 'remote_import_ssh_config',
      arguments: { path: sshCfg.path, dryRun: false },
    }, 37)
    assert.equal(imp.body.result.structuredContent.importedCount, 1)
    assert.ok(imp.body.result.structuredContent.hosts.some((h) => h.alias === 'cfg-imported'))
    assert.ok(readFileSync(imp.body.result.structuredContent.path, 'utf8').includes('cfg-imported'))
  })

  await check('Self-healing errors & MCP prompts contract', async () => {
    const unknownHost = await apHost.mcpCall('tools/call', {
      name: 'remote_exec',
      arguments: { host: 'no-such-host', command: 'uptime' },
    }, 40)
    assert.equal(unknownHost.body.result.isError, true)
    const err = JSON.parse(unknownHost.body.result.content[0].text)
    assert.equal(err.code, 'HOST_NOT_FOUND')
    assert.equal(err.suggestedNextTool, 'remote_hosts')
    assert.ok(err.fixHint)

    const hiddenCall = await apHost.mcpCall('tools/call', {
      name: 'remote_file_op',
      arguments: { host: 'seed', action: 'stat', path: '/hello.txt' },
    }, 41)
    assert.equal(hiddenCall.body.result.isError, true)
    const hiddenErr = JSON.parse(hiddenCall.body.result.content[0].text)
    assert.equal(hiddenErr.code, 'TOOL_NOT_IN_CORE_PROFILE')
    assert.equal(hiddenErr.suggestedNextTool, 'agent_pack_call_tool')

    const prompts = await apHost.mcpCall('prompts/list', {}, 42)
    assert.ok(prompts.body.result.prompts.some((p) => p.name === 'remote_diagnose_host'))
  })

  await check('Non-interactive CLI --json (tools, call, doctor) works cleanly against running daemon', async () => {
    const toolsRes = await runCli(['tools', '--json', `--home=${apHost.homeDir}`])
    assert.equal(toolsRes.code, 0, `tools CLI failed: ${toolsRes.stderr}`)
    const toolsJson = JSON.parse(toolsRes.stdout)
    assert.equal(toolsJson.ok, true)
    assert.ok(toolsJson.tools.some((t) => t.name === 'remote_hosts'))

    const callRes = await runCli(['call', 'remote_hosts', '--json', '{}', `--home=${apHost.homeDir}`])
    assert.equal(callRes.code, 0, `call CLI failed: ${callRes.stderr}`)
    const callJson = JSON.parse(callRes.stdout)
    assert.equal(callJson.ok, true)
    assert.ok(callJson.result.hosts.some((h) => h.alias === 'seed'))

    const docRes = await runCli(['doctor', '--json', `--home=${apHost.homeDir}`])
    assert.equal(docRes.code, 0, `doctor CLI failed: ${docRes.stderr}`)
    assert.equal(JSON.parse(docRes.stdout).ok, true)
  })

  await check('Mode B DSH GET-only carrier with inline config.hosts: 405 POST triggers GET fallback & Layer Overlay succeeds', async () => {
    // Verify POST is rejected with 405 by simulated GET-only DSH carrier
    const postBlocked = await fetch(`${dshHost.origin}/api/plugins/remote/host-save`, {
      method: 'POST',
      headers: { 'x-dsh-remote-exec': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ alias: 'dsh-new', host: fx.host, port: fx.port, user: fx.user, auth: 'password', secret: fx.password }),
    })
    assert.equal(postBlocked.status, 405)

    // GET query fallback succeeds cleanly even with inline config.hosts!
    const qs = new URLSearchParams({
      alias: 'dsh-new',
      host: fx.host,
      port: String(fx.port),
      user: fx.user,
      auth: 'password',
      secret: fx.password,
    })
    const getSaved = await fetch(`${dshHost.origin}/api/plugins/remote/host-save?${qs.toString()}`, {
      headers: { 'x-dsh-remote-exec': '1' },
    })
    assert.equal(getSaved.status, 200)
    const body = await getSaved.json()
    assert.equal(body.source, 'layered')
    assert.equal(body.hosts.find((h) => h.alias === 'seed')?.origin, 'patch')
    assert.equal(body.hosts.find((h) => h.alias === 'dsh-new')?.origin, 'file')
    assert.ok(dshHost.changeEvents.some((e) => e.kind === 'host-save' && e.alias === 'dsh-new'))
  })
} finally {
  if (dshHost) await dshHost.close()
  if (apHost) await apHost.close()
  sshCfg.cleanup()
  await fx.close()
}

if (failed.length > 0) {
  console.error('\nFailed E2E checks:\n' + failed.join('\n'))
  process.exit(1)
}
console.log(`\nremote-agent E2E passed: ${passed.length} checks.`)
