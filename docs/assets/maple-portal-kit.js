/*!
 * Maple Portal Federation Kit (v1.0.0) — Zero-Dependency Enterprise Subsite SDK
 *
 * Core guarantees:
 * 1. Three-tier SWR cache (memory + in-flight dedup -> localStorage + Schema validation -> bundled fallback)
 *    with 3500ms AbortController timeout breaker so master outage/schema drift NEVER breaks subsites.
 * 2. Strict sponsor rail priority order:
 *    [0] Author Official Site (scale-os.hongmaple.top, sponsored:false, zero ref/utm)
 *    [1..N] Third-party commercial sponsors from master /api/sponsors?surface=subsite
 *    [N+1] Sub-site's own About / Community guide
 *    [N+2] Sponsor page guide
 *    Includes left/right arrows, keyboard ArrowLeft/Right, 36px touch swipe, 4500ms R13 interval,
 *    hover/focus/visibilitychange pause, prefers-reduced-motion is-instant (keeps rotating), 2px progress bar.
 * 3. Optional non-sticky (position:relative) announcement notice bar from master /api/announcements.
 * 4. Works Matrix renderer from master /api/works (marks current site, lazy 16:10 shots + graceful fallback).
 * 5. Dual QR code master-first + multi-hop resilient fallback:
 *    master /api/assets/<key> -> master /images/<file> -> subsite local backup image (zero broken images).
 */
