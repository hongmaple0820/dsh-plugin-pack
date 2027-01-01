#!/usr/bin/env node
/**
 * DSH Plugin Pack 一键双轨发版与纯 GitHub 离线分发脚本：
 *  - npm 轨：强制官方 https://registry.npmjs.org/ + `--auth-type=web` 浏览器一键授权，按依赖顺序幂等发布全部未发布包
 *  - GitHub 轨：同步原生 4 平台插件市场清单、推送 main 与发布标签，触发 GitHub Actions 云端运行跨平台测试并产出离线整包 + 全部 .tgz + SHA256SUMS.txt
 *  - pack 模式：仅在本地执行完整校验、打包到 dist/offline/ 并做离线自检，不推 Git、不发 npm
 *
 * 用法:
 *   node scripts/release.mjs [选项]
 *   .\release.ps1 [-Mode split|github|npm-only|pack] [-Packages a,b] [-Tag <tag>] [-DryRun]
 *   或直接双击 .\release.cmd
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { exportRepoMarketplace } from '../packages/dsh-agent-pack/lib/adapters.js'
import { validateRegistryUrl } from '../packages/dsh-agent-pack/lib/lifecycle.js'
import { validateReleaseMeta } from './changelog-draft.mjs'
import { packOfflineRelease, RELEASE_PACKAGES, runNpmSync } from './pack-offline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(HERE, '..')
export const DEFAULT_REGISTRY = 'https://registry.npmjs.org/'
export const GITHUB_REPO = 'hongmaple0820/dsh-plugin-pack'

/**
 * R12：GitHub Release 必需资产，SHA256SUMS.txt 先核验通过后才允许发 npm。
 * 每个 npm 子包有各自独立版本，因此按 {version} 占位符 + 每个包的实际版本动态展开。
 */
export function REQUIRED_RELEASE_ASSETS(agentVersion, pkgVersions = {}) {
  const names = [
    `dsh-plugin-pack-v${agentVersion}-offline.zip`,
    `dsh-plugin-pack-v${agentVersion}-offline.tar.gz`,
    'SHA256SUMS.txt',
  ]
  for (const dirName of RELEASE_PACKAGES) {
    const v = pkgVersions[dirName] || agentVersion
    names.push(`hongmaple0820-${dirName}-${v}.tgz`)
  }
  return names
}

const MODE_ALIAS = {
  split: 'split',
  all: 'split',
  ci: 'split',
  github: 'github',
  'github-only': 'github',
  'npm-only': 'npm-only',
  npm: 'npm-only',
  local: 'npm-only',
  pack: 'pack',
  verify: 'verify',
  check: 'verify',
}

export function isValidGitTag(tag) {
  if (!tag || typeof tag !== 'string') return false
  // Must match the CI validator in .github/workflows/release.yml (no '/' allowed).
  if (!/^[0-9A-Za-z][0-9A-Za-z._-]*$/.test(tag)) return false
  if (tag.includes('..') || tag.endsWith('.') || tag.endsWith('.lock')) return false
  return true
}

