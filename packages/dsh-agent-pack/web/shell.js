/*
 * @hongmaple0820/dsh-agent-pack · Universal Multi-Agent Workbench Shell
 *
 * 1. Implements the DSH client host contract (`window.__ModuleLoader__` + `ctx.slots`)
 *    so existing dsh-aihot / dsh-remote / dsh-wxmp / dsh-cicd client.js render natively.
 * 2. Provides a complete, humane Plugin Management & Multi-Agent Control Center:
 *    - Installed Plugins (search, filter, Switch, tool profiles, detail/config drawer, safe uninstall modal)
 *    - Discover & Install (curated catalog with workspace restore + npm install + local dev link)
 *    - Updates & Auto-Update (check updates, semantic badges, 1-click update + offline rollback, policy, audit log)
 *    - Multi-Agent Setup (Antigravity, Claude Code, Codex, ZCode — All-in-One or dynamic Single-Plugin snippets + export)
 */
(() => {
  const React = window.React
  const ReactDOM = window.ReactDOM
  const h = React.createElement
  const { useCallback, useEffect, useMemo, useRef, useState } = React

  // ---- 1. DSH Client ModuleLoader & Slot Host Shim ----
  const registeredMainPanels = new Map() // pluginId or slot key -> Component
  const registeredSidebarItems = new Map()
  const loadedPlugins = new Map()
  const inFlightLoads = new Map()
  const slotListeners = new Set()

  function notifySlots() {
    for (const fn of slotListeners) fn()
  }

  function hostRequire(name) {
    if (name === 'react') return React
    if (name === 'react-dom') return ReactDOM
    throw new Error(`[dsh-agent-pack shell] unsupported client module: ${name}`)
  }

  function createClientCtx(pluginId) {
    const disposers = []
    function track(handle) {
      const fn = typeof handle === 'function' ? handle : (handle?.dispose ? () => handle.dispose() : null)
      if (!fn) return () => {}
      disposers.push(fn)
      return () => {
        const idx = disposers.indexOf(fn)
        if (idx >= 0) disposers.splice(idx, 1)
        try { fn() } catch { /* ignore */ }
      }
    }
    const slots = {
      inject(_name, fn) {
        if (typeof fn === 'function') return track(fn())
        return () => {}
      },
      register(meta, component) {
        if (meta?.name === 'main' && meta.key) {
          // Bind under both declared slot key and active pluginId (supports custom plugin IDs).
          registeredMainPanels.set(meta.key, component)
          if (pluginId && pluginId !== meta.key) registeredMainPanels.set(pluginId, component)
          notifySlots()
          return () => {
            if (registeredMainPanels.get(meta.key) === component) registeredMainPanels.delete(meta.key)
            if (pluginId && registeredMainPanels.get(pluginId) === component) registeredMainPanels.delete(pluginId)
            notifySlots()
          }
        }
        if (meta?.name === 'sidebar.panellist' && meta.id) {
          registeredSidebarItems.set(meta.id, { meta, Icon: component })
          notifySlots()
          return () => {
            if (registeredSidebarItems.get(meta.id)?.Icon === component) {
              registeredSidebarItems.delete(meta.id)
              notifySlots()
            }
          }
        }
        return () => {}
      },
    }

    const ctx = {
      slots,
      effect(fn) {
        if (typeof fn !== 'function') return () => {}
        return track(fn())
      },
      inject() { return () => {} },
      get(name) { return name === 'slots' ? slots : undefined },
    }
    return { ctx, disposers, pluginId }
  }

  let pendingLoaderId = null
  let pendingLoaderError = null

  window.__ModuleLoader__ = {
    load(spec) {
      if (!spec || typeof spec.factory !== 'function') return
      const targetId = pendingLoaderId || spec.id
      const { ctx, disposers } = createClientCtx(targetId)
      try {
        const mod = spec.factory(hostRequire)
        if (mod && typeof mod.apply === 'function') {
          mod.apply(ctx)
          loadedPlugins.set(targetId, { disposers, moduleId: spec.id })
        }
      } catch (err) {
        for (const d of disposers.reverse()) {
          try { d() } catch { /* ignore */ }
        }
        pendingLoaderError = err
        console.error('[dsh-agent-pack shell] failed to apply client module', spec.id, err)
      }
    },
  }

  function ensurePluginClientLoaded(pluginId) {
    if (loadedPlugins.has(pluginId) && registeredMainPanels.has(pluginId)) return Promise.resolve(true)
    if (inFlightLoads.has(pluginId)) return inFlightLoads.get(pluginId)
    const p = (async () => {
      const res = await fetch(`/plugins/${encodeURIComponent(pluginId)}/client.js`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`Failed to fetch client.js for ${pluginId} (${res.status})`)
      const code = await res.text()
      pendingLoaderId = pluginId
      pendingLoaderError = null
      try {
        const fn = new Function(code)
        fn()
      } finally {
        pendingLoaderId = null
      }
      if (pendingLoaderError) {
        const err = pendingLoaderError
        pendingLoaderError = null
        throw err
      }
      if (!registeredMainPanels.has(pluginId)) {
        throw new Error(`Plugin "${pluginId}" client.js loaded, but did not register a main visual panel.`)
      }
      return true
    })().finally(() => {
      inFlightLoads.delete(pluginId)
    })
    inFlightLoads.set(pluginId, p)
    return p
  }

  function unloadPluginClient(pluginId) {
    const rec = loadedPlugins.get(pluginId)
    if (!rec) return
    loadedPlugins.delete(pluginId)
    for (const d of rec.disposers.reverse()) {
      try { d() } catch { /* ignore */ }
    }
    notifySlots()
  }

  // ---- 2. API Helpers ----
  async function apiGet(path) {
    const res = await fetch(path, { credentials: 'same-origin' })
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || `HTTP ${res.status}`)
      err.status = res.status
      throw err
    }
    return data
  }

  async function apiPost(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        'x-agent-pack-csrf': '1',
      },
      body: JSON.stringify(body || {}),
    })
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || `HTTP ${res.status}`)
      err.status = res.status
      throw err
    }
    return data
  }

  function formatRelativeTime(iso, lang) {
    if (!iso) return lang === 'en' ? 'Never' : '从未检查'
    const diff = Date.now() - new Date(iso).getTime()
    if (!Number.isFinite(diff) || diff < 0) return iso
    const sec = Math.floor(diff / 1000)
    if (sec < 60) return lang === 'en' ? 'Just now' : '刚刚'
    const min = Math.floor(sec / 60)
    if (min < 60) return lang === 'en' ? `${min}m ago` : `${min} 分钟前`
    const hr = Math.floor(min / 60)
    if (hr < 24) return lang === 'en' ? `${hr}h ago` : `${hr} 小时前`
    const day = Math.floor(hr / 24)
    return lang === 'en' ? `${day}d ago` : `${day} 天前`
  }

  // ---- 3. Full Bilingual Dictionary ----
  const I18N = {
    zh: {
      brandSub: '多 Agent 插件化工作台',
      navControl: '管理中心',
      navPanels: '可视化工作台',
      navHub: '插件与更新中心',
      tabInstalled: '已安装',
      tabStore: '商店与安装',
      tabUpdates: '更新与自动更新',
      tabAgents: '多 Agent 接入',
      kpiRunning: '运行中插件',
      kpiTools: 'MCP 暴露工具',
      kpiUpdates: '可用更新',
      kpiAuto: '自动更新策略',
      kpiAllLatest: '全部已是最新',
      kpiTokenEst: (n) => `约 ~${Math.max(1, Math.round(n * 0.25))}k context tokens`,
      searchPlaceholder: '搜索已安装插件名称、包名或功能…',
      filterAll: '全部',
      filterActive: '运行中',
      filterUpdates: '有更新',
      filterDisabled: '已停用',
      resetFilters: '清除筛选条件',
      noMatch: '没有符合当前搜索或筛选条件的插件。',
      noInstalled: '尚未安装任何插件，请前往商店安装。',
      srcWorkspace: '工作区内置',
      srcNpm: 'npm 安装',
      srcLocal: '本地链接',
      profileCore: '精简 (core)',
      profileFull: '完整 (full)',
      profileWorkbench: '仅面板 (0 工具)',
      openPanel: '打开面板 →',
      enableInHub: '前往启用',
      mcpOnlyTag: '仅 MCP 工具',
      configure: '配置',
      reload: '重载',
      uninstall: '卸载',
      updateNow: '立即更新',
      updating: '更新中…',
      checkUpdates: '检查更新',
      checking: '检查中…',
      updateAll: '一键更新全部',
      storeCatalogTitle: '精选官方插件目录',
      storeCustomTitle: '安装自定义插件',
      installNpmTab: '从 npm 安装',
      installLocalTab: '挂载本地目录（开发）',
      npmSpecPlaceholder: '例如：@hongmaple0820/dsh-aihot 或 @scope/pkg@1.2.0',
      customIdPlaceholder: '自定义 ID（留空自动推导）',
      localPathPlaceholder: '输入包含 index.js 的插件绝对目录路径',
      installBtn: '从 npm 安装',
      restoreWorkspaceBtn: '恢复工作区内置版',
      installLocalBtn: '立即挂载',
      installing: '安装中…',
      installedTag: '已安装',
      localHint: '开发调试模式：仅挂载引用，不复制源码；卸载时绝不删除磁盘源码。',
      npmHint: '隔离安装至独立版本槽（启用 --ignore-scripts 防供应链脚本风险），支持版本校验与失败秒级回滚。',
      registryLabel: 'npm 镜像源',
      autoUpdateTitle: '自动更新设置',
      autoEnableLabel: '启用后台定时检查',
      policyNotify: '仅检查并提醒（推荐）',
      policyNotifyDesc: '后台定时检查新版本并在侧栏红点提示，由你确认后再升级（单插件设为「强制自动」仍会生效）。',
      policyMinor: '自动更新补丁与小版本',
      policyMinorDesc: 'patch / minor 自动平滑更新（失败秒级回滚），major 大版本保留人工确认。',
      policyAll: '全部自动更新',
      policyAllDesc: '检测到任意新版本自动更新并在异常时回滚至旧版。',
      intervalLabel: '检查频率',
      intervalOpt: (h) => `每 ${h} 小时`,
      saveSettings: '保存策略',
      unsavedChanges: '有未保存更改',
      historyTitle: '最近安装 / 更新 / 卸载记录',
      historyEmpty: '暂无生命周期操作记录。',
      noUpdatesTitle: '所有已安装插件均已是最新版本',
      noUpdatesSub: (t) => `上次检查：${t}。你可以随时点击「检查更新」或开启后台定时检查。`,
      hostModeAll: '全家桶（共用全部启用插件）',
      hostModeSingle: '单插件按需接入（省 Token）',
      copyBtn: '复制配置',
      copied: '已复制到剪贴板',
      exportBtn: '导出 4 宿主 × 5 插件包',
      drawerTools: '注册工具清单',
      drawerAutoPolicy: '单插件自动更新策略',
      policyInherit: '跟随全局策略',
      policyForceOn: '总是允许自动更新',
      policyForceOff: '锁定版本（不自动更新）',
      drawerConfig: '插件运行配置 (JSON)',
      saveConfig: '保存并重载插件',
      uninstallTitle: (name) => `确认卸载「${name}」？`,
      uninstallNpmBody: '此操作会先释放该插件的工具、路由与连接，并从隔离安装目录彻底移除对应 npm 版本槽。',
      uninstallSrcBody: '此操作仅将插件从工作台移除并释放内存资源，绝不会删除你的磁盘源码目录，随时可在商店重新恢复或挂载。',
      purgeDataLabel: '同时清除该插件在本地保存的 SQLite 数据（不可恢复）',
      cancel: '取消',
      confirmUninstall: '确认卸载',
      authRequiredTitle: '需要本地会话认证',
      authRequiredBody: '为保护本机 SSH、CI/CD 与插件管理权限，请通过 CLI 启动认证工作台，或在任意 Agent 中调用 agent_pack_open_panel：',
      loadingWorkbench: '正在连接本地工作台…',
      loadingPanel: '正在加载插件前端模块…',
      panelDisabledHint: '该插件当前未启用，请先在插件中心打开开关。',
      panelNoUiHint: '该插件为纯 MCP / 后端工具插件，未提供独立可视化面板。',
      panelNotFoundHint: '未找到该插件，可能已被卸载。',
      backToHub: '返回插件中心',
      refreshBtn: '刷新',
    },
    en: {
      brandSub: 'Multi-Agent Plugin Workbench',
      navControl: 'Control Center',
      navPanels: 'Visual Panels',
      navHub: 'Plugins & Updates',
      tabInstalled: 'Installed',
      tabStore: 'Store & Install',
      tabUpdates: 'Updates & Auto-Update',
      tabAgents: 'Agent Setup',
      kpiRunning: 'Active Plugins',
      kpiTools: 'Exposed MCP Tools',
      kpiUpdates: 'Updates Available',
      kpiAuto: 'Auto-Update Policy',
      kpiAllLatest: 'All up to date',
      kpiTokenEst: (n) => `~${Math.max(1, Math.round(n * 0.25))}k context tokens`,
      searchPlaceholder: 'Search installed plugins by name, package, or description…',
      filterAll: 'All',
      filterActive: 'Active',
      filterUpdates: 'Updates',
      filterDisabled: 'Disabled',
      resetFilters: 'Reset Filters',
      noMatch: 'No plugins match the current search or filter.',
      noInstalled: 'No plugins installed yet. Visit the Store to install.',
      srcWorkspace: 'Workspace',
      srcNpm: 'npm',
      srcLocal: 'Local Link',
      profileCore: 'Core (lean)',
      profileFull: 'Full (all)',
      profileWorkbench: 'Panel only (0)',
      openPanel: 'Open Panel →',
      enableInHub: 'Enable',
      mcpOnlyTag: 'MCP Only',
      configure: 'Configure',
      reload: 'Reload',
      uninstall: 'Uninstall',
      updateNow: 'Update Now',
      updating: 'Updating…',
      checkUpdates: 'Check Updates',
      checking: 'Checking…',
      updateAll: 'Update All',
      storeCatalogTitle: 'Official Plugin Catalog',
      storeCustomTitle: 'Install Custom Plugin',
      installNpmTab: 'Install from npm',
      installLocalTab: 'Mount Local Directory (Dev)',
      npmSpecPlaceholder: 'e.g. @hongmaple0820/dsh-aihot or @scope/pkg@1.2.0',
      customIdPlaceholder: 'Custom ID (optional)',
      localPathPlaceholder: 'Absolute path to plugin directory containing index.js',
      installBtn: 'Install from npm',
      restoreWorkspaceBtn: 'Restore Workspace Built-in',
      installLocalBtn: 'Mount Directory',
      installing: 'Installing…',
      installedTag: 'Installed',
      localHint: 'Dev link mode: mounts directory directly without copying. Uninstalling never deletes your source files.',
      npmHint: 'Installed into isolated version slots with --ignore-scripts, contract validation, and instant offline rollback.',
      registryLabel: 'npm Registry',
      autoUpdateTitle: 'Auto-Update Policy',
      autoEnableLabel: 'Enable scheduled background checks',
      policyNotify: 'Notify Only (Recommended)',
      policyNotifyDesc: 'Check in background and show badge notifications (plugins set to "Always Auto-Update" still auto-apply).',
      policyMinor: 'Auto Patch & Minor',
      policyMinorDesc: 'Automatically apply patch/minor upgrades with instant rollback; major upgrades require approval.',
      policyAll: 'Auto All Updates',
      policyAllDesc: 'Automatically apply all newer versions and roll back if mounting fails.',
      intervalLabel: 'Check Interval',
      intervalOpt: (h) => `Every ${h}h`,
      saveSettings: 'Save Policy',
      unsavedChanges: 'Unsaved changes',
      historyTitle: 'Recent Install / Update / Uninstall Activity',
      historyEmpty: 'No lifecycle events recorded yet.',
      noUpdatesTitle: 'All installed plugins are up to date',
      noUpdatesSub: (t) => `Last checked: ${t}. Click "Check Updates" anytime or enable background checks.`,
      hostModeAll: 'All-in-One Pack (shared enabled plugins)',
      hostModeSingle: 'Single-Plugin Mode (minimal tokens)',
      copyBtn: 'Copy Config',
      copied: 'Copied to clipboard',
      exportBtn: 'Export 4 Hosts × 5 Bundles',
      drawerTools: 'Registered Tools',
      drawerAutoPolicy: 'Per-Plugin Auto-Update Override',
      policyInherit: 'Follow Global Policy',
      policyForceOn: 'Always Auto-Update',
      policyForceOff: 'Pin Version (Never Auto-Update)',
      drawerConfig: 'Plugin Config (JSON)',
      saveConfig: 'Save & Reload',
      uninstallTitle: (name) => `Uninstall "${name}"?`,
      uninstallNpmBody: 'This disposes active tools, routes, and connections, then removes the isolated npm version slot.',
      uninstallSrcBody: 'This unmounts the plugin from Workbench without deleting your source files on disk. You can re-add it anytime.',
      purgeDataLabel: 'Also delete local SQLite data stored by this plugin (irreversible)',
      cancel: 'Cancel',
      confirmUninstall: 'Confirm Uninstall',
      authRequiredTitle: 'Local Session Authentication Required',
      authRequiredBody: 'To protect local SSH, CI/CD, and plugin administration, open Workbench via CLI or call agent_pack_open_panel from any Agent:',
      loadingWorkbench: 'Connecting to local Workbench…',
      loadingPanel: 'Loading plugin UI bundle…',
      panelDisabledHint: 'This plugin is disabled. Enable it in Plugins & Updates first.',
      panelNoUiHint: 'This plugin provides MCP/backend tools only and has no visual panel.',
      panelNotFoundHint: 'Plugin not found (it may have been uninstalled).',
      backToHub: 'Back to Plugins Hub',
      refreshBtn: 'Refresh',
    },
  }

  function parsePanelFromHash(hashValue) {
    const hash = String(hashValue || '')
    const panelMatch = /^#panel\/([a-z0-9_-]+)/i.exec(hash)
    if (panelMatch) return panelMatch[1]
    if (/^#\/projects(\/|$)/i.test(hash)) return 'cicd'
    const legacyMatch = /^#\/([a-z0-9_-]+)/i.exec(hash)
    if (legacyMatch) return legacyMatch[1]
    return 'plugins'
  }

  // ---- 4. Reusable UI Primitives ----
  function PluginAvatar({ plugin, size = 'md' }) {
    const [imgErr, setImgErr] = useState(false)
    useEffect(() => { setImgErr(false) }, [plugin.id, plugin.enabled])
    const letter = (plugin.id || '?').slice(0, 2).toUpperCase()
    const cls = size === 'sm' ? 'ap-nav-icon' : 'ap-plugin-avatar'
    if (plugin.hasIcon && plugin.enabled && !imgErr) {
      return h('span', { className: cls },
        h('img', {
          src: `/plugins/${encodeURIComponent(plugin.id)}/icon.svg`,
          alt: '',
          onError: () => setImgErr(true),
        }),
      )
    }
    return h('span', { className: cls }, letter)
  }

  function UninstallModal({ plugin, lang, busy, onCancel, onConfirm }) {
    const t = I18N[lang] || I18N.zh
    const [purgeData, setPurgeData] = useState(false)
    useEffect(() => {
      const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel() }
      window.addEventListener('keydown', onKey)
      return () => window.removeEventListener('keydown', onKey)
    }, [busy, onCancel])

    const title = plugin.title?.[lang] || plugin.title?.zh || plugin.id
    return h('div', {
      className: 'ap-backdrop',
      onClick: (e) => { if (e.target === e.currentTarget && !busy) onCancel() },
    },
      h('div', { className: 'ap-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ap-uninstall-title' },
        h('h2', { id: 'ap-uninstall-title' }, t.uninstallTitle(title)),
        h('p', null, plugin.sourceType === 'npm' ? t.uninstallNpmBody : t.uninstallSrcBody),
        h('div', { className: 'ap-badges' },
          h('span', { className: 'ap-badge' }, plugin.packageName),
          h('span', { className: 'ap-badge' }, `v${plugin.version}`),
          h('span', { className: 'ap-badge' }, plugin.sourceType === 'npm' ? t.srcNpm : plugin.sourceType === 'local' ? t.srcLocal : t.srcWorkspace),
        ),
        h('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer' } },
          h('input', { type: 'checkbox', checked: purgeData, disabled: busy, onChange: (e) => setPurgeData(e.target.checked) }),
          h('span', null, t.purgeDataLabel),
        ),
        h('div', { className: 'ap-modal-foot' },
          h('button', { type: 'button', className: 'ap-btn', disabled: busy, onClick: onCancel }, t.cancel),
          h('button', { type: 'button', className: 'ap-btn ap-btn-danger', disabled: busy, onClick: () => onConfirm(plugin.id, purgeData) },
            busy ? '…' : t.confirmUninstall),
        ),
      ),
    )
  }

  function PluginDetailDrawer({ plugin, lang, onClose, onSaveConfig, onChangeAutoPolicy }) {
    const t = I18N[lang] || I18N.zh
    const serverCfgJson = useMemo(() => JSON.stringify(plugin.config || {}, null, 2), [plugin.config])
    const [cfgText, setCfgText] = useState(serverCfgJson)
    const [cfgDirty, setCfgDirty] = useState(false)
    const [cfgErr, setCfgErr] = useState(null)
    const [saving, setSaving] = useState(false)
    const lastPluginIdRef = useRef(plugin.id)

    // Only reset editor when switching to a different plugin or when clean and server config changed.
    useEffect(() => {
      if (lastPluginIdRef.current !== plugin.id) {
        lastPluginIdRef.current = plugin.id
        setCfgText(serverCfgJson)
        setCfgDirty(false)
        setCfgErr(null)
      } else if (!cfgDirty) {
        setCfgText(serverCfgJson)
      }
    }, [plugin.id, serverCfgJson, cfgDirty])

    useEffect(() => {
      const onKey = (e) => { if (e.key === 'Escape') onClose() }
      window.addEventListener('keydown', onKey)
      return () => window.removeEventListener('keydown', onKey)
    }, [onClose])

    const handleSave = async () => {
      let parsed
      try {
        parsed = JSON.parse(cfgText || '{}')
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('JSON must be an object {}')
        }
      } catch (err) {
        setCfgErr(err.message)
        return
      }
      setCfgErr(null)
      setSaving(true)
      try {
        await onSaveConfig(plugin.id, parsed)
        setCfgDirty(false)
      } finally {
        setSaving(false)
      }
    }

    const tools = plugin.tools || []

    return h('div', {
      className: 'ap-backdrop',
      style: { justifyContent: 'flex-end' },
      onClick: (e) => { if (e.target === e.currentTarget) onClose() },
    },
      h('div', { className: 'ap-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ap-drawer-title' },
        h('div', { className: 'ap-drawer-head' },
          h('div', { className: 'ap-card-ident' },
            h(PluginAvatar, { plugin }),
            h('div', null,
              h('div', { id: 'ap-drawer-title', className: 'ap-card-title' }, plugin.title?.[lang] || plugin.title?.zh || plugin.id),
              h('div', { className: 'ap-card-pkg' }, `${plugin.packageName} · v${plugin.version}`),
            ),
          ),
          h('button', { type: 'button', className: 'ap-btn ap-btn-ghost', 'aria-label': 'Close drawer', onClick: onClose }, '✕'),
        ),
        h('div', { className: 'ap-drawer-body' },
          h('div', null,
            h('div', { className: 'ap-section-title' }, t.drawerAutoPolicy),
            h('select', {
              className: 'ap-select',
              style: { width: '100%' },
              'aria-label': t.drawerAutoPolicy,
              value: plugin.autoUpdate || 'inherit',
              onChange: (e) => onChangeAutoPolicy(plugin.id, e.target.value),
            },
              h('option', { value: 'inherit' }, t.policyInherit),
              h('option', { value: 'on' }, t.policyForceOn),
              h('option', { value: 'off' }, t.policyForceOff),
            ),
          ),

          h('div', null,
            h('div', { className: 'ap-section-title', style: { display: 'flex', justifyContent: 'space-between' } },
              h('span', null, t.drawerConfig),
              cfgDirty ? h('span', { style: { color: 'var(--dsw-alias-state-warn-primary)' } }, t.unsavedChanges) : null,
            ),
            h('textarea', {
              className: 'ap-textarea',
              'aria-label': t.drawerConfig,
              rows: 7,
              value: cfgText,
              onChange: (e) => { setCfgText(e.target.value); setCfgDirty(true); setCfgErr(null) },
            }),
            cfgErr ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '12px', marginTop: '4px' } }, cfgErr) : null,
            h('div', { style: { marginTop: '8px', display: 'flex', justifyContent: 'flex-end' } },
              h('button', { type: 'button', className: 'ap-btn ap-btn-primary', disabled: saving, onClick: handleSave },
                saving ? '…' : t.saveConfig),
            ),
          ),

          h('div', null,
            h('div', { className: 'ap-section-title' }, `${t.drawerTools} (${plugin.exposedTools}/${plugin.totalTools})`),
            h('div', { className: 'ap-list' },
              tools.map((tool) =>
                h('div', { key: tool.name, className: 'ap-list-row', style: { padding: '8px 10px' } },
                  h('div', { style: { minWidth: 0, flex: 1 } },
                    h('div', { style: { fontFamily: 'var(--ds-font-family-code)', fontSize: '12px', fontWeight: 600 } }, tool.name),
                    h('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } },
                      (tool.description || '').slice(0, 120)),
                  ),
                  h('div', { className: 'ap-badges' },
                    tool.isCore ? h('span', { className: 'ap-badge ap-badge-brand' }, 'core') : h('span', { className: 'ap-badge' }, 'full'),
                    tool.exposed ? h('span', { className: 'ap-badge ap-badge-ok' }, 'ON') : h('span', { className: 'ap-badge' }, 'OFF'),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    )
  }

  // ---- 5. Control Center (4 Sub-tabs) ----
  function ControlCenter({ status, lang, onRefresh, onOpenPanel, showToast }) {
    const t = I18N[lang] || I18N.zh
    const [tab, setTab] = useState('installed')
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState('all')
    const [busyIds, setBusyIds] = useState(() => new Set())
    const [checkingUpdates, setCheckingUpdates] = useState(false)
    const [updatingAll, setUpdatingAll] = useState(false)
    const [detailPluginId, setDetailPluginId] = useState(null)
    const [uninstallTarget, setUninstallTarget] = useState(null)

    const [installMode, setInstallMode] = useState('npm')
    const [npmSpec, setNpmSpec] = useState('')
    const [customId, setCustomId] = useState('')
    const [localPath, setLocalPath] = useState('')
    const [installingKey, setInstallingKey] = useState(null)

    const lc = status?.lifecycle || {}
    const [autoCfg, setAutoCfg] = useState(() => lc.autoUpdate || {
      enabled: true,
      mode: 'notify',
      intervalHours: 6,
      registry: 'https://registry.npmjs.org',
    })
    const [autoDirty, setAutoDirty] = useState(false)

    // Only sync autoCfg from server when the user has no unsaved edits.
    useEffect(() => {
      if (!autoDirty && status?.lifecycle?.autoUpdate) {
        setAutoCfg(status.lifecycle.autoUpdate)
      }
    }, [status, autoDirty])

    const [hostTab, setHostTab] = useState('antigravity')
    const [hostMode, setHostMode] = useState('all')
    const [singlePluginId, setSinglePluginId] = useState('remote')
    const [exporting, setExporting] = useState(false)

    const plugins = status?.plugins || []
    const catalog = status?.catalog || []
    const updatesMap = lc.availableUpdates || {}
    const history = lc.history || []
    const snippets = status?.snippets || {}

    const markBusy = (id, busy) => {
      setBusyIds((prev) => {
        const next = new Set(prev)
        if (busy) next.add(id)
        else next.delete(id)
        return next
      })
    }

    const activeCount = plugins.filter((p) => p.status === 'active').length
    const exposedTools = plugins.reduce((s, p) => s + (p.exposedTools || 0), 0)
    const totalTools = plugins.reduce((s, p) => s + (p.totalTools || 0), 0)
    const updatableList = Object.values(updatesMap).filter((u) => u && u.hasUpdate)

    // Keep singlePluginId valid as plugins are installed/uninstalled.
    useEffect(() => {
      if (plugins.length > 0 && !plugins.some((p) => p.id === singlePluginId)) {
        setSinglePluginId(plugins[0].id)
      }
    }, [plugins, singlePluginId])

    const filteredPlugins = useMemo(() => {
      const q = search.trim().toLowerCase()
      return plugins.filter((p) => {
        if (filter === 'active' && p.status !== 'active') return false
        if (filter === 'disabled' && p.enabled) return false
        if (filter === 'updates' && !updatesMap[p.id]?.hasUpdate) return false
        if (!q) return true
        const hay = `${p.id} ${p.packageName} ${p.title?.zh || ''} ${p.title?.en || ''} ${p.description?.zh || ''} ${p.description?.en || ''}`.toLowerCase()
        return hay.includes(q)
      })
    }, [plugins, search, filter, updatesMap])

    const handleToggle = async (pluginId, patch) => {
      markBusy(pluginId, true)
      try {
        await apiPost('/api/agent-pack/plugins/toggle', { pluginId, ...patch })
        if (patch.enabled === false) unloadPluginClient(pluginId)
        await onRefresh()
        showToast(`${pluginId} updated`)
      } catch (err) {
        showToast(err.message, true)
      } finally {
        markBusy(pluginId, false)
      }
    }

    const handleReload = async (pluginId) => {
      markBusy(pluginId, true)
      try {
        unloadPluginClient(pluginId)
        await apiPost('/api/agent-pack/plugins/reload', { pluginId })
        await onRefresh()
        showToast(`${pluginId} reloaded`)
      } catch (err) {
        showToast(err.message, true)
      } finally {
        markBusy(pluginId, false)
      }
    }

    const handleUninstall = async (pluginId, purgeData) => {
      markBusy(pluginId, true)
      try {
        unloadPluginClient(pluginId)
        const res = await apiPost('/api/agent-pack/plugins/uninstall', { pluginId, purgeData })
        setUninstallTarget(null)
        if (detailPluginId === pluginId) setDetailPluginId(null)
        await onRefresh()
        showToast(res.removedFiles ? `Uninstalled ${pluginId}` : `Unmounted ${pluginId} (source preserved)`)
      } catch (err) {
        showToast(err.message, true)
      } finally {
        markBusy(pluginId, false)
      }
    }

    const handleCheckUpdates = async () => {
      setCheckingUpdates(true)
      try {
        const res = await apiPost('/api/agent-pack/updates/check', { registry: autoCfg.registry })
        await onRefresh()
        showToast(res.updatableCount > 0 ? `Found ${res.updatableCount} update(s)` : t.kpiAllLatest)
      } catch (err) {
        showToast(err.message, true)
      } finally {
        setCheckingUpdates(false)
      }
    }

    const handleUpdateOne = async (pluginId, targetVersion = 'latest') => {
      markBusy(pluginId, true)
      try {
        unloadPluginClient(pluginId)
        const res = await apiPost('/api/agent-pack/updates/apply', {
          pluginId,
          targetVersion,
          registry: autoCfg.registry,
        })
        await onRefresh()
        showToast(`${pluginId}: ${res.fromVersion} → ${res.toVersion}`)
      } catch (err) {
        showToast(err.message, true)
        await onRefresh().catch(() => {})
      } finally {
        markBusy(pluginId, false)
      }
    }

    const handleUpdateAll = async () => {
      setUpdatingAll(true)
      try {
        const res = await apiPost('/api/agent-pack/updates/apply', { all: true, registry: autoCfg.registry })
        for (const item of res.applied || []) unloadPluginClient(item.pluginId)
        await onRefresh()
        showToast(`Updated ${res.applied?.length || 0}, failed ${res.failed?.length || 0}`)
      } catch (err) {
        showToast(err.message, true)
      } finally {
        setUpdatingAll(false)
      }
    }

    const handleSaveAutoUpdate = async () => {
      try {
        await apiPost('/api/agent-pack/updates/settings', autoCfg)
        setAutoDirty(false)
        await onRefresh()
        showToast('Auto-update settings saved')
      } catch (err) {
        showToast(err.message, true)
      }
    }

    const handleInstall = async ({ source, spec, id, path: localDir, key }) => {
      setInstallingKey(key || 'custom')
      try {
        const res = await apiPost('/api/agent-pack/plugins/install', {
          source,
          spec,
          id: id || undefined,
          path: localDir,
          registry: autoCfg.registry,
        })
        if (source === 'npm' && !key) setNpmSpec('')
        if (source === 'local') setLocalPath('')
        setCustomId('')
        await onRefresh()
        showToast(`Installed ${res.plugin?.id || spec} (v${res.plugin?.version || ''})`)
      } catch (err) {
        showToast(err.message, true)
      } finally {
        setInstallingKey(null)
      }
    }

    const handleExportBundles = async () => {
      setExporting(true)
      try {
        const res = await apiPost('/api/agent-pack/adapters/export', {})
        showToast(`Exported ${res.count} bundles → ${res.outDir}`)
      } catch (err) {
        showToast(err.message, true)
      } finally {
        setExporting(false)
      }
    }

    const activeHostSnippet = useMemo(() => {
      if (hostMode === 'single') {
        const serverName = `dsh-${singlePluginId}`
        const singleFromSnippets = snippets[hostTab]?.singlePluginConfigs?.[serverName]
        const isBuiltinMarketPlugin = Boolean(singleFromSnippets)
        const entry = singleFromSnippets || {
          command: 'npx',
          args: ['-y', '-p', '@hongmaple0820/dsh-agent-pack', 'dsh-agent-pack-mcp', `--plugins=${singlePluginId}`, '--profile=core'],
        }
        const entryName = isBuiltinMarketPlugin ? serverName : `dsh-plugin-${singlePluginId}`
        if (hostTab === 'codex') {
          const lines = []
          if (isBuiltinMarketPlugin) {
            lines.push('# Native Marketplace:', 'codex plugin marketplace add hongmaple0820/dsh-plugin-pack', '')
          }
          lines.push(
            '# ~/.codex/config.toml:',
            `[mcp_servers.${entryName}]`,
            `command = ${JSON.stringify(entry.command)}`,
            `args = ${JSON.stringify(entry.args)}`,
          )
          return lines.join('\n')
        }
        if (hostTab === 'claudeCode') {
          const lines = []
          if (isBuiltinMarketPlugin) {
            lines.push(
              '# Native Plugin Marketplace (recommended):',
              'claude plugin marketplace add hongmaple0820/dsh-plugin-pack',
              `claude plugin install ${serverName}@dsh-plugin-pack`,
              '',
            )
          }
          lines.push(
            '# Standalone MCP CLI:',
            `claude mcp add ${entryName} -- ${entry.command} ${entry.args.join(' ')}`,
            '',
            '# Or .mcp.json:',
            JSON.stringify({ mcpServers: { [entryName]: entry } }, null, 2),
          )
          return lines.join('\n')
        }
        return JSON.stringify({ mcpServers: { [entryName]: entry } }, null, 2)
      }
      if (hostTab === 'antigravity') {
        return [
          `# Native Plugin / Marketplace: ${snippets.antigravity?.nativeInstall || 'agy plugin install https://github.com/hongmaple0820/dsh-plugin-pack'}`,
          '',
          '# Or mcp_config.json:',
          JSON.stringify(snippets.antigravity?.mcpConfig || {}, null, 2),
        ].join('\n')
      }
      if (hostTab === 'claudeCode') {
        return [
          '# Native Plugin Marketplace (recommended):',
          snippets.claudeCode?.marketplaceCommands || 'claude plugin marketplace add hongmaple0820/dsh-plugin-pack',
          '',
          '# Or CLI MCP one-liner:',
          snippets.claudeCode?.cliCommand || '',
          '',
          '# Or .mcp.json:',
          JSON.stringify(snippets.claudeCode?.mcpConfig || {}, null, 2),
        ].join('\n')
      }
      if (hostTab === 'codex') {
        return [
          '# Native Plugin Marketplace:',
          snippets.codex?.marketplaceCommand || 'codex plugin marketplace add hongmaple0820/dsh-plugin-pack',
          '',
          '# Or ~/.codex/config.toml:',
          snippets.codex?.configToml || '',
        ].join('\n')
      }
      return [
        `# Native Plugin Marketplace: ${snippets.zcode?.marketplaceHint || 'Settings -> Plugins -> Add marketplace'}`,
        '',
        '# Or MCP config:',
        JSON.stringify(snippets.zcode?.mcpConfig || {}, null, 2),
      ].join('\n')
    }, [hostTab, hostMode, singlePluginId, snippets])

    const copyText = async (text) => {
      try {
        await navigator.clipboard.writeText(text)
        showToast(t.copied)
      } catch {
        showToast('Clipboard unavailable', true)
      }
    }

    const updateAutoField = (patch) => {
      setAutoCfg((c) => ({ ...c, ...patch }))
      setAutoDirty(true)
    }

    const policyModes = ['notify', 'patch-minor', 'all']
    const handlePolicyKeyDown = (e, idx) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        updateAutoField({ mode: policyModes[(idx + 1) % policyModes.length] })
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        updateAutoField({ mode: policyModes[(idx - 1 + policyModes.length) % policyModes.length] })
      }
    }

    const detailPlugin = detailPluginId ? plugins.find((p) => p.id === detailPluginId) : null
    const autoModeLabel = !autoCfg.enabled
      ? (lang === 'en' ? 'Paused' : '已暂停')
      : autoCfg.mode === 'notify'
        ? (lang === 'en' ? 'Notify Only' : '仅提醒')
        : autoCfg.mode === 'patch-minor'
          ? (lang === 'en' ? 'Patch & Minor' : '自动小版本')
          : (lang === 'en' ? 'Auto All' : '全部自动')

    const hasActiveFilter = Boolean(search.trim() || filter !== 'all')

    return h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } },
      h('div', { className: 'ap-topbar' },
        h('div', { className: 'ap-topbar-left' },
          h('h1', { className: 'ap-page-title' }, t.navHub),
          h('div', { className: 'ap-seg', role: 'tablist' },
            [
              ['installed', t.tabInstalled, plugins.length],
              ['store', t.tabStore, null],
              ['updates', t.tabUpdates, updatableList.length || null],
              ['agents', t.tabAgents, null],
            ].map(([key, label, badge]) =>
              h('button', {
                key,
                type: 'button',
                role: 'tab',
                className: 'ap-seg-btn',
                'aria-selected': tab === key ? 'true' : 'false',
                onClick: () => setTab(key),
              },
                h('span', null, label),
                badge !== null
                  ? h('span', { className: key === 'updates' ? 'ap-pill-count' : 'ap-nav-badge', style: { marginLeft: 0 } }, String(badge))
                  : null,
              ),
            ),
          ),
        ),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          h('button', { type: 'button', className: 'ap-btn', disabled: checkingUpdates, onClick: handleCheckUpdates },
            checkingUpdates ? t.checking : t.checkUpdates),
          h('button', { type: 'button', className: 'ap-btn', onClick: onRefresh }, t.refreshBtn),
        ),
      ),

      h('div', { className: 'ap-hub' },
        // ---- TAB 1: INSTALLED ----
        tab === 'installed' ? h(React.Fragment, null,
          h('div', { className: 'ap-kpi-row' },
            h('div', { className: 'ap-kpi' },
              h('div', { className: 'ap-kpi-label' }, t.kpiRunning),
              h('div', { className: 'ap-kpi-value' }, `${activeCount}`, h('span', { className: 'ap-kpi-sub' }, `/ ${plugins.length}`)),
              h('div', { className: 'ap-kpi-sub' }, `Daemon :${status?.daemon?.port || ''}`),
            ),
            h('div', { className: 'ap-kpi' },
              h('div', { className: 'ap-kpi-label' }, t.kpiTools),
              h('div', { className: 'ap-kpi-value' }, `${exposedTools}`, h('span', { className: 'ap-kpi-sub' }, `/ ${totalTools}`)),
              h('div', { className: 'ap-kpi-sub' }, t.kpiTokenEst(exposedTools)),
            ),
            h('button', { type: 'button', className: 'ap-kpi clickable', onClick: () => setTab('updates') },
              h('div', { className: 'ap-kpi-label' }, t.kpiUpdates),
              h('div', {
                className: 'ap-kpi-value',
                style: { color: updatableList.length > 0 ? 'var(--dsw-alias-brand-primary)' : undefined },
              }, String(updatableList.length)),
              h('div', { className: 'ap-kpi-sub' }, updatableList.length > 0 ? `${updatableList.length} ready` : t.kpiAllLatest),
            ),
            h('button', { type: 'button', className: 'ap-kpi clickable', onClick: () => setTab('updates') },
              h('div', { className: 'ap-kpi-label' }, t.kpiAuto),
              h('div', { className: 'ap-kpi-value', style: { fontSize: '16px', marginTop: '3px' } }, autoModeLabel),
              h('div', { className: 'ap-kpi-sub' }, formatRelativeTime(lc.lastCheckedAt, lang)),
            ),
          ),

          h('div', { className: 'ap-toolbar' },
            h('div', { className: 'ap-search' },
              h('span', { 'aria-hidden': 'true', style: { color: 'var(--dsw-alias-label-tertiary)' } }, '⌕'),
              h('input', {
                'aria-label': t.searchPlaceholder,
                placeholder: t.searchPlaceholder,
                value: search,
                onChange: (e) => setSearch(e.target.value),
              }),
              search
                ? h('button', { type: 'button', className: 'ap-btn ap-btn-ghost ap-btn-sm', 'aria-label': 'Clear search', onClick: () => setSearch('') }, '✕')
                : null,
            ),
            h('div', { className: 'ap-filters' },
              [
                ['all', t.filterAll],
                ['active', t.filterActive],
                ['updates', `${t.filterUpdates}${updatableList.length ? ` (${updatableList.length})` : ''}`],
                ['disabled', t.filterDisabled],
              ].map(([key, label]) =>
                h('button', {
                  key,
                  type: 'button',
                  className: 'ap-chip',
                  'aria-pressed': filter === key ? 'true' : 'false',
                  onClick: () => setFilter(key),
                }, label),
              ),
            ),
          ),

          filteredPlugins.length === 0
            ? h('div', { className: 'ap-empty' },
              h('p', { style: { margin: '0 0 12px' } }, hasActiveFilter ? t.noMatch : t.noInstalled),
              hasActiveFilter
                ? h('button', { type: 'button', className: 'ap-btn', onClick: () => { setSearch(''); setFilter('all') } }, t.resetFilters)
                : h('button', { type: 'button', className: 'ap-btn ap-btn-primary', onClick: () => setTab('store') }, t.tabStore),
            )
            : h('div', { className: 'ap-grid' },
              filteredPlugins.map((p) => {
                const upd = updatesMap[p.id]
                const isBusy = busyIds.has(p.id)
                const srcLabel = p.sourceType === 'npm' ? t.srcNpm : p.sourceType === 'local' ? t.srcLocal : t.srcWorkspace
                return h('div', { key: p.id, className: 'ap-card' },
                  h('div', { className: 'ap-card-head' },
                    h('div', { className: 'ap-card-ident' },
                      h(PluginAvatar, { plugin: p }),
                      h('div', { style: { minWidth: 0 } },
                        h('div', { className: 'ap-card-title' },
                          h('span', { className: 'ap-dot ' + (p.status === 'active' ? 'ok' : p.status === 'error' ? 'err' : 'off') }),
                          h('span', null, p.title?.[lang] || p.title?.zh || p.id),
                        ),
                        h('div', { className: 'ap-card-pkg' }, `${p.packageName} · v${p.version}`),
                      ),
                    ),
                    h('button', {
                      type: 'button',
                      role: 'switch',
                      className: 'ap-switch',
                      'aria-checked': p.enabled ? 'true' : 'false',
                      'aria-label': `Toggle ${p.id}`,
                      disabled: isBusy,
                      onClick: () => handleToggle(p.id, { enabled: !p.enabled }),
                    }),
                  ),

                  h('p', { className: 'ap-card-desc' }, p.description?.[lang] || p.description?.zh || ''),

                  h('div', { className: 'ap-badges' },
                    h('span', { className: 'ap-badge' }, srcLabel),
                    h('span', { className: 'ap-badge' }, `${p.exposedTools}/${p.totalTools} tools`),
                    h('span', { className: 'ap-badge' }, `${p.routeCount} routes`),
                    !p.hasClient ? h('span', { className: 'ap-badge' }, t.mcpOnlyTag) : null,
                    p.autoUpdate === 'off' ? h('span', { className: 'ap-badge ap-badge-warn' }, 'Pinned') : null,
                    p.autoUpdate === 'on' ? h('span', { className: 'ap-badge ap-badge-brand' }, 'Auto-Update') : null,
                    p.error ? h('span', { className: 'ap-badge ap-badge-err', title: p.error }, 'Mount Error') : null,
                  ),

                  upd?.hasUpdate
                    ? h('div', { className: 'ap-update-banner' + (upd.updateKind === 'major' ? ' is-major' : '') },
                      h('div', null,
                        h('strong', null, `v${p.version} → v${upd.latestVersion}`),
                        ' ',
                        h('span', { className: 'ap-badge ' + (upd.updateKind === 'major' ? 'ap-badge-warn' : 'ap-badge-brand') },
                          String(upd.updateKind || '').toUpperCase()),
                      ),
                      h('button', {
                        type: 'button',
                        className: 'ap-btn ap-btn-primary ap-btn-sm',
                        disabled: isBusy,
                        onClick: () => handleUpdateOne(p.id, upd.latestVersion),
                      }, isBusy ? t.updating : t.updateNow),
                    )
                    : null,

                  h('div', { className: 'ap-card-actions' },
                    h('select', {
                      className: 'ap-select ap-select-sm',
                      'aria-label': `Tool profile for ${p.id}`,
                      disabled: isBusy,
                      value: p.toolProfile,
                      onChange: (e) => handleToggle(p.id, { toolProfile: e.target.value }),
                    },
                      h('option', { value: 'core' }, t.profileCore),
                      h('option', { value: 'full' }, t.profileFull),
                      h('option', { value: 'workbench-only' }, t.profileWorkbench),
                    ),
                    h('button', { type: 'button', className: 'ap-btn ap-btn-ghost ap-btn-sm', onClick: () => setDetailPluginId(p.id) }, t.configure),
                    h('button', { type: 'button', className: 'ap-btn ap-btn-ghost ap-btn-sm', disabled: isBusy, onClick: () => handleReload(p.id) }, t.reload),
                    h('button', { type: 'button', className: 'ap-btn ap-btn-danger ap-btn-sm', disabled: isBusy, onClick: () => setUninstallTarget(p) }, t.uninstall),
                    p.enabled && p.hasClient
                      ? h('button', {
                        type: 'button',
                        className: 'ap-btn ap-btn-primary ap-btn-sm',
                        style: { marginLeft: 'auto' },
                        onClick: () => onOpenPanel(p.id),
                      }, t.openPanel)
                      : null,
                  ),
                )
              }),
            ),
        ) : null,

        // ---- TAB 2: STORE & INSTALL ----
        tab === 'store' ? h(React.Fragment, null,
          h('div', { className: 'ap-card' },
            h('div', { className: 'ap-card-head' },
              h('div', { className: 'ap-card-title' }, t.storeCustomTitle),
              h('div', { className: 'ap-seg', role: 'tablist' },
                h('button', { type: 'button', role: 'tab', className: 'ap-seg-btn', 'aria-selected': installMode === 'npm' ? 'true' : 'false', onClick: () => setInstallMode('npm') }, t.installNpmTab),
                h('button', { type: 'button', role: 'tab', className: 'ap-seg-btn', 'aria-selected': installMode === 'local' ? 'true' : 'false', onClick: () => setInstallMode('local') }, t.installLocalTab),
              ),
            ),
            installMode === 'npm'
              ? h('form', {
                onSubmit: (e) => {
                  e.preventDefault()
                  if (npmSpec.trim()) handleInstall({ source: 'npm', spec: npmSpec.trim(), id: customId.trim() })
                },
                style: { display: 'flex', flexDirection: 'column', gap: '10px' },
              },
                h('p', { className: 'ap-card-desc' }, t.npmHint),
                h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                  h('input', {
                    className: 'ap-input',
                    style: { flex: '2 1 280px' },
                    'aria-label': t.npmSpecPlaceholder,
                    placeholder: t.npmSpecPlaceholder,
                    value: npmSpec,
                    onChange: (e) => setNpmSpec(e.target.value),
                  }),
                  h('input', {
                    className: 'ap-input',
                    style: { flex: '1 1 140px' },
                    'aria-label': t.customIdPlaceholder,
                    placeholder: t.customIdPlaceholder,
                    value: customId,
                    onChange: (e) => setCustomId(e.target.value),
                  }),
                  h('button', { className: 'ap-btn ap-btn-primary', type: 'submit', disabled: Boolean(installingKey) || !npmSpec.trim() },
                    installingKey === 'custom' ? t.installing : t.installBtn),
                ),
              )
              : h('form', {
                onSubmit: (e) => {
                  e.preventDefault()
                  if (localPath.trim()) handleInstall({ source: 'local', path: localPath.trim(), id: customId.trim() })
                },
                style: { display: 'flex', flexDirection: 'column', gap: '10px' },
              },
                h('p', { className: 'ap-card-desc' }, t.localHint),
                h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                  h('input', {
                    className: 'ap-input',
                    style: { flex: '2 1 280px' },
                    'aria-label': t.localPathPlaceholder,
                    placeholder: t.localPathPlaceholder,
                    value: localPath,
                    onChange: (e) => setLocalPath(e.target.value),
                  }),
                  h('input', {
                    className: 'ap-input',
                    style: { flex: '1 1 140px' },
                    'aria-label': t.customIdPlaceholder,
                    placeholder: t.customIdPlaceholder,
                    value: customId,
                    onChange: (e) => setCustomId(e.target.value),
                  }),
                  h('button', { className: 'ap-btn ap-btn-primary', type: 'submit', disabled: Boolean(installingKey) || !localPath.trim() },
                    installingKey === 'custom' ? t.installing : t.installLocalBtn),
                ),
              ),
          ),

          h('div', { className: 'ap-section-title' }, t.storeCatalogTitle),
          h('div', { className: 'ap-grid' },
            catalog.map((item) => {
              const busy = installingKey === item.id || installingKey === `ws:${item.id}` || busyIds.has(item.id)
              return h('div', { key: item.id, className: 'ap-card' },
                h('div', { className: 'ap-card-head' },
                  h('div', null,
                    h('div', { className: 'ap-card-title' }, item.title?.[lang] || item.title?.zh || item.id),
                    h('div', { className: 'ap-card-pkg' }, item.packageName),
                  ),
                  item.installed
                    ? h('span', { className: 'ap-badge ap-badge-ok' }, `${t.installedTag} v${item.installedVersion}`)
                    : null,
                ),
                h('p', { className: 'ap-card-desc' }, item.description?.[lang] || item.description?.zh || ''),
                h('div', { className: 'ap-badges' },
                  (item.tags || []).map((tag) => h('span', { key: tag, className: 'ap-badge' }, `#${tag}`)),
                ),
                h('div', { className: 'ap-card-actions' },
                  item.installed
                    ? h(React.Fragment, null,
                      item.hasUpdate
                        ? h('button', {
                          type: 'button',
                          className: 'ap-btn ap-btn-primary ap-btn-sm',
                          disabled: busy,
                          onClick: () => handleUpdateOne(item.id, item.latestVersion),
                        }, busy ? t.updating : `${t.updateNow} (v${item.latestVersion})`)
                        : null,
                      item.enabled && item.hasClient
                        ? h('button', {
                          type: 'button',
                          className: 'ap-btn ap-btn-sm',
                          style: { marginLeft: 'auto' },
                          onClick: () => onOpenPanel(item.id),
                        }, t.openPanel)
                        : !item.enabled
                          ? h('button', {
                            type: 'button',
                            className: 'ap-btn ap-btn-sm',
                            style: { marginLeft: 'auto' },
                            disabled: busy,
                            onClick: () => handleToggle(item.id, { enabled: true }),
                          }, t.enableInHub)
                          : null,
                    )
                    : h(React.Fragment, null,
                      item.workspaceAvailable
                        ? h('button', {
                          type: 'button',
                          className: 'ap-btn ap-btn-sm',
                          disabled: Boolean(installingKey),
                          onClick: () => handleInstall({ source: 'workspace', id: item.id, key: `ws:${item.id}` }),
                        }, installingKey === `ws:${item.id}` ? t.installing : t.restoreWorkspaceBtn)
                        : null,
                      h('button', {
                        type: 'button',
                        className: 'ap-btn ap-btn-primary ap-btn-sm',
                        style: { marginLeft: 'auto' },
                        disabled: Boolean(installingKey),
                        onClick: () => handleInstall({ source: 'npm', spec: item.packageName, id: item.id, key: item.id }),
                      }, installingKey === item.id ? t.installing : t.installBtn),
                    ),
                ),
              )
            }),
          ),
        ) : null,

        // ---- TAB 3: UPDATES & AUTO-UPDATE ----
        tab === 'updates' ? h(React.Fragment, null,
          h('div', { className: 'ap-card' },
            h('div', { className: 'ap-card-head' },
              h('div', null,
                h('div', { className: 'ap-card-title' }, `${t.kpiUpdates} (${updatableList.length})`),
                h('div', { className: 'ap-kpi-sub', style: { marginTop: '3px' } },
                  t.noUpdatesSub(formatRelativeTime(lc.lastCheckedAt, lang))),
              ),
              h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                h('button', { type: 'button', className: 'ap-btn', disabled: checkingUpdates, onClick: handleCheckUpdates },
                  checkingUpdates ? t.checking : t.checkUpdates),
                updatableList.length > 0
                  ? h('button', { type: 'button', className: 'ap-btn ap-btn-primary', disabled: updatingAll, onClick: handleUpdateAll },
                    updatingAll ? t.updating : `${t.updateAll} (${updatableList.length})`)
                  : null,
              ),
            ),
            updatableList.length === 0
              ? h('div', { className: 'ap-empty', style: { padding: '24px' } }, t.noUpdatesTitle)
              : h('div', { className: 'ap-list' },
                updatableList.map((u) =>
                  h('div', { key: u.pluginId, className: 'ap-list-row' },
                    h('div', null,
                      h('strong', null, u.pluginId),
                      ' ',
                      h('span', { className: 'ap-card-pkg' }, u.packageName),
                      h('div', { className: 'ap-badges', style: { marginTop: '4px' } },
                        h('span', { className: 'ap-badge' }, `v${u.currentVersion} → v${u.latestVersion}`),
                        h('span', { className: 'ap-badge ' + (u.updateKind === 'major' ? 'ap-badge-warn' : 'ap-badge-brand') },
                          String(u.updateKind || '').toUpperCase()),
                      ),
                    ),
                    h('button', {
                      type: 'button',
                      className: 'ap-btn ap-btn-primary ap-btn-sm',
                      disabled: busyIds.has(u.pluginId) || updatingAll,
                      onClick: () => handleUpdateOne(u.pluginId, u.latestVersion),
                    }, busyIds.has(u.pluginId) ? t.updating : t.updateNow),
                  ),
                ),
              ),
          ),

          h('div', { className: 'ap-card' },
            h('div', { className: 'ap-card-head' },
              h('div', { className: 'ap-card-title' },
                h('span', null, t.autoUpdateTitle),
                autoDirty ? h('span', { className: 'ap-badge ap-badge-warn' }, t.unsavedChanges) : null,
              ),
              h('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer' } },
                h('span', null, t.autoEnableLabel),
                h('button', {
                  type: 'button',
                  role: 'switch',
                  className: 'ap-switch',
                  'aria-label': t.autoEnableLabel,
                  'aria-checked': autoCfg.enabled ? 'true' : 'false',
                  onClick: () => updateAutoField({ enabled: !autoCfg.enabled }),
                }),
              ),
            ),

            h('div', { className: 'ap-policy-grid', role: 'radiogroup', 'aria-label': t.autoUpdateTitle },
              [
                ['notify', t.policyNotify, t.policyNotifyDesc],
                ['patch-minor', t.policyMinor, t.policyMinorDesc],
                ['all', t.policyAll, t.policyAllDesc],
              ].map(([mode, title, desc], idx) =>
                h('button', {
                  key: mode,
                  type: 'button',
                  role: 'radio',
                  className: 'ap-policy-card',
                  'aria-checked': autoCfg.mode === mode ? 'true' : 'false',
                  onClick: () => updateAutoField({ mode }),
                  onKeyDown: (e) => handlePolicyKeyDown(e, idx),
                },
                  h('div', { className: 'ap-policy-title' }, title),
                  h('div', { className: 'ap-policy-desc' }, desc),
                ),
              ),
            ),

            h('div', { style: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' } },
              h('div', null,
                h('div', { className: 'ap-section-title' }, t.intervalLabel),
                h('select', {
                  className: 'ap-select',
                  'aria-label': t.intervalLabel,
                  value: autoCfg.intervalHours,
                  onChange: (e) => updateAutoField({ intervalHours: Number(e.target.value) }),
                },
                  [1, 6, 12, 24].map((hr) => h('option', { key: hr, value: hr }, t.intervalOpt(hr))),
                ),
              ),
              h('div', { style: { flex: '1 1 260px' } },
                h('div', { className: 'ap-section-title' }, t.registryLabel),
                h('div', { style: { display: 'flex', gap: '6px' } },
                  h('input', {
                    className: 'ap-input',
                    style: { flex: 1, height: '30px' },
                    'aria-label': t.registryLabel,
                    value: autoCfg.registry || '',
                    onChange: (e) => updateAutoField({ registry: e.target.value }),
                  }),
                  h('button', {
                    type: 'button',
                    className: 'ap-btn ap-btn-sm',
                    onClick: () => updateAutoField({ registry: 'https://registry.npmjs.org' }),
                  }, 'npmjs'),
                  h('button', {
                    type: 'button',
                    className: 'ap-btn ap-btn-sm',
                    onClick: () => updateAutoField({ registry: 'https://registry.npmmirror.com' }),
                  }, 'npmmirror'),
                ),
              ),
              h('button', { type: 'button', className: 'ap-btn ap-btn-primary', onClick: handleSaveAutoUpdate }, t.saveSettings),
            ),
          ),

          h('div', { className: 'ap-card' },
            h('div', { className: 'ap-card-title' }, t.historyTitle),
            history.length === 0
              ? h('p', { className: 'ap-card-desc' }, t.historyEmpty)
              : h('div', { className: 'ap-list' },
                history.slice(0, 15).map((item) =>
                  h('div', { key: item.id, className: 'ap-list-row' },
                    h('div', null,
                      h('div', { className: 'ap-badges' },
                        h('span', { className: 'ap-badge ' + (item.ok ? 'ap-badge-ok' : 'ap-badge-err') },
                          String(item.action || '').toUpperCase()),
                        h('strong', null, item.pluginId),
                        item.rolledBack ? h('span', { className: 'ap-badge ap-badge-warn' }, 'Rolled Back') : null,
                      ),
                      h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', marginTop: '3px' } }, item.message),
                    ),
                    h('span', { className: 'ap-kpi-sub' }, formatRelativeTime(item.at, lang)),
                  ),
                ),
              ),
          ),
        ) : null,

        // ---- TAB 4: MULTI-AGENT SETUP ----
        tab === 'agents' ? h('div', { className: 'ap-card' },
          h('div', { className: 'ap-card-head' },
            h('div', { className: 'ap-seg', role: 'tablist' },
              [
                ['antigravity', 'Antigravity (agy)'],
                ['claudeCode', 'Claude Code'],
                ['codex', 'Codex'],
                ['zcode', 'ZCode'],
              ].map(([key, label]) =>
                h('button', {
                  key,
                  type: 'button',
                  role: 'tab',
                  className: 'ap-seg-btn',
                  'aria-selected': hostTab === key ? 'true' : 'false',
                  onClick: () => setHostTab(key),
                }, label),
              ),
            ),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              h('button', { type: 'button', className: 'ap-btn', onClick: () => copyText(activeHostSnippet) }, t.copyBtn),
              h('button', { type: 'button', className: 'ap-btn ap-btn-primary', disabled: exporting, onClick: handleExportBundles },
                exporting ? '…' : t.exportBtn),
            ),
          ),

          h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } },
            h('div', { className: 'ap-filters' },
              h('button', { type: 'button', className: 'ap-chip', 'aria-pressed': hostMode === 'all' ? 'true' : 'false', onClick: () => setHostMode('all') }, t.hostModeAll),
              h('button', { type: 'button', className: 'ap-chip', 'aria-pressed': hostMode === 'single' ? 'true' : 'false', onClick: () => setHostMode('single') }, t.hostModeSingle),
            ),
            hostMode === 'single' && plugins.length > 0
              ? h('select', {
                className: 'ap-select ap-select-sm',
                'aria-label': 'Select plugin for single-plugin setup',
                value: singlePluginId,
                onChange: (e) => setSinglePluginId(e.target.value),
              },
                plugins.map((p) => h('option', { key: p.id, value: p.id }, `${p.id} (${p.packageName})`)),
              )
              : null,
          ),

          h('p', { className: 'ap-card-desc' }, snippets[hostTab]?.notes || ''),
          h('pre', { className: 'ap-code' }, activeHostSnippet),
        ) : null,
      ),

      uninstallTarget
        ? h(UninstallModal, {
          plugin: uninstallTarget,
          lang,
          busy: busyIds.has(uninstallTarget.id),
          onCancel: () => setUninstallTarget(null),
          onConfirm: handleUninstall,
        })
        : null,

      detailPlugin
        ? h(PluginDetailDrawer, {
          plugin: detailPlugin,
          lang,
          onClose: () => setDetailPluginId(null),
          onSaveConfig: (id, cfg) => handleToggle(id, { config: cfg }),
          onChangeAutoPolicy: (id, policy) => handleToggle(id, { autoUpdate: policy }),
        })
        : null,
    )
  }

  // ---- 6. Root Workbench Application ----
  function App() {
    const [status, setStatus] = useState(null)
    const [authError, setAuthError] = useState(false)
    const [activePanel, setActivePanel] = useState(() => parsePanelFromHash(window.location.hash))
    const [loadingPanel, setLoadingPanel] = useState(false)
    const [panelError, setPanelError] = useState(null)
    const [slotVersion, setSlotVersion] = useState(0)
    const [theme, setTheme] = useState(() => localStorage.getItem('dsh.agentPack.theme') || 'dark')
    const [lang, setLang] = useState(() => localStorage.getItem('dsh.agentPack.lang') || 'zh')
    const [toast, setToast] = useState(null)

    const t = I18N[lang] || I18N.zh

    const showToast = useCallback((msg, isError = false) => {
      const payload = { msg, isError }
      setToast(payload)
      setTimeout(() => setToast((cur) => (cur === payload ? null : cur)), 3600)
    }, [])

    useEffect(() => {
      document.documentElement.setAttribute('data-theme', theme)
      localStorage.setItem('dsh.agentPack.theme', theme)
    }, [theme])

    useEffect(() => {
      document.documentElement.lang = lang
      localStorage.setItem('dsh.agentPack.lang', lang)
    }, [lang])

    useEffect(() => {
      const listener = () => setSlotVersion((v) => v + 1)
      slotListeners.add(listener)
      return () => slotListeners.delete(listener)
    }, [])

    useEffect(() => {
      const onHashChange = () => {
        setPanelError(null)
        setActivePanel(parsePanelFromHash(window.location.hash))
      }
      window.addEventListener('hashchange', onHashChange)
      return () => window.removeEventListener('hashchange', onHashChange)
    }, [])

    const refreshStatus = useCallback(async () => {
      try {
        const data = await apiGet('/api/agent-pack/status')
        setAuthError(false)
        setStatus(data)
      } catch (err) {
        if (err?.status === 401) {
          setAuthError(true)
          return
        }
        throw err
      }
    }, [])

    useEffect(() => {
      refreshStatus().catch((err) => showToast(err.message, true))
    }, [refreshStatus, showToast])

    const selectPanel = useCallback((id) => {
      setActivePanel(id)
      setPanelError(null)
      const desired = `#panel/${id}`
      if (window.location.hash !== desired) window.location.hash = desired
    }, [])

    useEffect(() => {
      if (authError || !status || activePanel === 'plugins') return
      const plugin = (status.plugins || []).find((p) => p.id === activePanel)
      if (!plugin || !plugin.enabled || !plugin.hasClient) return
      if (registeredMainPanels.has(activePanel)) return
      let cancelled = false
      setLoadingPanel(true)
      setPanelError(null)
      ensurePluginClientLoaded(activePanel)
        .catch((err) => { if (!cancelled) setPanelError(err.message) })
        .finally(() => { if (!cancelled) setLoadingPanel(false) })
      return () => { cancelled = true }
    }, [authError, activePanel, status, slotVersion])

    if (authError) {
      return h('div', { className: 'ap-hub', style: { maxWidth: '640px', margin: '56px auto' } },
        h('div', { className: 'ap-card' },
          h('div', { className: 'ap-card-title' }, t.authRequiredTitle),
          h('p', { className: 'ap-card-desc' }, t.authRequiredBody),
          h('pre', { className: 'ap-code' }, 'node packages/dsh-agent-pack/bin/daemon.mjs open'),
        ),
      )
    }

    const plugins = status?.plugins || []
    const visualPlugins = plugins.filter((p) => p.hasClient)
    const updatableCount = Object.values(status?.lifecycle?.availableUpdates || {}).filter((u) => u?.hasUpdate).length
    const ActivePluginComponent = activePanel !== 'plugins' ? registeredMainPanels.get(activePanel) : null
    const activePluginMeta = plugins.find((p) => p.id === activePanel)

    let mainContent
    if (activePanel === 'plugins') {
      mainContent = status
        ? h(ControlCenter, { status, lang, onRefresh: refreshStatus, onOpenPanel: selectPanel, showToast })
        : h('div', { className: 'ap-hub' }, h('div', { className: 'ap-empty' }, t.loadingWorkbench))
    } else if (!status) {
      mainContent = h('div', { className: 'ap-hub' }, h('div', { className: 'ap-empty' }, t.loadingWorkbench))
    } else if (!activePluginMeta) {
      mainContent = h('div', { className: 'ap-hub' },
        h('div', { className: 'ap-empty' },
          h('p', { style: { margin: '0 0 12px' } }, t.panelNotFoundHint),
          h('button', { type: 'button', className: 'ap-btn ap-btn-primary', onClick: () => selectPanel('plugins') }, t.backToHub),
        ),
      )
    } else if (!activePluginMeta.enabled) {
      mainContent = h('div', { className: 'ap-hub' },
        h('div', { className: 'ap-empty' },
          h('p', { style: { margin: '0 0 12px' } }, t.panelDisabledHint),
          h('button', { type: 'button', className: 'ap-btn ap-btn-primary', onClick: () => selectPanel('plugins') }, t.backToHub),
        ),
      )
    } else if (!activePluginMeta.hasClient) {
      mainContent = h('div', { className: 'ap-hub' },
        h('div', { className: 'ap-empty' },
          h('p', { style: { margin: '0 0 12px' } }, t.panelNoUiHint),
          h('button', { type: 'button', className: 'ap-btn ap-btn-primary', onClick: () => selectPanel('plugins') }, t.backToHub),
        ),
      )
    } else if (panelError) {
      mainContent = h('div', { className: 'ap-hub' },
        h('div', { className: 'ap-card', style: { color: 'var(--dsw-alias-state-error-primary)' } },
          h('div', null, panelError),
          h('div', null, h('button', { type: 'button', className: 'ap-btn', onClick: () => selectPanel('plugins') }, t.backToHub)),
        ),
      )
    } else if (loadingPanel || !ActivePluginComponent) {
      mainContent = h('div', { className: 'ap-hub' }, h('div', { className: 'ap-empty' }, t.loadingPanel))
    } else {
      mainContent = h('div', { className: 'ap-plugin-host', key: activePanel }, h(ActivePluginComponent))
    }

    return h('div', { className: 'ap-shell' },
      h('aside', { className: 'ap-sidebar' },
        h('div', { className: 'ap-brand' },
          h('div', { className: 'ap-brand-mark' }, 'AP'),
          h('div', null,
            h('div', { className: 'ap-brand-title' }, 'DSH Agent Pack'),
            h('div', { className: 'ap-brand-sub' }, t.brandSub),
          ),
        ),
        h('div', { className: 'ap-nav' },
          h('div', { className: 'ap-nav-label' }, t.navControl),
          h('button', {
            type: 'button',
            className: 'ap-nav-item',
            'aria-current': activePanel === 'plugins' ? 'page' : undefined,
            onClick: () => selectPanel('plugins'),
          },
            h('span', { className: 'ap-dot ok' }),
            h('span', null, t.navHub),
            updatableCount > 0 ? h('span', { className: 'ap-nav-badge ap-nav-badge-alert' }, String(updatableCount)) : null,
          ),
          h('div', { className: 'ap-nav-label' }, t.navPanels),
          visualPlugins.map((p) =>
            h('button', {
              key: p.id,
              type: 'button',
              className: 'ap-nav-item',
              'aria-current': activePanel === p.id ? 'page' : undefined,
              onClick: () => selectPanel(p.id),
            },
              h(PluginAvatar, { plugin: p, size: 'sm' }),
              h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                p.title?.[lang] || p.title?.zh || p.id),
              h('span', { className: 'ap-nav-badge' }, p.enabled ? `${p.exposedTools}` : 'OFF'),
            ),
          ),
        ),
        h('div', { className: 'ap-sidebar-foot' },
          h('div', { className: 'ap-daemon-pill' },
            h('span', { className: 'ap-dot ok' }),
            h('span', null, `127.0.0.1:${status?.daemon?.port || '…'}`),
            h('span', { style: { marginLeft: 'auto' } }, `v${status?.daemon?.version || ''}`),
          ),
          h('div', { style: { display: 'flex', gap: '6px' } },
            h('button', {
              type: 'button',
              className: 'ap-btn',
              style: { flex: 1 },
              onClick: () => setTheme((cur) => (cur === 'dark' ? 'light' : 'dark')),
            }, theme === 'dark' ? '☀ Light' : '☾ Dark'),
            h('button', {
              type: 'button',
              className: 'ap-btn',
              style: { flex: 1 },
              onClick: () => setLang((cur) => (cur === 'zh' ? 'en' : 'zh')),
            }, lang === 'zh' ? 'EN' : '中文'),
          ),
        ),
      ),

      h('main', { className: 'ap-main' }, mainContent),

      toast ? h('div', { className: 'ap-toast' + (toast.isError ? ' is-err' : ''), role: 'status' }, toast.msg) : null,
    )
  }

  const rootEl = document.getElementById('root')
  if (typeof ReactDOM.createRoot === 'function') {
    ReactDOM.createRoot(rootEl).render(h(App))
  } else {
    ReactDOM.render(h(App), rootEl)
  }
})()
