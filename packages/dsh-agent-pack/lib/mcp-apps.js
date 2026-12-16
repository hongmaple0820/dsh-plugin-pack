import { PACK_VERSION } from './paths.js'

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function safeInlineJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export const PLUGIN_PROFILES = Object.freeze({
  aihot: {
    id: 'aihot',
    label: 'AIHot',
    titleZh: 'AI 热点资讯雷达',
    titleEn: 'AIHot News Radar',
    badge: 'AI News & Resets',
    heavyHint: '完整时间轴、多源筛选与免费额度看板可在本地 Web 工作台查看。',
    tabs: [
      { id: 'latest', label: '最新资讯' },
      { id: 'hot', label: '热点榜' },
      { id: 'resets', label: '额度重置' },
      { id: 'tools', label: '工具调试' },
    ],
  },
  remote: {
    id: 'remote',
    label: 'Remote',
    titleZh: '远程主机运维工作台',
    titleEn: 'Remote SSH, SFTP & noVNC',
    badge: 'SSH · SFTP · noVNC',
    heavyHint: '多标签 PTY 终端、noVNC 远程桌面与大文件分块上传请打开完整本地 Web 工作台。',
    tabs: [
      { id: 'hosts', label: '主机列表' },
      { id: 'exec', label: '快捷命令' },
      { id: 'sftp', label: '文件浏览' },
      { id: 'tools', label: '工具调试' },
    ],
  },
  wxmp: {
    id: 'wxmp',
    label: 'WxMP',
    titleZh: '微信公众号追踪雷达',
    titleEn: 'WeChat MP Radar',
    badge: 'WeChat MP Radar',
    heavyHint: '微信扫码登录、专辑批量订阅与全量本地全文库请打开完整本地 Web 工作台。',
    tabs: [
      { id: 'hot', label: '热点发现' },
      { id: 'subs', label: '订阅列表' },
      { id: 'local', label: '本地文章' },
      { id: 'brief', label: '每日简报' },
      { id: 'tools', label: '工具调试' },
    ],
  },
  cicd: {
    id: 'cicd',
    label: 'CI/CD',
    titleZh: '本地优先轻量 CI/CD',
    titleEn: 'Local-First CI/CD',
    badge: 'Local-First CI/CD',
    heavyHint: '实时 WebSocket 构建日志、pipe.yml 可视化编排与审批流请打开完整本地 Web 工作台。',
    tabs: [
      { id: 'projects', label: '项目与状态' },
      { id: 'run', label: '计划与执行' },
      { id: 'logs', label: '执行日志' },
      { id: 'releases', label: '发布记录' },
      { id: 'tools', label: '工具调试' },
    ],
  },
})

function buildDefaultProfile(pluginId) {
  return PLUGIN_PROFILES[pluginId] || {
    id: pluginId,
    label: pluginId,
    titleZh: pluginId,
    titleEn: pluginId,
    badge: 'DSH Plugin',
    heavyHint: '完整可视化面板与管理功能请点击右上角打开本地 Web 工作台。',
    tabs: [{ id: 'tools', label: '工具面板' }],
  }
}

function normalizePluginEntry(entry) {
  if (typeof entry === 'string') {
    const profile = buildDefaultProfile(entry)
    return {
      id: entry,
      label: profile.label,
      title: profile.titleZh,
      subtitle: profile.titleEn,
      version: PACK_VERSION,
      badge: profile.badge,
      heavyHint: profile.heavyHint,
      tabs: profile.tabs,
    }
  }
  const id = String(entry?.id || 'plugin')
  const profile = buildDefaultProfile(id)
  return {
    id,
    label: entry?.label || profile.label || id,
    title: entry?.title?.zh || entry?.title || profile.titleZh || id,
    subtitle: entry?.title?.en || entry?.subtitle || entry?.packageName || profile.titleEn || id,
    version: entry?.version || PACK_VERSION,
    badge: entry?.badge || profile.badge,
    heavyHint: entry?.heavyHint || profile.heavyHint,
    tabs: Array.isArray(entry?.tabs) && entry.tabs.length > 0 ? entry.tabs : profile.tabs,
  }
}

function normalizeToolList(tools, fallbackPluginId = '') {
  return (tools || []).map((t) => {
    const def = t?.definition || t || {}
    const name = String(def.name || '')
    const parameters = def.inputSchema || def.parameters || { type: 'object', properties: {} }
    let pluginId = t?.pluginId || def.pluginId || ''
    if (!pluginId) {
      if (name.startsWith('aihot_')) pluginId = 'aihot'
      else if (name.startsWith('remote_')) pluginId = 'remote'
      else if (name.startsWith('wxmp_')) pluginId = 'wxmp'
      else if (name.startsWith('cicd_')) pluginId = 'cicd'
      else if (name.startsWith('agent_pack_')) pluginId = '_meta'
      else pluginId = fallbackPluginId || '_meta'
    }
    return {
      name,
      description: def.description || '',
      parameters,
      annotations: def.annotations || {},
      pluginId,
    }
  }).filter((t) => t.name)
}

function buildMcpAppsTransportCode() {
  return `
  function createTransport(BOOT, ctx) {
    let rpcSeq = 1;
    const pending = new Map();
    let hostCaps = {};
    let connected = false;
    const listeners = new Set();

    function postRpc(payload) {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
    }

    function rpcCall(method, params, timeoutMs = 20000) {
      return new Promise((resolve, reject) => {
        if (!window.parent || window.parent === window) {
          reject(new Error('当前为独立预览模式（无 MCP Apps 宿主上下文），请点击「打开完整工作台」使用完整功能。'));
          return;
        }
        const id = rpcSeq++;
        pending.set(id, { resolve, reject });
        postRpc({ jsonrpc: '2.0', id, method, params });
        setTimeout(() => {
          if (pending.has(id)) {
            pending.delete(id);
            reject(new Error('宿主未响应 MCP Apps RPC（' + method + ' 超时）'));
          }
        }, timeoutMs);
      });
    }

    window.addEventListener('message', (ev) => {
      if (ev.source !== window.parent) return;
      const msg = ev.data;
      if (!msg || msg.jsonrpc !== '2.0') return;
      if (msg.id !== undefined && msg.id !== null && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || 'MCP Apps RPC error'));
        else p.resolve(msg.result);
        return;
      }
      if (msg.method === 'ui/notifications/host-context-changed') {
        ctx.applyHostContext(msg.params);
      } else if (msg.method === 'ui/notifications/tool-result' && msg.params) {
        for (const fn of listeners) fn({ type: 'tool-result', params: msg.params });
      } else if (msg.method === 'ui/notifications/tool-input' && msg.params) {
        for (const fn of listeners) fn({ type: 'tool-input', params: msg.params });
      }
    });

    return {
      kind: 'mcp-apps',
      supportsRefresh: false,
      async init() {
        try {
          const res = await rpcCall('ui/initialize', {
            protocolVersion: '2026-01-26',
            appInfo: { name: 'dsh-agent-pack-' + BOOT.pluginId, version: BOOT.version },
            appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] },
          }, 4000);
          connected = true;
          hostCaps = (res && res.hostCapabilities) || {};
          ctx.applyHostContext(res && res.hostContext);
          postRpc({ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} });
          return {
            connected: true,
            statusKind: 'ok',
            statusText: '已连接到 MCP Apps 宿主，可点击上方功能按钮实时交互',
          };
        } catch {
          connected = false;
          return {
            connected: false,
            statusKind: '',
            statusText: '未检测到 MCP Apps 宿主握手（支持在 Antigravity / ZCode / Codex 内嵌运行，或点击右上角打开本地工作台）',
          };
        }
      },
      async getStatus() {
        return { running: connected, plugins: [] };
      },
      async listTools() {
        return BOOT.tools || [];
      },
      async callTool(name, args) {
        return rpcCall('tools/call', { name, arguments: args || {} });
      },
      async openWorkbench(panelId) {
        let url = BOOT.workbenchUrl;
        if (connected) {
          try {
            const res = await rpcCall('tools/call', {
              name: 'agent_pack_open_panel',
              arguments: { pluginId: panelId || BOOT.pluginId },
            }, 8000);
            const raw = ctx.extractText(res);
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed.workbenchUrl === 'string') {
              url = parsed.workbenchUrl;
            }
          } catch {
            /* fallback to initial panel URL */
          }
        }
        return { ok: Boolean(url), url };
      },
      async openExternalUrl(url) {
        if (!url || !/^https?:\\/\\//i.test(url)) return false;
        if (hostCaps.openLinks) {
          try {
            await rpcCall('ui/open-link', { url }, 5000);
            return true;
          } catch {
            /* fall through */
          }
        }
        try {
          const opened = window.open(url, '_blank', 'noopener,noreferrer');
          return Boolean(opened);
        } catch {
          return false;
        }
      },
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  }`
}

