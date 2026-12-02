/** Remote settings keep secret inputs ephemeral and use the same preview-first restore flow. */
import React, { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  IconAlert, IconBranch, IconCheck, IconCloudDownload, IconCloudUpload, IconDatabase,
  IconGithub, IconRefresh, IconSearch, IconServer, IconTag,
} from './icons.js'

export const remoteCopy = {
  en: {
    destination: 'Destination settings',
    remote: 'Cloud sync & remote backups',
    remoteIntro: 'Sync verified backups to a GitHub repository, WebDAV server, or S3-compatible storage. Secrets stay in the host credential provider and automatic backups exclude credentials.',
    kind: 'Storage provider',
    kindGithub: 'GitHub', kindGithubDesc: 'Private repo via Releases or Branch',
    kindWebdav: 'WebDAV', kindWebdavDesc: 'Nextcloud, NAS, or DAV server',
    kindS3: 'S3 Storage', kindS3Desc: 'AWS S3, R2, MinIO, SeaweedFS',
    githubMode: 'GitHub sync mode',
    githubModeReleases: 'Release Assets (Recommended)',
    githubModeReleasesDesc: 'Direct binary uploads, up to 64 MiB, deleting old backups frees space with zero Git history bloat.',
    githubModeContents: 'Repository Branch Directory',
    githubModeContentsDesc: 'Commits ZIP archives into a branch folder so you can browse them directly in the repo tree.',
    endpoint: 'HTTPS endpoint', githubEndpoint: 'GitHub API endpoint',
    prefix: 'Backup directory', releaseTag: 'Release tag name',
    bucket: 'Bucket', region: 'Region', pathStyle: 'Use path-style S3 URLs',
    repo: 'Repository (owner/repo)', branch: 'Branch', token: 'Personal Access Token',
    githubHint: 'Use a private repository and a Fine-grained PAT with Contents (Read and write) permission. Missing branches or releases are bootstrapped automatically on first sync.',
    username: 'Username', password: 'Password', accessKey: 'Access key', secretKey: 'Secret key', sessionToken: 'Session token (optional)',
    secretHint: 'Leave secret fields empty to keep their saved values.', secretSaved: 'Saved', secretSavedPlaceholder: 'Saved — leave empty to keep',
    credentialsUnavailable: 'Host credential provider is unavailable; new secrets cannot be saved.',
    keep: 'Backups to keep', interval: 'Automatic sync interval (minutes; 0 = manual only)',
    intervalOff: 'Off', interval15m: '15m', interval1h: '1h', interval6h: '6h', interval24h: '24h',
    saveRemote: 'Save destination', clearRemote: 'Remove destination', confirmClearRemote: 'Confirm removal',
    unsavedChanges: 'Unsaved changes',
    testRemote: 'Test connection', pushRemote: 'Back up now', pullLatestRemote: 'Preview latest', listRemote: 'Refresh list',
    downloadRemote: 'Download', previewRemote: 'Preview restore', deleteRemote: 'Delete', confirmDeleteRemote: 'Confirm deletion', cancelRemote: 'Cancel',
    noBackups: 'No remote backups found yet.',
    noMatchingBackups: 'No backups match the current filter.',
    remoteSearchPlaceholder: 'Filter backups by date or filename…',
    remoteLatestBadge: 'Latest',
    remoteSaved: 'Destination saved.', remoteCleared: 'Destination removed.', remotePassed: 'Destination connection verified.', remotePushed: 'Backup uploaded and verified.',
    remoteDeleted: 'Backup deleted.', remoteBusy: 'Running remote operation…', remoteNever: 'No backup has run yet.',
    remoteLast: 'Last sync', remoteNext: 'Next auto sync', remoteManual: 'Manual sync only', remoteFailed: 'Last sync failed',
    remoteRetentionFailed: 'The new backup was verified, but old backups could not all be removed.',
    remoteComponents: 'Components for remote backups', remoteUnconfigured: 'Choose a cloud provider below and save your destination to start syncing.',
    remotePreviewHint: 'Preview restore uses the scope checkboxes selected in the Local & Recovery tab.',
    remoteBackupsTitle: 'Cloud backup history',
  },
  zh: {
    destination: '目标设置',
    remote: '云端同步与远程备份',
    remoteIntro: '支持 GitHub 仓库、WebDAV 与 S3 兼容存储。所有令牌与密钥由宿主凭据服务加密保管，自动同步默认排除未加密凭据。',
    kind: '同步方式',
    kindGithub: 'GitHub 仓库', kindGithubDesc: '私有仓库 Releases 或目录分支',
    kindWebdav: 'WebDAV', kindWebdavDesc: '坚果云、Nextcloud、NAS 等',
    kindS3: 'S3 兼容存储', kindS3Desc: 'AWS S3、R2、MinIO、OSS 等',
    githubMode: 'GitHub 存储模式',
    githubModeReleases: 'Releases 附件模式（推荐）',
    githubModeReleasesDesc: '二进制直传无 Base64 膨胀，删除旧备份真正释放空间，零 Git 提交历史垃圾。',
    githubModeContents: '仓库目录分支模式',
    githubModeContentsDesc: '作为文件提交到指定分支目录，可在 GitHub 网页直接浏览，缺失分支自动创建。',
    endpoint: 'HTTPS 地址', githubEndpoint: 'GitHub API 地址',
    prefix: '备份目录', releaseTag: 'Release 标签名',
    bucket: '存储桶', region: '区域', pathStyle: '使用 S3 路径形式地址',
    repo: '仓库（owner/repo）', branch: '分支', token: '个人访问令牌（PAT）',
    githubHint: '强烈建议使用私有仓库，并配置具有 Contents（读/写）权限的 Fine-grained PAT。首次同步时若仓库为空、分支或 Release 尚未创建将自动初始化。',
    username: '用户名', password: '密码', accessKey: '访问密钥标识', secretKey: '访问密钥', sessionToken: '临时令牌（可选）',
    secretHint: '密钥或令牌输入框留空时自动保留已保存的值。', secretSaved: '已保存', secretSavedPlaceholder: '已保存 · 留空保持不变',
    credentialsUnavailable: '宿主凭据服务不可用，当前无法保存新的密钥或令牌。',
    keep: '保留备份数量', interval: '自动同步间隔（分钟，0 表示仅手动）',
    intervalOff: '关闭', interval15m: '15分钟', interval1h: '1小时', interval6h: '6小时', interval24h: '24小时',
    saveRemote: '保存目标', clearRemote: '移除目标', confirmClearRemote: '确认移除',
    unsavedChanges: '有未保存更改',
    testRemote: '测试连接', pushRemote: '立即备份', pullLatestRemote: '拉取最新预览', listRemote: '刷新备份列表',
    downloadRemote: '下载', previewRemote: '预览恢复', deleteRemote: '删除', confirmDeleteRemote: '确认删除', cancelRemote: '取消',
    noBackups: '云端暂无备份记录。',
    noMatchingBackups: '没有匹配当前筛选条件的备份。',
    remoteSearchPlaceholder: '按日期或文件名筛选备份…',
    remoteLatestBadge: '最新',
    remoteSaved: '目标已保存。', remoteCleared: '远程目标已移除。', remotePassed: '云端目标连接验证通过。', remotePushed: '备份已上传并通过 SHA-256 回读校验。',
    remoteDeleted: '远端备份已删除。', remoteBusy: '正在执行云端操作…', remoteNever: '尚未执行过同步。',
    remoteLast: '最近同步', remoteNext: '下次自动同步', remoteManual: '仅手动同步', remoteFailed: '最近一次同步失败',
    remoteRetentionFailed: '新备份已通过校验，但未能清理全部过期备份。',
    remoteComponents: '远程备份内容', remoteUnconfigured: '请在下方选择同步服务商并保存目标配置，以启用云端同步。',
    remotePreviewHint: '“预览恢复”将按「本地备份与恢复」中勾选的备份范围生成恢复预览。',
    remoteBackupsTitle: '云端备份历史',
  },
}
const API = '/api/local-user-data.remote.'
const GITHUB_DEFAULT_ENDPOINT = 'https://api.github.com'
const INTERVAL_PRESETS = [
  { minutes: 0, key: 'intervalOff' },
  { minutes: 15, key: 'interval15m' },
  { minutes: 60, key: 'interval1h' },
  { minutes: 360, key: 'interval6h' },
  { minutes: 1440, key: 'interval24h' },
]
const h = React.createElement

