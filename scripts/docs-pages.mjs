#!/usr/bin/env node
/**
 * 把仓库里的真实 Markdown / LICENSE 预渲染成静态 JS 数据，供零构建官网站内阅读。
 * 生成物必须随提交入库：GitHub Pages 只发布 docs/，没有 CI 构建步骤。
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const DOCS = join(ROOT, 'docs')
const PAGES = join(DOCS, 'pages')
const REPO = 'hongmaple0820/dsh-plugin-pack'
const RAW_BASE = `https://raw.githubusercontent.com/${REPO}/main/`
const BLOB_BASE = `https://github.com/${REPO}/blob/main/`

const SOURCES = [
  { slug: 'tutorials', file: 'docs/TUTORIALS.md', title: '教程 / Tutorials' },
  { slug: 'faq', file: 'docs/FAQ.md', title: '常见问题 / FAQ' },
  { slug: 'readme', file: 'README.md', title: 'README · 简体中文' },
  { slug: 'readme-en', file: '.github/README.md', title: 'README · English' },
  { slug: 'readme-zh', file: '.github/README.zh-CN.md', title: 'README · 中文镜像' },
  { slug: 'pkg-dsh-agent-pack', file: 'packages/dsh-agent-pack/README.md', title: 'dsh-agent-pack · 多 Agent 运行时 / Runtime' },
  { slug: 'pkg-dsh-wxmp', file: 'packages/dsh-wxmp/README.md', title: 'dsh-wxmp · 微信公众号雷达 / WeChat MP Radar' },
  { slug: 'pkg-dsh-remote', file: 'packages/dsh-remote/README.md', title: 'dsh-remote · 远程运维工作台 / Remote Ops' },
  { slug: 'pkg-dsh-cicd', file: 'packages/dsh-cicd/README.md', title: 'dsh-cicd · 本地优先 CI/CD' },
  { slug: 'pkg-dsh-aihot', file: 'packages/dsh-aihot/README.md', title: 'dsh-aihot · AI 热点中心 / AI News Hub' },
  { slug: 'pkg-dsh-sidebar-layout', file: 'packages/dsh-sidebar-layout/README.md', title: 'dsh-sidebar-layout · 侧栏调度台 / Sidebar Layout' },
  { slug: 'pkg-dsh-user-data-backup', file: 'packages/dsh-user-data-backup/README.md', title: 'dsh-user-data-backup · 数据备份 / Backup' },
  { slug: 'changelog', file: 'CHANGELOG.md', title: '更新日志 / Changelog' },
  { slug: 'roadmap', file: 'ROADMAP.md', title: '路线图 / Roadmap' },
  { slug: 'license', file: 'LICENSE', title: '开源协议 / License' },
  { slug: 'release', file: 'docs/RELEASE.md', title: '发版指南 / Release' },
  { slug: 'contributing', file: 'CONTRIBUTING.md', title: '参与开源 / Contributing' },
  { slug: 'contributing-zh', file: 'CONTRIBUTING.zh-CN.md', title: '参与开源 / 简体中文' },
  { slug: 'spec', file: 'docs/SPEC.md', title: '技术规范 / Specification' },
]

const slugByPath = new Map(SOURCES.map((s) => [posix.normalize(s.file), s.slug]))
// Normalise CRLF -> LF so hashes and rendered HTML are identical on Windows and CI.
const normalizeEol = (text) => text.replace(/\r\n/g, '\n')
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

function esc(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** 保留协议白名单，其余相对路径按发布目录重写或回落到 GitHub 原文。 */
function safeUrl(raw, allowHash = true) {
  const href = String(raw || '').trim()
  if (/^(https?:|mailto:)/i.test(href)) return href
  if (allowHash && href.startsWith('#')) return href
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return '#'
  return null
}