function buildOrcaTransportCode() {
  return `
  function createTransport(BOOT, ctx) {
    const hasOrca = Boolean(window.orca && typeof window.orca.invoke === 'function');
    const listeners = new Set();

    function invoke(method, payload) {
      if (!hasOrca) {
        return Promise.reject(new Error('未检测到 Orca 宿主桥（window.orca.invoke），请在 Orca 侧边栏中打开此面板。'));
      }
      return window.orca.invoke(method, payload || {});
    }

    const emitUpdate = (payload) => {
      for (const fn of listeners) fn({ type: 'host-update', payload });
    };

    try {
      if (window.orca && typeof window.orca.on === 'function') {
        window.orca.on('dsh.update', emitUpdate);
      } else if (window.orca && window.orca.panels && typeof window.orca.panels.on === 'function') {
        window.orca.panels.on('dsh.update', emitUpdate);
      }
      window.addEventListener('dsh.update', (ev) => emitUpdate(ev && ev.detail));
    } catch {
      /* optional host event stream */
    }

    return {
      kind: 'orca',
      supportsRefresh: true,
      async init() {
        if (!hasOrca) {
          return {
            connected: false,
            running: false,
            plugins: [],
            statusKind: '',
            statusText: '离线预览模式 · 共享本地 Daemon (127.0.0.1:47320) 需在 Orca 插件面板内调用',
          };
        }
        const status = await invoke('dsh.status', {});
        const running = Boolean(status && status.running);
        let tools = BOOT.tools || [];
        if (running) {
          try {
            const listed = await invoke('dsh.tools', { autoStart: false });
            if (listed && listed.ok && Array.isArray(listed.tools) && listed.tools.length > 0) {
              tools = listed.tools;
            }
          } catch {
            /* keep fallback tools */
          }
        }
        return {
          connected: true,
          running,
          daemon: status && status.daemon ? status.daemon : null,
          plugins: Array.isArray(status && status.plugins) ? status.plugins : [],
          tools,
          statusKind: running ? 'ok' : '',
          statusText: running
            ? '已连接 Orca trusted-worker · Daemon 运行中 (' + ((status.daemon && status.daemon.origin) || '127.0.0.1:47320') + ')'
            : '已连接 Orca trusted-worker · Daemon 待机中（点击任意业务操作将自动拉起）',
        };
      },
      async getStatus(opts) {
        const res = await invoke('dsh.status', opts || {});
        if (res && res.ok === false) throw new Error(res.error || 'dsh.status failed');
        return {
          running: Boolean(res && res.running),
          daemon: res && res.daemon ? res.daemon : null,
          plugins: Array.isArray(res && res.plugins) ? res.plugins : [],
        };
      },
      async listTools(pluginId, opts) {
        const payload = { ...(opts || {}) };
        if (pluginId && pluginId !== 'overview' && pluginId !== '_meta') payload.pluginId = pluginId;
        const res = await invoke('dsh.tools', payload);
        if (res && res.ok === false) throw new Error(res.error || 'dsh.tools failed');
        return Array.isArray(res && res.tools) ? res.tools : [];
      },
      async callTool(name, args) {
        const res = await invoke('dsh.tool', { name, arguments: args || {} });
        if (!res) throw new Error('Orca worker returned empty response');
        if (res.ok === false && (!Array.isArray(res.content) || res.content.length === 0)) {
          throw new Error(res.error || ('工具调用失败: ' + name));
        }
        return {
          isError: res.ok === false || Boolean(res.isError),
          content: Array.isArray(res.content) ? res.content : [{ type: 'text', text: String(res.error || 'OK') }],
          structuredContent: res.structuredContent,
        };
      },
      async openWorkbench(panelId) {
        const target = panelId && panelId !== 'overview' ? panelId : BOOT.defaultPanel;
        const res = await invoke('dsh.openWorkbench', { panel: target });
        if (!res || !res.ok || !res.url) {
          return { ok: false, error: (res && res.error) || '未获取到工作台链接' };
        }
        return { ok: true, url: res.url };
      },
      async openExternalUrl(url) {
        if (!url || !/^https?:\\/\\//i.test(url)) return false;
        try {
          if (window.orca && typeof window.orca.openExternal === 'function') {
            await window.orca.openExternal(url);
            return true;
          }
        } catch {
          /* fall through */
        }
        try {
          const opened = window.open(url, '_blank', 'noopener,noreferrer');
          return Boolean(opened);
        } catch {
          return false;
        }
      },
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  }`
}

function buildMagpieTransportCode() {
  return `
  function createTransport(BOOT, ctx) {
    const token = String((BOOT && BOOT.panelToken) || '');
    const listeners = new Set();

    async function apiFetch(relPath, options = {}) {
      const headers = {
        'x-dsh-panel-token': token,
        ...(options.body ? { 'content-type': 'application/json' } : {}),
      };
      const res = await fetch(relPath, {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        cache: 'no-store',
        credentials: 'omit',
      });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* non-json */ }
      if (!res.ok) {
        throw new Error((data && data.error) || ('HTTP ' + res.status));
      }
      return data || {};
    }

    return {
      kind: 'magpie',
      supportsRefresh: true,
      async init() {
        if (!token) {
          return {
            connected: false,
            running: false,
            plugins: [],
            statusKind: 'err',
            statusText: '面板会话令牌缺失，请刷新页面重新建立 Magpie 面板连接',
          };
        }
        const st = await apiFetch('./api/status');
        let tools = BOOT.tools || [];
        try {
          const listed = await apiFetch('./api/tools');
          if (listed && listed.ok && Array.isArray(listed.tools) && listed.tools.length > 0) {
            tools = listed.tools;
          }
        } catch {
          /* keep bootstrap tools */
        }
        return {
          connected: true,
          running: Boolean(st && st.running),
          daemon: (st && st.daemon) || null,
          plugins: Array.isArray(st && st.plugins) ? st.plugins : [],
          tools,
          statusKind: 'ok',
          statusText: '已连接共享本地 Daemon (' + ((st && st.daemon && st.daemon.origin) || '127.0.0.1:47320') + ') · Magpie 隔离会话',
        };
      },
      async getStatus() {
        const st = await apiFetch('./api/status');
        return {
          running: Boolean(st && st.running),
          daemon: (st && st.daemon) || null,
          plugins: Array.isArray(st && st.plugins) ? st.plugins : [],
        };
      },
      async listTools(pluginId) {
        const qs = pluginId && pluginId !== 'overview' && pluginId !== '_meta'
          ? ('?pluginId=' + encodeURIComponent(pluginId))
          : '';
        const res = await apiFetch('./api/tools' + qs);
        return Array.isArray(res && res.tools) ? res.tools : [];
      },
      async callTool(name, args) {
        const res = await apiFetch('./api/tool', {
          method: 'POST',
          body: { name, arguments: args || {} },
        });
        return {
          isError: res.ok === false || Boolean(res.isError),
          content: Array.isArray(res.content) ? res.content : [{ type: 'text', text: String(res.error || 'OK') }],
          structuredContent: res.structuredContent,
        };
      },
      async openWorkbench(panelId) {
        const target = panelId && panelId !== 'overview' ? panelId : BOOT.defaultPanel;
        const res = await apiFetch('./api/open-workbench', {
          method: 'POST',
          body: { panel: target },
        });
        if (!res || !res.ok || !res.url) {
          return { ok: false, error: (res && res.error) || '未获取到工作台链接' };
        }
        return { ok: true, url: res.url };
      },
      async openExternalUrl(url) {
        if (!url || !/^https?:\\/\\//i.test(url)) return false;
        try {
          const opened = window.open(url, '_blank', 'noopener,noreferrer');
          return Boolean(opened);
        } catch {
          return false;
        }
      },
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  }`
}

