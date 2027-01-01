/** Independent data management for the active profile, using published Cordis services. */
import { createDataManager } from './service.js'
import { registerDataRoutes } from './routes.js'
import { createRemoteManager } from './remote-manager.js'

export const name = 'local-user-data-backup'
export const inject = ['connection', 'settings', 'agents']

/** File identifiers are resolved only for admission checks, never used to choose roots. */
const sessionId = relative => relative.split('/')[0].replace(/\.(?:jsonl|json)$/, '')

function remoteTargetLabel(cfg) {
  if (!cfg) return null
  if (cfg.kind === 'github') return `${cfg.repo}@${cfg.branch}/${cfg.prefix}`
  if (cfg.kind === 's3') return `${cfg.bucket}/${cfg.prefix}`
  return `${cfg.endpoint.replace(/\/+$/, '')}/${cfg.prefix}`
}

function remoteNotConfiguredError() {
  return Object.assign(new Error('Configure a remote destination first'), {
    code: 'REMOTE_NOT_CONFIGURED',
    retryable: false,
    fixHint: 'Configure a GitHub, WebDAV, or S3 remote destination in the Local User Data Backup panel before syncing or testing connectivity.',
    suggestedNextTool: 'backup_status',
  })
}

/** Optional AI agent tools: read-only backup health check, recovery inspection, connectivity test, and verified cloud sync trigger, never exposing secrets. */
export function registerBackupTools(tools, manager, remote) {
  if (!tools || typeof tools.register !== 'function') return () => {}
  const disposers = []
  disposers.push(tools.register({
    name: 'backup_status',
    description: '查看当前 DSH 配置的本地数据资产概览、云端同步目标状态、最近备份结果与本地恢复快照数量（不包含任何密钥或凭据值）。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          profile: { type: 'string' },
          stats: { type: 'object' },
          recoveryCount: { type: 'number' },
          remote: { type: 'object' },
        },
      },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
      },
    },
    async execute() {
      const summary = await manager.summary()
      const remoteStatus = remote.status()
      const cfg = remoteStatus.config
      return {
        profile: summary.profile,
        stats: summary.stats,
        recoveryCount: summary.recoveries.length,
        remote: {
          configured: cfg !== null,
          kind: cfg?.kind ?? null,
          githubMode: cfg?.githubMode ?? null,
          target: remoteTargetLabel(cfg),
          keep: cfg?.keep ?? null,
          intervalMinutes: cfg?.intervalMs ? Math.round(cfg.intervalMs / 60000) : 0,
          busy: remoteStatus.busy,
          last: remoteStatus.last,
          nextAt: remoteStatus.nextAt ? new Date(remoteStatus.nextAt).toISOString() : null,
        },
      }
    },
  }))
  disposers.push(tools.register({
    name: 'backup_recoveries',
    description: '列出当前 DSH 配置下可用于回滚的本地恢复快照列表（operationId、创建时间、文件数、设置段数，只读且不含任何密钥）。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          profile: { type: 'string' },
          count: { type: 'number' },
          recoveries: { type: 'array', items: { type: 'object' } },
        },
      },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
      },
    },
    async execute() {
      const summary = await manager.summary()
      return {
        profile: summary.profile,
        count: summary.recoveries.length,
        recoveries: summary.recoveries,
      }
    },
  }))
  disposers.push(tools.register({
    name: 'backup_remote_test',
    description: '验证已保存的云端同步目标（GitHub / WebDAV / S3）的连通性与可读性，并返回远端已有备份份数（不泄露任何令牌或密码）。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          kind: { type: 'string' },
          githubMode: { oneOf: [{ type: 'string' }, { type: 'null' }] },
          target: { oneOf: [{ type: 'string' }, { type: 'null' }] },
          reachable: { type: 'boolean' },
          itemCount: { type: 'number' },
        },
      },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
      },
    },
    async execute() {
      const cfg = remote.status().config
      if (cfg === null) throw remoteNotConfiguredError()
      const items = await remote.run('test')
      return {
        ok: true,
        kind: cfg.kind,
        githubMode: cfg.githubMode ?? null,
        target: remoteTargetLabel(cfg),
        reachable: true,
        itemCount: Array.isArray(items) ? items.length : 0,
      }
    },
  }))
  disposers.push(tools.register({
    name: 'backup_sync_now',
    description: '使用已保存的云端同步目标（GitHub / WebDAV / S3）立即执行一次加密传输与 SHA-256 回读校验备份（自动排除未加密凭据）。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          bytes: { type: 'number' },
          digest: { type: 'string' },
          removedCount: { type: 'number' },
          retentionFailed: { type: 'boolean' },
          skippedActiveSessions: { type: 'number' },
        },
      },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
      },
    },
    async execute() {
      if (remote.status().config === null) throw remoteNotConfiguredError()
      const result = await remote.run('push')
      return {
        name: result.name,
        bytes: result.bytes,
        digest: result.digest,
        removedCount: result.removed?.length ?? 0,
        retentionFailed: result.retentionFailed === true,
        skippedActiveSessions: result.skippedActiveSessions ?? 0,
      }
    },
  }))
  return () => { for (const dispose of disposers) if (typeof dispose === 'function') dispose() }
}

/**
 * SESSION_FORMAT_VERSION lives in the host-provided peer @deepseek-ai/dsh-session. Resolve it lazily so the
 * plugin still mounts on hosts / standalone checks where that peer is absent; session export then reports
 * the existing "Session format is unavailable" error instead of failing at import time.
 */
async function resolveSessionFormatVersion() {
  try {
    const sessionTypes = await import('@deepseek-ai/dsh-session/types')
    return Number.isSafeInteger(sessionTypes.SESSION_FORMAT_VERSION) ? sessionTypes.SESSION_FORMAT_VERSION : undefined
  } catch {
    return undefined
  }
}

/** Registers authenticated routes and drains their requests on plugin disposal. */
export async function apply(ctx) {
  const profile = ctx.get('profileContext')
  if (typeof profile?.home !== 'string' || typeof profile.dir !== 'string' || typeof profile.name !== 'string') throw new Error('The active profile context is unavailable')
  const sessionFormatVersion = await resolveSessionFormatVersion()
  const manager = await createDataManager({ profile, settings: ctx.settings, sessionFormatVersion,
    isSessionActive: relative => ctx.agents.get(sessionId(relative))?.status === 'running',
    isSessionRetained: relative => ctx.agents.get(sessionId(relative)) !== undefined })
  let remote
  try {
    remote = await createRemoteManager({ home: profile.home, data: manager, credentials: ctx.get('credentials') })
    ctx.effect(() => registerDataRoutes(ctx.connection, manager, remote))
    const tools = ctx.get('tools')
    if (tools) ctx.effect(() => registerBackupTools(tools, manager, remote))
  } catch (error) { await remote?.dispose(); manager.dispose(); throw error }
}
