#!/usr/bin/env node
/**
 * Cloudflare Pages GitHub Actions Secrets 一键初始化脚本（零 npm 依赖 ESM，Node >= 18）
 *
 * 自动完成：
 *   1. 从本机 Git Credential Manager（git credential fill，回退 gh auth token）获取 GitHub 授权并核验 repo admin 权限；
 *   2. 终端隐藏输入用户创建的 Cloudflare Custom API Token（无回显，不经 argv 传参）；
 *   3. 校验 Token 并自动获取 Cloudflare Account ID；
 *   4. 拉取仓库 GitHub Actions 公钥 + PyNaCl SealedBox 加密写入：
 *      - CLOUDFLARE_API_TOKEN
 *      - CLOUDFLARE_ACCOUNT_ID
 *   5. 自动触发 Deploy to Cloudflare Pages 工作流（workflow_dispatch）。
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..')
const DEFAULT_WORKFLOW = 'deploy-cloudflare-pages.yml'
const DEFAULT_REF = 'main'
const GITHUB_API_BASE = 'https://api.github.com'
const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4'

const PYNACL_ENCRYPT_PY = [
  'import base64, json, sys',
  'from nacl import encoding, public',
  'payload = json.loads(sys.stdin.read())',
  'pk = public.PublicKey(payload["public_key"].encode("utf-8"), encoding.Base64Encoder())',
  'box = public.SealedBox(pk)',
  'encrypted = box.encrypt(payload["value"].encode("utf-8"))',
  'print(base64.b64encode(encrypted).decode("utf-8"))',
].join('\n')

export function parseArgs(argv) {
  const opts = {
    repo: '',
    workflow: DEFAULT_WORKFLOW,
    ref: DEFAULT_REF,
    accountId: '',
    dryRun: false,
    json: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--dry-run') opts.dryRun = true
    else if (a === '--json') opts.json = true
    else if (a === '--repo' && argv[i + 1]) opts.repo = String(argv[++i]).trim()
    else if (a.startsWith('--repo=')) opts.repo = a.slice('--repo='.length).trim()
    else if (a === '--workflow' && argv[i + 1]) opts.workflow = String(argv[++i]).trim()
    else if (a.startsWith('--workflow=')) opts.workflow = a.slice('--workflow='.length).trim()
    else if (a === '--ref' && argv[i + 1]) opts.ref = String(argv[++i]).trim()
    else if (a.startsWith('--ref=')) opts.ref = a.slice('--ref='.length).trim()
    else if (a === '--account-id' && argv[i + 1]) opts.accountId = String(argv[++i]).trim()
    else if (a.startsWith('--account-id=')) opts.accountId = a.slice('--account-id='.length).trim()
    else throw new Error(`未知参数: ${a}`)
  }
  return opts
}

export function parseGithubRepoFromRemote(remoteUrl) {
  const raw = String(remoteUrl || '').trim()
  if (!raw) throw new Error('git remote origin 为空')
  const httpsMatch = /^https?:\/\/(?:[^@/]+@)?github\.com\/([^/]+)\/([^/?#]+?)(?:\.git)?\/?$/i.exec(raw)
  if (httpsMatch) return `${httpsMatch[1]}/${httpsMatch[2]}`
  const sshMatch = /^git@github\.com:([^/]+)\/([^/?#]+?)(?:\.git)?$/i.exec(raw)
  if (sshMatch) return `${sshMatch[1]}/${sshMatch[2]}`
  const sshUrlMatch = /^ssh:\/\/git@github\.com\/([^/]+)\/([^/?#]+?)(?:\.git)?\/?$/i.exec(raw)
  if (sshUrlMatch) return `${sshUrlMatch[1]}/${sshUrlMatch[2]}`
  throw new Error(`无法从 origin 解析 GitHub 仓库: ${raw}`)
}

export function detectRepo(cwd = REPO_ROOT, execFileSyncImpl = execFileSync) {
  const url = String(
    execFileSyncImpl('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8', shell: false }),
  ).trim()
  return parseGithubRepoFromRemote(url)
}

export function getGithubTokenFromGcm({ cwd = REPO_ROOT, execFileSyncImpl = execFileSync } = {}) {
  try {
    const out = execFileSyncImpl('git', ['credential', 'fill'], {
      cwd,
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
      shell: false,
    })
    for (const line of String(out || '').split(/\r?\n/)) {
      if (line.startsWith('password=')) {
        const token = line.slice('password='.length).trim()
        if (token) return { token, source: 'git-credential-manager' }
      }
    }
  } catch {
    // Fallback to gh CLI auth token below
  }
  try {
    const token = String(
      execFileSyncImpl('gh', ['auth', 'token'], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        shell: false,
      }),
    ).trim()
    if (token) return { token, source: 'gh-cli' }
  } catch {
    // Handled below
  }
  throw new Error('未能从本机 Git Credential Manager 或 gh CLI 获取 GitHub Token，请先完成 git/gh 登录')
}

export function findPyNaClCommand({ execFileSyncImpl = execFileSync } = {}) {
  const candidates = [
    ['py', ['-3.12']],
    ['py', ['-3']],
    ['python3', []],
    ['python', []],
  ]
  for (const [cmd, prefixArgs] of candidates) {
    try {
      execFileSyncImpl(cmd, [...prefixArgs, '-c', 'import nacl.public'], {
        stdio: 'ignore',
        shell: false,
      })
      return { cmd, prefixArgs }
    } catch {
      // Try next Python candidate
    }
  }
  throw new Error('未找到安装 PyNaCl (nacl.public) 的 Python 解释器；请运行 py -3.12 -m pip install pynacl')
}

export function encryptSecretWithPyNaCl({
  publicKeyBase64,
  secretValue,
  pyCmd,
  execFileSyncImpl = execFileSync,
}) {
  if (!publicKeyBase64) throw new Error('encryptSecretWithPyNaCl requires publicKeyBase64')
  if (!secretValue) throw new Error('encryptSecretWithPyNaCl requires secretValue')
  const resolved = pyCmd || findPyNaClCommand({ execFileSyncImpl })
  const encrypted = execFileSyncImpl(resolved.cmd, [...resolved.prefixArgs, '-c', PYNACL_ENCRYPT_PY], {
    input: JSON.stringify({ public_key: publicKeyBase64, value: secretValue }),
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: false,
  })
  const trimmed = String(encrypted || '').trim()
  if (!trimmed) throw new Error('PyNaCl 加密结果为空')
  return trimmed
}

function githubHeaders(ghToken) {
  return {
    Authorization: `Bearer ${ghToken}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'dsh-plugin-pack-setup-secrets',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

export async function fetchGithubAdminAndPublicKey({
  repo,
  ghToken,
  fetchImpl = globalThis.fetch,
}) {
  if (!repo || !repo.includes('/')) throw new Error(`无效 GitHub 仓库: ${repo}`)
  const repoRes = await fetchImpl(`${GITHUB_API_BASE}/repos/${repo}`, { headers: githubHeaders(ghToken) })
  if (!repoRes.ok) {
    throw new Error(`查询仓库 ${repo} 失败: HTTP ${repoRes.status}`)
  }
  const repoData = await repoRes.json()
  if (!repoData?.permissions?.admin) {
    throw new Error(`当前 GitHub 授权对 ${repo} 缺少 repo admin 权限，无法写入 Actions Secrets`)
  }

  const keyRes = await fetchImpl(`${GITHUB_API_BASE}/repos/${repo}/actions/secrets/public-key`, {
    headers: githubHeaders(ghToken),
  })
  if (!keyRes.ok) {
    throw new Error(`获取 ${repo} Actions 公钥失败: HTTP ${keyRes.status}`)
  }
  const keyData = await keyRes.json()
  if (!keyData?.key_id || !keyData?.key) {
    throw new Error('GitHub Actions 公钥响应缺少 key_id 或 key')
  }
  return { keyId: keyData.key_id, publicKey: keyData.key }
}

export async function verifyCloudflareTokenAndAccount({
  token,
  accountId = '',
  fetchImpl = globalThis.fetch,
}) {
  const cleanToken = String(token || '').trim()
  if (!cleanToken) throw new Error('Cloudflare API Token 不能为空')
  const headers = {
    Authorization: `Bearer ${cleanToken}`,
    'Content-Type': 'application/json',
  }

  const verifyRes = await fetchImpl(`${CLOUDFLARE_API_BASE}/user/tokens/verify`, { headers })
  const verifyJson = await verifyRes.json().catch(() => ({}))
  if (!verifyRes.ok || !verifyJson?.success) {
    throw new Error(`Cloudflare API Token 校验失败: HTTP ${verifyRes.status}`)
  }

  const acctRes = await fetchImpl(`${CLOUDFLARE_API_BASE}/accounts?page=1&per_page=20`, { headers })
  const acctJson = await acctRes.json().catch(() => ({}))
  const accounts = Array.isArray(acctJson?.result) ? acctJson.result : []
  const ipErr = (acctJson?.errors || []).find((e) => e?.code === 9109 || /access token from location/i.test(String(e?.message || '')))
  if (ipErr) {
    throw new Error(`该 Token 设置了 Client IP 地址限制（${ipErr.message}）。GitHub Actions 出口 IP 与本机不同，CI 中会认证失败；请新建不限制 Client IP 的 Token。`)
  }
  if (!acctRes.ok || !acctJson?.success || accounts.length === 0) {
    throw new Error(`无法读取 Cloudflare Account 列表（请确认勾选 Account Settings -> Read）: HTTP ${acctRes.status}`)
  }

  if (accountId) {
    const matched = accounts.find((a) => a.id === accountId)
    if (!matched) {
      throw new Error(`指定的 --account-id (${accountId}) 不在当前 Token 可访问账号列表中`)
    }
    return { accountId: matched.id, accountName: matched.name || '', tokenStatus: verifyJson?.result?.status || 'active' }
  }

  if (accounts.length > 1) {
    const choices = accounts.map((a) => `${a.name || 'unnamed'} (${a.id})`).join(', ')
    throw new Error(`检测到多个 Cloudflare 账号，请通过 --account-id 指定: ${choices}`)
  }

  return {
    accountId: accounts[0].id,
    accountName: accounts[0].name || '',
    tokenStatus: verifyJson?.result?.status || 'active',
  }
}

export async function putGithubRepoSecret({
  repo,
  name,
  encryptedValue,
  keyId,
  ghToken,
  fetchImpl = globalThis.fetch,
}) {
  const res = await fetchImpl(`${GITHUB_API_BASE}/repos/${repo}/actions/secrets/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { ...githubHeaders(ghToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({ encrypted_value: encryptedValue, key_id: keyId }),
  })
  if (res.status !== 201 && res.status !== 204) {
    throw new Error(`写入 Secret ${name} 失败: HTTP ${res.status}`)
  }
  return { name, stored: true, status: res.status }
}

export async function dispatchGithubWorkflow({
  repo,
  workflow = DEFAULT_WORKFLOW,
  ref = DEFAULT_REF,
  ghToken,
  fetchImpl = globalThis.fetch,
}) {
  const res = await fetchImpl(
    `${GITHUB_API_BASE}/repos/${repo}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`,
    {
      method: 'POST',
      headers: { ...githubHeaders(ghToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref }),
    },
  )
  if (res.status !== 204) {
    throw new Error(`触发工作流 ${workflow} 失败: HTTP ${res.status}`)
  }
  return { workflow, ref, triggered: true }
}

/**
 * 决定 CF Token 来源：优先复用当前终端已设置的 CLOUDFLARE_API_TOKEN（不回显、不经 argv），
 * 否则回退到隐藏输入。返回 { token, source }。
 */