export function parseArgs(argv = []) {
  let explicitWaitCi = false
  const opts = {
    mode: 'split',
    packages: [...RELEASE_PACKAGES],
    tag: '',
    dryRun: false,
    skipTests: false,
    skipSync: false,
    skipGit: false,
    waitCi: false,
    skipReleaseVerify: false,
    allowDirty: false,
    keepDist: false,
    otp: '',
    registry: DEFAULT_REGISTRY,
    help: false,
  }

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const nextVal = () => {
      if (i + 1 >= argv.length) throw new Error(`参数 ${a} 缺少取值`)
      return argv[++i]
    }
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--mode') opts.mode = nextVal()
    else if (a.startsWith('--mode=')) opts.mode = a.slice(7)
    else if (a === '--packages') opts.packages = nextVal().split(',').map((s) => s.trim()).filter(Boolean)
    else if (a.startsWith('--packages=')) opts.packages = a.slice(11).split(',').map((s) => s.trim()).filter(Boolean)
    else if (a === '--tag') opts.tag = nextVal()
    else if (a.startsWith('--tag=')) opts.tag = a.slice(6)
    else if (a === '--dry-run') opts.dryRun = true
    else if (a === '--skip-tests') opts.skipTests = true
    else if (a === '--skip-sync') opts.skipSync = true
    else if (a === '--skip-git') opts.skipGit = true
    else if (a === '--wait-ci') { opts.waitCi = true; explicitWaitCi = true }
    else if (a === '--no-wait-ci') { opts.waitCi = false; explicitWaitCi = true }
    else if (a === '--skip-release-verify') opts.skipReleaseVerify = true
    else if (a === '--allow-dirty') opts.allowDirty = true
    else if (a === '--keep-dist') opts.keepDist = true
    else if (a === '--otp') opts.otp = nextVal()
    else if (a.startsWith('--otp=')) opts.otp = a.slice(6)
    else if (a === '--registry') opts.registry = nextVal()
    else if (a.startsWith('--registry=')) opts.registry = a.slice(11)
    else throw new Error(`未知参数: ${a}`)
  }

  const canonical = MODE_ALIAS[opts.mode]
  if (!canonical) {
    throw new Error(`--mode 仅支持 split | github | npm-only | pack | verify（兼容 all | ci | local | check），收到: ${opts.mode}`)
  }
  opts.mode = canonical
  // R12：split / github 默认等待 CI；仅显式 --no-wait-ci 允许应急跳过。
  if (!explicitWaitCi) opts.waitCi = opts.mode === 'split' || opts.mode === 'github'

  if (opts.packages.length === 0) {
    throw new Error('--packages 不能为空')
  }
  const known = new Set(RELEASE_PACKAGES)
  for (const p of opts.packages) {
    if (!known.has(p)) {
      throw new Error(`未知包名: ${p}。支持: ${RELEASE_PACKAGES.join(', ')}`)
    }
  }
  // Always ensure dsh-agent-pack is published before plugins that depend on it.
  if (opts.packages.includes('dsh-agent-pack')) {
    opts.packages = ['dsh-agent-pack', ...opts.packages.filter((p) => p !== 'dsh-agent-pack')]
  }

  if (opts.tag && !isValidGitTag(opts.tag)) {
    throw new Error(`非法 Git 标签名: ${opts.tag}`)
  }
  if (opts.otp && !/^\d{6,8}$/.test(opts.otp)) {
    throw new Error('--otp 必须为 6-8 位数字验证码')
  }
  opts.registry = `${validateRegistryUrl(opts.registry)}/`
  return opts
}

export function readPackageCatalog(root = REPO_ROOT, packageNames = RELEASE_PACKAGES) {
  return packageNames.map((dirName) => {
    const dir = join(root, 'packages', dirName)
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    return {
      dirName,
      dir,
      name: pkg.name,
      version: pkg.version,
      spec: `${pkg.name}@${pkg.version}`,
      bin: pkg.bin || null,
    }
  })
}

export function inspectPackageTarball(entries = [], pkgMeta = {}) {
  const set = new Set(entries.map((s) => s.trim()).filter(Boolean))
  const hasPkgJson = set.has('package/package.json')
  const missingBins = []
  if (pkgMeta.bin && typeof pkgMeta.bin === 'object') {
    for (const rel of Object.values(pkgMeta.bin)) {
      const normalized = `package/${String(rel).replace(/^\.\//, '')}`
      if (!set.has(normalized)) missingBins.push(normalized)
    }
  }
  const forbidden = [...set].filter((e) => /(^|\/)\.env($|\.)|daemon\.lock$|\.sqlite3$/i.test(e))
  return {
    ok: hasPkgJson && missingBins.length === 0 && forbidden.length === 0,
    hasPkgJson,
    missingBins,
    forbidden,
  }
}

function listTarEntries(tgzPath) {
  const raw = execFileSync('tar', ['-tzf', basename(tgzPath)], {
    cwd: dirname(tgzPath),
    encoding: 'utf8',
    windowsHide: true,
  })
  return raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
}

let cachedGitProxy = null

/**
 * Git does not read the Windows WinINET proxy, so `git push` fails on machines where
 * only the system proxy (Clash / V2Ray on 127.0.0.1:7897 etc.) has network access.
 * Detect the system proxy once and hand it to git through GIT_CONFIG_* env vars.
 * Explicit http.proxy / HTTP(S)_PROXY settings always win; nothing is injected then.
 */
