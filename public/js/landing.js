/* Auto Cuan Landing Controller
   Fetches real production endpoints (/api/landing-snapshot, /api/chart, /api/sektor, /api/market/eod-status)
   with explicit trade-date disclosure and zero synthetic fallbacks. */
(function () {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function fmtRp(val) {
    if (val == null || val === '' || !Number.isFinite(Number(val))) return '-';
    return 'Rp ' + nfInt.format(Math.round(Number(val)));
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtDateId(iso) {
    if (!iso || typeof iso !== 'string') return '-';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    const p = iso.slice(0, 10).split('-');
    if (p.length !== 3) return iso;
    const m = parseInt(p[1], 10) - 1;
    return parseInt(p[2], 10) + ' ' + (months[m] || p[1]) + ' ' + p[0];
  }

  // Theme management
  const htmlEl = document.documentElement;
  const themeBtn = document.getElementById('lpThemeBtn');
  function applyTheme(t) {
    const mode = t === 'dark' ? 'dark' : 'light';
    htmlEl.setAttribute('data-theme', mode);
    try { localStorage.setItem('ac_theme', mode); } catch (_) {}
    if (themeBtn && window.ACIcons) {
      themeBtn.innerHTML = window.ACIcons.svg(mode === 'dark' ? 'sun' : 'moon', { size: 16 });
      themeBtn.setAttribute('aria-label', mode === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
    }
  }
  let initialTheme = 'light';
  try { initialTheme = localStorage.getItem('ac_theme') || 'light'; } catch (_) {}
  applyTheme(initialTheme);
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      applyTheme(htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  // Mobile navigation drawer
  const menuBtn = document.getElementById('lpMenuBtn');
  const drawer = document.getElementById('lpMobileDrawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const willOpen = drawer.hidden;
      drawer.hidden = !willOpen;
      menuBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        drawer.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  if (window.ACIcons) window.ACIcons.hydrate(document);

  // Desk Tabs (Screener / Chart / Sector)
  const tabBtns = document.querySelectorAll('[data-desk-tab]');
  const panels = {
    screener: document.getElementById('panelScreener'),
    chart: document.getElementById('panelChart'),
    sector: document.getElementById('panelSector')
  };
  let bbcaLoaded = false;
  let sectorLoaded = false;

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-desk-tab');
      tabBtns.forEach((b) => b.setAttribute('aria-selected', b === btn ? 'true' : 'false'));
      Object.keys(panels).forEach((k) => {
        if (panels[k]) panels[k].hidden = k !== target;
      });
      if (target === 'chart' && !bbcaLoaded) loadChartContext();
      if (target === 'sector' && !sectorLoaded) loadSectorContext();
    });
  });

  let landingSnapshot = null;
  let eodCanonicalDate = null;
  let currentHorizon = 'potensi_besok';
  const ledgerBody = document.getElementById('lpLedgerBody');
  const asOfPill = document.getElementById('deskAsOfPill');
  const freshNote = document.getElementById('deskFreshnessNote');
  const dateDisclosure = document.getElementById('deskComponentDates');

  function resolveHorizonRows(snapshot, horizonKey) {
    if (!snapshot) return [];
    if (snapshot.horizons && snapshot.horizons[horizonKey] && Array.isArray(snapshot.horizons[horizonKey].top5)) {
      return snapshot.horizons[horizonKey].top5.slice(0, 6);
    }
    if (horizonKey === 'short_swing' && Array.isArray(snapshot.top_picks)) {
      return snapshot.top_picks.slice(0, 6);
    }
    if (horizonKey === 'potensi_besok' && Array.isArray(snapshot.dt_signals)) {
      return snapshot.dt_signals.slice(0, 6);
    }
    return [];
  }

  function renderScreenerRows(horizonKey) {
    currentHorizon = horizonKey;
    if (!ledgerBody) return;
    if (!landingSnapshot) {
      ledgerBody.innerHTML = '<tr><td colspan="6">Snapshot EOD publik belum tersedia saat ini.</td></tr>';
      return;
    }

    const rows = resolveHorizonRows(landingSnapshot, horizonKey);
    const snapDate = landingSnapshot.trade_date || null;
    const snapDateLabel = fmtDateId(snapDate);
    const eodLabel = eodCanonicalDate ? fmtDateId(eodCanonicalDate) : snapDateLabel;
    const isSkewed = Boolean(eodCanonicalDate && snapDate && eodCanonicalDate > snapDate);
    const hMeta = landingSnapshot.horizons && landingSnapshot.horizons[horizonKey] ? landingSnapshot.horizons[horizonKey] : null;
    const pubCount = hMeta && hMeta.published_count != null ? hMeta.published_count : rows.length;
    const uniCount = hMeta && hMeta.universe_count != null ? hMeta.universe_count : null;

    if (asOfPill) asOfPill.textContent = 'Sesi EOD ' + snapDateLabel;
    if (freshNote) {
      freshNote.textContent = isSkewed
        ? ('Snapshot Screener per ' + snapDateLabel + ' (Candle DB: ' + eodLabel + ')')
        : (landingSnapshot.is_eod_final ? 'Final EOD ' + snapDateLabel : 'Data historis EOD');
    }
    if (dateDisclosure) {
      const uniText = uniCount != null ? (' | Lolos ' + nfInt.format(pubCount) + ' dari ' + nfInt.format(uniCount) + ' emiten') : '';
      dateDisclosure.innerHTML =
        '<span>Snapshot: <strong>' + escapeHtml(snapDateLabel) +
        '</strong> | Sesi Bursa Terbaru DB: <strong>' + escapeHtml(eodLabel) +
        '</strong>' + escapeHtml(uniText) + '</span>' +
        '<span>Bukan ajakan beli atau jual</span>';
    }

    if (!rows.length) {
      ledgerBody.innerHTML = '<tr><td colspan="6">Tidak ada kandidat terpublikasi pada horizon ini untuk sesi ' + escapeHtml(snapDateLabel) + '.</td></tr>';
      return;
    }

    ledgerBody.innerHTML = rows.map((row, idx) => {
      const ticker = escapeHtml(row.ticker || '-');
      const setup = escapeHtml(row.holding_label || row.machine || row.emiten || 'Analisis EOD');
      const chg = Number(row.change_pct);
      const chgText = row.change_pct != null && Number.isFinite(chg) ? ((chg >= 0 ? '+' : '') + nfDec.format(chg) + '%') : '-';
      const chgCls = Number.isFinite(chg) ? (chg >= 0 ? 'ac-pos' : 'ac-neg') : '';

      const entryPlan = row.entry_high != null ? Number(row.entry_high) : (row.entry != null ? Number(row.entry) : null);
      const sl = row.sl != null ? Number(row.sl) : null;
      const tp1 = row.tp != null ? Number(row.tp) : (row.tp1 != null ? Number(row.tp1) : null);
      const rrVal = row.rr != null ? Number(row.rr) : null;
      const rrLabel = row.rr != null && Number.isFinite(rrVal) ? ('1 : ' + nfDec.format(rrVal)) : '-';
      const isFca = Number.isFinite(entryPlan) && entryPlan > 0 && entryPlan < 50;
      const statusText = row.signal_age_label || row.status || 'EOD';
      const rowCls = idx >= 3 ? ' class="lp-row-mob-extra"' : '';

      return '<tr' + rowCls + '>' +
        '<td><div class="lp-ticker-cell"><span class="lp-ticker-code">' + ticker + '</span><span class="lp-ticker-sub">' + setup + '</span></div></td>' +
        '<td class="ac-num"><div>' + fmtRp(row.last_price) + '</div><div class="lp-ticker-sub ' + chgCls + '">' + chgText + '</div></td>' +
        '<td class="ac-num"><div>' + fmtRp(entryPlan) + '</div><div class="lp-ticker-sub">Beli maks</div></td>' +
        '<td class="ac-num"><div>SL ' + fmtRp(sl) + '</div><div class="lp-ticker-sub">TP1 ' + fmtRp(tp1) + '</div></td>' +
        '<td class="ac-num"><div><strong>' + rrLabel + '</strong></div><div style="margin-top:2px;"><span class="lp-badge lp-badge-warn">' + escapeHtml(statusText) + '</span></div></td>' +
        '<td><button type="button" class="lp-btn lp-btn-subtle lp-btn-sm" data-handoff-ticker="' + ticker + '" data-entry="' + (entryPlan || '') + '" data-sl="' + (sl || '') + '" data-tp="' + (tp1 || '') + '" data-fca="' + (isFca ? '1' : '0') + '">Uji Lot</button></td>' +
      '</tr>';
    }).join('');

    ledgerBody.querySelectorAll('[data-handoff-ticker]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = document.getElementById('calcTicker');
        const b = document.getElementById('calcBoard');
        const e = document.getElementById('calcEntry');
        const s = document.getElementById('calcSl');
        const tp = document.getElementById('calcTp');
        if (t) t.value = btn.getAttribute('data-handoff-ticker') || 'BBCA';
        if (b) b.value = btn.getAttribute('data-fca') === '1' ? 'fca' : 'regular';
        if (e && btn.getAttribute('data-entry')) e.value = btn.getAttribute('data-entry');
        if (s && btn.getAttribute('data-sl')) s.value = btn.getAttribute('data-sl');
        if (tp && btn.getAttribute('data-tp')) tp.value = btn.getAttribute('data-tp');
        recalcSizing();
        const calcSec = document.getElementById('kalkulatorLot');
        if (calcSec) calcSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  document.querySelectorAll('[data-horizon]').forEach((pill) => {
    pill.addEventListener('click', () => {
      const h = pill.getAttribute('data-horizon');
      document.querySelectorAll('[data-horizon]').forEach((p) => p.setAttribute('aria-pressed', p === pill ? 'true' : 'false'));
      renderScreenerRows(h);
    });
  });

  Promise.all([
    fetch('/api/landing-snapshot').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('/api/market/eod-status').then((r) => (r.ok ? r.json() : null)).catch(() => null)
  ]).then(([snapRes, eodRes]) => {
    eodCanonicalDate = eodRes && eodRes.success ? eodRes.data_as_of : null;
    if (snapRes && snapRes.success && snapRes.snapshot) {
      landingSnapshot = snapRes.snapshot;
      renderScreenerRows(currentHorizon);
    } else {
      if (asOfPill) asOfPill.textContent = eodCanonicalDate ? ('Candle EOD ' + fmtDateId(eodCanonicalDate)) : 'Snapshot tidak tersedia';
      if (dateDisclosure) dateDisclosure.innerHTML = '<span>Snapshot Screener publik belum tersedia di server saat ini.</span>';
      if (ledgerBody) ledgerBody.innerHTML = '<tr><td colspan="6">Data pratinjau Screener belum tersedia dari server.</td></tr>';
    }
  });

  // Load Chart Context SVG directly from /api/chart?ticker=BBCA
  function loadChartContext() {
    bbcaLoaded = true;
    const host = document.getElementById('lpChartSvgHost');
    const titleEl = document.getElementById('lpChartTitle');
    const asOfEl = document.getElementById('lpChartAsOf');
    const statsEl = document.getElementById('lpChartStats');
    fetch('/api/chart?ticker=BBCA')
      .then((r) => r.json())
      .then((data) => {
        if (!data || !data.success || !Array.isArray(data.candles) || !data.candles.length || !host) {
          if (asOfEl) asOfEl.textContent = 'Data grafik harian BBCA belum tersedia.';
          if (host) host.textContent = 'Grafik konteks belum tersedia dari server.';
          return;
        }
        const candles = data.candles.slice(-36);
        const last = candles[candles.length - 1];
        const prev = candles[candles.length - 2] || last;
        const pct = prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0;
        const statusTag = data.data_status === 'stale' ? ' [Tertunda]' : '';
        if (titleEl) titleEl.textContent = (data.ticker || 'BBCA') + ' (' + candles.length + ' Sesi Terakhir)';
        if (asOfEl) asOfEl.textContent = 'Penutupan EOD ' + fmtDateId(data.actual_data_date) + statusTag + ' · Total tersedia ' + nfInt.format(data.total_candles || candles.length) + ' bar';
        if (statsEl) {
          statsEl.innerHTML = '<strong>' + fmtRp(last.close) + '</strong> <span class="' + (pct >= 0 ? 'ac-pos' : 'ac-neg') + '">(' + (pct >= 0 ? '+' : '') + nfDec.format(pct) + '%)</span>';
        }

        const W = 560;
        const H = 220;
        const padL = 12;
        const padR = 58;
        const padT = 16;
        const padB = 26;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const ma20Val = data.metrics && Number.isFinite(Number(data.metrics.ma20)) ? Number(data.metrics.ma20) : null;
        const lows = candles.map((c) => Number(c.low));
        const highs = candles.map((c) => Number(c.high));
        if (ma20Val != null) { lows.push(ma20Val); highs.push(ma20Val); }
        const minLow = Math.min(...lows) * 0.992;
        const maxHigh = Math.max(...highs) * 1.008;
        const yPx = (v) => padT + ((maxHigh - v) / (maxHigh - minLow || 1)) * plotH;
        const step = plotW / candles.length;

        let svgBars = '';
        candles.forEach((c, idx) => {
          const x = padL + idx * step + step * 0.5;
          const up = Number(c.close) >= Number(c.open);
          const col = up ? 'var(--ac-pos)' : 'var(--ac-neg)';
          const yH = yPx(Number(c.high));
          const yL = yPx(Number(c.low));
          const yO = yPx(Number(c.open));
          const yC = yPx(Number(c.close));
          const bodyTop = Math.min(yO, yC);
          const bodyH = Math.max(2, Math.abs(yC - yO));
          const bw = Math.max(4, step * 0.54);
          svgBars += '<line x1="' + x.toFixed(1) + '" y1="' + yH.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + yL.toFixed(1) + '" stroke="' + col + '" stroke-width="1.3"/>';
          svgBars += '<rect x="' + (x - bw / 2).toFixed(1) + '" y="' + bodyTop.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bodyH.toFixed(1) + '" fill="' + col + '" rx="1"/>';
        });

        const gridLines = [0.2, 0.5, 0.8].map((r) => {
          const val = maxHigh - (maxHigh - minLow) * r;
          const yy = yPx(val);
          return '<line x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yy.toFixed(1) + '" stroke="var(--ac-border-hairline)" stroke-dasharray="3 3"/>' +
            '<text x="' + (W - padR + 6) + '" y="' + (yy + 4).toFixed(1) + '" fill="var(--ac-ink-3)" font-size="10" font-family="var(--ac-font-mono)">' + nfInt.format(Math.round(val)) + '</text>';
        }).join('');

        let maLine = '';
        if (ma20Val != null) {
          const yMa = Math.min(padT + plotH - 4, Math.max(padT + 4, yPx(ma20Val)));
          maLine = '<line x1="' + padL + '" y1="' + yMa.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yMa.toFixed(1) + '" stroke="var(--ac-brand)" stroke-width="1.2" stroke-dasharray="4 3"/>';
        }

        host.innerHTML =
          '<svg class="lp-svg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik candlestick harian BBCA 36 sesi">' +
            gridLines +
            maLine +
            svgBars +
            '<text x="' + padL + '" y="' + (H - 8) + '" fill="var(--ac-ink-3)" font-size="10" font-family="var(--ac-font-mono)">' + escapeHtml(candles[0].time) + '</text>' +
            '<text x="' + (W - padR - 64) + '" y="' + (H - 8) + '" fill="var(--ac-ink-3)" font-size="10" font-family="var(--ac-font-mono)">' + escapeHtml(last.time) + '</text>' +
          '</svg>';
      })
      .catch(() => {
        if (host) host.textContent = 'Grafik konteks gagal dimuat.';
      });
  }

  // Load Sector & Breadth Context directly from /api/sektor
  function loadSectorContext() {
    sectorLoaded = true;
    const body = document.getElementById('lpSectorBody');
    const summaryEl = document.getElementById('lpBreadthSummary');
    const dateNoteEl = document.getElementById('lpSectorDateNote');
    fetch('/api/sektor')
      .then((r) => r.json())
      .then((pub) => {
        const groups = Array.isArray(pub && pub.groups) ? pub.groups.slice() : [];
        groups.sort((a, b) => Number(b.avg_change_pct || -999) - Number(a.avg_change_pct || -999));
        const topGroups = groups.slice(0, 6);
        if (body) {
          if (!topGroups.length) {
            body.innerHTML = '<tr><td colspan="4">Data sektor belum tersedia dari server.</td></tr>';
          } else {
            body.innerHTML = topGroups.map((s) => {
              const avg = Number(s.avg_change_pct);
              const avgStr = s.avg_change_pct != null && Number.isFinite(avg) ? ((avg >= 0 ? '+' : '') + nfDec.format(avg) + '%') : '-';
              const cls = Number.isFinite(avg) ? (avg >= 0 ? 'ac-pos' : 'ac-neg') : '';
              const vr = Number(s.avg_volume_ratio);
              const volRatio = s.avg_volume_ratio != null && Number.isFinite(vr) ? nfDec.format(vr) + 'x' : '-';
              const count = s.stock_count != null ? s.stock_count : (s.member_count || 0);
              return '<tr>' +
                '<td><strong>' + escapeHtml(s.group_name || s.group_code || '-') + '</strong><div class="lp-ticker-sub">' + nfInt.format(count) + ' emiten di kelompok</div></td>' +
                '<td><strong>' + escapeHtml(s.top_ticker || '-') + '</strong></td>' +
                '<td class="ac-num ' + cls + '"><strong>' + avgStr + '</strong></td>' +
                '<td class="ac-num">' + volRatio + '</td>' +
              '</tr>';
            }).join('');
          }
        }
        if (summaryEl) {
          summaryEl.textContent = 'Menampilkan ' + topGroups.length + ' kelompok konglomerasi/sektor aktif dari total ' + groups.length + ' kelompok.';
        }
        if (dateNoteEl && pub && pub.meta && pub.meta.trading_date) {
          dateNoteEl.textContent = 'Basis metadata sektor: ' + fmtDateId(pub.meta.trading_date);
        }
      })
      .catch(() => {
        if (body) body.innerHTML = '<tr><td colspan="4">Gagal memuat data sektor.</td></tr>';
      });
  }

  // Sizing Calculator Live Computation
  function recalcSizing() {
    if (!window.ACSizing) return;
    const isFca = document.getElementById('calcBoard')?.value === 'fca';
    const res = window.ACSizing.computePostCostSizing({
      modalIdr: document.getElementById('calcModal')?.value,
      riskPct: document.getElementById('calcRiskPct')?.value,
      entryPrice: document.getElementById('calcEntry')?.value,
      stopLossPrice: document.getElementById('calcSl')?.value,
      takeProfitPrice: document.getElementById('calcTp')?.value,
      buyFeePct: document.getElementById('calcBuyFee')?.value,
      sellFeePct: document.getElementById('calcSellFee')?.value,
      isFca
    });

    const elLots = document.getElementById('resLots');
    const elBuy = document.getElementById('resBuyVal');
    const elRisk = document.getElementById('resRiskIdr');
    const elRr = document.getElementById('resRrNet');
    const elCons = document.getElementById('resConstraint');
    const elExecBuy = document.getElementById('resExecBuy');
    const elExecSl = document.getElementById('resExecSl');
    const elBudget = document.getElementById('resRiskBudget');

    if (!res.valid) {
      if (elLots) elLots.textContent = '-';
      if (elBuy) elBuy.textContent = '-';
      if (elRisk) elRisk.textContent = '-';
      if (elRr) elRr.textContent = '-';
      if (elCons) elCons.textContent = res.reason;
      return;
    }

    if (elLots) elLots.textContent = nfInt.format(res.recommendedLots) + ' Lot (' + nfInt.format(res.sharesCount) + ' lbr)';
    if (elBuy) elBuy.textContent = fmtRp(res.estimatedBuyValueIdr);
    if (elRisk) elRisk.textContent = fmtRp(res.estimatedStopLossRiskIdr);
    if (elRr) elRr.textContent = res.rrNet != null ? ('1 : ' + nfDec.format(res.rrNet)) : '-';
    if (elCons) elCons.textContent = res.constraint;
    if (elExecBuy) elExecBuy.textContent = fmtRp(res.entryExecPx);
    if (elExecSl) elExecSl.textContent = fmtRp(res.slExecPx);
    if (elBudget) elBudget.textContent = fmtRp(res.nominalRiskBudgetIdr);
  }

  const form = document.getElementById('lpSizingForm');
  if (form) {
    form.addEventListener('input', recalcSizing);
    form.addEventListener('change', recalcSizing);
    recalcSizing();
  }
})();
