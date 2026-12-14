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

  function buildMetaTools() {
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
      ...(lifecycle ? [{
        name: 'agent_pack_check_updates',
        description: 'Check npm registry for newer versions of installed @hongmaple0820/dsh-agent-pack plugins and view auto-update settings.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
        async execute() {
          const check = await lifecycle.checkUpdates()
          return {
            ...check,
            autoUpdate: lifecycle.getSettings().autoUpdate,
          }
        },
      }] : []),
    ]
  }

  function resolveVisibleTools({ pluginFilter = null, profileOverride = null } = {}) {
    const out = []
    const filterSet = pluginFilter && pluginFilter.length > 0 ? new Set(pluginFilter) : null

    for (const meta of buildMetaTools()) {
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
            },
            serverInfo: SERVER_INFO,
            instructions:
              `Connected to @hongmaple0820/dsh-agent-pack shared local daemon (${httpGateway.getOrigin()}). ` +
              'Use agent_pack_status to inspect plugins, agent_pack_toggle_plugin to switch between core/full tool sets, and agent_pack_open_panel to get a one-time link to the visual Web Workbench.',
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
          return isNotification ? null : {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: `Tool "${toolName}" is not available (plugin disabled or outside current toolProfile). Use agent_pack_status / agent_pack_toggle_plugin.` }],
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
              },
            }
          }
          const circuit = circuitStates.get(target.pluginId)
          if (circuit && circuit.openUntil > Date.now()) {
            const retrySec = Math.max(1, Math.ceil((circuit.openUntil - Date.now()) / 1000))
            return isNotification ? null : {
              jsonrpc: '2.0',
              id,
              result: {
                isError: true,
                content: [{
                  type: 'text',
                  text: `Circuit breaker open for plugin "${target.pluginId}" after ${circuit.consecutiveFailures} consecutive failures (retry in ${retrySec}s, or reload/reset plugin). Last error: ${circuit.lastError || 'unknown'}`,
                }],
              },
            }
          }
          const value = await target.definition.execute(toolArgs, {
            signal: AbortSignal.timeout(120_000),
          })
          recordToolSuccess(target.pluginId)
          const content = normalizeToolOutput(target.definition, toolArgs, value)
          return isNotification ? null : {
            jsonrpc: '2.0',
            id,
            result: { content },
          }
        } catch (execError) {
          if (!target.isMeta) recordToolFailure(target.pluginId, execError?.message || String(execError))
          return isNotification ? null : {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: execError?.message || String(execError) }],
            },
          }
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