const PANEL_CSS = `  :root{
    --bg:#0d1017;--surface:#151923;--surface-2:#1c2230;--border:rgba(255,255,255,.10);
    --text:#eef2f7;--muted:#8d99ae;--accent:#4f8cff;--accent-soft:rgba(79,140,255,.15);
    --ok:#22c55e;--warn:#f59e0b;--err:#ef4444;--radius:10px;--font:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;
    --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  }
  @media (prefers-color-scheme: light){
    :root:not([data-theme="dark"]){
      --bg:#f6f8fb;--surface:#ffffff;--surface-2:#f0f4f9;--border:rgba(15,23,42,.10);
      --text:#0f172a;--muted:#64748b;--accent:#2563eb;--accent-soft:rgba(37,99,235,.10);
    }
  }
  html[data-theme="light"]{
    --bg:#f6f8fb;--surface:#ffffff;--surface-2:#f0f4f9;--border:rgba(15,23,42,.10);
    --text:#0f172a;--muted:#64748b;--accent:#2563eb;--accent-soft:rgba(37,99,235,.10);
  }
  *{box-sizing:border-box}
  body{margin:0;padding:12px;font:13px/1.55 var(--font);background:var(--bg);color:var(--text)}
  .shell{display:flex;flex-direction:column;gap:10px;max-width:980px;margin:0 auto}
  .head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius)}
  .head-left{display:flex;flex-direction:column;gap:2px;min-width:0}
  .title-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .title{font-size:14.5px;font-weight:650;margin:0}
  .badge{font-size:11px;padding:2px 7px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-weight:500}
  .badge-ok{background:rgba(34,197,94,.16);color:var(--ok)}
  .badge-warn{background:rgba(245,158,11,.16);color:var(--warn)}
  .badge-err{background:rgba(239,68,68,.16);color:var(--err)}
  .sub{font-size:11.5px;color:var(--muted)}
  .head-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .plugin-bar{display:flex;gap:5px;flex-wrap:wrap;padding:5px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius)}
  .plugin-btn{appearance:none;border:1px solid transparent;background:transparent;color:var(--muted);padding:6px 11px;border-radius:7px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:550;display:inline-flex;align-items:center;gap:6px;transition:background .15s,color .15s,border-color .15s}
  .plugin-btn:hover{color:var(--text);background:var(--surface-2)}
  .plugin-btn[aria-selected="true"]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
  .tabs{display:flex;gap:4px;flex-wrap:wrap;padding:4px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius)}
  .tab{appearance:none;border:0;background:transparent;color:var(--muted);padding:6px 11px;border-radius:7px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:500;transition:background .15s,color .15s}
  .tab:hover{color:var(--text);background:var(--surface-2)}
  .tab[aria-selected="true"]{background:var(--accent);color:#fff}
  .hidden{display:none!important}
  .panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:12px;display:flex;flex-direction:column;gap:10px}
  .controls{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .input,.select,.textarea{background:var(--surface-2);color:var(--text);border:1px solid var(--border);border-radius:7px;padding:6px 9px;font:inherit;font-size:12.5px;outline:none}
  .input:focus,.select:focus,.textarea:focus{border-color:var(--accent)}
  .input-grow{flex:1 1 180px;min-width:140px}
  .textarea{width:100%;min-height:72px;font-family:var(--mono);font-size:12px;resize:vertical}
  .btn{appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text);padding:6px 11px;border-radius:7px;cursor:pointer;font:inherit;font-size:12px;font-weight:500;display:inline-flex;align-items:center;gap:5px;text-decoration:none}
  .btn:hover:not(:disabled){border-color:var(--accent)}
  .btn:disabled{opacity:.55;cursor:not-allowed}
  .btn-primary{background:var(--accent);border-color:var(--accent);color:#fff}
  .btn-danger{border-color:rgba(239,68,68,.45);color:var(--err)}
  .btn-sm{padding:4px 8px;font-size:11.5px}
  .pill-row{display:flex;flex-wrap:wrap;gap:6px}
  .pill{border:1px solid var(--border);background:var(--surface-2);color:var(--text);padding:4px 9px;border-radius:999px;font-size:11.5px;cursor:pointer}
  .pill[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
  .overview-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
  .ov-card{background:var(--surface-2);border:1px solid var(--border);border-radius:9px;padding:11px;display:flex;flex-direction:column;gap:8px}
  .ov-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
  .ov-title{font-weight:650;font-size:13px}
  .ov-meta{font-size:11.5px;color:var(--muted)}
  .ov-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:auto}
  .status-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--muted);padding:6px 10px;background:var(--surface-2);border-radius:7px}
  .status-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .link-box{background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:3px 7px;font-family:var(--mono);font-size:11px;width:240px;max-width:100%}
  .status-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--muted);margin-right:6px;flex-shrink:0}
  .status-dot.ok{background:var(--ok)}
  .status-dot.busy{background:var(--warn)}
  .status-dot.err{background:var(--err)}
  .output-wrap{background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:12px;max-height:420px;overflow:auto}
  .md-h{font-weight:650;margin:10px 0 4px;color:var(--text)}
  .md-h:first-child{margin-top:0}
  .md-h1{font-size:15px}
  .md-h2{font-size:13.5px}
  .md-h3{font-size:12.5px;color:var(--accent)}
  .md-p{margin:4px 0;white-space:pre-wrap;word-break:break-word}
  .md-li{margin:3px 0 3px 16px;word-break:break-word}
  .md-code{font-family:var(--mono);font-size:11.5px;background:rgba(127,127,127,.16);padding:1px 4px;border-radius:4px}
  .md-pre{margin:6px 0;padding:8px 10px;border-radius:6px;background:var(--bg);border:1px solid var(--border);font-family:var(--mono);font-size:11.5px;white-space:pre-wrap;word-break:break-word;overflow-x:auto}
  .md-link{color:var(--accent);text-decoration:underline;cursor:pointer;word-break:break-all}
  .hint-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 10px;border-radius:8px;background:var(--accent-soft);font-size:12px;color:var(--text)}
  .check-label{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--muted);cursor:pointer}`

export function getPanelCss() {
  return PANEL_CSS + '\n'
}

function resolvePanelConfig({
  transportMode = 'mcp-apps',
  bundleName = '',
  title,
  subtitle,
  version = PACK_VERSION,
  defaultPlugin,
  defaultPanel = 'plugins',
  plugins = [],
  workbenchUrl = '',
  tools = [],
  subtitleBadge,
  panelToken = '',
}) {
  const normalizedPlugins = (plugins || []).map(normalizePluginEntry)
  if (normalizedPlugins.length === 0) {
    normalizedPlugins.push(normalizePluginEntry(defaultPlugin || 'plugin'))
  }
  const multiPlugin = normalizedPlugins.length > 1
  const initialPlugin = defaultPlugin || (multiPlugin ? 'overview' : normalizedPlugins[0].id)
  const primaryPlugin = normalizedPlugins[0]
  const resolvedTitle = title || (multiPlugin ? 'DSH 多 Agent 插件工作台' : primaryPlugin.title)
  const resolvedSubtitle = subtitle || (multiPlugin ? 'DSH Agent Pack (All-in-One)' : primaryPlugin.subtitle)
  const resolvedBadge = subtitleBadge || (
    transportMode === 'orca'
      ? 'Orca Panel (trusted-worker)'
      : transportMode === 'magpie'
        ? 'Magpie Panel (isolated service)'
        : 'MCP App (SEP-1865)'
  )
  const headerBadge = multiPlugin
    ? `${normalizedPlugins.length} Plugins · Interactive`
    : primaryPlugin.badge
  const normalizedTools = normalizeToolList(tools, multiPlugin ? '' : primaryPlugin.id)

  const bootPayload = {
    transportMode,
    bundleName: String(bundleName || ''),
    multiPlugin,
    pluginId: primaryPlugin.id,
    activePlugin: initialPlugin,
    defaultPanel: String(defaultPanel || (multiPlugin ? 'plugins' : primaryPlugin.id)),
    title: resolvedTitle,
    subtitle: resolvedSubtitle,
    version: String(version || PACK_VERSION),
    packVersion: PACK_VERSION,
    workbenchUrl: String(workbenchUrl || ''),
    ...(panelToken ? { panelToken: String(panelToken) } : {}),
    profile: {
      badge: primaryPlugin.badge,
      heavyHint: primaryPlugin.heavyHint,
      tabs: primaryPlugin.tabs,
    },
    plugins: normalizedPlugins,
    tools: normalizedTools,
  }

  return {
    resolvedTitle,
    resolvedSubtitle,
    resolvedBadge,
    headerBadge,
    multiPlugin,
    primaryPlugin,
    version: String(version || PACK_VERSION),
    bootPayload,
  }
}