(function (global) {
  'use strict';

  var SCHEMA_VERSION = 1;
  var FETCH_TIMEOUT_MS = 3500;
  var CACHE_TTL_MS = 5 * 60 * 1000;
  var RAIL_INTERVAL_MS = 4500;
  var NOTICE_INTERVAL_MS = 6000;
  var SWIPE_THRESHOLD_PX = 36;
  var MASTER_ORIGIN = 'https://scale-os.hongmaple.top';

  var memoryCache = Object.create(null);
  var inflightMap = Object.create(null);

  var EMERGENCY_FALLBACK = {
    sponsors: {
      ok: true,
      schemaVersion: '1.0',
      railIntervalMs: RAIL_INTERVAL_MS,
      authorSite: {
        id: 'author-site',
        kind: 'author',
        slot: 0,
        name: '鸿枫 · 作者官网',
        nameEn: 'hongmaple · Official Site',
        mark: 'HM',
        url: MASTER_ORIGIN + '/',
        displayUrl: 'scale-os.hongmaple.top',
        sponsored: false,
        badge: '作者官网',
        badgeEn: 'Author Site',
        bannerText: 'SCALE OS 与 Memloom 作者 · 更多作品与工程方法论',
        bannerTextEn: 'Author of SCALE OS & Memloom — more projects & field notes',
        ctaLabel: '访问官网',
        ctaLabelEn: 'Visit Site',
      },
      sponsors: [
        {
          id: 'opendesign-ai',
          kind: 'partner',
          slot: 1,
          name: 'OpenDesign AI',
          mark: 'OD',
          url: 'https://go.open-design.ai/?utm_source=affiliate&utm_medium=creator&utm_campaign=affiliate_evergreen&utm_content=aff_097&ref=899f3749b63f4190961a5d37396e860a',
          displayUrl: 'open-design.ai',
          sponsored: true,
          badge: '首席赞助',
          badgeEn: 'Platinum',
          bannerText: 'AI 驱动的设计与原型工作流平台，高效构建现代产品界面',
          bannerTextEn: 'AI-powered design & prototyping workflow platform for modern product UI',
          ctaLabel: '立即体验',
          ctaLabelEn: 'Try Now',
        },
      ],
      railItems: [],
      communityAssets: {
        wechatGroupQrUrl: MASTER_ORIGIN + '/api/assets/wechat-group-qr',
        wechatGroupQrFallbackUrl: MASTER_ORIGIN + '/images/wechat-group-qr.webp',
        knowledgePlanetQrUrl: MASTER_ORIGIN + '/api/assets/knowledge-planet-qr',
        knowledgePlanetQrFallbackUrl: MASTER_ORIGIN + '/images/knowledge-planet-poster.webp',
        knowledgePlanetUrl: 'https://t.zsxq.com/6T5Eq',
      },
    },
    works: { ok: true, works: [] },
    announcements: { data: { announcements: [] } },
  };

  function getBundledFallback(kind) {
    var bundled = global.__MAPLE_PORTAL_FALLBACK__;
    if (bundled && bundled[kind]) return bundled[kind];
    return EMERGENCY_FALLBACK[kind];
  }

  function isSafeUrl(u) {
    return typeof u === 'string' && (/^https?:\/\//i.test(u) || u.charAt(0) === '/' || u.charAt(0) === '#' || u.slice(0, 2) === './');
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function detectLang(explicitLang) {
    if (explicitLang === 'en' || explicitLang === 'zh') return explicitLang;
    try {
      var dl = (document.documentElement.getAttribute('lang') || '').toLowerCase();
      if (dl.indexOf('en') === 0) return 'en';
      if (dl.indexOf('zh') === 0) return 'zh';
      var stored =
        localStorage.getItem('lang') ||
        localStorage.getItem('locale') ||
        localStorage.getItem('scale-os-lang') ||
        '';
      if (stored.toLowerCase().indexOf('en') === 0) return 'en';
    } catch (_) {}
    return 'zh';
  }

  // ── Strict Schema Validators ──────────────────────────────────────────────
  function validateSponsorsPayload(v) {
    if (!v || typeof v !== 'object') return false;
    var list = Array.isArray(v.railItems) ? v.railItems : Array.isArray(v.sponsors) ? v.sponsors : null;
    if (!list) return false;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || typeof item.name !== 'string' || !isSafeUrl(item.url)) return false;
    }
    return true;
  }

  function validateWorksPayload(v) {
    if (!v || typeof v !== 'object' || !Array.isArray(v.works) || v.works.length === 0) return false;
    for (var i = 0; i < v.works.length; i++) {
      var w = v.works[i];
      if (!w || typeof w.id !== 'string' || typeof w.name !== 'string' || !isSafeUrl(w.siteUrl)) return false;
    }
    return true;
  }

  function validateAnnouncementsPayload(v) {
    if (!v || typeof v !== 'object') return false;
    var arr = v.data && Array.isArray(v.data.announcements)
      ? v.data.announcements
      : Array.isArray(v.announcements)
        ? v.announcements
        : null;
    if (!arr || arr.length === 0) return false;
    for (var i = 0; i < arr.length; i++) {
      if (!arr[i] || typeof arr[i].title !== 'string') return false;
    }
    return true;
  }

  // ── Three-Tier SWR Federated Loader ───────────────────────────────────────
  function readCache(key, validate) {
    var mem = memoryCache[key];
    if (mem && mem.schemaVersion === SCHEMA_VERSION && validate(mem.data)) {
      return mem;
    }
    try {
      var raw = global.localStorage && global.localStorage.getItem(key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.schemaVersion === SCHEMA_VERSION &&
        typeof parsed.updatedAt === 'number' &&
        validate(parsed.data)
      ) {
        memoryCache[key] = parsed;
        return parsed;
      }
    } catch (_) {}
    return null;
  }

  function writeCache(key, data) {
    var env = { schemaVersion: SCHEMA_VERSION, updatedAt: Date.now(), data: data };
    memoryCache[key] = env;
    try {
      if (global.localStorage) global.localStorage.setItem(key, JSON.stringify(env));
    } catch (_) {}
    return env;
  }

  function fetchJsonWithTimeout(url, timeoutMs) {
    if (inflightMap[url]) return inflightMap[url];
    var task = new Promise(function (resolve, reject) {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var settled = false;
      var timer = setTimeout(function () {
        if (!settled) {
          settled = true;
          if (ctrl) { try { ctrl.abort(); } catch (_) {} }
          reject(new Error('timeout'));
        }
      }, timeoutMs || FETCH_TIMEOUT_MS);

      fetch(url, {
        signal: ctrl ? ctrl.signal : undefined,
        headers: { Accept: 'application/json' },
      })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (json) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(json);
          }
        })
        .catch(function (err) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        });
    }).then(
      function (val) { delete inflightMap[url]; return val; },
      function (err) { delete inflightMap[url]; throw err; }
    );
    inflightMap[url] = task;
    return task;
  }

  function loadFederatedData(opts) {
    var cacheKey = opts.cacheKey;
    var url = opts.url;
    var fallback = opts.fallback;
    var validate = opts.validate;
    var onUpdate = opts.onUpdate;
    var cached = readCache(cacheKey, validate);
    var isFresh = cached !== null && Date.now() - cached.updatedAt < CACHE_TTL_MS;

    function revalidate() {
      return fetchJsonWithTimeout(url, FETCH_TIMEOUT_MS)
        .then(function (payload) {
          if (!validate(payload)) return null;
          var saved = writeCache(cacheKey, payload);
          var result = { data: saved.data, source: 'live', updatedAt: saved.updatedAt };
          if (typeof onUpdate === 'function') {
            try { onUpdate(result); } catch (_) {}
          }
          return result;
        })
        .catch(function () {
          return null;
        });
    }

    if (cached && isFresh) {
      return Promise.resolve({ data: cached.data, source: 'cache', updatedAt: cached.updatedAt });
    }
    if (cached) {
      revalidate();
      return Promise.resolve({ data: cached.data, source: 'cache', updatedAt: cached.updatedAt });
    }
    return revalidate().then(function (live) {
      if (live) return live;
      return { data: fallback, source: 'fallback', updatedAt: 0 };
    });
  }

  function loadSponsors(onUpdate) {
    return loadFederatedData({
      cacheKey: 'mpk:v1:sponsors:subsite',
      url: MASTER_ORIGIN + '/api/sponsors?surface=subsite',
      fallback: getBundledFallback('sponsors'),
      validate: validateSponsorsPayload,
      onUpdate: onUpdate,
    });
  }

  function loadWorks(onUpdate) {
    return loadFederatedData({
      cacheKey: 'mpk:v1:works',
      url: MASTER_ORIGIN + '/api/works',
      fallback: getBundledFallback('works'),
      validate: validateWorksPayload,
      onUpdate: onUpdate,
    });
  }

  function loadAnnouncements(onUpdate) {
    return loadFederatedData({
      cacheKey: 'mpk:v1:announcements',
      url: MASTER_ORIGIN + '/api/announcements',
      fallback: getBundledFallback('announcements'),
      validate: validateAnnouncementsPayload,
      onUpdate: onUpdate,
    });
  }

  // ── Strict Priority Rail Slide Builder ────────────────────────────────────
  // Guaranteed order:
  //   0: Author Official Site (scale-os.hongmaple.top, sponsored:false, zero ref/utm)
  //   1..N: Commercial Sponsors from master API
  //   N+1: Sub-site's own About / Community guide
  //   N+2: Sponsor page guide
  function buildSubsiteRailSlides(payload, opts) {
    var lang = detectLang(opts && opts.lang);
    var isEn = lang === 'en';
    var data = payload || getBundledFallback('sponsors');
    var slides = [];

    // 1. Author official site ALWAYS slot 0, sponsored:false, zero affiliate params
    var authorSrc = data.authorSite || EMERGENCY_FALLBACK.sponsors.authorSite;
    var cleanAuthorUrl = (authorSrc.url || MASTER_ORIGIN + '/').split('?')[0];
    slides.push({
      id: 'author-site',
      kind: 'author',
      slot: 0,
      sponsored: false,
      external: true,
      badge: isEn ? (authorSrc.badgeEn || 'Author Site') : (authorSrc.badge || '作者官网'),
      name: isEn ? (authorSrc.nameEn || 'hongmaple · Official Site') : (authorSrc.name || '鸿枫 · 作者官网'),
      copy: isEn
        ? (authorSrc.bannerTextEn || authorSrc.taglineEn || 'More works, AI intelligence & engineering methodology')
        : (authorSrc.bannerText || authorSrc.tagline || 'SCALE OS 与 Memloom 作者 · 更多作品与工程方法论'),
      cta: isEn ? (authorSrc.ctaLabelEn || 'Visit Site') : (authorSrc.ctaLabel || '访问官网'),
      href: cleanAuthorUrl,
    });

    // 2. Third-party commercial sponsors (slot 1..N)
    var rawSponsors = Array.isArray(data.sponsors)
      ? data.sponsors
      : Array.isArray(data.railItems)
        ? data.railItems.filter(function (i) { return i && i.kind !== 'author'; })
        : [];
    for (var i = 0; i < rawSponsors.length; i++) {
      var s = rawSponsors[i];
      if (!s || s.kind === 'author' || !isSafeUrl(s.url)) continue;
      slides.push({
        id: s.id || ('partner-' + i),
        kind: 'partner',
        slot: slides.length,
        sponsored: true,
        external: true,
        badge: isEn ? (s.badgeEn || 'Sponsor') : (s.badge || '赞助商'),
        name: isEn ? (s.nameEn || s.name) : s.name,
        copy: isEn
          ? (s.bannerTextEn || s.taglineEn || s.bannerText || s.tagline || '')
          : (s.bannerText || s.tagline || ''),
        cta: isEn ? (s.ctaLabelEn || 'Try Now') : (s.ctaLabel || '立即体验'),
        href: s.url,
      });
    }

    // 3. Second-to-last: Sub-site's own About / Community page guide
    var aboutCfg = (opts && opts.aboutGuide) || {};
    var aboutHref = aboutCfg.href || '#community';
    slides.push({
      id: 'subsite-about-community',
      kind: 'community',
      slot: slides.length,
      sponsored: false,
      external: /^https?:\/\//i.test(aboutHref),
      badge: isEn ? (aboutCfg.badgeEn || 'Community') : (aboutCfg.badge || '关于与社区'),
      name: isEn
        ? (aboutCfg.nameEn || ((opts && opts.siteName ? opts.siteName + ' · ' : '') + 'About & Community'))
        : (aboutCfg.name || ((opts && opts.siteName ? opts.siteName + ' · ' : '') + '关于与社区')),
      copy: isEn
        ? (aboutCfg.copyEn || 'Join WeChat group, Knowledge Planet & explore project roadmap and docs')
        : (aboutCfg.copy || '加入微信交流群、知识星球，查看项目介绍、路线图与作者联系方式'),
      cta: isEn ? (aboutCfg.ctaEn || 'Join Community') : (aboutCfg.cta || '加入社区'),
      href: aboutHref,
      onClick: typeof aboutCfg.onClick === 'function' ? aboutCfg.onClick : null,
    });

    // 4. Last: Sponsor page guide (hidden if already on sponsor page and opts.hideSponsorSlideOnSponsorPage)
    var sponsorCfg = (opts && opts.sponsorGuide) || {};
    var sponsorHref = sponsorCfg.href || (MASTER_ORIGIN + '/sponsors');
    slides.push({
      id: 'subsite-sponsor-guide',
      kind: 'recruit',
      slot: slides.length,
      sponsored: false,
      external: /^https?:\/\//i.test(sponsorHref),
      badge: isEn ? (sponsorCfg.badgeEn || 'Sponsor') : (sponsorCfg.badge || '赞助合作'),
      name: isEn ? (sponsorCfg.nameEn || 'Partner Slot Open') : (sponsorCfg.name || '伙伴位开放中'),
      copy: isEn
        ? (sponsorCfg.copyEn || 'Paid or revenue-share placement for vetted AI & developer tools — contact author directly')
        : (sponsorCfg.copy || '面向优质 AI 与开发者产品开放，收费或利润分成合作，联系作者本人对接'),
      cta: isEn ? (sponsorCfg.ctaEn || 'Sponsor Page') : (sponsorCfg.cta || '前往赞助页'),
      href: sponsorHref,
      onClick: typeof sponsorCfg.onClick === 'function' ? sponsorCfg.onClick : null,
    });

    return slides;
  }

  // ── Mount Pinned Partner Rail (#partner-rail) ─────────────────────────────
  function mountPartnerRail(opts) {
    opts = opts || {};
    var siteId = opts.siteId || 'subsite';
    var dismissKey = 'mpk:rail:dismissed:' + siteId;
    try {
      if (global.sessionStorage && global.sessionStorage.getItem(dismissKey) === '1') return null;
    } catch (_) {}

    if (opts.isSponsorPage) {
      document.documentElement.style.setProperty('--mpk-rail-h', '0px');
      return null;
    }

    if (Array.isArray(opts.legacySelectorsToHide) && opts.legacySelectorsToHide.length) {
      var hideId = 'mpk-legacy-hide-style';
      if (!document.getElementById(hideId)) {
        var hs = document.createElement('style');
        hs.id = hideId;
        hs.textContent = opts.legacySelectorsToHide.join(', ') + ' { display: none !important; }';
        document.head.appendChild(hs);
      }
    }
    var existing = document.getElementById('mpk-partner-rail');
    if (existing) existing.remove();

    var rail = document.createElement('div');
    rail.id = 'mpk-partner-rail';
    rail.className = 'mpk-partner-rail' + (opts.fixed ? ' mpk-fixed' : '');
    rail.setAttribute('role', 'region');
    rail.setAttribute('aria-roledescription', 'carousel');
    rail.setAttribute('data-mpk-site', siteId);

    var headerEl = opts.headerSelector ? document.querySelector(opts.headerSelector) : document.querySelector('header');
    function syncHeaderHeight() {
      if (opts.headerHeightPx != null) {
        document.documentElement.style.setProperty('--mpk-header-h', opts.headerHeightPx + 'px');
      } else if (headerEl) {
        var st = global.getComputedStyle ? global.getComputedStyle(headerEl) : null;
        var isPinnedHeader = st && (st.position === 'fixed' || st.position === 'sticky');
        var h = isPinnedHeader ? Math.round(headerEl.getBoundingClientRect().height) : 0;
        document.documentElement.style.setProperty('--mpk-header-h', h + 'px');
      }
      document.documentElement.style.setProperty('--mpk-rail-h', rail.hidden ? '0px' : '44px');
    }

    // Insert right after headerEl (or prepend to body)
    if (opts.mountTarget) {
      var target = typeof opts.mountTarget === 'string' ? document.querySelector(opts.mountTarget) : opts.mountTarget;
      if (target) target.appendChild(rail);
      else document.body.insertBefore(rail, document.body.firstChild);
    } else if (headerEl && headerEl.parentNode) {
      headerEl.parentNode.insertBefore(rail, headerEl.nextSibling);
    } else {
      document.body.insertBefore(rail, document.body.firstChild);
    }

    var state = {
      slides: [],
      index: 0,
      direction: 'next',
      paused: false,
      tabHidden: document.visibilityState === 'hidden',
      reducedMotion: false,
      timer: null,
      epoch: 0,
      touchStartX: null,
    };

    var mq = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function syncMotion() {
      state.reducedMotion = !!(mq && mq.matches);
      rail.classList.toggle('is-instant', state.reducedMotion);
    }
    syncMotion();
    if (mq) {
      if (mq.addEventListener) mq.addEventListener('change', syncMotion);
      else if (mq.addListener) mq.addListener(syncMotion);
    }

    function stopTimer() {
      if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
      }
    }

    function startTimer() {
      stopTimer();
      if (rail.hidden || state.paused || state.tabHidden || state.slides.length < 2) return;
      state.timer = setInterval(function () {
        step(1);
      }, RAIL_INTERVAL_MS);
    }

    function render() {
      if (!state.slides.length) return;
      var lang = detectLang(opts.lang);
      var isEn = lang === 'en';
      rail.setAttribute('aria-label', isEn ? 'Official site, sponsors and community carousel' : '官网、赞助商与社区引导轮播');
      var idx = ((state.index % state.slides.length) + state.slides.length) % state.slides.length;
      state.index = idx;
      var s = state.slides[idx];

      var badgeCls = 'mpk-badge' + (s.kind === 'author' ? ' mpk-badge-author' : s.kind === 'community' ? ' mpk-badge-community' : '');
      var ctaCls = 'mpk-cta' + (s.kind === 'community' ? ' mpk-cta-green' : s.kind === 'recruit' ? ' mpk-cta-outline' : '');
      var animCls = state.reducedMotion ? '' : (state.direction === 'prev' ? ' mpk-anim-prev' : ' mpk-anim-next');
      var relAttr = s.external ? (s.sponsored ? ' rel="noopener noreferrer sponsored"' : ' rel="noopener noreferrer"') : '';
      var targetAttr = s.external ? ' target="_blank"' : '';
      var arrowGlyph = s.external ? '&#8599;' : '&rarr;';

      var dotsHtml = state.slides.map(function (item, k) {
        return '<button type="button" class="mpk-rail-dot" role="tab" data-mpk-dot="' + k + '" aria-selected="' + (k === idx ? 'true' : 'false') + '" aria-label="' + esc(item.name) + '"></button>';
      }).join('');

      var pausedStyle = (state.paused || state.tabHidden) ? 'paused' : 'running';

      rail.innerHTML =
        '<div class="mpk-rail-inner">' +
          '<button type="button" class="mpk-rail-btn" data-mpk-prev aria-label="' + (isEn ? 'Previous slide' : '上一条轮播') + '" title="' + (isEn ? 'Previous' : '上一条') + '">' +
            '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>' +
          '</button>' +
          '<div class="mpk-rail-stage">' +
            '<a class="mpk-slide' + animCls + '" data-mpk-slide-id="' + esc(s.id) + '" data-mpk-kind="' + esc(s.kind) + '" href="' + esc(s.href) + '"' + targetAttr + relAttr + '>' +
              '<span class="' + badgeCls + '">' + esc(s.badge) + '</span>' +
              '<span class="mpk-name">' + esc(s.name) + '</span>' +
              (s.copy ? '<span class="mpk-dot-sep" aria-hidden="true">&middot;</span><span class="mpk-copy">' + esc(s.copy) + '</span>' : '') +
              '<span class="' + ctaCls + '">' + esc(s.cta) + ' ' + arrowGlyph + '</span>' +
            '</a>' +
            (state.slides.length > 1 ? '<div class="mpk-rail-dots" role="tablist">' + dotsHtml + '</div>' : '') +
          '</div>' +
          '<div class="mpk-rail-right">' +
            (state.slides.length > 1 ? '<span class="mpk-counter" aria-hidden="true">' + (idx + 1) + '/' + state.slides.length + '</span>' : '') +
            '<button type="button" class="mpk-rail-btn" data-mpk-next aria-label="' + (isEn ? 'Next slide' : '下一条轮播') + '" title="' + (isEn ? 'Next' : '下一条') + '">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>' +
            '</button>' +
            '<button type="button" class="mpk-rail-btn" data-mpk-close aria-label="' + (isEn ? 'Dismiss rail' : '关闭轮播') + '" title="' + (isEn ? 'Dismiss' : '本次会话收起') + '">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        (state.slides.length > 1 && !state.reducedMotion
          ? '<div class="mpk-progress-track" aria-hidden="true"><div class="mpk-progress-fill" style="animation-duration:' + RAIL_INTERVAL_MS + 'ms;animation-play-state:' + pausedStyle + ';"></div></div>'
          : '');

      var prevBtn = rail.querySelector('[data-mpk-prev]');
      var nextBtn = rail.querySelector('[data-mpk-next]');
      var closeBtn = rail.querySelector('[data-mpk-close]');
      var slideLink = rail.querySelector('.mpk-slide');
      if (prevBtn) prevBtn.onclick = function () { step(-1); };
      if (nextBtn) nextBtn.onclick = function () { step(1); };
      if (closeBtn) closeBtn.onclick = function () {
        stopTimer();
        rail.hidden = true;
        document.documentElement.style.setProperty('--mpk-rail-h', '0px');
        try { global.sessionStorage && global.sessionStorage.setItem(dismissKey, '1'); } catch (_) {}
      };
      if (slideLink && typeof s.onClick === 'function') {
        slideLink.onclick = function (ev) {
          ev.preventDefault();
          s.onClick(ev, s);
        };
      }
      var dots = rail.querySelectorAll('[data-mpk-dot]');
      for (var d = 0; d < dots.length; d++) {
        (function (k) {
          dots[k].onclick = function () { goTo(k); };
        })(d);
      }
    }

    function step(delta) {
      if (state.slides.length < 2) return;
      state.direction = delta < 0 ? 'prev' : 'next';
      state.index = (state.index + delta + state.slides.length) % state.slides.length;
      state.epoch++;
      render();
      startTimer();
    }

    function goTo(k) {
      if (k === state.index || state.slides.length < 2) return;
      state.direction = k < state.index ? 'prev' : 'next';
      state.index = k;
      state.epoch++;
      render();
      startTimer();
    }

    rail.addEventListener('pointerenter', function () {
      state.paused = true;
      stopTimer();
      var p = rail.querySelector('.mpk-progress-fill');
      if (p) p.style.animationPlayState = 'paused';
    });
    rail.addEventListener('pointerleave', function () {
      state.paused = false;
      var p = rail.querySelector('.mpk-progress-fill');
      if (p) p.style.animationPlayState = 'running';
      startTimer();
    });
    rail.addEventListener('focusin', function () {
      state.paused = true;
      stopTimer();
    });
    rail.addEventListener('focusout', function (e) {
      if (!rail.contains(e.relatedTarget)) {
        state.paused = false;
        startTimer();
      }
    });
    rail.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    });
    rail.addEventListener('touchstart', function (e) {
      state.touchStartX = e.touches && e.touches[0] ? e.touches[0].clientX : null;
    }, { passive: true });
    rail.addEventListener('touchend', function (e) {
      if (state.touchStartX == null) return;
      var endX = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : state.touchStartX;
      var dx = endX - state.touchStartX;
      state.touchStartX = null;
      if (Math.abs(dx) >= SWIPE_THRESHOLD_PX) step(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener('visibilitychange', function () {
      state.tabHidden = document.visibilityState === 'hidden';
      if (state.tabHidden) stopTimer();
      else startTimer();
    });
    global.addEventListener('resize', syncHeaderHeight, { passive: true });

    function applyPayload(res) {
      state.lastPayload = res.data;
      state.slides = buildSubsiteRailSlides(res.data, opts);
      rail.setAttribute('data-mpk-source', res.source);
      syncHeaderHeight();
      render();
      startTimer();
    }

    // Immediate 0ms render from fallback/cache, then live SWR update
    applyPayload({ data: getBundledFallback('sponsors'), source: 'fallback' });
    loadSponsors(function (liveRes) {
      applyPayload(liveRes);
    }).then(function (res) {
      if (res && res.source !== 'fallback') applyPayload(res);
    });

    return {
      element: rail,
      step: step,
      refresh: function () { render(); syncHeaderHeight(); },
      rebuild: function () {
        if (state.lastPayload) {
          state.slides = buildSubsiteRailSlides(state.lastPayload, opts);
          render();
          syncHeaderHeight();
        }
      },
    };
  }

  // ── Mount Optional Non-Sticky Notice Bar (#mpk-notice-bar) ────────────────
  function mountNoticeBar(opts) {
    opts = opts || {};
    var siteId = opts.siteId || 'subsite';
    var dismissKey = 'mpk:notice:dismissed:' + siteId;
    try {
      if (global.sessionStorage && global.sessionStorage.getItem(dismissKey) === '1') return null;
    } catch (_) {}

    var existing = document.getElementById('mpk-notice-bar');
    if (existing) existing.remove();

    var bar = document.createElement('div');
    bar.id = 'mpk-notice-bar';
    bar.className = 'mpk-notice-bar';
    bar.setAttribute('role', 'region');

    var rail = document.getElementById('mpk-partner-rail') || document.getElementById('partner-rail');
    var headerEl = opts.headerSelector ? document.querySelector(opts.headerSelector) : document.querySelector('header');
    if (opts.noticeTarget) {
      var nt = typeof opts.noticeTarget === 'string' ? document.querySelector(opts.noticeTarget) : opts.noticeTarget;
      if (nt) nt.appendChild(bar);
    } else if (rail && rail.parentNode) {
      rail.parentNode.insertBefore(bar, rail.nextSibling);
    } else if (headerEl && headerEl.parentNode) {
      headerEl.parentNode.insertBefore(bar, headerEl.nextSibling);
    } else {
      document.body.insertBefore(bar, document.body.firstChild);
    }

    var items = [];
    var idx = 0;
    var timer = null;
    var paused = false;

    function normalizeNoticeHref(actionUrl) {
      if (!actionUrl) return MASTER_ORIGIN + '/announcements';
      if (/^https?:\/\//i.test(actionUrl)) return actionUrl;
      if (actionUrl.charAt(0) === '/') return MASTER_ORIGIN + actionUrl;
      return MASTER_ORIGIN + '/announcements';
    }

    function render() {
      if (!items.length) {
        bar.hidden = true;
        return;
      }
      bar.hidden = false;
      var lang = detectLang(opts.lang);
      var isEn = lang === 'en';
      bar.setAttribute('aria-label', isEn ? 'Ecosystem announcements' : '站点公告轮播');
      var cur = items[idx % items.length];
      var href = normalizeNoticeHref(cur.actionUrl);
      bar.innerHTML =
        '<div class="mpk-notice-inner">' +
          '<a class="mpk-notice-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="mpk-notice-tag">' + (isEn ? 'NOTICE' : '公告') + '</span>' +
            '<span class="mpk-notice-title">' + esc(cur.title) + '</span>' +
          '</a>' +
          '<a class="mpk-notice-all" href="' + MASTER_ORIGIN + '/announcements" target="_blank" rel="noopener noreferrer">' + (isEn ? 'All &#8599;' : '全部公告 &#8599;') + '</a>' +
          '<button type="button" class="mpk-rail-btn" data-mpk-notice-close aria-label="' + (isEn ? 'Dismiss notice' : '收起公告') + '">' +
            '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>' +
          '</button>' +
        '</div>';
      var cb = bar.querySelector('[data-mpk-notice-close]');
      if (cb) cb.onclick = function () {
        if (timer) clearInterval(timer);
        bar.hidden = true;
        try { global.sessionStorage && global.sessionStorage.setItem(dismissKey, '1'); } catch (_) {}
      };
    }

    function start() {
      if (timer) clearInterval(timer);
      if (paused || items.length < 2) return;
      timer = setInterval(function () {
        if (document.visibilityState === 'hidden') return;
        idx = (idx + 1) % items.length;
        render();
      }, NOTICE_INTERVAL_MS);
    }

    bar.addEventListener('pointerenter', function () { paused = true; if (timer) clearInterval(timer); });
    bar.addEventListener('pointerleave', function () { paused = false; start(); });

    function apply(res) {
      var list = (res.data && res.data.data && res.data.data.announcements) || (res.data && res.data.announcements) || [];
      items = list.slice(0, 4);
      bar.setAttribute('data-mpk-source', res.source);
      render();
      start();
    }

    apply({ data: getBundledFallback('announcements'), source: 'fallback' });
    loadAnnouncements(apply).then(function (res) {
      if (res && res.source !== 'fallback') apply(res);
    });
    return bar;
  }

  // ── Mount Works Matrix (#mpk-works-matrix) ────────────────────────────────
  function isCurrentWork(work, siteId) {
    if (siteId && work.id === siteId) return true;
    try {
      var host = (global.location && global.location.hostname || '').toLowerCase();
      if (!host || host === 'localhost' || host === '127.0.0.1') return false;
      var wHost = new URL(work.siteUrl).hostname.toLowerCase();
      return host === wHost;
    } catch (_) {
      return false;
    }
  }

  function mountWorksMatrix(opts) {
    opts = opts || {};
    var target = null;
    if (opts.worksTarget) {
      target = typeof opts.worksTarget === 'string' ? document.querySelector(opts.worksTarget) : opts.worksTarget;
    }
    var section = document.getElementById('mpk-works-matrix');
    if (section) section.remove();

    section = document.createElement('section');
    section.id = 'mpk-works-matrix';
    section.className = 'mpk-works-section';
    section.setAttribute('data-mpk-works', '1');

    if (target) {
      target.appendChild(section);
    } else {
      var footer = document.querySelector('footer');
      if (footer && footer.parentNode) footer.parentNode.insertBefore(section, footer);
      else document.body.appendChild(section);
    }

    var allWorks = [];
    var activeGroup = 'all';

    function render() {
      var lang = detectLang(opts.lang);
      var isEn = lang === 'en';
      var filtered = activeGroup === 'all'
        ? allWorks
        : allWorks.filter(function (w) { return w.group === activeGroup; });

      var groups = [
        { id: 'all', label: isEn ? 'All (' + allWorks.length + ')' : '全部作品 (' + allWorks.length + ')' },
        { id: 'flagship', label: isEn ? 'Flagship' : '旗舰' },
        { id: 'opensource', label: isEn ? 'Open Source' : '开源工具' },
        { id: 'online', label: isEn ? 'Online Apps' : '在线应用' },
      ];

      var tabsHtml = groups.map(function (g) {
        return '<button type="button" class="mpk-works-tab" data-mpk-group="' + g.id + '" aria-pressed="' + (activeGroup === g.id ? 'true' : 'false') + '">' + esc(g.label) + '</button>';
      }).join('');

      var cardsHtml = filtered.map(function (w) {
        var current = isCurrentWork(w, opts.siteId);
        var shotUrl = w.screenshotUrl || (w.screenshot ? (MASTER_ORIGIN + w.screenshot) : '');
        var badge = current
          ? '<span class="mpk-work-badge is-current">' + (isEn ? 'Current Site' : '当前访问') + '</span>'
          : '<span class="mpk-work-badge">' + esc(w.badge || w.group) + '</span>';

        var visitHtml = current
          ? '<span class="mpk-work-link is-muted">' + (isEn ? 'You are here' : '当前所在站点') + '</span>'
          : '<a class="mpk-work-link" href="' + esc(w.siteUrl) + '" target="_blank" rel="noopener noreferrer">' + (isEn ? 'Visit &#8599;' : '访问官网 &#8599;') + '</a>';

        var ghHtml = w.githubUrl
          ? '<a class="mpk-work-link is-muted" href="' + esc(w.githubUrl) + '" target="_blank" rel="noopener noreferrer">GitHub &#8599;</a>'
          : '';

        return (
          '<article class="mpk-work-card' + (current ? ' is-current' : '') + '" data-work-id="' + esc(w.id) + '">' +
            '<div class="mpk-work-shot">' +
              (shotUrl
                ? '<img loading="lazy" decoding="async" src="' + esc(shotUrl) + '" alt="' + esc(w.screenshotAlt || w.name) + '" onerror="this.style.display=\'none\';this.nextElementSibling.hidden=false;">'
                : '') +
              '<div class="mpk-work-shot-fallback"' + (shotUrl ? ' hidden' : '') + '>' + esc(w.name) + '</div>' +
            '</div>' +
            '<div class="mpk-work-body">' +
              '<div class="mpk-work-top"><h3 class="mpk-work-name">' + esc(w.name) + '</h3>' + badge + '</div>' +
              '<p class="mpk-work-desc">' + esc(w.tagline || w.category || '') + '</p>' +
              '<div class="mpk-work-foot">' + visitHtml + ghHtml + '</div>' +
            '</div>' +
          '</article>'
        );
      }).join('');

      section.innerHTML =
        '<div class="mpk-works-head">' +
          '<div>' +
            '<p class="mpk-works-kicker">' + (isEn ? 'HONGMAPLE ECOSYSTEM · WORKS MATRIX' : '鸿枫生态 · 作品矩阵') + '</p>' +
            '<h2 class="mpk-works-title">' + (isEn ? 'More Projects by hongmaple' : '更多自研作品与在线应用') + '</h2>' +
            '<p class="mpk-works-sub">' + (isEn ? 'Synced live from scale-os.hongmaple.top with offline fallback cache.' : '实时同步自主站 SCALE OS 公共接口，内置本地缓存与断网容错备份。') + '</p>' +
          '</div>' +
          '<div class="mpk-works-tabs">' + tabsHtml + '</div>' +
        '</div>' +
        '<div class="mpk-works-grid">' + cardsHtml + '</div>';

      var tabBtns = section.querySelectorAll('[data-mpk-group]');
      for (var i = 0; i < tabBtns.length; i++) {
        (function (btn) {
          btn.onclick = function () {
            activeGroup = btn.getAttribute('data-mpk-group') || 'all';
            render();
          };
        })(tabBtns[i]);
      }
    }

    function apply(res) {
      if (res && res.data && Array.isArray(res.data.works) && res.data.works.length) {
        allWorks = res.data.works;
        section.setAttribute('data-mpk-source', res.source);
        render();
      }
    }

    apply({ data: getBundledFallback('works'), source: 'fallback' });
    loadWorks(apply).then(function (res) {
      if (res && res.source !== 'fallback') apply(res);
    });

    return section;
  }

  // ── Dual QR Master-First + Resilient Fallback + Lightbox ──────────────────
  var lightboxEl = null;
  function openQrLightbox(src, title, desc) {
    if (!lightboxEl) {
      lightboxEl = document.createElement('div');
      lightboxEl.className = 'mpk-lightbox';
      lightboxEl.setAttribute('role', 'dialog');
      lightboxEl.setAttribute('aria-modal', 'true');
      lightboxEl.hidden = true;
      lightboxEl.addEventListener('click', function (e) {
        if (e.target === lightboxEl) lightboxEl.hidden = true;
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && lightboxEl && !lightboxEl.hidden) lightboxEl.hidden = true;
      });
      document.body.appendChild(lightboxEl);
    }
    lightboxEl.innerHTML =
      '<div class="mpk-lightbox-dialog">' +
        '<h4>' + esc(title) + '</h4>' +
        '<img src="' + esc(src) + '" alt="' + esc(title) + '">' +
        (desc ? '<p>' + esc(desc) + '</p>' : '') +
        '<button type="button" class="mpk-lightbox-close">关闭</button>' +
      '</div>';
    lightboxEl.querySelector('.mpk-lightbox-close').onclick = function () { lightboxEl.hidden = true; };
    lightboxEl.hidden = false;
  }

  function bindResilientQr(imgEl, kind, localFallbackUrl) {
    if (!imgEl) return;
    var assets = (getBundledFallback('sponsors') || {}).communityAssets || EMERGENCY_FALLBACK.sponsors.communityAssets;
    var chain = kind === 'wechat'
      ? [
          { src: assets.wechatGroupQrUrl || (MASTER_ORIGIN + '/api/assets/wechat-group-qr'), label: 'master-api' },
          { src: assets.wechatGroupQrFallbackUrl || (MASTER_ORIGIN + '/images/wechat-group-qr.webp'), label: 'master-static' },
        ]
      : [
          { src: assets.knowledgePlanetQrUrl || (MASTER_ORIGIN + '/api/assets/knowledge-planet-qr'), label: 'master-api' },
          { src: assets.knowledgePlanetQrFallbackUrl || (MASTER_ORIGIN + '/images/knowledge-planet-poster.webp'), label: 'master-static' },
        ];

    if (localFallbackUrl) {
      chain.push({ src: localFallbackUrl, label: 'local-fallback' });
    }

    var stepIdx = 0;
    function tryNext() {
      stepIdx++;
      if (stepIdx < chain.length) {
        imgEl.setAttribute('data-mpk-qr-source', chain[stepIdx].label);
        imgEl.src = chain[stepIdx].src;
      }
    }

    imgEl.onerror = tryNext;
    imgEl.onload = function () {
      if (imgEl.naturalWidth === 0) tryNext();
    };
    imgEl.setAttribute('data-mpk-qr-kind', kind);
    imgEl.setAttribute('data-mpk-qr-source', chain[0].label);
    imgEl.src = chain[0].src;
  }

  function mountCommunityQr(targetEl, opts) {
    opts = opts || {};
    var target = typeof targetEl === 'string' ? document.querySelector(targetEl) : targetEl;
    if (!target) return null;
    var lang = detectLang(opts.lang);
    var isEn = lang === 'en';
    var wrap = document.createElement('div');
    wrap.className = 'mpk-qr-strip';
    wrap.setAttribute('data-mpk-qr-strip', '1');
    wrap.innerHTML =
      '<div class="mpk-qr-card">' +
        '<div class="mpk-qr-thumb" data-mpk-zoom="wechat"><img alt="' + (isEn ? 'WeChat Group QR' : '微信交流群二维码') + '" loading="lazy" decoding="async"></div>' +
        '<div class="mpk-qr-meta">' +
          '<h4>' + (isEn ? 'WeChat Group' : '微信技术交流群') + '</h4>' +
          '<p>' + (isEn ? 'Synced from master site with local backup. Click to zoom.' : '二维码与主站同步更新，内置本地容错备份；点击可放大扫码。') + '</p>' +
          '<a href="' + MASTER_ORIGIN + '/#content-system" target="_blank" rel="noopener noreferrer">' + (isEn ? 'Community Hub &#8599;' : '主站社区中心 &#8599;') + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="mpk-qr-card">' +
        '<div class="mpk-qr-thumb" data-mpk-zoom="zsxq"><img alt="' + (isEn ? 'Knowledge Planet QR' : '知识星球二维码') + '" loading="lazy" decoding="async"></div>' +
        '<div class="mpk-qr-meta">' +
          '<h4>' + (isEn ? 'Knowledge Planet' : '知识星球 · 枫琳 Agent 社群') + '</h4>' +
          '<p>' + (isEn ? 'Deep architecture breakdowns, exclusive templates & direct Q&A.' : '全栈工程复盘、独家模板套件与作者直接答疑，点击放大扫码。') + '</p>' +
          '<a href="https://t.zsxq.com/6T5Eq" target="_blank" rel="noopener noreferrer">' + (isEn ? 'Open Planet &#8599;' : '前往知识星球 &#8599;') + '</a>' +
        '</div>' +
      '</div>';

    target.appendChild(wrap);
    var wxImg = wrap.querySelector('[data-mpk-zoom="wechat"] img');
    var zsxqImg = wrap.querySelector('[data-mpk-zoom="zsxq"] img');
    bindResilientQr(wxImg, 'wechat', opts.localWechatQr || './assets/wechat-group-qr.webp');
    bindResilientQr(zsxqImg, 'zsxq', opts.localZsxqQr || './assets/knowledge-planet-poster.webp');

    wrap.querySelector('[data-mpk-zoom="wechat"]').onclick = function () {
      openQrLightbox(wxImg.currentSrc || wxImg.src, isEn ? 'WeChat Technical Group' : '微信技术交流群', isEn ? 'Scan with WeChat to join' : '微信扫一扫加入交流群');
    };
    wrap.querySelector('[data-mpk-zoom="zsxq"]').onclick = function () {
      openQrLightbox(zsxqImg.currentSrc || zsxqImg.src, isEn ? 'Knowledge Planet Community' : '知识星球 · 枫琳 Agent 社群', isEn ? 'Scan with WeChat to join' : '微信扫一扫加入知识星球');
    };
    return wrap;
  }

  function enhanceExistingQrImages(opts) {
    opts = opts || {};
    var wxNodes = document.querySelectorAll('[data-mpk-qr="wechat"]');
    for (var i = 0; i < wxNodes.length; i++) {
      var el = wxNodes[i];
      bindResilientQr(el, 'wechat', el.getAttribute('data-mpk-fallback') || opts.localWechatQr);
    }
    var zsNodes = document.querySelectorAll('[data-mpk-qr="zsxq"]');
    for (var j = 0; j < zsNodes.length; j++) {
      var z = zsNodes[j];
      bindResilientQr(z, 'zsxq', z.getAttribute('data-mpk-fallback') || opts.localZsxqQr);
    }
  }

  function init(config) {
    config = config || {};
    var run = function () {
      var api = {};
      if (config.enableRail !== false) {
        api.rail = mountPartnerRail(config);
      }
      if (config.enableNotice) {
        api.notice = mountNoticeBar(config);
      }
      if (config.enableWorks !== false) {
        api.works = mountWorksMatrix(config);
      }
      if (config.qrTarget) {
        api.qr = mountCommunityQr(config.qrTarget, config);
      }
      enhanceExistingQrImages(config);
      global.__MAPLE_PORTAL_INSTANCE__ = api;
      if (typeof MutationObserver !== 'undefined' && !global.__MPK_LANG_OBSERVER__) {
        var lastLang = detectLang(config.lang);
        var mpkLangObserver = new MutationObserver(function () {
          var nextLang = detectLang(config.lang);
          if (nextLang !== lastLang) {
            lastLang = nextLang;
            if (api.rail && api.rail.rebuild) api.rail.rebuild();
            if (api.notice && api.notice._mpkRender) api.notice._mpkRender();
            if (api.works && api.works._mpkRender) api.works._mpkRender();
          }
        });
        mpkLangObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
        global.__MPK_LANG_OBSERVER__ = mpkLangObserver;
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', run);
    } else {
      run();
    }
  }

  var MaplePortalKit = {
    version: '1.0.0',
    SCHEMA_VERSION: SCHEMA_VERSION,
    RAIL_INTERVAL_MS: RAIL_INTERVAL_MS,
    MASTER_ORIGIN: MASTER_ORIGIN,
    loadSponsors: loadSponsors,
    loadWorks: loadWorks,
    loadAnnouncements: loadAnnouncements,
    buildSubsiteRailSlides: buildSubsiteRailSlides,
    mountPartnerRail: mountPartnerRail,
    mountNoticeBar: mountNoticeBar,
    mountWorksMatrix: mountWorksMatrix,
    bindResilientQr: bindResilientQr,
    mountCommunityQr: mountCommunityQr,
    enhanceExistingQrImages: enhanceExistingQrImages,
    openQrLightbox: openQrLightbox,
    init: init,
  };

  global.MaplePortalKit = MaplePortalKit;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MaplePortalKit;
  }
})(typeof window !== 'undefined' ? window : globalThis);
