#!/usr/bin/env node
/**
 * DSH Plugin Pack 自定义域名一键挂载 + 证书生效验收（零 npm 依赖，Node >= 18）
 *
 * 参考 MapleSky/scripts/deploy-cf-pages.mjs 的 Token 直连模式，只做「域名挂载」这一段：
 *   1. Token 只从环境变量 CLOUDFLARE_API_TOKEN 读取（绝不经 argv / 不回显）；
 *   2. 校验 Token 并自动识别 Cloudflare Account ID（可用 CLOUDFLARE_ACCOUNT_ID 指定）；
 *   3. 幂等绑定 Pages 自定义域名 dsh.hongmaple.top → dsh-plugin-pack.pages.dev；
 *   4. 自动创建/修正 DNS CNAME（Proxied，ttl 1）；遇到非 CNAME 记录为防误覆盖而跳过；
 *   5. --verify-only 仅对目标 URL 做 HTTPS 200 验收（可脱离 Token 单独运行）。
 *
 * 前提：站点本体已通过 CI 工作流部署到 Cloudflare Pages（见 deploy-site.mjs）。
 */
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(HERE, '..')
export const DEFAULT_DOMAIN = 'dsh.hongmaple.top'
export const DEFAULT_PROJECT = 'dsh-plugin-pack'
export const PAGES_DOMAIN = 'pages.dev'
const CF_API_BASE = 'https://api.cloudflare.com/client/v4'

export function parseArgs(argv = []) {
  const opts = {
    domain: DEFAULT_DOMAIN,
    project: DEFAULT_PROJECT,
    accountId: '',
    verifyOnly: '',
    dryRun: false,
    json: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => {
      if (i + 1 >= argv.length || String(argv[i + 1]).startsWith('-')) throw new Error(`参数 ${a} 缺少取值`)
      return String(argv[++i]).trim()
    }
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--dry-run') opts.dryRun = true
    else if (a === '--json') opts.json = true
    else if (a === '--domain' || a === '--site-url') opts.domain = next()
    else if (a.startsWith('--domain=')) opts.domain = a.slice(9).trim()
    else if (a.startsWith('--site-url=')) opts.domain = a.slice(11).trim()
    else if (a === '--project') opts.project = next()
    else if (a.startsWith('--project=')) opts.project = a.slice(10).trim()
    else if (a === '--account-id') opts.accountId = next()
    else if (a.startsWith('--account-id=')) opts.accountId = a.slice(13).trim()
    else if (a === '--verify-only') {
      opts.verifyOnly = argv[i + 1] && !String(argv[i + 1]).startsWith('-') ? String(argv[++i]).trim() : '__DEFAULT__'
    } else if (a.startsWith('--verify-only=')) opts.verifyOnly = a.slice(14).trim()
    else throw new Error(`未知参数: ${a}`)
  }
  return opts
}

/** 从 URL 或裸域名解析出小写 hostname。 */
export function hostnameOf(input) {
  const raw = String(input || '').trim()
  if (!raw) return ''
  try {
    return new URL(raw.includes('://') ? raw : `https://${raw}`).hostname.toLowerCase()
  } catch {
    return raw.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase()
  }
}

/** 推断 apex zone：取最后两段（dsh.hongmaple.top -> hongmaple.top）。 */
export function inferApexZone(host) {
  const parts = String(host || '').toLowerCase().split('.').filter(Boolean)
  return parts.length >= 2 ? parts.slice(-2).join('.') : ''
}

export function isPagesHost(host) {
  return String(host || '').toLowerCase().endsWith(`.${PAGES_DOMAIN}`)
}

