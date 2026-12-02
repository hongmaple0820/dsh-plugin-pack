/** Maintained protocol clients transport bounded, uniquely named archives; retention follows read-back verification. */
import { createHash, randomUUID } from 'node:crypto'
import { createClient } from 'webdav'
import { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { DEFAULT_LIMITS } from './archive.js'
import { archivePath } from './paths.js'

export const REMOTE_NAME = /^dsh-user-data-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z-[0-9a-f-]{36}\.zip$/
export const GITHUB_DEFAULT_ENDPOINT = 'https://api.github.com'
const GITHUB_REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/
const GITHUB_BRANCH_BAD = /(?:[\u0000-\u0020\u007f~^:?*[\\]|\.\.|@\{|\/\/|\/$|^\/|\.$|^\.|\.lock$)/

export class RemoteError extends Error {
  constructor(safeMessage, options) {
    super(safeMessage, options)
    this.name = 'RemoteError'
    this.safeMessage = safeMessage
    if (options?.status !== undefined) this.status = options.status
  }
}

const text = (value, name, maximum = 500) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > maximum || /[\u0000-\u001f]/.test(value)) throw new Error(`Invalid ${name}`)
  return value
}
const encodePath = value => value.split('/').map(encodeURIComponent).join('/')

/** Map transport or protocol failures to safe client-facing diagnostics without leaking credentials or URLs. */
export function safeRemoteError(error) {
  if (error instanceof RemoteError && error.safeMessage) return `Remote operation failed: ${error.safeMessage}`
  const status = error?.status ?? error?.statusCode ?? error?.$metadata?.httpStatusCode ?? error?.response?.status
  if (status === 401) return 'Remote operation failed: authentication failed (401). Check your saved credentials or token.'
  if (status === 403) return 'Remote operation failed: access denied (403). Check destination or repository permissions.'
  if (status === 404) return 'Remote operation failed: destination, repository, branch, or backup file was not found (404).'
  if (status === 409 || status === 412 || status === 422) return 'Remote operation failed: remote conflict or validation error. Check branch and path settings.'
  if (status === 429) return 'Remote operation failed: rate limit exceeded (429). Try again later.'
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || error?.code === 'ECONNABORTED') return 'Remote operation failed: request timed out.'
  if (['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'EAI_AGAIN', 'ERR_TLS_CERT_ALTNAME_INVALID', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'].includes(error?.code)) {
    return 'Remote operation failed: could not connect to the remote endpoint.'
  }
  return 'Remote operation failed; check destination access and credential references.'
}

