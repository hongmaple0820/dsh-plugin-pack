/** Independent data management for the active profile, using published Cordis services. */
import { SESSION_FORMAT_VERSION } from '@deepseek-ai/dsh-session/types'
import { createDataManager } from './service.js'
import { registerDataRoutes } from './routes.js'
import { createRemoteManager } from './remote-manager.js'

export const name = 'local-user-data-backup'
export const inject = ['connection', 'settings', 'agents']

/** File identifiers are resolved only for admission checks, never used to choose roots. */
const sessionId = relative => relative.split('/')[0].replace(/\.(?:jsonl|json)$/, '')

/** Optional AI agent tools: read-only backup health check and verified cloud sync trigger, never exposing secrets. */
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
          target: cfg ? (cfg.kind === 'github' ? `${cfg.repo}@${cfg.branch}/${cfg.prefix}` : cfg.kind === 's3' ? `${cfg.bucket}/${cfg.prefix}` : `${cfg.endpoint.replace(/\/+$/, '')}/${cfg.prefix}`) : null,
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

/** Registers authenticated routes and drains their requests on plugin disposal. */
export async function apply(ctx) {
  const profile = ctx.get('profileContext')
  if (typeof profile?.home !== 'string' || typeof profile.dir !== 'string' || typeof profile.name !== 'string') throw new Error('The active profile context is unavailable')
  const manager = await createDataManager({ profile, settings: ctx.settings, sessionFormatVersion: SESSION_FORMAT_VERSION,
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