function buildPanelShellBody({ resolvedTitle, headerBadge, resolvedSubtitle, version, resolvedBadge, multiPlugin, primaryPlugin }) {
  return `  <div class="shell">
    <header class="head">
      <div class="head-left">
        <div class="title-row">
          <h1 class="title" id="headerTitle">${escapeHtml(resolvedTitle)}</h1>
          <span class="badge" id="headerBadge">${escapeHtml(headerBadge)}</span>
        </div>
        <div class="sub" id="headerSub">${escapeHtml(resolvedSubtitle)} · v${escapeHtml(version)} · ${escapeHtml(resolvedBadge)}</div>
      </div>
      <div class="head-actions">
        <button type="button" class="btn btn-sm hidden" id="refreshBtn">刷新状态</button>
        <button type="button" class="btn btn-sm" id="copyBtn">复制输出</button>
        <button type="button" class="btn btn-primary btn-sm" id="openWorkbenchBtn">打开完整工作台 ↗</button>
      </div>
    </header>

    <nav class="plugin-bar${multiPlugin ? '' : ' hidden'}" id="pluginBar" role="tablist" aria-label="Plugins"></nav>
    <nav class="tabs" id="tabBar" role="tablist" aria-label="Views"></nav>

    <main class="panel">
      <div id="viewControls"></div>
      <div class="status-bar">
        <span><span class="status-dot" id="statusDot"></span><span id="statusText">准备就绪 · 正在初始化面板...</span></span>
        <span class="status-right">
          <input type="text" readonly class="link-box hidden" id="fallbackLinkInput" aria-label="One-time Workbench URL" />
          <button type="button" class="btn btn-sm hidden" id="copyLinkBtn">复制一次性链接</button>
          <span id="elapsedText"></span>
        </span>
      </div>
      <div class="output-wrap" id="output"></div>
      <div class="hint-banner">
        <span id="heavyHintText">${escapeHtml(primaryPlugin.heavyHint)}</span>
        <button type="button" class="btn btn-sm" id="bannerWorkbenchBtn">进入完整工作台</button>
      </div>
    </main>
  </div>`
}

function buildPanelRuntimeScript({ transportMode, bootExpr }) {
  const transportCode = transportMode === 'orca'
    ? buildOrcaTransportCode()
    : transportMode === 'magpie'
      ? buildMagpieTransportCode()
      : buildMcpAppsTransportCode()

  return `(() => {
  const BOOT = ${bootExpr};
  if (!BOOT || !Array.isArray(BOOT.plugins)) return;
${transportCode}
${PANEL_RUNTIME_BODY}
})();\n`
}

