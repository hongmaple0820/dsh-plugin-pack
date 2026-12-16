#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { startDaemon } from '../lib/daemon.js'
import {
  DEFAULT_PORT,
  PACK_VERSION,
  acquireStartupLock,
  isProcessAlive,
  pluginDataDir,
  readLockFile,
  resolveHomeDir,
} from '../lib/paths.js'
import { exportExtendedPlatformBundles, exportHostBundles, exportRepoMarketplace } from '../lib/adapters.js'
import { connectAgentHosts, disconnectAgentHosts } from '../lib/host-connector.js'
import {
  executeFullUninstall,
  inspectAllPlatforms,
  listPlatformRollbacks,
  planFullUninstall,
  rollbackPlatform,
  syncUpdatedPlatforms,
} from '../lib/platform-lifecycle.js'
import { runDoctor } from '../lib/doctor.js'
import { ensureDaemon } from '../lib/stdio-bridge.js'
import { AUTHOR, CliCancelError, createCliUi } from '../lib/cli-ui.js'

const VALUE_FLAGS = new Set(['home', 'port', 'panel', 'out', 'plugins', 'bundle', 'id', 'profile', 'registry', 'version', 'mode', 'hosts', 'repo-dir', 'path', 'backup'])

const BUNDLE_CHOICES = [
  { value: 'dsh-pack-all', label: 'dsh-pack-all', desc: '全家桶：一次接入 4 大核心插件（推荐）' },
  { value: 'dsh-aihot', label: 'dsh-aihot', desc: 'AI 热点与模型动态' },
  { value: 'dsh-remote', label: 'dsh-remote', desc: '远程运维工作台' },
  { value: 'dsh-wxmp', label: 'dsh-wxmp', desc: '公众号热点雷达' },
  { value: 'dsh-cicd', label: 'dsh-cicd', desc: '轻量 CI/CD' },
]

const MODE_CHOICES = [
  { value: 'auto', label: 'auto', desc: '本地/仓库目录优先，找不到时回退 npx（推荐）' },
  { value: 'local', label: 'local', desc: '强制使用本地目录与本地 stdio-bridge' },
  { value: 'portable', label: 'portable', desc: '强制使用 npx 便携模式' },
]

const PROFILE_CHOICES = [
  { value: 'core', label: 'core', desc: '精简工具集（推荐，24+4 工具）' },
  { value: 'full', label: 'full', desc: '暴露插件全部工具' },
  { value: 'workbench-only', label: 'workbench-only', desc: '仅工作台，不向 Agent 暴露工具' },
]

const HELP_TEXT = `DSH Agent Pack v${PACK_VERSION} — Multi-Agent 统一插件运行时

作者：${AUTHOR.name} · 官网：${AUTHOR.website}
项目：${AUTHOR.project}
协议：${AUTHOR.license}

用法:
  dsh-agent-pack                          交互式菜单（TTY）；非 TTY 默认启动 Daemon
  dsh-agent-pack setup                    交互式接入向导（宿主 / 插件包 / 安装模式）
  dsh-agent-pack connect [auto|all|<host1,host2>] [--bundle=dsh-pack-all|dsh-aihot|dsh-remote|dsh-wxmp|dsh-cicd]
                         [--mode=auto|local|portable] [--repo-dir=<dir>] [--path=<dir>]
                         [--dry-run] [--json] [--yes]
  dsh-agent-pack disconnect [all|<host1,host2>] [--bundle=...] [--dry-run] [--json]
  dsh-agent-pack install [<npm-spec> | <local-dir> --local] [--id=<id>] [--profile=core|full|workbench-only]
                         [--registry=<url>] [--json] [--yes]
  dsh-agent-pack update [<pluginId> | --all] [--check-only] [--auto] [--registry=<url>] [--json] [--yes]
  dsh-agent-pack uninstall <pluginId> [--purge-data] [--json] [--yes]
  dsh-agent-pack uninstall-all [--purge-data] [--dry-run] [--json] [--yes]
  dsh-agent-pack update-platforms [all|<host1,host2>] [--force] [--dry-run] [--json] [--yes]
  dsh-agent-pack rollback-platform [<hostId>] [--list] [--backup=<id>] [--dry-run] [--json] [--yes]
  dsh-agent-pack platform-status [--json]
  dsh-agent-pack doctor [--fix] [--network|--offline] [--json]
  dsh-agent-pack start [--port=47320] [--open]
  dsh-agent-pack stop | status | open [--panel=plugins]
  dsh-agent-pack check-updates [--registry=<url>]
  dsh-agent-pack export-adapters [--out=dist/adapters] [--mode=portable|local]
  dsh-agent-pack sync-marketplace [--out=.] [--mode=portable|local]

交互契约:
  stdin/stdout 非 TTY，或传入 --yes / --json 时不输出横幅、动画或提问，stdout 为纯 JSON。
  交互模式支持编号选择、默认项回车确认、NO_COLOR 与 Ctrl+C 取消（退出码 130）。`

function printHelp(stream = process.stdout) {
  stream.write(`${HELP_TEXT}\n`)
}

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

function asLive(daemon) {
  return {
    lock: { port: daemon.port, token: daemon.token, origin: daemon.origin, pid: daemon.pid },
    health: { ok: true, version: daemon.version, homeDir: daemon.homeDir },
  }
}

