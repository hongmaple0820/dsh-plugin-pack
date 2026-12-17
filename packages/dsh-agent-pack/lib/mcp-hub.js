import { randomUUID } from 'node:crypto'
import { readNodeBody } from './http-gateway.js'
import { PACK_VERSION } from './paths.js'
import { buildMcpAppHtml } from './mcp-apps.js'

export { buildMcpAppHtml }

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05']
const SERVER_INFO = {
  name: '@hongmaple0820/dsh-agent-pack',
  version: PACK_VERSION,
}
const SESSION_TTL_MS = 2 * 60 * 60 * 1000 // 2 hours
const MAX_SESSIONS = 256

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

function normalizeToolOutput(definition, args, value) {
  if (typeof definition.output?.render === 'function') {
    const rendered = definition.output.render(args, value)
    if (Array.isArray(rendered) && rendered.length > 0) {
      return rendered.map((block) => ({
        type: block.type || 'text',
        text: typeof block.text === 'string' ? block.text : JSON.stringify(block.text ?? ''),
      }))
    }
  }
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? null, null, 2)
  return [{ type: 'text', text }]
}

/**
 * Zero-dependency MCP JSON-RPC 2.0 Hub supporting:
 *  - Streamable HTTP (`/mcp` and `/mcp/:pluginId`) with bounded TTL session tracking
 *  - Tool filtering by plugin subset and `core` / `full` / `workbench-only` profile
 *  - Built-in meta tools (`agent_pack_status`, `agent_pack_toggle_plugin`, `agent_pack_open_panel`)
 *  - MCP Apps `ui://` resources with Antigravity `com.google.antigravity/ui` metadata
 */