export function resolveCfToken(envToken, hiddenInputFn) {
  const fromEnv = String(envToken || '').trim()
  if (fromEnv) return { token: fromEnv, source: 'env' }
  const fromInput = String(hiddenInputFn?.() ?? '').trim()
  return { token: fromInput, source: 'hidden-input' }
}

export function readHiddenInput(promptText) {
  // 无回显读取：Token 不经 argv 传参，也不在终端回显，避免泄漏到 history / 日志。
  return new Promise((resolve, reject) => {
    process.stderr.write(promptText)
    const stdin = process.stdin
    const stdout = process.stdout
    let input = ''
    const isRaw = stdin.isTTY && typeof stdin.setRawMode === 'function'
    if (isRaw) stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const cleanup = () => {
      if (isRaw) stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
    }
    const onData = (chunk) => {
      if (chunk === '\n' || chunk === '\r') {
        cleanup()
        stdin.removeListener('data', onData)
        resolve(input.trim())
        return
      }
      if (chunk === '\u0003') {
        cleanup()
        stdin.removeListener('data', onData)
        reject(new Error('已取消输入'))
        return
      }
      if (chunk === '\u007f' || chunk === '\b') {
        input = input.slice(0, -1)
      } else {
        input += chunk
      }
    }
    stdin.on('data', onData)
  })
}