function defaultConfig(kind = 'github') {
  return {
    kind,
    githubMode: 'releases',
    endpoint: kind === 'github' ? GITHUB_DEFAULT_ENDPOINT : '',
    repo: '',
    branch: 'main',
    prefix: 'dsh-backups',
    bucket: '',
    region: 'us-east-1',
    forcePathStyle: false,
    keep: 20,
    intervalMs: 0,
    components: ['profile', 'settings'],
  }
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function parseBackupDate(name) {
  const match = /^dsh-user-data-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.(\d{3})Z-/.exec(name)
  if (!match) return null
  const date = new Date(`${match[1]}T${match[2]}:${match[3]}:${match[4]}.${match[5]}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

function targetSummary(config) {
  if (!config) return ''
  if (config.kind === 'github') {
    return config.githubMode === 'releases'
      ? `${config.repo} · Release: ${config.prefix}`
      : `${config.repo}@${config.branch} / ${config.prefix}`
  }
  if (config.kind === 's3') return `${config.bucket} / ${config.prefix}`
  try { return `${new URL(config.endpoint).host} / ${config.prefix}` } catch { return `${config.endpoint} / ${config.prefix}` }
}

function isDirty(draft, saved, secrets) {
  if (Object.values(secrets).some(value => typeof value === 'string' && value.length > 0)) return true
  if (!saved) return Boolean((draft.kind !== 'github' && draft.endpoint) || draft.repo || draft.bucket)
  if (draft.kind !== saved.kind) return true
  const baseKeys = ['endpoint', 'prefix', 'keep', 'intervalMs']
  const providerKeys = draft.kind === 'github'
    ? ['githubMode', 'repo', 'branch']
    : draft.kind === 's3'
      ? ['bucket', 'region']
      : []
  for (const key of [...baseKeys, ...providerKeys]) {
    if ((draft[key] ?? '') !== (saved[key] ?? '')) return true
  }
  if (draft.kind === 's3' && Boolean(draft.forcePathStyle) !== Boolean(saved.forcePathStyle)) return true
  const a = [...(draft.components ?? [])].sort().join(',')
  const b = [...(saved.components ?? [])].sort().join(',')
  return a !== b
}

export function RemoteSection({ t, disabled, canPreview = true, parameters, onPreview, onBusy, onStatusChange }) {
  const [status, setStatus] = useState(null)
  const [config, setConfig] = useState(() => defaultConfig('github'))
  const [keepInput, setKeepInput] = useState('20')
  const [intervalInput, setIntervalInput] = useState('0')
  const [secrets, setSecrets] = useState({})
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [items, setItems] = useState(null)
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [clearing, setClearing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const controller = useRef(null)
  const download = useRef(null)

  const syncStatus = value => {
    setStatus(value)
    onStatusChange?.(value)
  }

  const call = async (action, signal, body) => {
    const response = await fetch(API + action, { signal, credentials: 'same-origin', ...(body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) })
    if (response.headers.get('content-type')?.startsWith('application/zip') && response.ok) return response.blob()
    let result = null
    try { result = await response.json() } catch { /* Non-JSON proxy or gateway error response. */ }
    if (!response.ok) throw new Error(result?.error ?? `HTTP ${response.status}`)
    return result
  }

  const hydrate = saved => {
    const next = { ...defaultConfig(saved.kind), ...saved }
    setConfig(next)
    setKeepInput(String(next.keep ?? 20))
    setIntervalInput(String(Math.round((next.intervalMs ?? 0) / 60000)))
  }

  useEffect(() => {
    const abort = new AbortController()
    void call('status', abort.signal).then(value => {
      if (abort.signal.aborted) return
      syncStatus(value)
      if (value.config !== null) {
        hydrate(value.config)
        setDetailsOpen(false)
      } else {
        setDetailsOpen(true)
      }
    }).catch(failure => { if (!abort.signal.aborted) setError(failure.message) })
    return () => { abort.abort(); controller.current?.abort(); if (download.current) URL.revokeObjectURL(download.current) }
  }, [])

  const run = async task => {
    if (controller.current !== null || disabled) return
    const abort = new AbortController()
    controller.current = abort
    setBusy(true); onBusy(true); setError(null); setMessage(null)
    try {
      await task(abort.signal)
    } catch (failure) {
      if (!abort.signal.aborted) setError(failure.message)
    } finally {
      if (!abort.signal.aborted) {
        try {
          const value = await call('status', abort.signal)
          if (!abort.signal.aborted) syncStatus(value)
        } catch { /* Preserve primary action error if status refresh also fails. */ }
      }
      controller.current = null
      if (!abort.signal.aborted) { setBusy(false); onBusy(false) }
    }
  }

  const switchKind = nextKind => {
    setSecrets({})
    setConfig(prev => ({
      ...prev,
      kind: nextKind,
      githubMode: prev.githubMode || 'releases',
      endpoint: nextKind === 'github'
        ? (prev.kind === 'github' && prev.endpoint ? prev.endpoint : GITHUB_DEFAULT_ENDPOINT)
        : (prev.endpoint === GITHUB_DEFAULT_ENDPOINT ? '' : prev.endpoint),
      branch: prev.branch || 'main',
      region: prev.region || 'us-east-1',
    }))
  }

  const field = (key, { type = 'text', secret = false, labelKey = key, placeholder = '' } = {}) => {
    const savedRef = secret && Boolean(config[`${key}Ref`])
    return h('label', { key, className: 'local-user-data-field' },
      h('span', { className: 'local-user-data-field-label' },
        t(labelKey),
        savedRef ? h('span', { className: 'local-user-data-pill local-user-data-pill-accent' }, t('secretSaved')) : null),
      h('input', {
        type,
        placeholder: savedRef ? t('secretSavedPlaceholder') : placeholder,
        autoComplete: secret ? 'new-password' : 'off',
        value: secret ? secrets[key] ?? '' : config[key] ?? '',
        onChange: event => secret
          ? setSecrets({ ...secrets, [key]: event.target.value })
          : setConfig({ ...config, [key]: event.target.value }),
      }))
  }

  const action = (key, task, needsSaved = true, extraDisabled = false) => h(Button, {
    disabled: disabled || busy || extraDisabled || (needsSaved && !status?.config),
    onClick: () => void run(task),
  }, t(key))

  const dirty = isDirty(config, status?.config, secrets)
  const providerBadge = cfg => {
    if (!cfg) return ''
    if (cfg.kind === 'github') return cfg.githubMode === 'releases' ? 'GitHub Releases' : 'GitHub Branch'
    return cfg.kind === 's3' ? t('kindS3') : t('kindWebdav')
  }
  const ProviderIcon = status?.config?.kind === 'github' ? IconGithub : status?.config?.kind === 's3' ? IconDatabase : IconServer
  const providers = [
    { id: 'github', label: 'kindGithub', desc: 'kindGithubDesc', icon: IconGithub },
    { id: 'webdav', label: 'kindWebdav', desc: 'kindWebdavDesc', icon: IconServer },
    { id: 's3', label: 'kindS3', desc: 'kindS3Desc', icon: IconDatabase },
  ]
  const filteredItems = items === null ? null
    : search.trim() === ''
      ? items
      : items.filter(item => {
        const needle = search.trim().toLowerCase()
        const date = parseBackupDate(item.name)
        return item.name.toLowerCase().includes(needle) || (date && date.toLocaleString().toLowerCase().includes(needle))
      })

  return h('section', { className: 'local-user-data-card', 'aria-label': t('remote'), 'aria-busy': busy },
    h('div', { className: 'local-user-data-head-row' },
      h('div', { className: 'local-user-data-title-line' },
        h(IconCloudUpload),
        h('h3', null, t('remote')))),
    h('p', { className: 'local-user-data-hint' }, t('remoteIntro')),
    status?.credentialsAvailable === false ? h('p', { role: 'alert', className: 'local-user-data-feedback' }, h(IconAlert), t('credentialsUnavailable')) : null,

    // ── Cloud Sync Dashboard Summary ──
    status?.config ? h('div', { className: 'local-user-data-summary' },
      h('div', { className: 'local-user-data-summary-row' },
        h('span', { className: 'local-user-data-pill local-user-data-pill-accent' }, h(ProviderIcon), providerBadge(status.config)),
        h('span', { className: 'local-user-data-mono local-user-data-summary-target' }, targetSummary(status.config))),
      h('div', { className: 'local-user-data-summary-meta' },
        status.last === null
          ? t('remoteNever')
          : `${t('remoteLast')}: ${new Date(status.last.at).toLocaleString()}${status.last.success ? ` (${formatSize(status.last.bytes)})` : ` · ${t('remoteFailed')}`}`,
        ' · ',
        status.nextAt === null ? t('remoteManual') : `${t('remoteNext')}: ${new Date(status.nextAt).toLocaleString()}`),
      h('p', { className: 'local-user-data-actions' },
        action('pushRemote', async signal => {
          await call('run', signal, { action: 'push' })
          if (signal.aborted) return
          setMessage('remotePushed')
          try {
            const list = await call('run', signal, { action: 'list' })
            if (!signal.aborted) setItems(list)
          } catch { /* Push already succeeded and is reflected in status. */ }
        }),
        action('pullLatestRemote', async signal => {
          const value = await call('run?' + parameters(), signal, { action: 'preview-latest' })
          if (!signal.aborted) onPreview(value, value.sourceName ?? 'latest')
        }, true, !canPreview),
        action('listRemote', async signal => { const value = await call('run', signal, { action: 'list' }); if (!signal.aborted) setItems(value) }),
        action('testRemote', async signal => { await call('run', signal, { action: 'test' }); if (!signal.aborted) setMessage('remotePassed') })))
      : h('p', { className: 'local-user-data-hint' }, t('remoteUnconfigured')),

    // ── Destination Configuration Panel ──
    h('details', { className: 'local-user-data-destination', open: detailsOpen, onToggle: event => setDetailsOpen(event.currentTarget.open) },
      h('summary', null,
        h('span', null, t('destination')),
        dirty ? h('span', { className: 'local-user-data-pill local-user-data-pill-warn' }, t('unsavedChanges')) : null),
      h('fieldset', { disabled: disabled || busy },
        // Visual Provider Cards
        h('div', { className: 'local-user-data-provider-grid', role: 'radiogroup', 'aria-label': t('kind') },
          ...providers.map(provider => h('label', {
            key: provider.id,
            className: `local-user-data-provider-card ${config.kind === provider.id ? 'is-selected' : ''}`,
          },
            h('input', {
              type: 'radio',
              name: 'remote-provider-kind',
              value: provider.id,
              checked: config.kind === provider.id,
              className: 'local-user-data-sr-only',
              onChange: () => switchKind(provider.id),
            }),
            h('span', { className: 'local-user-data-provider-head' }, h(provider.icon), h('strong', null, t(provider.label))),
            h('span', { className: 'local-user-data-option-desc' }, t(provider.desc))))),

        config.kind === 'github'
          ? h(React.Fragment, null,
            h('div', { className: 'local-user-data-mode-grid', role: 'radiogroup', 'aria-label': t('githubMode') },
              h('label', { className: `local-user-data-mode-card ${config.githubMode === 'releases' ? 'is-selected' : ''}` },
                h('input', {
                  type: 'radio', name: 'github-sync-mode', value: 'releases',
                  checked: config.githubMode === 'releases', className: 'local-user-data-sr-only',
                  onChange: () => setConfig(prev => ({ ...prev, githubMode: 'releases' })),
                }),
                h('span', { className: 'local-user-data-provider-head' }, h(IconTag), h('strong', null, t('githubModeReleases'))),
                h('span', { className: 'local-user-data-option-desc' }, t('githubModeReleasesDesc'))),
              h('label', { className: `local-user-data-mode-card ${config.githubMode !== 'releases' ? 'is-selected' : ''}` },
                h('input', {
                  type: 'radio', name: 'github-sync-mode', value: 'contents',
                  checked: config.githubMode !== 'releases', className: 'local-user-data-sr-only',
                  onChange: () => setConfig(prev => ({ ...prev, githubMode: 'contents' })),
                }),
                h('span', { className: 'local-user-data-provider-head' }, h(IconBranch), h('strong', null, t('githubModeContents'))),
                h('span', { className: 'local-user-data-option-desc' }, t('githubModeContentsDesc')))),
            field('repo', { placeholder: 'username/dsh-backups' }),
            field('branch', { placeholder: 'main' }),
            field('prefix', { labelKey: config.githubMode === 'releases' ? 'releaseTag' : 'prefix', placeholder: 'dsh-backups' }),
            field('token', { type: 'password', secret: true, placeholder: 'github_pat_…' }),
            field('endpoint', { type: 'url', labelKey: 'githubEndpoint', placeholder: GITHUB_DEFAULT_ENDPOINT }),
            h('p', { className: 'local-user-data-hint' }, t('githubHint')))
          : config.kind === 'webdav'
            ? h(React.Fragment, null,
              field('endpoint', { type: 'url', placeholder: 'https://dav.example.com/remote.php/dav/files/user' }),
              field('prefix', { placeholder: 'dsh-backups' }),
              field('username', { type: 'text', secret: true }),
              field('password', { type: 'password', secret: true }))
            : h(React.Fragment, null,
              field('endpoint', { type: 'url', placeholder: 'https://s3.amazonaws.com' }),
              field('bucket', { placeholder: 'my-dsh-backups' }),
              field('region', { placeholder: 'us-east-1' }),
              field('prefix', { placeholder: 'dsh-backups' }),
              field('accessKey', { type: 'password', secret: true }),
              field('secretKey', { type: 'password', secret: true }),
              field('sessionToken', { type: 'password', secret: true }),
              h('label', { className: 'local-user-data-check' },
                h('input', { type: 'checkbox', checked: config.forcePathStyle === true, onChange: event => setConfig({ ...config, forcePathStyle: event.target.checked }) }),
                ' ', t('pathStyle'))),

        h('p', { className: 'local-user-data-hint' }, t('secretHint')),
        h('label', { className: 'local-user-data-field' },
          h('span', { className: 'local-user-data-field-label' }, t('keep')),
          h('input', { type: 'number', min: 1, max: 1000, value: keepInput, onChange: event => {
            const raw = event.target.value
            setKeepInput(raw)
            const parsed = Number.parseInt(raw, 10)
            if (Number.isInteger(parsed)) setConfig(prev => ({ ...prev, keep: parsed }))
          } })),
        h('div', { className: 'local-user-data-field' },
          h('label', { className: 'local-user-data-field' },
            h('span', { className: 'local-user-data-field-label' }, t('interval')),
            h('input', { type: 'number', min: 0, max: 43200, value: intervalInput, onChange: event => {
              const raw = event.target.value
              setIntervalInput(raw)
              const parsed = Number.parseInt(raw, 10)
              if (Number.isInteger(parsed) && parsed >= 0) setConfig(prev => ({ ...prev, intervalMs: parsed * 60000 }))
            } })),
          h('div', { className: 'local-user-data-presets' }, ...INTERVAL_PRESETS.map(preset => h('button', {
            key: preset.minutes,
            type: 'button',
            className: `local-user-data-chip ${Math.round((config.intervalMs ?? 0) / 60000) === preset.minutes ? 'is-active' : ''}`,
            onClick: () => { setIntervalInput(String(preset.minutes)); setConfig(prev => ({ ...prev, intervalMs: preset.minutes * 60000 })) },
          }, t(preset.key))))),
        h('fieldset', { className: 'local-user-data-checks' }, h('legend', null, t('remoteComponents')),
          ...['profile', 'settings', 'sessions'].map(component => h('label', { key: component, className: 'local-user-data-check' },
            h('input', { type: 'checkbox', checked: config.components.includes(component), onChange: event => setConfig({ ...config, components: event.target.checked ? [...config.components, component] : config.components.filter(value => value !== component) }) }),
            ' ', t(component))))),
      h('p', { className: 'local-user-data-actions local-user-data-destination-footer' },
        action('saveRemote', async signal => {
          const parsedKeep = /^\d+$/.test(keepInput.trim()) ? Number.parseInt(keepInput.trim(), 10) : -1
          const parsedInterval = /^\d+$/.test(intervalInput.trim()) ? Number.parseInt(intervalInput.trim(), 10) * 60000 : -1
          const payload = { ...config, keep: parsedKeep, intervalMs: parsedInterval }
          const value = await call('save', signal, { config: payload, secrets })
          if (!signal.aborted) {
            hydrate(value.config)
            setSecrets({})
            setItems(null)
            setSearch('')
            setClearing(false)
            setDetailsOpen(false)
            setMessage('remoteSaved')
          }
        }, false),
        status?.config ? (clearing
          ? h(React.Fragment, null,
            action('confirmClearRemote', async signal => {
              await call('clear', signal, {})
              if (!signal.aborted) {
                setConfig(defaultConfig('github'))
                setKeepInput('20')
                setIntervalInput('0')
                setSecrets({})
                setItems(null)
                setSearch('')
                setClearing(false)
                setDetailsOpen(true)
                setMessage('remoteCleared')
              }
            }),
            h(Button, { disabled: disabled || busy, onClick: () => setClearing(false) }, t('cancelRemote')))
          : h(Button, { disabled: disabled || busy, onClick: () => setClearing(true) }, t('clearRemote'))) : null)),

    status?.last?.retentionFailed ? h('p', { role: 'status', className: 'local-user-data-callout-warn' }, h(IconAlert), t('remoteRetentionFailed')) : null,
    busy ? h('p', { role: 'status', className: 'local-user-data-feedback' }, h(IconRefresh, { className: 'local-user-data-icon local-user-data-spin' }), t('remoteBusy')) : null,
    message ? h('p', { role: 'status', className: 'local-user-data-feedback' }, h(IconCheck), t(message)) : null,
    error ? h('p', { role: 'alert', className: 'local-user-data-feedback' }, h(IconAlert), `${t('failed')}: ${error}`) : null,

    // ── Cloud Backup History List ──
    items?.length === 0 ? h('p', { className: 'local-user-data-empty' }, t('noBackups')) : null,
    items !== null && items.length > 0 ? h('div', { className: 'local-user-data-history' },
      h('div', { className: 'local-user-data-head-row' },
        h('div', { className: 'local-user-data-title-line' },
          h(IconCloudDownload),
          h('h4', null, t('remoteBackupsTitle')),
          h('span', { className: 'local-user-data-pill' }, items.length)),
        (items.length >= 3 || search.length > 0) ? h('div', { className: 'local-user-data-search' },
          h(IconSearch),
          h('input', {
            type: 'search',
            placeholder: t('remoteSearchPlaceholder'),
            value: search,
            onChange: event => setSearch(event.target.value),
          })) : null),
      h('p', { className: 'local-user-data-hint' }, t('remotePreviewHint')),
      filteredItems.length === 0
        ? h('p', { className: 'local-user-data-empty' }, t('noMatchingBackups'))
        : h('ul', { className: 'local-user-data-remote-list' }, ...filteredItems.map((item, idx) => {
        const parsedDate = parseBackupDate(item.name)
        const isLatest = idx === 0 && search.trim() === ''
        return h('li', { key: item.name, className: 'local-user-data-remote-item' },
          h('div', { className: 'local-user-data-remote-meta' },
            h('div', { className: 'local-user-data-title-line' },
              h('span', { className: 'local-user-data-remote-title' }, parsedDate ? parsedDate.toLocaleString() : item.name, ` · ${formatSize(item.bytes)}`),
              isLatest ? h('span', { className: 'local-user-data-pill local-user-data-pill-accent' }, t('remoteLatestBadge')) : null),
            parsedDate ? h('span', { className: 'local-user-data-remote-sub local-user-data-mono' }, item.name) : null),
          h('div', { className: 'local-user-data-actions' },
            action('previewRemote', async signal => {
              const value = await call('run?' + parameters(), signal, { action: 'preview', name: item.name })
              if (!signal.aborted) onPreview(value, item.name)
            }, true, !canPreview),
            action('downloadRemote', async signal => {
              const blob = await call('run', signal, { action: 'download', name: item.name })
              if (signal.aborted) return
              if (download.current) URL.revokeObjectURL(download.current)
              download.current = URL.createObjectURL(blob)
              const link = document.createElement('a')
              link.href = download.current; link.download = item.name; document.body.append(link); link.click(); link.remove()
            }),
            deleting === item.name ? h(React.Fragment, null,
              action('confirmDeleteRemote', async signal => { await call('run', signal, { action: 'delete', name: item.name }); if (!signal.aborted) { setDeleting(null); setItems(items.filter(value => value.name !== item.name)); setMessage('remoteDeleted') } }),
              h(Button, { disabled: disabled || busy, onClick: () => setDeleting(null) }, t('cancelRemote')))
              : h(Button, { disabled: disabled || busy, onClick: () => setDeleting(item.name) }, t('deleteRemote'))))
      }))) : null)
}
