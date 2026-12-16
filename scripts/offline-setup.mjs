#!/usr/bin/env node
/**
 * Air-gapped / offline guided installer for DSH Plugin Pack offline bundles:
 *  1. Verifies Node.js >= 22 + built-in node:sqlite
 *  2. Verifies bundle integrity against BUNDLE-SHA256SUMS.txt (zero network)
 *  3. Detects all 14 Agent hosts (8 native plugin platforms + 6 MCP connectors)
 *  4. Connects selected hosts strictly in local/offline mode pointing at this bundle
 *  5. Runs offline environment doctor (probeNetwork: false) & optional local Web Workbench launch
 *
 * Usage:
 *   node offline-setup.mjs [--verify-only] [--hosts=auto|all|id1,id2] [--bundle=dsh-pack-all]
 *                          [--profile=core|full|workbench-only] [--dry-run] [--yes] [--json]
 *                          [--open] [--skip-doctor] [--user-home=<dir>] [--home=<dir>]
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const BUNDLE_ROOT = dirname(fileURLToPath(import.meta.url))
const PACKAGES_DIR = join(BUNDLE_ROOT, 'packages')
const AGENT_PACK_LIB = join(PACKAGES_DIR, 'dsh-agent-pack', 'lib')

const VALUE_FLAGS = new Set(['hosts', 'bundle', 'profile', 'home', 'user-home', 'checksums'])

const BUNDLE_CHOICES = [
  { value: 'dsh-pack-all', label: 'dsh-pack-all', desc: '全家桶：一次接入 4 大核心插件（推荐）' },
  { value: 'dsh-aihot', label: 'dsh-aihot', desc: 'AI 热点与模型动态' },
  { value: 'dsh-remote', label: 'dsh-remote', desc: '远程运维工作台' },
  { value: 'dsh-wxmp', label: 'dsh-wxmp', desc: '公众号热点雷达' },
  { value: 'dsh-cicd', label: 'dsh-cicd', desc: '轻量 CI/CD' },
]

function parseArgs(argv) {
  const flags = {}
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i]
    if (tok.startsWith('--')) {
      const eq = tok.indexOf('=')
      if (eq > 0) {
        flags[tok.slice(2, eq)] = tok.slice(eq + 1)
      } else {
        const key = tok.slice(2)
        if (VALUE_FLAGS.has(key) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
          flags[key] = argv[++i]
        } else {
          flags[key] = true
        }
      }
    } else if (tok === '-y') {
      flags.yes = true
    } else if (tok === '-h') {
      flags.help = true
    } else {
      positional.push(tok)
    }
  }
  return { positional, flags }
}

function strFlag(flags, key) {
  return typeof flags[key] === 'string' && flags[key].trim() ? flags[key].trim() : undefined
}

function sha256File(filePath) {
  const hash = createHash('sha256')
  hash.update(readFileSync(filePath))
  return hash.digest('hex')
}

export function verifyOfflineRuntime() {
  const major = Number(process.versions.node.split('.')[0])
  let sqliteOk = false
  try {
    const req = createRequire(import.meta.url)
    const mod = req('node:sqlite')
    sqliteOk = typeof mod?.DatabaseSync === 'function'
  } catch {
    sqliteOk = false
  }
  return {
    ok: major >= 22 && sqliteOk,
    nodeVersion: process.versions.node,
    major,
    sqliteOk,
  }
}

export function verifyBundleChecksums(bundleRoot = BUNDLE_ROOT, checksumFileName = 'BUNDLE-SHA256SUMS.txt') {
  const root = resolve(bundleRoot)
  const checksumFile = join(root, checksumFileName)
  if (!existsSync(checksumFile)) {
    return {
      ok: false,
      checksumFile,
      error: `Missing checksum manifest: ${checksumFile}`,
      totalFiles: 0,
      verifiedFiles: 0,
      missingFiles: [],
      mismatchedFiles: [],
    }
  }
  const lines = readFileSync(checksumFile, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))

  if (lines.length === 0) {
    return {
      ok: false,
      checksumFile,
      error: 'Checksum manifest is empty',
      totalFiles: 0,
      verifiedFiles: 0,
      missingFiles: [],
      mismatchedFiles: [],
    }
  }

  const missingFiles = []
  const mismatchedFiles = []
  const invalidLines = []
  let verifiedFiles = 0

  for (const line of lines) {
    const m = /^([0-9a-f]{64})  (.+)$/.exec(line)
    if (!m) {
      invalidLines.push(line)
      continue
    }
    const expected = m[1]
    const rel = m[2].replace(/\\/g, '/')
    if (rel.startsWith('/') || rel.includes('..') || /^[a-zA-Z]:/.test(rel)) {
      invalidLines.push(line)
      continue
    }
    const target = resolve(root, rel)
    if (!target.startsWith(root)) {
      invalidLines.push(line)
      continue
    }
    if (!existsSync(target)) {
      missingFiles.push(rel)
      continue
    }
    const actual = sha256File(target)
    if (actual !== expected) {
      mismatchedFiles.push({ file: rel, expected: expected.slice(0, 12), actual: actual.slice(0, 12) })
    } else {
      verifiedFiles += 1
    }
  }

  const ok = invalidLines.length === 0 && missingFiles.length === 0 && mismatchedFiles.length === 0
  return {
    ok,
    checksumFile,
    totalFiles: lines.length,
    verifiedFiles,
    missingFiles,
    mismatchedFiles,
    invalidLines,
  }
}

function openBrowserSafe(rawUrl) {
  const parsed = new URL(rawUrl)
  if (!['http:', 'https:'].includes(parsed.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error(`Refusing non-loopback URL: ${parsed.href}`)
  }
  const href = parsed.href
  if (process.platform === 'win32') {
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', href], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  } else if (process.platform === 'darwin') {
    spawn('open', [href], { detached: true, stdio: 'ignore' }).unref()
  } else {
    spawn('xdg-open', [href], { detached: true, stdio: 'ignore' }).unref()
  }
}

async function loadBundledModules() {
  const load = (file) => import(pathToFileURL(join(AGENT_PACK_LIB, file)).href)
  const [pathsMod, connMod, lifeMod, docMod, uiMod, bridgeMod] = await Promise.all([
    load('paths.js'),
    load('host-connector.js'),
    load('platform-lifecycle.js'),
    load('doctor.js'),
    load('cli-ui.js'),
    load('stdio-bridge.js'),
  ])
  return { pathsMod, connMod, lifeMod, docMod, uiMod, bridgeMod }
}

function printHelp() {
  console.log(`DSH Plugin Pack Offline Setup — 断网离线安装与校验向导

用法:
  node offline-setup.mjs                        交互式断网接入向导（校验和 → 选择宿主 → 本地接入 → 体检）
  node offline-setup.mjs --verify-only [--json] 仅校验 Node.js >= 22 与 BUNDLE-SHA256SUMS.txt 完整性
  node offline-setup.mjs --hosts=auto|all|<id1,id2> [--bundle=dsh-pack-all] [--dry-run] [--yes] [--json]
                         [--open] [--skip-doctor] [--home=<dir>] [--user-home=<dir>]

说明:
  全程零网络请求，不调用 npx 或 npm registry，所有宿主配置均指向本离线解压目录。`)
}

export async function runOfflineSetup(argv = process.argv.slice(2)) {
  const { positional, flags } = parseArgs(argv)
  if (flags.help) {
    printHelp()
    return { ok: true, help: true }
  }

  const runtime = verifyOfflineRuntime()
  const checksumName = strFlag(flags, 'checksums') || 'BUNDLE-SHA256SUMS.txt'
  const checksums = flags['skip-verify']
    ? { ok: true, skipped: true, totalFiles: 0, verifiedFiles: 0, missingFiles: [], mismatchedFiles: [] }
    : verifyBundleChecksums(BUNDLE_ROOT, checksumName)

  const verifyOnly = Boolean(flags['verify-only'])
  if (verifyOnly) {
    const out = { ok: runtime.ok && checksums.ok, bundleRoot: BUNDLE_ROOT, runtime, checksums }
    console.log(JSON.stringify(out, null, 2))
    if (!out.ok) process.exitCode = 1
    return out
  }

  if (!runtime.ok) {
    const errOut = {
      ok: false,
      error: `Node.js >= 22 with built-in node:sqlite is required (current: v${runtime.nodeVersion})`,
      runtime,
      checksums,
    }
    console.log(JSON.stringify(errOut, null, 2))
    process.exitCode = 1
    return errOut
  }

  if (!checksums.ok) {
    const errOut = {
      ok: false,
      error: checksums.error || 'Offline bundle checksum verification failed (file missing or tampered)',
      runtime,
      checksums,
    }
    console.log(JSON.stringify(errOut, null, 2))
    process.exitCode = 1
    return errOut
  }

  const { pathsMod, connMod, lifeMod, docMod, uiMod, bridgeMod } = await loadBundledModules()
  const userHome = resolve(strFlag(flags, 'user-home') || homedir())
  const homeDir = pathsMod.resolveHomeDir(strFlag(flags, 'home'))
  const bundleFlag = strFlag(flags, 'bundle') || 'dsh-pack-all'
  const profile = strFlag(flags, 'profile') || 'core'
  const rawHosts = strFlag(flags, 'hosts') || positional[0] || ''
  const explicitTargets = rawHosts ? rawHosts.split(',').map((s) => s.trim()).filter(Boolean) : []
  const dryRun = Boolean(flags['dry-run'])
  const skipDoctor = Boolean(flags['skip-doctor'])

  const ui = uiMod.createCliUi({ flags, version: pathsMod.PACK_VERSION })

  try {
    // Non-interactive / script / dry-run mode: strict pure JSON, zero prompts.
    if (!ui.interactive || flags.json || flags.yes || dryRun) {
      const targets = explicitTargets.length > 0 ? explicitTargets : ['auto']
      const connect = connMod.connectAgentHosts({
        targets,
        mode: 'local',
        bundle: bundleFlag,
        profile,
        repoDir: BUNDLE_ROOT,
        packagesRoot: PACKAGES_DIR,
        userHome,
        homeDir,
        dryRun,
      })
      const doctor = (!dryRun && !skipDoctor)
        ? await docMod.runDoctor({
          homeDir,
          userHome,
          packagesRoot: PACKAGES_DIR,
          probeNetwork: false,
        })
        : null
      const out = {
        ok: Boolean(connect.ok && (!doctor || doctor.ok)),
        offline: true,
        dryRun,
        bundleRoot: BUNDLE_ROOT,
        runtime,
        checksums,
        connect,
        doctor,
      }
      console.log(JSON.stringify(out, null, 2))
      if (!out.ok) process.exitCode = 1
      return out
    }

    // Interactive TTY offline wizard
    ui.banner({ command: 'offline-setup' })
    ui.info(`离线目录：${BUNDLE_ROOT}`)
    ui.info(`完整性校验通过：${checksums.verifiedFiles}/${checksums.totalFiles} 个文件 SHA-256 校验一致（Node v${runtime.nodeVersion}）`)

    const report = lifeMod.inspectAllPlatforms({
      userHome,
      homeDir,
      repoDir: BUNDLE_ROOT,
      packagesRoot: PACKAGES_DIR,
    })

    let targets = explicitTargets
    let bundle = bundleFlag
    let openAfter = Boolean(flags.open)

    if (targets.length === 0) {
      const hostOptions = report.platforms.map((p) => ({
        value: p.id,
        label: p.name || p.id,
        desc: p.kind === 'native-plugin' ? '原生插件' : 'MCP 连接器',
        detected: p.detected,
        installed: p.installed,
      }))
      const detectedIds = report.platforms.filter((p) => p.detected).map((p) => p.id)
      const fallbackDefaults = ['claude-code', 'codex', 'dsh', 'workbuddy'].filter((id) => hostOptions.some((o) => o.value === id))
      const defaults = detectedIds.length > 0 ? detectedIds : (fallbackDefaults.length > 0 ? fallbackDefaults : [hostOptions[0].value])

      const total = 3
      targets = await ui.multiSelect({
        step: 1,
        total,
        title: '选择要离线接入的宿主',
        hint: '已检测到的宿主默认勾选；输入编号（逗号分隔）调整，a 全选，回车确认默认。',
        options: hostOptions,
        defaults,
      })
      bundle = await ui.select({
        step: 2,
        total,
        title: '选择要安装的离线插件包',
        options: BUNDLE_CHOICES,
        defaultIndex: 0,
      })
      openAfter = await ui.confirm('接入完成后立即启动离线 Daemon 并打开本地 Web 工作台？', true)
    }

    ui.summary('离线安装计划（零网络请求）', [
      { label: '离线包路径', value: BUNDLE_ROOT },
      { label: '完整性校验', value: `${checksums.verifiedFiles}/${checksums.totalFiles} 文件 SHA-256 通过` },
      { label: '目标宿主', value: targets.join(', ') },
      { label: '插件包', value: bundle },
      { label: '安装模式', value: 'local（强制指向离线目录，不访问外网）' },
      { label: '数据目录', value: homeDir },
    ])

    const confirmed = await ui.confirm('确认执行断网离线安装？', true)
    if (!confirmed) {
      ui.result({ title: '已取消离线安装', skipped: ['未修改任何宿主配置。'] })
      return { ok: true, cancelled: true }
    }

    ui.progress(`正在离线接入 ${targets.length} 个宿主（自动备份原配置并生成回滚快照）…`)
    const connect = connMod.connectAgentHosts({
      targets,
      mode: 'local',
      bundle,
      profile,
      repoDir: BUNDLE_ROOT,
      packagesRoot: PACKAGES_DIR,
      userHome,
      homeDir,
      dryRun: false,
    })

    const done = connect.connected.map((c) => `${c.name || c.hostId} · ${c.bundle} → ${c.configPath || c.installPath}${c.rollbackId ? `（快照 ${c.rollbackId}）` : ''}`)
    const errors = connect.errors.map((e) => `${e.hostId}: ${e.error}`)

    if (!skipDoctor) {
      ui.progress('正在执行离线环境体检（doctor --offline）…')
      const doc = await docMod.runDoctor({
        homeDir,
        userHome,
        packagesRoot: PACKAGES_DIR,
        probeNetwork: false,
      })
      done.push(`离线体检：${doc.summary.ok} 正常，${doc.summary.warn} 提示，${doc.summary.error} 错误`)
    }

    if (openAfter) {
      try {
        ui.progress('正在启动本地离线 Daemon 并打开 Web 工作台…')
        const daemon = await bridgeMod.ensureDaemon(homeDir)
        const res = await fetch(`http://127.0.0.1:${daemon.port}/api/agent-pack/auth/mint-code`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${daemon.token}` },
          body: JSON.stringify({ panel: 'plugins' }),
          signal: AbortSignal.timeout(5000),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        openBrowserSafe(data.url)
        done.push(`已打开本地离线工作台：${data.url}`)
      } catch (err) {
        errors.push(`自动打开工作台失败：${err?.message || err}（可双击 start-workbench.cmd 手动启动）`)
      }
    }

    ui.result({
      title: connect.ok ? '离线安装完成' : '离线安装完成（存在错误）',
      done,
      errors,
      next: [
        'node packages/dsh-agent-pack/bin/daemon.mjs platform-status',
        'node packages/dsh-agent-pack/bin/daemon.mjs doctor --offline',
      ],
    })
    if (!connect.ok) process.exitCode = 1
    return { ok: connect.ok, connect }
  } finally {
    ui.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runOfflineSetup().catch((err) => {
    if (err?.name === 'CliCancelError') {
      process.stderr.write(`! ${err.message}\n`)
      process.exit(130)
    }
    console.error('[offline-setup] fatal:', err?.message || err)
    process.exit(1)
  })
}