export function resolveGitProxyEnv(platform = process.platform, env = process.env) {
  if (env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy || env.ALL_PROXY) return {}
  if (cachedGitProxy !== null) return cachedGitProxy
  let proxy = ''
  if (platform === 'win32') {
    try {
      const out = execFileSync(
        'reg',
        ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
        { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
      )
      const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(out)
      const server = (out.match(/ProxyServer\s+REG_SZ\s+(\S+)/i) || [])[1] || ''
      // Only accept a plain host:port; ignore PAC scripts and per-protocol lists.
      if (enabled && /^[\w.-]+:\d{2,5}$/.test(server)) proxy = `http://${server}`
    } catch {
      proxy = ''
    }
  }
  cachedGitProxy = proxy
    ? {
        GIT_CONFIG_COUNT: '2',
        GIT_CONFIG_KEY_0: 'http.proxy',
        GIT_CONFIG_VALUE_0: proxy,
        GIT_CONFIG_KEY_1: 'https.proxy',
        GIT_CONFIG_VALUE_1: proxy,
      }
    : {}
  return cachedGitProxy
}

function runCmd(cmd, args, { cwd = REPO_ROOT, env = process.env, inherit = true, allowFail = false } = {}) {
  // No `shell` option by design: everything goes through spawnSync with an explicit argv array,
  // so no unvalidated value can ever reach a command interpreter.
  const childEnv = cmd === 'git' ? { ...env, ...resolveGitProxyEnv(process.platform, env) } : env
  const res = spawnSync(cmd, args, {
    cwd,
    env: childEnv,
    stdio: inherit ? 'inherit' : 'pipe',
    encoding: 'utf8',
    shell: false,
    windowsHide: !inherit,
  })
  if (res.status !== 0 && !allowFail) {
    const safeArgs = args.map((a) => (a.startsWith('--otp=') ? '--otp=***' : a))
    const errMsg = res.error?.message ? ` (${res.error.message})` : ''
    const detail = res.stderr ? `\n${String(res.stderr).trim()}` : ''
    const networkFailure = cmd === 'git' && /Couldn't connect|Connection (closed|timed out|refused)|Failed to connect|unable to access/i.test(detail)
    const hint = networkFailure
      ? '\n\u63d0\u793a\uff1aGitHub \u8fde\u63a5\u5931\u8d25\u591a\u6570\u662f\u4ee3\u7406\u672a\u751f\u6548\u3002\u811a\u672c\u5df2\u81ea\u52a8\u8bfb\u53d6\u7cfb\u7edf\u4ee3\u7406\uff1b\u82e5\u4ecd\u5931\u8d25\uff0c\u8bf7\u624b\u52a8\u6267\u884c\uff1a'
        + 'git config --global http.proxy http://127.0.0.1:<\u4ee3\u7406\u7aef\u53e3>'
        + '\n\u6216\u5148\u5173\u6389 TUN/\u5206\u6d41\u6a21\u5f0f\uff0c\u786e\u8ba4 curl -I https://github.com \u53ef\u8fbe\u540e\u91cd\u8dd1\u3002'
      : ''
    throw new Error(`\u547d\u4ee4\u6267\u884c\u5931\u8d25: ${cmd} ${safeArgs.join(' ')} (exit=${res.status})${errMsg}${detail}${hint}`)
    throw new Error(`命令执行失败: ${cmd} ${safeArgs.join(' ')} (exit=${res.status})${errMsg}${detail}`)
  }
  return res
}

function packOne(pkgDir, distDir) {
  mkdirSync(distDir, { recursive: true })
  const res = runNpmSync(['pack', '--json', '--pack-destination', distDir], { cwd: pkgDir, inherit: false })
  const info = JSON.parse(res.stdout || '[]')[0]
  if (!info?.filename) throw new Error(`npm pack 未返回文件名: ${pkgDir}`)
  return { path: join(distDir, info.filename), size: info.size || 0 }
}

function runTestSuites(root = REPO_ROOT) {
  console.log('\n==> [Test] 运行 DSH 兼容测试 + 多 Agent 全量端到端测试 + 发版脚本自测...')
  runCmd(process.execPath, ['test/mount.mjs'], { cwd: root })
  runCmd(process.execPath, ['test/multi-agent.mjs'], { cwd: root })
  runCmd(process.execPath, ['test/release.test.mjs'], { cwd: root })

  const claudeCmd = process.platform === 'win32' ? 'claude.exe' : 'claude'
  const claudeCheck = runCmd(claudeCmd, ['--version'], {
    cwd: root,
    inherit: false,
    allowFail: true,
  })
  if (claudeCheck.status === 0) {
    console.log('\n==> [Validate] 运行 claude plugin validate 校验原生插件市场...')
    runCmd(claudeCmd, ['plugin', 'validate', '.'], { cwd: root })
  }
}

const AUTH_TIMEOUT_MS = 15 * 60 * 1000

function ensureNpmAuth(registry) {
  console.log(`\n==> [npm] 检查 ${registry} 登录态（强制绕开本地只读镜像）...`)
  const check = runNpmSync(['whoami', `--registry=${registry}`], { inherit: false, allowFail: true })
  if (check.status === 0 && check.stdout?.trim()) {
    console.log(`✓ 已授权 npm 账号: ${check.stdout.trim()}`)
    return check.stdout.trim()
  }

  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY)
  if (!interactive) {
    throw new Error(
      [
        '当前终端不是交互式终端，无法完成 npm 浏览器授权。',
        '请在本机终端执行（推荐）：',
        '  Windows: 资源管理器双击 release.cmd，或 powershell -File .\\release.ps1',
        `  macOS/Linux: ./release.sh`,
        '或先手动登录一次：',
        `  npm login --auth-type=web --registry=${registry}`,
        '若账号开启了 2FA 且无法弹浏览器，可改用 --otp <6位验证码>。',
      ].join('\n'),
    )
  }

  console.log('当前未登录 npmjs，即将打开浏览器 Web 授权页（只需在浏览器点一次确认）：')
  console.log('提示：若浏览器未自动弹出，请复制下面打印的 Login at 链接手动打开。')
  console.log(`授权有效期约 ${Math.round(AUTH_TIMEOUT_MS / 60000)} 分钟；超时后请重新运行本脚本。`)
  try {
    runNpmSync(['login', '--auth-type=web', `--registry=${registry}`], {
      inherit: true,
      timeout: AUTH_TIMEOUT_MS,
    })
  } catch (err) {
    throw new Error(
      `npm 登录未完成（超时或被中断）：${err?.message || err}\n` +
        `请重新运行本脚本；或先手动执行 npm login --auth-type=web --registry=${registry}`,
    )
  }

  const verify = runNpmSync(['whoami', `--registry=${registry}`], { inherit: false })
  const user = String(verify.stdout || '').trim()
  console.log(`✓ npm 授权成功: ${user}`)
  return user
}

