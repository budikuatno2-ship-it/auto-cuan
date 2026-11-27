/* Auto Cuan Admin Pattern Radar (Historical EOD Snapshot Semantics, Filters, Inspector & Chart Focus). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmtRp(v) { return (v == null || !Number.isFinite(Number(v))) ? '—' : 'Rp ' + nfInt.format(Math.round(Number(v))); }

  const prState = {
    q: '', family: 'all', direction: 'all', status: 'ALL', date: 'ALL',
    onlyChartAvailable: false, sort: 'heuristicScore', dir: 'desc', page: 1, limit: 20, selectedPatternId: null
  };

  function statusPill(p) {
    if (p.lifecycleStatus === 'REVERSAL_CONFIRMED_HIST') return { cls: 'ac-pill-info', text: 'Konfirmasi Reversal (Historis)' };
    if (p.lifecycleStatus === 'CONFIRMED_HIST') return { cls: 'ac-pill-neutral', text: 'Terkonfirmasi (Historis)' };
    return { cls: 'ac-pill-warn', text: p.rawStatusLabel || 'Kandidat Historis' };
  }

  async function render(container, appState, navigate, setTicker) {
    container.innerHTML = '<section class="ac-panel"><p>Memuat arsip Pattern Radar Admin...</p></section>';
    const params = new URLSearchParams({
      q: prState.q, family: prState.family, direction: prState.direction, status: prState.status,
      date: prState.date, onlyChartAvailable: prState.onlyChartAvailable ? '1' : '0',
      sort: prState.sort, dir: prState.dir, page: String(prState.page), limit: String(prState.limit)
    });

    const r = await fetch(`/api/workspace/pattern-radar?${params.toString()}`);
    if (r.status === 403) {
      container.innerHTML = `<section class="ac-panel"><h1>Akses Ditolak (Admin Saja)</h1><p>Pattern Radar merupakan radar internal milik peran Admin.</p><button type="button" class="ac-btn ac-btn-primary" id="prGoHelp">Pusat Bantuan</button></section>`;
      container.querySelector('#prGoHelp')?.addEventListener('click', () => navigate('bantuan'));
      return;
    }
    if (!r.ok) { container.innerHTML = `<section class="ac-panel"><h1>Pattern Radar</h1><p>Error ${r.status}</p></section>`; return; }
    const d = await r.json();
    const list = d.patterns || [];
    if (!prState.selectedPatternId || !list.some((x) => x.patternId === prState.selectedPatternId)) {
      prState.selectedPatternId = list[0]?.patternId || null;
    }
    const sel = list.find((x) => x.patternId === prState.selectedPatternId) || list[0] || null;

    container.innerHTML =
      `<div data-testid="module-pattern-radar">` +
        `<header class="ac-editorial-head"><div><h1>Pattern Radar (Admin)</h1><p class="ac-editorial-sub">Pemindai pola harmonik &amp; struktur harga berbasis arsip snapshot EOD (${nfInt.format(d.totalPatterns || 0)} emiten per ${esc(d.asOf || '-')}; ${nfInt.format(d.chartReadyCount || 0)} memiliki candle workstation).</p></div><span class="ac-pill ac-pill-warn">Snapshot Historis · Bukan Sinyal Live</span></header>` +
        `<div class="ac-disclosure-bar">${esc(d.availabilityDisclosure)} Status khusus: ${(d.partialOrDeferred || []).map((x) => `<strong>${esc(x.name)}</strong> (${esc(x.status)})`).join(' · ')}</div>` +

        `<div class="ac-filter-bar">` +
          `<div class="ac-field"><label for="prSearch">Cari Emiten / Pola</label><input class="ac-input" id="prSearch" placeholder="BBCA, Gartley..." value="${esc(prState.q)}"></div>` +
          `<div class="ac-field"><label for="prFamily">Keluarga Pola</label><select class="ac-select" id="prFamily"><option value="all" ${prState.family === 'all' ? 'selected' : ''}>Semua Keluarga</option>${(d.availableFamilies || []).map((f) => `<option value="${esc(f)}" ${prState.family === f ? 'selected' : ''}>${esc(String(f).toUpperCase())}</option>`).join('')}</select></div>` +
          `<div class="ac-field"><label for="prDir">Arah Bias</label><select class="ac-select" id="prDir"><option value="all" ${prState.direction === 'all' ? 'selected' : ''}>Semua Arah</option><option value="bullish" ${prState.direction === 'bullish' ? 'selected' : ''}>Bullish</option><option value="bearish" ${prState.direction === 'bearish' ? 'selected' : ''}>Bearish</option></select></div>` +
          `<div class="ac-field"><label for="prStatus">Status Historis</label><select class="ac-select" id="prStatus"><option value="ALL" ${prState.status === 'ALL' ? 'selected' : ''}>Semua Status</option><option value="CONFIRMED_HIST" ${prState.status === 'CONFIRMED_HIST' ? 'selected' : ''}>Terkonfirmasi</option><option value="REVERSAL_CONFIRMED_HIST" ${prState.status === 'REVERSAL_CONFIRMED_HIST' ? 'selected' : ''}>Konfirmasi Reversal</option></select></div>` +
          `<div class="ac-field"><label for="prDate">Tanggal Snapshot</label><select class="ac-select" id="prDate"><option value="ALL" ${prState.date === 'ALL' ? 'selected' : ''}>Semua Tanggal</option>${(d.availableDates || []).map((dt) => `<option value="${esc(dt)}" ${prState.date === dt ? 'selected' : ''}>${esc(dt)}</option>`).join('')}</select></div>` +
          `<label style="display:inline-flex;align-items:center;gap:6px;font-size:0.8rem;min-height:44px;cursor:pointer;"><input type="checkbox" id="prOnlyChartChk" ${prState.onlyChartAvailable ? 'checked' : ''}> Punya Candle Workstation</label>` +
          `<div style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="prApplyBtn">Saring</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="prResetBtn">Reset</button></div>` +
        `</div>` +

        `<div class="ac-split-62-38">` +
          `<section class="ac-panel">` +
            `<div class="ac-panel-head"><div><h2>Daftar Deteksi (${nfInt.format(d.filteredCount || 0)} cocok)</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">Halaman ${d.page} dari ${d.totalPages}</div></div></div>` +
            `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Daftar deteksi pola Pattern Radar" style="max-height:500px;"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Pola &amp; TF</th><th>Status Arsip</th><th class="ac-num"><button type="button" class="ac-sort-btn" data-pr-sort="heuristicScore">Skor</button></th><th class="ac-num"><button type="button" class="ac-sort-btn" data-pr-sort="dataDate">Tgl Snapshot</button></th><th>Chart</th></tr></thead><tbody>` +
              (list.length
                ? list.map((p) => {
                    const st = statusPill(p);
                    return `<tr data-pr-pick="${esc(p.patternId)}" aria-selected="${sel && p.patternId === sel.patternId ? 'true' : 'false'}">` +
                      `<td><strong>${esc(p.ticker)}</strong><div style="font-size:0.7rem;color:var(--ac-ink-3);">${esc(String(p.companyName || '').slice(0, 18))}</div></td>` +
                      `<td><strong>${esc(p.pattern)}</strong><div style="font-size:0.7rem;color:var(--ac-ink-3);">${esc(String(p.patternFamily).toUpperCase())} · ${esc(p.timeframe)} · ${esc(p.direction)}</div></td>` +
                      `<td><span class="ac-pill ${st.cls}">${esc(st.text)}</span></td>` +
                      `<td class="ac-num"><strong>${p.heuristicScore ?? '—'}</strong></td>` +
                      `<td class="ac-num">${esc(p.dataDate || '—')}</td>` +
                      `<td><button type="button" class="ac-btn ${p.hasChartFixture ? 'ac-btn-primary' : 'ac-btn-ghost'} ac-btn-sm" data-pr-focus="${esc(p.patternId)}">Buka Chart</button></td>` +
                    `</tr>`;
                  }).join('')
                : `<tr><td colspan="6" style="text-align:center;color:var(--ac-ink-3);padding:18px;">Tidak ada pola cocok untuk filter saat ini.</td></tr>`) +
            `</tbody></table></div>` +
            `<div class="ac-pagination-bar"><span>Menampilkan ${list.length} dari ${nfInt.format(d.filteredCount || 0)} pola</span><div style="display:flex;gap:6px;align-items:center;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="prPrevBtn" ${d.page <= 1 ? 'disabled' : ''}>Sebelumnya</button><span>Hal. ${d.page} / ${d.totalPages}</span><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="prNextBtn" ${d.page >= d.totalPages ? 'disabled' : ''}>Berikutnya</button></div></div>` +
          `</section>` +

          `<aside class="ac-inspector-panel" id="prInspector" data-testid="pr-detail-inspector" aria-label="Inspektor Detail Pola">` +
            (sel
              ? `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">` +
                  `<div><h2 style="margin:0;font-size:1.05rem;">${esc(sel.ticker)} · ${esc(sel.pattern)}</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">${esc(sel.patternId)} · Timeframe ${esc(sel.timeframe)} · ${esc(sel.availabilityTimeBasis)}</div></div>` +
                  `<span class="ac-pill ${statusPill(sel).cls}">${esc(statusPill(sel).text)}</span>` +
                `</div>` +
                `<div class="ac-disclosure-bar" style="margin-bottom:10px;">${sel.hasChartFixture ? 'Data candle 1D tersedia penuh di Chart Workstation.' : 'Data candle harian untuk ' + esc(sel.ticker) + ' belum tersedia; Chart Workstation akan menampilkan status kosong jujur.'}</div>` +
                `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">` +
                  `<div style="padding:8px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);"><div style="font-size:0.72rem;color:var(--ac-ink-3);">Harga Saat Snapshot</div><strong>${fmtRp(sel.currentPrice)}</strong></div>` +
                  `<div style="padding:8px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);"><div style="font-size:0.72rem;color:var(--ac-ink-3);">Zona PRZ / Konfirmasi</div><strong>${sel.prz ? (fmtRp(sel.prz.low) + ' - ' + fmtRp(sel.prz.high)) : fmtRp(sel.confirmation)}</strong></div>` +
                  `<div style="padding:8px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);"><div style="font-size:0.72rem;color:var(--ac-ink-3);">Target Historis (TP1 / TP2)</div><strong class="ac-pos">${fmtRp(sel.tp1)}${sel.tp2 ? ' / ' + fmtRp(sel.tp2) : ''}</strong></div>` +
                  `<div style="padding:8px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);"><div style="font-size:0.72rem;color:var(--ac-ink-3);">Invalidasi / SL</div><strong class="ac-neg">${fmtRp(sel.invalidation)}</strong></div>` +
                `</div>` +
                `<button type="button" class="ac-btn ac-btn-primary" id="prInspectFocusBtn" style="width:100%;">Buka &amp; Fokus Chart (${esc(sel.ticker)} · ${esc(sel.timeframe)})</button>`
              : `<p style="color:var(--ac-ink-3);">Pilih pola pada tabel untuk melihat detail level dan konteks tanggal.</p>`) +
          `</aside>` +
        `</div>` +
      `</div>`;

    const applyFilter = (resetPage = true) => {
      prState.q = container.querySelector('#prSearch')?.value || '';
      prState.family = container.querySelector('#prFamily')?.value || 'all';
      prState.direction = container.querySelector('#prDir')?.value || 'all';
      prState.status = container.querySelector('#prStatus')?.value || 'ALL';
      prState.date = container.querySelector('#prDate')?.value || 'ALL';
      prState.onlyChartAvailable = Boolean(container.querySelector('#prOnlyChartChk')?.checked);
      if (resetPage) prState.page = 1;
      render(container, appState, navigate, setTicker);
    };

    const focusOnChart = (p) => {
      if (!p) return;
      appState.pendingPatternFocus = {
        patternId: p.patternId,
        ticker: p.ticker,
        timeframe: p.timeframe || '1D',
        patternName: p.pattern,
        dataDate: p.dataDate,
        breakout: p.breakout,
        invalidation: p.invalidation,
        tp1: p.tp1,
        prz: p.prz
      };
      setTicker(p.ticker);
      navigate('analisis-saham');
    };

    container.querySelector('#prApplyBtn')?.addEventListener('click', () => applyFilter(true));
    container.querySelector('#prResetBtn')?.addEventListener('click', () => {
      Object.assign(prState, { q: '', family: 'all', direction: 'all', status: 'ALL', date: 'ALL', onlyChartAvailable: false, sort: 'heuristicScore', dir: 'desc', page: 1 });
      render(container, appState, navigate, setTicker);
    });
    container.querySelector('#prPrevBtn')?.addEventListener('click', () => { if (prState.page > 1) { prState.page--; render(container, appState, navigate, setTicker); } });
    container.querySelector('#prNextBtn')?.addEventListener('click', () => { if (prState.page < d.totalPages) { prState.page++; render(container, appState, navigate, setTicker); } });
    container.querySelectorAll('[data-pr-sort]').forEach((b) => b.addEventListener('click', () => {
      const s = b.getAttribute('data-pr-sort');
      prState.dir = prState.sort === s && prState.dir === 'desc' ? 'asc' : 'desc';
      prState.sort = s;
      prState.page = 1;
      render(container, appState, navigate, setTicker);
    }));
    container.querySelectorAll('[data-pr-pick]').forEach((tr) => tr.addEventListener('click', () => {
      prState.selectedPatternId = tr.getAttribute('data-pr-pick');
      render(container, appState, navigate, setTicker);
    }));
    container.querySelectorAll('[data-pr-focus]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      focusOnChart(list.find((x) => x.patternId === b.getAttribute('data-pr-focus')));
    }));
    container.querySelector('#prInspectFocusBtn')?.addEventListener('click', () => focusOnChart(sel));
  }

  root.ACPatternRadarModule = { render };
})(window);