/** Configuration contains references only; secret values stay in the credential provider. */
export function remoteConfiguration(value) {
  if (value === null || typeof value !== 'object' || !['webdav', 's3', 'github'].includes(value.kind)) throw new Error('Invalid remote type')
  const rawEndpoint = value.kind === 'github' && (value.endpoint === undefined || value.endpoint === '') ? GITHUB_DEFAULT_ENDPOINT : value.endpoint
  const endpoint = new URL(text(rawEndpoint, 'remote endpoint'))
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash || !['https:', 'http:'].includes(endpoint.protocol)) throw new Error('Remote endpoint must not contain credentials, query or fragment')
  if (endpoint.protocol === 'http:' && !['127.0.0.1', '[::1]', 'localhost'].includes(endpoint.hostname)) throw new Error('Remote endpoint requires HTTPS')
  const prefix = value.prefix === undefined || value.prefix === '' ? 'dsh-backups' : text(value.prefix, 'remote directory', 200)
  archivePath(`profile/${prefix}/probe`)
  const keep = value.keep ?? 20
  const intervalMs = value.intervalMs ?? 0
  if (!Number.isInteger(keep) || keep < 1 || keep > 1000) throw new Error('Retention must be between 1 and 1000')
  if (!Number.isSafeInteger(intervalMs) || (intervalMs !== 0 && (intervalMs < 60000 || intervalMs > 30 * 86400000))) throw new Error('Automatic backup interval must be zero or between one minute and thirty days')
  const components = value.components ?? ['profile', 'settings']
  if (!Array.isArray(components) || components.length === 0 || new Set(components).size !== components.length || components.some(component => !['profile', 'settings', 'sessions'].includes(component))) throw new Error('Automatic backups support profile, settings and inactive sessions only')
  const config = { kind: value.kind, endpoint: endpoint.href, prefix, keep, intervalMs, components }
  const refFields = value.kind === 'webdav' ? ['usernameRef', 'passwordRef']
    : value.kind === 's3' ? ['accessKeyRef', 'secretKeyRef', 'sessionTokenRef']
      : ['tokenRef']
  for (const field of refFields) {
    if (value[field] !== undefined && value[field] !== '') {
      if (typeof value[field] !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,199}$/.test(value[field])) throw new Error('Invalid credential reference')
      config[field] = value[field]
    }
  }
  if (value.kind === 's3') {
    config.bucket = text(value.bucket, 'S3 bucket', 63)
    if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(config.bucket)) throw new Error('Invalid S3 bucket')
    config.region = text(value.region ?? 'us-east-1', 'S3 region', 100)
    config.forcePathStyle = value.forcePathStyle === true
    if (!config.accessKeyRef || !config.secretKeyRef) throw new Error('S3 requires access and secret credential references')
  }
  if (value.kind === 'github') {
    const repo = text(value.repo, 'GitHub repository', 140).trim().replace(/\.git$/i, '')
    if (!GITHUB_REPO.test(repo) || repo.endsWith('/.') || repo.endsWith('/..')) throw new Error('Invalid GitHub repository (expected owner/repo)')
    config.repo = repo
    const branch = value.branch === undefined || value.branch === '' ? 'main' : text(value.branch, 'GitHub branch', 200).trim()
    if (branch.length === 0 || GITHUB_BRANCH_BAD.test(branch)) throw new Error('Invalid GitHub branch')
    config.branch = branch
    const githubMode = value.githubMode === undefined || value.githubMode === '' ? 'contents' : value.githubMode
    if (!['contents', 'releases'].includes(githubMode)) throw new Error('Invalid GitHub sync mode')
    config.githubMode = githubMode
    if (githubMode === 'releases' && GITHUB_BRANCH_BAD.test(config.prefix)) throw new Error('Invalid GitHub release tag name')
    if (!config.tokenRef) throw new Error('GitHub requires a personal access token credential reference')
  }
  return config
}

