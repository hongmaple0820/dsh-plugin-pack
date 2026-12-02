/** Persistent remote destinations and a non-overlapping optional backup timer owned by this plugin. */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { remoteConfiguration, remoteTransport, RemoteError, safeRemoteError, uploadVerified } from './remote.js'

const OWNED_REF = /^DSH_LOCAL_BACKUP_[A-Z]+_[0-9A-F]{32}$/
const SECRET_FIELDS = ['username', 'password', 'accessKey', 'secretKey', 'sessionToken', 'token']
const SECRET_FIELDS_BY_KIND = {
  webdav: ['username', 'password'],
  s3: ['accessKey', 'secretKey', 'sessionToken'],
  github: ['token'],
}
const REF_FIELDS = SECRET_FIELDS.map(field => `${field}Ref`)

function ownedRefsOf(value) {
  if (!value) return []
  return REF_FIELDS.map(field => value[field]).filter(ref => typeof ref === 'string' && OWNED_REF.test(ref))
}

function destinationIdentity(cfg) {
  if (!cfg) return ''
  return JSON.stringify([cfg.kind, cfg.endpoint, cfg.prefix, cfg.repo ?? '', cfg.branch ?? '', cfg.githubMode ?? '', cfg.bucket ?? ''])
}

/** Secret resolution belongs to credentials; public status never returns resolved values. */
export async function createRemoteManager({ home, data, credentials }) {
  const directory = join(home, 'local-user-data')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const filename = join(directory, 'remote.json')
  let config = null
  try { config = remoteConfiguration(JSON.parse(await readFile(filename, 'utf8'))) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  let closed = false
  let timer = null
  let operation = null
  let last = null
  let nextAt = null
  const assertOpen = () => { if (closed) throw new Error('Remote backup is stopping') }
  const schedule = () => {
    clearTimeout(timer)
    nextAt = null
    if (closed || !config?.intervalMs) return
    nextAt = Date.now() + config.intervalMs
    timer = setTimeout(() => { void run('push').catch(() => { /* Public status records scheduled failure without retaining transport secrets. */ }) }, config.intervalMs)
    timer.unref?.()
  }
  const exclusive = async (task, { reschedule = false } = {}) => {
    assertOpen()
    if (operation !== null) throw new Error('Another remote operation is running')
    operation = Promise.resolve().then(task)
    try { return await operation }
    finally { operation = null; if (reschedule) schedule() }
  }
  async function run(action, name) {
    assertOpen()
    if (config === null) throw new Error('Configure a remote destination first')
    const selected = config
    return exclusive(async () => {
      let archive = null
      if (action === 'push') {
        try {
          archive = await data.export({ components: selected.components })
          assertOpen()
        } catch (error) {
          const message = error?.message || 'Local backup export failed'
          last = { at: Date.now(), success: false, error: message }
          throw error
        }
      }
      let transport
      try {
        transport = await remoteTransport(selected, credentials)
        if (action === 'test') return await (transport.test ? transport.test() : transport.list())
        if (action === 'list') return await transport.list()
        if (action === 'download') return await transport.get(name)
        if (action === 'latest') {
          const listing = await transport.list()
          if (listing.length === 0) throw new RemoteError('No remote backups found')
          const latest = listing[0]
          const bytes = await transport.get(latest.name)
          return { name: latest.name, bytes }
        }
        if (action === 'delete') { await transport.remove(name); return { removed: name } }
        const result = await uploadVerified(transport, archive.bytes, selected.keep)
        const skippedActiveSessions = archive.skippedActiveSessions ?? 0
        last = { at: Date.now(), success: true, name: result.name, bytes: result.bytes, retentionFailed: result.retentionFailed, skippedActiveSessions }
        return { ...result, skippedActiveSessions }
      } catch (error) {
        const message = safeRemoteError(error)
        if (action === 'push') last = { at: Date.now(), success: false, error: message }
        // Protocol error messages can contain signed URLs or echoed authentication material.
        throw new Error(message, { cause: error })
      } finally { transport?.close() }
    }, { reschedule: action === 'push' })
  }
  schedule()
  return {
    status() { return { config, busy: operation !== null, last, nextAt, credentialsAvailable: credentials !== undefined } },
    save(value, secrets = {}) {
      return exclusive(async () => {
        const previous = config
        const candidate = { ...value }
        const refs = []
        const allowedSecrets = SECRET_FIELDS_BY_KIND[candidate.kind] ?? []
        try {
          for (const field of allowedSecrets) {
            const secret = secrets[field]
            if (secret === undefined || secret === '') continue
            if (credentials === undefined || typeof secret !== 'string' || secret.length > 16384) throw new Error('A writable credential provider is required')
            const ref = `DSH_LOCAL_BACKUP_${field.toUpperCase()}_${randomUUID().replaceAll('-', '').toUpperCase()}`
            await credentials.set(ref, secret)
            refs.push(ref)
            candidate[`${field}Ref`] = ref
          }
          const normalized = remoteConfiguration(candidate)
          const staging = join(directory, `.remote-${randomUUID()}.tmp`)
          try {
            await writeFile(staging, JSON.stringify(normalized, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
            await rename(staging, filename)
          } finally { await unlink(staging).catch(error => { if (error.code !== 'ENOENT') throw error }) }
          if (destinationIdentity(previous) !== destinationIdentity(normalized)) last = null
          config = normalized
          schedule()
          if (credentials !== undefined) {
            const retained = new Set(ownedRefsOf(normalized))
            const obsolete = [...new Set([...ownedRefsOf(previous), ...refs])].filter(ref => !retained.has(ref))
            if (obsolete.length > 0) await Promise.allSettled(obsolete.map(ref => credentials.unset(ref)))
          }
          return { ...this.status(), busy: false }
        } catch (error) {
          await Promise.allSettled(refs.map(ref => credentials.unset(ref)))
          throw error
        }
      })
    },
    clear() {
      return exclusive(async () => {
        const previous = config
        await unlink(filename).catch(error => { if (error.code !== 'ENOENT') throw error })
        config = null
        last = null
        schedule()
        if (credentials !== undefined && previous !== null) {
          const obsolete = ownedRefsOf(previous)
          if (obsolete.length > 0) await Promise.allSettled(obsolete.map(ref => credentials.unset(ref)))
        }
        return { ...this.status(), busy: false }
      })
    },
    run,
    async dispose() {
      closed = true
      clearTimeout(timer)
      nextAt = null
      await operation?.catch(() => { /* The request or scheduled status owns the failed operation. */ })
    },
  }
}
