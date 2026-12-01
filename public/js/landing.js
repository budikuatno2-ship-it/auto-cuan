/* Auto Cuan Phase 6 Landing Controller
   Connects to real endpoints:
   - GET /api/landing-snapshot
   - GET /api/market/eod-status
   - GET /api/chart?ticker=BBCA (and selected emiten)
   - GET /api/sektor
   Computes BEI post-cost position sizing via window.ACSizing. */
(function () {
  'use strict';

  var nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  var nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  var htmlEl = document.documentElement;
  var themeBtn = document.getElementById('lpThemeBtn');
  if (themeBtn && window.ACTheme && typeof window.ACTheme.bindToggle === 'function') {
    window.ACTheme.bindToggle(themeBtn);
  }

  // User Pause Control for Decorative Motion
  var motionBtn = document.getElementById('lpMotionToggle');
  function applyMotionPaused(paused) {
    htmlEl.classList.toggle('ac-motion-paused', Boolean(paused));
    try { localStorage.setItem('ac_motion_paused', paused ? '1' : '0'); } catch (_) {}
    if (motionBtn) {
      motionBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      motionBtn.setAttribute('aria-label', paused ? 'Lanjutkan animasi dekoratif' : 'Jeda animasi dekoratif');
    }
  }
  try { applyMotionPaused(localStorage.getItem('ac_motion_paused') === '1'); } catch (_) {}
  if (motionBtn) {
    motionBtn.addEventListener('click', function () {
      applyMotionPaused(!htmlEl.classList.contains('ac-motion-paused'));
    });
  }

  if (window.ACIcons) window.ACIcons.hydrate(document);

  // Mobile Drawer with focus-trap
  var hamburgerBtn = document.getElementById('lpHamburger');
  var mobileDrawer = document.getElementById('lpMobileDrawer');
  var drawerTrap = null;
  function closeDrawer() {
    if (!mobileDrawer) return;
    mobileDrawer.classList.remove('is-open');
    mobileDrawer.hidden = true;
    if (hamburgerBtn) hamburgerBtn.setAttribute('aria-expanded', 'false');
    if (drawerTrap && typeof drawerTrap.deactivate === 'function') drawerTrap.deactivate();
  }
  function openDrawer() {
    if (!mobileDrawer) return;
    mobileDrawer.hidden = false;
    void mobileDrawer.offsetWidth;
    mobileDrawer.classList.add('is-open');
    if (hamburgerBtn) hamburgerBtn.setAttribute('aria-expanded', 'true');
    if (window.focusTrap && typeof window.focusTrap.createFocusTrap === 'function') {
      try {
        drawerTrap = window.focusTrap.createFocusTrap(mobileDrawer, {
          allowOutsideClick: true,
          escapeDeactivates: true,
          onDeactivate: closeDrawer
        });
        drawerTrap.activate();
      } catch (_) {}
    }
  }
  if (hamburgerBtn && mobileDrawer) {
    hamburgerBtn.addEventListener('click', function () {
      if (mobileDrawer.hidden) openDrawer();
      else closeDrawer();
    });
    mobileDrawer.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', closeDrawer);
    });
  }

  // Pause decorative animation offscreen / background tab + scroll progress + subtle hero parallax
  document.addEventListener('visibilitychange', function () {
    htmlEl.classList.toggle('ac-tab-hidden', document.hidden);
  });

  var scrollProgEl = document.getElementById('lpScrollProgress');
  var heroSectionEl = document.querySelector('.lp-hero');
  var showcaseSectionEl = document.getElementById('lpShowcase');
  var scrollTickPending = false;
  function updateScrollProgress() {
    scrollTickPending = false;
    var docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var p = Math.max(0, Math.min(1, (window.scrollY || window.pageYOffset || 0) / docH));
    if (scrollProgEl) scrollProgEl.style.setProperty('--lp-scroll-p', p.toFixed(4));
    if (heroSectionEl && !htmlEl.classList.contains('ac-motion-paused')) {
      var heroShift = Math.min(24, Math.max(0, (window.scrollY || 0) * 0.04));
      heroSectionEl.style.setProperty('--lp-hero-px', heroShift.toFixed(1) + 'px');
    }
  }
  window.addEventListener('scroll', function () {
    if (!scrollTickPending) {
      scrollTickPending = true;
      requestAnimationFrame(updateScrollProgress);
    }
  }, { passive: true });
  updateScrollProgress();

  if (window.IntersectionObserver) {
    var ambientIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        entry.target.classList.toggle('is-inview', entry.isIntersecting);
      });
    }, { threshold: 0.02 });
    if (heroSectionEl) ambientIo.observe(heroSectionEl);
    if (showcaseSectionEl) ambientIo.observe(showcaseSectionEl);
  }

  var revealEls = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  if (window.IntersectionObserver && revealEls.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  // Interactive 8-Pillar Explorer
  var PILLAR_EXPLANATIONS = [
    { tag: '01 · TREN & STRUKTUR', text: 'Memastikan posisi harga berada selaras di atas struktur EMA20, EMA50, dan EMA200 serta kemiringan tren yang terkonfirmasi.' },
    { tag: '02 · MOMENTUM RSI', text: 'Mengukur kekuatan tarikan harga (RSI 14 & perubahan 5 hari) agar masuk pada dorongan sehat sebelum jenuh beli ekstrem.' },
    { tag: '03 · VOLUME & AKUMULASI', text: 'Memvalidasi lonjakan volume terhadap rata-rata 20 hari (Vol Ratio) untuk menghindari breakout semu pada emiten sepi.' },
    { tag: '04 · BANDARMOLOGI BROKER', text: 'Menilai arus akumulasi vs distribusi top broker dan net concentration ratio pada sesi terakhir.' },
    { tag: '05 · ARUS ASING', text: 'Melacak Net Foreign Buy/Sell serta rasio konsistensi modal asing pada saham likuid BEI.' },
    { tag: '06 · FUNDAMENTAL EMITEN', text: 'Menyaring laba bersih, valuasi PER/PBV, serta struktur utang untuk menjaga kualitas emiten pada horizon Position & Swing.' },
    { tag: '07 · LIKUIDITAS BEI', text: 'Mengukur rata-rata nilai transaksi harian (ADTV 20 hari) serta status papan FCA demi kemudahan eksekusi.' },
    { tag: '08 · RISIKO & SIZING BEI', text: 'Menetapkan batas invalidasi Stop Loss berdasar fraksi tick BEI dan rasio imbal hasil bersih pasca-biaya sekuritas.' }
  ];
  var pillarButtons = Array.prototype.slice.call(document.querySelectorAll('#lpPillarLedger .lp-pillar-item'));
  var pillarTagEl = document.getElementById('lpPillarDetailTag');
  var pillarTextEl = document.getElementById('lpPillarDetailText');
  var pillarDetailBarEl = document.getElementById('lpPillarDetailBar');
  pillarButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var idx = Number(btn.getAttribute('data-pillar-idx') || 0);
      pillarButtons.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      var info = PILLAR_EXPLANATIONS[idx] || PILLAR_EXPLANATIONS[0];
      if (pillarTagEl) pillarTagEl.textContent = info.tag;
      if (pillarTextEl) pillarTextEl.textContent = info.text;
      if (pillarDetailBarEl) {
        pillarDetailBarEl.classList.remove('is-pulsing');
        void pillarDetailBarEl.offsetWidth;
        pillarDetailBarEl.classList.add('is-pulsing');
      }
    });
  });

  // State for Desk & Snapshot
  var snapshotData = null;
  var activeHorizon = 'swing';
  var activeChartTicker = 'BBCA';
  var selectedPick = null;
  var sectorLoaded = false;

  function fetchJson(url) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 10000);
    return fetch(url, { signal: ctrl.signal }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        return { ok: r.ok, data: data };
      });
    }).catch(function () {
      return { ok: false, data: null };
    }).finally(function () {
      clearTimeout(timer);
    });
  }

  function formatRp(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    return 'Rp ' + nfInt.format(Math.round(Number(v)));
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Animated Tab Indicator on Desk
  var deskTabs = Array.prototype.slice.call(document.querySelectorAll('[data-desk-tab]'));
  var tabIndicator = document.getElementById('lpTabIndicator');
  function moveTabIndicator(tabEl) {
    if (!tabIndicator || !tabEl) return;
    var parent = tabEl.parentElement;
    if (!parent) return;
    var left = tabEl.offsetLeft;
    var width = tabEl.offsetWidth;
    tabIndicator.style.width = width + 'px';
    tabIndicator.style.transform = 'translate3d(' + (left - 3) + 'px, 0, 0)';
  }

  function switchDeskTab(tabId) {
    var activeBtn = null;
    deskTabs.forEach(function (btn) {
      var sel = btn.getAttribute('data-desk-tab') === tabId;
      btn.setAttribute('aria-selected', sel ? 'true' : 'false');
      if (sel) activeBtn = btn;
    });
    moveTabIndicator(activeBtn);

    var panels = {
      screener: document.getElementById('deskPanelScreener'),
      chart: document.getElementById('deskPanelChart'),
      sector: document.getElementById('deskPanelSector'),
      pillar: document.getElementById('deskPanelPillar')
    };
    Object.keys(panels).forEach(function (k) {
      var p = panels[k];
      if (!p) return;
      if (k === tabId) {
        p.hidden = false;
        p.classList.remove('lp-panel-enter');
        void p.offsetWidth;
        p.classList.add('lp-panel-enter');
      } else {
        p.hidden = true;
      }
    });

    if (tabId === 'chart') loadChartPreview(activeChartTicker);
    if (tabId === 'sector' && !sectorLoaded) loadSectors();
    if (tabId === 'pillar') renderPillarBreakdown(selectedPick);
  }

  deskTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchDeskTab(btn.getAttribute('data-desk-tab'));
    });
  });
  window.addEventListener('resize', function () {
    var cur = deskTabs.find(function (b) { return b.getAttribute('aria-selected') === 'true'; });
    moveTabIndicator(cur);
  });
  setTimeout(function () {
    var cur = deskTabs.find(function (b) { return b.getAttribute('aria-selected') === 'true'; });
    moveTabIndicator(cur);
  }, 40);

  // Screener Table + Preset Sync
  function getHorizonList(horizon) {
    if (!snapshotData) return [];
    var h = snapshotData.horizons || {};
    var node = h[horizon];
    var arr = Array.isArray(node) ? node : (node && Array.isArray(node.top5) ? node.top5 : []);
    if (!arr.length && Array.isArray(snapshotData.top_picks)) arr = snapshotData.top_picks;
    return arr.slice(0, 6);
  }

  function renderScreenerRows() {
    var tbody = document.getElementById('lpScreenerBody');
    if (!tbody) return;
    var rows = getHorizonList(activeHorizon);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="padding:20px; text-align:center; color:var(--ac-ink-3);">Data snapshot belum tersedia untuk horizon ini.</td></tr>';
      return;
    }
    if (!selectedPick || rows.indexOf(selectedPick) === -1) {
      selectedPick = rows[0];
    }
    tbody.innerHTML = rows.map(function (r, i) {
      var code = r.ticker || r.symbol || '-';
      var name = r.emiten || r.name || 'Emiten BEI';
      var price = Number(r.last_price || r.price || r.close || 0);
      var chg = r.change_pct != null ? Number(r.change_pct) : null;
      var chgHtml = chg != null
        ? '<span class="' + (chg >= 0 ? 'ac-pos' : 'ac-neg') + '" style="font-size:0.74rem; margin-left:4px;">(' + (chg >= 0 ? '+' : '') + nfDec.format(chg) + '%)</span>'
        : '';
      var score = r.score != null ? nfDec.format(Number(r.score)) : '-';
      var vol = r.volume_ratio != null ? nfDec.format(Number(r.volume_ratio)) + 'x' : '-';
      var rsi = r.rsi14 != null ? nfDec.format(Number(r.rsi14)) : '-';
      var status = r.signal_age_label || r.status || r.readiness || 'Siap';
      var isSel = selectedPick && (selectedPick.ticker || selectedPick.symbol) === code;
      var badgeCls = String(status).toUpperCase().indexOf('HIST') >= 0 || String(status).toUpperCase().indexOf('ARSIP') >= 0
        ? 'lp-badge-warn' : 'lp-badge-brand';
      return (
        '<tr data-row-idx="' + i + '" class="lp-row-stagger' + (isSel ? ' is-selected' : '') + '" style="--row-i:' + i + '">' +
          '<td><div class="lp-ticker-cell"><span class="lp-ticker-code">' + escapeHtml(code) + '</span><span class="lp-ticker-sub">' + escapeHtml(name) + '</span></div></td>' +
          '<td class="ac-num">' + (price > 0 ? 'Rp ' + nfInt.format(Math.round(price)) + chgHtml : '-') + '</td>' +
          '<td class="ac-num"><strong>' + escapeHtml(score) + '</strong></td>' +
          '<td class="ac-num lp-hide-sm">' + escapeHtml(vol) + '</td>' +
          '<td class="ac-num">' + escapeHtml(rsi) + '</td>' +
          '<td><span class="lp-badge ' + badgeCls + '">' + escapeHtml(status) + '</span></td>' +
        '</tr>'
      );
    }).join('');

    tbody.querySelectorAll('tr[data-row-idx]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        var idx = Number(tr.getAttribute('data-row-idx') || 0);
        var pick = rows[idx];
        if (!pick) return;
        selectedPick = pick;
        activeChartTicker = pick.ticker || pick.symbol || activeChartTicker;
        renderScreenerRows();
        syncPickToCalculator(pick);
        renderPillarBreakdown(pick);
      });
    });
  }

  document.querySelectorAll('[data-horizon]').forEach(function (pill) {
    pill.addEventListener('click', function () {
      activeHorizon = pill.getAttribute('data-horizon') || 'swing';
      document.querySelectorAll('[data-horizon]').forEach(function (p) {
        p.setAttribute('aria-pressed', p === pill ? 'true' : 'false');
      });
      selectedPick = null;
      renderScreenerRows();
    });
  });

  function renderPillarBreakdown(pick) {
    var box = document.getElementById('lpPillarBars');
    var titleEl = document.getElementById('lpPillarDeskTitle');
    if (!box) return;
    var p = pick || (snapshotData && snapshotData.top_picks && snapshotData.top_picks[0]) || null;
    if (!p) {
      box.innerHTML = '<div style="padding:20px; text-align:center; color:var(--ac-ink-3);">Pilih salah satu emiten dari Screener untuk membaca ringkasan indikatornya.</div>';
      return;
    }
    var code = p.ticker || p.symbol || 'BEI';
    var name = p.emiten || '';
    if (titleEl) titleEl.textContent = code + (name ? ' · ' + name : '') + ' (' + (p.holding_label || activeHorizon) + ')';

    var score = Math.max(0, Math.min(100, Number(p.score) || 0));
    var rsi = Math.max(0, Math.min(100, Number(p.rsi14) || 50));
    var volPct = Math.max(5, Math.min(100, Math.round((Number(p.volume_ratio) || 1) * 35)));
    var metrics = [
      ['Skor Komposit 8 Pilar', score, nfDec.format(score) + ' / 100'],
      ['Momentum RSI (14H)', rsi, p.rsi14 != null ? nfDec.format(p.rsi14) : '-'],
      ['Partisipasi Volume 20H', volPct, p.volume_ratio != null ? nfDec.format(p.volume_ratio) + 'x rata-rata' : '-'],
      ['Perubahan Harga 1H', Math.max(8, Math.min(100, 50 + (Number(p.change_pct) || 0) * 6)), p.change_pct != null ? ((Number(p.change_pct) >= 0 ? '+' : '') + nfDec.format(p.change_pct) + '%') : '-']
    ];
    box.innerHTML = metrics.map(function (item, bIdx) {
      return (
        '<div class="lp-bar-row">' +
          '<span class="lp-bar-label">' + escapeHtml(item[0]) + '</span>' +
          '<div class="lp-bar-track"><div class="lp-bar-fill" style="width:' + Math.round(item[1]) + '%;--bar-i:' + bIdx + '"></div></div>' +
          '<span class="ac-num" style="font-weight:700; min-width:94px;">' + escapeHtml(item[2]) + '</span>' +
        '</div>'
      );
    }).join('') +
      '<div style="margin-top:8px; padding:10px 12px; border-radius:var(--r-sm); background:var(--ac-surface-sunken); font-size:var(--ac-fs-xs); color:var(--ac-ink-2);">' +
        'Rincian 8 Pilar penuh (Tren, Bandarmologi, Arus Asing, Fundamental, Likuiditas, R:R) tersedia setelah masuk ke Workspace.' +
      '</div>';
  }

  document.getElementById('lpPillarSyncCalcBtn')?.addEventListener('click', function () {
    syncPickToCalculator(selectedPick);
    document.getElementById('kalkulator-risiko')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Chart SVG Context Preview (/api/chart?ticker=BBCA etc.)
  document.querySelectorAll('[data-chart-ticker]').forEach(function (pill) {
    pill.addEventListener('click', function () {
      var tk = pill.getAttribute('data-chart-ticker') || 'BBCA';
      activeChartTicker = tk;
      document.querySelectorAll('[data-chart-ticker]').forEach(function (p) {
        p.setAttribute('aria-pressed', p === pill ? 'true' : 'false');
      });
      loadChartPreview(tk);
    });
  });

  function loadChartPreview(ticker) {
    var tk = String(ticker || 'BBCA').toUpperCase();
    var svg = document.getElementById('lpChartSvg');
    var titleEl = document.getElementById('lpChartTitle');
    var badgeEl = document.getElementById('lpChartCloseBadge');
    var dateEl = document.getElementById('lpChartDateRange');
    var hoverEl = document.getElementById('lpChartHoverReadout');
    if (!svg) return;

    fetchJson('/api/chart?ticker=' + encodeURIComponent(tk)).then(function (res) {
      var candles = (res.ok && res.data && (res.data.candles || res.data.ohlcv || res.data.data)) || [];
      if (!Array.isArray(candles) || !candles.length) {
        svg.innerHTML = '<text x="320" y="124" text-anchor="middle" fill="var(--ac-ink-3)" font-size="13">Data chart untuk ' + escapeHtml(tk) + ' tidak tersedia.</text>';
        return;
      }
      var slice = candles.slice(-45);
      var last = slice[slice.length - 1];
      if (titleEl) titleEl.textContent = tk + ((res.data && res.data.name) ? ' · ' + res.data.name : ' · Emiten BEI');
      if (badgeEl) badgeEl.textContent = 'Close ' + formatRp(last.close);
      if (dateEl) dateEl.textContent = (slice[0].date || slice[0].time || '').slice(0, 10) + ' -> ' + (last.date || last.time || '').slice(0, 10);

      var minP = Infinity, maxP = -Infinity;
      slice.forEach(function (c) {
        if (Number(c.low) < minP) minP = Number(c.low);
        if (Number(c.high) > maxP) maxP = Number(c.high);
      });
      if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) { minP = 0; maxP = 1; }
      var pad = (maxP - minP) * 0.08;
      minP -= pad; maxP += pad;

      var W = 640, H = 248, pxL = 16, pxR = 54, pyT = 16, pyB = 22;
      var plotW = W - pxL - pxR;
      var plotH = H - pyT - pyB;
      var xAt = function (i) { return pxL + (i + 0.5) * (plotW / slice.length); };
      var yAt = function (p) { return pyT + (1 - (p - minP) / (maxP - minP)) * plotH; };
      var barW = Math.max(3, Math.floor((plotW / slice.length) * 0.62));

      // Simple EMA 20 overlay
      var emaPts = [];
      var k = 2 / 21;
      var ema = Number(slice[0].close);
      slice.forEach(function (c, i) {
        ema = i === 0 ? Number(c.close) : Number(c.close) * k + ema * (1 - k);
        emaPts.push(xAt(i).toFixed(1) + ',' + yAt(ema).toFixed(1));
      });

      var gridHtml = [0.2, 0.5, 0.8].map(function (ratio) {
        var val = maxP - ratio * (maxP - minP);
        var y = (pyT + ratio * plotH).toFixed(1);
        return '<line x1="' + pxL + '" y1="' + y + '" x2="' + (W - pxR) + '" y2="' + y + '" stroke="var(--ac-border-hairline)" stroke-dasharray="3 4" />' +
          '<text x="' + (W - pxR + 6) + '" y="' + (Number(y) + 4) + '" fill="var(--ac-ink-3)" font-size="10" font-family="var(--ac-font-mono)">' + nfInt.format(Math.round(val)) + '</text>';
      }).join('');

      var candlesHtml = slice.map(function (c, i) {
        var x = xAt(i);
        var o = Number(c.open), cl = Number(c.close), hi = Number(c.high), lo = Number(c.low);
        var up = cl >= o;
        var col = up ? 'var(--ac-pos)' : 'var(--ac-neg)';
        var yH = yAt(hi), yL = yAt(lo), yTop = yAt(Math.max(o, cl)), yBot = yAt(Math.min(o, cl));
        var h = Math.max(1.5, yBot - yTop);
        return '<g class="lp-c-item" data-idx="' + i + '" style="--candle-i:' + i + '">' +
          '<line x1="' + x.toFixed(1) + '" y1="' + yH.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="1.3"/>' +
          '<rect x="' + (x - barW / 2).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + barW + '" height="' + h.toFixed(1) + '" fill="' + col + '" rx="1"/>' +
        '</g>';
      }).join('');

      svg.innerHTML = gridHtml +
        '<polyline class="lp-ema-line" fill="none" stroke="var(--ac-accent-gold)" stroke-width="1.8" points="' + emaPts.join(' ') + '" />' +
        candlesHtml;

      svg.querySelectorAll('.lp-c-item').forEach(function (g) {
        g.addEventListener('mouseenter', function () {
          var c = slice[Number(g.getAttribute('data-idx') || 0)];
          if (!c || !hoverEl) return;
          hoverEl.textContent = (c.date || c.time || '').slice(0, 10) +
            ' | O: ' + nfInt.format(Math.round(c.open)) +
            ' H: ' + nfInt.format(Math.round(c.high)) +
            ' L: ' + nfInt.format(Math.round(c.low)) +
            ' C: ' + nfInt.format(Math.round(c.close));
        });
      });
    });
  }

  // Napas Sektor (/api/sektor)
  function loadSectors() {
    var box = document.getElementById('lpSectorList');
    var countEl = document.getElementById('lpSectorBreadthCount');
    if (!box) return;
    fetchJson('/api/sektor').then(function (res) {
      sectorLoaded = true;
      var sectors = (res.ok && res.data && (res.data.groups || res.data.sectors || res.data.data)) || [];
      if (!Array.isArray(sectors) || !sectors.length) {
        box.innerHTML = '<div style="padding:20px; text-align:center; color:var(--ac-ink-3);">Ringkasan sektor tidak tersedia.</div>';
        return;
      }
      if (countEl) countEl.textContent = sectors.length + ' kelompok BEI';
      box.innerHTML = sectors.slice(0, 7).map(function (s, sIdx) {
        var name = s.group_name || s.sector || s.name || s.group_code || '-';
        var chg = s.avg_change_pct != null ? Number(s.avg_change_pct) : null;
        var clamped = Math.max(8, Math.min(100, Math.round(50 + (chg || 0) * 8)));
        var ret = chg != null ? ((chg >= 0 ? '+' : '') + nfDec.format(chg) + '%') : '-';
        var topBadge = s.top_ticker ? (' · ' + s.top_ticker) : '';
        return (
          '<div class="lp-bar-row">' +
            '<span class="lp-bar-label">' + escapeHtml(name + topBadge) + '</span>' +
            '<div class="lp-bar-track"><div class="lp-bar-fill" style="width:' + clamped + '%;--bar-i:' + sIdx + '"></div></div>' +
            '<span class="ac-num ' + (chg >= 0 ? 'ac-pos' : 'ac-neg') + '" style="font-weight:700;">' + escapeHtml(ret) + '</span>' +
          '</div>'
        );
      }).join('');
    });
  }

  // Position Sizing Calculator with micro number tween
  var prevNumericOut = { lots: 0, val: 0, risk: 0 };
  function animateNumberText(el, key, targetVal, formatter) {
    if (!el) return;
    var reduce = htmlEl.classList.contains('ac-motion-paused') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var startVal = Number(prevNumericOut[key]) || 0;
    prevNumericOut[key] = targetVal;
    if (reduce || Math.abs(targetVal - startVal) < 1) {
      el.textContent = formatter(targetVal);
      return;
    }
    var t0 = performance.now();
    var dur = 200;
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var cur = startVal + (targetVal - startVal) * eased;
      el.textContent = formatter(cur);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = formatter(targetVal);
    }
    requestAnimationFrame(frame);
  }

  function recalcSizing() {
    if (!window.ACSizing || typeof window.ACSizing.computePostCostSizing !== 'function') return;
    var modalIdr = Number(document.getElementById('calcModal')?.value || 0);
    var riskPct = Number(document.getElementById('calcRiskPct')?.value || 1);
    var entryPrice = Number(document.getElementById('calcEntry')?.value || 0);
    var stopLossPrice = Number(document.getElementById('calcSl')?.value || 0);
    var takeProfitPrice = Number(document.getElementById('calcTp')?.value || 0);
    var isFca = document.getElementById('calcBoard')?.value === 'fca';
    var buyFeePct = Number(document.getElementById('calcBuyFee')?.value || 0.15);
    var sellFeePct = Number(document.getElementById('calcSellFee')?.value || 0.25);

    var out = window.ACSizing.computePostCostSizing({
      modalIdr: modalIdr,
      riskPct: riskPct,
      entryPrice: entryPrice,
      stopLossPrice: stopLossPrice,
      takeProfitPrice: takeProfitPrice,
      isFca: isFca,
      buyFeePct: buyFeePct,
      sellFeePct: sellFeePct
    });

    var lotsEl = document.getElementById('calcOutLots');
    var valEl = document.getElementById('calcOutValue');
    var riskEl = document.getElementById('calcOutRiskIdr');
    var rrEl = document.getElementById('calcOutRr');
    var constraintEl = document.getElementById('calcConstraintBadge');
    var caveatEl = document.getElementById('calcCaveatBox');

    if (!out.valid) {
      if (lotsEl) lotsEl.textContent = '-';
      if (valEl) valEl.textContent = '-';
      if (riskEl) riskEl.textContent = '-';
      if (rrEl) rrEl.textContent = '-';
      if (constraintEl) constraintEl.textContent = 'Periksa Input';
      if (caveatEl) caveatEl.textContent = out.reason || 'Input belum valid.';
      return;
    }

    animateNumberText(lotsEl, 'lots', out.recommendedLots, function (v) { return nfInt.format(Math.round(v)) + ' Lot'; });
    animateNumberText(valEl, 'val', out.estimatedBuyValueIdr, function (v) { return formatRp(v); });
    animateNumberText(riskEl, 'risk', out.estimatedStopLossRiskIdr, function (v) { return formatRp(v); });

    if (rrEl) rrEl.textContent = out.rrNet != null ? ('1 : ' + nfDec.format(out.rrNet)) : '-';
    if (constraintEl) constraintEl.textContent = out.constraint || 'Budget Risiko';
    document.getElementById('calcOutExecEntry').textContent = formatRp(out.entryExecPx) + ' (Net ' + formatRp(out.entryAfterFee) + ')';
    document.getElementById('calcOutExecSl').textContent = formatRp(out.slExecPx) + ' (Net ' + formatRp(out.slAfterFee) + ')';
    document.getElementById('calcOutRiskShare').textContent = formatRp(out.riskPerShareNet);
    document.getElementById('calcOutBudget').textContent = formatRp(out.nominalRiskBudgetIdr);
    document.getElementById('calcOutRiskPctLabel').textContent = riskPct + '%';
    if (caveatEl) caveatEl.textContent = out.riskCaveat;
  }

  function syncPickToCalculator(pick) {
    if (!pick) return;
    var entry = Number(pick.entry || pick.last_price || pick.price || pick.close || 0);
    if (entry <= 0) return;
    var sl = Number(pick.sl || pick.stopLoss || Math.round(entry * 0.96));
    var tp = Number(pick.tp || pick.takeProfit || Math.round(entry * 1.09));
    document.getElementById('calcEntry').value = Math.round(entry);
    document.getElementById('calcSl').value = Math.round(sl);
    document.getElementById('calcTp').value = Math.round(tp);
    var lbl = document.getElementById('calcScenarioLabel');
    if (lbl) lbl.textContent = 'Skenario Aktif: ' + (pick.ticker || pick.symbol || 'Emiten BEI');
    recalcSizing();
  }

  document.getElementById('lpCalcForm')?.addEventListener('input', recalcSizing);
  document.getElementById('lpCalcForm')?.addEventListener('change', recalcSizing);
  document.querySelectorAll('.lp-preset-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.getElementById('calcEntry').value = btn.getAttribute('data-preset-entry');
      document.getElementById('calcSl').value = btn.getAttribute('data-preset-sl');
      document.getElementById('calcTp').value = btn.getAttribute('data-preset-tp');
      var lbl = document.getElementById('calcScenarioLabel');
      if (lbl) lbl.textContent = 'Skenario Aktif: ' + (btn.getAttribute('data-preset-ticker') || 'BEI');
      recalcSizing();
      var outCard = document.getElementById('lpCalcOutputCard');
      if (outCard && !htmlEl.classList.contains('ac-motion-paused')) {
        outCard.classList.remove('is-recalced');
        void outCard.offsetWidth;
        outCard.classList.add('is-recalced');
      }
    });
  });

  // Boot Landing Live Data
  function navigateProtectedFromLanding(routeHash, tickerCode) {
    var tk = tickerCode ? String(tickerCode).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    var targetUrl = '/app' + (tk ? ('?ticker=' + encodeURIComponent(tk)) : '') + '#' + String(routeHash || 'analisis-saham');
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    fetch('/api/reset-password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'session-status' }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, data: d }; });
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      if (res.ok && res.data && res.data.success === true) {
        if (res.data.isApproved === false || res.data.approval_status === 'pending') {
          window.location.href = '/masuk?status=pending&next=' + encodeURIComponent(targetUrl);
        } else {
          window.location.href = targetUrl;
        }
      } else {
        window.location.href = '/masuk?next=' + encodeURIComponent(targetUrl);
      }
    }).catch(function () {
      if (timer) clearTimeout(timer);
      window.location.href = '/masuk?next=' + encodeURIComponent(targetUrl);
    });
  }

  document.getElementById('lpOpenFullChartBtn')?.addEventListener('click', function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    var pickTicker = activeChartTicker || (selectedPick && (selectedPick.ticker || selectedPick.symbol)) || 'BBCA';
    navigateProtectedFromLanding('analisis-saham', pickTicker);
  });

  recalcSizing();
  Promise.all([
    fetchJson('/api/landing-snapshot'),
    fetchJson('/api/market/eod-status')
  ]).then(function (results) {
    var snapRes = results[0];
    var eodRes = results[1];
    if (snapRes.ok && snapRes.data) {
      snapshotData = snapRes.data.snapshot || snapRes.data;
      var uCount = (snapshotData.horizons && snapshotData.horizons.swing && snapshotData.horizons.swing.universe_count) ||
        snapshotData.universeCount || snapshotData.totalSymbols ||
        (snapshotData.top_picks && snapshotData.top_picks.length);
      var countEl = document.getElementById('lpUniverseCountVal');
      if (countEl && uCount) countEl.textContent = nfInt.format(Number(uCount)) + ' emiten';
      renderScreenerRows();
      renderPillarBreakdown(selectedPick);
    }
    var eod = (eodRes.ok && eodRes.data) || {};
    var eodDateEl = document.getElementById('lpEodDateVal');
    var freshEl = document.getElementById('lpDataFreshnessVal');
    var ctxTagEl = document.getElementById('lpDeskContextTag');
    var footLeftEl = document.getElementById('lpDeskFooterLeft');
    var eodDate = eod.canonical_eod_at || eod.data_as_of || (snapshotData && snapshotData.trade_date) || '-';
    if (eodDateEl) eodDateEl.textContent = String(eodDate).slice(0, 10);
    var statusText = (snapshotData && snapshotData.is_historical_snapshot) ? 'Arsip Historis' : 'EOD Terverifikasi';
    if (freshEl) freshEl.textContent = statusText;
    if (ctxTagEl) ctxTagEl.textContent = 'EOD ' + String(eodDate).slice(0, 10);
    if (footLeftEl && snapshotData && snapshotData.trade_date) {
      footLeftEl.textContent = 'Tanggal Sinyal: ' + String(snapshotData.trade_date).slice(0, 10) + ' · ' + statusText;
    }
    if (!sectorLoaded) {
      setTimeout(function () { if (!sectorLoaded) loadSectors(); }, 280);
    }
  });
})();
