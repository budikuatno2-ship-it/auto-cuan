/* Auto Cuan Editorial Dashboard Desk (4R-B: ECharts IHSG, Top 5 Lineage, Riwayat, Catatan Admin, Sektor & Flow). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID');
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const HORIZONS = [
    { id: 'potensi_besok_1_5h', label: 'Potensi Besok (1-5H)' },
    { id: 'short_swing_3_10h', label: 'Short Swing (3-10H)' },
    { id: 'swing_7_30h', label: 'Swing (7-30H)' }
  ];

  let hostRef = null;
  let navigateFn = null;
  let appStateRef = null;
  let ihsgChart = null;
  let resizeObs = null;

  const state = {
    loading: false,
    error: null,
    horizon: 'short_swing_3_10h',
    dashboard: null,
    top5: null,
    history: null,
    notes: null
  };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtRp(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    return 'Rp ' + nfInt.format(Math.round(Number(v)));
  }

  function fmtTurnover(v) {
    if (v == null || !Number.isFinite(Number(v)) || Number(v) <= 0) return '-';
    const b = Number(v) / 1e12;
    if (b >= 1) return 'Rp ' + nfDec.format(b) + ' T';
    return 'Rp ' + nfInt.format(Math.round(Number(v) / 1e9)) + ' M';
  }

  function destroyChart() {
    if (resizeObs) {
      try { resizeObs.disconnect(); } catch (_) {}
      resizeObs = null;
    }
    if (ihsgChart) {
      try { ihsgChart.dispose(); } catch (_) {}
      ihsgChart = null;
    }
  }

  async function loadAllData() {
    state.loading = true;
    state.error = null;
    render();
    try {
      const [dRes, tRes, hRes, nRes] = await Promise.all([
        fetch('/api/workspace/dashboard').then((r) => r.json().then((d) => ({ ok: r.ok, status: r.status, d }))),
        fetch('/api/workspace/top5?horizon=' + encodeURIComponent(state.horizon)).then((r) => r.json().then((d) => ({ ok: r.ok, status: r.status, d }))),
        fetch('/api/workspace/top5-history').then((r) => r.json().then((d) => ({ ok: r.ok, status: r.status, d }))),
        fetch('/api/workspace/catatan-admin').then((r) => r.json().then((d) => ({ ok: r.ok, status: r.status, d })))
      ]);
      if (!dRes.ok) {
        state.error = dRes.d?.message || dRes.d?.error || ('Gagal memuat dashboard (' + dRes.status + ')');
      } else {
        state.dashboard = dRes.d;
        state.top5 = tRes.ok ? tRes.d : null;
        state.history = hRes.ok ? hRes.d : null;
        state.notes = nRes.ok ? nRes.d : null;
      }
    } catch (err) {
      state.error = String((err && err.message) || err);
    }
    state.loading = false;
    if (!hostRef || !hostRef.isConnected) return;
    render();
  }

  async function switchHorizon(nextHorizon) {
    state.horizon = nextHorizon;
    const r = await fetch('/api/workspace/top5?horizon=' + encodeURIComponent(nextHorizon));
    if (r.ok && hostRef && hostRef.isConnected) {
      state.top5 = await r.json();
      render();
    }
  }

  async function renderIhsgChart() {
    const box = hostRef?.querySelector('#dashIhsgChartBox');
    const candles = state.dashboard?.ihsg?.candles || [];
    if (!box || !candles.length) return;
    if (root.ACVendorLoader?.loadECharts) {
      await root.ACVendorLoader.loadECharts();
    }
    if (!root.echarts || !hostRef || !hostRef.isConnected || !box.isConnected) return;
    destroyChart();

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textCol = isDark ? '#C5CED6' : '#243038';
    const gridCol = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(14,25,34,0.08)';
    const lineCol = '#0E6650';
    const areaTop = isDark ? 'rgba(25,164,122,0.28)' : 'rgba(14,102,80,0.22)';

    ihsgChart = root.echarts.init(box);
    ihsgChart.setOption({
      animation: false,
      grid: { left: 56, right: 16, top: 18, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (val) => val != null ? nfDec.format(Number(val)) : '-'
      },
      xAxis: {
        type: 'category',
        data: candles.map((c) => c.time),
        axisLabel: { color: textCol, fontSize: 10 },
        axisLine: { lineStyle: { color: gridCol } }
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { color: textCol, fontSize: 10, formatter: (v) => nfInt.format(Math.round(v)) },
        splitLine: { lineStyle: { color: gridCol } }
      },
      series: [{
        name: 'IHSG Close',
        type: 'line',
        data: candles.map((c) => c.close),
        showSymbol: false,
        smooth: false,
        lineStyle: { color: lineCol, width: 2 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: areaTop },
              { offset: 1, color: 'rgba(14,102,80,0.01)' }
            ]
          }
        }
      }]
    });

    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => {
        try { ihsgChart && ihsgChart.resize(); } catch (_) {}
      });
      resizeObs.observe(box);
    }
  }

  function openChartForTicker(ticker, horizon) {
    if (!ticker) return;
    if (appStateRef) appStateRef.ticker = ticker;
    if (typeof navigateFn === 'function') {
      navigateFn('analisis-saham', { ticker, horizon: horizon || '' });
    }
  }

  function render() {
    if (!hostRef) return;
    if (state.loading && !state.dashboard) {
      hostRef.innerHTML = '<div class="ac-panel">Memuat ringkasan pasar BEI, IHSG, dan Top 5 Radar...</div>';
      return;
    }
    if (state.error) {
      hostRef.innerHTML =
        '<div class="ac-panel">' +
          '<h2>Ringkasan Pasar Tidak Tersedia</h2>' +
          '<p style="color:var(--ac-ink-2);">' + esc(state.error) + '</p>' +
          '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="dashRetryBtn">Muat Ulang Dashboard</button>' +
        '</div>';
      hostRef.querySelector('#dashRetryBtn')?.addEventListener('click', loadAllData);
      return;
    }

    const d = state.dashboard || {};
    const ihsg = d.ihsg || {};
    const br = d.breadth || {};
    const fr = d.freshness || {};
    const top5 = state.top5 || {};
    const picks = top5.picks || [];
    const displayTop5 = picks.length ? picks : (Array.isArray(top5.archivePreview) ? top5.archivePreview : []);
    const histRows = (state.history && state.history.rows) || [];
    const notesList = (state.notes && state.notes.notes) || [];
    const sectors = d.sectors || [];
    const ffTop = d.foreignFlowTop || [];
    const isBlockedTop5 = top5.dataStatus === 'BLOCKED';
    const isRedacted = Boolean(top5.planRedactedForTier);

    hostRef.innerHTML =
      '<div class="ac-editorial-head">' +
        '<div>' +
          '<h1>Meja Pasar BEI</h1>' +
          '<p class="ac-editorial-sub">Ringkasan IHSG (konteks non-sinyal), keluasan pasar, Radar Top 5 resmi, Catatan Admin aktif, dan rotasi sektor.</p>' +
        '</div>' +
        '<div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">' +
          '<span class="ac-pill ac-pill-neutral">IHSG EOD: ' + esc(fr.ihsgAsOf || '-') + '</span>' +
          '<span class="ac-pill ac-pill-neutral">DB Saham: ' + esc(fr.dbHistoryAsOf || '-') + '</span>' +
          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="dashGoScreenerBtn">Buka Screener</button>' +
          '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="dashGoChartBtn">Buka Chart ' + esc(appStateRef?.ticker || 'BBCA') + '</button>' +
        '</div>' +
      '</div>' +

      (fr.skewDetected && fr.skewDisclosure
        ? '<div class="ac-disclosure-bar" data-testid="dash-skew-disclosure"><strong>Kejujuran Tanggal Data:</strong> ' + esc(fr.skewDisclosure) + '</div>'
        : '') +

      '<section class="ac-ledger-strip" aria-label="Ringkasan Pasar BEI">' +
        '<div class="ac-ledger-cell">' +
          '<div class="ac-ledger-k">Indeks Harga (IHSG)</div>' +
          '<div class="ac-ledger-v">' + (ihsg.close != null ? nfDec.format(ihsg.close) : '-') + '</div>' +
          '<div class="ac-ledger-note ' + ((ihsg.changePct || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' +
            (ihsg.changePct != null ? ((ihsg.changePct >= 0 ? '+' : '') + nfDec.format(ihsg.changePct) + '% · ') : '') +
            esc(ihsg.asOf || '-') +
          '</div>' +
        '</div>' +
        '<div class="ac-ledger-cell">' +
          '<div class="ac-ledger-k">Breadth Emiten</div>' +
          '<div class="ac-ledger-v">' + nfInt.format(br.gainers || 0) + ' Naik / ' + nfInt.format(br.losers || 0) + ' Turun</div>' +
          '<div class="ac-ledger-note">Dari ' + nfInt.format(br.universeTotal || 0) + ' emiten (' + esc(br.asOf || '-') + ')</div>' +
        '</div>' +
        '<div class="ac-ledger-cell">' +
          '<div class="ac-ledger-k">Nilai Transaksi Harian</div>' +
          '<div class="ac-ledger-v">' + fmtTurnover(br.totalTurnoverIdr) + '</div>' +
          '<div class="ac-ledger-note">Agregat EOD saham tercatat</div>' +
        '</div>' +
        '<div class="ac-ledger-cell">' +
          '<div class="ac-ledger-k">Status Radar Top 5</div>' +
          '<div class="ac-ledger-v">' + esc(top5.dataStatus || '-') + '</div>' +
          '<div class="ac-ledger-note">Tanggal sinyal: ' + esc(top5.tradeDate || '-') + '</div>' +
        '</div>' +
      '</section>' +

      '<section class="ac-panel" style="margin-bottom:16px;">' +
        '<div class="ac-panel-head">' +
          '<div><h2>Grafik Pergerakan IHSG (Non-Sinyal)</h2><div style="font-size:0.78rem; color:var(--ac-ink-3);">Konteks indeks BEI, tanpa rekomendasi beli/jual otomatis.</div></div>' +
          '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' +
            '<span class="ac-pill ac-pill-info">' + esc(ihsg.trendLabel || 'IHSG') + '</span>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="dashGoIhsgChartBtn" data-dash-chart="IHSG">Buka Chart IHSG</button>' +
          '</div>' +
        '</div>' +
        (ihsg.available && (ihsg.candles || []).length
          ? '<div class="ac-viz-box" id="dashIhsgChartBox" role="region" aria-label="Grafik garis IHSG harian non-sinyal"></div>'
          : '<div class="ac-cw-unavailable">Data IHSG historis belum tersedia dari basis data lokal.</div>') +
      '</section>' +

      '<section class="ac-panel" style="margin-bottom:16px;" id="dashTop5Section">' +
        '<div class="ac-panel-head">' +
          '<div>' +
            '<h2>Top 5 Radar Terkurasi</h2>' +
            '<div style="font-size:0.78rem; color:var(--ac-ink-3);">Kandidat diseleksi ketat dari induk Top 20 ke 3 horizon (' + nfInt.format(top5.lineage?.parentTop20Count || 0) + ' induk Top 20, ' + nfInt.format(top5.lineage?.excludedOutOfTop20Count || 0) + ' di luar induk dikeluarkan).</div>' +
          '</div>' +
          '<div class="ac-seg-group" role="group" aria-label="Filter Horizon Top 5">' +
            HORIZONS.map((h) => '<button type="button" class="ac-seg-btn" data-top5-horizon="' + h.id + '" aria-pressed="' + (state.horizon === h.id) + '">' + esc(h.label) + '</button>').join('') +
          '</div>' +
        '</div>' +
        (isBlockedTop5
          ? '<div class="ac-disclosure-bar" style="background:var(--ac-warn-soft); color:var(--ac-warn);"><strong>Publikasi Top 5 Tertahan (' + esc((top5.blockReasons || []).join(', ') || 'BLOCKED') + '):</strong> Kandidat di bawah merupakan pratinjau snapshot arsip ' + esc(top5.tradeDate || '-') + ' dan tidak berstatus sinyal aktif eksekusi.</div>'
          : '') +
        (isRedacted
          ? '<div class="ac-disclosure-bar"><strong>Mode Akun Free:</strong> Kode emiten &amp; horizon ditampilkan terbatas. Detail harga Entry, Stop Loss, Target Profit, dan R:R terbuka pada paket PRO/VIP/Admin.</div>'
          : '') +
        '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Daftar Kandidat Top 5 Radar">' +
          '<table class="ac-data-grid">' +
            '<thead><tr><th>Emiten</th><th>Horizon</th><th>Status</th><th class="ac-num">Harga</th><th class="ac-num">Area Beli</th><th class="ac-num">SL</th><th class="ac-num">TP1</th><th class="ac-num">R:R</th><th>Aksi</th></tr></thead>' +
            '<tbody>' +
              (displayTop5.length
                ? displayTop5.map((p) => {
                    const isArch = Boolean(p.isArchivePreview || !picks.length);
                    return '<tr data-open-chart="' + esc(p.ticker) + '">' +
                      '<td><strong>' + esc(p.ticker) + '</strong><div style="font-size:0.72rem; color:var(--ac-ink-3);">' + esc(String(p.companyName || '').slice(0, 22)) + '</div></td>' +
                      '<td><span class="ac-pill ac-pill-neutral">' + esc(p.horizon) + '</span></td>' +
                      '<td><span class="ac-pill ' + (!isArch && p.canonicalPlan?.actionable ? 'ac-pill-ok' : 'ac-pill-warn') + '">' + esc(isArch ? 'ARSIP' : (p.canonicalPlan?.actionabilityState || p.readiness || '-')) + '</span></td>' +
                      '<td class="ac-num">' + fmtRp(p.lastPrice) + '</td>' +
                      '<td class="ac-num">' + (p.planRedactedForTier ? 'PRO+' : (fmtRp(p.entry_low) + ' - ' + fmtRp(p.entry_high))) + '</td>' +
                      '<td class="ac-num ac-neg">' + (p.planRedactedForTier ? 'PRO+' : fmtRp(p.sl)) + '</td>' +
                      '<td class="ac-num ac-pos">' + (p.planRedactedForTier ? 'PRO+' : fmtRp(p.tp1)) + '</td>' +
                      '<td class="ac-num">' + (p.planRedactedForTier ? 'PRO+' : (p.rr != null ? '1:' + nfDec.format(p.rr) : '-')) + '</td>' +
                      '<td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-dash-chart="' + esc(p.ticker) + '">Chart</button></td>' +
                    '</tr>';
                  }).join('')
                : '<tr><td colspan="9">Belum ada kandidat Top 5 terverifikasi pada horizon ini.</td></tr>') +
            '</tbody>' +
          '</table>' +
        '</div>' +
      '</section>' +

      '<div class="ac-split-62-38">' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Catatan Admin Aktif</h2><span class="ac-pill ac-pill-brand">' + nfInt.format(state.notes?.activeCount || 0) + ' Aktif</span></div>' +
          (notesList.length
            ? notesList.map((n) =>
                '<div class="ac-cw-card" style="margin-bottom:8px;">' +
                  '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
                    '<strong>' + esc(n.ticker) + ' · ' + esc(n.style === 'daytrade' ? 'DayTrade' : 'Swing') + '</strong>' +
                    '<span class="ac-pill ac-pill-info">' + esc(n.status) + '</span>' +
                  '</div>' +
                  '<p style="margin:6px 0; font-size:0.82rem; color:var(--ac-ink-2);">' + esc(n.reason || '') + '</p>' +
                  '<div style="display:flex; justify-content:space-between; align-items:center; font-size:0.78rem; flex-wrap:wrap; gap:6px;">' +
                    '<span class="ac-num">Pantau: ' + fmtRp(n.zone_lo) + ' - ' + fmtRp(n.zone_hi) + ' · TP: ' + fmtRp(n.target) + ' · Risiko: ' + fmtRp(n.risk_limit) + '</span>' +
                    '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-dash-chart="' + esc(n.ticker) + '">Cek di Chart</button>' +
                  '</div>' +
                '</div>'
              ).join('')
            : '<p style="color:var(--ac-ink-2); margin:0;">Belum ada Catatan Admin aktif saat ini.</p>') +
        '</section>' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Rotasi Sektor &amp; Grup</h2><span class="ac-pill ac-pill-neutral">' + nfInt.format(sectors.length) + ' Grup</span></div>' +
          '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Rotasi Sektor dan Grup Konglomerasi" style="max-height:280px;">' +
            '<table class="ac-data-grid">' +
              '<thead><tr><th>Grup</th><th>Top</th><th class="ac-num">Avg %</th><th class="ac-num">Net Flow</th></tr></thead>' +
              '<tbody>' +
                (sectors.length
                  ? sectors.map((s) =>
                      '<tr>' +
                        '<td><strong>' + esc(s.name) + '</strong></td>' +
                        '<td class="ac-nowrap">' + (s.topTicker ? '<button type="button" class="ac-sort-btn ac-nowrap" data-dash-chart="' + esc(s.topTicker) + '">' + esc(s.topTicker) + '</button>' : '-') + '</td>' +
                        '<td class="ac-num ' + ((s.avgChangePct || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + (s.avgChangePct != null ? nfDec.format(s.avgChangePct) + '%' : '-') + '</td>' +
                        '<td class="ac-num">' + (s.netFlow ? ('Rp ' + Math.round(s.netFlow / 1e9) + ' M') : '-') + '</td>' +
                      '</tr>'
                    ).join('')
                  : '<tr><td colspan="4">Data grup sektor belum tersedia.</td></tr>') +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</section>' +
      '</div>' +

      '<div class="ac-split-55-45">' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Riwayat Top 5 Terarsip</h2><span class="ac-pill ac-pill-neutral">' + nfInt.format(histRows.length) + ' Catatan</span></div>' +
          '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Riwayat Top 5 Terarsip" style="max-height:260px;">' +
            '<table class="ac-data-grid">' +
              '<thead><tr><th>Tanggal</th><th>Emiten</th><th>Status</th><th class="ac-num">Entry</th><th class="ac-num">Hasil %</th></tr></thead>' +
              '<tbody>' +
                (histRows.length
                  ? histRows.slice(0, 12).map((r) =>
                      '<tr>' +
                        '<td class="ac-nowrap">' + esc(r.tradeDate || '-') + '</td>' +
                        '<td class="ac-nowrap"><button type="button" class="ac-sort-btn ac-nowrap" data-dash-chart="' + esc(r.ticker) + '">' + esc(r.ticker) + '</button></td>' +
                        '<td><span class="ac-pill ac-pill-neutral">' + esc(r.status) + '</span></td>' +
                        '<td class="ac-num">' + (r.planRedactedForTier ? 'PRO+' : fmtRp(r.entry_high)) + '</td>' +
                        '<td class="ac-num">' + (r.returnPct != null ? nfDec.format(r.returnPct) + '%' : '-') + '</td>' +
                      '</tr>'
                    ).join('')
                  : '<tr><td colspan="5">Riwayat picks harian kosong.</td></tr>') +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</section>' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Ringkasan Arus Asing &amp; Watchlist</h2>' +
            (d.watchlist?.isPersonalWatchlist
              ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="dashGoWatchlistBtn">Watchlist (' + nfInt.format(d.watchlist.count || 0) + ')</button>'
              : '<span class="ac-pill ac-pill-neutral">BEI EOD</span>') +
          '</div>' +
          (d.watchlist?.isPersonalWatchlist && Array.isArray(d.watchlist.items) && d.watchlist.items.length
            ? '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Watchlist Pribadi" style="margin-bottom:10px;max-height:155px;"><table class="ac-data-grid is-compact" data-testid="dash-personal-watchlist"><thead><tr><th>Watchlist: ' + esc(d.watchlist.listName) + '</th><th class="ac-num">Harga EOD</th><th class="ac-num">Target</th></tr></thead><tbody>' +
              d.watchlist.items.slice(0, 6).map((w) => '<tr><td><button type="button" class="ac-sort-btn" data-dash-chart="' + esc(w.ticker) + '">' + esc(w.ticker) + '</button></td><td class="ac-num">' + fmtRp(w.close) + '</td><td class="ac-num">' + (w.targetPrice != null ? fmtRp(w.targetPrice) : '-') + '</td></tr>').join('') +
              '</tbody></table></div>'
            : '') +
          '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Ringkasan Arus Asing" style="max-height:220px;">' +
            '<table class="ac-data-grid">' +
              '<thead><tr><th>Emiten</th><th>Tanggal</th><th class="ac-num">Net Asing</th></tr></thead>' +
              '<tbody>' +
                (ffTop.length
                  ? ffTop.map((f) =>
                      '<tr>' +
                        '<td><button type="button" class="ac-sort-btn" data-dash-chart="' + esc(f.ticker) + '">' + esc(f.ticker) + '</button></td>' +
                        '<td>' + esc(f.asOf || '-') + '</td>' +
                        '<td class="ac-num ' + (f.foreignNet >= 0 ? 'ac-pos' : 'ac-neg') + '">Rp ' + nfInt.format(Math.round(f.foreignNet / 1e9)) + ' M</td>' +
                      '</tr>'
                    ).join('')
                  : '<tr><td colspan="3">Data ringkasan arus asing belum tersedia.</td></tr>') +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</section>' +
      '</div>';

    hostRef.querySelector('#dashGoScreenerBtn')?.addEventListener('click', () => navigateFn?.('screener'));
    hostRef.querySelector('#dashGoWatchlistBtn')?.addEventListener('click', () => navigateFn?.('watchlist'));
    hostRef.querySelector('#dashGoChartBtn')?.addEventListener('click', () => openChartForTicker(appStateRef?.ticker || 'BBCA'));
    hostRef.querySelectorAll('[data-top5-horizon]').forEach((b) => {
      b.addEventListener('click', () => switchHorizon(b.getAttribute('data-top5-horizon')));
    });
    hostRef.querySelectorAll('[data-dash-chart]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        openChartForTicker(b.getAttribute('data-dash-chart'), state.horizon);
      });
    });

    renderIhsgChart();
  }

  root.ACDashboardDesk = {
    mount: function (el, appState, navigate) {
      hostRef = el;
      appStateRef = appState;
      navigateFn = navigate;
      return loadAllData();
    },
    unmount: function () {
      destroyChart();
      if (hostRef) { try { hostRef.innerHTML = ''; } catch (_) {} }
      hostRef = null;
    }
  };
})(window);