const PANEL_RUNTIME_BODY = `
  const pluginMap = new Map();
  for (const p of BOOT.plugins) pluginMap.set(p.id, p);

  const state = {
    activePlugin: BOOT.activePlugin,
    connected: false,
    running: false,
    daemon: null,
    livePlugins: [],
    tools: Array.isArray(BOOT.tools) ? BOOT.tools.slice() : [],
    busy: false,
    pendingWorkbenchUrl: '',
    byPlugin: {},
  };

  function getPluginMeta(id) {
    return pluginMap.get(id) || BOOT.plugins[0];
  }

  function getPluginState(pluginId) {
    const key = pluginId || 'overview';
    if (!state.byPlugin[key]) {
      const meta = pluginMap.get(key);
      const firstTab = (meta && meta.tabs && meta.tabs[0] && meta.tabs[0].id) || 'tools';
      state.byPlugin[key] = {
        tab: firstTab,
        lastRawText: '',
        aihotResetService: 'codex',
        remoteHosts: [],
        selectedHost: '',
        selectedTool: '',
        toolArgsText: '{}',
        toolArgsEdited: false,
      };
    }
    return state.byPlugin[key];
  }

  const headerTitle = document.getElementById('headerTitle');
  const headerBadge = document.getElementById('headerBadge');
  const headerSub = document.getElementById('headerSub');
  const pluginBar = document.getElementById('pluginBar');
  const tabBar = document.getElementById('tabBar');
  const viewControls = document.getElementById('viewControls');
  const outputEl = document.getElementById('output');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const elapsedText = document.getElementById('elapsedText');
  const heavyHintText = document.getElementById('heavyHintText');
  const refreshBtn = document.getElementById('refreshBtn');
  const copyBtn = document.getElementById('copyBtn');
  const fallbackLinkInput = document.getElementById('fallbackLinkInput');
  const copyLinkBtn = document.getElementById('copyLinkBtn');
  const openWorkbenchBtn = document.getElementById('openWorkbenchBtn');
  const bannerWorkbenchBtn = document.getElementById('bannerWorkbenchBtn');

  function setStatus(kind, text, elapsed) {
    statusDot.className = 'status-dot' + (kind ? ' ' + kind : '');
    statusText.textContent = text;
    elapsedText.textContent = elapsed || '';
    if (kind !== 'err') {
      state.pendingWorkbenchUrl = '';
      copyLinkBtn.classList.add('hidden');
      if (fallbackLinkInput) {
        fallbackLinkInput.value = '';
        fallbackLinkInput.classList.add('hidden');
      }
    }
  }

  function applyHostContext(ctx) {
    if (!ctx || typeof ctx !== 'object') return;
    if (ctx.theme === 'light' || ctx.theme === 'dark') {
      document.documentElement.setAttribute('data-theme', ctx.theme);
    }
  }

  function safeDisplayOrigin(rawUrl) {
    try {
      const u = new URL(rawUrl);
      return u.origin + (u.hash || '');
    } catch {
      return '本地工作台';
    }
  }

  function extractText(result) {
    if (!result) return '';
    if (typeof result === 'string') return result;
    if (Array.isArray(result.content)) {
      return result.content.map((c) => (typeof c?.text === 'string' ? c.text : JSON.stringify(c))).join('\\n');
    }
    return JSON.stringify(result, null, 2);
  }

  function inferToolPluginId(tool) {
    if (tool && tool.pluginId) return tool.pluginId;
    const name = String((tool && tool.name) || '');
    if (name.startsWith('aihot_')) return 'aihot';
    if (name.startsWith('remote_')) return 'remote';
    if (name.startsWith('wxmp_')) return 'wxmp';
    if (name.startsWith('cicd_')) return 'cicd';
    if (name.startsWith('agent_pack_')) return '_meta';
    return BOOT.multiPlugin ? '_meta' : BOOT.pluginId;
  }

  function normalizeIncomingTools(list) {
    return (Array.isArray(list) ? list : []).map((t) => ({
      name: String(t && t.name || ''),
      description: String(t && t.description || ''),
      parameters: (t && (t.inputSchema || t.parameters)) || { type: 'object', properties: {} },
      annotations: (t && t.annotations) || {},
      pluginId: inferToolPluginId(t),
    })).filter((t) => t.name);
  }

  function getToolsForPlugin(pluginId) {
    if (!BOOT.multiPlugin) return state.tools;
    if (!pluginId || pluginId === 'overview') return state.tools;
    const exact = state.tools.filter((t) => t.pluginId === pluginId);
    const meta = state.tools.filter((t) => t.pluginId === '_meta');
    return exact.length > 0 ? exact.concat(meta) : state.tools;
  }

  function buildSchemaSkeleton(schema) {
    if (!schema || typeof schema !== 'object') return {};
    const props = schema.properties && typeof schema.properties === 'object' ? schema.properties : null;
    if (!props) return {};
    const required = new Set(Array.isArray(schema.required) ? schema.required : []);
    const out = {};
    for (const [key, spec] of Object.entries(props)) {
      if (!required.has(key) && Object.keys(props).length > 4) continue;
      if (spec && spec.default !== undefined) out[key] = spec.default;
      else if (spec && Array.isArray(spec.enum) && spec.enum.length > 0) out[key] = spec.enum[0];
      else if (spec && spec.type === 'number' || spec && spec.type === 'integer') out[key] = 0;
      else if (spec && spec.type === 'boolean') out[key] = false;
      else if (spec && spec.type === 'array') out[key] = [];
      else if (spec && spec.type === 'object') out[key] = {};
      else out[key] = '';
    }
    return out;
  }

  const transport = createTransport(BOOT, {
    applyHostContext,
    extractText,
  });

  if (transport.supportsRefresh) {
    refreshBtn.classList.remove('hidden');
  }

  function appendInlineTokens(parent, text) {
    const tokenRe = /(\`[^\`]+\`|https?:\\/\\/[^\\s<>)\\]]+)/g;
    let last = 0;
    let m;
    while ((m = tokenRe.exec(text)) !== null) {
      if (m.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      }
      const tok = m[0];
      if (tok.startsWith('\`') && tok.endsWith('\`')) {
        const code = document.createElement('code');
        code.className = 'md-code';
        code.textContent = tok.slice(1, -1);
        parent.appendChild(code);
      } else {
        const a = document.createElement('a');
        a.className = 'md-link';
        a.textContent = tok;
        a.href = '#';
        a.onclick = (e) => {
          e.preventDefault();
          transport.openExternalUrl(tok);
        };
        parent.appendChild(a);
      }
      last = m.index + tok.length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function renderStructuredText(raw, targetPluginId) {
    const ps = getPluginState(targetPluginId || state.activePlugin);
    ps.lastRawText = String(raw || '');
    if (targetPluginId && targetPluginId !== state.activePlugin) return;
    outputEl.textContent = '';
    if (!ps.lastRawText.trim()) {
      const p = document.createElement('p');
      p.className = 'md-p';
      p.textContent = '（无输出内容）';
      outputEl.appendChild(p);
      return;
    }
    const lines = ps.lastRawText.split(/\\r?\\n/);
    let inFence = false;
    let fenceBuf = [];
    for (const line of lines) {
      if (line.trim().startsWith('\`\`\`')) {
        if (inFence) {
          const pre = document.createElement('pre');
          pre.className = 'md-pre';
          pre.textContent = fenceBuf.join('\\n');
          outputEl.appendChild(pre);
          fenceBuf = [];
          inFence = false;
        } else {
          inFence = true;
        }
        continue;
      }
      if (inFence) {
        fenceBuf.push(line);
        continue;
      }
      if (/^###\\s+/.test(line)) {
        const h = document.createElement('div');
        h.className = 'md-h md-h3';
        h.textContent = line.replace(/^###\\s+/, '');
        outputEl.appendChild(h);
      } else if (/^##\\s+/.test(line)) {
        const h = document.createElement('div');
        h.className = 'md-h md-h2';
        h.textContent = line.replace(/^##\\s+/, '');
        outputEl.appendChild(h);
      } else if (/^#\\s+/.test(line)) {
        const h = document.createElement('div');
        h.className = 'md-h md-h1';
        h.textContent = line.replace(/^#\\s+/, '');
        outputEl.appendChild(h);
      } else if (/^[-*]\\s+/.test(line.trim())) {
        const div = document.createElement('div');
        div.className = 'md-li';
        div.appendChild(document.createTextNode('• '));
        appendInlineTokens(div, line.trim().replace(/^[-*]\\s+/, ''));
        outputEl.appendChild(div);
      } else if (line.trim() !== '') {
        const p = document.createElement('p');
        p.className = 'md-p';
        appendInlineTokens(p, line);
        outputEl.appendChild(p);
      }
    }
    if (inFence && fenceBuf.length > 0) {
      const pre = document.createElement('pre');
      pre.className = 'md-pre';
      pre.textContent = fenceBuf.join('\\n');
      outputEl.appendChild(pre);
    }
  }

  function parseHostsFromOutput(text) {
    const found = new Set();
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.hosts) ? parsed.hosts : []);
      for (const h of list) {
        const name = h?.id || h?.name || h?.alias || h?.host;
        if (typeof name === 'string' && name.trim()) found.add(name.trim());
      }
    } catch {
      for (const line of String(text || '').split(/\\r?\\n/)) {
        const trimmed = line.trim();
        const m =
          /^[-*]\\s+([a-zA-Z0-9._-]+)\\s+\\S+@\\S+/.exec(trimmed) ||
          /^(?:[-*]\\s*)?\\*\\*([a-zA-Z0-9._-]+)\\*\\*/.exec(trimmed) ||
          /^([a-zA-Z0-9._-]+)\\s+\\(/.exec(trimmed);
        if (m) found.add(m[1]);
      }
    }
    if (found.size > 0) {
      const ps = getPluginState('remote');
      ps.remoteHosts = [...found];
      if (!ps.selectedHost) ps.selectedHost = ps.remoteHosts[0];
      return true;
    }
    return false;
  }

  async function openWorkbench(panelOverride) {
    const panelId = panelOverride || (state.activePlugin === 'overview' ? BOOT.defaultPanel : state.activePlugin);
    try {
      const res = await transport.openWorkbench(panelId);
      const url = res && res.url ? res.url : '';
      if (!url) {
        setStatus('err', (res && res.error) || '未获取到工作台地址');
        return;
      }
      const ok = await transport.openExternalUrl(url);
      if (ok) {
        setStatus('ok', '已打开本地工作台：' + safeDisplayOrigin(url));
      } else {
        state.pendingWorkbenchUrl = url;
        setStatus('err', '当前沙箱禁止直接打开外链，可点击右侧按钮复制一次性链接');
        copyLinkBtn.classList.remove('hidden');
      }
    } catch (err) {
      setStatus('err', '获取工作台链接失败：' + (err?.message || String(err)));
    }
  }

  async function refreshLiveState({ fetchTools = false, silent = false } = {}) {
    if (!transport.supportsRefresh) return;
    try {
      const st = await transport.getStatus();
      state.running = Boolean(st && st.running);
      state.daemon = (st && st.daemon) || null;
      if (Array.isArray(st && st.plugins)) {
        state.livePlugins = st.plugins;
      }
      if (fetchTools && state.running) {
        try {
          const listed = await transport.listTools();
          if (Array.isArray(listed) && listed.length > 0) {
            state.tools = normalizeIncomingTools(listed);
          }
        } catch {
          /* ignore tool list failure */
        }
      }
      renderPluginBar();
      if (state.activePlugin === 'overview') renderControls();
      else if (getPluginState(state.activePlugin).tab === 'tools') renderControls();
      if (!silent) {
        setStatus(
          state.running ? 'ok' : '',
          state.running
            ? 'Daemon 运行中 · ' + ((state.daemon && state.daemon.origin) || '127.0.0.1:47320') + ' · ' + state.tools.length + ' 工具可用'
            : 'Daemon 待机中 · 点击任意工具操作将自动启动',
        );
      }
    } catch (err) {
      if (!silent) setStatus('err', '状态刷新失败：' + (err?.message || String(err)));
    }
  }

  async function callTool(name, args = {}) {
    if (state.busy) return;
    state.busy = true;
    const activeAtCall = state.activePlugin;
    const t0 = Date.now();
    setStatus('busy', '正在调用 ' + name + ' ...');
    try {
      const res = await transport.callTool(name, args);
      const text = extractText(res);
      if (name === 'remote_hosts' && parseHostsFromOutput(text) && state.activePlugin === 'remote' && getPluginState('remote').tab === 'hosts') {
        renderControls();
      }
      renderStructuredText(text, activeAtCall);
      const ms = Date.now() - t0;
      if (res?.isError) setStatus('err', name + ' 返回错误', ms + 'ms');
      else setStatus('ok', name + ' 执行完成', ms + 'ms');
      if (transport.supportsRefresh && !state.running) {
        refreshLiveState({ fetchTools: true, silent: true });
      }
    } catch (err) {
      renderStructuredText(err?.message || String(err), activeAtCall);
      setStatus('err', '调用失败');
    } finally {
      state.busy = false;
    }
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === 'className') node.className = v;
        else if (k.startsWith('on') && typeof v === 'function') node[k.toLowerCase()] = v;
        else node.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (c === undefined || c === null) continue;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
  }

  function renderHeaderMeta() {
    if (state.activePlugin === 'overview') {
      headerTitle.textContent = BOOT.title;
      headerBadge.textContent = state.running
        ? 'Daemon 运行中 · ' + BOOT.plugins.length + ' 插件'
        : BOOT.plugins.length + ' Plugins · Interactive';
      headerBadge.className = 'badge' + (state.running ? ' badge-ok' : '');
      heavyHintText.textContent = '重交互场景（多标签 PTY / noVNC / 微信扫码 / 实时 WS 构建日志）可随时点击右侧进入本地完整 Web 工作台。';
      return;
    }
    const meta = getPluginMeta(state.activePlugin);
    headerTitle.textContent = meta.title;
    headerBadge.textContent = meta.badge;
    headerBadge.className = 'badge';
    heavyHintText.textContent = meta.heavyHint;
    if (BOOT.multiPlugin) {
      headerSub.textContent = meta.subtitle + ' · v' + meta.version + ' · ' + BOOT.bundleName;
    }
  }

  function renderOverviewView() {
    const liveById = new Map((state.livePlugins || []).map((p) => [p.id, p]));
    const summaryText = state.running
      ? '共享 Daemon 运行中：' + ((state.daemon && state.daemon.origin) || 'http://127.0.0.1:47320') + ' (v' + ((state.daemon && state.daemon.version) || BOOT.version) + ') · 当前可见工具 ' + state.tools.length + ' 个'
      : '共享 Daemon 当前处于待机状态：直接进入任意插件面板并执行操作，或点击下方按钮拉起状态检查。';

    const actionRow = el('div', { className: 'controls' },
      el('button', {
        type: 'button',
        className: 'btn btn-primary',
        onClick: () => callTool('agent_pack_status', {}),
      }, '检查 Daemon 与插件状态'),
      el('button', {
        type: 'button',
        className: 'btn',
        onClick: () => refreshLiveState({ fetchTools: true, silent: false }),
      }, '同步工具目录'),
      el('button', {
        type: 'button',
        className: 'btn',
        onClick: () => openWorkbench('plugins'),
      }, '打开全量工作台 ↗'),
    );

    const cards = BOOT.plugins.map((p) => {
      const live = liveById.get(p.id);
      const statusLabel = live
        ? (live.status || 'active') + ' · ' + (live.exposedTools || 0) + '/' + (live.totalTools || 0) + ' tools'
        : (state.running ? '已安装' : '待机就绪');
      const isOk = !live || live.status === 'active';
      return el('div', { className: 'ov-card' },
        el('div', { className: 'ov-head' },
          el('span', { className: 'ov-title' }, p.label + ' · ' + p.title),
          el('span', { className: 'badge ' + (isOk ? 'badge-ok' : 'badge-warn') }, live ? (live.toolProfile || 'core') : 'ready'),
        ),
        el('div', { className: 'ov-meta' }, p.badge + ' · ' + statusLabel),
        el('div', { className: 'ov-actions' },
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            onClick: () => selectPlugin(p.id),
          }, '进入交互面板'),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            onClick: () => openWorkbench(p.id),
          }, '工作台 ↗'),
        ),
      );
    });

    return el('div', { style: 'display:flex;flex-direction:column;gap:10px' },
      el('div', { className: 'sub' }, summaryText),
      actionRow,
      el('div', { className: 'overview-grid' }, ...cards),
    );
  }

  function renderGenericToolsView(pluginId) {
    const ps = getPluginState(pluginId);
    const list = getToolsForPlugin(pluginId);
    if (list.length === 0) {
      const refreshToolsBtn = transport.supportsRefresh
        ? el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: async () => {
            setStatus('busy', '正在拉取工具目录...');
            try {
              const fetched = await transport.listTools(pluginId, { autoStart: true });
              state.tools = normalizeIncomingTools(fetched);
              renderControls();
              setStatus('ok', '已加载 ' + state.tools.length + ' 个工具');
            } catch (err) {
              setStatus('err', '加载工具失败：' + (err?.message || String(err)));
            }
          },
        }, '拉取实时工具列表')
        : null;
      return el('div', { className: 'controls' },
        el('span', { className: 'sub' }, '暂无已加载的工具定义。'),
        refreshToolsBtn,
      );
    }

    if (!ps.selectedTool || !list.some((t) => t.name === ps.selectedTool)) {
      ps.selectedTool = list[0].name;
      if (!ps.toolArgsEdited) {
        ps.toolArgsText = JSON.stringify(buildSchemaSkeleton(list[0].parameters), null, 2);
      }
    }

    const sel = el('select', { className: 'select' },
      ...list.map((t) => el('option', { value: t.name }, t.name)),
    );
    sel.value = ps.selectedTool;
    const argsBox = el('textarea', { className: 'textarea', placeholder: '{"key": "value"}' });
    argsBox.value = ps.toolArgsText || '{}';
    argsBox.oninput = () => {
      ps.toolArgsText = argsBox.value;
      ps.toolArgsEdited = true;
    };

    const currentTool = list.find((t) => t.name === sel.value) || list[0];
    const descEl = el('div', { className: 'sub' }, currentTool ? currentTool.description : '');
    const annoRow = el('div', { className: 'pill-row' });

    function refreshToolMeta(tool) {
      descEl.textContent = tool ? tool.description : '';
      annoRow.textContent = '';
      if (tool && tool.annotations && tool.annotations.readOnlyHint) {
        annoRow.appendChild(el('span', { className: 'badge badge-ok' }, 'Read-Only'));
      }
      if (tool && tool.annotations && tool.annotations.destructiveHint) {
        annoRow.appendChild(el('span', { className: 'badge badge-warn' }, 'Write / Side-Effect'));
      }
    }
    refreshToolMeta(currentTool);

    sel.onchange = () => {
      ps.selectedTool = sel.value;
      const found = list.find((t) => t.name === sel.value);
      refreshToolMeta(found);
      if (!ps.toolArgsEdited || argsBox.value.trim() === '{}' || argsBox.value.trim() === '') {
        ps.toolArgsText = JSON.stringify(buildSchemaSkeleton(found && found.parameters), null, 2);
        argsBox.value = ps.toolArgsText;
        ps.toolArgsEdited = false;
      }
    };

    const tmplBtn = el('button', {
      type: 'button',
      className: 'btn btn-sm',
      onClick: () => {
        const found = list.find((t) => t.name === sel.value);
        ps.toolArgsText = JSON.stringify(buildSchemaSkeleton(found && found.parameters), null, 2);
        argsBox.value = ps.toolArgsText;
        ps.toolArgsEdited = false;
      },
    }, '填充参数模板');

    const runBtn = el('button', {
      type: 'button',
      className: 'btn btn-primary',
      onClick: () => {
        let parsed = {};
        try {
          parsed = argsBox.value.trim() ? JSON.parse(argsBox.value) : {};
        } catch (err) {
          setStatus('err', 'JSON 参数格式无效：' + err.message);
          return;
        }
        callTool(sel.value, parsed);
      },
    }, '执行工具');

    return el('div', { style: 'display:flex;flex-direction:column;gap:8px' },
      el('div', { className: 'controls' }, sel, runBtn, tmplBtn),
      annoRow,
      descEl,
      argsBox,
    );
  }

  function renderControls() {
    viewControls.textContent = '';
    const activeId = state.activePlugin;
    if (activeId === 'overview') {
      viewControls.appendChild(renderOverviewView());
      return;
    }

    const ps = getPluginState(activeId);
    if (ps.tab === 'tools') {
      viewControls.appendChild(renderGenericToolsView(activeId));
      return;
    }

    if (activeId === 'aihot') {
      if (ps.tab === 'latest') {
        const qInput = el('input', { className: 'input input-grow', placeholder: '输入关键词搜索 AI 资讯 (q，至少 2 字)...' });
        const winSel = el('select', { className: 'select' },
          el('option', { value: '24h' }, '最近 24h'),
          el('option', { value: '7d' }, '最近 7d'),
        );
        const modeSel = el('select', { className: 'select' },
          el('option', { value: 'selected' }, '编辑精选'),
          el('option', { value: 'all' }, '全部入库'),
        );
        const loadBtn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const q = qInput.value.trim();
            if (q.length === 1) {
              setStatus('err', '关键词检索至少需要 2 个字符，请补充关键词或清空以拉取最新资讯');
              return;
            }
            if (q.length >= 2) callTool('aihot_search', { q, window: winSel.value, limit: 10 });
            else callTool('aihot_latest', { window: winSel.value, mode: modeSel.value, limit: 10 });
          },
        }, '拉取 / 检索');
        qInput.onkeydown = (e) => { if (e.key === 'Enter') loadBtn.click(); };
        viewControls.appendChild(el('div', { className: 'controls' }, qInput, winSel, modeSel, loadBtn));
        return;
      }
      if (ps.tab === 'hot') {
        const storyInput = el('input', { className: 'input input-grow', placeholder: '可选：输入 story publicId 查看完整时间线' });
        const hotBtn = el('button', { type: 'button', className: 'btn btn-primary', onClick: () => callTool('aihot_hot', { limit: 10 }) }, '刷新 Top 10 热点');
        const storyBtn = el('button', {
          type: 'button',
          className: 'btn',
          onClick: () => {
            const id = storyInput.value.trim();
            if (!id) { setStatus('err', '请输入 story publicId'); return; }
            callTool('aihot_story', { publicId: id, limit: 20 });
          },
        }, '查看事件时间线');
        viewControls.appendChild(el('div', { className: 'controls' }, hotBtn, storyInput, storyBtn));
        return;
      }
      if (ps.tab === 'resets') {
        const services = [
          ['codex', 'Codex'],
          ['antigravity', 'Antigravity'],
          ['claude', 'Claude'],
          ['grok-bot', 'Grok Bot'],
        ];
        const row = el('div', { className: 'pill-row' },
          ...services.map(([svc, label]) => el('button', {
            type: 'button',
            className: 'pill',
            'aria-pressed': ps.aihotResetService === svc ? 'true' : 'false',
            onClick: () => {
              if (state.busy) return;
              ps.aihotResetService = svc;
              renderControls();
              callTool('aihot_resets', { service: svc });
            },
          }, label + ' 重置监控')),
        );
        viewControls.appendChild(row);
        return;
      }
    }

    if (activeId === 'remote') {
      if (ps.tab === 'hosts') {
        const loadBtn = el('button', { type: 'button', className: 'btn btn-primary', onClick: () => callTool('remote_hosts', {}) }, '加载已配置主机');
        const testBtn = el('button', {
          type: 'button',
          className: 'btn',
          onClick: () => {
            if (!ps.selectedHost) { setStatus('err', '请先加载并选择一台主机'); return; }
            callTool('remote_host_test', { host: ps.selectedHost });
          },
        }, '连通性探测');
        viewControls.appendChild(el('div', { className: 'controls' }, loadBtn, testBtn));
        if (ps.remoteHosts.length > 0) {
          viewControls.appendChild(el('div', { className: 'pill-row' },
            ...ps.remoteHosts.map((h) => el('button', {
              type: 'button',
              className: 'pill',
              'aria-pressed': ps.selectedHost === h ? 'true' : 'false',
              onClick: () => { ps.selectedHost = h; renderControls(); },
            }, '主机: ' + h)),
          ));
        }
        return;
      }
      if (ps.tab === 'exec') {
        const hostInput = el('input', { className: 'input', value: ps.selectedHost, placeholder: '主机名 / alias (如 prod-1)' });
        const cmdInput = el('input', { className: 'input input-grow', value: 'uname -a && uptime', placeholder: '输入要执行的远程命令' });
        const runBtn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const host = hostInput.value.trim();
            const command = cmdInput.value.trim();
            if (!host || !command) { setStatus('err', '请填写主机名与命令'); return; }
            ps.selectedHost = host;
            callTool('remote_exec', { host, command });
          },
        }, '执行命令');
        cmdInput.onkeydown = (e) => { if (e.key === 'Enter') runBtn.click(); };
        viewControls.appendChild(el('div', { className: 'controls' }, hostInput, cmdInput, runBtn));
        return;
      }
      if (ps.tab === 'sftp') {
        const hostInput = el('input', { className: 'input', value: ps.selectedHost, placeholder: '主机名 / alias' });
        const pathInput = el('input', { className: 'input input-grow', value: '.', placeholder: '远程目录路径 (如 /etc 或 .)' });
        const lsBtn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const host = hostInput.value.trim();
            const path = pathInput.value.trim() || '.';
            if (!host) { setStatus('err', '请填写主机名'); return; }
            ps.selectedHost = host;
            callTool('remote_ls', { host, path });
          },
        }, '浏览目录');
        viewControls.appendChild(el('div', { className: 'controls' }, hostInput, pathInput, lsBtn));
        return;
      }
    }

    if (activeId === 'wxmp') {
      if (ps.tab === 'hot') {
        const kwInput = el('input', { className: 'input input-grow', placeholder: '可选关键词过滤热点...' });
        const urlInput = el('input', { className: 'input input-grow', placeholder: '或粘贴公众号文章 URL 直接全文阅读' });
        const hotBtn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const kw = kwInput.value.trim();
            callTool('wxmp_discover_hot', kw ? { keyword: kw, limit: 15 } : { limit: 15 });
          },
        }, '刷新热点雷达');
        const readBtn = el('button', {
          type: 'button',
          className: 'btn',
          onClick: () => {
            const u = urlInput.value.trim();
            if (!u) { setStatus('err', '请输入公众号文章 URL'); return; }
            callTool('wxmp_read_article', { url: u });
          },
        }, '全文阅读');
        viewControls.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:6px' },
          el('div', { className: 'controls' }, kwInput, hotBtn),
          el('div', { className: 'controls' }, urlInput, readBtn),
        ));
        return;
      }
      if (ps.tab === 'subs') {
        const catInput = el('input', { className: 'input input-grow', placeholder: '可选分类过滤...' });
        const btn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const cat = catInput.value.trim();
            callTool('wxmp_list_subscriptions', cat ? { category: cat } : {});
          },
        }, '查看已订阅公众号');
        viewControls.appendChild(el('div', { className: 'controls' }, catInput, btn));
        return;
      }
      if (ps.tab === 'local') {
        const kwInput = el('input', { className: 'input input-grow', placeholder: '按标题或正文关键词检索本地文章...' });
        const btn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const kw = kwInput.value.trim();
            callTool('wxmp_local_articles', kw ? { keyword: kw, limit: 20 } : { limit: 20 });
          },
        }, '检索本地文章');
        kwInput.onkeydown = (e) => { if (e.key === 'Enter') btn.click(); };
        viewControls.appendChild(el('div', { className: 'controls' }, kwInput, btn));
        return;
      }
      if (ps.tab === 'brief') {
        const btn = el('button', { type: 'button', className: 'btn btn-primary', onClick: () => callTool('wxmp_daily_briefing', {}) }, '生成 / 读取今日简报');
        const forceBtn = el('button', { type: 'button', className: 'btn', onClick: () => callTool('wxmp_daily_briefing', { refresh: true }) }, '强制刷新简报');
        viewControls.appendChild(el('div', { className: 'controls' }, btn, forceBtn));
        return;
      }
    }

    if (activeId === 'cicd') {
      if (ps.tab === 'projects') {
        const projInput = el('input', { className: 'input input-grow', placeholder: '可选项目 ID（留空查看全部）' });
        const listBtn = el('button', { type: 'button', className: 'btn btn-primary', onClick: () => callTool('cicd_projects', {}) }, '项目列表');
        const statusBtn = el('button', {
          type: 'button',
          className: 'btn',
          onClick: () => {
            const p = projInput.value.trim();
            callTool('cicd_status', p ? { project: p, limit: 10 } : { limit: 10 });
          },
        }, '最近运行状态');
        viewControls.appendChild(el('div', { className: 'controls' }, listBtn, projInput, statusBtn));
        return;
      }
      if (ps.tab === 'run') {
        const projInput = el('input', { className: 'input', placeholder: '项目 ID (project)' });
        const targetInput = el('input', { className: 'input', placeholder: '目标环境 (target，可选)' });
        const liveChk = el('input', { type: 'checkbox' });
        const planBtn = el('button', {
          type: 'button',
          className: 'btn',
          onClick: () => {
            const args = {};
            if (projInput.value.trim()) args.project = projInput.value.trim();
            if (targetInput.value.trim()) args.target = targetInput.value.trim();
            callTool('cicd_plan', args);
          },
        }, '预览执行计划 (Plan)');
        const runBtn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const args = { dryRun: !liveChk.checked };
            if (projInput.value.trim()) args.project = projInput.value.trim();
            if (targetInput.value.trim()) args.target = targetInput.value.trim();
            callTool('cicd_run', args);
          },
        }, '触发执行');
        viewControls.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:6px' },
          el('div', { className: 'controls' }, projInput, targetInput, planBtn, runBtn),
          el('label', { className: 'check-label' }, liveChk, '勾选以关闭 Dry-Run 并真实执行流水线'),
        ));
        return;
      }
      if (ps.tab === 'logs') {
        const runInput = el('input', { className: 'input input-grow', placeholder: '输入 runId 查看执行日志' });
        const btn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const runId = runInput.value.trim();
            if (!runId) { setStatus('err', '请输入 runId'); return; }
            callTool('cicd_logs', { runId, tail: 120 });
          },
        }, '读取日志');
        viewControls.appendChild(el('div', { className: 'controls' }, runInput, btn));
        return;
      }
      if (ps.tab === 'releases') {
        const targetInput = el('input', { className: 'input input-grow', placeholder: '可选目标环境 (target)' });
        const btn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const t = targetInput.value.trim();
            callTool('cicd_releases', t ? { target: t, limit: 15 } : { limit: 15 });
          },
        }, '查看发布历史');
        viewControls.appendChild(el('div', { className: 'controls' }, targetInput, btn));
        return;
      }
    }

    viewControls.appendChild(renderGenericToolsView(activeId));
  }

  function renderPluginBar() {
    if (!BOOT.multiPlugin) return;
    pluginBar.textContent = '';
    const liveById = new Map((state.livePlugins || []).map((p) => [p.id, p]));
    const items = [{ id: 'overview', label: '概览' }].concat(BOOT.plugins.map((p) => ({ id: p.id, label: p.label })));
    for (const item of items) {
      const live = liveById.get(item.id);
      const dotKind = item.id === 'overview'
        ? (state.running ? 'ok' : '')
        : (live ? (live.status === 'active' ? 'ok' : 'err') : (state.running ? 'ok' : ''));
      const btn = el('button', {
        type: 'button',
        role: 'tab',
        className: 'plugin-btn',
        'aria-selected': state.activePlugin === item.id ? 'true' : 'false',
        onClick: () => selectPlugin(item.id),
      }, el('span', { className: 'status-dot' + (dotKind ? ' ' + dotKind : '') }), item.label);
      pluginBar.appendChild(btn);
    }
  }

  function renderTabs() {
    tabBar.textContent = '';
    if (state.activePlugin === 'overview') {
      tabBar.classList.add('hidden');
      return;
    }
    tabBar.classList.remove('hidden');
    const meta = getPluginMeta(state.activePlugin);
    const ps = getPluginState(state.activePlugin);
    for (const t of meta.tabs) {
      const btn = el('button', {
        type: 'button',
        role: 'tab',
        className: 'tab',
        'aria-selected': ps.tab === t.id ? 'true' : 'false',
        onClick: () => {
          ps.tab = t.id;
          renderTabs();
          renderControls();
        },
      }, t.label);
      tabBar.appendChild(btn);
    }
  }

  function selectPlugin(pluginId) {
    state.activePlugin = pluginId;
    renderHeaderMeta();
    renderPluginBar();
    renderTabs();
    renderControls();
    const ps = getPluginState(pluginId);
    if (ps.lastRawText) {
      renderStructuredText(ps.lastRawText);
    } else if (pluginId === 'overview') {
      renderStructuredText('在上方切换 AIHot / Remote / WxMP / CI/CD 即可直接操作对应插件，或点击卡片进入完整工作台。');
    } else {
      renderStructuredText('点击上方标签与按钮，实时调用 ' + pluginId + ' 工具。');
    }
  }

  transport.subscribe((ev) => {
    if (!ev) return;
    if (ev.type === 'tool-result' && ev.params) {
      renderStructuredText(extractText(ev.params));
      setStatus('ok', '已同步宿主工具返回结果');
    } else if (ev.type === 'tool-input') {
      setStatus('busy', '宿主正在调用工具...');
    } else if (ev.type === 'host-update') {
      refreshLiveState({ fetchTools: false, silent: true });
    }
  });

  refreshBtn.onclick = () => refreshLiveState({ fetchTools: true, silent: false });

  async function tryCopyText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      /* fallback below */
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  copyBtn.onclick = async () => {
    const ps = getPluginState(state.activePlugin);
    const ok = await tryCopyText(ps.lastRawText || '');
    if (ok) setStatus('ok', '已复制当前输出');
    else setStatus('err', '当前沙箱禁止剪贴板写入');
  };

  copyLinkBtn.onclick = async () => {
    if (!state.pendingWorkbenchUrl) return;
    const ok = await tryCopyText(state.pendingWorkbenchUrl);
    if (ok) {
      setStatus('ok', '已复制一次性工作台链接，请在浏览器中粘贴打开');
    } else if (fallbackLinkInput) {
      fallbackLinkInput.value = state.pendingWorkbenchUrl;
      fallbackLinkInput.classList.remove('hidden');
      fallbackLinkInput.focus();
      fallbackLinkInput.select();
      setStatus('err', '剪贴板受限，请直接按 Ctrl+C 复制右侧一次性链接');
    } else {
      setStatus('err', '当前沙箱禁止剪贴板写入，请通过宿主调用 agent_pack_open_panel');
    }
  };

  openWorkbenchBtn.onclick = () => openWorkbench();
  bannerWorkbenchBtn.onclick = () => openWorkbench();

  renderHeaderMeta();
  renderPluginBar();
  renderTabs();
  renderControls();
  renderStructuredText(
    BOOT.multiPlugin
      ? '选择上方插件标签（AIHot / Remote / WxMP / CI/CD）即可直接在内置面板内执行工具交互。'
      : ('点击上方标签与按钮，通过标准 ' + (BOOT.transportMode === 'orca' ? 'Orca trusted-worker' : (BOOT.transportMode === 'magpie' ? 'Magpie 隔离服务' : 'MCP Apps (SEP-1865)')) + ' 协议实时调用 ' + BOOT.pluginId + ' 工具。'),
  );

  transport.init()
    .then((res) => {
      state.connected = Boolean(res && res.connected);
      state.running = Boolean(res && res.running);
      state.daemon = (res && res.daemon) || null;
      if (Array.isArray(res && res.plugins)) state.livePlugins = res.plugins;
      if (Array.isArray(res && res.tools) && res.tools.length > 0) {
        state.tools = normalizeIncomingTools(res.tools);
      }
      renderHeaderMeta();
      renderPluginBar();
      if (state.activePlugin === 'overview' || getPluginState(state.activePlugin).tab === 'tools') {
        renderControls();
      }
      setStatus(res && res.statusKind || '', (res && res.statusText) || '面板已就绪');
    })
    .catch((err) => {
      state.connected = false;
      setStatus('err', '初始化失败：' + (err?.message || String(err)));
    });
`

