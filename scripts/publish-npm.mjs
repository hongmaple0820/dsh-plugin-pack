#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const REGISTRY = 'https://registry.npmjs.org'
// Publish dsh-agent-pack FIRST because the 4 standalone-capable plugin packages depend on it.
const PACKAGES = [
  'dsh-agent-pack',
  'dsh-wxmp',
  'dsh-sidebar-layout',
  'dsh-user-data-backup',
  'dsh-aihot',
  'dsh-remote',
  'dsh-cicd',
]

function run(cmd, args, { capture = false } = {}) {
  return spawnSync(cmd, args, {
    cwd: ROOT,
    shell: process.platform === 'win32',
    stdio: capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
  })
}

console.log(`Working directory: ${ROOT}`)
console.log(`Target registry:   ${REGISTRY}\n`)

// 1. Ensure npm auth
const who = run('npm', ['whoami', '--registry', REGISTRY], { capture: true })
if (who.status !== 0) {
  console.log('Not logged in to npmjs.org. Starting interactive login...')
  const login = run('npm', ['login', '--registry', REGISTRY])
  if (login.status !== 0) process.exit(login.status || 1)
} else {
  console.log(`Logged in as: ${who.stdout.trim()}\n`)
}

// 2. Publish each package idempotently
const results = []
for (const dirName of PACKAGES) {
  const pkgDir = `./packages/${dirName}`
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', dirName, 'package.json'), 'utf8'))
  const spec = `${pkg.name}@${pkg.version}`

  const existing = run('npm', ['view', spec, 'version', '--registry', REGISTRY], { capture: true })
  if (existing.status === 0 && existing.stdout.trim() === pkg.version) {
    console.log(`[SKIP] ${spec} already published on ${REGISTRY}`)
    results.push({ spec, status: 'already-published' })
    continue
  }

  console.log(`\n==> Publishing ${spec} ...`)
  const pub = run('npm', ['publish', pkgDir, '--registry', REGISTRY, '--access', 'public'])
  if (pub.status !== 0) {
    console.error(`\n[FAILED] ${spec} publish failed (exit ${pub.status}). Fix/re-run script to resume; already published packages will be skipped.`)
    process.exit(pub.status || 1)
  }
  results.push({ spec, status: 'published' })
}

console.log('\n=== Publish Summary ===')
for (const r of results) {
  console.log(`- ${r.spec}: ${r.status}`)
}