export function createMcpHub({
  pluginManager,
  lifecycle,
  httpGateway,
  getDaemonInfo,
  mintPanelUrl,
  onToolMutation,
  circuitThreshold = 5,
  circuitCooldownMs = 30_000,
}) {
  const sessions = new Map() // sessionId -> { createdAt, lastSeen }
  const sseClients = new Set() // { res, keepalive, pluginFilter }
  const circuitStates = new Map() // pluginId -> { consecutiveFailures, openUntil, lastError, trips }

  function getCircuitState(pluginId) {
    const now = Date.now()
    if (pluginId) {
      const st = circuitStates.get(pluginId)
      return st
        ? {
          pluginId,
          open: st.openUntil > now,
          consecutiveFailures: st.consecutiveFailures,
          openUntil: st.openUntil > now ? new Date(st.openUntil).toISOString() : null,
          lastError: st.lastError || null,
          trips: st.trips || 0,
        }
        : { pluginId, open: false, consecutiveFailures: 0, openUntil: null, lastError: null, trips: 0 }
    }
    const out = {}
    for (const [pid, st] of circuitStates.entries()) {
      out[pid] = {
        open: st.openUntil > now,
        consecutiveFailures: st.consecutiveFailures,
        openUntil: st.openUntil > now ? new Date(st.openUntil).toISOString() : null,
        lastError: st.lastError || null,
        trips: st.trips || 0,
      }
    }
    return out
  }

  function resetCircuit(pluginId) {
    if (pluginId) circuitStates.delete(pluginId)
    else circuitStates.clear()
  }

  function recordToolSuccess(pluginId) {
    if (!pluginId || pluginId === '_meta') return
    const st = circuitStates.get(pluginId)
    if (st) {
      st.consecutiveFailures = 0
      st.openUntil = 0
      st.lastError = null
    }
  }

  function recordToolFailure(pluginId, errMsg) {
    if (!pluginId || pluginId === '_meta' || circuitThreshold <= 0) return
    const st = circuitStates.get(pluginId) || { consecutiveFailures: 0, openUntil: 0, lastError: null, trips: 0 }
    st.consecutiveFailures += 1
    st.lastError = String(errMsg || 'Unknown tool error')
    if (st.consecutiveFailures >= circuitThreshold) {
      st.openUntil = Date.now() + circuitCooldownMs
      st.trips = (st.trips || 0) + 1
    }
    circuitStates.set(pluginId, st)
  }

  function notifyListChanged({ pluginId = null } = {}) {
    if (pluginId) resetCircuit(pluginId)
    if (sseClients.size === 0) return 0
    const notifications = [
      { jsonrpc: '2.0', method: 'notifications/tools/list_changed' },
      { jsonrpc: '2.0', method: 'notifications/resources/list_changed' },
    ]
    let delivered = 0
    for (const client of [...sseClients]) {
      if (pluginId && Array.isArray(client.pluginFilter) && client.pluginFilter.length > 0 && !client.pluginFilter.includes(pluginId)) {
        continue
      }
      try {
        for (const payload of notifications) {
          client.res.write(`event: message\ndata: ${JSON.stringify(payload)}\n\n`)
        }
        delivered++
      } catch {
        clearInterval(client.keepalive)
        sseClients.delete(client)
      }
    }
    return delivered
  }

  function closeAllStreams() {
    for (const client of [...sseClients]) {
      clearInterval(client.keepalive)
      try { client.res.end() } catch { /* ignore */ }
      sseClients.delete(client)
    }
  }

  function pruneSessions() {
    const now = Date.now()
    for (const [sid, meta] of sessions.entries()) {
      if (now - meta.lastSeen > SESSION_TTL_MS) sessions.delete(sid)
    }
    while (sessions.size >= MAX_SESSIONS) {
      const oldestKey = sessions.keys().next().value
      if (oldestKey === undefined) break
      sessions.delete(oldestKey)
    }
  }

  function createSession() {
    pruneSessions()
    const sid = randomUUID()
    const now = Date.now()
    sessions.set(sid, { createdAt: now, lastSeen: now })
    return sid
  }

  function touchSession(sid) {
    const meta = sessions.get(sid)
    if (!meta) return false
    if (Date.now() - meta.lastSeen > SESSION_TTL_MS) {
      sessions.delete(sid)
      return false
    }
    meta.lastSeen = Date.now()
    return true
  }

  function buildErrorPayload(err, defaults = {}) {
    const code = (err && typeof err.code === 'string' && err.code) || defaults.code || 'TOOL_ERROR'
    const message = (err && err.message) || String(err || defaults.message || 'Unknown error')
    const retryable = typeof err?.retryable === 'boolean' ? err.retryable : Boolean(defaults.retryable)
    const fixHint = (err && typeof err.fixHint === 'string' && err.fixHint) || defaults.fixHint || ''
    const suggestedNextTool = (err && err.suggestedNextTool) || defaults.suggestedNextTool || null
    const suggestedArgs = (err && err.suggestedArgs) || defaults.suggestedArgs || null
    const payload = { ok: false, code, message, retryable }
    if (fixHint) payload.fixHint = fixHint
    if (suggestedNextTool) payload.suggestedNextTool = suggestedNextTool
    if (suggestedArgs) payload.suggestedArgs = suggestedArgs
    return payload
  }

  function findRegisteredPluginTool(name, pluginFilter = null) {
    const filterSet = pluginFilter && pluginFilter.length > 0 ? new Set(pluginFilter) : null
    for (const summary of pluginManager.listPlugins()) {
      if (filterSet && !filterSet.has(summary.id)) continue
      const rec = pluginManager.getPlugin(summary.id)
      if (!rec || rec.status !== 'active') continue
      const allTools = pluginManager.getExposedToolsForPlugin(rec, 'full')
      const found = allTools.find((item) => item.definition?.name === name)
      if (found) {
        const readOnlySet = new Set(rec.readOnlyTools || [])
        return {
          pluginId: rec.id,
          definition: found.definition,
          isReadOnly: readOnlySet.has(name),
        }
      }
    }
    return null
  }

  const BUILTIN_PROMPTS = [
    {
      name: 'remote_diagnose_host',
      description: 'Inspect remote host reachability, check recent system status/logs, and report actionable findings.',
      arguments: [
        { name: 'host', description: 'Host alias from remote_hosts', required: true },
      ],
      render(args = {}) {
        const host = args.host || '<host>'
        return {
          description: `Diagnose host ${host}`,
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Please diagnose remote host "${host}": 1) Call remote_hosts to confirm config/origin; 2) Call remote_host_test on "${host}"; 3) If reachable, run remote_exec for uname/uptime/disk checks and summarize health & issues.`,
              },
            },
          ],
        }
      },
    },
    {
      name: 'remote_setup_host',
      description: 'Register or update a remote host safely in the writable hosts.json overlay and verify connectivity.',
      arguments: [
        { name: 'alias', description: 'Alias for the host', required: true },
        { name: 'host', description: 'Hostname or IP', required: true },
      ],
      render(args = {}) {
        return {
          description: `Setup host ${args.alias || '<alias>'}`,
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Configure remote host alias="${args.alias || '<alias>'}" host="${args.host || '<host>'}" using remote_host_save (prefer password-env or key auth; never ask to edit cordis.patch.yml), then run remote_host_test to verify connectivity.`,
              },
            },
          ],
        }
      },
    },
    {
      name: 'remote_batch_inspect',
      description: 'Run a concurrent inspection command across multiple remote hosts and summarize anomalies.',
      arguments: [
        { name: 'command', description: 'Shell command to execute across hosts', required: true },
      ],
      render(args = {}) {
        return {
          description: 'Batch inspect remote hosts',
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Call remote_hosts to list ready SSH hosts, then use agent_pack_call_tool (name="remote_cluster_exec") with command=${JSON.stringify(args.command || 'uptime')} to inspect up to 10 hosts concurrently and summarize failures.`,
              },
            },
          ],
        }
      },
    },
    {
      name: 'agent_pack_health_check',
      description: 'Inspect dsh-agent-pack daemon status, open circuit breakers, and available updates.',
      arguments: [],
      render() {
        return {
          description: 'Inspect dsh-agent-pack daemon health',
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: 'Call agent_pack_status and agent_pack_check_updates, check if any plugin has errors or open circuit breakers, and list exposed vs discoverable tools via agent_pack_discover_tools.',
              },
            },
          ],
        }
      },
    },
    {
      name: 'cicd_ship_check',
      description: 'Validate pipe.yml, preview deployment plan, check approval/prod gates, and inspect latest run status.',
      arguments: [
        { name: 'project', description: 'Project ID from cicd_projects', required: false },
        { name: 'target', description: 'Target name in pipe.yml', required: false },
      ],
      render(args = {}) {
        return {
          description: `Pre-ship CI/CD check${args.project ? ` for ${args.project}` : ''}`,
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Please run a CI/CD ship check${args.project ? ` for project "${args.project}"` : ''}: 1) Call cicd_projects and cicd_validate; 2) Call cicd_plan${args.target ? ` with target="${args.target}"` : ''} to inspect stages and production exposure; 3) Call cicd_status and summarize readiness and any pending approvals or gates.`,
              },
            },
          ],
        }
      },
    },
    {
      name: 'wxmp_daily_digest',
      description: 'Compile a login-free WeChat MP + cross-platform tech digest with watch-word radar highlights.',
      arguments: [
        { name: 'topic', description: 'Optional topic filter', required: false },
      ],
      render(args = {}) {
        return {
          description: 'Generate WeChat MP daily digest',
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Prepare a WeChat & tech digest${args.topic ? ` focused on "${args.topic}"` : ''}: 1) Call wxmp_daily_briefing (and wxmp_discover_hot + wxmp_watch_radar); 2) Summarize key articles from wxmp_read_articles without requiring QR login unless explicitly requested.`,
              },
            },
          ],
        }
      },
    },
    {
      name: 'aihot_briefing',
      description: 'Summarize today\'s curated AI news, hot topics, and LLM quota reset windows from AIHOT.',
      arguments: [
        { name: 'service', description: 'Quota reset service (codex|claude|antigravity|grok-bot|minimax|all)', required: false },
      ],
      render(args = {}) {
        return {
          description: 'AIHOT daily AI news and quota reset briefing',
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: `Fetch today's AI briefing: 1) Call aihot_daily and aihot_hot; 2) Call aihot_resets with service="${args.service || 'all'}"; 3) Synthesize top stories and upcoming quota reset times (marking any third-party source links cleanly).`,
              },
            },
          ],
        }
      },
    },
  ]

  function buildMetaTools(scope = {}) {
    return [
      {
        name: 'agent_pack_status',
        description: 'View @hongmaple0820/dsh-agent-pack daemon status, workbench URL, enabled plugins, tool profiles (core/full/workbench-only), and health.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
        async execute() {
          const info = getDaemonInfo()
          return {
            daemon: info,
            workbenchUrl: httpGateway.getOrigin(),
            plugins: pluginManager.listPlugins(),
          }
        },
      },
      {
        name: 'agent_pack_toggle_plugin',
        description: 'Dynamically enable/disable a plugin or switch its toolProfile (core | full | workbench-only) on the shared local daemon.',
        inputSchema: {
          type: 'object',
          properties: {
            pluginId: { type: 'string', description: 'Plugin ID: aihot | remote | wxmp | cicd | custom id' },
            enabled: { type: 'boolean', description: 'Optional: enable or disable the plugin' },
            toolProfile: { type: 'string', enum: ['core', 'full', 'workbench-only'], description: 'Optional: control how many tools this plugin exposes' },
          },
          required: ['pluginId'],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
        async execute(args = {}) {
          let result = null
          if (typeof args.enabled === 'boolean') {
            result = await pluginManager.setEnabled(args.pluginId, args.enabled)
          }
          if (typeof args.toolProfile === 'string') {
            result = await pluginManager.setToolProfile(args.pluginId, args.toolProfile)
          }
          if (!result) {
            const existing = pluginManager.getPlugin(args.pluginId)
            if (!existing) throw new Error(`Unknown plugin: ${args.pluginId}`)
            result = pluginManager.listPlugins().find((p) => p.id === args.pluginId)
          }
          return { updated: true, plugin: result }
        },
      },
      {
        name: 'agent_pack_open_panel',
        description: 'Return a one-time authenticated visual Workbench URL for a plugin (aihot / remote / wxmp / cicd / plugins) so the user can open the full interactive dashboard.',
        inputSchema: {
          type: 'object',
          properties: {
            pluginId: { type: 'string', description: 'Target panel ID (aihot | remote | wxmp | cicd | plugins). Defaults to plugins.' },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false },
        async execute(args = {}) {
          const panel = args.pluginId || 'plugins'
          const url = typeof mintPanelUrl === 'function'
            ? mintPanelUrl(panel)
            : `${httpGateway.getOrigin()}/#panel/${encodeURIComponent(panel)}`
          return {
            panel,
            workbenchUrl: url,
            hint: `Open ${url} in your browser for the full interactive visual panel (one-time bootstrap link).`,
          }
        },
      },
      {
        name: 'agent_pack_check_updates',
        description: 'Check npm registry for newer versions of installed @hongmaple0820/dsh-agent-pack plugins and view auto-update settings.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
        async execute() {
          const check = lifecycle
            ? await lifecycle.checkUpdates()
            : { updates: {}, checkedAt: new Date().toISOString() }
          return {
            ...check,
            autoUpdate: lifecycle ? lifecycle.getSettings().autoUpdate : null,
          }
        },
      },
      {
        name: 'agent_pack_discover_tools',
        description: 'Discover all tools across active plugins (including tools hidden in core profile) with compact parameter summaries so you can call any tool via agent_pack_call_tool without bloating context.',
        inputSchema: {
          type: 'object',
          properties: {
            pluginId: { type: 'string', description: 'Optional: filter by plugin id (remote | cicd | wxmp | aihot)' },
            query: { type: 'string', description: 'Optional: keyword filter on tool name or description' },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
        async execute(args = {}) {
          const filterSet = Array.isArray(scope.pluginFilter) && scope.pluginFilter.length > 0
            ? new Set(scope.pluginFilter)
            : null
          const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : ''
          const discovered = []
          for (const summary of pluginManager.listPlugins()) {
            if (filterSet && !filterSet.has(summary.id)) continue
            if (args.pluginId && summary.id !== args.pluginId) continue
            const rec = pluginManager.getPlugin(summary.id)
            if (!rec || rec.status !== 'active') continue
            const visibleNames = new Set(
              pluginManager.getExposedToolsForPlugin(rec, scope.profileOverride).map((x) => x.definition.name),
            )
            const readOnlySet = new Set(rec.readOnlyTools || [])
            const destructiveSet = new Set(rec.destructiveTools || [])
            for (const item of pluginManager.getExposedToolsForPlugin(rec, 'full')) {
              const def = item.definition
              const desc = String(def.description || '')
              if (q && !def.name.toLowerCase().includes(q) && !desc.toLowerCase().includes(q)) continue
              const schema = def.parameters || {}
              discovered.push({
                name: def.name,
                pluginId: rec.id,
                exposedInCurrentProfile: visibleNames.has(def.name),
                readOnly: readOnlySet.has(def.name),
                destructive: destructiveSet.has(def.name),
                requiredParams: Array.isArray(schema.required) ? schema.required : [],
                paramNames: schema.properties ? Object.keys(schema.properties) : [],
                description: desc,
              })
            }
          }
          return { total: discovered.length, tools: discovered }
        },
      },
      {
        name: 'agent_pack_call_tool',
        description: 'Invoke any active plugin tool by exact name (even if hidden by the core toolProfile). Use agent_pack_discover_tools first to inspect tool names and requiredParams.',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Exact tool name, e.g. remote_file_op or remote_cluster_exec' },
            arguments: { type: 'object', description: 'JSON object arguments for the target tool', additionalProperties: true },
          },
          required: ['name'],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
        async execute(args = {}) {
          const targetName = String(args.name || '').trim()
          if (!targetName) {
            const err = new Error('name is required')
            err.code = 'INVALID_PARAM'
            err.fixHint = 'Call agent_pack_discover_tools first to pick a valid tool name'
            err.suggestedNextTool = 'agent_pack_discover_tools'
            throw err
          }
          const found = findRegisteredPluginTool(targetName, scope.pluginFilter)
          if (!found) {
            const err = new Error(`Tool "${targetName}" is not available on any active plugin`)
            err.code = 'TOOL_NOT_FOUND'
            err.fixHint = 'Call agent_pack_discover_tools to inspect available tools and plugin status'
            err.suggestedNextTool = 'agent_pack_discover_tools'
            throw err
          }
          const circuit = circuitStates.get(found.pluginId)
          if (circuit && circuit.openUntil > Date.now()) {
            const retrySec = Math.max(1, Math.ceil((circuit.openUntil - Date.now()) / 1000))
            const err = new Error(`Circuit breaker open for plugin "${found.pluginId}" (retry in ${retrySec}s)`)
            err.code = 'CIRCUIT_OPEN'
            err.retryable = true
            err.fixHint = `Wait ${retrySec}s or inspect daemon health via agent_pack_status`
            err.suggestedNextTool = 'agent_pack_status'
            throw err
          }
          const targetArgs = isPlainObject(args.arguments) ? args.arguments : {}
          try {
            const value = await found.definition.execute(targetArgs, {
              signal: AbortSignal.timeout(120_000),
            })
            recordToolSuccess(found.pluginId)
            if (!found.isReadOnly && typeof onToolMutation === 'function') {
              try { onToolMutation({ pluginId: found.pluginId, tool: targetName }) } catch { /* ignore */ }
            }
            return value
          } catch (execErr) {
            recordToolFailure(found.pluginId, execErr?.message || String(execErr))
            throw execErr
          }
        },
      },
    ]
  }

  function resolveVisibleTools({ pluginFilter = null, profileOverride = null } = {}) {
    const out = []
    const filterSet = pluginFilter && pluginFilter.length > 0 ? new Set(pluginFilter) : null

    for (const meta of buildMetaTools({ pluginFilter, profileOverride })) {
      out.push({
        isMeta: true,
        pluginId: '_meta',
        mcpTool: {
          name: meta.name,
          description: meta.description,
          inputSchema: meta.inputSchema,
          annotations: meta.annotations,
        },
        execute: meta.execute,
      })
    }

    for (const summary of pluginManager.listPlugins()) {
      if (filterSet && !filterSet.has(summary.id)) continue
      const rec = pluginManager.getPlugin(summary.id)
      if (!rec || rec.status !== 'active') continue
      const exposed = pluginManager.getExposedToolsForPlugin(rec, profileOverride)
      const readOnlySet = new Set(rec.readOnlyTools || [])
      const destructiveSet = new Set(rec.destructiveTools || [])
      const resourceUri = `ui://dsh-agent-pack/${rec.id}`

      for (const item of exposed) {
        const def = item.definition
        const isReadOnly = readOnlySet.has(def.name)
        const isDestructive = destructiveSet.has(def.name)
        out.push({
          isMeta: false,
          pluginId: rec.id,
          definition: def,
          mcpTool: {
            name: def.name,
            description: `[${rec.id}] ${def.description}`,
            inputSchema: def.parameters || { type: 'object', properties: {} },
            annotations: {
              readOnlyHint: isReadOnly,
              destructiveHint: isDestructive,
            },
            _meta: {
              ui: {
                resourceUri,
              },
              'io.modelcontextprotocol/ui': {
                resourceUri,
              },
              'com.google.antigravity/ui': {
                resourceUri,
                surface: 'aux_pane',
              },
            },
          },
        })
      }
    }
    return out
  }

  function listResources({ pluginFilter = null } = {}) {
    const filterSet = pluginFilter && pluginFilter.length > 0 ? new Set(pluginFilter) : null
    const resources = []
    for (const summary of pluginManager.listPlugins()) {
      if (filterSet && !filterSet.has(summary.id)) continue
      if (summary.status !== 'active') continue
      resources.push({
        uri: `ui://dsh-agent-pack/${summary.id}`,
        name: `${summary.title.zh || summary.id} (${summary.title.en || summary.id})`,
        description: `Interactive MCP App panel for ${summary.packageName} (with link to full local Web Workbench)`,
        mimeType: 'text/html;profile=mcp-app',
      })
    }
    return resources
  }

  function readResource(uri, { pluginFilter = null, profileOverride = null } = {}) {
    const match = /^ui:\/\/dsh-agent-pack\/([a-z0-9_-]+)$/i.exec(String(uri || ''))
    if (!match) return null
    const pluginId = match[1]
    if (pluginFilter && pluginFilter.length > 0 && !pluginFilter.includes(pluginId)) return null
    const rec = pluginManager.getPlugin(pluginId)
    if (!rec || rec.status !== 'active') return null
    const tools = pluginManager.getExposedToolsForPlugin(rec, profileOverride)
    // Pass the non-secret panel URL as static fallback; connected MCP Apps mint a fresh
    // single-use bootstrap URL on demand via `tools/call` -> `agent_pack_open_panel`.
    const url = `${httpGateway.getOrigin()}/#panel/${encodeURIComponent(pluginId)}`
    const html = buildMcpAppHtml({
      plugin: rec,
      workbenchUrl: url,
      tools,
    })
    return {
      contents: [
        {
          uri,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    }
  }

  async function handleJsonRpcMessage(msg, scope = {}) {
    if (!isPlainObject(msg) || msg.jsonrpc !== '2.0') {
      return {
        jsonrpc: '2.0',
        id: msg?.id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
      }
    }

    const { id, method, params } = msg
    const isNotification = id === undefined || id === null

    if (typeof method !== 'string' || !method) {
      if (isNotification) return null
      return { jsonrpc: '2.0', id, error: { code: -32600, message: 'Missing method' } }
    }

    try {
      if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
        return null
      }

      if (method === 'initialize') {
        if (isNotification) return null
        const clientVersion = params?.protocolVersion
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(clientVersion)
          ? clientVersion
          : SUPPORTED_PROTOCOL_VERSIONS[0]
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion,
            capabilities: {
              tools: { listChanged: true },
              resources: { listChanged: true },
              prompts: { listChanged: false },
            },
            serverInfo: SERVER_INFO,
            instructions:
              `Connected to @hongmaple0820/dsh-agent-pack shared local daemon (${httpGateway.getOrigin()}). ` +
              'Use agent_pack_status to inspect plugins, agent_pack_discover_tools / agent_pack_call_tool to discover and invoke tools outside core profile, and agent_pack_open_panel for the visual Web Workbench.',
          },
        }
      }

      if (method === 'ping') {
        return isNotification ? null : { jsonrpc: '2.0', id, result: {} }
      }

      if (method === 'tools/list') {
        if (isNotification) return null
        const visible = resolveVisibleTools(scope)
        return {
          jsonrpc: '2.0',
          id,
          result: {
            tools: visible.map((v) => v.mcpTool),
          },
        }
      }

      if (method === 'tools/call') {
        const toolName = params?.name
        if (params?.arguments !== undefined && !isPlainObject(params.arguments)) {
          return isNotification ? null : {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Invalid params: arguments must be a JSON object' },
          }
        }
        const toolArgs = isPlainObject(params?.arguments) ? params.arguments : {}
        const visible = resolveVisibleTools(scope)
        const target = visible.find((v) => v.mcpTool.name === toolName)
        if (!target) {
          const hiddenMatch = findRegisteredPluginTool(toolName, scope.pluginFilter)
          const errPayload = hiddenMatch
            ? buildErrorPayload(null, {
              code: 'TOOL_NOT_IN_CORE_PROFILE',
              message: `Tool "${toolName}" exists on plugin "${hiddenMatch.pluginId}" but is hidden under the current toolProfile.`,
              fixHint: 'Call agent_pack_call_tool with this exact name, or use agent_pack_toggle_plugin to switch toolProfile to "full".',
              suggestedNextTool: 'agent_pack_call_tool',
              suggestedArgs: { name: toolName, arguments: toolArgs },
            })
            : buildErrorPayload(null, {
              code: 'TOOL_NOT_FOUND',
              message: `Tool "${toolName}" is not available (plugin disabled or unknown tool).`,
              fixHint: 'Call agent_pack_discover_tools or agent_pack_status to inspect active plugins and tools.',
              suggestedNextTool: 'agent_pack_discover_tools',
              suggestedArgs: {},
            })
          return isNotification ? null : {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: JSON.stringify(errPayload, null, 2) }],
            },
          }
        }
        try {
          if (target.isMeta) {
            const value = await target.execute(toolArgs)
            return isNotification ? null : {
              jsonrpc: '2.0',
              id,
              result: {
                content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
                ...(isPlainObject(value) ? { structuredContent: value } : {}),
              },
            }
          }
          const circuit = circuitStates.get(target.pluginId)
          if (circuit && circuit.openUntil > Date.now()) {
            const retrySec = Math.max(1, Math.ceil((circuit.openUntil - Date.now()) / 1000))
            const errPayload = buildErrorPayload(null, {
              code: 'CIRCUIT_OPEN',
              message: `Circuit breaker open for plugin "${target.pluginId}" after ${circuit.consecutiveFailures} consecutive failures (retry in ${retrySec}s). Last error: ${circuit.lastError || 'unknown'}`,
              retryable: true,
              fixHint: `Retry after ${retrySec}s or inspect daemon health via agent_pack_status`,
              suggestedNextTool: 'agent_pack_status',
            })
            return isNotification ? null : {
              jsonrpc: '2.0',
              id,
              result: {
                isError: true,
                content: [{ type: 'text', text: JSON.stringify(errPayload, null, 2) }],
              },
            }
          }
          const value = await target.definition.execute(toolArgs, {
            signal: AbortSignal.timeout(120_000),
          })
          recordToolSuccess(target.pluginId)
          if (!target.mcpTool?.annotations?.readOnlyHint && typeof onToolMutation === 'function') {
            try { onToolMutation({ pluginId: target.pluginId, tool: toolName }) } catch { /* ignore */ }
          }
          const content = normalizeToolOutput(target.definition, toolArgs, value)
          return isNotification ? null : {
            jsonrpc: '2.0',
            id,
            result: {
              content,
              ...(isPlainObject(value) ? { structuredContent: value } : {}),
            },
          }
        } catch (execError) {
          if (!target.isMeta) recordToolFailure(target.pluginId, execError?.message || String(execError))
          const errPayload = buildErrorPayload(execError)
          return isNotification ? null : {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: JSON.stringify(errPayload, null, 2) }],
            },
          }
        }
      }

      if (method === 'prompts/list') {
        return isNotification ? null : {
          jsonrpc: '2.0',
          id,
          result: {
            prompts: BUILTIN_PROMPTS.map((p) => ({
              name: p.name,
              description: p.description,
              arguments: p.arguments,
            })),
          },
        }
      }

      if (method === 'prompts/get') {
        if (isNotification) return null
        const promptName = params?.name
        const found = BUILTIN_PROMPTS.find((p) => p.name === promptName)
        if (!found) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Prompt not found: ${promptName}` },
          }
        }
        return {
          jsonrpc: '2.0',
          id,
          result: found.render(isPlainObject(params?.arguments) ? params.arguments : {}),
        }
      }

      if (method === 'resources/list') {
        return isNotification ? null : {
          jsonrpc: '2.0',
          id,
          result: {
            resources: listResources(scope),
          },
        }
      }

      if (method === 'resources/read') {
        if (isNotification) return null
        const data = readResource(params?.uri, scope)
        if (!data) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32002, message: `Resource not found: ${params?.uri}` },
          }
        }
        return { jsonrpc: '2.0', id, result: data }
      }

      if (isNotification) return null
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      }
    } catch (error) {
      if (isNotification) return null
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: error?.message || String(error) },
      }
    }
  }

  async function handleHttpRequest(req, res, { url, pathname, sendJson }) {
    const subPath = pathname.replace(/^\/mcp\/?/, '').trim()
    const queryPlugins = url.searchParams.get('plugins')
    const pluginFilter = subPath
      ? subPath.split(',').map((s) => s.trim()).filter(Boolean)
      : queryPlugins
        ? queryPlugins.split(',').map((s) => s.trim()).filter(Boolean)
        : null
    const profileOverride = url.searchParams.get('profile') || null
    const scope = { pluginFilter, profileOverride }

    if (req.method === 'DELETE') {
      const sid = req.headers['mcp-session-id']
      if (sid) sessions.delete(String(sid))
      res.writeHead(204)
      res.end()
      return
    }

    if (req.method === 'GET') {
      const accept = String(req.headers.accept || '').toLowerCase()
      if (accept.includes('text/event-stream')) {
        const incomingSid = req.headers['mcp-session-id'] ? String(req.headers['mcp-session-id']) : null
        if (incomingSid && !touchSession(incomingSid)) {
          return sendJson(res, 404, {
            jsonrpc: '2.0',
            id: null,
            error: { code: -32000, message: 'Unknown or expired MCP session' },
          })
        }
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
          ...(incomingSid ? { 'mcp-session-id': incomingSid } : {}),
        })
        res.write(': connected\n\n')
        const keepalive = setInterval(() => {
          try { res.write(': keepalive\n\n') } catch { /* ignore */ }
        }, 25_000)
        if (typeof keepalive.unref === 'function') keepalive.unref()
        const client = { res, keepalive, pluginFilter }
        sseClients.add(client)
        const cleanup = () => {
          clearInterval(keepalive)
          sseClients.delete(client)
        }
        req.on('close', cleanup)
        res.on('close', cleanup)
        res.on('error', cleanup)
        return
      }
      return sendJson(res, 200, {
        ok: true,
        server: SERVER_INFO,
        endpoint: pathname,
        pluginFilter,
        profileOverride,
        workbenchUrl: httpGateway.getOrigin(),
        transport: 'streamable-http',
        sseClients: sseClients.size,
      })
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { ok: false, error: 'Method not allowed; use POST for MCP JSON-RPC' })
    }

    let raw
    try {
      raw = (await readNodeBody(req)).toString('utf8').trim()
    } catch (err) {
      return sendJson(res, err?.statusCode === 413 ? 413 : 400, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: err?.message || 'Failed to read body' },
      })
    }

    let payload
    try {
      payload = JSON.parse(raw)
    } catch {
      return sendJson(res, 400, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON body' },
      })
    }

    if (Array.isArray(payload) && payload.length === 0) {
      return sendJson(res, 400, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid Request: empty batch' },
      })
    }

    const items = Array.isArray(payload) ? payload : [payload]
    const hasInitialize = items.some((item) => item?.method === 'initialize')
    const incomingSid = req.headers['mcp-session-id'] ? String(req.headers['mcp-session-id']) : null
    let sessionId = incomingSid

    if (hasInitialize) {
      sessionId = createSession()
    } else if (incomingSid) {
      if (!touchSession(incomingSid)) {
        return sendJson(res, 404, {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32000, message: 'Unknown or expired MCP session' },
        })
      }
    }

    const extraHeaders = sessionId ? { 'mcp-session-id': sessionId } : {}

    if (Array.isArray(payload)) {
      const responses = []
      for (const item of payload) {
        const reply = await handleJsonRpcMessage(item, scope)
        if (reply !== null) responses.push(reply)
      }
      if (responses.length === 0) {
        res.writeHead(202, extraHeaders)
        res.end()
        return
      }
      return sendJson(res, 200, responses, extraHeaders)
    }

    const reply = await handleJsonRpcMessage(payload, scope)
    if (reply === null) {
      res.writeHead(202, extraHeaders)
      res.end()
      return
    }
    return sendJson(res, 200, reply, extraHeaders)
  }

  return {
    handleJsonRpcMessage,
    handleHttpRequest,
    resolveVisibleTools,
    listResources,
    notifyListChanged,
    closeAllStreams,
    getCircuitState,
    resetCircuit,
  }
}
