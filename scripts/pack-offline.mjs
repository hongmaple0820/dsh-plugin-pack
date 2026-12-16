#!/usr/bin/env node
/**
 * Pure GitHub Releases offline bundle packager for dsh-plugin-pack:
 *  - Packs all 7 @hongmaple0820/dsh-* npm packages into individual .tgz tarballs (via node + npm-cli.js, shell: false)
 *  - Builds an unzip-and-run zero-network universal offline bundle (Windows .zip + macOS/Linux .tar.gz)
 *    containing all 7 extracted packages, native 4-host plugin manifests, LICENSE, OFFLINE-README.txt,
 *    and one-click start scripts (`start-workbench.cmd` / `start-workbench.sh`)
 *  - Verifies the extracted offline bundle in an isolated subprocess (boots daemon & mounts all 4 core plugins)
 *  - Generates unified SHA256SUMS.txt covering strictly the assets produced in this run
 *
 * Usage:
 *   node scripts/pack-offline.mjs [--version <ver>] [--out-dir <dir>] [--skip-selftest]
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { exportRepoMarketplace } from '../packages/dsh-agent-pack/lib/adapters.js'

const HERE = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(HERE, '..')

export const RELEASE_PACKAGES = Object.freeze([
  'dsh-agent-pack',
  'dsh-wxmp',
  'dsh-sidebar-layout',
  'dsh-user-data-backup',
  'dsh-aihot',
  'dsh-remote',
  'dsh-cicd',
])

export function resolveNpmCliScript() {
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
 * Invokes npm WITHOUT `shell: true` by running `node <npm-cli.js>` directly (falling back to `npm` on POSIX).
 */
export function runNpmSync(args, { cwd = REPO_ROOT, inherit = false, allowFail = false, env = process.env, timeout } = {}) {
  const npmCli = resolveNpmCliScript()
  const cmd = npmCli ? process.execPath : 'npm'
  const fullArgs = npmCli ? [npmCli, ...args] : args
  const res = spawnSync(cmd, fullArgs, {
    cwd,
    env,
    stdio: inherit ? 'inherit' : 'pipe',
    encoding: 'utf8',
    shell: false,
    windowsHide: !inherit,
    ...(Number.isFinite(timeout) && timeout > 0 ? { timeout, killSignal: 'SIGTERM' } : {}),
  })
  if (res.status !== 0 && !allowFail) {
    const safeArgs = args.map((a) => (a.startsWith('--otp=') ? '--otp=***' : a))
    const errMsg = res.error?.message ? ` (${res.error.message})` : ''
    const detail = res.stderr ? `\n${String(res.stderr).trim()}` : ''
    throw new Error(`npm failed: npm ${safeArgs.join(' ')} (exit=${res.status})${errMsg}${detail}`)
  }
  return res
}

