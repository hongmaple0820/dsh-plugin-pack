#!/usr/bin/env node
/**
 * DSH Plugin Pack 双托管站点部署（开源规范 R12）
 * - GitHub Pages：docs/ 零构建直出，触发 .github/workflows/pages.yml
 * - Cloudflare Pages：统一触发 .github/workflows/deploy-cloudflare-pages.yml（远端 wrangler-action 部署 + 绑域名 + HTTPS 核验），
 *   不再依赖本机 cf / wrangler CLI 的版本与登录态（本机 cf v0.15+ 已无 `cf pages deploy` 子命令）。
 *   detectCloudflareTool() 仅按 R12 契约保留，用于本地自检提示，不参与实际部署。
 * - 自定义域名：Cloudflare --domain 经 workflow input domain 传入；GitHub Pages 镜像可选 --pages-domain（写 docs/CNAME）
 * - --dry-run 只输出计划；实发后对目标 URL 做 HTTPS 200 核验
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(HERE, '..')
export const GITHUB_REPO = 'hongmaple0820/dsh-plugin-pack'
const PAGES_WORKFLOW = 'pages.yml'
const CF_WORKFLOW = 'deploy-cloudflare-pages.yml'

export function parseArgs(argv) {
  const opts = {
    target: 'github-pages',
    project: 'dsh-plugin-pack',
    domain: '',
    pagesDomain: '',
    dir: path.join(REPO_ROOT, 'docs'),
    verifyUrl: '',
    dryRun: false,
    json: false,
    skipVerify: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--dry-run') opts.dryRun = true
    else if (a === '--json') opts.json = true
    else if (a === '--skip-verify') opts.skipVerify = true
    else if (a === '--target' && argv[i + 1]) opts.target = String(argv[++i]).trim().toLowerCase()
    else if (a === '--project' && argv[i + 1]) opts.project = String(argv[++i]).trim()
    else if (a === '--domain' && argv[i + 1]) opts.domain = String(argv[++i]).trim()
    else if (a === '--pages-domain' && argv[i + 1]) opts.pagesDomain = String(argv[++i]).trim()
    else if (a === '--dir' && argv[i + 1]) opts.dir = path.resolve(argv[++i])
    else if (a === '--verify-url' && argv[i + 1]) opts.verifyUrl = String(argv[++i]).trim()
    else throw new Error(`未知参数: ${a}`)
  }
  if (!['github-pages', 'cloudflare', 'both'].includes(opts.target)) {
    throw new Error(`无效 --target "${opts.target}"，允许值: github-pages | cloudflare | both`)
  }
  if (!opts.project) throw new Error('--project 不能为空')
  return opts
}

export function detectCloudflareTool(root = REPO_ROOT) {
  const wranglerFiles = ['wrangler.toml', 'wrangler.jsonc', 'wrangler.json']
  return wranglerFiles.some((f) => fs.existsSync(path.join(root, f))) ? 'wrangler' : 'cf'
}

export function buildDeployPlan(opts, root = REPO_ROOT) {
  const relDir = path.relative(root, opts.dir) || 'docs'
  const index = path.join(opts.dir, 'index.html')
  if (!fs.existsSync(index)) throw new Error(`发布目录缺少 index.html: ${index}`)

  const steps = []
  const commands = []
  const urls = []
  const tools = []
  const cloudflareTool = detectCloudflareTool(root)
  // 单独部署 GitHub Pages 时，--domain 即视为 Pages 自定义域名；双端时 --domain 专指 Cloudflare 主站。
  const pagesDomain = opts.pagesDomain || (opts.target === 'github-pages' ? opts.domain : '')

  if (opts.target === 'cloudflare' || opts.target === 'both') {
    tools.push('gh')
    const targetUrl = opts.verifyUrl || (opts.domain ? `https://${opts.domain}/` : `https://${opts.project}.pages.dev/`)
    urls.push(targetUrl)
    // 本地工具自检（R12 契约保留）：仅提示，不执行。实际部署统一走 CI，避免本机 CLI 版本/登录态差异。
    steps.push(`[Cloudflare] 本地工具自检=${cloudflareTool}（仅提示；实际部署走 CI 工作流，不依赖本机 CLI）`)
    steps.push(`[Cloudflare] 触发 CI 工作流 ${CF_WORKFLOW} 部署 ${relDir} -> ${opts.project}（远端 wrangler-action）`)
    const cfArgs = ['workflow', 'run', CF_WORKFLOW, '--repo', GITHUB_REPO]
    if (opts.domain) {
      cfArgs.push('-f', `domain=${opts.domain}`)
      steps.push(`[Cloudflare] 传入自定义域名 ${opts.domain}（工作流绑定；DNS CNAME Proxy On / SSL Full Strict）`)
    }
    commands.push({ cmd: 'gh', args: cfArgs })
    steps.push(`[Cloudflare] 工作流内 HTTPS 200 核验: ${targetUrl}`)
  }

  if (opts.target === 'github-pages' || opts.target === 'both') {
    tools.push('gh')
    const mirrorUrl = opts.verifyUrl || (pagesDomain ? `https://${pagesDomain}/` : `https://hongmaple0820.github.io/${opts.project}/`)
    urls.push(mirrorUrl)
    if (pagesDomain) steps.push(`[GitHub Pages] 写入 CNAME: ${pagesDomain}（Enforce HTTPS）`)
    steps.push(`[GitHub Pages] 触发工作流 ${PAGES_WORKFLOW}（发布 ${relDir}/）`)
    steps.push(`[GitHub Pages] HTTPS 200 核验: ${mirrorUrl}`)
    commands.push({ cmd: 'gh', args: ['workflow', 'run', PAGES_WORKFLOW, '--repo', GITHUB_REPO] })
  }

  return {
    ok: true,
    target: opts.target,
    tool: tools.join('+'),
    project: opts.project,
    domain: opts.domain || null,
    pagesDomain: pagesDomain || null,
    dir: relDir,
    dryRun: opts.dryRun,
    steps,
    commands,
    urls,
  }
}

export function runCmd({ cmd, args }, execImpl = execFileSync) {
  try {
    execImpl(cmd, args, { cwd: REPO_ROOT, stdio: 'inherit', shell: false })
  } catch (err) {
    // Windows 上 npm 全局 CLI 是 .cmd shim，execFileSync(shell:false) 不会解析 PATHEXT -> ENOENT。
    // 遇到 ENOENT 时显式补 .cmd 再试一次（gh 是真 .exe，通常首试即成功）。
    if (err?.code === 'ENOENT' && process.platform === 'win32' && !cmd.toLowerCase().endsWith('.cmd')) {
      execImpl(`${cmd}.cmd`, args, { cwd: REPO_ROOT, stdio: 'inherit', shell: false })
      return
    }
    throw err
  }
}

export async function verifyHttps200(url, fetchImpl = globalThis.fetch, attempts = 10) {
  let lastStatus = 0
  for (let i = 1; i <= attempts; i++) {
    const res = await fetchImpl(url, { redirect: 'follow' })
    lastStatus = res.status
    if (res.ok) return { url, status: res.status, attempt: i }
    if (i < attempts) await new Promise((r) => setTimeout(r, 3000))
  }
  throw new Error(`站点核验失败 ${url}: HTTP ${lastStatus}（重试 ${attempts} 次）`)
}

export async function runDeploy(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv)
  if (opts.help) {
    console.log(
      '用法: node scripts/deploy-site.mjs --target <github-pages|cloudflare|both> [--project dsh-plugin-pack] [--domain <fqdn>] [--pages-domain <fqdn>] [--dir docs] [--verify-url <url>] [--dry-run] [--json] [--skip-verify]',
    )
    return { ok: true, help: true }
  }

  const plan = buildDeployPlan(opts)
  if (!opts.dryRun) {
    const syncScript = path.join(REPO_ROOT, 'scripts', 'sync-master-bundle.mjs')
    if (fs.existsSync(syncScript)) {
      try {
        runCmd({ cmd: process.execPath, args: [syncScript, '--data-dir=./docs/assets', '--qr-dir=./docs/assets'] })
      } catch (err) {
        console.warn('[deploy-site] master sync failed; continuing with bundled fallback:', err?.message || err)
      }
    }
    if (plan.pagesDomain) fs.writeFileSync(path.join(opts.dir, 'CNAME'), `${plan.pagesDomain}\n`, 'utf8')
    for (const command of plan.commands) runCmd(command)
    if (!opts.skipVerify) {
      for (const url of plan.urls) {
        const check = await verifyHttps200(url)
        plan.steps.push(`[verify] ${url} -> HTTP ${check.status} (attempt ${check.attempt})`)
      }
    }
  }

  const out = {
    ok: true,
    target: plan.target,
    tool: plan.tool,
    project: plan.project,
    domain: plan.domain,
    pagesDomain: plan.pagesDomain,
    dryRun: opts.dryRun,
    verified: !opts.dryRun && !opts.skipVerify,
    steps: plan.steps,
  }
  if (opts.json) {
    console.log(JSON.stringify(out, null, 2))
  } else {
    console.log(`\n=== DSH Plugin Pack 双托管部署 (${plan.target}${opts.dryRun ? ' dry-run' : ''}) · tool=${plan.tool} ===`)
    for (const s of plan.steps) console.log(`- ${s}`)
    console.log()
  }
  return out
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runDeploy().catch((err) => {
    console.error(`[deploy-site] ERROR: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  })
}