export function isAlreadyOnNpm(pkgName, version, registry) {
  // Uses `npm view` (handles scoped packages `@scope/name`, `.npmrc` proxies, and auth reliably).
  const res = runNpmSync(['view', `${pkgName}@${version}`, 'version', `--registry=${registry}`], {
    inherit: false,
    allowFail: true,
  })
  return res.status === 0 && String(res.stdout || '').trim() === version
}

async function publishTarball(pkgMeta, tgzPath, opts) {
  if (isAlreadyOnNpm(pkgMeta.name, pkgMeta.version, opts.registry)) {
    console.log(`- [SKIP] ${pkgMeta.spec} 已存在于 ${opts.registry}`)
    return { spec: pkgMeta.spec, status: 'already-published' }
  }
  const args = ['publish', tgzPath, '--access', 'public', `--registry=${opts.registry}`, '--auth-type=web']
  if (opts.otp) args.push(`--otp=${opts.otp}`)
  if (opts.dryRun) {
    const safeArgs = args.map((a) => (a.startsWith('--otp=') ? '--otp=***' : a))
    console.log(`[dry-run] 将执行: npm ${safeArgs.join(' ')}`)
    return { spec: pkgMeta.spec, status: 'dry-run' }
  }
  if (!opts.otp && process.stdin.isTTY && process.stdout.isTTY) {
    console.log('提示：若账号开启了两步验证，终端弹出 npm 授权链接后按一次回车，在浏览器中点确认即可自动继续发布。')
  }
  console.log(`\n==> [npm] 发布 ${pkgMeta.spec} (${basename(tgzPath)})...`)
  try {
    runNpmSync(args, { inherit: true })
  } catch (err) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      throw new Error(
        `${err.message}\n提示：当前处于非交互终端，npm 2FA 无法弹出浏览器确认。请在本机终端运行 .\\release.cmd 或 .\\release.ps1 完成浏览器一键授权，或传入 --otp <6位验证码>。`,
      )
    }
    throw err
  }
  console.log(`✓ 已发布 https://www.npmjs.com/package/${pkgMeta.name}`)
  return { spec: pkgMeta.spec, status: 'published' }
}

