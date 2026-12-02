/** Settings UI uses the live authenticated Host API and never stores archive bytes in preferences. */
import React, { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import styles from './client.css'
import { RemoteSection, remoteCopy } from './remote-client.js'
import { BrowserPreferencesSection, browserCopy } from './browser-preferences-client.js'
import {
  IconAlert, IconChat, IconCheck, IconCloud, IconDownload, IconFile, IconHistory,
  IconLock, IconRefresh, IconShield, IconSidebar, IconSliders, IconTrash, IconUpload,
} from './icons.js'

const API = '/api/local-user-data.'
const copy = {
  en: {
    nav: 'Data management',
    intro: 'Back up your profile, sync verified copies to GitHub, WebDAV, or S3, and roll back any restore safely.',
    profileBadge: 'Profile',
    tabLocal: 'Local & Recovery',
    tabRemote: 'Cloud Sync',
    tabBrowser: 'Sidebar Preferences',
    cloudStatusOff: 'Cloud sync off',
    cloudStatusOk: 'Cloud ready',
    cloudStatusErr: 'Last sync failed',
    metricProfile: 'Config files',
    metricSettings: 'Settings sections',
    metricSessions: 'Idle sessions',
    metricActiveSuffix: 'active',
    metricRecoveries: 'Recovery snapshots',
    backup: 'Create local backup',
    restore: 'Restore from local backup',
    selection: 'Backup and restore scope',
    restoreIntro: 'Drop a ZIP backup here or choose a file, review exact diffs, then apply the one-time plan.',
    dropzoneHint: 'Drop a .zip backup here, or click to browse',
    dropzoneSelected: 'Selected archive',
    clearFile: 'Clear',
    profile: 'Profile configuration', profileHint: 'package.json, cordis.patch.yml, pnpm-lock.yaml (secrets redacted)',
    settings: 'Settings', settingsHint: 'User overrides across settings sections (secrets redacted)',
    sessions: 'Sessions', sessionsHint: 'Inactive sessions (running sessions are skipped automatically)',
    credentials: 'Credentials (not encrypted)', credentialsHint: '.credentials.yaml — requires explicit confirmation',
    credentialWarning: 'I understand that exported credentials and recovery copies are not encrypted.',
    export: 'Download ZIP backup',
    exported: 'Backup download started.',
    exportedSkipped: 'Backup downloaded (skipped running sessions:',
    file: 'Choose a ZIP backup',
    preview: 'Preview restore',
    apply: 'Apply this preview',
    applyRollback: 'Confirm rollback',
    discardPreview: 'Discard preview',
    dismiss: 'Dismiss',
    previewSource: 'Source',
    archiveDigest: 'SHA-256',
    archiveOrigin: 'Origin profile',
    archiveCreated: 'Created',
    archiveContains: 'Archive includes',
    archiveSkippedSessions: 'Skipped active sessions at export',
    previewExpired: 'This preview has expired. Generate a new preview before applying.',
    changes: 'Restore preview',
    rollbackChanges: 'Rollback preview',
    complete: 'Restore completed. Keep the recovery snapshot until you have verified the result.',
    partial: 'Restore did not complete. Review the per-file results and recovery snapshot before continuing.',
    restartRequired: 'Restart the host to reload the files that were changed.',
    failed: 'Operation failed',
    retry: 'Retry',
    working: 'Loading workspace…',
    unavailable: 'The data management service is unavailable.',
    review: 'Review every file, size delta, settings namespace, and warning before applying. Profile changes require a restart.',
    result: 'Operation results',
    empty: 'No archive selected',
    tooLarge: 'ZIP backup exceeds 64 MiB.',
    fileName: 'File',
    action: 'Change',
    bytes: 'Size delta',
    namespace: 'Settings section',
    recovery: 'Recovery snapshot path',
    written: 'Restored',
    deletedItem: 'Removed',
    failedItem: 'Failed',
    skipped: 'Skipped',
    create: 'Create',
    replace: 'Replace',
    deleteAction: 'Remove',
    planExpiry: 'Expires at',
    settingsChanged: 'Settings namespaces',
    settingsKeys: 'keys',
    noChanges: 'Select at least one component.',
    warningPartial: 'Original files and settings are saved privately before replacement. A restore can complete only in part.',
    warningExecutable: 'Profile configuration can execute code after a restart. Import only backups you trust.',
    warningCredentials: 'This archive and its recovery snapshot contain credentials without encryption.',
    warningProfileSecrets: 'Masked profile values keep their current target values. Sequences with masked values are kept as a whole. Missing target values prevent this preview.',
    recoveryVault: 'Local recovery snapshots',
    recoveryVaultIntro: 'Before every restore or rollback, original files and settings are captured privately so you can safely roll back or clean them up once verified.',
    recoveryEmpty: 'No recovery snapshots yet. Snapshots appear automatically after your first restore.',
    recoveryFiles: 'files',
    recoverySettings: 'settings',
    recoveryRollback: 'Preview rollback',
    recoveryDelete: 'Clean up',
    recoveryConfirmDelete: 'Confirm delete',
    recoveryDeleted: 'Recovery snapshot deleted.',
    recoveryCredBadge: 'Contains unencrypted credentials',
    recoveryKindRollback: 'Rollback backup',
    recoveryKindRestore: 'Pre-restore backup',
    ...browserCopy.en,
    ...remoteCopy.en,
  },
  zh: {
    nav: '数据管理',
    intro: '本地一键打包备份，支持 GitHub / WebDAV / S3 云端校验同步，每次恢复前逐项预览并留存可回滚快照。',
    profileBadge: '当前配置',
    tabLocal: '本地备份与恢复',
    tabRemote: '云端同步',
    tabBrowser: '侧栏偏好',
    cloudStatusOff: '未配置云同步',
    cloudStatusOk: '云同步就绪',
    cloudStatusErr: '上次同步异常',
    metricProfile: '配置文件',
    metricSettings: '设置分区',
    metricSessions: '空闲会话',
    metricActiveSuffix: '运行中',
    metricRecoveries: '可回滚快照',
    backup: '创建本地备份',
    restore: '从本地备份恢复',
    selection: '备份与恢复范围',
    restoreIntro: '拖入或选择 ZIP 备份包，逐项核对差异后再应用一次性恢复计划。',
    dropzoneHint: '将 .zip 备份拖到此处，或点击选择文件',
    dropzoneSelected: '已选择归档',
    clearFile: '清除',
    profile: '配置文件', profileHint: 'package.json、cordis.patch.yml、pnpm-lock.yaml（自动脱敏）',
    settings: '设置', settingsHint: '各设置分区的用户覆盖项（自动脱敏）',
    sessions: '会话', sessionsHint: '非运行中的会话记录（运行中的会话自动跳过）',
    credentials: '凭据（未加密）', credentialsHint: '.credentials.yaml — 需显式确认',
    credentialWarning: '我理解导出的凭据和恢复快照均未经加密。',
    export: '下载 ZIP 备份',
    exported: '已开始下载备份归档。',
    exportedSkipped: '已开始下载备份（自动跳过运行中会话数：',
    file: '选择 ZIP 备份',
    preview: '预览恢复',
    apply: '应用此次预览',
    applyRollback: '确认回滚',
    discardPreview: '取消预览',
    dismiss: '关闭',
    previewSource: '来源',
    archiveDigest: 'SHA-256',
    archiveOrigin: '来源配置',
    archiveCreated: '打包时间',
    archiveContains: '归档包含',
    archiveSkippedSessions: '打包时跳过运行中会话',
    previewExpired: '此次预览已过期，请重新生成预览后再应用。',
    changes: '恢复预览',
    rollbackChanges: '快照回滚预览',
    complete: '恢复已完成。确认环境正常前请保留本地恢复快照。',
    partial: '恢复未全部完成。请先检查逐项结果和恢复快照，再进行其他操作。',
    restartRequired: '请重启宿主，以重新加载已变更的文件。',
    failed: '操作失败',
    retry: '重试',
    working: '正在加载工作台…',
    unavailable: '数据管理服务当前不可用。',
    review: '请核对逐文件变更、体积变化、设置命名空间与风险提示后再应用。配置文件变更需重启生效。',
    result: '操作结果',
    empty: '尚未选择归档',
    tooLarge: 'ZIP 备份超过 64 MiB。',
    fileName: '文件',
    action: '变更',
    bytes: '体积变化',
    namespace: '设置分区',
    recovery: '恢复快照目录',
    written: '已恢复',
    deletedItem: '已移除',
    failedItem: '失败',
    skipped: '已跳过',
    create: '新建',
    replace: '替换',
    deleteAction: '移除',
    planExpiry: '失效时间',
    settingsChanged: '待恢复设置分区',
    settingsKeys: '项配置',
    noChanges: '请至少选择一项内容。',
    warningPartial: '替换前会私密留存原始文件与设置快照；恢复可能仅完成部分内容。',
    warningExecutable: '配置文件可在重启后执行代码。请仅导入你信任的备份。',
    warningCredentials: '此次归档及其恢复快照包含未经加密的凭据。',
    warningProfileSecrets: '脱敏配置值保留目标机器当前值；含脱敏值的数组整体保留。目标缺少相应值时无法生成预览。',
    recoveryVault: '本地恢复快照（回滚保险箱）',
    recoveryVaultIntro: '每次应用恢复或回滚前都会私密留存原始文件与设置，可一键生成回滚预览，确认无误后也可安全清理。',
    recoveryEmpty: '暂无恢复快照。执行首次恢复后将自动在此记录回滚点。',
    recoveryFiles: '个文件',
    recoverySettings: '个设置分区',
    recoveryRollback: '回滚预览',
    recoveryDelete: '清理快照',
    recoveryConfirmDelete: '确认清理',
    recoveryDeleted: '已清理指定恢复快照。',
    recoveryCredBadge: '含未加密凭据',
    recoveryKindRollback: '回滚前留存',
    recoveryKindRestore: '恢复前留存',
    ...browserCopy.zh,
    ...remoteCopy.zh,
  },
}
export const inject = ['slots', 'locale']

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function responseOf(response) {
  let result = null
  try { result = await response.json() } catch { /* Non-JSON proxy or gateway error response. */ }
  if (!response.ok && result?.complete === undefined) throw new Error(result?.error ?? `HTTP ${response.status}`)
  return result
}
const request = (action, options) => fetch(API + action, { credentials: 'same-origin', ...options }).then(responseOf)

/** All requests are cancelled on unmount; previews become invalid when their selection changes. */
function DataSection({ t }) {
  const [activeTab, setActiveTab] = useState('local')
  const [components, setComponents] = useState(['profile', 'settings'])
  const [confirmed, setConfirmed] = useState(false)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [plan, setPlan] = useState(null)
  const [planSource, setPlanSource] = useState(null)
  const [planExpired, setPlanExpired] = useState(false)
  const [result, setResult] = useState(null)
  const [notice, setNotice] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [remoteBusy, setRemoteBusy] = useState(false)
  const [remoteStatus, setRemoteStatus] = useState(null)
  const [deletingRecovery, setDeletingRecovery] = useState(null)
  const [context, setContext] = useState(null)
  const controller = useRef(null)
  const mounted = useRef(true)
  const download = useRef(null)
  const previewRef = useRef(null)
  const fileInputRef = useRef(null)

  const refreshContext = async signal => {
    const value = await request('context', signal ? { signal } : undefined)
    if (mounted.current && !signal?.aborted) setContext(value)
  }

  useEffect(() => {
    const abort = new AbortController()
    mounted.current = true
    void refreshContext(abort.signal).catch(failure => { if (!abort.signal.aborted) setError(failure.message) })
    return () => { mounted.current = false; abort.abort(); controller.current?.abort(); if (download.current !== null) URL.revokeObjectURL(download.current) }
  }, [])

  useEffect(() => {
    if (plan === null) { setPlanExpired(false); return }
    const remaining = plan.expiresAt - Date.now()
    if (remaining <= 0) { setPlanExpired(true); return }
    setPlanExpired(false)
    const timer = window.setTimeout(() => setPlanExpired(true), remaining)
    return () => window.clearTimeout(timer)
  }, [plan])

  const showPreview = (value, source) => {
    setPlan(value)
    setPlanSource(source)
    setResult(null)
    setError(null)
    setNotice(null)
    window.setTimeout(() => previewRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 0)
  }

  const run = async task => {
    if (controller.current !== null || remoteBusy) return
    const abort = new AbortController()
    controller.current = abort
    setBusy(true); setError(null); setNotice(null); setResult(null)
    try { await task(abort.signal) }
    catch (failure) { if (mounted.current && !abort.signal.aborted) setError(failure.message) }
    finally { controller.current = null; if (mounted.current) setBusy(false) }
  }

  const parameters = (extra = {}) => new URLSearchParams({
    components: components.join(','),
    credentialsConfirmed: String(confirmed),
    ...extra,
  }).toString()
  const selectionValid = components.length > 0 && (!components.includes('credentials') || confirmed)
  const disabled = busy || remoteBusy || context === null || !selectionValid
  const h = React.createElement
  const choose = value => { setPlan(null); setPlanSource(null); setResult(null); setComponents(value) }

  const pickFile = selected => {
    setFile(selected ?? null)
    setPlan(null)
    setPlanSource(null)
    setResult(null)
    setError(null)
  }

  const stats = context?.stats ?? null
  const recoveries = context?.recoveries ?? []
  const optionMeta = {
    profile: { icon: IconFile, hint: 'profileHint', count: stats ? `${stats.profileFiles}` : null },
    settings: { icon: IconSliders, hint: 'settingsHint', count: stats ? `${stats.settingsSections}` : null },
    sessions: { icon: IconChat, hint: 'sessionsHint', count: stats ? (stats.activeSessions > 0 ? `${stats.inactiveSessions} / ${stats.activeSessions} ${t('metricActiveSuffix')}` : `${stats.inactiveSessions}`) : null },
    credentials: { icon: IconLock, hint: 'credentialsHint', count: stats ? (stats.hasCredentials ? '1' : '0') : null },
  }

  const cloudTone = !remoteStatus?.config ? 'idle' : remoteStatus.last?.success === false ? 'err' : 'ok'
  const cloudLabel = !remoteStatus?.config
    ? t('cloudStatusOff')
    : remoteStatus.last?.success === false
      ? t('cloudStatusErr')
      : `${remoteStatus.config.kind === 'github' ? 'GitHub' : remoteStatus.config.kind === 's3' ? 'S3' : 'WebDAV'} · ${t('cloudStatusOk')}`

  const sizeDelta = item => {
    if (item.action === 'delete') return `${formatBytes(item.beforeBytes ?? 0)} → 0 B`
    if (item.action === 'replace' && Number.isFinite(item.beforeBytes)) return `${formatBytes(item.beforeBytes)} → ${formatBytes(item.bytes)}`
    return formatBytes(item.bytes)
  }

  const actionLabel = act => act === 'delete' ? t('deleteAction') : t(act)
  const actionClass = act => act === 'create'
    ? 'local-user-data-pill local-user-data-pill-accent'
    : act === 'delete'
      ? 'local-user-data-pill local-user-data-pill-warn'
      : 'local-user-data-pill'

  return h('section', { className: 'local-user-data', 'aria-busy': busy || remoteBusy },
    // ── Vault Status Header ──
    h('header', { className: 'local-user-data-hero' },
      h('div', { className: 'local-user-data-head-row' },
        h('div', { className: 'local-user-data-title-wrap' },
          h('span', { className: 'local-user-data-hero-icon' }, h(IconShield)),
          h('div', { className: 'local-user-data-head' },
            h('div', { className: 'local-user-data-title-line' },
              h('h2', null, t('nav')),
              context ? h('span', { className: 'local-user-data-badge' }, `${t('profileBadge')}: ${context.profile}`) : null),
            h('p', { className: 'local-user-data-intro' }, t('intro')))),
        h('button', {
          type: 'button',
          className: `local-user-data-status-pill is-${cloudTone}`,
          onClick: () => setActiveTab('remote'),
        },
          h('span', { className: `local-user-data-dot is-${cloudTone}` }),
          h('span', null, cloudLabel))),
      stats ? h('div', { className: 'local-user-data-metrics' },
        h('div', { className: 'local-user-data-metric' },
          h('span', { className: 'local-user-data-metric-label' }, h(IconFile), t('metricProfile')),
          h('strong', { className: 'local-user-data-metric-value' }, stats.profileFiles)),
        h('div', { className: 'local-user-data-metric' },
          h('span', { className: 'local-user-data-metric-label' }, h(IconSliders), t('metricSettings')),
          h('strong', { className: 'local-user-data-metric-value' }, stats.settingsSections)),
        h('div', { className: 'local-user-data-metric' },
          h('span', { className: 'local-user-data-metric-label' }, h(IconChat), t('metricSessions')),
          h('strong', { className: 'local-user-data-metric-value' },
            stats.inactiveSessions,
            stats.activeSessions > 0 ? h('span', { className: 'local-user-data-metric-sub' }, ` (+${stats.activeSessions} ${t('metricActiveSuffix')})`) : null)),
        h('div', { className: 'local-user-data-metric' },
          h('span', { className: 'local-user-data-metric-label' }, h(IconHistory), t('metricRecoveries')),
          h('strong', { className: 'local-user-data-metric-value' }, stats.recoveryCount))) : null),

    // ── Segmented Workspace Navigation ──
    h('div', {
      className: 'local-user-data-tabs',
      role: 'tablist',
      'aria-label': t('nav'),
      onKeyDown: event => {
        const order = ['local', 'remote', 'browser']
        const current = order.indexOf(activeTab)
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          setActiveTab(order[(current + 1) % order.length])
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault()
          setActiveTab(order[(current - 1 + order.length) % order.length])
        }
      },
    },
      h('button', {
        id: 'lud-tab-local', type: 'button', role: 'tab', 'aria-selected': activeTab === 'local', 'aria-controls': 'lud-panel-local',
        className: 'local-user-data-tab', onClick: () => setActiveTab('local'),
      }, h(IconShield), h('span', null, t('tabLocal')),
        recoveries.length > 0 ? h('span', { className: 'local-user-data-tab-count' }, recoveries.length) : null),
      h('button', {
        id: 'lud-tab-remote', type: 'button', role: 'tab', 'aria-selected': activeTab === 'remote', 'aria-controls': 'lud-panel-remote',
        className: 'local-user-data-tab', onClick: () => setActiveTab('remote'),
      }, h(IconCloud), h('span', null, t('tabRemote')),
        h('span', { className: `local-user-data-dot is-${cloudTone}` })),
      h('button', {
        id: 'lud-tab-browser', type: 'button', role: 'tab', 'aria-selected': activeTab === 'browser', 'aria-controls': 'lud-panel-browser',
        className: 'local-user-data-tab', onClick: () => setActiveTab('browser'),
      }, h(IconSidebar), h('span', null, t('tabBrowser')))),

    // ── Global Feedback Banners ──
    context === null && error === null ? h('p', { role: 'status', className: 'local-user-data-feedback' }, h(IconRefresh, { className: 'local-user-data-icon local-user-data-spin' }), t('working')) : null,
    notice === null ? null : h('p', { role: 'status', className: 'local-user-data-feedback' }, h(IconCheck), typeof notice === 'string' && notice.startsWith('raw:') ? notice.slice(4) : t(notice)),
    error === null ? null : h('div', { role: 'alert', className: 'local-user-data-feedback local-user-data-head-row' },
      h('span', { className: 'local-user-data-title-line' }, h(IconAlert), `${t('failed')}: ${error}`),
      context === null ? h(Button, { onClick: () => { setError(null); void refreshContext().catch(failure => { if (mounted.current) setError(failure.message) }) } }, t('retry')) : null),

    // ── Global Pinned Restore / Rollback Preview Panel (always visible across tabs) ──
    plan === null ? null : h('section', { ref: previewRef, className: 'local-user-data-card local-user-data-preview', 'aria-label': t(plan.kind === 'rollback' ? 'rollbackChanges' : 'changes') },
      h('div', { className: 'local-user-data-head-row' },
        h('div', { className: 'local-user-data-title-line' },
          h(plan.kind === 'rollback' ? IconHistory : IconShield),
          h('h3', null, t(plan.kind === 'rollback' ? 'rollbackChanges' : 'changes')),
          plan.kind === 'rollback' ? h('span', { className: 'local-user-data-pill local-user-data-pill-accent' }, t('recoveryRollback')) : null),
        h('span', { className: 'local-user-data-badge' }, `${t('planExpiry')}: ${new Date(plan.expiresAt).toLocaleTimeString()}`)),
      h('div', { className: 'local-user-data-provenance' },
        planSource ? h('span', null, `${t('previewSource')}: `, h('strong', { className: 'local-user-data-mono' }, planSource)) : null,
        plan.archiveMeta?.profile ? h('span', null, `${t('archiveOrigin')}: `, h('strong', null, plan.archiveMeta.profile)) : null,
        plan.archiveMeta?.createdAt ? h('span', null, `${t('archiveCreated')}: ${new Date(plan.archiveMeta.createdAt).toLocaleString()}`) : null,
        plan.archiveMeta?.components?.length ? h('span', null, `${t('archiveContains')}: ${plan.archiveMeta.components.map(c => t(c)).join(' · ')}`) : null,
        plan.archiveDigest ? h('span', null, `${t('archiveDigest')}: `, h('code', { className: 'local-user-data-mono' }, plan.archiveDigest.slice(0, 12))) : null,
        plan.archiveMeta?.skippedActiveSessions > 0 ? h('span', null, `${t('archiveSkippedSessions')}: ${plan.archiveMeta.skippedActiveSessions}`) : null),
      h('p', { className: 'local-user-data-hint' }, t('review')),
      planExpired ? h('p', { role: 'alert', className: 'local-user-data-feedback' }, h(IconAlert), t('previewExpired')) : null,
      h('ul', { className: 'local-user-data-warnings' }, ...(plan.warningCodes ?? []).map(key => h('li', { key }, t(key)))),
      plan.files.length === 0 ? null : h('div', { className: 'local-user-data-scroll' },
        h('table', { className: 'local-user-data-table' },
          h('thead', null, h('tr', null, ...['fileName', 'action', 'bytes'].map(key => h('th', { key, scope: 'col' }, t(key))))),
          h('tbody', null, ...plan.files.map(item => h('tr', { key: item.name },
            h('td', { className: 'local-user-data-mono' }, item.name),
            h('td', null, h('span', { className: actionClass(item.action) }, actionLabel(item.action))),
            h('td', null, sizeDelta(item))))))),
      plan.settings.length === 0 ? null : h('div', { className: 'local-user-data-settings-preview' },
        h('h4', null, t('settingsChanged')),
        h('div', { className: 'local-user-data-chips' }, ...plan.settings.map(item => h('span', { key: item.namespace, className: 'local-user-data-badge local-user-data-mono' },
          item.namespace, item.keyCount !== undefined ? ` (${item.keyCount} ${t('settingsKeys')})` : '')))),
      h('p', { className: 'local-user-data-actions' },
        h(Button, { disabled: (plan.kind === 'rollback' ? (busy || remoteBusy || context === null) : disabled) || planExpired, onClick: () => void run(async signal => {
          const id = plan.planId
          setPlan(null); setPlanSource(null)
          const value = await request('apply', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ planId: id }) })
          if (!signal.aborted) {
            setResult(value)
            await refreshContext(signal).catch(() => {})
          }
        }) }, t(plan.kind === 'rollback' ? 'applyRollback' : 'apply')),
        h(Button, { disabled: busy || remoteBusy, onClick: () => { setPlan(null); setPlanSource(null) } }, t('discardPreview')))),

    // ── Global Pinned Operation Result Panel ──
    result === null ? null : h('section', { className: 'local-user-data-card', 'aria-label': t('result') },
      h('div', { className: 'local-user-data-head-row' },
        h('h3', null, t('result')),
        h(Button, { onClick: () => setResult(null) }, t('dismiss'))),
      h('p', { role: result.complete ? 'status' : 'alert', className: 'local-user-data-feedback' },
        h(result.complete ? IconCheck : IconAlert),
        t(result.complete ? 'complete' : 'partial')),
      result.restartRequired ? h('p', { className: 'local-user-data-callout-warn' }, h(IconAlert), t('restartRequired')) : null,
      ...[result.files, result.settings].filter(group => group && (group.recovery || group.error || group.skipped || group.results?.length > 0)).map((group, index) => h('div', { key: index, className: 'local-user-data-result-group' },
        group.recovery ? h('p', { className: 'local-user-data-path' }, t('recovery') + ': ', h('span', { className: 'local-user-data-mono' }, group.recovery)) : null,
        group.error ? h('p', { role: 'alert' }, group.error) : null,
        group.skipped ? h('p', { className: 'local-user-data-hint' }, t('skipped')) : null,
        group.results?.length > 0 ? h('ul', null, ...group.results.map((item, itemIndex) => h('li', { key: itemIndex },
          h('span', { className: 'local-user-data-mono' }, item.name ?? item.namespace), ': ',
          t(item.status === 'written' ? 'written' : item.status === 'deleted' ? 'deletedItem' : 'failedItem'),
          item.error ? ` · ${item.error}` : ''))) : null))),

    // ── Tab 1: Local Backup, Restore & Recovery Vault ──
    h('div', { id: 'lud-panel-local', role: 'tabpanel', 'aria-labelledby': 'lud-tab-local', className: 'local-user-data-panel', hidden: activeTab !== 'local' },
      h('section', { className: 'local-user-data-card' },
        h('div', { className: 'local-user-data-head-row' },
          h('h3', null, t('selection')),
          h('span', { className: 'local-user-data-hint' }, components.length > 0 ? components.map(c => t(c)).join(' · ') : t('noChanges'))),
        h('fieldset', { disabled: busy || remoteBusy },
          ...['profile', 'settings', 'sessions', 'credentials'].map(component => {
            const meta = optionMeta[component]
            return h('label', { key: component, className: 'local-user-data-option' },
              h('input', { type: 'checkbox', checked: components.includes(component), disabled: context !== null && !context.components.includes(component),
                onChange: event => choose(event.target.checked ? [...components, component] : components.filter(value => value !== component)) }),
              h('span', { className: 'local-user-data-option-body' },
                h('span', { className: 'local-user-data-option-head' },
                  h(meta.icon),
                  h('span', { className: 'local-user-data-option-title' }, t(component)),
                  meta.count !== null ? h('span', { className: 'local-user-data-pill' }, meta.count) : null),
                h('span', { className: 'local-user-data-option-desc' }, t(meta.hint))))
          }),
          components.includes('credentials') ? h('label', { className: 'local-user-data-option local-user-data-option-wide local-user-data-option-warn' },
            h('input', { type: 'checkbox', checked: confirmed, onChange: event => { setConfirmed(event.target.checked); setPlan(null); setPlanSource(null) } }),
            h('span', { className: 'local-user-data-option-head' }, h(IconAlert), h('span', null, t('credentialWarning')))) : null)),
      h('div', { className: 'local-user-data-grid-two' },
        h('section', { className: 'local-user-data-card' },
          h('div', { className: 'local-user-data-title-line' }, h(IconDownload), h('h3', null, t('backup'))),
          h('p', { className: 'local-user-data-hint' }, components.length > 0 ? components.map(c => t(c)).join(' · ') : t('noChanges')),
          h('p', { className: 'local-user-data-actions local-user-data-push-bottom' }, h(Button, { disabled, onClick: () => void run(async signal => {
            const response = await fetch(API + 'export?' + parameters(), { signal, credentials: 'same-origin' })
            if (!response.ok) { await responseOf(response); return }
            const skipped = Number(response.headers.get('x-dsh-skipped-active-sessions') ?? 0)
            const blob = await response.blob()
            if (signal.aborted) return
            if (download.current !== null) URL.revokeObjectURL(download.current)
            const url = URL.createObjectURL(blob)
            download.current = url
            const link = document.createElement('a')
            link.href = url; link.download = 'dsh-user-data-' + new Date().toISOString().replaceAll(':', '-') + '.zip'
            document.body.append(link); link.click(); link.remove()
            setNotice(skipped > 0 ? `raw:${t('exportedSkipped')} ${skipped})` : 'exported')
          }) }, t('export')))),
        h('section', { className: 'local-user-data-card' },
          h('div', { className: 'local-user-data-title-line' }, h(IconUpload), h('h3', null, t('restore'))),
          h('p', { className: 'local-user-data-hint' }, t('restoreIntro')),
          h('label', {
            className: `local-user-data-dropzone ${dragging ? 'is-dragging' : ''} ${file ? 'has-file' : ''}`,
            onDragOver: event => { event.preventDefault(); if (!busy && !remoteBusy) setDragging(true) },
            onDragLeave: () => setDragging(false),
            onDrop: event => {
              event.preventDefault()
              setDragging(false)
              if (busy || remoteBusy) return
              const dropped = event.dataTransfer?.files?.[0]
              if (dropped) pickFile(dropped)
            },
          },
            h('span', { className: 'local-user-data-sr-only' }, t('file')),
            h('input', {
              ref: fileInputRef,
              type: 'file',
              accept: '.zip,application/zip',
              disabled: busy || remoteBusy,
              className: 'local-user-data-file-hidden',
              onChange: event => pickFile(event.target.files?.[0] ?? null),
            }),
            h(IconFile),
            h('span', { className: 'local-user-data-dropzone-text' },
              file ? `${file.name} (${formatBytes(file.size)})` : t('dropzoneHint'))),
          h('p', { className: 'local-user-data-actions' },
            h(Button, { disabled: disabled || file === null, onClick: () => void run(async signal => {
              setPlan(null); setPlanSource(null)
              if (file.size > 64 * 1024 * 1024) throw new Error(t('tooLarge'))
              const bytes = await file.arrayBuffer()
              if (signal.aborted) return
              const value = await request('preview?' + parameters({ source: file.name }), { method: 'POST', body: bytes, signal, headers: { 'content-type': 'application/zip' } })
              if (!signal.aborted) showPreview(value, file.name)
            }) }, t('preview')),
            file ? h(Button, { disabled: busy || remoteBusy, onClick: () => { pickFile(null); if (fileInputRef.current) fileInputRef.current.value = '' } }, t('clearFile')) : null))),

      // ── Local Recovery Snapshots Vault ──
      h('section', { className: 'local-user-data-card', 'aria-label': t('recoveryVault') },
        h('div', { className: 'local-user-data-head-row' },
          h('div', { className: 'local-user-data-title-line' },
            h(IconHistory),
            h('h3', null, t('recoveryVault')),
            recoveries.length > 0 ? h('span', { className: 'local-user-data-pill' }, recoveries.length) : null)),
        h('p', { className: 'local-user-data-hint' }, t('recoveryVaultIntro')),
        recoveries.length === 0
          ? h('p', { className: 'local-user-data-empty' }, t('recoveryEmpty'))
          : h('ul', { className: 'local-user-data-remote-list' }, ...recoveries.map(snap => h('li', { key: snap.operationId, className: 'local-user-data-remote-item' },
            h('div', { className: 'local-user-data-remote-meta' },
              h('div', { className: 'local-user-data-title-line' },
                h('span', { className: 'local-user-data-remote-title' }, new Date(snap.createdAt).toLocaleString()),
                h('span', { className: 'local-user-data-pill' }, t(snap.kind === 'rollback' ? 'recoveryKindRollback' : 'recoveryKindRestore')),
                snap.hasCredentials ? h('span', { className: 'local-user-data-pill local-user-data-pill-warn' }, t('recoveryCredBadge')) : null),
              h('span', { className: 'local-user-data-remote-sub' },
                `${snap.fileCount} ${t('recoveryFiles')} · ${snap.settingsCount} ${t('recoverySettings')}`,
                snap.source ? ` · ${snap.source}` : '')),
            h('div', { className: 'local-user-data-actions' },
              h(Button, { disabled: busy || remoteBusy || context === null, onClick: () => void run(async signal => {
                const value = await request('recovery.preview', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operationId: snap.operationId }) })
                if (!signal.aborted) showPreview(value, snap.source ?? snap.operationId.slice(0, 8))
              }) }, t('recoveryRollback')),
              deletingRecovery === snap.operationId
                ? h(React.Fragment, null,
                  h(Button, { disabled: busy || remoteBusy, onClick: () => void run(async signal => {
                    await request('recovery.delete', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operationId: snap.operationId }) })
                    if (!signal.aborted) {
                      setDeletingRecovery(null)
                      setNotice('recoveryDeleted')
                      await refreshContext(signal)
                    }
                  }) }, t('recoveryConfirmDelete')),
                  h(Button, { disabled: busy || remoteBusy, onClick: () => setDeletingRecovery(null) }, t('cancelRemote')))
                : h(Button, { disabled: busy || remoteBusy, onClick: () => setDeletingRecovery(snap.operationId) }, t('recoveryDelete')))))))),

    // ── Tab 2: Cloud Sync (kept mounted to hydrate status & preserve draft) ──
    h('div', { id: 'lud-panel-remote', role: 'tabpanel', 'aria-labelledby': 'lud-tab-remote', className: 'local-user-data-panel', hidden: activeTab !== 'remote' },
      h(RemoteSection, {
        t,
        disabled: busy || context === null,
        canPreview: selectionValid,
        parameters,
        onBusy: setRemoteBusy,
        onStatusChange: setRemoteStatus,
        onPreview: (value, source) => showPreview(value, source),
      })),

    // ── Tab 3: Browser Sidebar Preferences ──
    h('div', { id: 'lud-panel-browser', role: 'tabpanel', 'aria-labelledby': 'lud-tab-browser', className: 'local-user-data-panel', hidden: activeTab !== 'browser' },
      h(BrowserPreferencesSection, { t })))
}

/** A locale-owned settings contribution; unloading restores the host settings registry. */
export function apply(ctx) {
  const locale = 'local.userData'
  const t = ctx.locale.bind(locale)
  ctx.effect(() => {
    const element = document.createElement('style')
    element.textContent = styles
    document.head.append(element)
    return () => element.remove()
  })
  ctx.effect(() => ctx.locale.register(locale, copy))
  ctx.slots.inject('settings.section', () => ctx.slots.register({ name: 'settings.section', id: 'local-user-data',
    order: 42, label: () => t('nav'), locale }, DataSection))
}
