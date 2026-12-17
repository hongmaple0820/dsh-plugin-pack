/** Real WebDAV and local GitHub API transfers exercise remote retention, lifecycle, and restoration. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import webdav from 'webdav-server'
import { createDataManager } from '../src/service.js'
import { createRemoteManager } from '../src/remote-manager.js'
import { remoteConfiguration, remoteTransport, safeRemoteError, RemoteError, REMOTE_NAME } from '../src/remote.js'
import { registerBackupTools } from '../src/host.js'
import { readArchive } from '../src/archive.js'

function memoryCredentials() {
  const store = new Map()
  return {
    store,
    async resolve(ref) { return store.has(ref) ? { value: store.get(ref) } : undefined },
    async set(ref, value) { store.set(ref, value) },
    async unset(ref) { store.delete(ref) },
  }
}

async function fixture(t) {
  await mkdir('.debug/tests', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.debug/tests/remote-'))
  const dir = join(home, 'profiles', 'web')
  const remoteDirectory = join(home, 'remote')
  await mkdir(dir, { recursive: true })
  await mkdir(remoteDirectory)
  const server = new webdav.v2.WebDAVServer({ port: 0, hostname: '127.0.0.1' })
  await new Promise((resolve, reject) => server.setFileSystem('/', new webdav.v2.PhysicalFileSystem(remoteDirectory), success => success ? resolve() : reject(new Error('WebDAV filesystem unavailable'))))
  let rejectDeletes = false
  server.beforeRequest((ctx, next) => {
    if (rejectDeletes && ctx.request.method === 'DELETE') { ctx.setCode(403); ctx.exit(); return }
    next()
  })
  const http = createServer((req, res) => server.executeRequest(req, res))
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
  t.after(async () => { http.closeAllConnections?.(); await new Promise(resolve => http.close(resolve)); await rm(home, { recursive: true, force: true }) })
  const data = await createDataManager({ profile: { home, dir, name: 'web' }, sessionFormatVersion: 4,
    isSessionActive: () => false, isSessionRetained: () => false })
  const credentials = memoryCredentials()
  const manager = await createRemoteManager({ home, data, credentials })
  t.after(async () => { await manager.dispose(); data.dispose() })
  const config = { kind: 'webdav', endpoint: `http://127.0.0.1:${http.address().port}`, prefix: 'backups', keep: 1, components: ['profile'] }
  return { manager, data, credentials, config, home, dir, remoteDirectory, denyDeletes: () => { rejectDeletes = true } }
}

async function githubFixture(t, { pushAllowed = true, expectedToken = 'ghp_test_secret_token' } = {}) {
  await mkdir('.debug/tests', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.debug/tests/github-'))
  const dir = join(home, 'profiles', 'web')
  await mkdir(dir, { recursive: true })
  const files = new Map()
  const shaOf = buf => createHash('sha1').update(buf).digest('hex')
  const server = createServer(async (req, res) => {
    const auth = req.headers.authorization
    if (auth !== `Bearer ${expectedToken}`) {
      res.writeHead(401, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ message: 'Bad credentials' }))
      return
    }
    const url = new URL(req.url, 'http://127.0.0.1')
    const pathname = url.pathname
    if (req.method === 'GET' && pathname === '/repos/octo/dsh-backups') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ full_name: 'octo/dsh-backups', private: true, permissions: { push: pushAllowed, pull: true } }))
      return
    }
    if (req.method === 'GET' && pathname === '/repos/octo/dsh-backups/branches/main') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ name: 'main' }))
      return
    }
    const prefixMatch = /^\/repos\/octo\/dsh-backups\/contents\/(.+)$/.exec(pathname)
    if (prefixMatch) {
      const target = decodeURIComponent(prefixMatch[1])
      if (req.method === 'GET') {
        if (files.has(target)) {
          const entry = files.get(target)
          if (req.headers.accept === 'application/vnd.github.raw+json') {
            res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(entry.bytes.length) })
            res.end(entry.bytes)
          } else {
            res.writeHead(200, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ type: 'file', name: target.split('/').pop(), path: target, sha: entry.sha, size: entry.bytes.length }))
          }
          return
        }
        const dirPrefix = target + '/'
        const children = []
        for (const [path, entry] of files) {
          if (path.startsWith(dirPrefix) && !path.slice(dirPrefix.length).includes('/')) {
            children.push({ type: 'file', name: path.slice(dirPrefix.length), path, sha: entry.sha, size: entry.bytes.length })
          }
        }
        if (children.length === 0) {
          res.writeHead(404, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ message: 'Not Found' }))
          return
        }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(children))
        return
      }
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (req.method === 'PUT') {
        if (files.has(target)) {
          res.writeHead(422, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ message: 'Invalid request: sha was not supplied' }))
          return
        }
        const bytes = Buffer.from(body.content, 'base64')
        const sha = shaOf(bytes)
        files.set(target, { bytes, sha })
        res.writeHead(201, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ content: { path: target, sha, size: bytes.length } }))
        return
      }
      if (req.method === 'DELETE') {
        const existing = files.get(target)
        if (!existing || existing.sha !== body.sha) {
          res.writeHead(409, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ message: 'Conflict' }))
          return
        }
        files.delete(target)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ commit: { sha: 'deleted' } }))
        return
      }
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ message: 'Not Found' }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => { server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); await rm(home, { recursive: true, force: true }) })
  const data = await createDataManager({ profile: { home, dir, name: 'web' }, sessionFormatVersion: 4,
    isSessionActive: () => false, isSessionRetained: () => false })
  const credentials = memoryCredentials()
  const manager = await createRemoteManager({ home, data, credentials })
  t.after(async () => { await manager.dispose(); data.dispose() })
  const config = { kind: 'github', endpoint: `http://127.0.0.1:${server.address().port}`, repo: 'octo/dsh-backups', branch: 'main', prefix: 'backups', keep: 1, components: ['profile'] }
  return { manager, data, credentials, config, dir, files, expectedToken }
}

test('remote configuration rejects exposed credentials, unsafe paths, invalid GitHub fields and implicit credential backups', () => {
  const config = { kind: 'webdav', endpoint: 'https://example.com/dav' }
  assert.equal(remoteConfiguration(config).intervalMs, 0)
  assert.throws(() => remoteConfiguration({ ...config, endpoint: 'https://user:secret@example.com/dav' }), /credentials/)
  assert.throws(() => remoteConfiguration({ ...config, endpoint: 'http://example.com' }), /HTTPS/)
  assert.throws(() => remoteConfiguration({ ...config, prefix: '../elsewhere' }), /path|traversal/i)
  assert.throws(() => remoteConfiguration({ ...config, components: ['credentials'] }), /inactive sessions only/)
  assert.throws(() => remoteConfiguration({ ...config, intervalMs: 10 }), /interval/)
  assert.throws(() => remoteConfiguration({ ...config, kind: 's3', bucket: 'backups' }), /credential references/)

  const gh = remoteConfiguration({ kind: 'github', repo: 'octo/dsh-backups.git', tokenRef: 'DSH_TOKEN' })
  assert.equal(gh.endpoint, 'https://api.github.com/')
  assert.equal(gh.repo, 'octo/dsh-backups')
  assert.equal(gh.branch, 'main')
  assert.equal(gh.prefix, 'dsh-backups')
  assert.throws(() => remoteConfiguration({ kind: 'github', repo: 'invalid-repo', tokenRef: 'DSH_TOKEN' }), /GitHub repository/)
  assert.throws(() => remoteConfiguration({ kind: 'github', repo: 'octo/repo', branch: '../bad', tokenRef: 'DSH_TOKEN' }), /GitHub branch/)
  assert.throws(() => remoteConfiguration({ kind: 'github', repo: 'octo/repo' }), /personal access token/)
})

test('safeRemoteError classifies statuses without leaking raw secrets', () => {
  assert.match(safeRemoteError({ status: 401, message: 'secret_token_leaked' }), /401/)
  assert.equal(safeRemoteError({ status: 401, message: 'secret_token_leaked' }).includes('secret_token_leaked'), false)
  assert.match(safeRemoteError({ status: 403 }), /403/)
  assert.match(safeRemoteError({ status: 404 }), /404/)
  assert.match(safeRemoteError({ status: 429 }), /429/)
  assert.match(safeRemoteError({ name: 'TimeoutError' }), /timed out/)
  assert.match(safeRemoteError(new RemoteError('Custom safe note')), /Custom safe note/)
})

test('verified WebDAV backups test cleanly on empty prefix, retain newest archive, and restore through one-use plan', async t => {
  const { manager, data, config, dir, remoteDirectory } = await fixture(t)
  await writeFile(join(dir, 'package.json'), '{"name":"first"}')
  await manager.save(config)
  assert.deepEqual(await manager.run('test'), [])
  const first = await manager.run('push')
  assert.match(first.name, REMOTE_NAME)
  await writeFile(join(remoteDirectory, 'backups', 'unrelated.txt'), 'preserve')
  await writeFile(join(dir, 'package.json'), '{"name":"second"}')
  const second = await manager.run('push')
  assert.deepEqual(second.removed, [first.name])
  assert.deepEqual(await manager.run('list'), [{ name: second.name, bytes: second.bytes }])
  assert.equal(await readFile(join(remoteDirectory, 'backups', 'unrelated.txt'), 'utf8'), 'preserve')
  const bytes = await manager.run('download', second.name)
  assert.equal((await readArchive(bytes)).files.length, 1)
  await writeFile(join(dir, 'package.json'), '{"name":"third"}')
  const preview = await data.preview(bytes, { components: ['profile'] })
  assert.equal((await data.apply(preview.planId)).complete, true)
  assert.equal(JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')).name, 'second')
  await assert.rejects(data.apply(preview.planId), /expired/)
  await manager.run('delete', second.name)
  assert.deepEqual(await readdir(join(remoteDirectory, 'backups')), ['unrelated.txt'])
})

test('GitHub cloud sync verifies uploads, prunes old backups, restores, and cleans up credentials on rotate/clear', async t => {
  const { manager, data, credentials, config, dir, files, expectedToken } = await githubFixture(t)
  await writeFile(join(dir, 'package.json'), '{"name":"gh-first"}')
  await manager.save(config, { token: expectedToken })
  assert.equal(credentials.store.size, 1)
  const firstRef = manager.status().config.tokenRef
  assert.deepEqual(await manager.run('test'), [])
  const first = await manager.run('push')
  assert.match(first.name, REMOTE_NAME)
  files.set('backups/README.md', { bytes: Buffer.from('keep me'), sha: 'keep-sha' })
  await writeFile(join(dir, 'package.json'), '{"name":"gh-second"}')
  const second = await manager.run('push')
  assert.deepEqual(second.removed, [first.name])
  assert.deepEqual(await manager.run('list'), [{ name: second.name, bytes: second.bytes }])
  assert.equal(files.has('backups/README.md'), true)
  const downloaded = await manager.run('download', second.name)
  await writeFile(join(dir, 'package.json'), '{"name":"gh-third"}')
  const preview = await data.preview(downloaded, { components: ['profile'] })
  assert.equal((await data.apply(preview.planId)).complete, true)
  assert.equal(JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')).name, 'gh-second')
  await manager.run('delete', second.name)
  assert.deepEqual(await manager.run('list'), [])

  // Rotating token cleans up previous plugin-owned credential reference.
  await manager.save(manager.status().config, { token: expectedToken })
  assert.equal(credentials.store.size, 1)
  assert.notEqual(manager.status().config.tokenRef, firstRef)

  // Clearing destination removes config and plugin-owned credential reference.
  const cleared = await manager.clear()
  assert.equal(cleared.config, null)
  assert.equal(credentials.store.size, 0)
})

test('GitHub test rejects read-only tokens with a clear diagnostic error', async t => {
  const { manager, config, expectedToken } = await githubFixture(t, { pushAllowed: false })
  await manager.save(config, { token: expectedToken })
  await assert.rejects(manager.run('test'), /lacks write permission/)
})

test('GitHub Releases mode bootstraps empty repo, streams binary assets, prunes old assets, supports latest pull, and rejects spoofed upload_url', async t => {
  await mkdir('.debug/tests', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.debug/tests/gh-rel-'))
  const dir = join(home, 'profiles', 'web')
  await mkdir(dir, { recursive: true })
  let hasInitialCommit = false
  let spoofUploadHost = false
  let release = null
  let nextAssetId = 100
  const assets = new Map()
  const expectedToken = 'github_pat_releases_secret'
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${server.address().port}`)
    const pathname = url.pathname
    const cdnMatch = /^\/cdn\/asset\/(\d+)$/.exec(pathname)
    if (cdnMatch && req.method === 'GET') {
      assert.equal(req.headers.authorization, undefined, 'Redirected asset download must not forward Authorization header')
      const asset = assets.get(Number(cdnMatch[1]))
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(asset.bytes.length) })
      res.end(asset.bytes)
      return
    }
    if (req.headers.authorization !== `Bearer ${expectedToken}`) {
      res.writeHead(401, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ message: 'Bad credentials' }))
      return
    }
    if (req.method === 'GET' && pathname === '/repos/octo/vault') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ full_name: 'octo/vault', default_branch: 'main', private: true, permissions: { push: true } }))
      return
    }
    if (req.method === 'GET' && pathname === '/repos/octo/vault/branches/main') {
      res.writeHead(hasInitialCommit ? 200 : 404, { 'content-type': 'application/json' })
      res.end(JSON.stringify(hasInitialCommit ? { name: 'main' } : { message: 'Not Found' }))
      return
    }
    if (req.method === 'PUT' && pathname === '/repos/octo/vault/contents/.dsh-backup-keep') {
      hasInitialCommit = true
      res.writeHead(201, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ content: { path: '.dsh-backup-keep' } }))
      return
    }
    if (req.method === 'GET' && pathname === '/repos/octo/vault/releases/tags/dsh-backups') {
      if (!release) {
        res.writeHead(404, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ message: 'Not Found' }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        ...release,
        upload_url: spoofUploadHost
          ? 'https://evil.example.com/upload{?name,label}'
          : `http://127.0.0.1:${server.address().port}/uploads/releases/1/assets{?name,label}`,
        assets: [...assets.values()].map(a => ({ id: a.id, name: a.name, size: a.bytes.length })),
      }))
      return
    }
    if (req.method === 'POST' && pathname === '/repos/octo/vault/releases') {
      if (!hasInitialCommit) {
        res.writeHead(422, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ message: 'Repository is empty' }))
        return
      }
      release = { id: 1, tag_name: 'dsh-backups' }
      res.writeHead(201, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        ...release,
        upload_url: `http://127.0.0.1:${server.address().port}/uploads/releases/1/assets{?name,label}`,
        assets: [],
      }))
      return
    }
    if (req.method === 'POST' && pathname === '/uploads/releases/1/assets') {
      const name = url.searchParams.get('name')
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const bytes = Buffer.concat(chunks)
      const id = ++nextAssetId
      assets.set(id, { id, name, bytes })
      res.writeHead(201, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ id, name, size: bytes.length }))
      return
    }
    const assetMatch = /^\/repos\/octo\/vault\/releases\/assets\/(\d+)$/.exec(pathname)
    if (assetMatch) {
      const id = Number(assetMatch[1])
      const asset = assets.get(id)
      if (!asset) {
        res.writeHead(404, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ message: 'Not Found' }))
        return
      }
      if (req.method === 'GET') {
        res.writeHead(302, { location: `/cdn/asset/${id}` })
        res.end()
        return
      }
      if (req.method === 'DELETE') {
        assets.delete(id)
        res.writeHead(204)
        res.end()
        return
      }
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ message: 'Not Found' }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => { server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); await rm(home, { recursive: true, force: true }) })
  const data = await createDataManager({ profile: { home, dir, name: 'web' }, sessionFormatVersion: 4,
    isSessionActive: () => false, isSessionRetained: () => false })
  const credentials = memoryCredentials()
  const manager = await createRemoteManager({ home, data, credentials })
  t.after(async () => { await manager.dispose(); data.dispose() })

  await writeFile(join(dir, 'package.json'), '{"name":"rel-v1"}')
  await manager.save({
    kind: 'github',
    githubMode: 'releases',
    endpoint: `http://127.0.0.1:${server.address().port}`,
    repo: 'octo/vault',
    branch: 'main',
    prefix: 'dsh-backups',
    keep: 1,
    components: ['profile'],
  }, { token: expectedToken })

  // Test succeeds even on completely empty repository before first push.
  assert.deepEqual(await manager.run('test'), [])
  const first = await manager.run('push')
  assert.equal(hasInitialCommit, true)
  assert.match(first.name, REMOTE_NAME)
  assert.equal(assets.size, 1)

  // Second push prunes first asset cleanly.
  await writeFile(join(dir, 'package.json'), '{"name":"rel-v2"}')
  const second = await manager.run('push')
  assert.deepEqual(second.removed, [first.name])
  assert.equal(assets.size, 1)

  // Latest pull downloads newest archive in one operation.
  const latest = await manager.run('latest')
  assert.equal(latest.name, second.name)
  assert.equal((await readArchive(latest.bytes)).files.length, 1)

  // Optional AI Host tools execute safely without exposing secrets.
  const registered = []
  const disposeTools = registerBackupTools({ register: def => { registered.push(def); return () => {} } }, data, manager)
  assert.deepEqual(registered.map(item => item.name), ['backup_status', 'backup_recoveries', 'backup_remote_test', 'backup_sync_now'])
  const statusResult = await registered[0].execute()
  assert.equal(statusResult.remote.kind, 'github')
  assert.equal(statusResult.remote.githubMode, 'releases')
  assert.equal(JSON.stringify(statusResult).includes(expectedToken), false)
  const recoveriesResult = await registered[1].execute()
  assert.equal(recoveriesResult.count, 0)
  const testResult = await registered[2].execute()
  assert.equal(testResult.reachable, true)
  assert.equal(JSON.stringify(testResult).includes(expectedToken), false)
  const syncResult = await registered[3].execute()
  assert.match(syncResult.name, REMOTE_NAME)
  disposeTools()

  // Untrusted upload_url host is rejected before sending token.
  spoofUploadHost = true
  await assert.rejects(manager.run('push'), /untrusted/)
})

test('remote manager ignores irrelevant cross-kind secrets and does not starve scheduled nextAt on read-only operations', async t => {
  const { manager, credentials, config } = await fixture(t)
  const saved = await manager.save({ ...config, intervalMs: 600000 }, { token: 'unused-github-token', accessKey: 'unused-s3-key' })
  assert.equal(credentials.store.size, 0)
  assert.ok(typeof saved.nextAt === 'number' && saved.nextAt > Date.now())
  const originalNextAt = saved.nextAt
  await new Promise(r => setTimeout(r, 20))
  await manager.run('list')
  assert.equal(manager.status().nextAt, originalNextAt)
})

test('a verified upload stays successful when WebDAV denies retention deletes', async t => {
  const { manager, config, dir, denyDeletes } = await fixture(t)
  await writeFile(join(dir, 'package.json'), '{"name":"first"}')
  await manager.save(config)
  const first = await manager.run('push')
  denyDeletes()
  await writeFile(join(dir, 'package.json'), '{"name":"second"}')
  const second = await manager.run('push')
  assert.equal(second.retentionFailed, true)
  assert.deepEqual(second.removed, [])
  assert.deepEqual(new Set((await manager.run('list')).map(item => item.name)), new Set([first.name, second.name]))
  assert.equal((await readArchive(await manager.run('download', second.name))).files.length, 1)
  await assert.rejects(manager.run('delete', first.name), /Remote operation failed/)
  assert.equal(manager.status().last.success, true)
  assert.equal(manager.status().last.retentionFailed, true)
  assert.equal(manager.status().last.name, second.name)
})

test('remote operations reject overlap and configuration persists without a theme dependency', async t => {
  const { manager, data, config, home, dir } = await fixture(t)
  await writeFile(join(dir, 'package.json'), '{"name":"profile"}')
  await manager.save(config)
  const push = manager.run('push')
  await assert.rejects(manager.run('list'), /Another remote operation/)
  await assert.rejects(manager.save(config), /Another remote operation/)
  await push
  await manager.dispose()
  await assert.rejects(manager.run('push'), /stopping/)
  const restored = await createRemoteManager({ home, data })
  t.after(() => restored.dispose())
  assert.equal(restored.status().config.endpoint, config.endpoint + '/')
  assert.equal((await restored.run('list')).length, 1)
  const transport = await remoteTransport(remoteConfiguration(config))
  try { await assert.rejects(transport.get('../escape.zip'), /Invalid backup name/) }
  finally { transport.close() }
})