function resolveGithubToken() {
  const envToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  if (envToken) return envToken
  const ghCmd = process.platform === 'win32' ? 'gh.exe' : 'gh'
  const res = runCmd(ghCmd, ['auth', 'token'], { inherit: false, allowFail: true })
  return res.status === 0 ? String(res.stdout || '').trim() : ''
}

/**
 * R12 发布资产核验：从 GitHub Release 拉取 SHA256SUMS.txt，逐项确认全部必需资产存在且摘要格式合法。
 * 缺项或 HTTP 404 立即阻断 npm 发布；仅 --skip-release-verify 可应急跳过。
 * 优先携带 gh / 环境变量 Token：匿名 GitHub API 每 IP 每小时仅 60 次，共享出口容易被 403 限流误伤。
 */
export async function verifyGithubReleaseAssets({
  version,
  tag = `v${version}`,
  fetchImpl = globalThis.fetch,
  pkgVersions = {},
  token,
} = {}) {
  if (!version) throw new Error('verifyGithubReleaseAssets 需要 version')
  const authToken = token === undefined ? resolveGithubToken() : String(token || '')
  const api = `https://api.github.com/repos/${GITHUB_REPO}/releases/tags/${encodeURIComponent(tag)}`
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'dsh-plugin-pack-release-verify',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (authToken) headers.Authorization = `Bearer ${authToken}`
  const res = await fetchImpl(api, { headers })
  if (res.status === 404) throw new Error(`GitHub Release ${tag} 尚不存在（HTTP 404），阻断 npm 发布`)
  if (res.status === 403) throw new Error(`查询 GitHub Release ${tag} 失败: HTTP 403（可能触发匿名 API 限流，请用 gh auth login 或设置 GITHUB_TOKEN）`)
  if (!res.ok) throw new Error(`查询 GitHub Release ${tag} 失败: HTTP ${res.status}`)
  const data = await res.json()
  const assets = Array.isArray(data?.assets) ? data.assets : []
  const names = new Set(assets.map((a) => String(a?.name || '')))
  const expected = REQUIRED_RELEASE_ASSETS(version, pkgVersions)
  const missing = expected.filter((n) => !names.has(n))
  if (missing.length) throw new Error(`GitHub Release ${tag} 缺少必需资产: ${missing.join(', ')}`)

  const sumsAsset = assets.find((a) => a?.name === 'SHA256SUMS.txt')
  const sumsHeaders = { Accept: 'application/octet-stream', 'User-Agent': 'dsh-plugin-pack-release-verify' }
  if (authToken) sumsHeaders.Authorization = `Bearer ${authToken}`
  const sumsRes = await fetchImpl(sumsAsset.browser_download_url, { headers: sumsHeaders })
  if (!sumsRes.ok) throw new Error(`拉取 SHA256SUMS.txt 失败: HTTP ${sumsRes.status}`)
  const sumsText = await sumsRes.text()
  const checksums = new Map(
    [...String(sumsText).matchAll(/^([0-9a-f]{64})\s+\*?(\S+)$/gim)].map((m) => [m[2], m[1].toLowerCase()]),
  )
  const badSums = expected
    .filter((n) => n.endsWith('.zip') || n.endsWith('.tar.gz'))
    .filter((n) => !/^[0-9a-f]{64}$/.test(checksums.get(n) || ''))
  if (badSums.length) throw new Error(`SHA256SUMS.txt 缺少合法摘要: ${badSums.join(', ')}`)
  return { ok: true, tag, assets: names.size, required: expected.length, checksums: checksums.size }
}

