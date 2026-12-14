// Pure OpenSSH ~/.ssh/config parser and host-file importer for @hongmaple0820/dsh-remote.
// Converts concrete Host blocks into dsh-remote hosts.json entries without leaking secrets.

import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { HOST_ALIAS_PATTERN, loadHosts, normalizeJumpChain, normalizePort, upsertHostFile } from './hosts.js'

/** Expand a leading `~` or `~/` path against `homeDir`. */
export function expandTilde(rawPath, homeDir = homedir()) {
  const s = String(rawPath || '').trim().replace(/^['"]|['"]$/g, '')
  if (!s) return ''
  if (s === '~') return resolve(homeDir)
  if (s.startsWith('~/') || s.startsWith('~\\')) return join(homeDir, s.slice(2))
  return s
}

function isWildcardPattern(pattern) {
  return /[*?!]/.test(pattern)
}

/**
 * Parse OpenSSH config text into normalized candidate host definitions.
 * Skips wildcard / negated blocks (`Host *`, `Host *.corp`, `Host !bastion`).
 *
 * @param {string} text Raw ~/.ssh/config content
 * @param {{ homeDir?: string }} [options]
 * @returns {Array<{ alias: string, host: string, port: number, user: string, auth: 'key'|'none', privateKeyPath?: string, jump?: string[], note: string }>}
 */
export function parseSshConfig(text, { homeDir = homedir() } = {}) {
  const blocks = []
  let current = null

  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.replace(/^\s+/, '').trimEnd()
    if (!line || line.startsWith('#')) continue
    // Strip inline comments outside quotes (best effort)
    const clean = line.replace(/\s+#.*$/, '').trim()
    if (!clean) continue

    const match = /^([A-Za-z][A-Za-z0-9_-]*)(?:\s*=\s*|\s+)(.+)$/.exec(clean)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = match[2].trim()

    if (key === 'host') {
      const patterns = value.split(/\s+/).filter(Boolean)
      current = { patterns, directives: {} }
      blocks.push(current)
      continue
    }
    if (key === 'match') {
      // Stop applying subsequent directives to the previous Host block.
      current = null
      continue
    }
    if (!current) continue

    if (key === 'identityfile') {
      if (!current.directives.identityfile) current.directives.identityfile = []
      current.directives.identityfile.push(expandTilde(value, homeDir))
    } else if (!(key in current.directives)) {
      // OpenSSH semantics: first obtained value for each parameter wins.
      current.directives[key] = value.replace(/^['"]|['"]$/g, '')
    }
  }

  const seen = new Set()
  const entries = []

  for (const block of blocks) {
    const concreteAliases = block.patterns.filter((p) => !isWildcardPattern(p) && HOST_ALIAS_PATTERN.test(p))
    if (concreteAliases.length === 0) continue

    const d = block.directives
    for (const alias of concreteAliases) {
      if (seen.has(alias)) continue
      const host = (d.hostname || alias).trim()
      if (!host || isWildcardPattern(host)) continue

      let port = 22
      if (d.port) {
        try {
          port = normalizePort(d.port, alias, 22)
        } catch {
          port = 22
        }
      }

      const user = (d.user || 'root').trim()
      const identityFiles = Array.isArray(d.identityfile) ? d.identityfile.filter(Boolean) : []
      const existingKey = identityFiles.find((p) => existsSync(p)) || identityFiles[0] || ''

      let jump = []
      if (d.proxyjump && d.proxyjump.toLowerCase() !== 'none') {
        const hops = d.proxyjump
          .split(',')
          .map((h) => h.trim().replace(/^[^@]+@/, '').replace(/:\d+$/, ''))
          .filter((h) => HOST_ALIAS_PATTERN.test(h) && h !== alias)
        try {
          jump = normalizeJumpChain(hops, alias)
        } catch {
          jump = []
        }
      }

      const entry = {
        alias,
        host,
        port,
        user,
        protocol: 'ssh',
        auth: existingKey ? 'key' : 'none',
        ...(existingKey ? { privateKeyPath: existingKey } : {}),
        ...(jump.length > 0 ? { jump } : {}),
        note: 'imported from ssh config',
      }
      seen.add(alias)
      entries.push(entry)
    }
  }

  return entries
}

/**
 * Read `~/.ssh/config` (or a custom path) and import entries into `hostsFilePath`.
 */
export function importSshConfigFile({
  sshConfigPath,
  hostsFilePath,
  overwrite = false,
  dryRun = false,
  homeDir = homedir(),
  env = process.env,
} = {}) {
  const sourcePath = sshConfigPath ? expandTilde(sshConfigPath, homeDir) : join(homeDir, '.ssh', 'config')
  if (!existsSync(sourcePath)) {
    throw new Error(`未找到 SSH 配置文件：${sourcePath}`)
  }
  const raw = readFileSync(sourcePath, 'utf8')
  const candidates = parseSshConfig(raw, { homeDir })
  const current = loadHosts({ env, packageHostsPath: hostsFilePath })
  const existingMap = current.hosts || {}

  const imported = []
  const skipped = []

  for (const entry of candidates) {
    const exists = Object.prototype.hasOwnProperty.call(existingMap, entry.alias)
    if (exists && !overwrite) {
      skipped.push({ alias: entry.alias, reason: 'already-exists' })
      continue
    }
    if (!dryRun) {
      upsertHostFile(hostsFilePath, entry)
    }
    imported.push({
      alias: entry.alias,
      host: entry.host,
      port: entry.port,
      user: entry.user,
      auth: entry.auth,
      updated: exists,
    })
  }

  return {
    sourcePath,
    hostsPath: hostsFilePath,
    dryRun: Boolean(dryRun),
    totalFound: candidates.length,
    importedCount: imported.length,
    skippedCount: skipped.length,
    imported,
    skipped,
  }
}
