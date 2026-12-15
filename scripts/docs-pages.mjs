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
  if (safe !== null) return safe
  const target = resolveRepoPath(sourceFile, href)
  if (!target || target.startsWith('..')) return '#'
  if (/\.md$/i.test(target)) {
    const slug = slugByPath.get(target)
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
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
    images.push(`<img src="${esc(rewriteImage(src, sourceFile))}" alt="${esc(alt)}" />`)
    return `\u0000I${images.length - 1}\u0000`
  })
  const links = []
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    links.push(`<a href="${esc(rewriteLink(href, sourceFile))}">${esc(label)}</a>`)
    return `\u0000L${links.length - 1}\u0000`
  })
  let out = esc(text)
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>')
  out = out.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, '<a href="$1">$1</a>')
  for (let i = 0; i < links.length; i += 1) {
    links[i] = links[i].replace(/\u0000C(\d+)\u0000/g, (_, n) => codes[Number(n)])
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

function main() {
  const manifest = { generatedBy: 'npm run docs:pages', count: SOURCES.length, docs: [] }
  if (existsSync(PAGES)) {
    for (const name of readdirSync(PAGES)) {
      if (name.endsWith('.js')) rmSync(join(PAGES, name))
    }
  }
  mkdirSync(PAGES, { recursive: true })
  const aggregated = ['/* Generated by docs-pages.mjs — do not edit. */', 'window.DSH_DOC_PAGES = window.DSH_DOC_PAGES || {};']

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
    aggregated.push(`window.DSH_DOC_PAGES[${JSON.stringify(source.slug)}] = ${JSON.stringify({
      slug: source.slug, title: source.title, source: source.file, sha256: hash,
      github: `${BLOB_BASE}${source.file}`, toc, html,
    })};`)
    manifest.docs.push({ slug: source.slug, title: source.title, file: source.file, sha256: hash, tocCount: toc.length })
  }

  writeFileSync(join(DOCS, 'pages.js'), `${aggregated.join('\n')}\n`, 'utf8')
  writeFileSync(join(DOCS, 'docs-manifest.js'), `/* Generated by docs-pages.mjs — do not edit. */\nwindow.DSH_DOCS_MANIFEST = ${JSON.stringify(manifest, null, 2)};\n`, 'utf8')
  console.log(`docs:pages OK — ${manifest.count} docs, ${readdirSync(PAGES).length} page files`)
}

try {
  main()
} catch (err) {
  console.error('[docs:pages] failed:', err.message)
  process.exitCode = 1
}
