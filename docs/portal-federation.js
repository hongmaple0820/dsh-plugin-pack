/* DSH Plugin Pack — Field Manual Native Portal Federation (v2.1 · Pure Data Layer)
 * - Unified Local Non-Sticky Rotating Notice Bar: Left/Right Arrows + <=5 Sliding Dots + Centered Copy + Session Temp Dismiss
 * - Consumes ONLY Master SCALE OS pure data (Sponsors, Works Matrix, Friends, 3 Community QRs)
 */
(function () {
  'use strict'

  const MASTER_ORIGIN = 'https://scale-os.hongmaple.top'
  const NOTICE_INTERVAL_MS = 5500
  const MAX_DOTS = 5

  function isZh() {
    const l = (document.documentElement.lang || '').toLowerCase()
    return l.indexOf('zh') === 0
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }

  function computeDots(mdc, active, total) {
    if (mdc && typeof mdc.computePaginationWindow === 'function') {
      return mdc.computePaginationWindow(active, total, MAX_DOTS)
    }
    const count = Math.min(total, MAX_DOTS)
    let start = Math.max(0, active - Math.floor(count / 2))
    if (start + count > total) start = Math.max(0, total - count)
    const indices = []
    for (let i = 0; i < count; i++) indices.push(start + i)
    return { indices, hasPrevWindow: start > 0, hasNextWindow: start + count < total }
  }

  function mountLocalNotice(mdc) {
    const host = document.getElementById('dshNoticeBar')
    if (!host) return null
    try { if (sessionStorage.getItem('dsh:notice:closed') === '1') { host.hidden = true; return null } } catch (_) {}

    let timer = null
    let idx = 0
    let items = []
    const stop = () => { if (timer) { clearInterval(timer); timer = null } }

    const buildItems = () => {
      const zh = isZh()
      const rel = window.DSH_RELEASES || {}
      const ver = rel.current || '1.0.0'
      const nowItems = (rel.roadmap && Array.isArray(rel.roadmap.now)) ? rel.roadmap.now : []
      const list = []
      for (let i = 0; i < nowItems.length && list.length < 5; i++) {
        const r = nowItems[i]
        const loc = zh ? r.zh : r.en
        if (loc && loc.title) {
          list.push({
            tag: i === 0 ? ('v' + ver) : (zh ? '路线图' : 'ROADMAP'),
            text: loc.title + (loc.desc ? ((zh ? '：' : ': ') + loc.desc) : ''),
            href: i === 0 ? '#changelog' : '#roadmap',
          })
        }
      }
      if (!list.length) {
        list.push({
          tag: 'v' + ver,
          text: zh ? ('DSH Plugin Pack v' + ver + ' 已发布：6 款零依赖插件 + 多 Agent 统一运行时。') : ('DSH Plugin Pack v' + ver + ' shipped: 6 zero-dep plugins + multi-agent runtime.'),
          href: '#changelog',
        })
      }
      list.push({
        tag: zh ? '双轨协议' : 'LICENSE',
        text: zh
          ? 'Community License v2.0：全部制品免费开放且支持企业商用，零额外运行时依赖。'
          : 'Community License v2.0: all artifacts free including commercial use, zero extra runtime deps.',
        href: '#community',
      })
      return list
    }

    const paint = () => {
      if (!items.length || host.hidden) return
      if (idx < 0 || idx >= items.length) idx = 0
      const zh = isZh()
      const win = computeDots(mdc, idx, items.length)
      const dotsHtml = items.length > 1
        ? ('<div class="ln-dots" role="tablist">' +
            win.indices.map((dotIdx, pos) => {
              const isEdge = (pos === 0 && win.hasPrevWindow) || (pos === win.indices.length - 1 && win.hasNextWindow)
              return '<button type="button" class="ln-dot' + (dotIdx === idx ? ' is-active' : '') + (isEdge ? ' is-edge' : '') + '" data-ln-dot="' + dotIdx + '" role="tab" aria-selected="' + String(dotIdx === idx) + '" aria-label="' + esc(items[dotIdx].tag) + '"></button>'
            }).join('') +
          '</div>')
        : ''

      host.innerHTML =
        '<div class="container ln-inner">' +
          '<div class="ln-side">' +
            '<span class="ln-pill">' + (zh ? '站内公告' : 'NOTICE') + '</span>' +
            (items.length > 1 ? '<button type="button" class="ln-ctrl" data-ln-prev aria-label="' + (zh ? '上一条公告' : 'Previous notice') + '">&#8249;</button>' : '') +
          '</div>' +
          '<div class="ln-viewport" role="status" aria-live="polite">' +
            items.map((it, k) =>
              '<a class="ln-slide' + (k === idx ? ' is-active' : '') + '" aria-hidden="' + String(k !== idx) + '"' + (k === idx ? '' : ' tabindex="-1"') + ' href="' + esc(it.href) + '">' +
                '<span class="ln-tag">[' + esc(it.tag) + ']</span>' +
                '<span class="ln-text">' + esc(it.text) + '</span>' +
              '</a>'
            ).join('') +
          '</div>' +
          '<div class="ln-side">' +
            dotsHtml +
            (items.length > 1 ? '<button type="button" class="ln-ctrl" data-ln-next aria-label="' + (zh ? '下一条公告' : 'Next notice') + '">&#8250;</button>' : '') +
            '<button type="button" class="ln-ctrl" data-ln-close aria-label="' + (zh ? '收起公告' : 'Dismiss notice') + '">×</button>' +
          '</div>' +
        '</div>'

      const pBtn = host.querySelector('[data-ln-prev]')
      const nBtn = host.querySelector('[data-ln-next]')
      const cBtn = host.querySelector('[data-ln-close]')
      if (pBtn) pBtn.addEventListener('click', () => step(-1))
      if (nBtn) nBtn.addEventListener('click', () => step(1))
      if (cBtn) cBtn.addEventListener('click', () => {
        stop()
        host.hidden = true
        try { sessionStorage.setItem('dsh:notice:closed', '1') } catch (_) {}
      })
      host.querySelectorAll('[data-ln-dot]').forEach((dot) => {
        dot.addEventListener('click', () => {
          const next = Number(dot.getAttribute('data-ln-dot'))
          if (Number.isFinite(next)) { idx = next; paint(); start() }
        })
      })
    }

    const start = () => {
      stop()
      if (items.length > 1 && !host.hidden && !document.hidden) {
        timer = setInterval(() => { idx = (idx + 1) % items.length; paint() }, NOTICE_INTERVAL_MS)
      }
    }
    const step = (d) => {
      if (items.length < 2) return
      idx = (idx + d + items.length) % items.length
      paint()
      start()
    }

    const render = () => {
      stop()
      items = buildItems()
      idx = 0
      paint()
      start()
    }

    host.addEventListener('pointerenter', stop)
    host.addEventListener('pointerleave', start)
    host.addEventListener('focusin', stop)
    host.addEventListener('focusout', start)
    host.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    })
    let touchX = null
    host.addEventListener('touchstart', (e) => { touchX = e.touches && e.touches[0] ? e.touches[0].clientX : null }, { passive: true })
    host.addEventListener('touchend', (e) => {
      if (touchX == null) return
      const dx = (e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : touchX) - touchX
      touchX = null
      if (Math.abs(dx) >= 36) step(dx < 0 ? 1 : -1)
    }, { passive: true })
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()))

    render()
    return { rerender: render }
  }

  function renderCommunityQr(mdc, payload) {
    const qr = mdc.resolveCommunityQrUrls(payload, {
      localWechatQr: './assets/wechat-group-qr.webp',
      localZsxqQr: './assets/knowledge-planet-poster.webp',
      localWechatPublicQr: './assets/wechat-public-qr.jpg',
    })

    // Enhance existing WeChat Official Account QR inside #community to load Master-first
    document.querySelectorAll('img[src*="wxmp.png"]').forEach((img) => {
      mdc.bindResilientImg(img, qr.wechatPublic.concat(['./assets/wxmp.png']))
    })

    const host = document.getElementById('dshCommunityQr')
    if (!host || !payload) return
    const zh = isZh()
    host.innerHTML =
      '<div class="dsh-qr-grid">' +
        '<div class="dsh-qr-card">' +
          '<span class="dsh-qr-frame"><img id="dshFedWxQr" alt="' + (zh ? '微信技术交流群二维码' : 'WeChat Tech Group QR') + '" decoding="async" /></span>' +
          '<div><strong>' + (zh ? '微信技术交流群' : 'WeChat Tech Group') + '</strong><small>' + (zh ? '二维码优先与主站实时同步，断网自动回退本地备份' : 'Synced live with master · offline local fallback') + '</small></div>' +
        '</div>' +
        '<div class="dsh-qr-card">' +
          '<span class="dsh-qr-frame"><img id="dshFedZsxqQr" alt="' + (zh ? '知识星球二维码' : 'Knowledge Planet QR') + '" decoding="async" /></span>' +
          '<div><strong>' + (zh ? '知识星球 · 枫琳 Agent 社群' : 'Knowledge Planet · Fenglin') + '</strong><small>' + (zh ? '夏韵鸿峰 · 多宿主插件与 Agent 工程实战交流' : 'Multi-host plugin & agent engineering discussions') + '</small></div>' +
        '</div>' +
        '<div class="dsh-qr-card">' +
          '<span class="dsh-qr-frame"><img id="dshFedPubQr" alt="' + (zh ? '微信公众号二维码' : 'WeChat Official Account QR') + '" decoding="async" /></span>' +
          '<div><strong>' + (zh ? '微信公众号 · 鸿枫技术栈' : 'WeChat Official · Hongfeng') + '</strong><small>' + (zh ? '主站统一同步 · 多宿主插件更新与工程文章' : 'Synced live with master · releases & technical posts') + '</small></div>' +
        '</div>' +
      '</div>'
    mdc.bindResilientImg(document.getElementById('dshFedWxQr'), qr.wechat)
    mdc.bindResilientImg(document.getElementById('dshFedZsxqQr'), qr.zsxq)
    mdc.bindResilientImg(document.getElementById('dshFedPubQr'), qr.wechatPublic)
  }

  function createWorksRenderer(mdc) {
    const host = document.getElementById('worksMatrix')
    let group = 'all'
    let items = []
    const paint = () => {
      if (!host || !items.length) return
      const zh = isZh()
      const groups = [
        { id: 'all', label: zh ? '全部作品' : 'All' },
        { id: 'flagship', label: zh ? '旗舰作品' : 'Flagship' },
        { id: 'opensource', label: zh ? '开源生态' : 'Open Source' },
        { id: 'online', label: zh ? '在线应用' : 'Online Apps' },
      ]
      const filtered = group === 'all' ? items : items.filter((w) => w.group === group)
      host.innerHTML =
        '<div class="container">' +
          '<div class="section-head">' +
            '<div>' +
              '<span class="sec-index">14 / WORKS MATRIX</span>' +
              '<h2 class="section-title" id="dshWorksTitle">' + (zh ? '鸿枫作品矩阵' : 'Hongmaple Works Matrix') + '</h2>' +
              '<p class="section-desc">' + (zh ? '数据源实时同步自主站 SCALE OS · 涵盖工作流、记忆 OS、插件套装与在线 AI 应用。' : 'Synced live from SCALE OS master SSOT — workflows, memory OS, plugin packs & AI apps.') + '</p>' +
            '</div>' +
            '<a class="btn btn-secondary btn-sm" href="' + MASTER_ORIGIN + '/works" target="_blank" rel="noopener noreferrer">' + (zh ? '主站完整矩阵 ↗' : 'Master Works ↗') + '</a>' +
          '</div>' +
          '<div class="dsh-fed-tabs">' +
            groups.map((g) => {
              const c = g.id === 'all' ? items.length : items.filter((w) => w.group === g.id).length
              return '<button type="button" class="dsh-fed-tab' + (g.id === group ? ' is-active' : '') + '" data-dsh-group="' + g.id + '">' + esc(g.label) + ' (' + c + ')</button>'
            }).join('') +
          '</div>' +
          '<div class="dsh-fed-grid">' +
            filtered.map((w) => {
              const isSelf = mdc.isCurrentWork(w, 'dsh-plugin-pack')
              const shot = w.screenshotUrl || (w.screenshot && w.screenshot.charAt(0) === '/' ? MASTER_ORIGIN + w.screenshot : '')
              return '<article class="dsh-fed-card' + (isSelf ? ' is-current' : '') + '">' +
                (shot ? '<div class="dsh-fed-shot"><img src="' + esc(shot) + '" alt="' + esc(w.screenshotAlt || w.name) + '" loading="lazy" decoding="async" onerror="this.parentElement.style.display=\'none\'"></div>' : '') +
                '<div class="dsh-fed-top">' +
                  '<span class="dsh-fed-badge' + (isSelf ? ' is-accent' : '') + '">' + esc(isSelf ? (zh ? '当前站点' : 'CURRENT SITE') : (w.badge || w.group || '')) + '</span>' +
                  (w.githubUrl ? '<a class="dsh-fed-host" href="' + esc(w.githubUrl) + '" target="_blank" rel="noopener noreferrer">GitHub ↗</a>' : '') +
                '</div>' +
                '<h3>' + esc(w.name) + '</h3>' +
                '<p>' + esc(w.tagline || w.category || '') + '</p>' +
                '<div class="dsh-fed-foot">' +
                  (isSelf
                    ? '<span class="btn btn-secondary btn-sm">' + (zh ? '当前所在站点' : 'Current Site') + '</span>'
                    : '<a class="btn btn-primary btn-sm" href="' + esc(w.siteUrl) + '" target="_blank" rel="noopener noreferrer">' + (zh ? '访问官网 ↗' : 'Visit Site ↗') + '</a>') +
                  (w.githubUrl ? '<a class="btn btn-secondary btn-sm" href="' + esc(w.githubUrl) + '" target="_blank" rel="noopener noreferrer">' + (zh ? '源码' : 'Source') + '</a>' : '') +
                '</div>' +
              '</article>'
            }).join('') +
          '</div>' +
        '</div>'

      host.querySelectorAll('[data-dsh-group]').forEach((btn) => {
        btn.addEventListener('click', () => { group = btn.getAttribute('data-dsh-group') || 'all'; paint() })
      })
    }
    return {
      update: (payload) => {
        if (payload && Array.isArray(payload.works) && payload.works.length) { items = payload.works; paint() }
      },
      rerender: paint,
    }
  }

  function createFriendsRenderer(mdc) {
    const host = document.getElementById('friends')
    let list = []
    const paint = () => {
      if (!host || !list.length) return
      const zh = isZh()
      host.innerHTML =
        '<div class="container">' +
          '<div class="section-head">' +
            '<div>' +
              '<span class="sec-index">15 / FRIEND LINKS</span>' +
              '<h2 class="section-title" id="dshFriendsTitle">' + (zh ? '友情链接' : 'Friend Links') + '</h2>' +
              '<p class="section-desc">' + (zh ? '数据源实时同步自主站 SCALE OS · 同系作品与开源生态伙伴。' : 'Synced live from SCALE OS — sister projects & open-source ecosystem partners.') + '</p>' +
            '</div>' +
            '<a class="btn btn-secondary btn-sm" href="' + MASTER_ORIGIN + '/friends" target="_blank" rel="noopener noreferrer">' + (zh ? '申请友链 / 主站 ↗' : 'Master Friends ↗') + '</a>' +
          '</div>' +
          '<div class="dsh-fed-grid">' +
            list.map((f) =>
              '<article class="dsh-fed-card">' +
                '<div class="dsh-fed-top">' +
                  '<span class="dsh-fed-badge">' + esc(zh ? (f.badge || '友情链接') : (f.badgeEn || f.badge || 'Friend')) + '</span>' +
                  '<span class="dsh-fed-host">' + esc(f.displayUrl || '') + '</span>' +
                '</div>' +
                '<h3><a href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">' + esc(f.name) + ' ↗</a></h3>' +
                '<p>' + esc(zh ? (f.tagline || '') : (f.taglineEn || f.tagline || '')) + '</p>' +
                '<div class="dsh-fed-foot">' +
                  '<a class="btn btn-secondary btn-sm" href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">' + (zh ? '直达站点 ↗' : 'Visit ↗') + '</a>' +
                  (f.pluginUrl ? '<a class="btn btn-secondary btn-sm" href="' + esc(f.pluginUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(f.pluginLabel || (zh ? '配套插件' : 'Plugin')) + ' ↗</a>' : '') +
                '</div>' +
              '</article>'
            ).join('') +
          '</div>' +
        '</div>'
    }
    return {
      update: (payload) => {
        if (!payload) return
        list = mdc.filterFriendsForSubsite(payload, 'dsh-plugin-pack')
        paint()
      },
      rerender: paint,
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const mdc = window.MapleDataClient
    const noticeApi = mountLocalNotice(mdc)
    if (!mdc) return

    const worksApi = createWorksRenderer(mdc)
    const friendsApi = createFriendsRenderer(mdc)
    let latestSponsors = null

    const applySponsors = (res) => {
      if (!res || !res.data) return
      latestSponsors = res.data
      renderCommunityQr(mdc, res.data)
    }
    const fbS = mdc.getFallback('sponsors')
    if (fbS) applySponsors({ data: fbS })
    mdc.loadSponsors(applySponsors).then((r) => { if (r && r.source !== 'fallback') applySponsors(r) })

    const fbW = mdc.getFallback('works')
    if (fbW) worksApi.update(fbW)
    mdc.loadWorks((r) => { if (r && r.data) worksApi.update(r.data) })
      .then((r) => { if (r && r.source !== 'fallback' && r.data) worksApi.update(r.data) })

    const fbF = mdc.getFallback('friends')
    if (fbF) friendsApi.update(fbF)
    mdc.loadFriends((r) => { if (r && r.data) friendsApi.update(r.data) })
      .then((r) => { if (r && r.source !== 'fallback' && r.data) friendsApi.update(r.data) })

    const langBtn = document.getElementById('langToggle')
    if (langBtn) {
      langBtn.addEventListener('click', () => {
        setTimeout(() => {
          if (noticeApi) noticeApi.rerender()
          if (latestSponsors) renderCommunityQr(mdc, latestSponsors)
          worksApi.rerender()
          friendsApi.rerender()
        }, 0)
      })
    }
  })
})()