async function triggerGithubRelease(tag, waitCi, dryRun, root = REPO_ROOT) {
  const branchRes = runCmd('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd: root,
    inherit: false,
    allowFail: true,
  })
  const currentBranch = String(branchRes.stdout || '').trim()
  const tagExistsLocal = runCmd('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`], {
    cwd: root,
    inherit: false,
    allowFail: true,
  }).status === 0

  if (dryRun) {
    console.log(`[dry-run] 当前分支=${currentBranch || 'unknown'}，将执行 git push origin main${tagExistsLocal ? '' : ` && git tag -- ${tag}`} && git push origin refs/tags/${tag}`)
    console.log(`[dry-run] GitHub Actions 将在云端跑全平台单测并上传离线整包 + 7 个 .tgz + SHA256SUMS.txt 至 Release ${tag}`)
    return
  }

  if (currentBranch !== 'main') {
    throw new Error(`当前位于分支 "${currentBranch}" 而非 main，拒绝打标推送。请切换至 main 后重试，或传 --skip-git。`)
  }

  const remoteTagCheck = runCmd('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`], {
    cwd: root,
    inherit: false,
    allowFail: true,
  })
  const tagAlreadyOnOrigin = remoteTagCheck.status === 0 && Boolean(String(remoteTagCheck.stdout || '').trim())

  console.log(`\n==> [GitHub 轨] 推送 main 与标签 ${tag} 触发云端测试与离线整包 Release...`)
  runCmd('git', ['push', 'origin', 'main'], { cwd: root })
  if (!tagExistsLocal) runCmd('git', ['tag', '--', tag], { cwd: root })
  runCmd('git', ['push', 'origin', `refs/tags/${tag}`], { cwd: root })

  if (tagAlreadyOnOrigin) {
    console.log(`! 注意：远端已存在标签 ${tag}，本次推送不会重新触发 tag 工作流；如需补发请传新 --tag 或在 GitHub Actions 手动运行 workflow_dispatch。`)
  } else {
    console.log(`✓ 已触发 GitHub Actions: https://github.com/${GITHUB_REPO}/actions/workflows/release.yml`)
  }
  console.log(`  Release 产物地址: https://github.com/${GITHUB_REPO}/releases/tag/${tag}`)

  if (waitCi && !tagAlreadyOnOrigin) {
    const ghCmd = process.platform === 'win32' ? 'gh.exe' : 'gh'
    const ghCheck = runCmd(ghCmd, ['--version'], { inherit: false, allowFail: true })
    // R12 防线：split 发 npm 前缺 gh CLI 直接拒绝盲发；仅 --no-wait-ci 可跳过。
    if (ghCheck.status !== 0) {
      throw new Error(
        'R12 防线：split/github 发版默认等待 CI，但未检测到可用的 gh CLI。请先安装并 `gh auth login`，或显式使用 `--no-wait-ci` 应急跳过。',
      )
    }
    await new Promise((r) => setTimeout(r, 3000))
    const listRes = runCmd(
      ghCmd,
      ['run', 'list', '--workflow=release.yml', '--limit=5', '--json', 'databaseId,headBranch,url'],
      { cwd: root, inherit: false, allowFail: true },
    )
    if (listRes.status === 0 && listRes.stdout) {
      const runs = JSON.parse(listRes.stdout)
      const match = runs.find((r) => r.headBranch === tag) || runs[0]
      if (match?.databaseId) {
        console.log(`==> [CI] 等待云端构建完成 (#${match.databaseId}): ${match.url}`)
        runCmd(ghCmd, ['run', 'watch', String(match.databaseId), '--exit-status'], { cwd: root })
      } else {
        throw new Error('R12 防线：未找到 Release 工作流运行记录，拒绝继续发布。')
      }
    } else {
      throw new Error('R12 防线：无法读取 Release 工作流运行状态，拒绝盲发。')
    }
  }
}