/** 构建挂载计划（纯函数，供 dry-run 与单测使用；不含任何网络调用）。 */
export function buildBindPlan({ domain, project = DEFAULT_PROJECT, tokenPresent = false, accountId = '' }) {
  const host = hostnameOf(domain)
  const pagesHost = `${project}.${PAGES_DOMAIN}`
  const zone = inferApexZone(host)
  const steps = []
  if (!host || isPagesHost(host)) {
    return { ok: false, reason: '自定义域名为空或本身是 pages.dev 域名', host, pagesHost, steps }
  }
  steps.push(`校验 CLOUDFLARE_API_TOKEN${accountId ? `（指定 Account ${accountId}）` : '（自动识别 Account）'}`)
  steps.push(`Pages 自定义域名幂等绑定: ${host} -> ${pagesHost}`)
  if (zone) steps.push(`DNS zone ${zone}: CNAME ${host} -> ${pagesHost} (Proxied, ttl 1)`)
  else steps.push('无法推断 apex zone，跳过 DNS 自动配置（请手动加 CNAME）')
  steps.push(`HTTPS 200 验收: https://${host}/`)
  return { ok: true, host, pagesHost, zone, tokenPresent, accountId, steps }
}

/** 带重试的 Cloudflare API 调用（fetchImpl 可注入便于单测）。 */
export async function cfApiJson(apiPath, { method = 'GET', token, body, fetchImpl = globalThis.fetch } = {}) {
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' }
  const init = { method, headers }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  let lastErr = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetchImpl(`${CF_API_BASE}${apiPath}`, init)
      const text = await res.text()
      let json = null
      try { json = JSON.parse(text) } catch { /* 非 JSON 响应保留 text */ }
      return { status: res.status, ok: res.status >= 200 && res.status < 300 && json?.success !== false, json, text }
    } catch (err) {
      lastErr = err
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1000 * attempt))
    }
  }
  throw lastErr
}

/** 用 Token 校验并解析 Account ID。 */
export async function resolveTokenAuth({ token, accountId = '', fetchImpl = globalThis.fetch }) {
  const clean = String(token || '').trim()
  if (!clean) throw new Error('CLOUDFLARE_API_TOKEN 不能为空')
  const verify = await cfApiJson('/user/tokens/verify', { token: clean, fetchImpl })
  if (!verify.ok) throw new Error(`CLOUDFLARE_API_TOKEN 校验失败: HTTP ${verify.status}`)
  let resolvedId = String(accountId || '').trim()
  let accountName = ''
  if (!resolvedId) {
    const accounts = await cfApiJson('/accounts?per_page=20', { token: clean, fetchImpl })
    const list = Array.isArray(accounts.json?.result) ? accounts.json.result : []
    if (!list.length) throw new Error('Token 可访问的 Cloudflare Account 列表为空')
    resolvedId = String(list[0].id || '').trim()
    accountName = String(list[0].name || '').trim()
  }
  if (!resolvedId) throw new Error('未能解析 Cloudflare Account ID')
  return { token: clean, accountId: resolvedId, accountName }
}

/**
 * 幂等确保自定义域名已绑定 + DNS CNAME 就绪。
 * fetchImpl 可注入，返回 { host, attached, dnsReady, skipped }。
 */