function resolveRepoPath(sourceFile, rel) {
  const clean = String(rel).split(/[?#]/)[0]
  if (!clean || clean.startsWith('/')) return null
  return posix.normalize(posix.join(posix.dirname(posix.normalize(sourceFile)), clean))
}

function rewriteLink(href, sourceFile) {
  const safe = safeUrl(href)
  if (safe !== null) {
    // Absolute GitHub blob links to repo docs (used in package READMEs so npm keeps working)
    // still open in the in-site reader instead of jumping out to GitHub.
    if (safe.startsWith(BLOB_BASE)) {
      const target = posix.normalize(safe.slice(BLOB_BASE.length).split(/[?#]/)[0])
      const slug = slugByPath.get(target) || (target === 'LICENSE' ? 'license' : null)
      if (slug) return `#doc/${slug}`
    }
    return safe
  }
  const target = resolveRepoPath(sourceFile, href)
  if (!target || target.startsWith('..')) return '#'
  if (/\.md$/i.test(target) || target === 'LICENSE') {
    const slug = slugByPath.get(target) || (target === 'LICENSE' ? 'license' : null)
    return slug ? `#doc/${slug}` : `${BLOB_BASE}${target}`
  }
  return `${BLOB_BASE}${target}`
}

function rewriteImage(src, sourceFile) {
  const safe = safeUrl(src, false)
  if (safe !== null) return safe
  const target = resolveRepoPath(sourceFile, src)
  if (!target || target.startsWith('..')) return `${RAW_BASE}docs/assets/${posix.basename(src)}`
  const published = target.startsWith('docs/') ? target.slice('docs/'.length) : target
  return `../${published}`
}

/** 先转义再拼标签，最后统一清洗；不引入第三方 markdown 依赖。 */
function inline(raw, sourceFile) {
  let text = String(raw)
  const codes = []
  text = text.replace(/`([^`]+)`/g, (_, code) => {
    codes.push(`<code>${esc(code)}</code>`)
    return `\u0000C${codes.length - 1}\u0000`
  })
  const images = []
  // Allow one level of nested parentheses so badge URLs like ...(free)-10b981.svg parse whole.
  text = text.replace(/!\[([^\]]*)\]\(((?:[^()]|\([^()]*\))+)\)/g, (_, alt, src) => {
    images.push(`<img src="${esc(rewriteImage(src, sourceFile))}" alt="${esc(alt)}" />`)
    return `\u0000I${images.length - 1}\u0000`
  })
  const links = []
  text = text.replace(/\[([^\]]+)\]\(((?:[^()]|\([^()]*\))+)\)/g, (_, label, href) => {
    links.push(`<a href="${esc(rewriteLink(href, sourceFile))}">${esc(label)}</a>`)
    return `\u0000L${links.length - 1}\u0000`
  })
  let out = esc(text)
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>')
  out = out.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, '<a href="$1">$1</a>')
  for (let i = 0; i < links.length; i += 1) {
    links[i] = links[i]
      .replace(/\u0000C(\d+)\u0000/g, (_, n) => codes[Number(n)])
      .replace(/\u0000I(\d+)\u0000/g, (_, n) => images[Number(n)])
  }
  out = out.replace(/\u0000C(\d+)\u0000/g, (_, i) => codes[Number(i)])
  out = out.replace(/\u0000I(\d+)\u0000/g, (_, i) => images[Number(i)])
  out = out.replace(/\u0000L(\d+)\u0000/g, (_, i) => links[Number(i)])
  return out
}

function slugify(text) {
  return String(text).toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\u4e00-\u9fa5]+/g, '-').replace(/^-|-$/g, '') || 'section'
}

function scrub(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"')
}

function renderMarkdown(source, sourceFile) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const fences = []
  const prepared = []
  let fence = null
  for (const line of lines) {
    const open = /^```([\w-]*)\s*$/.exec(line)
    if (!fence && open) { fence = { lang: open[1] || 'text', body: [] }; continue }
    if (fence && /^```\s*$/.test(line)) {
      fences.push(fence)
      prepared.push(`@@FENCE${fences.length - 1}@@`)
      fence = null
      continue
    }
    if (fence) { fence.body.push(line); continue }
    prepared.push(line)
  }

  const html = []
  const toc = []
  const usedIds = new Set()
  const para = []
  let list = null
  let table = null

  const flushPara = () => {
    if (!para.length) return
    html.push(`<p>${inline(para.join(' '), sourceFile)}</p>`)
    para.length = 0
  }
  const closeList = () => {
    if (!list) return
    html.push(`</li></${list}>`)
    list = null
  }
  const closeTable = () => {
    if (!table) return
    if (table.head.length) html.push(`<thead><tr>${table.head.map((c) => `<th>${inline(c, sourceFile)}</th>`).join('')}</tr></thead>`)
    if (table.body.length) html.push(`<tbody>${table.body.map((row) => `<tr>${row.map((c) => `<td>${inline(c, sourceFile)}</td>`).join('')}</tr>`).join('')}</tbody>`)
    html.push('</table>')
    table = null
  }
  const flushAll = () => { flushPara(); closeList(); closeTable() }

  for (let i = 0; i < prepared.length; i += 1) {
    const line = prepared[i]
    const fenceMatch = /^@@FENCE(\d+)@@$/.exec(line)
    if (fenceMatch) {
      flushAll()
      const block = fences[Number(fenceMatch[1])]
      html.push(`<pre><code class="lang-${esc(block.lang)}">${esc(block.body.join('\n'))}</code></pre>`)
      continue
    }
    if (/^\s*$/.test(line)) { flushAll(); continue }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line)
    if (heading) {
      flushAll()
      const level = heading[1].length
      const label = heading[2].replace(/\s+#+\s*$/, '')
      let id = slugify(label)
      let unique = id
      let n = 2
      while (usedIds.has(unique)) { unique = `${id}-${n}`; n += 1 }
      usedIds.add(unique)
      html.push(`<h${level} id="${esc(unique)}">${inline(label, sourceFile)}</h${level}>`)
      if (level >= 2 && level <= 4) toc.push({ level, text: label.replace(/`/g, ''), id: unique })
      continue
    }
    const anchor = /^<a id="([^"]+)"><\/a>\s*$/.exec(line)
    if (anchor) {
      flushAll()
      usedIds.add(anchor[1])
      html.push(`<span id="${esc(anchor[1])}"></span>`)
      continue
    }
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) { flushAll(); html.push('<hr />'); continue }
    if (/^>\s?/.test(line)) {
      flushPara(); closeList(); closeTable()
      const quote = []
      while (i < prepared.length && /^>\s?/.test(prepared[i])) { quote.push(prepared[i].replace(/^>\s?/, '')); i += 1 }
      i -= 1
      html.push(`<blockquote>${inline(quote.join(' '), sourceFile)}</blockquote>`)
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flushPara(); closeList()
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
      const isSep = /^[\s:|-]+$/.test(cells.join('|')) && cells.every((c) => /^:?-{3,}:?$/.test(c) || c === '')
      if (!table) { table = { head: [], body: [] }; if (isSep) continue; table.head = cells; continue }
      if (isSeparator(line)) continue
      table.body.push(cells)
      continue
    }
    const item = /^\s*(?:[-*+]|\d+\.)\s+(.*)$/.exec(line)
    if (item) {
      flushPara(); closeTable()
      const type = /^\s*\d+\./.test(line) ? 'ol' : 'ul'
      if (list && list !== type) closeList()
      if (!list) { html.push(`<${type}>`); list = type }
      else html.push('</li>')
      html.push(`<li>${inline(item[1], sourceFile)}`)
      continue
    }
    if (table && !line.trim().startsWith('|')) closeTable()
    if (list && !/^\s*([-*+]|\d+\.)\s+/.test(line)) closeList()
    if (!line.trim()) { flushAll(); continue }
    para.push(line.trim())
  }
  flushAll()
  return { html: scrub(html.join('\n')), toc }
}