function printHelp() {
  console.log(`
DSH Plugin Pack 一键双轨发版与纯 GitHub 离线分发工具（npm 浏览器一键授权 + GitHub 云端离线整包 Release）

用法:
  node scripts/release.mjs [选项]
  .\\release.ps1 [-Mode split|github|npm-only|pack] [-Tag agent-pack-v0.1.0] [-DryRun]
  或直接双击 .\\release.cmd

模式 (--mode):
  split      (默认) 本地校验打包并浏览器一键授权发 npm（跳过已发版本）+ 推 main 与发布标签触发 GitHub 云端离线整包 Release
  github     纯 GitHub 离线分发（不发 npm）：推 main 与标签交 GitHub 云端产出离线整包 (.zip/.tar.gz) + 7 个 .tgz + SHA256SUMS.txt
  npm-only   仅本地打包并在浏览器一键授权发 npm，不推 Git 标签
  pack       仅全量检验、打包离线整包与全部 .tgz 到 dist/offline/ 并做离线自检，不推 Git、不发 npm
  verify     只读核对：列出每个包在 npmjs 上的 latest 与“本地版本是否已发布”，不打包/不发布/不推 Git（兼容 check）

常用选项:
  --packages <list>   逗号分隔指定发布包（默认全部 7 个，自动保证 dsh-agent-pack 最先发布）
  --tag <name>        指定 GitHub Release 标签（默认 agent-pack-v<dsh-agent-pack版本>）
  --dry-run           完整演练（不执行 git push / git tag / npm publish）
  --skip-tests        跳过单元测试与插件校验
  --skip-sync         跳过原生多平台插件市场同步
  --skip-git          split 模式下跳过 git push / 打标签
  --wait-ci           推送标签后在终端等待 GitHub Actions 完成再退出（split/github 默认已开启）
  --no-wait-ci        应急跳过 CI 等待（R12：默认等待，缺 gh CLI 时拒绝盲发 npm）
  --skip-release-verify  应急跳过 SHA256SUMS.txt 全资产核验（R12：默认强制核验后才发 npm）
  --allow-dirty       允许工作区存在未提交改动
  --keep-dist         保留临时 dist/release/ 构建目录（默认发布完自动清理）
  --otp <code6>       npm 2FA 验证码（非交互终端备用；本机终端留空自动走浏览器授权）
  --registry <url>    发布仓库（默认 ${DEFAULT_REGISTRY}）
`.trim())
}