/**
 * Generates a transport-agnostic, CSP-safe, zero-dependency interactive panel HTML
 * supporting both single-plugin panels (\`dsh-aihot\`, \`dsh-remote\`, \`dsh-wxmp\`, \`dsh-cicd\`)
 * and all-in-one multi-plugin panels (\`dsh-pack-all\` with Overview + 4 plugin tabs).
 *
 * Security invariants:
 * - Zero external network scripts/stylesheets; zero raw \`innerHTML\` rendering.
 * - Inline JSON is escaped against \`</script>\` breakout (\`safeInlineJson\`).
 * - Never embeds long-lived daemon tokens or live \`?code=\` bootstrap secrets.
 */
export function buildInteractivePanelHtml(options = {}) {
  const transportMode = options.transportMode || 'mcp-apps'
  const metaTag = options.metaTag || null
  const cfg = resolvePanelConfig(options)
  const bootstrapJson = safeInlineJson(cfg.bootPayload)

  const metaLine = metaTag && metaTag.name
    ? `\n<meta name="${escapeHtml(metaTag.name)}" content="${escapeHtml(metaTag.content ?? '1')}" />`
    : ''

  return `<!doctype html>
<html lang="zh" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />${metaLine}
<title>${escapeHtml(cfg.resolvedTitle)} · DSH Agent Pack</title>
<style>
${PANEL_CSS}
</style>
</head>
<body>
${buildPanelShellBody(cfg)}

<script>
${buildPanelRuntimeScript({ transportMode, bootExpr: bootstrapJson })}</script>
</body>
</html>`
}