function isSeparator(line) {
  return /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes('-')
}

/** 把预渲染 HTML 压成可检索纯文本（保留代码块内容，搜索命令也要能命中）。 */
function htmlToText(html) {
  return String(html)
    .replace(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g, (_, code) => ` ${code} `)
    .replace(/<\/(?:p|li|tr|h[1-6]|blockquote)>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 按 h2 / h3 切块，每块带锚点，搜索结果才能直接跳到具体小节而不是文档顶部。
 * 文本长度设上限，避免索引文件无限膨胀（超长段落截断不影响标题与小节定位）。
 */
function buildSearchChunks(html) {
  const CHUNK_MAX = 1600
  const LEAD_MAX = 1200
  const marks = []
  const re = /<h([23])\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g
  let match = re.exec(html)
  while (match) {
    marks.push({ anchor: match[2], heading: htmlToText(match[3]), start: match.index, end: re.lastIndex })
    match = re.exec(html)
  }
  if (!marks.length) {
    const text = htmlToText(html)
    return text ? [{ a: '', h: '', t: text.slice(0, LEAD_MAX) }] : []
  }
  const chunks = []
  const lead = htmlToText(html.slice(0, marks[0].start))
  if (lead) chunks.push({ a: '', h: '', t: lead.slice(0, LEAD_MAX) })
  marks.forEach((mark, i) => {
    const bodyEnd = i + 1 < marks.length ? marks[i + 1].start : html.length
    const text = htmlToText(html.slice(mark.end, bodyEnd))
    if (!mark.heading && !text) return
    chunks.push({ a: mark.anchor, h: mark.heading, t: text.slice(0, CHUNK_MAX) })
  })
  return chunks
}

function main() {
  const docs = []
  const searchDocs = []
  if (existsSync(PAGES)) {
    for (const name of readdirSync(PAGES)) {
      if (name.endsWith('.js')) rmSync(join(PAGES, name))
    }
  }
  mkdirSync(PAGES, { recursive: true })

  for (const source of SOURCES) {
    const filePath = join(ROOT, source.file)
    if (!existsSync(filePath)) throw new Error(`源文档不存在：${source.file}`)
    const raw = normalizeEol(readFileSync(filePath, 'utf8'))
    const { html, toc } = renderMarkdown(raw, source.file)
    const hash = sha256(raw)
    const page = `/* Generated by docs-pages.mjs — do not edit. */\nwindow.DSH_DOC_PAGES = window.DSH_DOC_PAGES || {};\nwindow.DSH_DOC_PAGES[${JSON.stringify(source.slug)}] = ${JSON.stringify({
      slug: source.slug,
      title: source.title,
      source: source.file,
      sha256: hash,
      github: `${BLOB_BASE}${source.file}`,
      toc,
      html,
    }, null, 2)};\n`
    writeFileSync(join(PAGES, `${source.slug}.js`), page, 'utf8')
    docs.push({ slug: source.slug, title: source.title, file: source.file, sha256: hash, tocCount: toc.length })
    searchDocs.push({ slug: source.slug, title: source.title, source: source.file, chunks: buildSearchChunks(html) })
  }

  // Version stamps the per-page script URLs so browsers refetch only when a source doc changes.
  const version = sha256(docs.map((d) => `${d.slug}:${d.sha256}`).join('\n')).slice(0, 10)
  const manifest = { generatedBy: 'npm run docs:pages', version, count: docs.length, docs }
  // The old bundled pages.js is gone: site.js lazy-loads docs/pages/<slug>.js on demand.
  rmSync(join(DOCS, 'pages.js'), { force: true })
  writeFileSync(join(DOCS, 'docs-manifest.js'), `/* Generated by docs-pages.mjs — do not edit. */\nwindow.DSH_DOCS_MANIFEST = ${JSON.stringify(manifest, null, 2)};\n`, 'utf8')

  // 站内搜索索引：随 docs:pages 一起生成，site.js 在首次打开搜索时才注入（不拖慢首屏）。
  const searchIndex = { generatedBy: 'npm run docs:pages', version, count: searchDocs.length, docs: searchDocs }
  const searchBody = JSON.stringify(searchIndex)
  writeFileSync(join(DOCS, 'search-index.js'), `/* Generated by docs-pages.mjs — do not edit. */\nwindow.DSH_SEARCH_INDEX = ${searchBody};\n`, 'utf8')
  const chunkCount = searchDocs.reduce((sum, doc) => sum + doc.chunks.length, 0)
  console.log(`docs:pages OK — ${manifest.count} docs, ${readdirSync(PAGES).length} page files, version ${version}`)
  console.log(`docs:search OK — ${chunkCount} chunks, index ${(searchBody.length / 1024).toFixed(1)} KB`)
}

try {
  main()
} catch (err) {
  console.error('[docs:pages] failed:', err.message)
  process.exitCode = 1
}