export async function runRelease(argv = process.argv.slice(2), root = REPO_ROOT) {
  const opts = parseArgs(argv)
  if (opts.help) {
    printHelp()
    return { ok: true, help: true }
  }

  const metaCheck = validateReleaseMeta(root)
  if (!metaCheck.ok) {
    throw new Error(`发版前版本一致性校验失败：\n${metaCheck.errors.map((e) => `  - ${e}`).join('\n')}`)
  }

  const catalog = readPackageCatalog(root, opts.packages)
  const agentPkg = readPackageCatalog(root, ['dsh-agent-pack'])[0]
  const releaseTag = opts.tag || `agent-pack-v${agentPkg.version}`

  console.log(`=== DSH Plugin Pack 准备发版 [${opts.mode}] tag=${releaseTag}${opts.dryRun ? ' (DRY-RUN)' : ''} ===`)
  console.log(`目标包 (${catalog.length}): ${catalog.map((p) => p.spec).join(', ')}`)

  if (opts.mode === 'verify') {
    console.log('\n==> [Verify] 核对 npmjs 发布状态（只读：不打包、不发布、不推 Git）...')
    const rows = []
    for (const pkgMeta of catalog) {
      const latestRes = runNpmSync(['view', pkgMeta.name, 'version', `--registry=${opts.registry}`], {
        inherit: false,
        allowFail: true,
      })
      const latest = latestRes.status === 0 ? String(latestRes.stdout || '').trim() : ''
      const exact = latest !== '' && isAlreadyOnNpm(pkgMeta.name, pkgMeta.version, opts.registry)
      rows.push({ spec: pkgMeta.spec, latest: latest || '(未发布)', exact })
    }

    const w1 = Math.max(...rows.map((r) => r.spec.length), 12)
    const w2 = Math.max(...rows.map((r) => r.latest.length), 10)
    console.log(`\n  ${'package@version'.padEnd(w1)}  ${'npm latest'.padEnd(w2)}  状态`)
    console.log(`  ${'-'.repeat(w1)}  ${'-'.repeat(w2)}  ----`)
    for (const r of rows) {
      console.log(`  ${r.spec.padEnd(w1)}  ${r.latest.padEnd(w2)}  ${r.exact ? '✓ 已发布' : '· 待发布'}`)
    }

    const pending = rows.filter((r) => !r.exact)
    if (pending.length === 0) {
      console.log(`\n✓ ${rows.length} 个目标版本均已存在于 ${opts.registry}`)
    } else {
      console.log(`\n· 还有 ${pending.length} 个版本未发布：${pending.map((r) => r.spec).join(', ')}`)
      console.log('  发布：.\\release.ps1 -Mode split（或 -Mode npm-only 只发 npm、不推标签）')
    }
    console.log(`=== 核对完成 [verify] ===`)
    return { ok: true, mode: 'verify', rows, pending: pending.length }
  }

  if (!opts.skipSync && !opts.dryRun) {
    console.log('\n==> [Marketplace] 同步 4 大 Agent 平台原生插件市场清单...')
    exportRepoMarketplace({ repoDir: root, mode: 'portable' })
  }

  if (opts.mode !== 'pack' && !opts.allowDirty && !opts.skipGit && !opts.dryRun) {
    const st = runCmd('git', ['status', '--porcelain'], { cwd: root, inherit: false })
    if (st.stdout.trim()) {
      throw new Error('当前工作区有未提交改动，请先 git commit（或传 --allow-dirty / 使用 --mode pack）')
    }
  }

  if (!opts.skipTests) {
    runTestSuites(root)
  }

  if (opts.mode === 'pack') {
    const offline = packOfflineRelease(['--version', agentPkg.version, '--out-dir', join(root, 'dist', 'offline')], root)
    console.log('\n=== 离线整包与全量 .tgz 打包完成 ===')
    return { ok: true, mode: 'pack', tag: releaseTag, offline }
  }

  const publishResults = []
  const distDir = join(root, 'dist', 'release')

  // R12：先推 Tag 触发 CI → 等待云端绿灯 → 核验 Release 资产齐备，最后才发 npm。
  if ((opts.mode === 'split' || opts.mode === 'github') && !opts.skipGit) {
    await triggerGithubRelease(releaseTag, opts.waitCi, opts.dryRun, root)

    if (!opts.dryRun && !opts.skipReleaseVerify) {
      const pkgVersions = Object.fromEntries(catalog.map((p) => [p.dirName, p.version]))
      const verified = await verifyGithubReleaseAssets({ version: agentPkg.version, tag: releaseTag, pkgVersions })
      console.log(`\n✓ Release 资产核验通过: ${verified.required} 项必需资产 + ${verified.checksums} 条 SHA-256 摘要`)
    } else if (opts.skipReleaseVerify) {
      console.log('\n⚠ 已显式 --skip-release-verify，跳过 Release 资产核验（应急通道）')
    }
  }

  if (opts.mode !== 'github') {
    mkdirSync(distDir, { recursive: true })
    try {
      const packedList = []
      console.log('\n==> [Pack] 本地打包并校验 tarball 完整性...')
      for (const pkgMeta of catalog) {
        const packed = packOne(pkgMeta.dir, distDir)
        const check = inspectPackageTarball(listTarEntries(packed.path), pkgMeta)
        if (!check.ok) {
          throw new Error(
            `包 ${pkgMeta.spec} tarball 校验失败：hasPkgJson=${check.hasPkgJson}, missingBins=${check.missingBins.join(',') || 'none'}, forbidden=${check.forbidden.join(',') || 'none'}`,
          )
        }
        console.log(`✓ ${pkgMeta.spec} -> ${basename(packed.path)} (${Math.round(packed.size / 1024)} KB)`)
        packedList.push({ pkgMeta, packed })
      }

      if (!opts.dryRun) {
        ensureNpmAuth(opts.registry)
      } else {
        console.log(`\n[dry-run] 发布时将强制使用 ${opts.registry} 并校验 npm 浏览器登录授权`)
      }

      for (const { pkgMeta, packed } of packedList) {
        publishResults.push(await publishTarball(pkgMeta, packed.path, opts))
      }
    } finally {
      if (!opts.keepDist && existsSync(distDir)) {
        rmSync(distDir, { recursive: true, force: true })
      }
    }
  }

  console.log('\n=== 发版汇总 ===')
  for (const r of publishResults) {
    console.log(`- ${r.spec}: ${r.status}`)
  }
  console.log(`=== 发版流程完成 [${opts.mode}] ===`)
  return { ok: true, mode: opts.mode, tag: releaseTag, publishResults }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runRelease().catch((err) => {
    console.error('\n✗ 发版中断:', err?.message || err)
    process.exit(1)
  })
}
