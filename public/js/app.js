/* Auto Cuan App Shell Controller
   Connects cleanly to real production endpoints:
   - POST /api/reset-password ({ action: 'session-status' | 'account-profile' })
   - POST /api/login-user ({ action: 'logout', deviceId })
   - GET /api/health, GET /api/market/eod-status, GET /api/landing-snapshot
   - GET /cache/ctrlk-search-index.json & GET /api/sector-hot?action=stocks-search
   Provides role-gated navigation, Ctrl+K command palette with focus-trap,
   Floating UI Pasar BEI popover, and transitional handoff links to active operational routes. */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const MENU_META = [
    { id: 'dashboard', title: 'Dashboard', group: 'Utama', legacyHref: '/dashboard', readyInShell: true },
    { id: 'screener', title: 'Screener', group: 'Utama', legacyHref: '/screener', readyInShell: true },
    { id: 'sektor-hot', title: 'Sektor Hot', group: 'Pasar & Riset', legacyHref: '/sektor-hot', readyInShell: true },
    { id: 'catatan-admin', title: 'Catatan Admin', group: 'Pasar & Riset', legacyHref: '/catatan-admin', readyInShell: true },
    { id: 'analisis-saham', title: 'Analisis Saham', group: 'Pasar & Riset', legacyHref: '/analisis-saham', readyInShell: true },
    { id: 'bandarmologi', title: 'Bandarmologi', group: 'Pasar & Riset', legacyHref: '/bandarmologi', readyInShell: true },
    { id: 'sinyal-intelijen', title: 'Sinyal Intelijen', group: 'Pasar & Riset', legacyHref: '/broksum?tab=intel', readyInShell: true },
    { id: 'broker-hunter', title: 'Broker Hunter', group: 'Pasar & Riset', legacyHref: '/analisis-saham?tab=broker-hunter', readyInShell: true },
    { id: 'insider', title: 'Insider', group: 'Pasar & Riset', legacyHref: '/struktur-pasar', readyInShell: true },
    { id: 'ranking', title: 'Ranking', group: 'Pasar & Riset', legacyHref: '/ranking', readyInShell: true },
    { id: 'financial', title: 'Financial', group: 'Pasar & Riset', legacyHref: '/financial', readyInShell: true },
    { id: 'struktur-pasar', title: 'Struktur Pasar', group: 'Pasar & Riset', legacyHref: '/struktur-pasar', readyInShell: true },
    { id: 'watchlist', title: 'Watchlist', group: 'Pantau', legacyHref: '/watchlist', readyInShell: true },
    { id: 'portfolio', title: 'Portfolio', group: 'Pantau', legacyHref: '/portofolio', readyInShell: true },
    { id: 'track-record', title: 'Track Record', group: 'Pantau', legacyHref: '/track-record', readyInShell: true },
    { id: 'kelola-keuangan', title: 'Kelola Keuangan', group: 'Pantau', legacyHref: '/kelola-keuangan', readyInShell: true },
    { id: 'pusat-akun', title: 'Pusat Akun', group: 'Akun & Dukungan', legacyHref: '/dashboard', readyInShell: true },
    { id: 'langganan', title: 'Langganan VIP', group: 'Akun & Dukungan', legacyHref: '/dashboard', readyInShell: true },
    { id: 'bantuan', title: 'Pusat Bantuan', group: 'Akun & Dukungan', legacyHref: '/bantuan-publik', readyInShell: true },
    { id: 'pattern-radar', title: 'Pattern Radar', group: 'Administrasi', adminOnly: true, legacyHref: '/pattern-radar', readyInShell: true },
    { id: 'admin-console', title: 'Konsol Admin', group: 'Administrasi', adminOnly: true, legacyHref: '/admin-console', readyInShell: true }
  ];

  const state = {
    authenticated: false,
    user: null,
    profile: null,
    role: 'GUEST',
    isAdmin: false,
    route: 'dashboard',
    ticker: 'BBCA',
    supportView: 'chat-admin',
    lastRouteForBug: null,
    landingSnap: null,
    eodStatus: null,
    health: null,
    ctrlkIndex: []
  };

  function isEditableElement(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtRp(v) {
    if (v == null || v === '' || !Number.isFinite(Number(v))) return '-';
    return 'Rp ' + nfInt.format(Math.round(Number(v)));
  }

  function fmtDateId(iso) {
    if (!iso || typeof iso !== 'string') return '-';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    const p = iso.slice(0, 10).split('-');
    if (p.length !== 3) return iso;
    const m = parseInt(p[1], 10) - 1;
    return parseInt(p[2], 10) + ' ' + (months[m] || p[1]) + ' ' + p[0];
  }

  async function fetchJsonWithTimeout(url, options, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const extSignal = options && options.signal;
    if (extSignal) {
      if (extSignal.aborted) ctrl.abort();
      else extSignal.addEventListener('abort', () => ctrl.abort(), { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, Object.assign({ credentials: 'same-origin' }, options || {}, { signal: ctrl.signal }));
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  const PATH_ROUTE_MAP = {
    '/app': 'dashboard',
    '/app.html': 'dashboard',
    '/dashboard': 'dashboard',
    '/screener': 'screener',
    '/custom-screener': 'screener',
    '/chart': 'analisis-saham',
    '/analisis': 'analisis-saham',
    '/analisis-saham': 'analisis-saham',
    '/analisis-saham.html': 'analisis-saham',
    '/broksum': 'bandarmologi',
    '/broker-summary': 'bandarmologi',
    '/bandarmologi': 'bandarmologi',
    '/sinyal-intelijen': 'sinyal-intelijen',
    '/broker-hunter': 'broker-hunter',
    '/insider': 'insider',
    '/sektor': 'sektor-hot',
    '/sektor-hot': 'sektor-hot',
    '/catatan': 'catatan-admin',
    '/catatan-admin': 'catatan-admin',
    '/ranking': 'ranking',
    '/financial': 'financial',
    '/struktur-pasar': 'struktur-pasar',
    '/market-structure': 'struktur-pasar',
    '/watchlist': 'watchlist',
    '/portfolio': 'portfolio',
    '/portofolio': 'portfolio',
    '/portfolio-command-center': 'portfolio',
    '/portfolio-planner': 'portfolio',
    '/trackrecord': 'track-record',
    '/track-record': 'track-record',
    '/kelola-keuangan': 'kelola-keuangan',
    '/money-management': 'kelola-keuangan',
    '/pusat-akun': 'pusat-akun',
    '/langganan': 'langganan',
    '/bantuan': 'bantuan',
    '/pattern': 'pattern-radar',
    '/pattern-radar': 'pattern-radar',
    '/review': 'dashboard',
    '/admin': 'admin-console',
    '/admin.html': 'admin-console',
    '/admin-console': 'admin-console',
    '/admin-console.html': 'admin-console'
  };

  function normalizeAppTicker(nextTk, fallback = 'BBCA') {
    if (nextTk == null || String(nextTk).trim() === '') return fallback;
    const raw = String(nextTk).trim().toUpperCase().replace(/\.JK$/i, '');
    if (/^(\^?JKSE|JCI|COMPOSITE|\^?IHSG|IDX:?COMPOSITE)$/.test(raw)) return 'IHSG';
    const clean = raw.replace(/[^A-Z0-9^]/g, '');
    return clean || fallback;
  }

  function parseRouteFromLocation() {
    const qs = new URLSearchParams(window.location.search || '');
    const rawHashFull = (window.location.hash || '').replace(/^#/, '').trim();
    const [rawHashPath, rawHashQs] = rawHashFull.split('?');
    const hashQs = rawHashQs ? new URLSearchParams(rawHashQs) : null;
    const qTicker = (hashQs && hashQs.get('ticker')) || qs.get('ticker');
    if (qTicker) setTicker(qTicker);
    const qTf = (hashQs && hashQs.get('tf')) || qs.get('tf');
    if (qTf && ['5m', '15m', '30m', '1H', '1D', '1W'].includes(qTf)) state.initialTf = qTf;
    const rawHash = (rawHashPath || '').trim();
    if (rawHash === 'custom-screener') {
      state.routeOpts = { tab: 'custom' };
      return 'screener';
    }
    const aliasedHash = PATH_ROUTE_MAP['/' + rawHash];
    if (aliasedHash) return aliasedHash;
    if (rawHash && MENU_META.some((m) => m.id === rawHash)) return rawHash;

    const pn = String(window.location.pathname || '/app').replace(/\/+$/, '') || '/app';
    const qTab = (qs.get('tab') || '').toLowerCase();
    if (pn === '/custom-screener' || qTab === 'custom') {
      state.routeOpts = { tab: 'custom' };
      return 'screener';
    }
    if (qTab === 'broker-hunter') return 'broker-hunter';
    if (qTab === 'intel') return 'sinyal-intelijen';
    if (qTab === 'bandarmologi') return 'bandarmologi';
    if (qTab === 'market-structure' || qTab === 'struktur-pasar') return 'struktur-pasar';
    return PATH_ROUTE_MAP[pn] || 'dashboard';
  }

  const shellEl = document.getElementById('acShell');
  const viewEl = document.getElementById('workspaceView');
  const htmlEl = document.documentElement;
  const themeBtn = document.getElementById('appThemeBtn');
  const userBadgeEl = document.getElementById('sessionUserBadge');
  const logoutBtn = document.getElementById('logoutBtn');

  function applyTheme(t) {
    const mode = t === 'dark' ? 'dark' : 'light';
    htmlEl.setAttribute('data-theme', mode);
    try { localStorage.setItem('ac_theme', mode); } catch (_) {}
    if (themeBtn && root.ACIcons) {
      themeBtn.innerHTML = root.ACIcons.svg(mode === 'dark' ? 'sun' : 'moon', { size: 16 });
      themeBtn.setAttribute('aria-label', mode === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
    }
  }
  try { applyTheme(localStorage.getItem('ac_theme') || 'light'); } catch (_) { applyTheme('light'); }
  themeBtn?.addEventListener('click', () => applyTheme(htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));

  function syncRoleVisibility() {
    const isAdmin = state.authenticated && state.isAdmin;
    document.querySelectorAll('.ac-admin-only').forEach((el) => {
      el.hidden = !isAdmin;
    });
    if (userBadgeEl) {
      const uname = (state.user && (state.user.username || (state.user.user && state.user.user.username) || state.profile?.username || state.user.name)) || (state.isAdmin ? 'Admin' : 'Anggota');
      userBadgeEl.textContent = state.authenticated && state.user
        ? uname + ' · ' + state.role
        : 'Belum Masuk';
    }
    if (logoutBtn) logoutBtn.hidden = !state.authenticated;
  }

  logoutBtn?.addEventListener('click', async () => {
    let deviceId = '';
    try { deviceId = localStorage.getItem('autocuan_device_id') || ''; } catch (_) {}
    try {
      await fetchJsonWithTimeout('/api/login-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout', deviceId })
      });
    } catch (_) {}
    ['autocuan_user', 'autocuan_user_id', 'autocuan_logged_in', 'autocuan_is_admin', 'autocuan_is_review', 'autocuan_login_time'].forEach((k) => {
      try { localStorage.removeItem(k); } catch (_) {}
    });
    try { root.ACChartWorkstation?.clearCache?.(); } catch (_) {}
    window.location.href = '/masuk';
  });

  const railPinBtn = document.getElementById('railPinBtn');
  function applyCollapsed(collapsed) {
    if (!shellEl) return;
    shellEl.classList.toggle('is-collapsed', collapsed);
    if (railPinBtn) railPinBtn.setAttribute('aria-pressed', collapsed ? 'false' : 'true');
  }
  try { applyCollapsed(localStorage.getItem('ac_rail_collapsed') === '1'); } catch (_) { applyCollapsed(false); }
  railPinBtn?.addEventListener('click', () => {
    const next = !shellEl.classList.contains('is-collapsed');
    applyCollapsed(next);
    try {
      localStorage.setItem('ac_rail_collapsed', next ? '1' : '0');
      localStorage.setItem('ac_rail_user_explicit', '1');
    } catch (_) {}
  });

  if (root.ACIcons) root.ACIcons.hydrate(document);
  root.ACMotion?.bindPauseButton?.(document.getElementById('appMotionToggle'));

  function navigate(routeId, opts) {
    const o = opts || {};
    const prevRoute = state.route;
    const rawRoute = String(routeId || 'dashboard').replace(/^#/, '').trim();
    const mapped = PATH_ROUTE_MAP['/' + rawRoute];
    const nextRoute = mapped || (rawRoute === 'custom-screener' ? 'screener' : rawRoute) || 'dashboard';
    if (rawRoute === 'custom-screener') o.tab = 'custom';
    if (o.ticker) setTicker(o.ticker);
    if (nextRoute === 'bantuan') {
      if (o.sourceRoute) state.lastRouteForBug = o.sourceRoute;
      else if (prevRoute && prevRoute !== 'bantuan') state.lastRouteForBug = prevRoute;
    }
    state.route = nextRoute;
    state.routeOpts = o;
    if (o.view) state.supportView = o.view;
    const nextHash = '#' + state.route;
    try {
      const nextUrl = new URL(window.location.href);
      if (nextRoute === 'analisis-saham') nextUrl.searchParams.set('ticker', state.ticker);
      nextUrl.hash = nextHash;
      const targetStr = nextUrl.pathname + nextUrl.search + nextUrl.hash;
      const curStr = window.location.pathname + window.location.search + window.location.hash;
      if (curStr !== targetStr) {
        window.history.pushState(null, '', targetStr);
      }
    } catch (_) {
      if (window.location.hash !== nextHash) window.history.pushState(null, '', nextHash);
    }
    syncNavActive();
    closeMobileDrawer();
    return renderCurrentRoute();
  }

  function syncNavActive() {
    document.querySelectorAll('[data-route]').forEach((btn) => {
      const targetRoute = btn.getAttribute('data-route');
      const isMobPantau = btn.classList.contains('ac-mob-btn') && targetRoute === 'watchlist' && ['portfolio', 'track-record', 'kelola-keuangan'].includes(state.route);
      const active = targetRoute === state.route || isMobPantau;
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  window.addEventListener('hashchange', () => {
    const prevRoute = state.route;
    const nextRoute = parseRouteFromLocation();
    if (nextRoute === 'bantuan' && prevRoute && prevRoute !== 'bantuan') state.lastRouteForBug = prevRoute;
    state.route = nextRoute;
    syncNavActive();
    renderCurrentRoute();
  });
  window.addEventListener('popstate', () => {
    const prevRoute = state.route;
    const nextRoute = parseRouteFromLocation();
    if (nextRoute === 'bantuan' && prevRoute && prevRoute !== 'bantuan') state.lastRouteForBug = prevRoute;
    state.route = nextRoute;
    syncNavActive();
    renderCurrentRoute();
  });

  document.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-route')));
  });

  document.getElementById('quickSupportBtn')?.addEventListener('click', () => {
    navigate('bantuan', { sourceRoute: state.route !== 'bantuan' ? state.route : state.lastRouteForBug });
  });

  const mobMoreBtn = document.getElementById('mobMoreBtn');
  const mobDrawer = document.getElementById('mobMoreDrawer');
  function closeMobileDrawer() {
    if (mobDrawer) mobDrawer.hidden = true;
    if (mobMoreBtn) mobMoreBtn.setAttribute('aria-expanded', 'false');
  }
  mobMoreBtn?.addEventListener('click', () => {
    if (!mobDrawer) return;
    const willOpen = mobDrawer.hidden;
    if (willOpen) {
      const items = MENU_META.filter((m) => !m.adminOnly || (state.authenticated && state.isAdmin));
      mobDrawer.innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;"><strong>Semua Halaman Workspace</strong><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="mobDrawerClose">Tutup</button></div>' +
        '<div style="display:grid; grid-template-columns:1fr; gap:6px;">' +
        items.map((m) => '<button type="button" class="ac-btn ac-btn-ghost" data-mob-nav="' + m.id + '" style="justify-content:flex-start;">' + escapeHtml(m.title) + '</button>').join('') +
        '</div>';
      mobDrawer.querySelector('#mobDrawerClose')?.addEventListener('click', closeMobileDrawer);
      mobDrawer.querySelectorAll('[data-mob-nav]').forEach((b) => {
        b.addEventListener('click', () => navigate(b.getAttribute('data-mob-nav')));
      });
    }
    mobDrawer.hidden = !willOpen;
    mobMoreBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });

  // Pasar BEI Floating UI Popover
  const telBtn = document.getElementById('telemetryBtn');
  const telPop = document.getElementById('telemetryPopover');
  const telBody = document.getElementById('telemetryBody');
  function renderTelemetryBody() {
    if (!telBody) return;
    const eodDate = state.eodStatus && state.eodStatus.data_as_of ? fmtDateId(state.eodStatus.data_as_of) : '-';
    const snapDate = state.landingSnap && state.landingSnap.trade_date ? fmtDateId(state.landingSnap.trade_date) : '-';
    const svcStatus = state.health ? (state.health.status || (state.health.ok ? 'NORMAL' : 'DEGRADED')) : 'Memeriksa';
    const p95 = state.health && state.health.api_p95_ms != null ? (Math.round(Number(state.health.api_p95_ms) * 10) / 10 + ' ms') : '-';
    telBody.innerHTML =
      '<div>Basis Harga Utama: <strong>Penutupan EOD BEI</strong></div>' +
      '<div>Candle Harian DB: <strong>' + escapeHtml(eodDate) + '</strong></div>' +
      '<div>Snapshot Screener 3H: <strong>' + escapeHtml(snapDate) + '</strong></div>' +
      '<div>Status Server: <strong>' + escapeHtml(svcStatus) + '</strong> (P95 API: ' + escapeHtml(p95) + ')</div>' +
      '<div>Grafik Intraday MTF Chart: Uji coba terbatas (Yahoo Chart v8); distribusi publik berbayar menunggu izin lisensi resmi.</div>';
  }
  function toggleTelemetry(force) {
    if (!telPop || !telBtn) return;
    const open = force != null ? force : telPop.hidden;
    telPop.hidden = !open;
    telBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      renderTelemetryBody();
      if (root.FloatingUIDOM) {
        root.FloatingUIDOM.computePosition(telBtn, telPop, {
          placement: 'bottom-end',
          middleware: [root.FloatingUIDOM.offset(6), root.FloatingUIDOM.flip(), root.FloatingUIDOM.shift({ padding: 8 })]
        }).then(({ x, y }) => {
          telPop.style.left = x + 'px';
          telPop.style.top = y + 'px';
        });
      }
    }
  }
  telBtn?.addEventListener('click', () => toggleTelemetry());
  document.getElementById('telemetryCloseBtn')?.addEventListener('click', () => toggleTelemetry(false));

  // Ctrl+K Command Palette
  const cmdBackdrop = document.getElementById('cmdBackdrop');
  const cmdInput = document.getElementById('cmdSearchInput');
  const cmdResults = document.getElementById('cmdResultsHost');
  let cmdTrap = null;
  let cmdSearchTimer = null;
  let cmdSearchGen = 0;
  let cmdAbortCtrl = null;
  let cmdActiveIdx = 0;
  let cmdLastTriggerEl = null;

  if (cmdResults) cmdResults.setAttribute('role', 'listbox');
  if (cmdInput) {
    cmdInput.setAttribute('aria-autocomplete', 'list');
    cmdInput.setAttribute('aria-controls', 'cmdResultsHost');
  }

  function scoreTickerMatch(row, q) {
    const tk = String(row.ticker || row.code || '').toLowerCase();
    const nm = String(row.name || row.emiten || '').toLowerCase();
    if (!q) return 5;
    if (tk === 'ihsg' && /^(\^?jkse|jkse|jci|composite|\^?ihsg)$/.test(q)) return 0;
    if (tk === q) return 0;
    if (tk.startsWith(q)) return 1;
    if (tk.includes(q)) return 2;
    if (nm.startsWith(q)) return 3;
    if (nm.includes(q)) return 4;
    return 99;
  }

  function syncCmdActiveVisual() {
    if (!cmdResults) return;
    const opts = Array.from(cmdResults.querySelectorAll('.ac-cmd-result'));
    if (!opts.length) {
      cmdActiveIdx = 0;
      cmdInput?.removeAttribute('aria-activedescendant');
      return;
    }
    if (cmdActiveIdx < 0) cmdActiveIdx = opts.length - 1;
    if (cmdActiveIdx >= opts.length) cmdActiveIdx = 0;
    opts.forEach((btn, idx) => {
      const isAct = idx === cmdActiveIdx;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      if (isAct) {
        if (btn.id) cmdInput?.setAttribute('aria-activedescendant', btn.id);
        try { btn.scrollIntoView({ block: 'nearest' }); } catch (_) {}
      }
    });
  }

  function executeCmdElement(btn) {
    if (!btn) return false;
    const route = btn.getAttribute('data-cmd-route');
    const tk = btn.getAttribute('data-cmd-ticker');
    if (route) {
      closeCmd();
      navigate(route);
      return true;
    }
    if (tk) {
      setTicker(tk);
      closeCmd();
      navigate('analisis-saham');
      return true;
    }
    return false;
  }

  function renderCmdResults(query, remoteRows, preserveIdx) {
    if (!cmdResults) return;
    const q = String(query || '').trim().toLowerCase();
    const visibleMenus = MENU_META.filter((m) => (!m.adminOnly || state.isAdmin) && (!q || m.title.toLowerCase().includes(q)));

    // Deduplicate local index + remote rows preserving richest metadata
    const mergedMap = new Map();
    const pushRows = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const r of arr) {
        const key = String(r && (r.ticker || r.code) || '').toUpperCase();
        if (!key) continue;
        if (!mergedMap.has(key)) mergedMap.set(key, r);
      }
    };
    pushRows(remoteRows);
    pushRows(state.ctrlkIndex);
    if (!mergedMap.has('IHSG')) {
      mergedMap.set('IHSG', { ticker: 'IHSG', name: 'Indeks Harga Saham Gabungan (^JKSE)', sector: 'Indeks BEI', board: 'INDEX' });
    }

    const rankedTickers = Array.from(mergedMap.values())
      .map((r) => ({ r, score: scoreTickerMatch(r, q) }))
      .filter((x) => !q || x.score < 99)
      .sort((a, b) => a.score - b.score || String(a.r.ticker || '').localeCompare(String(b.r.ticker || '')))
      .slice(0, q ? 8 : 6)
      .map((x) => x.r);

    const isExactIhsgQ = /^(\^?jkse|jkse|jci|composite|\^?ihsg)$/.test(q);
    const exactTickers = q
      ? rankedTickers.filter((r) => {
          const tLow = String(r.ticker || r.code || '').toLowerCase();
          return tLow === q || (tLow === 'ihsg' && isExactIhsgQ);
        })
      : [];
    const exactSet = new Set(exactTickers.map((r) => String(r.ticker || r.code || '').toUpperCase()));
    const otherTickers = q ? rankedTickers.filter((r) => !exactSet.has(String(r.ticker || r.code || '').toUpperCase())) : rankedTickers;

    const menuItems = visibleMenus.slice(0, 6).map((m) => ({
      kind: 'route',
      route: m.id,
      html: '<span>' + escapeHtml(m.title) + '</span><span class="ac-pill ac-pill-neutral">Halaman</span>'
    }));
    const toTickerItem = (r) => {
      const tk = r.ticker || r.code || '-';
      const nm = r.name || r.emiten || '';
      const px = r.close != null ? r.close : r.last_price;
      return {
        kind: 'ticker',
        ticker: tk,
        html: '<span><strong>' + escapeHtml(tk) + '</strong>' + (nm ? ' · ' + escapeHtml(nm) : '') + '</span><span class="ac-num">' + fmtRp(px) + '</span>'
      };
    };

    const orderedItems = exactTickers.length
      ? [...exactTickers.map(toTickerItem), ...otherTickers.map(toTickerItem), ...menuItems]
      : [...menuItems, ...otherTickers.map(toTickerItem)];

    if (!orderedItems.length) {
      cmdActiveIdx = 0;
      cmdResults.innerHTML = '<div style="padding:10px; color:var(--ac-ink-3);">Tidak ada hasil yang cocok.</div>';
      cmdInput?.removeAttribute('aria-activedescendant');
      return;
    }

    if (!preserveIdx || cmdActiveIdx >= orderedItems.length) cmdActiveIdx = 0;

    const listHtml = orderedItems.map((it, idx) => {
      const attr = it.kind === 'route'
        ? 'data-cmd-route="' + escapeHtml(it.route) + '"'
        : 'data-cmd-ticker="' + escapeHtml(it.ticker) + '"';
      const activeCls = idx === cmdActiveIdx ? ' is-active' : '';
      return '<button type="button" id="cmdOpt-' + idx + '" role="option" aria-selected="' + (idx === cmdActiveIdx ? 'true' : 'false') + '" class="ac-cmd-result' + activeCls + '" ' + attr + '>' + it.html + '</button>';
    }).join('');

    const hintHtml = '<div class="ac-cmd-hint"><span>Navigasi: ↑ / ↓</span><span>Buka: Enter</span><span>Tutup: Esc</span></div>';
    cmdResults.innerHTML = listHtml + hintHtml;

    cmdResults.querySelectorAll('.ac-cmd-result').forEach((b, idx) => {
      b.addEventListener('mouseenter', () => {
        cmdActiveIdx = idx;
        syncCmdActiveVisual();
      });
      b.addEventListener('click', () => executeCmdElement(b));
    });
    syncCmdActiveVisual();
  }

  function openCmd() {
    if (!cmdBackdrop) return;
    if (document.activeElement && !cmdBackdrop.contains(document.activeElement)) {
      cmdLastTriggerEl = document.activeElement;
    }
    cmdBackdrop.hidden = false;
    cmdActiveIdx = 0;
    renderCmdResults(cmdInput ? cmdInput.value : '');
    if (root.focusTrap && !cmdTrap) {
      cmdTrap = root.focusTrap.createFocusTrap(cmdBackdrop, { allowOutsideClick: true, onDeactivate: closeCmd });
    }
    try { cmdTrap && cmdTrap.activate(); } catch (_) {}
    setTimeout(() => {
      if (cmdInput) {
        cmdInput.focus();
        try { cmdInput.select(); } catch (_) {}
      }
    }, 10);
  }
  function closeCmd() {
    if (!cmdBackdrop || cmdBackdrop.hidden) return;
    if (cmdSearchTimer) { clearTimeout(cmdSearchTimer); cmdSearchTimer = null; }
    if (cmdAbortCtrl) { try { cmdAbortCtrl.abort(); } catch (_) {} cmdAbortCtrl = null; }
    cmdSearchGen += 1;
    cmdBackdrop.hidden = true;
    try { cmdTrap && cmdTrap.deactivate(); } catch (_) {}
    const returnEl = (cmdLastTriggerEl && document.contains(cmdLastTriggerEl))
      ? cmdLastTriggerEl
      : document.getElementById('cmdOpenBtn');
    cmdLastTriggerEl = null;
    if (returnEl && typeof returnEl.focus === 'function') {
      requestAnimationFrame(() => { try { returnEl.focus(); } catch (_) {} });
    }
  }

  document.getElementById('cmdOpenBtn')?.addEventListener('click', openCmd);
  document.getElementById('cmdCloseBtn')?.addEventListener('click', closeCmd);
  cmdInput?.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const opts = cmdResults ? Array.from(cmdResults.querySelectorAll('.ac-cmd-result')) : [];
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (opts.length) {
        cmdActiveIdx = (cmdActiveIdx + 1) % opts.length;
        syncCmdActiveVisual();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (opts.length) {
        cmdActiveIdx = (cmdActiveIdx - 1 + opts.length) % opts.length;
        syncCmdActiveVisual();
      }
    } else if (e.key === 'Home') {
      if (opts.length) {
        e.preventDefault();
        cmdActiveIdx = 0;
        syncCmdActiveVisual();
      }
    } else if (e.key === 'End') {
      if (opts.length) {
        e.preventDefault();
        cmdActiveIdx = opts.length - 1;
        syncCmdActiveVisual();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = opts[cmdActiveIdx] || opts[0];
      if (target) {
        executeCmdElement(target);
      } else {
        const raw = String(cmdInput.value || '').trim().toUpperCase().replace(/[^A-Z0-9^]/g, '');
        if (/^[A-Z^][A-Z0-9^]{2,5}$/.test(raw)) {
          setTicker(raw);
          closeCmd();
          navigate('analisis-saham');
        }
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeCmd();
    }
  });
  cmdInput?.addEventListener('input', () => {
    const q = cmdInput.value.trim();
    cmdActiveIdx = 0;
    renderCmdResults(q);
    if (cmdSearchTimer) clearTimeout(cmdSearchTimer);
    if (cmdAbortCtrl) { try { cmdAbortCtrl.abort(); } catch (_) {} cmdAbortCtrl = null; }
    const myGen = ++cmdSearchGen;
    if (q.length >= 2) {
      cmdSearchTimer = setTimeout(async () => {
        if (myGen !== cmdSearchGen) return;
        cmdAbortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        try {
          const r = await fetchJsonWithTimeout('/api/sector-hot?action=stocks-search&limit=8&q=' + encodeURIComponent(q), cmdAbortCtrl ? { signal: cmdAbortCtrl.signal } : null, 4000);
          if (myGen !== cmdSearchGen || !cmdBackdrop || cmdBackdrop.hidden) return;
          if (r.ok && r.data && Array.isArray(r.data.results)) {
            renderCmdResults(cmdInput.value, r.data.results, true);
          }
        } catch (_) {}
      }, 150);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      if (isEditableElement(document.activeElement)) return;
      e.preventDefault();
      if (cmdBackdrop.hidden) openCmd(); else closeCmd();
      return;
    }
    if (e.key === 'Escape') {
      closeCmd();
      closeEduModal();
      toggleTelemetry(false);
      document.querySelectorAll('.ac-modal-backdrop:not([hidden])').forEach((bd) => {
        const cancelBtn = bd.querySelector('#admConfCancel, [data-modal-close], .ac-btn-ghost');
        if (cancelBtn && typeof cancelBtn.click === 'function') cancelBtn.click();
        else bd.hidden = true;
      });
      return;
    }
    const activeTab = e.target && e.target.closest ? e.target.closest('[role="tablist"] [role="tab"]') : null;
    if (activeTab && !isEditableElement(e.target)) {
      const list = activeTab.closest('[role="tablist"]');
      const tabs = list ? Array.from(list.querySelectorAll('[role="tab"]:not(:disabled)')) : [];
      if (tabs.length > 1) {
        const idx = tabs.indexOf(activeTab);
        let nextIdx = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;
        if (nextIdx >= 0 && tabs[nextIdx]) {
          e.preventDefault();
          const tablistIdx = Array.from(document.querySelectorAll('[role="tablist"]')).indexOf(list);
          tabs[nextIdx].focus();
          tabs[nextIdx].click();
          if (!document.contains(tabs[nextIdx])) {
            requestAnimationFrame(() => {
              const lists = document.querySelectorAll('[role="tablist"]');
              const freshList = lists[tablistIdx] || lists[0];
              if (!freshList) return;
              const freshTabs = Array.from(freshList.querySelectorAll('[role="tab"]:not(:disabled)'));
              const target = freshTabs[nextIdx] || freshList.querySelector('[role="tab"][aria-selected="true"]');
              if (target && typeof target.focus === 'function') target.focus();
            });
          }
        }
      }
    }
  });

  const eduBackdrop = document.getElementById('eduBackdrop');
  let eduTrap = null;
  function openEduModal() {
    if (!eduBackdrop) return;
    eduBackdrop.hidden = false;
    if (root.focusTrap && !eduTrap) {
      eduTrap = root.focusTrap.createFocusTrap(eduBackdrop, { allowOutsideClick: true, onDeactivate: closeEduModal });
    }
    try { eduTrap && eduTrap.activate(); } catch (_) {}
  }
  function closeEduModal() {
    if (!eduBackdrop || eduBackdrop.hidden) return;
    eduBackdrop.hidden = true;
    try { eduTrap && eduTrap.deactivate(); } catch (_) {}
  }
  document.getElementById('siMataHelpBtn')?.addEventListener('click', openEduModal);
  document.getElementById('eduCloseBtn')?.addEventListener('click', closeEduModal);
  document.getElementById('eduGoAiChatBtn')?.addEventListener('click', () => {
    closeEduModal();
    navigate('bantuan', { view: 'si-mata' });
  });
  document.getElementById('eduGoAdminChatBtn')?.addEventListener('click', () => {
    closeEduModal();
    navigate('bantuan', { view: 'chat-admin' });
  });

  function setTicker(nextTk) {
    const clean = normalizeAppTicker(nextTk, 'BBCA');
    state.ticker = clean;
    if (state.route === 'analisis-saham') {
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('ticker', clean);
        window.history.replaceState(null, '', nextUrl.pathname + nextUrl.search + nextUrl.hash);
      } catch (_) {}
    }
  }
  root.__AC_SET_APP_TICKER = setTicker;

  function renderDashboardView() {
    const snap = state.landingSnap;
    const eodDate = state.eodStatus && state.eodStatus.data_as_of ? fmtDateId(state.eodStatus.data_as_of) : '-';
    const snapDate = snap && snap.trade_date ? fmtDateId(snap.trade_date) : '-';
    const isSkewed = Boolean(state.eodStatus?.data_as_of && snap?.trade_date && state.eodStatus.data_as_of > snap.trade_date);
    const shortRows = (snap && snap.horizons && snap.horizons.short_swing && snap.horizons.short_swing.top5) || (snap && snap.top_picks) || [];

    return (
      '<div class="ac-page-head">' +
        '<div>' +
          '<h1>Dashboard Ringkas Workspace</h1>' +
          '<p class="ac-page-sub">Ringkasan akun, status kesegaran EOD BEI, dan akses cepat ke fitur operasional Auto Cuan.</p>' +
        '</div>' +
        '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
          '<a class="ac-btn ac-btn-primary ac-btn-sm" href="/app#dashboard">Buka Dashboard Operasional</a>' +
          '<a class="ac-btn ac-btn-ghost ac-btn-sm" href="/app#screener">Buka Screener Lengkap</a>' +
        '</div>' +
      '</div>' +
      '<div class="ac-grid-4 ac-ledger-band">' +
        '<div class="ac-kpi-card"><div class="ac-kpi-label">Akun Aktif</div><div class="ac-kpi-num" style="font-size:1rem;">' + escapeHtml(state.user?.username || '-') + '</div><div class="ac-kpi-note">Peran: ' + escapeHtml(state.role) + '</div></div>' +
        '<div class="ac-kpi-card"><div class="ac-kpi-label">Candle Harian DB</div><div class="ac-kpi-num" style="font-size:1rem;">' + escapeHtml(eodDate) + '</div><div class="ac-kpi-note">Basis OHLCV BEI</div></div>' +
        '<div class="ac-kpi-card"><div class="ac-kpi-label">Snapshot 3 Horizon</div><div class="ac-kpi-num" style="font-size:1rem;">' + escapeHtml(snapDate) + '</div><div class="ac-kpi-note">' + (isSkewed ? 'Tertunda di belakang candle DB' : 'Selaras EOD') + '</div></div>' +
        '<div class="ac-kpi-card"><div class="ac-kpi-label">Emiten Fokus Aktif</div><div class="ac-kpi-num" style="font-size:1rem;">' + escapeHtml(state.ticker) + '</div><div class="ac-kpi-note"><a href="/app?ticker=' + encodeURIComponent(state.ticker) + '#analisis-saham" style="color:var(--ac-brand);font-weight:700;">Buka Chart ' + escapeHtml(state.ticker) + '</a></div></div>' +
      '</div>' +
      '<div class="ac-grid-2-asym">' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Pratinjau Kandidat Short Swing</h2><span class="ac-pill ac-pill-warn">' + escapeHtml(snapDate) + '</span></div>' +
          '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Tabel kandidat Short Swing"><table class="ac-table"><thead><tr><th>Emiten</th><th class="ac-num">Harga</th><th class="ac-num">Beli Maks</th><th class="ac-num">SL / TP1</th><th class="ac-num">R:R</th></tr></thead><tbody>' +
            (shortRows.length
              ? shortRows.map((r) => '<tr><td><strong>' + escapeHtml(r.ticker) + '</strong></td><td class="ac-num">' + fmtRp(r.last_price) + '</td><td class="ac-num">' + fmtRp(r.entry_high || r.entry) + '</td><td class="ac-num">' + fmtRp(r.sl) + ' / ' + fmtRp(r.tp || r.tp1) + '</td><td class="ac-num">' + (r.rr != null ? '1 : ' + nfDec.format(Number(r.rr)) : '-') + '</td></tr>').join('')
              : '<tr><td colspan="5">Snapshot kandidat publik belum tersedia dari server.</td></tr>') +
          '</tbody></table></div>' +
        '</section>' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Akses Fitur Produksi</h2><span class="ac-pill ac-pill-brand">Aktif</span></div>' +
          '<p style="color:var(--ac-ink-2); margin-top:0;">Pilih modul untuk membuka antarmuka operasional lengkap yang terhubung ke basis data produksi:</p>' +
          '<div style="display:flex; flex-direction:column; gap:8px;">' +
            '<a class="ac-btn ac-btn-ghost" style="justify-content:space-between;" href="/app#screener"><span>Screener 3 Mode</span><span>Buka</span></a>' +
            '<a class="ac-btn ac-btn-ghost" style="justify-content:space-between;" href="/app?ticker=' + encodeURIComponent(state.ticker) + '#analisis-saham"><span>Chart &amp; Analisis ' + escapeHtml(state.ticker) + '</span><span>Buka</span></a>' +
            '<a class="ac-btn ac-btn-ghost" style="justify-content:space-between;" href="/app#sektor-hot"><span>Sektor &amp; Bandarmologi</span><span>Buka</span></a>' +
            '<a class="ac-btn ac-btn-ghost" style="justify-content:space-between;" href="/app#watchlist"><span>Watchlist &amp; Portfolio</span><span>Buka</span></a>' +
          '</div>' +
        '</section>' +
      '</div>'
    );
  }

  function renderAccountView() {
    const p = state.profile;
    const sub = p && p.subscription && p.subscription.entitlement ? p.subscription.entitlement : null;
    return (
      '<div class="ac-page-head"><div><h1>Pusat Akun &amp; Langganan</h1><p class="ac-page-sub">Identitas akun, status tautan Telegram, ketentuan layanan, dan tingkat akses langganan dari server produksi.</p></div></div>' +
      '<div class="ac-grid-2-asym">' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Profil Akun Terverifikasi</h2><span class="ac-pill ac-pill-brand">' + escapeHtml(state.role) + '</span></div>' +
          '<div style="display:flex; flex-direction:column; gap:10px; font-size:0.9rem;">' +
            '<div>Username: <strong>' + escapeHtml(p?.username || state.user?.username || '-') + '</strong></div>' +
            '<div>Email: <strong>' + escapeHtml(p?.email || 'Tidak tersedia') + '</strong></div>' +
            '<div>Status Persetujuan: <strong>' + escapeHtml(p?.approval_status || 'approved') + '</strong></div>' +
            '<div>Telegram Tertaut: <strong>' + (p?.telegram?.verified ? 'Terverifikasi' : 'Belum / Cek di Bot') + '</strong></div>' +
            '<div>Versi Ketentuan: <strong>' + escapeHtml(p?.terms?.version || '2026-08-16-v1') + '</strong></div>' +
          '</div>' +
        '</section>' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Status Langganan</h2><span class="ac-pill ac-pill-neutral">' + escapeHtml(sub?.access_level || state.role) + '</span></div>' +
          '<p style="color:var(--ac-ink-2); margin-top:0;">Status entitlement: <strong>' + escapeHtml(sub?.status || 'Aktif / Free') + '</strong>' + (sub?.lifetime ? ' (LIFETIME)' : '') + '</p>' +
          '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
            '<a class="ac-btn ac-btn-primary ac-btn-sm" href="/app#langganan">Kelola Langganan</a>' +
            '<a class="ac-btn ac-btn-ghost ac-btn-sm" href="/reset-password">Ubah / Reset Sandi</a>' +
          '</div>' +
        '</section>' +
      '</div>'
    );
  }

  function renderSupportView() {
    const src = state.lastRouteForBug || 'dashboard';
    return (
      '<div class="ac-page-head"><div><h1>Pusat Bantuan Anggota</h1><p class="ac-page-sub">Rujukan halaman asal: <strong>' + escapeHtml(src) + '</strong>. Gunakan saluran resmi di bawah atau baca ketentuan layanan.</p></div></div>' +
      '<div class="ac-grid-2-asym">' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Panduan Verifikasi &amp; Keamanan</h2><span class="ac-pill ac-pill-warn">Edukasi</span></div>' +
          '<p style="color:var(--ac-ink-2); margin-top:0;">Asisten interaktif Si Mata dan sistem tiket bantuan penuh akan diaktifkan secara terpadu pada tahap integrasi Pusat Bantuan berikutnya. Untuk kebutuhan verifikasi bot, pemulihan akun, atau pembayaran manual saat ini gunakan jalur produksi yang tersedia.</p>' +
          '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
            '<a class="ac-btn ac-btn-primary ac-btn-sm" href="https://t.me/AutoCuanVerificationBot" target="_blank" rel="noopener noreferrer">Buka @AutoCuanVerificationBot</a>' +
            '<a class="ac-btn ac-btn-ghost ac-btn-sm" href="/bantuan-publik">Buka Panduan Publik</a>' +
            '<a class="ac-btn ac-btn-ghost ac-btn-sm" href="/ketentuan">Peraturan &amp; Ketentuan</a>' +
          '</div>' +
        '</section>' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Konteks Sesi Saat Ini</h2><span class="ac-pill ac-pill-neutral">Read-Only</span></div>' +
          '<div style="font-size:0.875rem; color:var(--ac-ink-2); display:flex; flex-direction:column; gap:6px;">' +
            '<div>Rute Terakhir: <strong>' + escapeHtml(src) + '</strong></div>' +
            '<div>Emiten Konteks: <strong>' + escapeHtml(state.ticker) + '</strong></div>' +
            '<div>Tanggal Candle DB: <strong>' + escapeHtml(fmtDateId(state.eodStatus?.data_as_of)) + '</strong></div>' +
          '</div>' +
        '</section>' +
      '</div>'
    );
  }

  let activeRouteHost = null;
  let routeAbortController = null;

  function unmountMountedWorkspaces() {
    if (routeAbortController) {
      try { routeAbortController.abort(); } catch (_) {}
      routeAbortController = null;
    }
    root.__AC_ROUTE_SIGNAL = undefined;
    try { root.ACDashboardDesk?.unmount?.(); } catch (_) {}
    try { root.ACScreenerWorkspace?.unmount?.(); } catch (_) {}
    try { root.ACChartWorkstation?.unmount?.(); } catch (_) {}
    if (activeRouteHost) {
      try { activeRouteHost.innerHTML = ''; activeRouteHost.remove(); } catch (_) {}
      activeRouteHost = null;
    }
  }

  let routeGen = 0;

  async function renderCurrentRoute() {
    const myRouteGen = ++routeGen;
    unmountMountedWorkspaces();
    syncNavActive();
    if (!viewEl) return;
    viewEl.setAttribute('data-render-ready', 'false');

    const isChartRoute = Boolean(state.authenticated && state.route === 'analisis-saham');
    document.body.classList.toggle('ac-route-chart', isChartRoute);
    if (isChartRoute) {
      applyCollapsed(true);
    } else {
      try { applyCollapsed(localStorage.getItem('ac_rail_collapsed') === '1'); } catch (_) {}
    }

    if (!state.authenticated) {
      root.ACMotion?.cancelRouteSkeleton?.();
      const rawNext = (window.location.pathname || '/app') + (window.location.search || '') + (window.location.hash || '');
      const nextParam = '?next=' + encodeURIComponent(rawNext);
      viewEl.innerHTML =
        '<section class="ac-panel" style="max-width:620px; margin:24px auto;">' +
          '<h1>Masuk ke Workspace Diperlukan</h1>' +
          '<p style="color:var(--ac-ink-2);">Sesi pengguna belum aktif atau belum disetujui admin. Masuk atau daftar akun terdaftar untuk mengakses fitur privat Auto Cuan.</p>' +
          '<div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">' +
            '<a class="ac-btn ac-btn-ghost" href="/" id="unauthBackLandingBtn"><i data-ac-icon="arrow-left" data-size="16"></i><span>Kembali ke Beranda</span></a>' +
            '<a class="ac-btn ac-btn-primary" href="/masuk' + nextParam + '">Masuk ke Akun</a>' +
            '<a class="ac-btn ac-btn-ghost" href="/daftar' + nextParam + '">Daftar Akun</a>' +
            '<a class="ac-btn ac-btn-ghost" href="/bantuan-publik">Bantuan Publik</a>' +
          '</div>' +
        '</section>';
      if (root.ACIcons) root.ACIcons.hydrate(viewEl);
      viewEl.setAttribute('data-rendered-route', 'unauthenticated');
      viewEl.setAttribute('data-render-ready', 'true');
      return;
    }

    const metaPre = MENU_META.find((m) => m.id === state.route);
    viewEl.innerHTML = '';
    root.ACMotion?.showRouteSkeleton?.(viewEl, metaPre?.title || 'Workspace');
    const routeHost = document.createElement('div');
    routeHost.className = 'ac-route-stage';
    routeHost.setAttribute('data-route-gen', String(myRouteGen));
    viewEl.appendChild(routeHost);
    activeRouteHost = routeHost;
    routeAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    root.__AC_ROUTE_SIGNAL = routeAbortController ? routeAbortController.signal : undefined;

    const meta = MENU_META.find((m) => m.id === state.route) || MENU_META[0];
    if (meta.adminOnly && !state.isAdmin) {
      routeHost.innerHTML =
        '<section class="ac-panel">' +
          '<h1>Akses Terbatas</h1>' +
          '<p style="color:var(--ac-ink-2);">Halaman administrasi hanya tersedia untuk akun Admin terdaftar.</p>' +
          '<button type="button" class="ac-btn ac-btn-primary" id="deniedGoDash">Kembali ke Dashboard</button>' +
        '</section>';
      routeHost.querySelector('#deniedGoDash')?.addEventListener('click', () => navigate('dashboard'));
    } else if (state.route === 'dashboard') {
      if (root.ACDashboardDesk?.mount) {
        await root.ACDashboardDesk.mount(routeHost, state, navigate);
      } else {
        routeHost.innerHTML = renderDashboardView();
      }
    } else if (state.route === 'screener') {
      if (root.ACScreenerWorkspace?.mount) {
        await root.ACScreenerWorkspace.mount(routeHost, state, navigate, state.routeOpts || {});
      } else {
        routeHost.innerHTML = '<div class="ac-panel">Modul Screener belum dimuat.</div>';
      }
    } else if (state.route === 'analisis-saham') {
      if (root.ACChartWorkstation?.mount) {
        const pendingPattern = state.pendingPatternFocus || null;
        const pendingTrade = state.pendingTradeFocus || null;
        const pendingCatatan = state.pendingCatatanFocus || null;
        const initialTf = state.initialTf || null;
        state.pendingPatternFocus = null;
        state.pendingTradeFocus = null;
        state.pendingCatatanFocus = null;
        state.initialTf = null;
        await root.ACChartWorkstation.mount(routeHost, {
          user: state.user,
          role: state.role,
          ticker: state.ticker,
          initialTf,
          horizon: state.routeOpts?.horizon || null,
          pendingPatternFocus: pendingPattern,
          pendingTradeFocus: pendingTrade,
          pendingCatatanFocus: pendingCatatan
        }, navigate);
      } else {
        routeHost.innerHTML = '<div class="ac-panel">Modul Chart Workstation belum dimuat.</div>';
      }
    } else if (state.route === 'sektor-hot' && root.ACSectorBandar?.renderSektorHot) {
      await root.ACSectorBandar.renderSektorHot(routeHost, state, navigate, setTicker);
    } else if (state.route === 'bandarmologi' && root.ACSectorBandar?.renderBandarmologi) {
      await root.ACSectorBandar.renderBandarmologi(routeHost, state, navigate, setTicker);
    } else if (state.route === 'sinyal-intelijen' && root.ACIntelBrokerInsider?.renderSinyalIntelijen) {
      await root.ACIntelBrokerInsider.renderSinyalIntelijen(routeHost, state, navigate, setTicker);
    } else if (state.route === 'broker-hunter' && root.ACIntelBrokerInsider?.renderBrokerHunter) {
      await root.ACIntelBrokerInsider.renderBrokerHunter(routeHost, state, navigate, setTicker);
    } else if (state.route === 'insider' && root.ACIntelBrokerInsider?.renderInsider) {
      await root.ACIntelBrokerInsider.renderInsider(routeHost, state, navigate, setTicker);
    } else if (state.route === 'ranking' && root.ACRankingFinancialStructure?.renderRanking) {
      await root.ACRankingFinancialStructure.renderRanking(routeHost, state, navigate, setTicker);
    } else if (state.route === 'financial' && root.ACRankingFinancialStructure?.renderFinancial) {
      await root.ACRankingFinancialStructure.renderFinancial(routeHost, state, navigate, setTicker);
    } else if (state.route === 'struktur-pasar' && root.ACRankingFinancialStructure?.renderStrukturPasar) {
      await root.ACRankingFinancialStructure.renderStrukturPasar(routeHost, state, navigate, setTicker);
    } else if (state.route === 'pattern-radar' && root.ACPatternRadarModule?.render) {
      await root.ACPatternRadarModule.render(routeHost, state, navigate, setTicker);
    } else if (state.route === 'watchlist' && root.ACWatchlistWorkspace?.render) {
      await root.ACWatchlistWorkspace.render(routeHost, state, navigate, setTicker);
    } else if (state.route === 'portfolio' && root.ACPortfolioWorkspace?.render) {
      await root.ACPortfolioWorkspace.render(routeHost, state, navigate, setTicker);
    } else if (state.route === 'track-record' && root.ACTrackRecordMoney?.renderTrackRecord) {
      await root.ACTrackRecordMoney.renderTrackRecord(routeHost, state, navigate, setTicker);
    } else if (state.route === 'kelola-keuangan' && root.ACTrackRecordMoney?.renderKelolaKeuangan) {
      await root.ACTrackRecordMoney.renderKelolaKeuangan(routeHost, state, navigate);
    } else if (state.route === 'catatan-admin' && root.ACAccountSubscriptionNotes?.renderCatatanAdmin) {
      await root.ACAccountSubscriptionNotes.renderCatatanAdmin(routeHost, state, navigate, setTicker);
    } else if (state.route === 'langganan' && root.ACAccountSubscriptionNotes?.renderLangganan) {
      await root.ACAccountSubscriptionNotes.renderLangganan(routeHost, state, navigate);
    } else if (state.route === 'pusat-akun' && root.ACAccountSubscriptionNotes?.renderPusatAkun) {
      await root.ACAccountSubscriptionNotes.renderPusatAkun(routeHost, state, navigate);
    } else if (state.route === 'admin-console' && root.ACAdminConsoleWorkspace?.render) {
      if (!state.user?.isAdmin) {
        routeHost.innerHTML = '<section class="ac-panel"><h1>Akses Ditolak (403)</h1><p>Konsol Admin hanya dapat diakses oleh Administrator aktif.</p></section>';
      } else {
        await root.ACAdminConsoleWorkspace.render(routeHost, state);
      }
    } else if (state.route === 'pusat-akun' || state.route === 'langganan') {
      routeHost.innerHTML = renderAccountView();
    } else if (state.route === 'bantuan') {
      if (root.ACSupportCenter?.renderPusatBantuan) {
        await root.ACSupportCenter.renderPusatBantuan(routeHost, state, navigate);
      } else {
        routeHost.innerHTML = renderSupportView();
      }
    } else {
      const targetHref = meta.id === 'analisis-saham' && meta.legacyHref
        ? meta.legacyHref + '?ticker=' + encodeURIComponent(state.ticker)
        : (meta.legacyHref || '/dashboard');
      routeHost.innerHTML =
        '<div class="ac-page-head"><div><h1>' + escapeHtml(meta.title) + '</h1><p class="ac-page-sub">Kelompok ' + escapeHtml(meta.group) + ' · Emiten aktif ' + escapeHtml(state.ticker) + '.</p></div></div>' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>' + escapeHtml(meta.title) + ' (Transisi Antarmuka)</h2><span class="ac-pill ac-pill-info">Fitur Produksi Aktif</span></div>' +
          '<p style="color:var(--ac-ink-2);">Gunakan tombol di bawah untuk membuka modul <strong>' + escapeHtml(meta.title) + '</strong> pada antarmuka operasional produksi lengkap yang tersambung langsung ke data BEI.</p>' +
          '<div style="display:flex; gap:10px; flex-wrap:wrap;">' +
            '<a class="ac-btn ac-btn-primary" href="' + escapeHtml(targetHref) + '">Buka ' + escapeHtml(meta.title) + ' Operasional</a>' +
            '<button type="button" class="ac-btn ac-btn-ghost" id="transGoDash">Kembali ke Dashboard Workspace</button>' +
          '</div>' +
        '</section>';
      routeHost.querySelector('#transGoDash')?.addEventListener('click', () => navigate('dashboard'));
    }

    if (myRouteGen !== routeGen) {
      try { routeHost.innerHTML = ''; routeHost.remove(); } catch (_) {}
      if (activeRouteHost === routeHost) activeRouteHost = null;
      return;
    }
    if (root.ACIcons) root.ACIcons.hydrate(viewEl);
    viewEl.setAttribute('data-rendered-route', state.route);
    viewEl.setAttribute('data-render-ready', 'true');
    root.ACMotion?.onRouteEnter?.(viewEl, state.route);
    sendWorkspaceHeartbeat();
  }

  let _hbTimer = null;
  let _lastHbAt = 0;
  function sendWorkspaceHeartbeat(force) {
    if (!state.authenticated) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (!force && now - _lastHbAt < 12000) return;
    _lastHbAt = now;
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 760;
    const device = isMobile ? 'Mobile · Web' : 'Desktop · Web';
    fetch('/api/workspace/heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/' + (state.route || 'dashboard'), device })
    }).catch(() => {});
  }

  async function boot() {
    state.route = parseRouteFromLocation();
    try {
      const sesRes = await fetchJsonWithTimeout('/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'session-status' })
      });
      if (sesRes.ok && sesRes.data && sesRes.data.success) {
        state.authenticated = true;
        state.user = sesRes.data;
        state.isAdmin = sesRes.data.isAdmin === true;
        state.role = state.isAdmin ? 'ADMIN' : (sesRes.data.isReview ? 'REVIEW' : 'MEMBER');
      }
    } catch (_) {
      state.authenticated = false;
    }

    if (state.authenticated) {
      const [profRes, snapRes, eodRes, healthRes, idxRes] = await Promise.all([
        fetchJsonWithTimeout('/api/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'account-profile' })
        }).catch(() => ({ ok: false })),
        fetchJsonWithTimeout('/api/landing-snapshot').catch(() => ({ ok: false })),
        fetchJsonWithTimeout('/api/market/eod-status').catch(() => ({ ok: false })),
        fetchJsonWithTimeout('/api/health').catch(() => ({ ok: false })),
        fetchJsonWithTimeout('/cache/ctrlk-search-index.json').catch(() => ({ ok: false }))
      ]);
      if (profRes.ok && profRes.data && profRes.data.profile) {
        state.profile = profRes.data.profile;
        if (state.user && !state.user.username && profRes.data.profile.username) {
          state.user.username = profRes.data.profile.username;
        }
        const lvl = profRes.data.profile.subscription?.entitlement?.access_level;
        if (!state.isAdmin && lvl) state.role = String(lvl).toUpperCase();
      }
      if (snapRes.ok && snapRes.data && snapRes.data.snapshot) state.landingSnap = snapRes.data.snapshot;
      if (eodRes.ok && eodRes.data) state.eodStatus = eodRes.data;
      if (healthRes.data) state.health = healthRes.data;
      if (idxRes.ok && idxRes.data && Array.isArray(idxRes.data.items)) state.ctrlkIndex = idxRes.data.items;
    }

    syncRoleVisibility();
    root.ACMotion?.observeWorkspaceInteractions?.(viewEl);
    await renderCurrentRoute();
    if (state.authenticated && !_hbTimer) {
      sendWorkspaceHeartbeat(true);
      _hbTimer = setInterval(() => sendWorkspaceHeartbeat(false), 60000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') sendWorkspaceHeartbeat(true);
      });
    }
  }

  boot();
  root.ACAppShell = { openEduModal, navigate, setTicker, state };
})(window);