async function resolveLiveDaemon(homeDir, { autoStart = false } = {}) {
  const live = await probeLock(homeDir)
  if (live) return live
  if (!autoStart) return null
  const daemon = await ensureDaemon(homeDir)
  return asLive(daemon)
}

function formatHostLine(c) {
  const target = c.configPath || c.installPath || c.installDir || '已接入'
  const backup = c.rollbackId ? `（回滚快照 ${c.rollbackId}）` : (c.backupPath ? '（已备份原配置）' : '')
  return `${c.name || c.hostId} · ${c.bundle || c.serverName || ''} → ${target}${backup}`
}

async function runSetupOrConnectFlow(ui, { cmd, target, flags, homeDir }) {
  const rawTargets = target || stringFlag(flags, 'hosts') || ''
  const explicitTargets = rawTargets ? rawTargets.split(',').map((s) => s.trim()).filter(Boolean) : []
  const repoDir = stringFlag(flags, 'repo-dir')
  const pathFlag = stringFlag(flags, 'path')
  const profile = stringFlag(flags, 'profile') || 'core'
  const plugins = stringFlag(flags, 'plugins') || ''
  const bundleFlag = stringFlag(flags, 'bundle') || 'dsh-pack-all'
  const modeFlag = stringFlag(flags, 'mode') || 'auto'

  // Non-interactive contract: --json / --yes / non-TTY / --dry-run all keep pure JSON on stdout.
  if (!ui.interactive || flags.json || flags.yes || flags['dry-run']) {
    const result = connectAgentHosts({
      targets: explicitTargets.length > 0 ? explicitTargets : ['auto'],
      mode: modeFlag,
      bundle: bundleFlag,
      plugins,
      profile,
      repoDir,
      path: pathFlag,
      homeDir,
      dryRun: Boolean(flags['dry-run']),
    })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exitCode = 1
    return
  }

  ui.banner({ command: cmd === 'setup' ? 'setup' : 'connect' })

  let targets = explicitTargets
  let bundle = bundleFlag
  let mode = modeFlag
  let openAfter = Boolean(flags.open)

  if (targets.length === 0) {
    const report = inspectAllPlatforms({ homeDir, repoDir })
    const hostOptions = report.platforms.map((p) => ({
      value: p.id,
      label: p.name || p.id,
      desc: p.kind === 'native-plugin' ? '原生插件' : 'MCP 连接器',
      detected: p.detected,
      installed: p.installed,
    }))
    const detectedIds = report.platforms.filter((p) => p.detected).map((p) => p.id)
    const fallbackDefaults = ['claude-code', 'codex', 'dsh', 'workbuddy'].filter((id) => hostOptions.some((o) => o.value === id))
    const defaultHosts = detectedIds.length > 0 ? detectedIds : (fallbackDefaults.length > 0 ? fallbackDefaults : [hostOptions[0].value])

    const total = 4
    targets = await ui.multiSelect({
      step: 1,
      total,
      title: '选择要接入的宿主',
      hint: '已检测到的宿主默认勾选；输入编号（逗号分隔）调整，a 全选，直接回车确认默认。',
      options: hostOptions,
      defaults: defaultHosts,
    })
    bundle = await ui.select({
      step: 2,
      total,
      title: '选择要安装的插件包',
      options: BUNDLE_CHOICES,
      defaultIndex: 0,
    })
    mode = await ui.select({
      step: 3,
      total,
      title: '选择安装模式',
      options: MODE_CHOICES,
      defaultIndex: 0,
    })
    openAfter = await ui.confirm('安装完成后启动本地 Daemon 并打开 Web 工作台？', false)
  }

  ui.summary('安装计划', [
    { label: '已选宿主', value: targets.join(', ') },
    { label: '插件包', value: bundle },
    { label: '安装模式', value: mode },
    { label: '工具配置', value: profile },
    { label: '存储目录', value: homeDir },
    { label: '打开工作台', value: openAfter ? '是（完成后自动打开）' : '否' },
  ])

  const confirmed = await ui.confirm('确认执行安装？', true)
  if (!confirmed) {
    ui.result({ title: '安装已取消', skipped: ['未修改任何宿主配置。'] })
    return
  }

  ui.progress(`正在接入 ${targets.length} 个宿主（写入前自动备份原配置）…`)
  const result = connectAgentHosts({
    targets,
    mode,
    bundle,
    plugins,
    profile,
    repoDir,
    path: pathFlag,
    homeDir,
    dryRun: false,
  })

  const done = result.connected.map((c) => formatHostLine(c))
  const errors = result.errors.map((e) => `${e.hostId}: ${e.error}`)
  const next = []
  if (openAfter) {
    try {
      ui.progress('正在启动本地 Daemon 并打开 Web 工作台…')
      const daemon = await ensureDaemon(homeDir)
      const res = await fetch(`http://127.0.0.1:${daemon.port}/api/agent-pack/auth/mint-code`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${daemon.token}` },
        body: JSON.stringify({ panel: 'plugins' }),
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      openBrowser(data.url)
      done.push(`已打开 Web 工作台：${data.url}`)
    } catch (err) {
      errors.push(`自动启动工作台失败：${err?.message || err}（可稍后执行 dsh-agent-pack start --open）`)
    }
  } else {
    next.push('dsh-agent-pack start --open', 'dsh-agent-pack platform-status', 'dsh-agent-pack doctor')
  }

  ui.result({
    title: result.ok ? '安装完成' : '安装完成（存在错误）',
    done,
    skipped: targets.filter((t) => !result.connected.some((c) => c.hostId === t)).map((t) => `${t}：未执行或已跳过`),
    errors,
    next,
  })
  if (!result.ok) process.exitCode = 1
}

async function runInstallFlow(ui, { target, flags, homeDir }) {
  const registry = stringFlag(flags, 'registry')
  const idFlag = stringFlag(flags, 'id')
  const profileFlag = stringFlag(flags, 'profile') || 'core'

  // Non-interactive contract: keep the original JSON output and daemon requirement.
  if (!ui.interactive || flags.json || flags.yes) {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running. Run `dsh-agent-pack start` first.')
      process.exitCode = 1
      return
    }
    if (!target) {
      console.error('Usage: dsh-agent-pack install <npm-spec | local-dir> [--local] [--id=<id>] [--registry=<url>]')
      process.exitCode = 1
      return
    }
    const isLocal = Boolean(flags.local)
    const body = isLocal
      ? { source: 'local', path: target, id: idFlag, toolProfile: profileFlag }
      : { source: 'npm', spec: target, id: idFlag, toolProfile: profileFlag, registry }
    const data = await callDaemonAdmin(live, '/api/agent-pack/plugins/install', body)
    console.log(JSON.stringify(data.plugin, null, 2))
    return
  }

  ui.banner({ command: 'install' })
  let isLocal = Boolean(flags.local)
  let spec = target
  let profile = profileFlag

  if (!spec) {
    const total = 3
    const source = await ui.select({
      step: 1,
      total,
      title: '选择插件来源',
      options: [
        { value: 'npm', label: 'npm 包', desc: '从 npm registry 安装（推荐）' },
        { value: 'local', label: '本地目录', desc: '挂载本地开发目录，不复制源码' },
      ],
      defaultIndex: 0,
    })
    isLocal = source === 'local'
    spec = await ui.text({
      step: 2,
      total,
      title: isLocal ? '输入本地插件目录' : '输入 npm 包名或 spec',
      message: isLocal ? '例如 ./packages/dsh-aihot' : '例如 @hongmaple0820/dsh-aihot 或 @hongmaple0820/dsh-aihot@2.3.0',
      defaultValue: isLocal ? './packages/dsh-aihot' : '@hongmaple0820/dsh-aihot',
    })
    profile = await ui.select({
      step: 3,
      total,
      title: '选择工具暴露级别',
      options: PROFILE_CHOICES,
      defaultIndex: 0,
    })
  }

  ui.summary('安装计划', [
    { label: '来源', value: isLocal ? '本地目录' : 'npm 包' },
    { label: '目标', value: spec },
    { label: '插件 ID', value: idFlag || '自动推导' },
    { label: '工具配置', value: profile },
    { label: '存储目录', value: homeDir },
    { label: 'Registry', value: isLocal ? '-' : (registry || '默认 registry') },
  ])

  const confirmed = await ui.confirm('确认执行安装？', true)
  if (!confirmed) {
    ui.result({ title: '安装已取消', skipped: ['未修改任何插件。'] })
    return
  }

  ui.progress('正在准备本地 Daemon…')
  const live = await resolveLiveDaemon(homeDir, { autoStart: true })
  const body = isLocal
    ? { source: 'local', path: spec, id: idFlag, toolProfile: profile }
    : { source: 'npm', spec, id: idFlag, toolProfile: profile, registry }
  ui.progress(`正在${isLocal ? '挂载本地目录' : '安装 npm 包'} ${spec}…`)
  const data = await callDaemonAdmin(live, '/api/agent-pack/plugins/install', body)
  const p = data.plugin || {}
  ui.result({
    title: '安装完成',
    done: [`${p.id || spec} · v${p.version || '?'} · ${p.status || 'installed'}${p.sourceType ? `（${p.sourceType}）` : ''}`],
    warnings: p.error ? [p.error] : [],
    next: ['dsh-agent-pack start --open', 'dsh-agent-pack status', 'dsh-agent-pack check-updates'],
  })
}

async function runUninstallPluginFlow(ui, { target, flags, homeDir }) {
  const live = await probeLock(homeDir)
  const dryRun = Boolean(flags['dry-run'])
  const purgeRequested = Boolean(flags['purge-data'])

  if (!ui.interactive || flags.json || flags.yes || dryRun) {
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running.')
      process.exitCode = 1
      return
    }
    if (!target) {
      console.error('Usage: dsh-agent-pack uninstall <pluginId> [--purge-data] [--dry-run]')
      process.exitCode = 1
      return
    }
    const dataDir = pluginDataDir(homeDir, target)
    if (dryRun) {
      console.log(JSON.stringify({
        ok: true,
        dryRun: true,
        pluginId: target,
        purgeData: false,
        dataPreserved: true,
        preservedDataPaths: [dataDir],
        note: 'Preview only. Personal data is preserved unless --purge-data --yes is explicitly passed.',
      }, null, 2))
      return
    }
    if (purgeRequested && !flags.yes) {
      console.error('[dsh-agent-pack] Refusing to purge plugin data without explicit confirmation (pass --yes).')
      process.exitCode = 1
      return
    }
    const data = await callDaemonAdmin(live, '/api/agent-pack/plugins/uninstall', {
      pluginId: target,
      purgeData: purgeRequested,
    })
    console.log(JSON.stringify(data, null, 2))
    return
  }

  ui.banner({ command: 'uninstall' })
  if (!live) {
    ui.error('Daemon 未运行，无法列出或卸载插件。请先执行 `dsh-agent-pack start`。')
    process.exitCode = 1
    return
  }

  const statusRes = await fetch(`http://127.0.0.1:${live.lock.port}/api/agent-pack/status`, {
    headers: { Authorization: `Bearer ${live.lock.token}` },
    signal: AbortSignal.timeout(5000),
  }).catch(() => null)
  const status = statusRes && statusRes.ok ? await statusRes.json().catch(() => ({})) : {}
  const plugins = Array.isArray(status.plugins) ? status.plugins : []

  let pluginId = target
  if (!pluginId) {
    if (plugins.length === 0) {
      ui.info('当前没有已安装的插件。')
      return
    }
    pluginId = await ui.select({
      step: 1,
      total: 3,
      title: '选择要卸载的插件',
      options: plugins.map((p) => ({
        value: p.id,
        label: `${p.id} v${p.version || '?'}`,
        desc: p.packageName || p.sourceType || '',
      })),
      defaultIndex: 0,
    })
  } else {
    ui.stepHeader(1, 3, '确认卸载目标')
  }
  const plugin = plugins.find((p) => p.id === pluginId) || null
  const dataDir = pluginDataDir(homeDir, pluginId)

  ui.summary('卸载计划', [
    { label: '将移除插件', value: `${pluginId}${plugin ? ` v${plugin.version || '?'}` : ''}${plugin?.packageName ? `（${plugin.packageName}）` : ''}` },
    { label: '安装目录', value: plugin?.dir || '由 Daemon 解析' },
    { label: '保留个人数据', value: `${dataDir}（默认保留）` },
  ])

  ui.stepHeader(2, 3, '选择是否保留个人数据')
  let purgeData = false
  const wantPurge = await ui.confirm('是否同时删除该插件的个人数据？', false)
  if (wantPurge) {
    ui.warn(`即将永久删除个人数据目录：${dataDir}`)
    const second = await ui.confirm('此操作不可恢复！再次确认删除个人数据？', false)
    purgeData = second
    if (!second) ui.info('已选择保留个人数据。')
  }

  ui.stepHeader(3, 3, '确认卸载')
  const confirmed = await ui.confirm(`确认卸载插件 ${pluginId}？`, true)
  if (!confirmed) {
    ui.result({ title: '卸载已取消', skipped: ['未修改任何插件与数据。'] })
    return
  }

  ui.progress(`正在卸载 ${pluginId}…`)
  const data = await callDaemonAdmin(live, '/api/agent-pack/plugins/uninstall', { pluginId, purgeData })
  const res = data.result || data
  const done = [`已卸载插件 ${pluginId}${res.removedFiles ? '（已清理版本槽）' : ''}`]
  if (res.purgedData) done.push(`已清除个人数据：${dataDir}`)
  const skipped = res.purgedData ? [] : [`保留个人数据：${dataDir}`]
  ui.result({
    title: '卸载完成',
    done,
    skipped,
    next: ['dsh-agent-pack status', 'dsh-agent-pack install <npm-spec> 可随时重新安装'],
  })
}

async function runUninstallAllFlow(ui, { flags, homeDir }) {
  const repoDir = stringFlag(flags, 'repo-dir')
  const dryRun = Boolean(flags['dry-run'])
  const purgeData = Boolean(flags['purge-data'])
  const confirmPurge = Boolean(flags.yes)

  // Non-interactive contract: keep JSON (and --dry-run preview) exactly as before.
  if (!ui.interactive || flags.json || flags.yes || dryRun) {
    if (dryRun) {
      const plan = planFullUninstall({ homeDir, repoDir })
      console.log(JSON.stringify({ ok: true, dryRun: true, plan, dataPreserved: !(purgeData && confirmPurge) }, null, 2))
      return
    }
    const result = executeFullUninstall({ homeDir, repoDir, dryRun: false, purgeData, confirmPurge })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exitCode = 1
    return
  }

  ui.banner({ command: 'uninstall-all' })
  const plan = planFullUninstall({ homeDir, repoDir })
  const removalLines = [
    ...plan.installedPlatforms.map((p) => `宿主 ${p.name || p.id}：${(p.installedBundles || []).join(', ') || '-'}`),
    ...plan.connectedConnectors.map((c) => `连接器 ${c.name || c.id}：${(c.installedBundles || []).join(', ') || '-'}`),
    ...plan.sharedRuntimePaths.map((p) => `运行时文件：${p}`),
  ]

  ui.write('')
  ui.write('  将移除以下内容：')
  if (removalLines.length === 0) ui.info('未检测到已安装的宿主或运行时文件。')
  for (const line of removalLines) ui.write(`    ${'-'} ${line}`)
  ui.write('')
  ui.write('  以下个人数据默认保留：')
  if (plan.preservedDataPaths.length === 0) ui.info('未发现个人数据目录。')
  for (const p of plan.preservedDataPaths) ui.write(`    ${'+'} ${p}`)

  const total = 2
  let doPurge = false
  ui.stepHeader(1, total, '选择是否保留个人数据')
  const wantPurge = await ui.confirm('是否同时清除上述个人记忆数据？（默认保留）', false)
  if (wantPurge) {
    ui.warn('清除后不可恢复：个人记忆、SSH 主机、公众号文章与 CI/CD 历史将被永久删除。')
    const second = await ui.confirm('再次确认清除全部个人数据？', false)
    doPurge = second
    if (!second) ui.info('已选择保留个人数据。')
  }

  ui.stepHeader(2, total, '确认执行全量卸载')
  ui.summary('卸载计划', [
    { label: '移除宿主/连接器', value: `${plan.installedPlatforms.length + plan.connectedConnectors.length} 项` },
    { label: '移除运行时文件', value: `${plan.sharedRuntimePaths.length} 项` },
    { label: '个人数据', value: doPurge ? '清除（已二次确认）' : `保留（${plan.preservedDataPaths.length} 项）` },
  ])
  const confirmed = await ui.confirm('确认执行全量卸载？', true)
  if (!confirmed) {
    ui.result({ title: '卸载已取消', skipped: ['未修改任何宿主配置或数据。'] })
    return
  }

  ui.progress('正在执行全量卸载…')
  const result = executeFullUninstall({
    homeDir,
    repoDir,
    dryRun: false,
    purgeData: doPurge,
    confirmPurge: doPurge,
  })
  const done = [
    ...result.removedPlatforms.map((r) => `已移除宿主 ${r.hostId} · ${r.bundle}`),
    ...result.disconnectedConnectors.map((r) => `已断开连接器 ${r.hostId} · ${r.bundle}`),
    ...result.removedRuntimePaths.map((p) => `已移除运行时文件：${p}`),
    ...result.purgedDataPaths.map((p) => `已清除个人数据：${p}`),
  ]
  const skipped = result.dataPreserved ? result.preservedDataPaths.map((p) => `保留个人数据：${p}`) : []
  const errors = (result.errors || []).map((e) => `${e.hostId || e.path || 'unknown'}: ${e.error}`)
  ui.result({
    title: result.ok ? '全量卸载完成' : '全量卸载完成（存在错误）',
    done,
    skipped,
    errors,
    next: ['npx -y @hongmaple0820/dsh-agent-pack setup   # 重新接入宿主'],
  })
  if (!result.ok) process.exitCode = 1
}

async function runUpdateFlow(ui, { target, flags, homeDir }) {
  const registry = stringFlag(flags, 'registry')
  const checkOnly = Boolean(flags['check-only'])
  const auto = Boolean(flags.auto)
  const all = Boolean(flags.all) || !target

  // Non-interactive contract: --check-only / --auto / --json / --yes / non-TTY stay pure JSON.
  if (!ui.interactive || flags.json || flags.yes || checkOnly || auto) {
    const live = await probeLock(homeDir)
    if (!live) {
      console.error('[dsh-agent-pack] daemon is not running.')
      process.exitCode = 1
      return
    }
    if (checkOnly) {
      const data = await callDaemonAdmin(live, '/api/agent-pack/updates/check', { registry })
      console.log(JSON.stringify(data, null, 2))
      return
    }
    const body = all
      ? { all: true, registry }
      : { pluginId: target, targetVersion: stringFlag(flags, 'version') || 'latest', registry }
    const data = await callDaemonAdmin(live, '/api/agent-pack/updates/apply', body)
    console.log(JSON.stringify(data, null, 2))
    return
  }

  ui.banner({ command: 'update' })
  const live = await resolveLiveDaemon(homeDir, { autoStart: true })
  ui.progress('正在检查可用更新…')
  const check = await callDaemonAdmin(live, '/api/agent-pack/updates/check', { registry })
  const allUpdates = Object.values(check.updates || {})
  const updates = allUpdates.filter((u) => u.hasUpdate)
  const checkErrors = allUpdates.filter((u) => u.error)

  if (updates.length === 0) {
    ui.summary('更新检查', [
      { label: '已检查插件', value: `${allUpdates.length} 个` },
      { label: '可更新', value: '0 个' },
      { label: 'Registry', value: check.registry || registry || '默认' },
    ])
    ui.result({
      title: '已是最新版本',
      skipped: checkErrors.map((u) => `${u.pluginId}：检查失败 ${u.error}`),
      next: ['dsh-agent-pack status', 'dsh-agent-pack start --open'],
    })
    return
  }

  ui.write('')
  ui.write(`  发现 ${updates.length} 个可更新插件：`)
  for (const u of updates) {
    ui.write(`    ${u.pluginId}  ${u.currentVersion} ${'→'} ${u.latestVersion}  (${u.updateKind || 'update'})`)
  }
  ui.summary('更新计划', [
    { label: '目标', value: all ? '全部可更新插件' : target },
    { label: '同步内容', value: '新版本插件文件与运行配置（版本隔离安装，失败自动回滚；个人数据保留）' },
    { label: 'Registry', value: check.registry || registry || '默认' },
  ])
  const confirmed = await ui.confirm(`确认更新上述 ${updates.length} 个插件？`, true)
  if (!confirmed) {
    ui.result({ title: '更新已取消', skipped: ['未修改任何插件。'] })
    return
  }

  ui.progress('正在下载并切换新版本（失败会自动回滚）…')
  let done = []
  let errors = []
  if (all) {
    const data = await callDaemonAdmin(live, '/api/agent-pack/updates/apply', { all: true, registry })
    done = (data.applied || []).map((a) => `${a.pluginId}: ${a.fromVersion} ${'→'} ${a.toVersion}`)
    errors = (data.failed || []).map((f) => `${f.pluginId}: ${f.error}${f.rolledBack ? '（已自动回滚）' : ''}`)
  } else {
    const data = await callDaemonAdmin(live, '/api/agent-pack/updates/apply', {
      pluginId: target,
      targetVersion: stringFlag(flags, 'version') || 'latest',
      registry,
    })
    if (data.updated) done = [`${target}: ${data.fromVersion} ${'→'} ${data.toVersion}`]
    else errors = [`${target}: 未更新`]
  }
  ui.result({
    title: errors.length === 0 ? '更新完成' : '更新完成（存在失败项）',
    done,
    errors,
    next: ['dsh-agent-pack status', 'dsh-agent-pack start --open'],
  })
  if (errors.length > 0) process.exitCode = 1
}

async function runUpdatePlatformsFlow(ui, { target, flags, homeDir }) {
  const repoDir = stringFlag(flags, 'repo-dir')
  const dryRun = Boolean(flags['dry-run'])
  const force = Boolean(flags.force)
  const rawTargets = target || stringFlag(flags, 'hosts') || 'all'
  const targets = rawTargets.split(',').map((s) => s.trim()).filter(Boolean)
  const mode = stringFlag(flags, 'mode') || 'auto'

  if (!ui.interactive || flags.json || flags.yes || dryRun) {
    const result = syncUpdatedPlatforms({ targets, mode, force, dryRun, repoDir, homeDir })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exitCode = 1
    return
  }

  ui.banner({ command: 'update-platforms' })
  const report = inspectAllPlatforms({ homeDir, repoDir })
  const candidates = report.platforms.filter((p) => {
    if (!p.installed) return false
    if (targets.length > 0 && !targets.includes('all') && !targets.includes(p.id)) return false
    return force ? true : p.drifted
  })

  if (candidates.length === 0) {
    ui.result({
      title: '宿主插件已是最新',
      skipped: [`已检查 ${report.summary.installed} 个已接入宿主，未发现漂移或过期文件。`],
      next: ['dsh-agent-pack platform-status', 'dsh-agent-pack start --open'],
    })
    return
  }

  ui.write('')
  ui.write(`  发现 ${candidates.length} 个需要同步的宿主：`)
  for (const p of candidates) {
    const from = p.installedVersion || p.bundleDetails?.[0]?.installedVersion || '?'
    const to = p.availableVersion || report.coreVersion
    const reason = p.driftedReasons?.length ? ` (${p.driftedReasons.join(', ')})` : force ? ' (force)' : ''
    ui.write(`    ${p.id}  ${from} ${'→'} ${to}${reason}`)
    for (const d of (p.driftDetails || []).slice(0, 4)) {
      ui.write(`      ! [${d.code}] ${d.message}`)
      if (d.hint) ui.write(`        → ${d.hint}`)
    }
  }
  ui.summary('同步计划', [
    { label: '目标宿主', value: candidates.map((p) => p.id).join(', ') },
    { label: '同步内容', value: '刷新已安装插件包文件与 SHA-256 安装凭据，写入前保存按宿主回滚快照，保留个人数据' },
    { label: '安装模式', value: mode },
    { label: '强制刷新', value: force ? '是' : '否（仅漂移项）' },
  ])
  const confirmed = await ui.confirm(`确认同步上述 ${candidates.length} 个宿主？`, true)
  if (!confirmed) {
    ui.result({ title: '同步已取消', skipped: ['未修改任何宿主文件。'] })
    return
  }

  ui.progress('正在同步宿主插件包…')
  const result = syncUpdatedPlatforms({ targets, mode, force, dryRun: false, repoDir, homeDir })
  const rollbackTips = (result.updated || [])
    .filter((u) => u.rollbackId)
    .slice(0, 2)
    .map((u) => `dsh-agent-pack rollback-platform ${u.hostId} --dry-run`)
  ui.result({
    title: result.ok ? '宿主插件同步完成' : '宿主插件同步完成（存在错误）',
    done: (result.updated || []).map((u) => `${u.name || u.hostId} · ${u.bundle} → ${u.installPath || '已刷新'}${u.rollbackId ? `（快照 ${u.rollbackId}）` : ''}`),
    skipped: (result.skipped || []).map((s) => `${s.hostId}：已是最新`),
    errors: (result.errors || []).map((e) => `${e.hostId} · ${e.bundle}: ${e.error}${e.hint ? `（建议：${e.hint}）` : ''}`),
    next: ['dsh-agent-pack platform-status', ...rollbackTips, 'dsh-agent-pack doctor'],
  })
  if (!result.ok) process.exitCode = 1
}

async function runRollbackPlatformFlow(ui, { target, flags, homeDir }) {
  const dryRun = Boolean(flags['dry-run'])
  const listOnly = Boolean(flags.list)
  const backupId = stringFlag(flags, 'backup')

  if (!ui.interactive || flags.json || flags.yes || dryRun || listOnly) {
    if (listOnly || !target) {
      const listing = listPlatformRollbacks({ hostId: target || undefined, homeDir })
      console.log(JSON.stringify(listing, null, 2))
      return
    }
    const result = rollbackPlatform(target, { backupId, dryRun, homeDir })
    console.log(JSON.stringify(result, null, 2))
    if (!result.ok) process.exitCode = 1
    return
  }

  ui.banner({ command: 'rollback-platform' })
  const listing = listPlatformRollbacks({ homeDir })
  const availableHosts = listing.hosts.filter((h) => h.count > 0)
  if (availableHosts.length === 0) {
    ui.result({
      title: '暂无可回滚的宿主快照',
      skipped: ['请先执行 dsh-agent-pack connect 或 update-platforms 后再使用按宿主回滚。'],
      next: ['dsh-agent-pack platform-status', 'dsh-agent-pack doctor --fix'],
    })
    return
  }

  let hostId = target
  if (!hostId) {
    hostId = await ui.select({
      step: 1,
      total: 2,
      title: '选择要回滚的宿主',
      options: availableHosts.map((h) => ({
        value: h.hostId,
        label: h.name || h.hostId,
        desc: `${h.count} 个快照 · 最新 ${h.latestId}`,
      })),
      defaultIndex: 0,
    })
  }

  const hostEntry = availableHosts.find((h) => h.hostId === hostId)
  if (!hostEntry) {
    throw new Error(`宿主 ${hostId} 暂无可用回滚快照。`)
  }

  let chosenBackupId = backupId
  if (!chosenBackupId && hostEntry.snapshots.length > 1) {
    chosenBackupId = await ui.select({
      step: 2,
      total: 2,
      title: `选择 ${hostEntry.name} 的回滚快照`,
      options: hostEntry.snapshots.map((s) => ({
        value: s.id,
        label: s.id,
        desc: `${s.action || 'connect'} · ${s.bundle || '-'} · ${s.createdAt}`,
      })),
      defaultIndex: 0,
    })
  } else if (!chosenBackupId) {
    chosenBackupId = hostEntry.snapshots[0].id
  }

  const preview = rollbackPlatform(hostId, { backupId: chosenBackupId, dryRun: true, homeDir })
  ui.summary('按宿主回滚计划', [
    { label: '目标宿主', value: `${preview.name} (${preview.hostId})` },
    { label: '目标快照', value: `${preview.snapshotId} (${preview.snapshotCreatedAt || '-'})` },
    { label: '恢复动作', value: `${preview.actions.length} 项（覆盖前自动生成 .dsh-pre-rollback 安全备份）` },
    { label: '个人数据', value: '严格保留（不修改 ~/.dsh-agent-pack/data）' },
  ])
  for (const act of preview.actions) {
    if (act.type === 'restore-file') ui.write(`    恢复配置：${act.to} ← ${act.from}`)
    else if (act.type === 'remove-created-file') ui.write(`    移除新增配置：${act.path}`)
    else if (act.type === 'remove-created-dir') ui.write(`    移除新增插件目录：${act.path}`)
  }

  const confirmed = await ui.confirm(`确认回滚宿主 ${preview.hostId}？`, false)
  if (!confirmed) {
    ui.result({ title: '回滚已取消', skipped: ['未修改任何宿主文件。'] })
    return
  }

  ui.progress(`正在回滚 ${preview.hostId}…`)
  const result = rollbackPlatform(hostId, { backupId: chosenBackupId, dryRun: false, homeDir })
  ui.result({
    title: result.ok ? '宿主回滚完成' : '宿主回滚完成（存在错误）',
    done: [
      ...(result.restoredFiles || []).map((f) => `已恢复：${f.path}`),
      ...(result.removedPaths || []).map((p) => `已清理：${p}`),
    ],
    warnings: (result.safetyBackups || []).length > 0 ? [`已保存回滚前安全备份 ${result.safetyBackups.length} 份`] : [],
    errors: (result.errors || []).map((e) => e.error),
    next: ['dsh-agent-pack platform-status', 'dsh-agent-pack doctor'],
  })
  if (!result.ok) process.exitCode = 1
}

async function runMenu(ui) {
  const choice = await ui.select({
    title: '请选择要执行的操作',
    options: [
      { value: 'start', label: '启动并打开 Web 工作台', desc: 'start --open' },
      { value: 'setup', label: '接入宿主向导', desc: '选择宿主、插件包与安装模式' },
      { value: 'doctor', label: '环境体检', desc: 'doctor' },
      { value: 'platform-status', label: '查看宿主接入状态', desc: 'platform-status' },
      { value: 'update-platforms', label: '更新已接入的宿主插件', desc: 'update-platforms' },
      { value: 'rollback-platform', label: '按宿主回滚配置与插件', desc: 'rollback-platform' },
      { value: 'uninstall-all', label: '卸载全部宿主接入（默认保留个人数据）', desc: 'uninstall-all' },
      { value: 'exit', label: '退出', desc: '' },
    ],
    defaultIndex: 0,
  })
  return choice
}

async function main() {
  const rawArgv = process.argv.slice(2)
  const parsed = parseArgs(rawArgv)
  let cmd = parsed.cmd
  const target = parsed.target
  const flags = parsed.flags
  const homeDir = resolveHomeDir(typeof flags.home === 'string' ? flags.home : undefined)
  const ui = createCliUi({ flags, version: PACK_VERSION })
  let bannerShown = false
  const showBanner = (command) => {
    if (bannerShown || !ui.interactive) return
    ui.banner({ command })
    bannerShown = true
  }

  try {
    if (cmd === 'help' || cmd === '-h' || cmd === '--help' || flags.help) {
      printHelp()
      return
    }
    if (rawArgv.length === 1 && flags.version) {
      console.log(PACK_VERSION)
      return
    }

    // No-argument entry: TTY gets a branded interactive menu; non-TTY keeps the original
    // daemon start behavior so process managers and CI can still spawn it directly.
    if (rawArgv.length === 0 && ui.interactive) {
      ui.banner()
      bannerShown = true
      const choice = await runMenu(ui)
      if (choice === 'exit') return
      if (choice === 'start') {
        cmd = 'start'
        flags.open = true
      } else {
        cmd = choice
      }
    }

    if (cmd === 'doctor') {
      showBanner('doctor')
      const report = await runDoctor({
        homeDir,
        fix: Boolean(flags.fix),
        // Probe the update source by default; `--offline` skips the network check (`--network` stays accepted).
        probeNetwork: !flags.offline,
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

    if (cmd === 'connect' || cmd === 'setup') {
      await runSetupOrConnectFlow(ui, { cmd, target, flags, homeDir })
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

    if (cmd === 'platform-status') {
      const report = inspectAllPlatforms({
        repoDir: stringFlag(flags, 'repo-dir'),
        homeDir: typeof flags.home === 'string' ? homeDir : undefined,
      })
      if (flags.json) {
        console.log(JSON.stringify(report, null, 2))
      } else {
        showBanner('platform-status')
        console.log(`DSH Agent Pack Platforms v${report.coreVersion} (defaultMode=${report.defaultMode})`)
        for (const p of report.platforms) {
          const mark = p.drifted ? '!' : (p.installed ? '✓' : (p.detected ? '·' : ' '))
          const bundles = p.installedBundles.length > 0 ? p.installedBundles.join(',') : '-'
          const driftDetail = p.driftedFiles.length > 0 ? p.driftedFiles.join(', ') : (p.driftedReasons || []).join(', ')
          const drift = p.drifted ? ` [DRIFT: ${driftDetail || 'outdated'}]` : ''
          const rb = p.rollbackCount > 0 ? ` [rollbacks=${p.rollbackCount}]` : ''
          console.log(`  ${mark} ${p.id.padEnd(15)} [${p.kind.padEnd(13)}] detected=${p.detected ? 'yes' : 'no '} bundles=${bundles}${drift}${rb}`)
          if (p.drifted && Array.isArray(p.driftDetails)) {
            for (const d of p.driftDetails) {
              console.log(`      ! [${d.code}] ${d.message}`)
              if (d.hint) console.log(`        -> ${d.hint} (${d.suggestedCommand})`)
            }
          }
        }
        console.log(`Summary: ${report.summary.detected}/${report.summary.total} detected, ${report.summary.installed} installed (${report.summary.nativeInstalled} native, ${report.summary.connectorInstalled} mcp), ${report.summary.drifted} drifted, ${report.summary.rollbackReady || 0} rollback-ready`)
      }
      return
    }

    if (cmd === 'update-platforms') {
      await runUpdatePlatformsFlow(ui, { target, flags, homeDir })
      return
    }

    if (cmd === 'rollback-platform') {
      await runRollbackPlatformFlow(ui, { target, flags, homeDir })
      return
    }

    if (cmd === 'uninstall-all') {
      await runUninstallAllFlow(ui, { flags, homeDir })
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
    await runInstallFlow(ui, { target, flags, homeDir })
    return
  }

  if (cmd === 'uninstall') {
    await runUninstallPluginFlow(ui, { target, flags, homeDir })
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
    await runUpdateFlow(ui, { target, flags, homeDir })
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
    const ext = exportExtendedPlatformBundles({
      outDir,
      homeDir: typeof flags.home === 'string' ? homeDir : undefined,
      mode,
    })
    console.log(`[dsh-agent-pack] exported ${result.count + ext.count} host plugin bundles (${result.mode}) to ${result.outDir}`)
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
    showBanner('start')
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

  console.error(`Unknown command: ${cmd}. Supported: start | stop | status | open | doctor | connect | disconnect | platform-status | update-platforms | rollback-platform | uninstall-all | bootstrap | install | uninstall | update | check-updates | export-adapters | sync-marketplace`)
  process.exitCode = 1
  } catch (err) {
    if (err instanceof CliCancelError) throw err
    if (ui.interactive) {
      // Interactive users want a readable failure, not a stack trace with author-less framing.
      ui.error(`执行失败：${err?.message || String(err)}`)
      ui.info(`如需排查请加 --json 查看机器可读结果，或执行 dsh-agent-pack doctor。`)
      process.exitCode = 1
      return
    }
    throw err
  } finally {
    ui.close()
  }
}

main().catch((err) => {
  if (err instanceof CliCancelError) {
    process.stderr.write(`! ${err.message}\n`)
    process.exitCode = 130
    // Ensure the process exits even if stdin/readline still holds the event loop open.
    process.exit(130)
  }
  console.error('[dsh-agent-pack] fatal:', err?.stack || err)
  process.exitCode = 1
})
