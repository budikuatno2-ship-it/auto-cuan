'use strict';
(function (root) {
  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtIdrM(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    const n = Number(v);
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    if (abs >= 1e12) return sign + 'Rp ' + nfDec.format(abs / 1e12) + ' T';
    if (abs >= 1e9) return sign + 'Rp ' + nfDec.format(abs / 1e9) + ' M';
    return sign + 'Rp ' + nfDec.format(abs / 1e6) + ' jt';
  }
  function chartInk() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      dark,
      text: dark ? '#DDE5E1' : '#171D1B',
      muted: dark ? '#9BA8A3' : '#525F5A',
      grid: dark ? 'rgba(255,255,255,0.08)' : '#E4E2D8',
      pos: dark ? '#3DC79B' : '#0E6650',
      neg: dark ? '#EF5350' : '#B4233C',
      warn: dark ? '#F0B43B' : '#B45309'
    };
  }

  let secChart = null;
  let bandarChart = null;
  let bandarThemeObs = null;
  const secState = { q: '', selectedSector: null, view: 'idx' };
  const banState = { period: '1H', flowMode: 'all', valMode: 'net' };

  function fmtYAxisCompactIdr(v) {
    if (v == null || !Number.isFinite(Number(v))) return '0';
    const n = Number(v);
    if (Math.abs(n) < 1) return '0';
    const abs = Math.abs(n);
    if (abs >= 1e12) return (n / 1e12).toFixed(1).replace(/\.0$/, '').replace('.', ',') + ' T';
    if (abs >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '').replace('.', ',') + ' M';
    if (abs >= 1e6) return Math.round(n / 1e6) + ' jt';
    return String(Math.round(n));
  }

  async function renderSektorHot(container, appState, navigate, setTicker) {
    if (secChart) { try { secChart.dispose(); } catch (_) {} secChart = null; }
    container.innerHTML = '<section class="ac-panel"><p>Memuat peta rotasi sektor BEI...</p></section>';
    const r = await fetch('/api/workspace/sector-hot');
    if (!r.ok) {
      container.innerHTML = `<section class="ac-panel"><h1>Sektor Hot</h1><p>Gagal memuat data (${r.status}).</p></section>`;
      return;
    }
    const d = await r.json();
    const idxSectors = (d.idxSectors || []).filter((s) => !secState.q || s.sector.toLowerCase().includes(secState.q.toLowerCase()));
    const groups = (d.groups || []).filter((g) => !secState.q || String(g.group_name || '').toLowerCase().includes(secState.q.toLowerCase()));
    if (!secState.selectedSector || !idxSectors.some((s) => s.sector === secState.selectedSector)) {
      secState.selectedSector = idxSectors[0]?.sector || null;
    }
    const selSec = idxSectors.find((s) => s.sector === secState.selectedSector) || null;

    container.innerHTML =
      `<div data-testid="module-sektor-hot">` +
        `<header class="ac-editorial-head">` +
          `<div><h1>Sektor Hot &amp; Rotasi Kapital BEI</h1><p class="ac-editorial-sub">Basis ${nfInt.format(d.universeCount || 0)} emiten per ${esc(d.asOf || '-')}: kinerja sektor, breadth naik/turun, nilai transaksi (Miliar Rp), dan grup konglomerasi.</p></div>` +
          `<div class="ac-seg-group">` +
            `<button type="button" class="ac-seg-btn" data-sec-view="idx" aria-pressed="${secState.view === 'idx'}">Sektor BEI (${idxSectors.length})</button>` +
            `<button type="button" class="ac-seg-btn" data-sec-view="groups" aria-pressed="${secState.view === 'groups'}">${d.groupCount || groups.length} Grup/Tema</button>` +
          `</div>` +
        `</header>` +
        `<div class="ac-disclosure-bar">${esc(d.note)}</div>` +
        `<div class="ac-split-55-45">` +
          `<section class="ac-panel">` +
            `<div class="ac-panel-head"><h2>Treemap Nilai Transaksi &amp; Breadth Sektor (Miliar Rp)</h2><input type="search" class="ac-input" id="secSearchInp" aria-label="Filter nama sektor atau grup" value="${esc(secState.q)}" placeholder="Filter sektor..." style="width:180px;"></div>` +
            `<div class="ac-viz-box ac-viz-tall" id="secVizBox"></div>` +
            `<div style="font-size:0.75rem;color:var(--ac-ink-3);margin-top:6px;">Ukuran blok menyatakan Total Nilai Transaksi Harian (Miliar Rupiah / M); warna menunjukkan persentase emiten menguat (breadth).</div>` +
          `</section>` +
          `<section class="ac-panel">` +
            `<div class="ac-panel-head"><h2>${secState.view === 'idx' ? 'Anggota Sektor: ' + esc(selSec?.sector || '-') : 'Klasemen Grup & Tema'}</h2><span class="ac-pill ac-pill-neutral">${secState.view === 'idx' ? (selSec?.breadthPct || 0) + '% Naik' : groups.length + ' Grup'}</span></div>` +
            `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Daftar emiten sektor terpilih" style="max-height:430px;">` +
              (secState.view === 'idx'
                ? `<table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th class="ac-num">Harga</th><th class="ac-num">%</th><th class="ac-num">Nilai (M)</th><th>Aksi</th></tr></thead><tbody>` +
                  (selSec?.topMembers || []).map((m) => `<tr><td><strong>${esc(m.ticker)}</strong><div style="font-size:0.72rem;color:var(--ac-ink-3);">${esc(String(m.name || '').slice(0, 22))}</div></td><td class="ac-num">Rp ${m.close != null ? nfInt.format(m.close) : '-'}</td><td class="ac-num ${(m.changePct || 0) >= 0 ? 'ac-pos' : 'ac-neg'}">${m.changePct != null ? ((m.changePct >= 0 ? '+' : '') + nfDec.format(m.changePct) + '%') : '-'}</td><td class="ac-num">${m.valueM != null ? nfDec.format(m.valueM) : '-'}</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-sec-chart="${esc(m.ticker)}">Chart</button></td></tr>`).join('') +
                  `</tbody></table>`
                : `<table class="ac-data-grid is-compact"><thead><tr><th>Grup</th><th>Pemimpin</th><th class="ac-num">Rata2 %</th><th class="ac-num">Vol Ratio</th></tr></thead><tbody>` +
                  groups.slice(0, 40).map((g) => `<tr><td><strong>${esc(g.group_name)}</strong></td><td><button type="button" class="ac-sort-btn" data-sec-chart="${esc(g.top_ticker)}">${esc(g.top_ticker || '-')}</button></td><td class="ac-num ${(g.avg_change_pct || 0) >= 0 ? 'ac-pos' : 'ac-neg'}">${g.avg_change_pct != null ? nfDec.format(g.avg_change_pct) + '%' : '-'}</td><td class="ac-num">${(g.avg_volume_ratio ?? g.volume_ratio_30d) != null ? nfDec.format(g.avg_volume_ratio ?? g.volume_ratio_30d) + 'x' : '-'}</td></tr>`).join('') +
                  `</tbody></table>`) +
            `</div>` +
            (secState.view === 'idx' ? `<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;">${idxSectors.map((s) => `<button type="button" class="ac-cw-btn" data-pick-sec="${esc(s.sector)}" aria-pressed="${selSec?.sector === s.sector}">${esc(s.sector)} (${s.count})</button>`).join('')}</div>` : '') +
          `</section>` +
        `</div>` +
      `</div>`;

    container.querySelectorAll('[data-sec-view]').forEach((b) => b.addEventListener('click', () => {
      secState.view = b.getAttribute('data-sec-view');
      renderSektorHot(container, appState, navigate, setTicker);
    }));
    container.querySelector('#secSearchInp')?.addEventListener('input', (e) => {
      secState.q = e.target.value;
      renderSektorHot(container, appState, navigate, setTicker);
      container.querySelector('#secSearchInp')?.focus();
    });
    container.querySelectorAll('[data-pick-sec]').forEach((b) => b.addEventListener('click', () => {
      secState.selectedSector = b.getAttribute('data-pick-sec');
      renderSektorHot(container, appState, navigate, setTicker);
    }));
    container.querySelectorAll('[data-sec-chart]').forEach((b) => b.addEventListener('click', () => {
      setTicker(b.getAttribute('data-sec-chart'));
      navigate('analisis-saham');
    }));

    if (root.ACVendorLoader) {
      try {
        await root.ACVendorLoader.loadECharts();
        const host = container.querySelector('#secVizBox');
        if (host && root.echarts) {
          secChart = root.echarts.init(host);
          const paintTree = () => {
            if (!secChart || secChart.isDisposed?.()) return;
            const ink = chartInk();
            secChart.setOption({
              tooltip: { formatter: (p) => `${p.name}<br/>Nilai: ${nfDec.format(p.value || 0)} M | Breadth Naik: ${p.data?.breadth ?? 0}%` },
              series: [{
                type: 'treemap',
                roam: false,
                breadcrumb: { show: false },
                label: { show: true, formatter: (p) => `${p.name}\n${nfInt.format(Math.round(p.value || 0))} M` },
                data: idxSectors.map((s) => ({
                  name: s.sector,
                  value: Math.max(10, Math.round(s.totalValueM)),
                  breadth: s.breadthPct,
                  itemStyle: { color: s.breadthPct >= 50 ? ink.pos : (s.breadthPct >= 25 ? ink.warn : ink.neg) }
                }))
              }]
            });
          };
          paintTree();
          if (typeof MutationObserver !== 'undefined') {
            new MutationObserver(paintTree).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          }
          secChart.on('click', (params) => {
            if (params.name) {
              secState.selectedSector = params.name;
              renderSektorHot(container, appState, navigate, setTicker);
            }
          });
        }
      } catch (_) {}
    }
  }

  async function renderBandarmologi(container, appState, navigate, setTicker) {
    if (bandarThemeObs) { try { bandarThemeObs.disconnect(); } catch (_) {} bandarThemeObs = null; }
    if (bandarChart) { try { bandarChart.dispose(); } catch (_) {} bandarChart = null; }
    container.innerHTML = '<section class="ac-panel" role="status"><p>Memuat transaksi broker bandarmologi...</p></section>';
    const activeTk = String(appState.ticker || 'BBCA').trim().toUpperCase();
    const r = await fetch(`/api/workspace/bandarmologi?ticker=${encodeURIComponent(activeTk)}&period=${encodeURIComponent(banState.period)}`);
    if (!r.ok) {
      container.innerHTML = `<section class="ac-panel"><h1>Bandarmologi</h1><p>${r.status === 403 ? 'Fitur Bandarmologi khusus akun PRO, VIP, atau Admin.' : 'Gagal memuat (' + r.status + ').'}</p></section>`;
      return;
    }
    const d = await r.json();
    const w = banState.flowMode === 'foreign' ? (d.foreignWindow || {}) : (banState.flowMode === 'domestic' ? (d.domesticWindow || {}) : (d.allWindow || {}));
    const buyers = Array.isArray(w.top_buyers) ? w.top_buyers.slice(0, 10) : [];
    const sellers = Array.isArray(w.top_sellers) ? w.top_sellers.slice(0, 10) : [];
    const hist = Array.isArray(d.history) ? d.history : [];
    const tickerOpts = Array.from(new Set([d.ticker, ...(d.availableTickers || ['BBCA'])].filter(Boolean)));
    const flowLabel = banState.flowMode === 'foreign' ? 'Asing' : (banState.flowMode === 'domestic' ? 'Domestik' : 'Semua');
    const sellerEmptyReason = banState.flowMode === 'foreign' && ['EMPTY_CONFIRMED', 'NO_FOREIGN_FLOW_PROVEN', 'MISSING'].includes(d.foreignState)
      ? 'Tidak terdapat aktivitas broker asing pada jendela ini (data bukan error tampilan).'
      : (banState.flowMode === 'domestic' && !d.domesticProvenance?.available
        ? 'Rincian broker domestik belum terrekonsiliasi karena data pembanding asing tidak tersedia.'
        : 'Tidak ada broker penjual neto dominan tercatat pada jendela/aliran ini.');

    container.innerHTML =
      `<div data-testid="module-bandarmologi" data-ticker="${esc(d.ticker)}">` +
        `<header class="ac-editorial-head">` +
          `<div><h1>Bandarmologi &amp; Broker Summary (${esc(d.ticker)})</h1><p class="ac-editorial-sub">${esc(d.provenanceNote)} <strong>${esc(d.windowUnitNote || '')}</strong></p></div>` +
          `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">` +
            `<form id="banSearchForm" style="display:flex;gap:4px;"><input list="banTickerList" class="ac-input ac-input-sm" id="banTickerInp" aria-label="Cari atau pilih kode saham" placeholder="Kode saham..." value="${esc(d.ticker)}" style="width:140px;"><datalist id="banTickerList">${tickerOpts.map((tk) => `<option value="${esc(tk)}"></option>`).join('')}</datalist><button type="submit" class="ac-btn ac-btn-ghost ac-btn-sm">Muat</button></form>` +
            `<div class="ac-seg-group">${['1H', '3H', '5H', '10H', '20H'].map((p) => `<button type="button" class="ac-seg-btn" data-ban-per="${p}" aria-pressed="${banState.period === p}">${p}</button>`).join('')}</div>` +
            `<div class="ac-seg-group">${[['all', 'Semua'], ['foreign', 'Asing'], ['domestic', 'Domestik']].map(([k, l]) => `<button type="button" class="ac-seg-btn" data-ban-flow="${k}" aria-pressed="${banState.flowMode === k}">${l}</button>`).join('')}</div>` +
            `<div class="ac-seg-group">${[['net', 'Netto'], ['gross', 'Bruto']].map(([k, l]) => `<button type="button" class="ac-seg-btn" data-ban-val="${k}" aria-pressed="${banState.valMode === k}">${l}</button>`).join('')}</div>` +
          `</div>` +
        `</header>` +

        (!d.available
          ? `<section class="ac-panel"><h2>Data Broker Rinci Belum Tersedia untuk ${esc(d.ticker)}</h2><p style="color:var(--ac-ink-2);">${esc(d.provenanceNote)}</p><div style="display:flex;gap:8px;flex-wrap:wrap;">${['BBCA', 'BBRI', 'BMRI', 'ADRO', 'TLKM', 'ASII'].filter((t) => (d.availableTickers || []).includes(t)).map((tk) => `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ban-switch="${esc(tk)}">Muat ${esc(tk)}</button>`).join('')}</div></section>`
          : `<section class="ac-ledger-strip">` +
              `<div class="ac-ledger-cell"><div class="ac-ledger-k">Periode &amp; Tanggal</div><div class="ac-ledger-v">${esc(d.resolvedPeriod || d.period)}</div><div class="ac-ledger-note">${esc(d.date || '-')} · ${d.totalAvailableTickers || 0} emiten${d.periodAvailable === false ? ' (periode diminta belum tersedia)' : ''}</div></div>` +
              `<div class="ac-ledger-cell"><div class="ac-ledger-k">Tekanan &amp; Status Asing</div><div class="ac-ledger-v" style="font-size:1.05rem;">${esc((d.tekananBroker && d.tekananBroker.label) || d.foreignStatus || 'TERDATA')}</div><div class="ac-ledger-note" data-testid="bandar-foreign-state" data-foreign-state="${esc(d.foreignState || 'MISSING')}">${esc(d.foreignStateLabel || d.foreignState || 'Data Asing Tidak Tersedia')}${d.domesticProvenance ? ' · ' + esc(d.domesticProvenance.humanLabel || '') : ''}</div></div>` +
              `<div class="ac-ledger-cell"><div class="ac-ledger-k">Total Beli / Jual (${esc(flowLabel)})</div><div class="ac-ledger-v" style="font-size:0.98rem;">Beli ${fmtIdrM(w.total_buy_val)} · Jual ${fmtIdrM(w.total_sell_val)}</div><div class="ac-ledger-note">Netto: <strong>${fmtIdrM(w.net_val)}</strong></div></div>` +
              `<div class="ac-ledger-cell"><div class="ac-ledger-k">Average Price Broker</div><div class="ac-ledger-v">${w.avg_buy_price != null ? 'Rp ' + nfInt.format(Math.round(w.avg_buy_price)) : '-'}</div><div class="ac-ledger-note">Jual avg: ${w.avg_sell_price != null ? 'Rp ' + nfInt.format(Math.round(w.avg_sell_price)) : '-'}</div></div>` +
            `</section>` +
            `<details style="margin:0 0 10px;font-size:0.76rem;color:var(--ac-ink-3);"><summary style="cursor:pointer;">Rincian Teknis Provenance &amp; Cakupan Broker</summary><div style="padding:6px 10px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);margin-top:4px;background:var(--ac-surface-sunken);">Status Asing: <code>${esc(d.foreignState)}</code> · Domestik: <code>${esc(d.domesticProvenance?.reason || '-')}</code> · Baris Beli/Jual Aktif: ALL (${d.coverageStats?.allBuyers ?? buyers.length}/${d.coverageStats?.allSellers ?? sellers.length}), Asing (${d.coverageStats?.foreignBuyers ?? 0}/${d.coverageStats?.foreignSellers ?? 0}), Domestik (${d.coverageStats?.domesticBuyers ?? 0}/${d.coverageStats?.domesticSellers ?? 0}).</div></details>` +
            (banState.flowMode === 'foreign' && ['EMPTY_CONFIRMED', 'NO_FOREIGN_FLOW_PROVEN', 'MISSING', 'ERROR'].includes(d.foreignState)
              ? `<div class="ac-disclosure-bar" data-testid="bandar-foreign-empty-notice"><strong>Status Arus Asing (${esc(d.foreignStateLabel || d.foreignState)}):</strong> ${esc(d.foreignState === 'EMPTY_CONFIRMED' ? 'Tidak ada broker asing aktif pada periode ini (dikonfirmasi bukan nilai nol tersamarkan).' : (d.foreignState === 'NO_FOREIGN_FLOW_PROVEN' ? 'Data transaksi tersedia namun tidak membuktikan arus asing neto.' : 'Bukti arus asing belum tersedia / terganggu.'))}</div>`
              : (banState.flowMode === 'domestic' && d.domesticProvenance
                ? `<div class="ac-disclosure-bar" data-testid="bandar-domestic-provenance"><strong>Provenance Domestik:</strong> ${esc(d.domesticProvenance.humanLabel || '')}</div>`
                : '')) +
            `<div class="ac-split-55-45">` +
              `<section class="ac-panel"><div class="ac-panel-head"><h2>Top Buyer vs Top Seller (${esc(banState.valMode === 'net' ? 'Net Value' : 'Gross Buy/Sell')})</h2><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="banGoChartBtn">Buka Chart ${esc(d.ticker)}</button></div>` +
                `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;">` +
                  `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Daftar broker pembeli terbesar"><table class="ac-data-grid is-compact"><thead><tr><th>Broker Beli</th><th class="ac-num">${banState.valMode === 'net' ? 'Netto' : 'Beli Bruto'}</th><th class="ac-num">Avg</th></tr></thead><tbody>` +
                  (buyers.length
                    ? buyers.map((b) => `<tr><td><strong>${esc(b.broker_code)}</strong><div style="font-size:0.7rem;color:var(--ac-ink-3);">${esc(String(b.broker_name || '').slice(0, 18))}</div></td><td class="ac-num ac-pos">${fmtIdrM(banState.valMode === 'net' ? b.net_val : b.buy_val)}</td><td class="ac-num">${b.avg_buy_price != null ? nfInt.format(Math.round(b.avg_buy_price)) : '-'}</td></tr>`).join('')
                    : `<tr><td colspan="3" style="text-align:center;color:var(--ac-ink-3);padding:14px;">Tidak ada broker pembeli neto tercatat pada pilihan aliran/jendela ini.</td></tr>`) +
                  `</tbody></table></div>` +
                  `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Daftar broker penjual terbesar"><table class="ac-data-grid is-compact"><thead><tr><th>Broker Jual</th><th class="ac-num">${banState.valMode === 'net' ? 'Netto' : 'Jual Bruto'}</th><th class="ac-num">Avg</th></tr></thead><tbody>` +
                  (sellers.length
                    ? sellers.map((s) => `<tr><td><strong>${esc(s.broker_code)}</strong><div style="font-size:0.7rem;color:var(--ac-ink-3);">${esc(String(s.broker_name || '').slice(0, 18))}</div></td><td class="ac-num ac-neg">${fmtIdrM(banState.valMode === 'net' ? s.net_val : s.sell_val)}</td><td class="ac-num">${s.avg_sell_price != null ? nfInt.format(Math.round(s.avg_sell_price)) : '-'}</td></tr>`).join('')
                    : `<tr><td colspan="3" style="text-align:center;color:var(--ac-ink-3);padding:14px;">${esc(sellerEmptyReason)}</td></tr>`) +
                  `</tbody></table></div>` +
                `</div>` +
              `</section>` +
              `<section class="ac-panel"><div class="ac-panel-head"><h2>Arus Asing Multi-Jendela (${esc(d.ticker)})</h2><span class="ac-pill ac-pill-info">1H-20H EOD</span></div>` +
                `<div class="ac-viz-box" id="banFlowChart" style="height:210px;"></div>` +
                `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Ringkasan arus asing multi-jendela" style="margin-top:10px;max-height:190px;">` +
                (hist.length > 0
                  ? `<table class="ac-data-grid is-compact"><thead><tr><th>Tanggal</th><th class="ac-num">Beli Total</th><th class="ac-num">Net Asing</th><th>Top Buyer</th></tr></thead><tbody>` +
                    hist.slice(0, 15).map((h) => `<tr><td>${esc(h.date)}</td><td class="ac-num">${fmtIdrM(h.total_buy_val)}</td><td class="ac-num ${(h.foreign_net_val || 0) >= 0 ? 'ac-pos' : 'ac-neg'}">${fmtIdrM(h.foreign_net_val)}</td><td>${esc((h.top3_buyers || []).join(', ') || '-')}</td></tr>`).join('') +
                    `</tbody></table>`
                  : `<table class="ac-data-grid is-compact"><thead><tr><th>Jendela EOD</th><th class="ac-num">Beli Asing</th><th class="ac-num">Jual Asing</th><th class="ac-num">Net Asing</th></tr></thead><tbody>` +
                    (d.foreignByWindow || []).map((fw) => `<tr><td><strong>${esc(fw.window)}</strong></td><td class="ac-num">${fmtIdrM(fw.foreignBuyVal)}</td><td class="ac-num">${fmtIdrM(fw.foreignSellVal)}</td><td class="ac-num ${(fw.foreignNetVal || 0) >= 0 ? 'ac-pos' : 'ac-neg'}">${fmtIdrM(fw.foreignNetVal)}</td></tr>`).join('') +
                    `</tbody></table>`) +
                `</div>` +
              `</section>` +
            `</div>`) +
      `</div>`;

    container.querySelector('#banSearchForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = container.querySelector('#banTickerInp')?.value?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (val) { setTicker(val); renderBandarmologi(container, appState, navigate, setTicker); }
    });
    container.querySelector('#banTickerInp')?.addEventListener('change', (e) => {
      const val = String(e.target.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (val && val !== d.ticker && tickerOpts.includes(val)) {
        setTicker(val); renderBandarmologi(container, appState, navigate, setTicker);
      }
    });
    container.querySelectorAll('[data-ban-switch]').forEach((b) => b.addEventListener('click', () => { setTicker(b.getAttribute('data-ban-switch')); renderBandarmologi(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-ban-per]').forEach((b) => b.addEventListener('click', () => { banState.period = b.getAttribute('data-ban-per'); renderBandarmologi(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-ban-flow]').forEach((b) => b.addEventListener('click', () => { banState.flowMode = b.getAttribute('data-ban-flow'); renderBandarmologi(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-ban-val]').forEach((b) => b.addEventListener('click', () => { banState.valMode = b.getAttribute('data-ban-val'); renderBandarmologi(container, appState, navigate, setTicker); }));
    container.querySelector('#banGoChartBtn')?.addEventListener('click', () => navigate('analisis-saham'));

    if (d.available && root.ACVendorLoader) {
      try {
        await root.ACVendorLoader.loadECharts();
        const ch = container.querySelector('#banFlowChart');
        if (ch && document.contains(ch) && root.echarts && Array.isArray(d.foreignByWindow)) {
          bandarChart = root.echarts.init(ch);
          const paintBandar = () => {
            if (!bandarChart || bandarChart.isDisposed?.()) return;
            const ink = chartInk();
            bandarChart.setOption({
              tooltip: { trigger: 'axis', valueFormatter: (v) => fmtIdrM(v) },
              grid: { left: 68, right: 12, top: 18, bottom: 26 },
              xAxis: { type: 'category', data: d.foreignByWindow.map((x) => x.window), axisLabel: { color: ink.muted } },
              yAxis: { type: 'value', axisLabel: { color: ink.muted, formatter: (v) => fmtYAxisCompactIdr(v) }, splitLine: { lineStyle: { color: ink.grid } } },
              series: [{ type: 'bar', data: d.foreignByWindow.map((x) => ({ value: x.foreignNetVal || 0, itemStyle: { color: (x.foreignNetVal || 0) >= 0 ? ink.pos : ink.neg } })), barWidth: 26 }]
            });
          };
          paintBandar();
          if (typeof MutationObserver !== 'undefined') {
            bandarThemeObs = new MutationObserver(paintBandar);
            bandarThemeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          }
        }
      } catch (_) {}
    }
  }

  root.ACSectorBandar = { renderSektorHot, renderBandarmologi };
})(window);