export function parseOfflineArgs(argv = []) {
  const opts = {
    version: '',
    outDir: join(REPO_ROOT, 'dist', 'offline'),
    skipSelftest: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const nextVal = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${a}`)
      return argv[++i]
    }
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--version') opts.version = nextVal()
    else if (a.startsWith('--version=')) opts.version = a.slice(10)
    else if (a === '--out-dir') opts.outDir = resolve(nextVal())
    else if (a.startsWith('--out-dir=')) opts.outDir = resolve(a.slice(10))
    else if (a === '--skip-selftest') opts.skipSelftest = true
    else throw new Error(`Unknown argument: ${a}`)
  }
  opts.version = opts.version.replace(/^v/i, '')
  if (opts.version && (!/^[0-9A-Za-z][0-9A-Za-z._-]*$/.test(opts.version) || opts.version.includes('..'))) {
    throw new Error(`Invalid version: ${opts.version}`)
  }
  return opts
}

function defaultBundleVersion(root = REPO_ROOT) {
  const agentPkg = JSON.parse(readFileSync(join(root, 'packages', 'dsh-agent-pack', 'package.json'), 'utf8'))
  return String(agentPkg.version || '0.1.0')
}

function packNpmTarball(workspaceDir, destDir) {
  mkdirSync(destDir, { recursive: true })
  const res = runNpmSync(['pack', '--json', '--pack-destination', destDir], { cwd: workspaceDir, inherit: false })
  const info = JSON.parse(res.stdout || '[]')[0]
  if (!info?.filename) throw new Error(`npm pack returned no filename for ${workspaceDir}`)
  const fullPath = join(destDir, info.filename)
  return {
    path: fullPath,
    filename: info.filename,
    size: info.size || statSync(fullPath).size,
  }
}

function extractTarballToDir(tgzPath, targetDir) {
  mkdirSync(targetDir, { recursive: true })
  const stage = mkdtempSync(join(tmpdir(), 'dsh-extract-'))
  try {
    // Pass relative filename with cwd to avoid Windows GNU/BSD tar drive-letter colon parsing.
    execFileSync('tar', ['-xzf', basename(tgzPath), '-C', stage], {
      cwd: dirname(tgzPath),
      stdio: 'pipe',
      windowsHide: true,
    })
    const extracted = join(stage, 'package')
    if (!existsSync(extracted)) throw new Error(`Tarball missing package/ root: ${tgzPath}`)
    cpSync(extracted, targetDir, { recursive: true })
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

function moveFileSafe(src, dst) {
  try {
    renameSync(src, dst)
  } catch {
    cpSync(src, dst, { force: true })
    rmSync(src, { force: true })
  }
}

function archiveDir(srcParentDir, folderName, outArchivePath, format) {
  if (existsSync(outArchivePath)) rmSync(outArchivePath, { force: true })
  if (format === 'tar.gz') {
    // Write to a relative filename inside srcParentDir so GNU tar on Windows never treats C: as remote host.
    const tmpRelName = `${folderName}.tar.gz`
    const tmpFull = join(srcParentDir, tmpRelName)
    execFileSync('tar', ['-czf', tmpRelName, folderName], {
      cwd: srcParentDir,
      stdio: 'pipe',
      windowsHide: true,
    })
    moveFileSafe(tmpFull, outArchivePath)
    return
  }
  if (format === 'zip') {
    if (process.platform === 'win32') {
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Compress-Archive -LiteralPath $env:DSH_ZIP_SRC -DestinationPath $env:DSH_ZIP_DST -Force',
        ],
        {
          env: { ...process.env, DSH_ZIP_SRC: join(srcParentDir, folderName), DSH_ZIP_DST: outArchivePath },
          stdio: 'pipe',
          windowsHide: true,
        },
      )
    } else {
      const tmpRelName = `${folderName}.zip`
      const tmpFull = join(srcParentDir, tmpRelName)
      execFileSync('zip', ['-rq', tmpRelName, folderName], {
        cwd: srcParentDir,
        stdio: 'pipe',
        windowsHide: true,
      })
      moveFileSafe(tmpFull, outArchivePath)
    }
    return
  }
  throw new Error(`Unsupported archive format: ${format}`)
}

function sha256File(filePath) {
  const hash = createHash('sha256')
  hash.update(readFileSync(filePath))
  return hash.digest('hex')
}

function collectBundleRelFiles(dir, baseDir = dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name)
    const rel = relative(baseDir, abs).replace(/\\/g, '/')
    if (entry.isDirectory()) {
      collectBundleRelFiles(abs, baseDir, acc)
    } else if (entry.isFile() && rel !== 'BUNDLE-SHA256SUMS.txt') {
      acc.push(rel)
    }
  }
  return acc
}

function writeBundleChecksums(bundleDir) {
  const relFiles = collectBundleRelFiles(bundleDir).sort()
  const lines = relFiles.map((rel) => `${sha256File(join(bundleDir, rel))}  ${rel}`)
  const outPath = join(bundleDir, 'BUNDLE-SHA256SUMS.txt')
  writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8')
  return { outPath, count: relFiles.length }
}

function verifyOfflineBundle(bundleDir) {
  const verifyRes = spawnSync(process.execPath, [join(bundleDir, 'offline-setup.mjs'), '--verify-only', '--json'], {
    encoding: 'utf8',
    windowsHide: true,
  })
  if (verifyRes.status !== 0) {
    throw new Error(`Offline bundle checksum self-test failed (exit=${verifyRes.status}): ${verifyRes.stderr || verifyRes.stdout}`)
  }
  let verifyJson = null
  try {
    verifyJson = JSON.parse(verifyRes.stdout || '{}')
  } catch {
    throw new Error(`Offline bundle verify output is not valid JSON: ${verifyRes.stdout}`)
  }
  if (!verifyJson?.ok || !verifyJson?.checksums?.ok || !(verifyJson.checksums.verifiedFiles > 0)) {
    throw new Error(`Offline bundle checksum verification returned failure: ${verifyRes.stdout}`)
  }

  const script = `
    import assert from 'node:assert/strict';
    import { mkdtempSync, rmSync } from 'node:fs';
    import { tmpdir } from 'node:os';
    import { join } from 'node:path';
    import { pathToFileURL } from 'node:url';
    const root = process.argv[1];
    const mod = await import(pathToFileURL(join(root, 'packages', 'dsh-agent-pack', 'lib', 'daemon.js')).href);
    const home = mkdtempSync(join(tmpdir(), 'dsh-offline-selftest-'));
    let d = null;
    try {
      d = await mod.startDaemon({
        homeDir: home,
        packagesRoot: join(root, 'packages'),
        port: 0,
        writeLock: false,
        persistConfig: false,
        autoUpdateScheduler: false,
      });
      const list = d.pluginManager.listPlugins();
      assert.equal(list.length, 4, 'Expected 4 core plugins in offline bundle');
      for (const p of list) assert.equal(p.status, 'active', 'Offline plugin failed: ' + p.id + ' ' + p.error);
      console.log('offline-selftest-ok:' + list.map(p => p.id + '@' + p.version).join(','));
    } finally {
      if (d) await d.stop();
      rmSync(home, { recursive: true, force: true });
    }
  `
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', script, bundleDir], {
    encoding: 'utf8',
    windowsHide: true,
  })
  if (res.status !== 0 || !String(res.stdout || '').includes('offline-selftest-ok:')) {
    throw new Error(`Offline bundle self-test failed (exit=${res.status}): ${res.stderr || res.stdout}`)
  }
  return `${res.stdout.trim()};checksums=${verifyJson.checksums.verifiedFiles}/${verifyJson.checksums.totalFiles}`
}

export function packOfflineRelease(argv = [], root = REPO_ROOT) {
  const opts = parseOfflineArgs(argv)
  if (opts.help) {
    console.log('Usage: node scripts/pack-offline.mjs [--version <ver>] [--out-dir <dir>] [--skip-selftest]')
    return { ok: true, help: true }
  }

  const version = opts.version || defaultBundleVersion(root)
  const outDir = opts.outDir
  mkdirSync(outDir, { recursive: true })

  const tarballs = []
  for (const dirName of RELEASE_PACKAGES) {
    const pkgDir = join(root, 'packages', dirName)
    const pkgJson = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
    const packed = packNpmTarball(pkgDir, outDir)
    tarballs.push({ dirName, name: pkgJson.name, version: pkgJson.version, ...packed })
  }

  const stageRoot = mkdtempSync(join(tmpdir(), 'dsh-offline-bundle-'))
  const folderName = `dsh-plugin-pack-v${version}-offline`
  const bundleDir = join(stageRoot, folderName)

  try {
    mkdirSync(join(bundleDir, 'packages'), { recursive: true })
    for (const item of tarballs) {
      extractTarballToDir(item.path, join(bundleDir, 'packages', item.dirName))
    }

    // Generate truly offline native plugin manifests pointing at the bundle's OWN bridge script
    // (mode 'local'), so no network / npm install is needed after unzip.
    exportRepoMarketplace({
      repoDir: bundleDir,
      mode: 'local',
      bridgeScript: join(bundleDir, 'packages', 'dsh-agent-pack', 'bin', 'stdio-bridge.mjs'),
    })

    if (existsSync(join(root, 'LICENSE'))) {
      cpSync(join(root, 'LICENSE'), join(bundleDir, 'LICENSE'))
    }
    if (existsSync(join(root, 'README.md'))) {
      cpSync(join(root, 'README.md'), join(bundleDir, 'README.md'))
    }

    const offlineSetupSrc = join(root, 'scripts', 'offline-setup.mjs')
    if (!existsSync(offlineSetupSrc)) {
      throw new Error(`Missing offline installer script: ${offlineSetupSrc}`)
    }
    cpSync(offlineSetupSrc, join(bundleDir, 'offline-setup.mjs'))

    writeFileSync(
      join(bundleDir, 'install-offline.cmd'),
      '@echo off\r\nchcp 65001 >nul\r\nnode "%~dp0offline-setup.mjs" %*\r\n',
      'utf8',
    )
    const installShPath = join(bundleDir, 'install-offline.sh')
    writeFileSync(
      installShPath,
      '#!/usr/bin/env sh\nset -e\nROOT="$(cd "$(dirname "$0")" && pwd)"\nexec node "$ROOT/offline-setup.mjs" "$@"\n',
      'utf8',
    )
    try { chmodSync(installShPath, 0o755) } catch { /* Windows ignores POSIX mode */ }

    writeFileSync(
      join(bundleDir, 'start-workbench.cmd'),
      '@echo off\r\nchcp 65001 >nul\r\nnode "%~dp0packages\\dsh-agent-pack\\bin\\daemon.mjs" start --open %*\r\n',
      'utf8',
    )
    const shPath = join(bundleDir, 'start-workbench.sh')
    writeFileSync(
      shPath,
      '#!/usr/bin/env sh\nset -e\nROOT="$(cd "$(dirname "$0")" && pwd)"\nexec node "$ROOT/packages/dsh-agent-pack/bin/daemon.mjs" start --open "$@"\n',
      'utf8',
    )
    try { chmodSync(shPath, 0o755) } catch { /* Windows ignores POSIX mode */ }

    writeFileSync(
      join(bundleDir, 'OFFLINE-README.txt'),
      [
        `DSH Plugin Pack Offline Bundle (v${version})`,
        '============================================================',
        'Requirements: Node.js >= 22 (zero external runtime dependencies).',
        '',
        '1. Guided Offline Setup & Checksum Verification (recommended, zero network):',
        '   - Windows: double-click install-offline.cmd  (or run: node offline-setup.mjs)',
        '   - macOS / Linux: ./install-offline.sh',
        '   - Verify SHA-256 checksums only: node offline-setup.mjs --verify-only --json',
        '   - Scripted non-interactive connect: node offline-setup.mjs --hosts=auto --bundle=dsh-pack-all --yes --json',
        '   The wizard verifies BUNDLE-SHA256SUMS.txt, detects all 14 Agent hosts (8 native + 6 MCP),',
        '   writes local-only configs pointing to this directory, and runs doctor --offline.',
        '',
        '2. Start Multi-Agent Daemon & Visual Web Workbench directly (offline):',
        '   - Windows: double-click start-workbench.cmd',
        '   - macOS / Linux: ./start-workbench.sh',
        '',
        '3. Roll back or inspect drift per host at any time:',
        '   - node packages/dsh-agent-pack/bin/daemon.mjs platform-status',
        '   - node packages/dsh-agent-pack/bin/daemon.mjs rollback-platform --list',
        '',
        '4. Included packages:',
        ...tarballs.map((t) => `   - ${t.name}@${t.version} (packages/${t.dirName})`),
        '',
      ].join('\n'),
      'utf8',
    )

    const bundleChecksums = writeBundleChecksums(bundleDir)

    let selftest = 'skipped'
    if (!opts.skipSelftest) {
      selftest = verifyOfflineBundle(bundleDir)
    }

    const zipPath = join(outDir, `${folderName}.zip`)
    const tgzPath = join(outDir, `${folderName}.tar.gz`)
    archiveDir(stageRoot, folderName, zipPath, 'zip')
    archiveDir(stageRoot, folderName, tgzPath, 'tar.gz')

    // Hash strictly the artifacts produced by this run (never mix stale files in outDir).
    const assetNames = [
      ...tarballs.map((t) => t.filename),
      basename(zipPath),
      basename(tgzPath),
    ].sort()
    const sumLines = assetNames.map((name) => `${sha256File(join(outDir, name))}  ${name}`)
    const sumsPath = join(outDir, 'SHA256SUMS.txt')
    writeFileSync(sumsPath, sumLines.join('\n') + '\n', 'utf8')

    console.log(`[pack-offline] Built ${assetNames.length} release assets + SHA256SUMS.txt + ${bundleChecksums.count} internal bundle checksums in ${outDir} (${selftest})`)
    return {
      ok: true,
      version,
      outDir,
      selftest,
      bundleChecksumCount: bundleChecksums.count,
      assets: assetNames,
      sumsPath,
      zipPath,
      tgzPath,
      tarballs,
    }
  } finally {
    rmSync(stageRoot, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    packOfflineRelease(process.argv.slice(2))
  } catch (err) {
    console.error('[pack-offline] failed:', err?.message || err)
    process.exit(1)
  }
}
