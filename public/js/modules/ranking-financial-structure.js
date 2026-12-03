'use strict';
(function (root) {
  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function chartInk() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      dark,
      text: dark ? '#DDE5E1' : '#171D1B',
      muted: dark ? '#9BA8A3' : '#525F5A',
      grid: dark ? 'rgba(255,255,255,0.08)' : '#E4E2D8',
      pos: dark ? '#3DC79B' : '#0E6650',
      accent: dark ? '#589DF0' : '#1E5288',
      highlight: dark ? '#D4A843' : '#8A5300'
    };
  }

  let finChart = null;
  let finThemeObs = null;
  let mktChart = null;
  let mktThemeObs = null;
  const rkState = { sort: 'valueM', dir: 'desc', q: '', sector: '', page: 1, selected: null };
  const finState = { tab: 'income_statement', view: 'quarterly' };
  const FIN_TICKER_OPTIONS = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII', 'ADRO', 'BREN', 'AMMN', 'KLBF', 'ICBP'];

  function formatCompactMarketCap(miliarVal) {
    if (miliarVal == null || !Number.isFinite(Number(miliarVal))) return '-';
    const n = Number(miliarVal);
    if (Math.abs(n) >= 1000) return 'Rp ' + nfDec.format(n / 1000) + ' T';
    return 'Rp ' + nfDec.format(n) + ' M';
  }

  async function renderRanking(container, appState, navigate, setTicker) {
    container.innerHTML = '<section class="ac-panel"><p>Memuat pemeringkatan emiten BEI...</p></section>';
    const r = await fetch(`/api/workspace/ranking?sort=${encodeURIComponent(rkState.sort)}&dir=${encodeURIComponent(rkState.dir)}&q=${encodeURIComponent(rkState.q)}&sector=${encodeURIComponent(rkState.sector)}&page=${rkState.page}&limit=50`);
    if (!r.ok) { container.innerHTML = `<section class="ac-panel"><h1>Ranking</h1><p>Error ${r.status}</p></section>`; return; }
    const d = await r.json();
    const rows = d.rows || [];
    if (!rkState.selected || !rows.some((x) => x.ticker === rkState.selected.ticker)) {
      rkState.selected = rows[0] || null;
    }

    container.innerHTML =
      `<div data-testid="module-ranking">` +
        `<header class="ac-editorial-head">` +
          `<div><h1>Ranking Emiten BEI (${nfInt.format(d.totalCount)} Saham)</h1><p class="ac-editorial-sub">Basis data ${esc(d.asOf || '-')} · Peringkat standar dengan penanda seri (TIE) · ${esc(d.unitNote)}</p></div>` +
          `<div class="ac-grid-controls">` +
            `<input type="search" class="ac-input" id="rkSearchInp" aria-label="Cari kode atau nama emiten" value="${esc(rkState.q)}" placeholder="Cari kode..." style="width:160px;">` +
            `<select class="ac-select" id="rkSortSel" aria-label="Urutkan berdasarkan metrik" style="width:170px;">` +
              [['valueM', 'Nilai Transaksi (M)'], ['changePct', 'Perubahan %'], ['freeFloatPct', 'Free Float %'], ['investorCount', 'Pemegang KSEI'], ['close', 'Harga']].map(([k, l]) => `<option value="${k}" ${rkState.sort === k ? 'selected' : ''}>${l}</option>`).join('') +
            `</select>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="rkDirBtn">${rkState.dir === 'desc' ? 'Tertinggi Dulu' : 'Terendah Dulu'}</button>` +
          `</div>` +
        `</header>` +

        `<div class="ac-split-main-drawer">` +
          `<div>` +
            `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Tabel ranking emiten BEI"><table class="ac-data-grid is-compact"><thead><tr><th class="ac-sticky-col"># Rank · Kode</th><th>Sektor</th><th class="ac-num">Harga</th><th class="ac-num">%</th><th class="ac-num">Nilai (M)</th><th class="ac-num">Free Float</th></tr></thead><tbody>` +
              rows.map((x) => `<tr data-rk-pick="${esc(x.ticker)}" aria-selected="${rkState.selected?.ticker === x.ticker}"><td class="ac-sticky-col"><strong>#${x.rank}</strong> ${x.tied ? '<span class="ac-pill ac-pill-neutral">TIE</span> ' : ''}<strong>${esc(x.ticker)}</strong></td><td>${esc(x.sector || '-')}</td><td class="ac-num">Rp ${x.close != null ? nfInt.format(x.close) : '-'}</td><td class="ac-num ${(x.changePct || 0) >= 0 ? 'ac-pos' : 'ac-neg'}">${x.changePct != null ? ((x.changePct >= 0 ? '+' : '') + nfDec.format(x.changePct) + '%') : '-'}</td><td class="ac-num">${x.valueM != null ? nfDec.format(x.valueM) + ' M' : '-'}</td><td class="ac-num">${x.freeFloatPct != null ? nfDec.format(x.freeFloatPct) + '%' : '-'}</td></tr>`).join('') +
            `</tbody></table></div>` +
            `<div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;">` +
              `<span style="font-size:0.8125rem;color:var(--ac-ink-2);">Halaman ${d.page} · Menampilkan ${rows.length} dari ${nfInt.format(d.totalCount)} emiten</span>` +
              `<div style="display:flex;gap:8px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="rkPrevBtn" ${d.page <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="rkNextBtn" ${d.page * d.limit >= d.totalCount ? 'disabled' : ''}>Berikutnya</button></div>` +
            `</div>` +
          `</div>` +
          `<aside class="ac-inspector-panel">` +
            (rkState.selected
              ? `<h2 style="margin-top:0;">${esc(rkState.selected.ticker)} · Peringkat #${rkState.selected.rank}</h2>` +
                `<p style="font-size:0.8125rem;color:var(--ac-ink-2);">${esc(rkState.selected.name)} (${esc(rkState.selected.board)})</p>` +
                `<div class="ac-cw-plan-grid" style="margin-bottom:10px;"><div>Sektor</div><div><strong>${esc(rkState.selected.sector)}</strong></div><div>Harga</div><div><strong>Rp ${rkState.selected.close != null ? nfInt.format(rkState.selected.close) : '-'}</strong></div><div>Nilai Transaksi</div><div><strong>${rkState.selected.valueM != null ? nfDec.format(rkState.selected.valueM) + ' M' : '-'}</strong></div><div>Free Float</div><div><strong>${rkState.selected.freeFloatPct != null ? nfDec.format(rkState.selected.freeFloatPct) + '%' : '-'}</strong></div></div>` +
                `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="rkGoChartBtn">Buka Chart ${esc(rkState.selected.ticker)}</button>`
              : '<p>Pilih baris peringkat.</p>') +
          `</aside>` +
        `</div>` +
      `</div>`;

    container.querySelector('#rkSearchInp')?.addEventListener('input', (e) => { rkState.q = e.target.value; rkState.page = 1; renderRanking(container, appState, navigate, setTicker); container.querySelector('#rkSearchInp')?.focus(); });
    container.querySelector('#rkSortSel')?.addEventListener('change', (e) => { rkState.sort = e.target.value; rkState.page = 1; renderRanking(container, appState, navigate, setTicker); });
    container.querySelector('#rkDirBtn')?.addEventListener('click', () => { rkState.dir = rkState.dir === 'desc' ? 'asc' : 'desc'; renderRanking(container, appState, navigate, setTicker); });
    container.querySelector('#rkPrevBtn')?.addEventListener('click', () => { rkState.page = Math.max(1, rkState.page - 1); renderRanking(container, appState, navigate, setTicker); });
    container.querySelector('#rkNextBtn')?.addEventListener('click', () => { rkState.page += 1; renderRanking(container, appState, navigate, setTicker); });
    container.querySelectorAll('[data-rk-pick]').forEach((tr) => tr.addEventListener('click', () => {
      rkState.selected = rows.find((x) => x.ticker === tr.getAttribute('data-rk-pick')) || null;
      if (rkState.selected) setTicker(rkState.selected.ticker);
      renderRanking(container, appState, navigate, setTicker);
    }));
    container.querySelector('#rkGoChartBtn')?.addEventListener('click', () => {
      if (rkState.selected) setTicker(rkState.selected.ticker);
      navigate('analisis-saham');
    });
  }

  function renderFinTickerControlsHtml(activeTk) {
    const opts = Array.from(new Set([activeTk, ...FIN_TICKER_OPTIONS].filter(Boolean)));
    return `<form id="finSearchForm" style="display:flex;gap:4px;"><input class="ac-input ac-input-sm" id="finTickerInp" aria-label="Ketik kode emiten" value="${esc(activeTk)}" placeholder="Kode..." style="width:90px;"><button type="submit" class="ac-btn ac-btn-ghost ac-btn-sm">Muat</button></form>` +
      `<select class="ac-select" id="finTickerSel" aria-label="Pilih cepat emiten laporan keuangan" style="width:110px;">` +
      opts.map((tk) => `<option value="${esc(tk)}" ${tk === activeTk ? 'selected' : ''}>${esc(tk)}</option>`).join('') +
      `</select>`;
  }

  function describeTtmMethod(m) {
    if (m === 'CONSECUTIVE_4Q') return '4 Kuartal Berurutan (Diskret)';
    if (m === 'ANNUAL_YTD_BRIDGE') return 'Jembatan Tahunan (FY - YTD Lalu + YTD Kini)';
    return 'Data TTM Belum Lengkap';
  }

  async function renderFinancial(container, appState, navigate, setTicker) {
    if (finThemeObs) { try { finThemeObs.disconnect(); } catch (_) {} finThemeObs = null; }
    if (finChart) { try { finChart.dispose(); } catch (_) {} finChart = null; }
    container.innerHTML = '<section class="ac-panel" role="status"><p>Memuat laporan keuangan dari basis data fundamental BEI...</p></section>';
    const activeTk = String(appState.ticker || 'BBCA').trim().toUpperCase();
    let r;
    try {
      const sig = typeof window !== 'undefined' ? window.__AC_ROUTE_SIGNAL : undefined;
      r = await fetch(`/api/workspace/financial?ticker=${encodeURIComponent(activeTk)}`, sig ? { signal: sig } : undefined);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      throw err;
    }
    if (!r.ok) { container.innerHTML = `<section class="ac-panel"><h1>Financial</h1><p>Error ${r.status}</p></section>`; return; }
    const d = await r.json();

    const bindTickerControls = () => {
      container.querySelector('#finTickerSel')?.addEventListener('change', (e) => {
        const nextTk = e.target.value;
        if (typeof setTicker === 'function') setTicker(nextTk); else appState.ticker = nextTk;
        renderFinancial(container, appState, navigate, setTicker);
      });
      container.querySelector('#finSearchForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const nextTk = container.querySelector('#finTickerInp')?.value?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (nextTk) {
          if (typeof setTicker === 'function') setTicker(nextTk); else appState.ticker = nextTk;
          renderFinancial(container, appState, navigate, setTicker);
        }
      });
    };

    if (!d.financial) {
      container.innerHTML =
        `<div data-testid="module-financial" data-unit="${esc(d.unitLabel)}" data-status="DATA_UNAVAILABLE">` +
          `<header class="ac-editorial-head">` +
            `<div><h1>Laporan Keuangan ${esc(d.requestedTicker)}</h1><p class="ac-editorial-sub">Satuan baku: <strong>${esc(d.unitLabel)}</strong> · Status: <strong>${esc(d.dataStatus)}</strong></p></div>` +
            `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">${renderFinTickerControlsHtml(activeTk)}</div>` +
          `</header>` +
          `<section class="ac-panel">` +
            `<h2>Data Laporan Keuangan ${esc(d.requestedTicker)} Belum Tersedia</h2>` +
            `<p style="color:var(--ac-ink-2);">${esc(d.note)}</p>` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="finSwitchBbcaBtn">Muat BBCA</button>` +
          `</section>` +
        `</div>`;
      bindTickerControls();
      container.querySelector('#finSwitchBbcaBtn')?.addEventListener('click', () => {
        if (typeof setTicker === 'function') setTicker('BBCA'); else appState.ticker = 'BBCA';
        renderFinancial(container, appState, navigate, setTicker);
      });
      return;
    }

    const f = d.financial || {};
    const ttm = f.ttm || {};
    const activePeriodObj = (finState.view === 'annual' && f.annual) ? f.annual : (f.quarterly || {});
    const section = activePeriodObj[finState.tab] || activePeriodObj.income_statement || { periods: [], rows: [] };
    const periods = section.periods || activePeriodObj.periods || [];
    const sRows = section.rows || [];

    const isRows = ((f.quarterly?.income_statement?.rows) || []).filter((x) => x.type !== 'group' && Array.isArray(x.values));
    const revRow = isRows.find((x) => /pendapatan/i.test(String(x.label || '')));
    const netRow = isRows.find((x) => /laba bersih|laba tahun berjalan|entitas induk/i.test(String(x.label || '')));
    const comp = f.completeness || {};

    container.innerHTML =
      `<div data-testid="module-financial" data-unit="${esc(d.unitLabel)}" data-ttm-method="${esc(ttm.ttmMethod || 'UNAVAILABLE')}">` +
        `<header class="ac-editorial-head">` +
          `<div><h1>Laporan Keuangan ${esc(f.ticker)} · ${esc(f.company_name || f.ticker)}</h1><p class="ac-editorial-sub">Sektor: ${esc(f.sector || '-')} · Satuan baku: <strong>${esc(d.unitLabel)}</strong> · Periode: ${esc(f.fundamental_period || '-')} · Basis terbit: ${esc(f.publication_basis || '-')}</p></div>` +
          `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">` +
            renderFinTickerControlsHtml(activeTk) +
            `<div class="ac-seg-group">` +
              `<button type="button" class="ac-seg-btn" data-fin-view="quarterly" aria-pressed="${finState.view === 'quarterly'}">Kuartalan (8Q)</button>` +
              `<button type="button" class="ac-seg-btn" data-fin-view="annual" aria-pressed="${finState.view === 'annual'}" ${!f.annual ? 'disabled' : ''}>Tahunan (FY)</button>` +
            `</div>` +
            `<div class="ac-seg-group">` +
              [['income_statement', 'Laba Rugi'], ['balance_sheet', 'Neraca'], ['cash_flow', 'Arus Kas'], ['ratios', 'Rasio']].filter(([k]) => Boolean(activePeriodObj[k])).map(([k, l]) => `<button type="button" class="ac-seg-btn" data-fin-tab="${k}" aria-pressed="${finState.tab === k}">${l}</button>`).join('') +
            `</div>` +
          `</div>` +
        `</header>` +
        `<div class="ac-disclosure-bar">${esc(d.note)}${comp.explanation ? ' ' + esc(comp.explanation) : ''}${comp.bvpsBasisNote ? ' ' + esc(comp.bvpsBasisNote) : ''}</div>` +
        `<section class="ac-ledger-strip">` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Pendapatan TTM</div><div class="ac-ledger-v">${ttm.revenueTtm != null ? nfDec.format(ttm.revenueTtm) + ' M' : '-'}</div><div class="ac-ledger-note">${esc(describeTtmMethod(ttm.ttmMethod))}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Laba Bersih TTM</div><div class="ac-ledger-v">${ttm.netIncomeTtm != null ? nfDec.format(ttm.netIncomeTtm) + ' M' : '-'}</div><div class="ac-ledger-note">OCF TTM: ${ttm.operatingCashFlowTtm != null ? nfDec.format(ttm.operatingCashFlowTtm) + ' M' : '-'}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Ekuitas &amp; Valuasi (${esc(f.fundamental_period || 'Q')})</div><div class="ac-ledger-v">${f.equity != null ? nfDec.format(f.equity) + ' M' : '-'}</div><div class="ac-ledger-note">BVPS: ${f.bvps != null ? 'Rp ' + nfDec.format(f.bvps) : '-'} · PBV: ${f.pbv != null ? nfDec.format(f.pbv) + 'x' : '-'} · MCap: ${esc(formatCompactMarketCap(f.market_cap_m))}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Status Data &amp; Terbit</div><div class="ac-ledger-v" style="font-size:1rem;">${esc(String(f.published_at || f.updated_at || '').slice(0, 10) || '-')}</div><div class="ac-ledger-note">${esc(comp.statusLabel || 'TERSEDIA')} · Snapshot FF ${f.free_float_pct != null ? nfDec.format(f.free_float_pct) + '%' : '-'}${f.free_float_as_of ? ' (' + esc(f.free_float_as_of) + ')' : ''}</div></div>` +
        `</section>` +
        `<section class="ac-panel" style="margin-bottom:16px;"><div class="ac-panel-head"><h2>Tren Pendapatan &amp; Laba Bersih Kuartalan (${esc(d.unitLabel)})</h2><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="finGoChartBtn">Buka Chart ${esc(f.ticker)}</button></div>` +
          (f.quarterly?.periods?.length && revRow
            ? `<div class="ac-viz-box" id="finChartBox" style="height:260px;"></div>`
            : `<div style="padding:18px;text-align:center;color:var(--ac-ink-3);border:1px dashed var(--ac-border-strong);border-radius:var(--r-sm);">Grafik tren kuartalan tidak ditampilkan karena pos Pendapatan/periode kuartalan belum lengkap.</div>`) +
        `</section>` +
        `<section class="ac-panel"><div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Tabel laporan keuangan emiten"><table class="ac-data-grid is-compact"><thead><tr><th class="ac-sticky-col">Pos (${finState.tab === 'ratios' ? 'Rasio / %' : esc(d.unitLabel)})</th>${periods.map((p) => `<th class="ac-num">${esc(p)}</th>`).join('')}</tr></thead><tbody>` +
          (sRows.length
            ? sRows.map((row) => {
                if (row.type === 'group') return `<tr><td colspan="${periods.length + 1}" style="background:var(--ac-surface-sunken);font-weight:700;">${esc(row.label)}</td></tr>`;
                return `<tr style="${row.type === 'total' ? 'font-weight:700;' : ''}"><td class="ac-sticky-col">${esc(row.label)}</td>${(row.values || []).map((v) => `<td class="ac-num">${v == null ? '-' : nfDec.format(Number(v))}</td>`).join('')}</tr>`;
              }).join('')
            : `<tr><td colspan="${Math.max(2, periods.length + 1)}" style="text-align:center;color:var(--ac-ink-3);padding:16px;">Data untuk segmen laporan ini belum tersedia pada sumber fundamental.</td></tr>`) +
        `</tbody></table></div></section>` +
      `</div>`;

    bindTickerControls();
    container.querySelectorAll('[data-fin-tab]').forEach((b) => b.addEventListener('click', () => { finState.tab = b.getAttribute('data-fin-tab'); renderFinancial(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-fin-view]').forEach((b) => b.addEventListener('click', () => { finState.view = b.getAttribute('data-fin-view'); renderFinancial(container, appState, navigate, setTicker); }));
    container.querySelector('#finGoChartBtn')?.addEventListener('click', () => navigate('analisis-saham'));

    if (root.ACVendorLoader && f.quarterly?.periods?.length && revRow) {
      try {
        await root.ACVendorLoader.loadECharts();
        const host = container.querySelector('#finChartBox');
        if (host && document.contains(host) && root.echarts) {
          const ordPeriods = [...f.quarterly.periods].reverse();
          const ordRev = [...(revRow.values || [])].reverse();
          const ordNet = netRow ? [...(netRow.values || [])].reverse() : [];
          finChart = root.echarts.init(host);
          const paintFin = () => {
            if (!finChart || finChart.isDisposed?.()) return;
            const ink = chartInk();
            finChart.setOption({
              tooltip: { trigger: 'axis' },
              legend: { top: 0, textStyle: { color: ink.text } },
              grid: { left: 62, right: 16, top: 34, bottom: 26 },
              xAxis: { type: 'category', data: ordPeriods, axisLabel: { color: ink.muted } },
              yAxis: { type: 'value', axisLabel: { color: ink.muted, formatter: (v) => nfInt.format(v) + ' M' }, splitLine: { lineStyle: { color: ink.grid } } },
              series: [
                { name: revRow.label, type: 'bar', data: ordRev, itemStyle: { color: ink.pos } },
                ...(ordNet.length ? [{ name: netRow.label, type: 'bar', data: ordNet, itemStyle: { color: ink.accent } }] : [])
              ]
            });
          };
          paintFin();
          if (typeof MutationObserver !== 'undefined') {
            finThemeObs = new MutationObserver(paintFin);
            finThemeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          }
        }
      } catch (_) {}
    }
  }

  const spState = {
    sector: 'ALL', board: 'ALL', ffMin: '', ffMax: '', minShareholders: '',
    hsc: 'ALL', q: '', sort: 'valueM', dir: 'desc', page: 1, limit: 50, selectedTicker: null
  };

  function hscBadge(status) {
    if (status === 'CONCENTRATED') return { cls: 'ac-pill-bad', label: 'Terkonsentrasi (>=50%)', shortLabel: 'Konsentrat >=50%' };
    if (status === 'CONCENTRATED_EST') return { cls: 'ac-pill-warn', label: 'Terkonsentrasi (Est. FF <15%)', shortLabel: 'Est. FF <15%' };
    if (status === 'DISPERSED') return { cls: 'ac-pill-ok', label: 'Tersebar', shortLabel: 'Tersebar' };
    if (status === 'DISPERSED_EST') return { cls: 'ac-pill-info', label: 'Tersebar (Est.)', shortLabel: 'Tersebar Est.' };
    return { cls: 'ac-pill-neutral', label: 'Data Tidak Lengkap', shortLabel: 'Belum Lengkap' };
  }

  async function renderStrukturPasar(container, appState, navigate, setTicker) {
    if (mktChart) { try { mktChart.dispose(); } catch (_) {} mktChart = null; }
    container.innerHTML = '<section class="ac-panel"><p>Memuat Struktur Pasar &amp; Detail Free Float lengkap...</p></section>';
    const params = new URLSearchParams({
      sector: spState.sector, board: spState.board, ffMin: spState.ffMin, ffMax: spState.ffMax,
      minShareholders: spState.minShareholders, hsc: spState.hsc, q: spState.q, sort: spState.sort,
      dir: spState.dir, page: String(spState.page), limit: String(spState.limit)
    });
    const r = await fetch(`/api/workspace/market-structure?${params.toString()}`);
    if (!r.ok) { container.innerHTML = `<section class="ac-panel"><h1>Struktur Pasar</h1><p>Error ${r.status}</p></section>`; return; }
    const d = await r.json();
    const rows = d.rows || [];
    const sectors = d.sectorBreakdown || [];
    const hscSum = d.hscSummary || {};
    const ffb = d.ffBuckets || {};
    if (!spState.selectedTicker && rows.length) spState.selectedTicker = rows[0].ticker;

    container.innerHTML =
      `<div data-testid="module-struktur-pasar">` +
        `<header class="ac-editorial-head"><div><h1>Struktur Pasar &amp; Free Float (${nfInt.format(d.totalIssuers || 0)} Emiten)</h1><p class="ac-editorial-sub">Basis KSEI resmi per ${esc(d.kseiAsOf || '-')} (${nfInt.format(d.kseiTotalIssuers || 0)} emiten KSEI). Memisahkan pengumuman resmi BEI dan estimasi registrasi KSEI tanpa pemotongan data.</p></div></header>` +

        `<section class="ac-ledger-strip" aria-label="Metrik Struktur Pasar">` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Total Populasi Katalog</div><div class="ac-ledger-v">${nfInt.format(d.totalIssuers || 0)}</div><div class="ac-ledger-note">${nfInt.format(d.filteredCount || 0)} lolos filter aktif</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Free Float &lt;15%</div><div class="ac-ledger-v">${nfInt.format((ffb.below75 || 0) + (ffb.b75to15 || 0))}</div><div class="ac-ledger-note">${nfInt.format(ffb.below75 || 0)} di bawah 7,5%</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Konsentrasi (HSC)</div><div class="ac-ledger-v">${nfInt.format((hscSum.CONCENTRATED || 0) + (hscSum.CONCENTRATED_EST || 0))}</div><div class="ac-ledger-note">${nfInt.format(hscSum.UNKNOWN || 0)} data belum lengkap</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Lampiran Resmi BEI</div><div class="ac-ledger-v">${(d.overrides || []).length}</div><div class="ac-ledger-note">Terpisah dari estimasi KSEI</div></div>` +
        `</section>` +

        `<div class="ac-filter-bar">` +
          `<div class="ac-field"><label for="spQ">Cari Emiten</label><input class="ac-input" id="spQ" placeholder="Kode / nama..." value="${esc(spState.q)}"></div>` +
          `<div class="ac-field"><label for="spSectorSel">Sektor</label><select class="ac-select" id="spSectorSel"><option value="ALL">Semua Sektor (${sectors.length})</option>${sectors.map((s) => `<option value="${esc(s.sector)}" ${spState.sector === s.sector ? 'selected' : ''}>${esc(s.sector)} (${s.count})</option>`).join('')}</select></div>` +
          `<div class="ac-field"><label for="spBoardSel">Papan</label><select class="ac-select" id="spBoardSel"><option value="ALL">Semua Papan</option>${Object.keys(d.byBoard || {}).map((b) => `<option value="${esc(b)}" ${spState.board === b ? 'selected' : ''}>${esc(b)} (${d.byBoard[b]})</option>`).join('')}</select></div>` +
          `<div class="ac-field"><label for="spHscSel">Konsentrasi (HSC)</label><select class="ac-select" id="spHscSel"><option value="ALL" ${spState.hsc === 'ALL' ? 'selected' : ''}>Semua Status</option><option value="CONCENTRATED_ANY" ${spState.hsc === 'CONCENTRATED_ANY' ? 'selected' : ''}>Terkonsentrasi</option><option value="DISPERSED" ${spState.hsc === 'DISPERSED' ? 'selected' : ''}>Tersebar (&lt;50%)</option><option value="UNKNOWN" ${spState.hsc === 'UNKNOWN' ? 'selected' : ''}>Tidak Diketahui</option></select></div>` +
          `<div class="ac-field" style="max-width:110px;"><label for="spFfMin">FF Min %</label><input class="ac-input ac-num" id="spFfMin" type="number" step="0.5" placeholder="0" value="${esc(spState.ffMin)}"></div>` +
          `<div class="ac-field" style="max-width:110px;"><label for="spFfMax">FF Maks %</label><input class="ac-input ac-num" id="spFfMax" type="number" step="0.5" placeholder="100" value="${esc(spState.ffMax)}"></div>` +
          `<div class="ac-field" style="max-width:125px;"><label for="spMinSh">Pemegang Min</label><input class="ac-input ac-num" id="spMinSh" type="number" placeholder="0" value="${esc(spState.minShareholders)}"></div>` +
          `<div style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="spApplyBtn">Terapkan</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="spResetBtn">Reset</button></div>` +
        `</div>` +

        `<div class="ac-split-55-45" style="margin-bottom:14px;">` +
          `<section class="ac-panel"><div class="ac-panel-head"><h2>Rata-rata Free Float per Sektor</h2><span class="ac-pill ac-pill-info">Klik bar untuk saring sektor</span></div><div class="ac-viz-box" id="spSectorChart" style="height:260px;"></div></section>` +
          `<section class="ac-panel"><div class="ac-panel-head"><h2>Distribusi Papan BEI &amp; Sumber BEI Resmi</h2></div>` +
            `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">` +
              Object.entries(d.byBoard || {}).map(([b, cnt]) => `<button type="button" class="ac-btn ${spState.board === b ? 'ac-btn-primary' : 'ac-btn-ghost'} ac-btn-sm" data-sp-board-pick="${esc(b)}">${esc(b)}: ${cnt}</button>`).join('') +
            `</div>` +
            `<div style="font-size:0.78rem;font-weight:700;color:var(--ac-ink-3);margin-bottom:6px;">Override Pengumuman Resmi BEI</div>` +
            `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Lampiran resmi free float BEI" style="max-height:175px;"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Sumber BEI Resmi</th><th class="ac-num">Free Float</th></tr></thead><tbody>` +
              (d.overrides || []).map((o) => `<tr data-sp-inspect="${esc(o.ticker)}"><td><button type="button" class="ac-sort-btn" data-sp-inspect="${esc(o.ticker)}">${esc(o.ticker)}</button></td><td>${esc(o.free_float_source)}</td><td class="ac-num"><strong>${nfDec.format(o.free_float_pct)}%</strong></td></tr>`).join('') +
            `</tbody></table></div>` +
          `</section>` +
        `</div>` +

        `<div class="ac-split-62-38">` +
          `<section class="ac-panel">` +
            `<div class="ac-panel-head">` +
              `<div><h2>Daftar Emiten Struktur Pasar (${nfInt.format(d.filteredCount || 0)})</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">Halaman ${d.page} dari ${d.totalPages} · Menampilkan ${rows.length} emiten</div></div>` +
              `<div style="display:flex;gap:6px;align-items:center;"><label for="spLimitSel" style="font-size:0.75rem;color:var(--ac-ink-3);white-space:nowrap;">Per Hal.</label><select class="ac-select" id="spLimitSel" style="width:96px;min-width:96px;"><option value="50" ${spState.limit === 50 ? 'selected' : ''}>50</option><option value="100" ${spState.limit === 100 ? 'selected' : ''}>100</option><option value="200" ${spState.limit === 200 ? 'selected' : ''}>200</option></select></div>` +
            `</div>` +
            `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Daftar struktur pasar emiten BEI" style="max-height:520px;">` +
              `<table class="ac-data-grid is-compact" data-testid="sp-main-table"><thead><tr><th class="ac-sticky-col" style="min-width:118px;"><button type="button" class="ac-sort-btn" data-sp-sort="ticker">Emiten</button></th><th>Papan / Sektor</th><th class="ac-num" style="white-space:nowrap;"><button type="button" class="ac-sort-btn" data-sp-sort="effectiveFreeFloatPct">FF %</button></th><th>Sumber</th><th class="ac-num"><button type="button" class="ac-sort-btn" data-sp-sort="investorCount">KSEI</button></th><th style="white-space:nowrap;">Status HSC</th><th style="white-space:nowrap;">Aksi</th></tr></thead><tbody>` +
                (rows.length
                  ? rows.map((x) => {
                      const hb = hscBadge(x.hscStatus);
                      return `<tr data-sp-inspect="${esc(x.ticker)}" aria-selected="${x.ticker === spState.selectedTicker ? 'true' : 'false'}">` +
                        `<td class="ac-sticky-col" style="min-width:118px;"><strong>${esc(x.ticker)}</strong><div style="font-size:0.7rem;color:var(--ac-ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:114px;">${esc(String(x.name || ''))}</div></td>` +
                        `<td>${esc(x.board || '-')}<div style="font-size:0.7rem;color:var(--ac-ink-3);">${esc(x.sector || '-')}</div></td>` +
                        `<td class="ac-num" style="white-space:nowrap;"><strong>${x.effectiveFreeFloatPct != null ? nfDec.format(x.effectiveFreeFloatPct) + '%' : '-'}</strong></td>` +
                        `<td style="white-space:nowrap;"><span class="ac-pill ${x.hasBeiOverride ? 'ac-pill-brand' : 'ac-pill-neutral'}">${esc(x.freeFloatSourceTag === 'Estimasi KSEI' ? 'Est. KSEI' : x.freeFloatSourceTag)}</span></td>` +
                        `<td class="ac-num">${x.investorCount != null ? nfInt.format(x.investorCount) : '-'}</td>` +
                        `<td style="white-space:nowrap;"><span class="ac-pill ${hb.cls}" title="${esc(hb.label)}">${esc(hb.shortLabel)}</span></td>` +
                        `<td style="white-space:nowrap;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" style="white-space:nowrap;" data-sp-chart="${esc(x.ticker)}">Chart</button></td>` +
                      `</tr>`;
                    }).join('')
                  : `<tr><td colspan="7" style="text-align:center;color:var(--ac-ink-3);padding:18px;">Tidak ada emiten yang cocok dengan kombinasi filter ini.</td></tr>`) +
              `</tbody></table>` +
            `</div>` +
            `<div class="ac-pagination-bar"><span>Total ditemukan: <strong>${nfInt.format(d.filteredCount || 0)}</strong> emiten</span><div style="display:flex;gap:6px;align-items:center;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="spPrevBtn" ${d.page <= 1 ? 'disabled' : ''}>Sebelumnya</button><span>Hal. ${d.page} / ${d.totalPages}</span><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="spNextBtn" ${d.page >= d.totalPages ? 'disabled' : ''}>Berikutnya</button></div></div>` +
          `</section>` +
          `<aside class="ac-inspector-panel" id="spDetailInspector" data-testid="sp-detail-inspector" aria-label="Inspektor Detail Emiten"><p style="color:var(--ac-ink-3);">Memuat detail ${esc(spState.selectedTicker || 'emiten')}...</p></aside>` +
        `</div>` +
      `</div>`;

    async function loadDetailInspector(ticker) {
      const box = container.querySelector('#spDetailInspector');
      if (!box || !ticker) return;
      const dr = await fetch(`/api/workspace/market-structure/detail?ticker=${encodeURIComponent(ticker)}`);
      if (!dr.ok) { box.innerHTML = `<p>Detail ${esc(ticker)} gagal dimuat.</p>`; return; }
      const det = await dr.json();
      const hb = hscBadge(det.hscStatus);
      box.innerHTML =
        `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;">` +
          `<div><h2 style="margin:0;font-size:1.05rem;">${esc(det.ticker)} · ${esc(det.companyName)}</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">${esc(det.sector)} · Papan ${esc(det.board)}</div></div>` +
          `<span class="ac-pill ${hb.cls}">${esc(hb.label)}</span>` +
        `</div>` +
        `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">` +
          `<div style="padding:10px;border:1px solid var(--ac-border-strong);border-radius:var(--r-sm);background:var(--ac-bg);">` +
            `<div style="font-size:0.72rem;font-weight:700;color:var(--ac-brand);">Angka Resmi BEI</div>` +
            `<div style="font-size:1.1rem;font-weight:700;margin:4px 0;">${det.beiOfficial?.available ? nfDec.format(det.beiOfficial.freeFloatPct) + '%' : 'Belum Ada Lampiran'}</div>` +
            `<div style="font-size:0.72rem;color:var(--ac-ink-3);">${det.beiOfficial?.available ? esc(det.beiOfficial.source + ' (' + det.beiOfficial.asOf + ')') : esc(det.beiOfficial?.note || '')}</div>` +
          `</div>` +
          `<div style="padding:10px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);background:var(--ac-bg);">` +
            `<div style="font-size:0.72rem;font-weight:700;color:var(--ac-ink-2);">Estimasi KSEI (${esc(det.kseiEstimate?.asOf || '-')})</div>` +
            `<div style="font-size:1.1rem;font-weight:700;margin:4px 0;">${det.kseiEstimate?.freeFloatPct != null ? nfDec.format(det.kseiEstimate.freeFloatPct) + '%' : '-'}</div>` +
            `<div style="font-size:0.72rem;color:var(--ac-ink-3);">Pemegang KSEI: ${det.investorCount != null ? nfInt.format(det.investorCount) : '-'}${det.fundamentalSnapshot?.available ? ' · Snap. Fund (' + esc(det.fundamentalSnapshot.asOf || '-') + '): ' + nfDec.format(det.fundamentalSnapshot.freeFloatPct) + '%' : ''}</div>` +
          `</div>` +
        `</div>` +
        (det.reconciliation?.note
          ? `<div style="margin-bottom:10px;padding:8px 10px;border-radius:var(--r-sm);border:1px solid var(--ac-border-hairline);background:var(--ac-surface-sunken);font-size:0.75rem;color:var(--ac-ink-2);"><strong>Rekonsiliasi Sumber (${esc(det.reconciliation.canonicalSource || '-')}):</strong> ${esc(det.reconciliation.note)}</div>`
          : '') +
        (det.kseiEstimate?.holdersAbove5Pct?.length
          ? `<div style="margin-bottom:12px;"><div style="font-size:0.76rem;font-weight:700;margin-bottom:4px;">Pemegang Tercatat KSEI</div><ul style="margin:0;padding-left:18px;font-size:0.8rem;">${det.kseiEstimate.holdersAbove5Pct.map((h) => `<li>${esc(h.investorName)} (${h.percentage != null ? nfDec.format(h.percentage) + '%' : '-'})</li>`).join('')}</ul></div>`
          : '') +
        `<div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--ac-border-hairline);">` +
          `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="spInspChartBtn">Buka Chart ${esc(det.ticker)}</button>` +
          `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="spInspInsiderBtn">Lihat Jaringan Insider</button>` +
          (appState?.isAdmin ? `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="spInspAdminUploadBtn">Upload KSEI / BEI (Admin)</button>` : '') +
        `</div>`;
      root.ACMotion?.pulseInspector?.(box);
      box.querySelector('#spInspChartBtn')?.addEventListener('click', () => { setTicker(det.ticker); navigate('analisis-saham'); });
      box.querySelector('#spInspInsiderBtn')?.addEventListener('click', () => { setTicker(det.ticker); navigate('insider'); });
      box.querySelector('#spInspAdminUploadBtn')?.addEventListener('click', () => { appState.adminTab = 7; navigate('admin-console'); });
    }

    const applyFilter = (resetPage = true) => {
      spState.q = container.querySelector('#spQ')?.value || '';
      spState.sector = container.querySelector('#spSectorSel')?.value || 'ALL';
      spState.board = container.querySelector('#spBoardSel')?.value || 'ALL';
      spState.hsc = container.querySelector('#spHscSel')?.value || 'ALL';
      spState.ffMin = container.querySelector('#spFfMin')?.value || '';
      spState.ffMax = container.querySelector('#spFfMax')?.value || '';
      spState.minShareholders = container.querySelector('#spMinSh')?.value || '';
      if (resetPage) spState.page = 1;
      renderStrukturPasar(container, appState, navigate, setTicker);
    };

    container.querySelector('#spApplyBtn')?.addEventListener('click', () => applyFilter(true));
    container.querySelector('#spResetBtn')?.addEventListener('click', () => {
      Object.assign(spState, { sector: 'ALL', board: 'ALL', ffMin: '', ffMax: '', minShareholders: '', hsc: 'ALL', q: '', sort: 'valueM', dir: 'desc', page: 1 });
      renderStrukturPasar(container, appState, navigate, setTicker);
    });
    container.querySelector('#spLimitSel')?.addEventListener('change', (e) => { spState.limit = Number(e.target.value) || 50; spState.page = 1; renderStrukturPasar(container, appState, navigate, setTicker); });
    container.querySelector('#spPrevBtn')?.addEventListener('click', () => { if (spState.page > 1) { spState.page--; renderStrukturPasar(container, appState, navigate, setTicker); } });
    container.querySelector('#spNextBtn')?.addEventListener('click', () => { if (spState.page < d.totalPages) { spState.page++; renderStrukturPasar(container, appState, navigate, setTicker); } });
    container.querySelectorAll('[data-sp-board-pick]').forEach((b) => b.addEventListener('click', () => {
      const val = b.getAttribute('data-sp-board-pick');
      spState.board = spState.board === val ? 'ALL' : val;
      spState.page = 1;
      renderStrukturPasar(container, appState, navigate, setTicker);
    }));
    container.querySelectorAll('[data-sp-sort]').forEach((b) => b.addEventListener('click', () => {
      const s = b.getAttribute('data-sp-sort');
      spState.dir = spState.sort === s && spState.dir === 'desc' ? 'asc' : 'desc';
      spState.sort = s;
      spState.page = 1;
      renderStrukturPasar(container, appState, navigate, setTicker);
    }));
    container.querySelectorAll('[data-sp-chart]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      setTicker(b.getAttribute('data-sp-chart'));
      navigate('analisis-saham');
    }));
    container.querySelectorAll('[data-sp-inspect]').forEach((el) => el.addEventListener('click', () => {
      const tk = el.getAttribute('data-sp-inspect');
      spState.selectedTicker = tk;
      container.querySelectorAll('tr[data-sp-inspect]').forEach((tr) => tr.setAttribute('aria-selected', tr.getAttribute('data-sp-inspect') === tk ? 'true' : 'false'));
      loadDetailInspector(tk);
    }));

    if (spState.selectedTicker) await loadDetailInspector(spState.selectedTicker);

    if (mktThemeObs) { try { mktThemeObs.disconnect(); } catch (_) {} mktThemeObs = null; }
    if (root.ACVendorLoader && sectors.length) {
      try {
        await root.ACVendorLoader.loadECharts();
        const ch = container.querySelector('#spSectorChart');
        if (ch && document.contains(ch) && root.echarts) {
          const topSec = sectors.filter((s) => s.avgFreeFloatPct != null).slice(0, 8);
          mktChart = root.echarts.init(ch);
          const applySectorChartTheme = () => {
            if (!mktChart || mktChart.isDisposed?.()) return;
            const ink = chartInk();
            mktChart.setOption({
              tooltip: { trigger: 'axis', formatter: (params) => { const p = params[0]; const s = topSec[p.dataIndex]; return `${s.sector}<br/>Jumlah Emiten: ${s.count}<br/>Rata2 Free Float: ${s.avgFreeFloatPct != null ? s.avgFreeFloatPct + '%' : '-'}`; } },
              grid: { left: 10, right: 20, top: 14, bottom: 24, containLabel: true },
              xAxis: { type: 'value', name: '% FF', nameTextStyle: { color: ink.muted }, axisLabel: { color: ink.muted, fontSize: 10 }, splitLine: { lineStyle: { color: ink.grid } } },
              yAxis: { type: 'category', inverse: true, data: topSec.map((s) => s.sector), axisLabel: { color: ink.text, fontSize: 11 } },
              series: [{ type: 'bar', data: topSec.map((s) => ({ value: s.avgFreeFloatPct, itemStyle: { color: s.sector === spState.sector ? ink.highlight : ink.pos } })), barWidth: 15 }]
            });
          };
          applySectorChartTheme();
          if (typeof MutationObserver !== 'undefined') {
            mktThemeObs = new MutationObserver(applySectorChartTheme);
            mktThemeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          }
          mktChart.on('click', (p) => {
            const picked = topSec[p.dataIndex]?.sector;
            if (picked) {
              spState.sector = spState.sector === picked ? 'ALL' : picked;
              spState.page = 1;
              renderStrukturPasar(container, appState, navigate, setTicker);
            }
          });
        }
      } catch (_) {}
    }
  }

  root.ACRankingFinancialStructure = { renderRanking, renderFinancial, renderStrukturPasar };
})(window);