export async function ensureDomainAndDns({ project, domain, auth, fetchImpl = globalThis.fetch, log = () => {} }) {
  const host = hostnameOf(domain)
  const pagesHost = `${project}.${PAGES_DOMAIN}`
  const { token, accountId } = auth
  let attached = false
  let dnsReady = false

  // 1) Pages 自定义域名（幂等）
  const existing = await cfApiJson(`/accounts/${accountId}/pages/projects/${project}/domains`, { token, fetchImpl })
  const domains = Array.isArray(existing.json?.result) ? existing.json.result : []
  const found = domains.find((d) => String(d?.name || '').toLowerCase() === host)
  if (found) {
    attached = true
    log(`  ✓ Pages 自定义域名已绑定: ${host}（状态 ${found.status || 'active'}）`)
  } else {
    const bind = await cfApiJson(`/accounts/${accountId}/pages/projects/${project}/domains`, {
      method: 'POST', token, body: { name: host }, fetchImpl,
    })
    if (bind.ok) {
      attached = true
      log(`  ✓ 已绑定 Pages 自定义域名: ${host}（状态 ${bind.json?.result?.status || 'initializing'}）`)
    } else {
      const msg = bind.json?.errors?.map((e) => `${e.code}:${e.message}`).join('; ') || `HTTP ${bind.status}`
      log(`  ! Pages 域名绑定失败: ${msg}（可在控制台 Pages -> ${project} -> Custom domains 手动添加 ${host}）`)
    }
  }

  // 2) DNS CNAME（幂等；非 CNAME 记录不覆盖，防误删）
  const zoneName = inferApexZone(host)
  if (zoneName) {
    const zoneRes = await cfApiJson(`/zones?name=${encodeURIComponent(zoneName)}`, { token, fetchImpl })
    const zone = Array.isArray(zoneRes.json?.result) ? zoneRes.json.result[0] : null
    if (zone?.id) {
      const recRes = await cfApiJson(`/zones/${zone.id}/dns_records?name=${encodeURIComponent(host)}`, { token, fetchImpl })
      const records = Array.isArray(recRes.json?.result) ? recRes.json.result : []
      const cname = records.find((r) => String(r.type || '').toUpperCase() === 'CNAME')
      if (cname) {
        const correct = String(cname.content || '').toLowerCase() === pagesHost.toLowerCase() && cname.proxied === true
        if (correct) {
          dnsReady = true
          log(`  ✓ DNS CNAME 已就绪: ${host} -> ${pagesHost} (Proxied)`)
        } else {
          const upd = await cfApiJson(`/zones/${zone.id}/dns_records/${cname.id}`, {
            method: 'PUT', token, fetchImpl,
            body: { type: 'CNAME', name: host, content: pagesHost, ttl: 1, proxied: true },
          })
          if (upd.ok) {
            dnsReady = true
            log(`  ✓ 已修正 DNS CNAME: ${host} -> ${pagesHost} (Proxied)`)
          } else {
            log(`  ! 修正 DNS CNAME 失败: HTTP ${upd.status}`)
          }
        }
      } else if (records.length === 0) {
        const created = await cfApiJson(`/zones/${zone.id}/dns_records`, {
          method: 'POST', token, fetchImpl,
          body: { type: 'CNAME', name: host, content: pagesHost, ttl: 1, proxied: true },
        })
        if (created.ok) {
          dnsReady = true
          log(`  ✓ 已创建 DNS CNAME: ${host} -> ${pagesHost} (Proxied)`)
        } else {
          log(`  ! 创建 DNS CNAME 失败: HTTP ${created.status}`)
        }
      } else {
        const types = records.map((r) => `${r.type}:${r.content}`).join(', ')
        log(`  ! DNS 已存在非 CNAME 记录 (${types})，为防误覆盖已跳过，请人工核对`)
      }
    } else {
      log(`  → 未找到 zone ${zoneName}（Token 可能无 Zone:Read 权限），请手动确认 CNAME`)
    }
  }
  return { host, pagesHost, attached, dnsReady, skipped: false }
}

/** HTTPS 200 验收，带重试（fetchImpl 可注入）。 */
export async function verifyHttps(url, { fetchImpl = globalThis.fetch, attempts = 10, delayMs = 3000 } = {}) {
  let last = 0
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetchImpl(url, { redirect: 'follow' })
      last = res.status
      if (res.ok) return { url, status: res.status, attempt: i }
    } catch { /* 记录为 0，继续重试 */ }
    if (i < attempts) await new Promise((r) => setTimeout(r, delayMs))
  }
  throw new Error(`站点验收失败 ${url}: HTTP ${last || 'unreachable'}（重试 ${attempts} 次）`)
}