/**
 * Generates CSP-strict Magpie isolated panel HTML with ZERO inline scripts and
 * 100% relative asset paths (`./panel.css`, `./boot.js?n=...`, `./panel.js`) so
 * both desktop direct `127.0.0.1:<port>/magpie-panel/` and Magpie Web reverse proxy
 * (`/_magpie/plugin/<token>/_magpie/service/magpie-panel/`) work without 404.
 */
export function buildMagpiePanelHtml(options = {}, { bootNonce = '' } = {}) {
  const cfg = resolvePanelConfig({ ...options, transportMode: 'magpie' })
  const bootSrc = `./boot.js?n=${encodeURIComponent(String(bootNonce || ''))}`
  return `<!doctype html>
<html lang="zh" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="dsh-agent-pack-magpie-panel" content="1" />
<title>${escapeHtml(cfg.resolvedTitle)} · DSH Agent Pack</title>
<link rel="stylesheet" href="./panel.css" />
</head>
<body>
${buildPanelShellBody(cfg)}
<script src="${escapeHtml(bootSrc)}"></script>
<script src="./panel.js"></script>
</body>
</html>`
}

export function buildMagpiePanelBootJs(options = {}) {
  const cfg = resolvePanelConfig({ ...options, transportMode: 'magpie' })
  return `globalThis.__DSH_PANEL_BOOT__ = ${safeInlineJson(cfg.bootPayload)};\n`
}