function printTokenGuide() {
  console.log(`[setup-secrets] 请在 Cloudflare 创建 Custom API Token（最小权限）：
  - Account → Cloudflare Pages → Edit（必需）
  - Account → Account Settings → Read（必需）
  - Zone → DNS → Edit（可选，自动加自定义域名时需要）
  - Zone → Zone → Read（可选）
  ⚠️ 切勿设置 Client IP Address Filtering（IP 白名单）：GitHub Actions 出口 IP 与本机不同，
     设了 IP 限制会导致 Token 在本机可用（setup 能过）但 CI 报 Authentication error [code: 10000]
     或 9109 Cannot use the access token from location。请新建不限制 Client IP 的 Token 再重跑本脚本。`)
}

export async function runSetupSecrets(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv)
  if (opts.help) {
    console.log('用法: node scripts/setup-secrets.mjs [--repo owner/name] [--account-id <id>] [--dry-run] [--json]')
    return { ok: true, help: true }
  }

  const repo = opts.repo || detectRepo()
  const { token: ghToken, source: ghSource } = getGithubTokenFromGcm()
  const { keyId, publicKey } = await fetchGithubAdminAndPublicKey({ repo, ghToken })

  if (opts.dryRun) {
    const pyCmd = findPyNaClCommand()
    const encToken = encryptSecretWithPyNaCl({ publicKeyBase64: publicKey, secretValue: 'dry-run-token', pyCmd })
    const encAccount = encryptSecretWithPyNaCl({ publicKeyBase64: publicKey, secretValue: 'dry-run-account', pyCmd })
    const summary = {
      ok: true,
      dryRun: true,
      repo,
      ghSource,
      adminVerified: true,
      keyId,
      pythonCommand: `${pyCmd.cmd} ${pyCmd.prefixArgs.join(' ')}`.trim(),
      encryptedLengths: {
        CLOUDFLARE_API_TOKEN: encToken.length,
        CLOUDFLARE_ACCOUNT_ID: encAccount.length,
      },
      uploaded: false,
      workflowTriggered: false,
    }
    if (opts.json) console.log(JSON.stringify(summary, null, 2))
    else {
      console.log(`[setup-secrets] dry-run 通过 (${repo})`)
      console.log(`- GitHub API 可达 · 授权来源=${ghSource} · repo admin 校验通过`)
      console.log(`- Actions 公钥获取成功: key_id=${keyId}`)
      console.log(`- PyNaCl 加密成功 (${summary.pythonCommand}): CLOUDFLARE_API_TOKEN(${encToken.length}B), CLOUDFLARE_ACCOUNT_ID(${encAccount.length}B)`)
      console.log('- 未上传任何 Secret，未触发任何 workflow')
    }
    return summary
  }

  // 优先复用当前终端已设置的 CLOUDFLARE_API_TOKEN（不经 argv、不回显）；否则隐藏输入。
  const { token: cfToken, source: tokenSource } = resolveCfToken(
    process.env.CLOUDFLARE_API_TOKEN,
    undefined,
  )
  if (tokenSource === 'env') {
    console.log(`[setup-secrets] 复用当前终端环境变量 CLOUDFLARE_API_TOKEN（不回显 Token 值）`)
  } else {
    printTokenGuide()
  }
  const finalToken = tokenSource === 'env'
    ? cfToken
    : await readHiddenInput('请粘贴 Cloudflare API Token（隐藏输入，回车确认）: ')
  const cfInfo = await verifyCloudflareTokenAndAccount({ token: finalToken, accountId: opts.accountId })

  const pyCmd = findPyNaClCommand()
  const encToken = encryptSecretWithPyNaCl({ publicKeyBase64: publicKey, secretValue: finalToken, pyCmd })
  const encAccount = encryptSecretWithPyNaCl({ publicKeyBase64: publicKey, secretValue: cfInfo.accountId, pyCmd })

  await putGithubRepoSecret({ repo, name: 'CLOUDFLARE_API_TOKEN', encryptedValue: encToken, keyId, ghToken })
  console.log('[setup-secrets] CLOUDFLARE_API_TOKEN: secret stored')
  await putGithubRepoSecret({ repo, name: 'CLOUDFLARE_ACCOUNT_ID', encryptedValue: encAccount, keyId, ghToken })
  console.log('[setup-secrets] CLOUDFLARE_ACCOUNT_ID: secret stored')

  let workflowTriggered = false
  if (fs.existsSync(path.join(REPO_ROOT, '.github', 'workflows', opts.workflow))) {
    await dispatchGithubWorkflow({ repo, workflow: opts.workflow, ref: opts.ref, ghToken })
    workflowTriggered = true
    console.log(`[setup-secrets] ${opts.workflow}: workflow triggered (${opts.ref})`)
  } else {
    console.log(`[setup-secrets] 未找到工作流文件 .github/workflows/${opts.workflow}，跳过触发`)
  }

  const out = {
    ok: true,
    dryRun: false,
    repo,
    accountId: cfInfo.accountId,
    secretsStored: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
    workflow: opts.workflow,
    workflowTriggered,
  }
  if (opts.json) console.log(JSON.stringify(out, null, 2))
  return out
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runSetupSecrets().catch((err) => {
    console.error(`[setup-secrets] ERROR: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  })
}