function printHelp() {
  console.log(`
DSH Plugin Pack · 自定义域名一键挂载 + 证书生效验收

用法:
  node "${path.join(REPO_ROOT, 'scripts', 'bind-domain.mjs')}" [选项]

选项:
  --domain <fqdn>         自定义域名（默认 ${DEFAULT_DOMAIN}）
  --project <名称>        Cloudflare Pages 项目名（默认 ${DEFAULT_PROJECT}）
  --account-id <id>       指定 Cloudflare Account ID（可选，默认自动识别）
  --verify-only [URL]     仅验收 HTTPS 200（默认 https://${DEFAULT_DOMAIN}/；可脱离 Token）
  --dry-run               只打印挂载计划，不调用 API、不改 DNS
  --json                  以 JSON 输出结果
  -h, --help              显示帮助

环境变量:
  CLOUDFLARE_API_TOKEN    必需（挂载模式）：需 Pages:Edit + Account Settings:Read；
                          加 Zone:Read + Zone:DNS:Edit 可自动建 CNAME。只从环境变量读取，不经命令行。
  CLOUDFLARE_ACCOUNT_ID   可选，等价于 --account-id

示例:
  node "${path.join(REPO_ROOT, 'scripts', 'bind-domain.mjs')}" --dry-run --json
  node "${path.join(REPO_ROOT, 'scripts', 'bind-domain.mjs')}"
  node "${path.join(REPO_ROOT, 'scripts', 'bind-domain.mjs')}" --verify-only
`)
}

export async function runBindDomain(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv)
  if (opts.help) {
    printHelp()
    return { ok: true, help: true }
  }

  if (opts.verifyOnly) {
    const url = opts.verifyOnly === '__DEFAULT__' ? `https://${DEFAULT_DOMAIN}/` : (
      /^https?:\/\//i.test(opts.verifyOnly) ? opts.verifyOnly : `https://${opts.verifyOnly}/`
    )
    const check = await verifyHttps(url)
    const out = { ok: true, mode: 'verify-only', url, status: check.status, attempt: check.attempt }
    console.log(opts.json ? JSON.stringify(out, null, 2) : `[bind-domain] ✓ ${url} -> HTTP ${check.status} (attempt ${check.attempt})`)
    return out
  }

  const token = String(process.env.CLOUDFLARE_API_TOKEN || '').trim()
  const accountId = opts.accountId || String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim()
  if (!token && !opts.dryRun) {
    throw new Error('缺少 CLOUDFLARE_API_TOKEN，请在当前终端设置环境变量后重试（挂载模式只从环境变量读取 Token）')
  }

  const plan = buildBindPlan({ domain: opts.domain, project: opts.project, tokenPresent: !!token, accountId })
  if (!plan.ok) throw new Error(plan.reason)

  console.log(`[bind-domain] 计划: ${opts.project} | ${plan.host} -> ${plan.pagesHost}${opts.dryRun ? ' (dry-run)' : ''}`)
  for (const s of plan.steps) console.log(`  - ${s}`)

  if (opts.dryRun) {
    const out = { ok: true, dryRun: true, ...plan }
    if (opts.json) console.log(JSON.stringify(out, null, 2))
    return out
  }

  const auth = await resolveTokenAuth({ token, accountId })
  console.log(`[bind-domain] Token 校验通过 (Account: ${auth.accountName || auth.accountId})`)
  const result = await ensureDomainAndDns({ project: opts.project, domain: opts.domain, auth, log: console.log })
  const check = await verifyHttps(`https://${result.host}/`)
  const out = {
    ok: true, dryRun: false, mode: 'mount',
    host: result.host, pagesHost: result.pagesHost, project: opts.project,
    attached: result.attached, dnsReady: result.dnsReady,
    verify: { status: check.status, attempt: check.attempt },
  }
  if (opts.json) console.log(JSON.stringify(out, null, 2))
  else console.log(`[bind-domain] ✓ 完成: ${result.host} -> HTTP ${check.status}`)
  return out
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runBindDomain().catch((err) => {
    console.error(`[bind-domain] ERROR: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  })
}