let cachedMagpiePanelJs = null
export function buildMagpiePanelJs() {
  if (!cachedMagpiePanelJs) {
    cachedMagpiePanelJs = buildPanelRuntimeScript({
      transportMode: 'magpie',
      bootExpr: 'globalThis.__DSH_PANEL_BOOT__',
    })
  }
  return cachedMagpiePanelJs
}

/**
 * Generates a self-contained, CSP-safe SEP-1865 (`io.modelcontextprotocol/ui`) MCP App HTML view
 * with bespoke interactive panels for `aihot`, `remote`, `wxmp`, and `cicd`, plus a generic fallback.
 *
 * Security invariants:
 * - Zero external network scripts/stylesheets; zero direct loopback fetch/WS inside sandboxed iframe.
 * - Inline JSON is escaped against `</script>` breakout (`safeInlineJson`).
 * - Every `postMessage` event verifies `ev.source === window.parent`.
 * - Dynamic tool output is rendered strictly via DOM nodes (`textContent`), never raw `innerHTML`.
 */
export function buildMcpAppHtml({ plugin, workbenchUrl, tools }) {
  const pluginId = String(plugin?.id || 'plugin')
  const title = plugin?.title?.zh || pluginId
  const subtitle = plugin?.title?.en || plugin?.packageName || pluginId
  const version = plugin?.version || PACK_VERSION

  return buildInteractivePanelHtml({
    transportMode: 'mcp-apps',
    bundleName: `dsh-${pluginId}`,
    title,
    subtitle,
    version,
    defaultPlugin: pluginId,
    defaultPanel: pluginId,
    plugins: [plugin || { id: pluginId, version }],
    workbenchUrl,
    tools,
    subtitleBadge: 'MCP App (SEP-1865)',
  })
}
