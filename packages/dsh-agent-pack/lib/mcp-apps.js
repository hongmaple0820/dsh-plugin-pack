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

const PLUGIN_PROFILES = {
  aihot: {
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
  const profile = PLUGIN_PROFILES[pluginId] || {
    badge: 'DSH Plugin',
    heavyHint: '完整可视化面板与管理功能请点击右上角打开本地 Web 工作台。',
    tabs: [{ id: 'tools', label: '工具面板' }],
  }

  const bootstrapJson = safeInlineJson({
    pluginId,
    title,
    subtitle,
    version,
    packVersion: PACK_VERSION,
    workbenchUrl: String(workbenchUrl || ''),
    profile,
    tools: (tools || []).map((t) => ({
      name: t.definition.name,
      description: t.definition.description || '',
      parameters: t.definition.parameters || { type: 'object', properties: {} },
    })),
  })

  return `<!doctype html>
<html lang="zh" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)} · DSH Agent Pack</title>
<style>
  :root{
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
  .shell{display:flex;flex-direction:column;gap:10px;max-width:960px;margin:0 auto}
  .head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius)}
  .head-left{display:flex;flex-direction:column;gap:2px;min-width:0}
  .title-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .title{font-size:14.5px;font-weight:650;margin:0}
  .badge{font-size:11px;padding:2px 7px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-weight:500}
  .sub{font-size:11.5px;color:var(--muted)}
  .head-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .tabs{display:flex;gap:4px;flex-wrap:wrap;padding:4px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius)}
  .tab{appearance:none;border:0;background:transparent;color:var(--muted);padding:6px 11px;border-radius:7px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:500;transition:background .15s,color .15s}
  .tab:hover{color:var(--text);background:var(--surface-2)}
  .tab[aria-selected="true"]{background:var(--accent);color:#fff}
  .panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:12px;display:flex;flex-direction:column;gap:10px}
  .controls{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .input,.select,.textarea{background:var(--surface-2);color:var(--text);border:1px solid var(--border);border-radius:7px;padding:6px 9px;font:inherit;font-size:12.5px;outline:none}
  .input:focus,.select:focus,.textarea:focus{border-color:var(--accent)}
  .input-grow{flex:1 1 180px;min-width:140px}
  .textarea{width:100%;min-height:66px;font-family:var(--mono);font-size:12px;resize:vertical}
  .btn{appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text);padding:6px 11px;border-radius:7px;cursor:pointer;font:inherit;font-size:12px;font-weight:500;display:inline-flex;align-items:center;gap:5px;text-decoration:none}
  .btn:hover:not(:disabled){border-color:var(--accent)}
  .btn:disabled{opacity:.55;cursor:not-allowed}
  .btn-primary{background:var(--accent);border-color:var(--accent);color:#fff}
  .btn-danger{border-color:rgba(239,68,68,.45);color:var(--err)}
  .btn-sm{padding:4px 8px;font-size:11.5px}
  .pill-row{display:flex;flex-wrap:wrap;gap:6px}
  .pill{border:1px solid var(--border);background:var(--surface-2);color:var(--text);padding:4px 9px;border-radius:999px;font-size:11.5px;cursor:pointer}
  .pill[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
  .status-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--muted);padding:6px 10px;background:var(--surface-2);border-radius:7px}
  .status-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--muted);margin-right:6px}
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
  .check-label{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--muted);cursor:pointer}
</style>
</head>
<body>
  <div class="shell">
    <header class="head">
      <div class="head-left">
        <div class="title-row">
          <h1 class="title">${escapeHtml(title)}</h1>
          <span class="badge">${escapeHtml(profile.badge)}</span>
        </div>
        <div class="sub">${escapeHtml(subtitle)} · v${escapeHtml(version)} · MCP App (SEP-1865)</div>
      </div>
      <div class="head-actions">
        <button type="button" class="btn btn-sm" id="copyBtn">复制输出</button>
        <button type="button" class="btn btn-primary btn-sm" id="openWorkbenchBtn">打开完整工作台 ↗</button>
      </div>
    </header>

    <nav class="tabs" id="tabBar" role="tablist"></nav>

    <main class="panel">
      <div id="viewControls"></div>
      <div class="status-bar">
        <span><span class="status-dot" id="statusDot"></span><span id="statusText">准备就绪 · 正在与宿主握手 (ui/initialize)...</span></span>
        <span id="elapsedText"></span>
      </div>
      <div class="output-wrap" id="output"></div>
      <div class="hint-banner">
        <span>${escapeHtml(profile.heavyHint)}</span>
        <button type="button" class="btn btn-sm" id="bannerWorkbenchBtn">进入完整工作台</button>
      </div>
    </main>
  </div>

<script>
(() => {
  const BOOT = ${bootstrapJson};
  const state = {
    tab: (BOOT.profile.tabs && BOOT.profile.tabs[0] && BOOT.profile.tabs[0].id) || 'tools',
    hostCaps: {},
    connected: false,
    lastRawText: '',
    busy: false,
    aihotResetService: 'codex',
    remoteHosts: [],
    selectedHost: '',
    selectedTool: (BOOT.tools[0] && BOOT.tools[0].name) || '',
  };

  let rpcSeq = 1;
  const pending = new Map();

  const tabBar = document.getElementById('tabBar');
  const viewControls = document.getElementById('viewControls');
  const outputEl = document.getElementById('output');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const elapsedText = document.getElementById('elapsedText');
  const copyBtn = document.getElementById('copyBtn');
  const openWorkbenchBtn = document.getElementById('openWorkbenchBtn');
  const bannerWorkbenchBtn = document.getElementById('bannerWorkbenchBtn');

  function setStatus(kind, text, elapsed) {
    statusDot.className = 'status-dot' + (kind ? ' ' + kind : '');
    statusText.textContent = text;
    elapsedText.textContent = elapsed || '';
  }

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

  function applyHostContext(ctx) {
    if (!ctx || typeof ctx !== 'object') return;
    if (ctx.theme === 'light' || ctx.theme === 'dark') {
      document.documentElement.setAttribute('data-theme', ctx.theme);
    }
  }

  async function openExternalUrl(url) {
    if (!url || !/^https?:\\/\\//i.test(url)) return false
    if (state.hostCaps.openLinks) {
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
      /* sandbox may block window.open */
      return false;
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

  async function openWorkbench() {
    let url = BOOT.workbenchUrl;
    if (state.connected) {
      try {
        const res = await rpcCall('tools/call', {
          name: 'agent_pack_open_panel',
          arguments: { pluginId: BOOT.pluginId },
        }, 8000);
        const raw = extractText(res);
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.workbenchUrl === 'string') {
          url = parsed.workbenchUrl;
        }
      } catch {
        /* fallback to initial panel URL */
      }
    }
    if (!url) {
      setStatus('err', '未获取到工作台地址');
      return;
    }
    const ok = await openExternalUrl(url);
    if (ok) {
      setStatus('ok', '已打开本地工作台：' + safeDisplayOrigin(url));
    } else {
      setStatus('err', '当前沙箱禁止直接打开外链，请在宿主内调用 agent_pack_open_panel 获取链接');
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
          openExternalUrl(tok);
        };
        parent.appendChild(a);
      }
      last = m.index + tok.length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function renderStructuredText(raw) {
    state.lastRawText = String(raw || '');
    outputEl.textContent = '';
    if (!state.lastRawText.trim()) {
      const p = document.createElement('p');
      p.className = 'md-p';
      p.textContent = '（无输出内容）';
      outputEl.appendChild(p);
      return;
    }
    const lines = state.lastRawText.split(/\\r?\\n/);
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
      state.remoteHosts = [...found];
      if (!state.selectedHost) state.selectedHost = state.remoteHosts[0];
      return true;
    }
    return false;
  }

  async function callTool(name, args = {}) {
    if (state.busy) return;
    state.busy = true;
    const t0 = Date.now();
    setStatus('busy', '正在调用 ' + name + ' ...');
    try {
      const res = await rpcCall('tools/call', { name, arguments: args });
      const text = extractText(res);
      if (name === 'remote_hosts' && parseHostsFromOutput(text) && state.tab === 'hosts') {
        renderControls();
      }
      renderStructuredText(text);
      const ms = Date.now() - t0;
      if (res?.isError) setStatus('err', name + ' 返回错误', ms + 'ms');
      else setStatus('ok', name + ' 执行完成', ms + 'ms');
    } catch (err) {
      renderStructuredText(err?.message || String(err));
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

  function renderGenericToolsView() {
    const sel = el('select', { className: 'select' },
      ...BOOT.tools.map((t) => el('option', { value: t.name }, t.name)),
    );
    sel.value = state.selectedTool;
    const argsBox = el('textarea', { className: 'textarea', placeholder: '{"key": "value"}' }, '{}');
    const descEl = el('div', { className: 'sub' }, (BOOT.tools.find((t) => t.name === sel.value) || {}).description || '');
    sel.onchange = () => {
      state.selectedTool = sel.value;
      const found = BOOT.tools.find((t) => t.name === sel.value);
      descEl.textContent = found ? found.description : '';
    };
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
      el('div', { className: 'controls' }, sel, runBtn),
      descEl,
      argsBox,
    );
  }

  function renderControls() {
    viewControls.textContent = '';
    if (state.tab === 'tools') {
      viewControls.appendChild(renderGenericToolsView());
      return;
    }

    if (BOOT.pluginId === 'aihot') {
      if (state.tab === 'latest') {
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
      if (state.tab === 'hot') {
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
      if (state.tab === 'resets') {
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
            'aria-pressed': state.aihotResetService === svc ? 'true' : 'false',
            onClick: () => {
              if (state.busy) return;
              state.aihotResetService = svc;
              renderControls();
              callTool('aihot_resets', { service: svc });
            },
          }, label + ' 重置监控')),
        );
        viewControls.appendChild(row);
        return;
      }
    }

    if (BOOT.pluginId === 'remote') {
      if (state.tab === 'hosts') {
        const loadBtn = el('button', { type: 'button', className: 'btn btn-primary', onClick: () => callTool('remote_hosts', {}) }, '加载已配置主机');
        viewControls.appendChild(el('div', { className: 'controls' }, loadBtn));
        if (state.remoteHosts.length > 0) {
          viewControls.appendChild(el('div', { className: 'pill-row' },
            ...state.remoteHosts.map((h) => el('button', {
              type: 'button',
              className: 'pill',
              'aria-pressed': state.selectedHost === h ? 'true' : 'false',
              onClick: () => { state.selectedHost = h; renderControls(); },
            }, '主机: ' + h)),
          ));
        }
        return;
      }
      if (state.tab === 'exec') {
        const hostInput = el('input', { className: 'input', value: state.selectedHost, placeholder: '主机名 / alias (如 prod-1)' });
        const cmdInput = el('input', { className: 'input input-grow', value: 'uname -a && uptime', placeholder: '输入要执行的远程命令' });
        const runBtn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const host = hostInput.value.trim();
            const command = cmdInput.value.trim();
            if (!host || !command) { setStatus('err', '请填写主机名与命令'); return; }
            state.selectedHost = host;
            callTool('remote_exec', { host, command });
          },
        }, '执行命令');
        cmdInput.onkeydown = (e) => { if (e.key === 'Enter') runBtn.click(); };
        viewControls.appendChild(el('div', { className: 'controls' }, hostInput, cmdInput, runBtn));
        return;
      }
      if (state.tab === 'sftp') {
        const hostInput = el('input', { className: 'input', value: state.selectedHost, placeholder: '主机名 / alias' });
        const pathInput = el('input', { className: 'input input-grow', value: '.', placeholder: '远程目录路径 (如 /etc 或 .)' });
        const lsBtn = el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            const host = hostInput.value.trim();
            const path = pathInput.value.trim() || '.';
            if (!host) { setStatus('err', '请填写主机名'); return; }
            state.selectedHost = host;
            callTool('remote_ls', { host, path });
          },
        }, '浏览目录');
        viewControls.appendChild(el('div', { className: 'controls' }, hostInput, pathInput, lsBtn));
        return;
      }
    }

    if (BOOT.pluginId === 'wxmp') {
      if (state.tab === 'hot') {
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
      if (state.tab === 'subs') {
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
      if (state.tab === 'local') {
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
      if (state.tab === 'brief') {
        const btn = el('button', { type: 'button', className: 'btn btn-primary', onClick: () => callTool('wxmp_daily_briefing', {}) }, '生成 / 读取今日简报');
        const forceBtn = el('button', { type: 'button', className: 'btn', onClick: () => callTool('wxmp_daily_briefing', { refresh: true }) }, '强制刷新简报');
        viewControls.appendChild(el('div', { className: 'controls' }, btn, forceBtn));
        return;
      }
    }

    if (BOOT.pluginId === 'cicd') {
      if (state.tab === 'projects') {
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
      if (state.tab === 'run') {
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
      if (state.tab === 'logs') {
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
      if (state.tab === 'releases') {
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

    viewControls.appendChild(renderGenericToolsView());
  }

  function renderTabs() {
    tabBar.textContent = '';
    for (const t of BOOT.profile.tabs) {
      const btn = el('button', {
        type: 'button',
        role: 'tab',
        className: 'tab',
        'aria-selected': state.tab === t.id ? 'true' : 'false',
        onClick: () => {
          state.tab = t.id;
          renderTabs();
          renderControls();
        },
      }, t.label);
      tabBar.appendChild(btn);
    }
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
      applyHostContext(msg.params);
    } else if (msg.method === 'ui/notifications/tool-result' && msg.params) {
      renderStructuredText(extractText(msg.params));
      setStatus('ok', '已同步宿主工具返回结果');
    } else if (msg.method === 'ui/notifications/tool-input' && msg.params) {
      setStatus('busy', '宿主正在调用工具...');
    }
  });

  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(state.lastRawText || '');
      setStatus('ok', '已复制当前输出');
    } catch {
      setStatus('err', '当前沙箱禁止剪贴板写入');
    }
  };
  openWorkbenchBtn.onclick = openWorkbench;
  bannerWorkbenchBtn.onclick = openWorkbench;

  renderTabs();
  renderControls();
  renderStructuredText('点击上方标签与按钮，通过标准 MCP Apps (SEP-1865) 协议实时调用 ' + BOOT.pluginId + ' 工具。');

  // SEP-1865 handshake: ui/initialize -> ui/notifications/initialized
  rpcCall('ui/initialize', {
    protocolVersion: '2026-01-26',
    appInfo: { name: 'dsh-agent-pack-' + BOOT.pluginId, version: BOOT.version },
    appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] },
  }, 4000)
    .then((res) => {
      state.connected = true;
      state.hostCaps = (res && res.hostCapabilities) || {};
      applyHostContext(res && res.hostContext);
      postRpc({ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} });
      setStatus('ok', '已连接到 MCP Apps 宿主，可点击上方功能按钮实时交互');
    })
    .catch(() => {
      state.connected = false;
      setStatus('', '未检测到 MCP Apps 宿主握手（支持在 Antigravity / ZCode / Codex 内嵌运行，或点击右上角打开本地工作台）');
    });
})();
</script>
</body>
</html>`
}