function trustedUploadUrl(template, endpointHref, releaseId, expectedRepo) {
  if (typeof template !== 'string' || template.length === 0) throw new RemoteError('GitHub release upload endpoint is missing')
  const cleaned = template.replace(/\{[^}]*\}/g, '')
  const upload = new URL(cleaned)
  const api = new URL(endpointHref)
  if (upload.username || upload.password || upload.search || upload.hash || upload.protocol !== api.protocol) {
    throw new RemoteError('GitHub release upload endpoint is untrusted')
  }
  const sameOrigin = upload.origin === api.origin
  const githubCloudUploads = api.origin === 'https://api.github.com' && upload.origin === 'https://uploads.github.com'
  if (!sameOrigin && !githubCloudUploads) {
    throw new RemoteError('GitHub release upload endpoint is untrusted')
  }
  const idSegment = encodeURIComponent(String(releaseId))
  const expectedSuffix = `/releases/${idSegment}/assets`
  if (!upload.pathname.endsWith(expectedSuffix)) {
    throw new RemoteError('GitHub release upload endpoint is untrusted')
  }
  if (githubCloudUploads) {
    const [owner, repo] = expectedRepo.split('/')
    const exactPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${expectedSuffix}`
    if (upload.pathname !== exactPath) throw new RemoteError('GitHub release upload endpoint is untrusted')
  }
  return upload
}

async function boundedBody(body) {
  const parts = []
  let size = 0
  for await (const part of body) {
    size += part.length
    if (size > DEFAULT_LIMITS.archiveBytes) throw new RemoteError('Remote archive exceeds the size limit')
    parts.push(Buffer.from(part))
  }
  return Buffer.concat(parts)
}

/** Resolves credentials for this operation and releases network resources on every path. */
export async function remoteTransport(config, credentials) {
  const resolve = async ref => {
    if (ref === undefined) return undefined
    const resolved = await credentials?.resolve(ref)
    if (resolved === undefined) throw new RemoteError('A configured remote credential is unavailable')
    return resolved.value
  }
  const key = name => {
    if (!REMOTE_NAME.test(name)) throw new RemoteError('Invalid backup name')
    return `${config.prefix}/${name}`
  }
  if (config.kind === 'webdav') {
    const client = createClient(config.endpoint, { username: await resolve(config.usernameRef), password: await resolve(config.passwordRef) })
    const request = { timeout: 30000 }
    const list = async () => {
      let entries
      try {
        entries = await client.getDirectoryContents(config.prefix, request)
      } catch (error) {
        const status = error?.status ?? error?.response?.status
        if (status === 404) {
          // Verify the server and credentials are reachable even when the backup directory has not been created yet.
          await client.getDirectoryContents('/', request)
          return []
        }
        throw error
      }
      if (entries.length > 10000) throw new RemoteError('Remote listing exceeds the limit')
      return entries.filter(item => item.type === 'file' && REMOTE_NAME.test(item.basename)).map(item => ({ name: item.basename, bytes: item.size })).sort((a, b) => b.name.localeCompare(a.name))
    }
    return {
      list,
      test: list,
      async put(name, bytes) {
        await client.createDirectory(config.prefix, { ...request, recursive: true })
        await client.putFileContents(key(name), Buffer.from(bytes), { ...request, overwrite: false })
      },
      async get(name) { return boundedBody(client.createReadStream(key(name), request)) },
      async remove(name) { await client.deleteFile(key(name), request) },
      close() {},
    }
  }
  if (config.kind === 'github') {
    const token = await resolve(config.tokenRef)
    const base = config.endpoint.replace(/\/+$/, '')
    const [owner, repo] = config.repo.split('/')
    const repoBase = `${base}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
    const branchParam = encodeURIComponent(config.branch)
    const githubFetch = async (path, { method = 'GET', accept = 'application/vnd.github+json', body, rawBody, contentType, timeoutMs = 30000, absoluteUrl, redirect = 'error' } = {}) => {
      const headers = {
        accept,
        authorization: `Bearer ${token}`,
        'user-agent': 'dsh-user-data-backup',
        'x-github-api-version': '2022-11-28',
      }
      let payload
      if (rawBody !== undefined) {
        headers['content-type'] = contentType ?? 'application/octet-stream'
        payload = rawBody
      } else if (body !== undefined) {
        headers['content-type'] = 'application/json; charset=utf-8'
        payload = JSON.stringify(body)
      }
      return fetch(absoluteUrl ?? `${repoBase}${path}`, {
        method,
        headers,
        redirect,
        ...(payload === undefined ? {} : { body: payload }),
        signal: AbortSignal.timeout(timeoutMs),
      })
    }
    const assertOk = (response, context) => {
      if (response.ok) return
      const error = new Error(context)
      error.status = response.status
      throw error
    }
    const inspectRepo = async () => {
      const repoRes = await githubFetch('')
      assertOk(repoRes, 'GitHub repository check failed')
      const repoInfo = await repoRes.json()
      if (repoInfo?.permissions && repoInfo.permissions.push === false) {
        throw new RemoteError('GitHub token lacks write permission to this repository')
      }
      return repoInfo
    }
    const ensureBranch = async ({ requireCommit = false } = {}) => {
      const check = await githubFetch(`/branches/${branchParam}`)
      if (check.ok) return
      if (check.status !== 404) assertOk(check, 'GitHub branch check failed')
      const repoInfo = await inspectRepo()
      const defaultBranch = repoInfo?.default_branch
      if (typeof defaultBranch === 'string' && defaultBranch.length > 0 && defaultBranch !== config.branch) {
        const refRes = await githubFetch(`/git/ref/heads/${encodeURIComponent(defaultBranch)}`)
        if (refRes.ok) {
          const refData = await refRes.json()
          if (refData?.object?.sha) {
            const createRef = await githubFetch('/git/refs', {
              method: 'POST',
              body: { ref: `refs/heads/${config.branch}`, sha: refData.object.sha },
            })
            if (createRef.ok || createRef.status === 422) return
            assertOk(createRef, 'GitHub branch creation failed')
          }
        }
      }
      if (requireCommit) {
        // An empty repository needs an initial commit before a Release tag can be created.
        const init = await githubFetch('/contents/.dsh-backup-keep', {
          method: 'PUT',
          body: {
            message: 'chore(dsh-backup): initialize backup repository',
            content: Buffer.from('Managed by @hongmaple0820/dsh-user-data-backup\n').toString('base64'),
            branch: config.branch,
          },
        })
        if (!init.ok && init.status !== 422) assertOk(init, 'GitHub repository initialization failed')
      }
    }

    if (config.githubMode === 'releases') {
      const tag = config.prefix
      const tagParam = encodeURIComponent(tag)
      const findRelease = async () => {
        const response = await githubFetch(`/releases/tags/${tagParam}`)
        if (response.status === 404) return null
        assertOk(response, 'GitHub release lookup failed')
        return response.json()
      }
      const ensureRelease = async () => {
        const existing = await findRelease()
        if (existing !== null) return existing
        const createBody = {
          tag_name: tag,
          target_commitish: config.branch,
          name: `DSH Backups (${tag})`,
          body: 'Automated profile backups managed by @hongmaple0820/dsh-user-data-backup. Assets are verified by SHA-256.',
          draft: false,
          prerelease: true,
        }
        let created = await githubFetch('/releases', { method: 'POST', body: createBody })
        if (created.status === 422) {
          await ensureBranch({ requireCommit: true })
          const retryExisting = await findRelease()
          if (retryExisting !== null) return retryExisting
          created = await githubFetch('/releases', { method: 'POST', body: createBody })
        }
        assertOk(created, 'GitHub release creation failed')
        return created.json()
      }
      const list = async () => {
        const release = await findRelease()
        if (release === null) {
          await inspectRepo()
          return []
        }
        const assets = Array.isArray(release.assets) ? release.assets : []
        if (assets.length > 10000) throw new RemoteError('Remote listing exceeds the limit')
        return assets
          .filter(item => typeof item?.name === 'string' && REMOTE_NAME.test(item.name))
          .map(item => ({ name: item.name, bytes: Number(item.size) || 0 }))
          .sort((a, b) => b.name.localeCompare(a.name))
      }
      return {
        list,
        async test() {
          await inspectRepo()
          return list()
        },
        async put(name, bytes) {
          key(name)
          const release = await ensureRelease()
          if (release?.id === undefined || release?.id === null) throw new RemoteError('GitHub release metadata is missing an identifier')
          const uploadUrl = trustedUploadUrl(release.upload_url, config.endpoint, release.id, config.repo)
          uploadUrl.searchParams.set('name', name)
          const response = await githubFetch('', {
            method: 'POST',
            absoluteUrl: uploadUrl.href,
            rawBody: Buffer.from(bytes),
            contentType: 'application/zip',
            timeoutMs: 60000,
          })
          assertOk(response, 'GitHub release asset upload failed')
        },
        async get(name) {
          key(name)
          const release = await findRelease()
          const asset = release?.assets?.find(item => item?.name === name)
          if (!asset?.id) {
            const missing = new Error('GitHub release asset not found')
            missing.status = 404
            throw missing
          }
          const assetPath = `/releases/assets/${encodeURIComponent(String(asset.id))}`
          let response = await githubFetch(assetPath, {
            accept: 'application/octet-stream',
            redirect: 'manual',
            timeoutMs: 60000,
          })
          if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get('location')
            await response.body?.cancel?.().catch(() => {})
            if (!location) throw new RemoteError('GitHub release asset redirect is missing a target')
            const apiUrl = new URL(config.endpoint)
            const targetUrl = new URL(location, `${repoBase}${assetPath}`)
            if (targetUrl.username || targetUrl.password || targetUrl.protocol !== apiUrl.protocol) {
              throw new RemoteError('GitHub release asset redirect target is untrusted')
            }
            response = await fetch(targetUrl.href, {
              method: 'GET',
              redirect: 'error',
              headers: { 'user-agent': 'dsh-user-data-backup' },
              signal: AbortSignal.timeout(60000),
            })
          }
          assertOk(response, 'GitHub release asset download failed')
          const declared = response.headers.get('content-length')
          if (declared !== null && Number(declared) > DEFAULT_LIMITS.archiveBytes) {
            await response.body?.cancel?.().catch(() => {})
            throw new RemoteError('Remote archive exceeds the size limit')
          }
          if (!response.body) throw new RemoteError('Remote archive is missing or exceeds the size limit')
          return boundedBody(response.body)
        },
        async remove(name) {
          key(name)
          const release = await findRelease()
          const asset = release?.assets?.find(item => item?.name === name)
          if (!asset?.id) {
            const missing = new Error('GitHub release asset not found')
            missing.status = 404
            throw missing
          }
          const response = await githubFetch(`/releases/assets/${encodeURIComponent(String(asset.id))}`, { method: 'DELETE' })
          assertOk(response, 'GitHub release asset deletion failed')
        },
        close() {},
      }
    }

    const list = async () => {
      const response = await githubFetch(`/contents/${encodePath(config.prefix)}?ref=${branchParam}`)
      if (response.status === 404) {
        await inspectRepo()
        return []
      }
      assertOk(response, 'GitHub listing failed')
      const entries = await response.json()
      if (!Array.isArray(entries)) throw new RemoteError('Remote backup directory path is a file, not a directory')
      if (entries.length > 10000) throw new RemoteError('Remote listing exceeds the limit')
      return entries
        .filter(item => item.type === 'file' && typeof item.name === 'string' && REMOTE_NAME.test(item.name))
        .map(item => ({ name: item.name, bytes: Number(item.size) || 0 }))
        .sort((a, b) => b.name.localeCompare(a.name))
    }
    return {
      list,
      async test() {
        await inspectRepo()
        return list()
      },
      async put(name, bytes) {
        await ensureBranch()
        const path = encodePath(key(name))
        const response = await githubFetch(`/contents/${path}`, {
          method: 'PUT',
          body: {
            message: `chore(dsh-backup): upload ${name}`,
            content: Buffer.from(bytes).toString('base64'),
            branch: config.branch,
          },
          timeoutMs: 60000,
        })
        assertOk(response, 'GitHub upload failed')
      },
      async get(name) {
        const path = encodePath(key(name))
        const response = await githubFetch(`/contents/${path}?ref=${branchParam}`, {
          accept: 'application/vnd.github.raw+json',
          timeoutMs: 60000,
        })
        assertOk(response, 'GitHub download failed')
        const declared = response.headers.get('content-length')
        if (declared !== null && Number(declared) > DEFAULT_LIMITS.archiveBytes) {
          await response.body?.cancel?.().catch(() => {})
          throw new RemoteError('Remote archive exceeds the size limit')
        }
        if (!response.body) throw new RemoteError('Remote archive is missing or exceeds the size limit')
        return boundedBody(response.body)
      },
      async remove(name) {
        const path = encodePath(key(name))
        const metaRes = await githubFetch(`/contents/${path}?ref=${branchParam}`)
        assertOk(metaRes, 'GitHub file metadata lookup failed')
        const meta = await metaRes.json()
        if (typeof meta?.sha !== 'string' || meta.sha.length === 0) throw new RemoteError('Remote backup metadata is missing its file digest')
        const deleteRes = await githubFetch(`/contents/${path}`, {
          method: 'DELETE',
          body: {
            message: `chore(dsh-backup): prune ${name}`,
            sha: meta.sha,
            branch: config.branch,
          },
        })
        assertOk(deleteRes, 'GitHub delete failed')
      },
      close() {},
    }
  }
  const client = new S3Client({ endpoint: config.endpoint, region: config.region, forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: await resolve(config.accessKeyRef), secretAccessKey: await resolve(config.secretKeyRef),
      ...(config.sessionTokenRef ? { sessionToken: await resolve(config.sessionTokenRef) } : {}) }, maxAttempts: 2 })
  const send = command => client.send(command, { abortSignal: AbortSignal.timeout(30000) })
  const list = async () => {
    const result = []
    const seenTokens = new Set()
    let scanned = 0
    let token
    do {
      const page = await send(new ListObjectsV2Command({ Bucket: config.bucket, Prefix: `${config.prefix}/`, ContinuationToken: token }))
      scanned += page.Contents?.length ?? 0
      if (scanned > 10000) throw new RemoteError('Remote listing exceeds the limit')
      for (const item of page.Contents ?? []) {
        const name = item.Key?.slice(config.prefix.length + 1)
        if (name && REMOTE_NAME.test(name)) result.push({ name, bytes: item.Size ?? 0 })
      }
      if (result.length > 10000) throw new RemoteError('Remote listing exceeds the limit')
      token = page.IsTruncated ? page.NextContinuationToken : undefined
      if (page.IsTruncated && (!token || seenTokens.has(token))) throw new RemoteError('Remote listing was truncated or repeated a cursor')
      if (token) seenTokens.add(token)
    } while (token)
    return result.sort((a, b) => b.name.localeCompare(a.name))
  }
  return {
    list,
    test: list,
    async put(name, bytes) { await send(new PutObjectCommand({ Bucket: config.bucket, Key: key(name), Body: bytes, IfNoneMatch: '*', ContentType: 'application/zip' })) },
    async get(name) {
      const response = await send(new GetObjectCommand({ Bucket: config.bucket, Key: key(name) }))
      if (!response.Body || (response.ContentLength ?? 0) > DEFAULT_LIMITS.archiveBytes) {
        response.Body?.destroy?.()
        throw new RemoteError('Remote archive is missing or exceeds the size limit')
      }
      return boundedBody(response.Body)
    },
    async remove(name) { await send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key(name) })) },
    close() { client.destroy() },
  }
}

/** Retention cannot delete a previous archive until the new archive has been read back byte-for-byte. */
export async function uploadVerified(transport, bytes, keep) {
  const name = `dsh-user-data-${new Date().toISOString().replaceAll(':', '-')}-${randomUUID()}.zip`
  await transport.put(name, bytes)
  const downloaded = await transport.get(name)
  const digest = value => createHash('sha256').update(value).digest('hex')
  if (digest(downloaded) !== digest(bytes)) throw new RemoteError('Remote backup verification failed; previous backups were retained')
  const removed = []
  let retentionFailed = false
  try {
    const listing = await transport.list()
    for (const item of listing.slice(keep)) {
      if (item.name === name) continue
      await transport.remove(item.name)
      removed.push(item.name)
    }
  } catch (error) {
    // A verified backup remains usable; transport errors can contain credentials.
    retentionFailed = true
  }
  return { name, bytes: bytes.length, digest: digest(bytes), removed, retentionFailed }
}
