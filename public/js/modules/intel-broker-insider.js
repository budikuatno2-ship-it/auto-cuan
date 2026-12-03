'use strict';
(function (root) {
  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtIdrB(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    const n = Number(v);
    const abs = Math.abs(n);
    return (n < 0 ? '-' : '+') + 'Rp ' + nfDec.format(abs / 1e9) + ' M';
  }
  function fmtRp(v) {
    return (v == null || !Number.isFinite(Number(v))) ? '-' : ('Rp ' + nfInt.format(Math.round(Number(v))));
  }

  let cyInstance = null;
  let cyCleanup = null;
  let insFetchAbort = null;
  let intlSearchTimer = null;
  const intlState = { cat: 'all', q: '', page: 1, limit: 120, selectedTicker: null };
  const bhState = { broker: 'AK', period: '1d' };
  const BH_QUICK_BROKERS = ['AK', 'BK', 'YP', 'ZP', 'CC', 'RX', 'KZ', 'CG'];

  function formatLocalForeignUi(raw) {
    if (!raw) return '-';
    const u = String(raw).trim().toUpperCase();
    if (u === 'D' || u === 'L' || u === 'LOCAL' || u === 'LOKAL' || u === 'DOMESTIK') return 'Domestik';
    if (u === 'F' || u === 'A' || u === 'FOREIGN' || u === 'ASING') return 'Asing';
    return String(raw);
  }

  function formatPriceOrDash(v) {
    return (v != null && Number.isFinite(Number(v)) && Number(v) > 0) ? fmtRp(v) : '-';
  }

  function formatCompactIdrOrDash(v) {
    if (v == null || !Number.isFinite(Number(v)) || Number(v) <= 0) return '-';
    const n = Number(v);
    if (n >= 1e12) return 'Rp ' + nfDec.format(n / 1e12) + ' T';
    if (n >= 1e9) return 'Rp ' + nfDec.format(n / 1e9) + ' M';
    if (n >= 1e6) return 'Rp ' + nfDec.format(n / 1e6) + ' jt';
    return 'Rp ' + nfInt.format(Math.round(n));
  }

  async function renderSinyalIntelijen(container, appState, navigate, setTicker) {
    container.innerHTML = '<section class="ac-panel"><p>Memuat sinyal intelijen bandar...</p></section>';
    const qp = new URLSearchParams({
      cat: intlState.cat || 'all',
      q: intlState.q || '',
      page: String(intlState.page || 1),
      limit: String(intlState.limit || 120)
    });
    const r = await fetch(`/api/workspace/sinyal-intelijen?${qp.toString()}`);
    if (!r.ok) {
      container.innerHTML = `<section class="ac-panel"><h1>Sinyal Intelijen</h1><p>${r.status === 403 ? 'Fitur Sinyal Intelijen membutuhkan paket PRO, VIP, atau Admin.' : 'Error ' + r.status}</p></section>`;
      return;
    }
    const d = await r.json();
    intlState.page = d.page || intlState.page;

    const rows = (d.tickerSignals || []).filter((x) => x && x.ticker);
    if (!intlState.selectedTicker || !rows.some((x) => x.ticker === intlState.selectedTicker)) {
      intlState.selectedTicker = rows[0]?.ticker || null;
    }
    const sel = rows.find((x) => x.ticker === intlState.selectedTicker) || null;
    const sum = d.summary || {};

    container.innerHTML =
      `<div data-testid="module-sinyal-intelijen">` +
        `<header class="ac-editorial-head">` +
          `<div><h1>Sinyal Intelijen Pasar</h1><p class="ac-editorial-sub">Evaluasi ${nfInt.format(d.totalEvaluated)} saham per ${esc(d.updatedAt || '-')} berdasarkan bukti transaksi historis dan Wilder RSI(14).</p></div>` +
          `<input type="search" class="ac-input" id="intlSearchInp" aria-label="Cari kode saham sinyal intelijen" value="${esc(intlState.q)}" placeholder="Cari kode saham (${nfInt.format(d.totalEvaluated || 953)} emiten)..." style="width:clamp(230px,28vw,300px);">` +
        `</header>` +
        `<div class="ac-disclosure-bar">${esc(d.disclaimer)}</div>` +
        `<section class="ac-ledger-strip">` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Harga &lt; Modal Bandar</div><div class="ac-ledger-v">${sum.harga_di_bawah_modal_bandar_count || 0}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Silent Foreign Accum</div><div class="ac-ledger-v">${sum.silent_foreign_accumulation_count || 0}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Ritel Cutloss Ditampung</div><div class="ac-ledger-v">${sum.ritel_cutloss_bandar_nampung_count || 0}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Distribusi Ke Ritel</div><div class="ac-ledger-v">${sum.distribusi_ke_ritel_count || 0}</div></div>` +
        `</section>` +
        `<div style="margin-bottom:12px;" class="ac-seg-group">` +
          [['all', 'Semua'], ['harga_di_bawah_modal_bandar', 'Di Bawah Modal'], ['silent_foreign_accumulation', 'Silent Foreign'], ['ritel_cutloss_bandar_nampung', 'Bandar Nampung'], ['distribusi_ke_ritel', 'Distribusi']].map(([k, l]) =>
            `<button type="button" class="ac-seg-btn" data-intl-cat="${k}" aria-pressed="${intlState.cat === k}">${l}</button>`
          ).join('') +
        `</div>` +
        `<div class="ac-split-main-drawer">` +
          `<div>` +
            `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Tabel Sinyal Intelijen Pasar"><table class="ac-data-grid"><thead><tr><th class="ac-sticky-col">Emiten</th><th>Confluence</th><th class="ac-num">Sinyal (+)</th><th class="ac-num">Sinyal (-)</th><th class="ac-num">RSI(14)</th><th>Aksi</th></tr></thead><tbody>` +
              (rows.length
                ? rows.map((row) => `<tr data-intl-pick="${esc(row.ticker)}" aria-selected="${sel?.ticker === row.ticker}"><td class="ac-sticky-col"><strong>${esc(row.ticker)}</strong></td><td><span class="ac-pill ${row.confluence_badge === 'BULLISH' ? 'ac-pill-ok' : 'ac-pill-neutral'}">${esc(row.confluence_badge || 'NETRAL')}</span></td><td class="ac-num ac-pos">${row.bullish_signals_count ?? 0}</td><td class="ac-num ac-neg">${row.bearish_signals_count ?? 0}</td><td class="ac-num">${row.rsi14 != null && Number.isFinite(Number(row.rsi14)) ? nfDec.format(Number(row.rsi14)) : '-'}</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-intl-chart="${esc(row.ticker)}">Chart</button></td></tr>`).join('')
                : `<tr><td colspan="6" style="text-align:center;color:var(--ac-ink-3);padding:16px;">Tidak ada sinyal emiten yang cocok dengan filter saat ini.</td></tr>`) +
            `</tbody></table></div>` +
            `<div class="ac-pagination-bar" data-testid="intl-pagination-bar"><span>Total ditemukan: <strong>${nfInt.format(d.filteredTotal ?? rows.length)}</strong> emiten</span><div style="display:flex;gap:6px;align-items:center;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="intlPrevBtn" ${(d.page || 1) <= 1 ? 'disabled' : ''}>Sebelumnya</button><span>Hal. ${d.page || 1} / ${d.totalPages || 1}</span><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="intlNextBtn" ${(d.page || 1) >= (d.totalPages || 1) ? 'disabled' : ''}>Berikutnya</button></div></div>` +
          `</div>` +
          `<aside class="ac-inspector-panel">` +
            (sel ? `<h2 style="margin-top:0;">Bukti Sinyal ${esc(sel.ticker)}</h2><p style="font-size:0.76rem;color:var(--ac-ink-3);">Evaluasi: ${esc(sel.evaluated_at || d.updatedAt || '-')}</p>` +
              `<ul style="padding-left:18px;font-size:0.8125rem;color:var(--ac-ink-2);">${Object.entries(sel.signals || {}).map(([k, v]) => {
                const labelMap = {
                  harga_di_bawah_modal_bandar: 'Harga < Modal Bandar',
                  silent_foreign_accumulation: 'Akumulasi Asing Senyap',
                  ritel_cutloss_vs_bandar: 'Ritel Cutloss Ditampung',
                  ritel_cutloss_bandar_nampung: 'Ritel Cutloss Ditampung',
                  distribusi_ke_ritel: 'Distribusi ke Ritel',
                  concentration_ratio: 'Rasio Konsentrasi Bandar'
                };
                return `<li><strong>${esc(labelMap[k] || k)}</strong>: ${v.matched ? 'Terpenuhi' : 'Tidak'}</li>`;
              }).join('')}</ul>` +
              `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" data-intl-chart="${esc(sel.ticker)}">Buka di Chart ${esc(sel.ticker)}</button>`
            : '<p>Pilih baris untuk rincian bukti.</p>') +
          `</aside>` +
        `</div>` +
      `</div>`;

    container.querySelector('#intlSearchInp')?.addEventListener('input', (e) => {
      intlState.q = e.target.value;
      intlState.page = 1;
      if (intlSearchTimer) clearTimeout(intlSearchTimer);
      intlSearchTimer = setTimeout(async () => {
        await renderSinyalIntelijen(container, appState, navigate, setTicker);
        const inp = container.querySelector('#intlSearchInp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }, 150);
    });
    container.querySelector('#intlPrevBtn')?.addEventListener('click', () => { if (intlState.page > 1) { intlState.page -= 1; renderSinyalIntelijen(container, appState, navigate, setTicker); } });
    container.querySelector('#intlNextBtn')?.addEventListener('click', () => { if (intlState.page < (d.totalPages || 1)) { intlState.page += 1; renderSinyalIntelijen(container, appState, navigate, setTicker); } });
    container.querySelectorAll('[data-intl-cat]').forEach((b) => b.addEventListener('click', () => { intlState.cat = b.getAttribute('data-intl-cat'); intlState.page = 1; renderSinyalIntelijen(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-intl-pick]').forEach((tr) => tr.addEventListener('click', () => { intlState.selectedTicker = tr.getAttribute('data-intl-pick'); setTicker(intlState.selectedTicker); renderSinyalIntelijen(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-intl-chart]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); setTicker(b.getAttribute('data-intl-chart')); navigate('analisis-saham'); }));
  }

  async function renderBrokerHunter(container, appState, navigate, setTicker) {
    container.innerHTML = '<section class="ac-panel"><p>Memuat aktivitas sekuritas Broker Hunter...</p></section>';
    const r = await fetch(`/api/workspace/broker-hunter?broker=${encodeURIComponent(bhState.broker)}&period=${encodeURIComponent(bhState.period)}`);
    if (!r.ok) {
      container.innerHTML = `<section class="ac-panel"><h1>Broker Hunter</h1><p>${r.status === 403 ? 'Fitur Broker Hunter membutuhkan paket PRO, VIP, atau Admin.' : 'Error ' + r.status}</p></section>`;
      return;
    }
    const d = await r.json();
    const bd = d.data || {};
    const acc = Array.isArray(bd.top_accumulated) ? bd.top_accumulated.slice(0, 15) : [];
    const dist = Array.isArray(bd.top_distributed) ? bd.top_distributed.slice(0, 15) : [];
    const allBrokers = Array.isArray(d.brokers) && d.brokers.length ? d.brokers : BH_QUICK_BROKERS;
    const quickBrokers = Array.from(new Set([d.broker, ...BH_QUICK_BROKERS].filter((b) => allBrokers.includes(b)))).slice(0, 8);

    container.innerHTML =
      `<div data-testid="module-broker-hunter">` +
        `<header class="ac-editorial-head">` +
          `<div><h1>Broker Hunter: ${esc(d.broker)} (${esc(bd.broker_name || '-')})</h1><p class="ac-editorial-sub">Rentang: ${esc(bd.date_range_label || d.period)} · Saham aktif: ${bd.total_stocks_active || 0} · Total broker tersedia: ${allBrokers.length}</p></div>` +
          `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">` +
            `<select class="ac-select" id="bhBrokerSel" aria-label="Pilih dari semua kode broker" style="width:120px;">${allBrokers.map((br) => `<option value="${esc(br)}" ${bhState.broker === br ? 'selected' : ''}>${esc(br)}</option>`).join('')}</select>` +
            `<div class="ac-seg-group">${quickBrokers.map((br) => `<button type="button" class="ac-seg-btn" data-bh-br="${esc(br)}" aria-pressed="${bhState.broker === br}">${esc(br)}</button>`).join('')}</div>` +
            `<div class="ac-seg-group">${['1d', '7d', '30d'].map((p) => `<button type="button" class="ac-seg-btn" data-bh-per="${p}" aria-pressed="${bhState.period === p}">${p.toUpperCase()}</button>`).join('')}</div>` +
          `</div>` +
        `</header>` +
        `<div class="ac-disclosure-bar">${esc(d.disclaimer)}</div>` +
        `<div class="ac-split-55-45">` +
          `<section class="ac-panel"><h2>Akumulasi Netto Terbesar (${esc(d.broker)})</h2><div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Akumulasi netto terbesar"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th class="ac-num">Netto (Rp)</th><th class="ac-num">Lot Netto</th><th>Aksi</th></tr></thead><tbody>` +
            (acc.length ? acc.map((x) => `<tr><td><strong>${esc(x.ticker)}</strong></td><td class="ac-num ac-pos">${fmtIdrB(x.net_val)}</td><td class="ac-num">${nfInt.format(x.net_lot || 0)}</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-bh-chart="${esc(x.ticker)}">Chart</button></td></tr>`).join('') : '<tr><td colspan="4">Tidak ada data akumulasi.</td></tr>') +
          `</tbody></table></div></section>` +
          `<section class="ac-panel"><h2>Distribusi Netto Terbesar (${esc(d.broker)})</h2><div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Distribusi netto terbesar"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th class="ac-num">Netto (Rp)</th><th class="ac-num">Lot Netto</th><th>Aksi</th></tr></thead><tbody>` +
            (dist.length ? dist.map((x) => `<tr><td><strong>${esc(x.ticker)}</strong></td><td class="ac-num ac-neg">${fmtIdrB(x.net_val)}</td><td class="ac-num">${nfInt.format(x.net_lot || 0)}</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-bh-chart="${esc(x.ticker)}">Chart</button></td></tr>`).join('') : '<tr><td colspan="4">Tidak ada data distribusi.</td></tr>') +
          `</tbody></table></div></section>` +
        `</div>` +
      `</div>`;

    container.querySelector('#bhBrokerSel')?.addEventListener('change', (e) => { bhState.broker = e.target.value; renderBrokerHunter(container, appState, navigate, setTicker); });
    container.querySelectorAll('[data-bh-br]').forEach((b) => b.addEventListener('click', () => { bhState.broker = b.getAttribute('data-bh-br'); renderBrokerHunter(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-bh-per]').forEach((b) => b.addEventListener('click', () => { bhState.period = b.getAttribute('data-bh-per'); renderBrokerHunter(container, appState, navigate, setTicker); }));
    container.querySelectorAll('[data-bh-chart]').forEach((b) => b.addEventListener('click', () => { setTicker(b.getAttribute('data-bh-chart')); navigate('analisis-saham'); }));
  }

  const insUi = {
    tab: 'graf',
    txScope: 'TICKER',
    txAction: 'ALL',
    txSort: 'date_desc',
    rosterSort: 'ticker_asc',
    chgScope: 'ALL',
    chgDir: 'ALL',
    chgSort: 'abs_desc',
    graphFullscreen: false,
    relationFilter: 'ALL',
    graphSearchQ: '',
    searchQ: '',
    txDateFrom: '',
    txDateTo: '',
    txPage: 1,
    rosterPage: 1,
    chgPage: 1,
    selectedEntity: null,
    themeObserver: null
  };

  function getCytoPalette() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      isDark,
      emitenBg: isDark ? '#3DC79B' : '#0E6650',
      emitenTextBg: isDark ? '#141B19' : '#FFFFFF',
      controllerBg: isDark ? '#F0B43B' : '#9A5B00',
      substantialBg: isDark ? '#E0865B' : '#B4532A',
      minorityBg: isDark ? '#9F90E6' : '#5B4B9E',
      insiderBg: isDark ? '#2DD4BF' : '#0F766E',
      linkedBg: isDark ? '#589DF0' : '#1E5288',
      nodeText: isDark ? '#F2F5F3' : '#171D1B',
      edgeColor: isDark ? '#5C6F69' : '#85918B',
      edgeCtrl: isDark ? '#F0B43B' : '#9A5B00',
      edgeSubstantial: isDark ? '#E0865B' : '#B4532A',
      edgeMinority: isDark ? '#9F90E6' : '#5B4B9E',
      edgeCross: isDark ? '#589DF0' : '#1E5288',
      edgeLabel: isDark ? '#DDE5E1' : '#33403B',
      edgeLabelBg: isDark ? '#18211F' : '#F4F3EE'
    };
  }

  function resolveNodeRole(n) {
    if (n.entityRole) return n.entityRole;
    if (n.type === 'emiten' || n.isTarget) return 'emiten';
    if (n.type === 'emiten_linked' || n.type === 'ticker') return 'emiten_linked';
    if (n.type === 'insider_actor') return 'insider_actor';
    const pct = n.percentage == null || n.percentage === '' ? NaN : Number(n.percentage);
    const cat = String(n.category || '').toLowerCase();
    const isExplicitNonController = /\bnon[-\s_]?pengendali\b|\bnon[-\s_]?controlling\b|\bbukan\s+pengendali\b/i.test(cat);
    const isPositiveController = /\b(pengendali|controller|controlling|ubo|ultimate\s+beneficial)\b/i.test(cat);
    if (n.isController === true || n.controlEvidence || n.uboEvidence || (!isExplicitNonController && isPositiveController)) {
      return 'controller';
    }
    if (Number.isFinite(pct) && pct >= 20) return 'major_holder_ge20';
    if (Number.isFinite(pct) && pct >= 5) return 'substantial_holder';
    if (Number.isFinite(pct)) return 'minority_holder';
    return 'unknown_holder';
  }

  function describeRoleLabel(role) {
    switch (role) {
      case 'emiten': return 'Emiten Utama';
      case 'controller': return 'Pengendali / UBO Terverifikasi';
      case 'affiliate':
      case 'affiliate_non_controller': return 'Afiliasi Tercatat';
      case 'major_holder_ge20': return 'Kepemilikan >=20% (Tanpa Bukti UBO)';
      case 'substantial_holder': return 'Kepemilikan >=5% (5%-19.99%)';
      case 'minority_holder': return 'Kepemilikan Tercatat <5%';
      case 'unknown_holder': return 'Kepemilikan Tidak Tercantum (Data Kosong)';
      case 'insider_actor': return 'Pelaku Transaksi Insider (BEI)';
      case 'emiten_linked': return 'Emiten Terkait Lintas Kepemilikan';
      default: return 'Entitas Tercatat';
    }
  }

  function renderInspectorPanelHtml(entity, ticker, txCountAll) {
    const e = entity || {};
    const fields = Array.isArray(e.fields) ? e.fields : [];
    const txHistory = Array.isArray(e.txHistory) ? e.txHistory : [];
    const details = Array.isArray(e.details) ? e.details : [];
    return (
      `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">` +
        `<h2 style="margin:0;font-size:1rem;word-break:break-word;">${esc(e.title || ticker)}</h2>` +
        `<span class="ac-pill ac-pill-brand">${esc(e.badge || 'Inspektor Entitas')}</span>` +
      `</div>` +
      `<p style="font-size:0.82rem;color:var(--ac-ink-2);margin:0 0 10px;">${esc(e.subtitle || '')}</p>` +
      (fields.length
        ? `<dl style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px;margin:0 0 10px;padding:10px 0;border-top:1px solid var(--ac-border-hairline);border-bottom:1px solid var(--ac-border-hairline);font-size:0.78rem;">` +
            fields.map(([k, v]) => `<div><dt style="color:var(--ac-ink-3);font-size:0.71rem;">${esc(k)}</dt><dd style="margin:2px 0 0;font-weight:600;color:var(--ac-ink);word-break:break-word;">${esc(v == null || v === '' ? '-' : String(v))}</dd></div>`).join('') +
          `</dl>`
        : '') +
      (txHistory.length
        ? `<div style="margin-bottom:10px;"><div style="font-size:0.75rem;font-weight:700;color:var(--ac-ink-3);margin-bottom:6px;">Histori Transaksi Terkait (${txHistory.length})</div>` +
            `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Histori transaksi entitas" style="max-height:200px;"><table class="ac-data-grid is-compact" style="font-size:0.74rem;"><thead><tr><th>Tanggal</th><th>Aksi</th><th class="ac-num">Lembar</th><th class="ac-num">Harga</th><th>Broker</th></tr></thead><tbody>` +
              txHistory.map((t) => `<tr><td>${esc(t.date || '-')}</td><td><span class="ac-pill ${t.action_type === 'BUY' ? 'ac-pill-ok' : (t.action_type === 'SELL' ? 'ac-pill-bad' : 'ac-pill-neutral')}">${esc(t.actionLabel || t.action_type)}</span></td><td class="ac-num ${(t.shares_change || 0) > 0 ? 'ac-pos' : ((t.shares_change || 0) < 0 ? 'ac-neg' : '')}">${t.shares_change != null ? nfInt.format(t.shares_change) : '-'}</td><td class="ac-num">${esc(formatPriceOrDash(t.price))}</td><td>${esc(t.broker || '-')}</td></tr>`).join('') +
            `</tbody></table></div>` +
          `</div>`
        : '') +
      (details.length
        ? `<div style="border-top:1px solid var(--ac-border-hairline);padding-top:8px;">` +
            `<div style="font-size:0.75rem;font-weight:700;color:var(--ac-ink-3);margin-bottom:6px;">Rincian Relasi &amp; Sumber</div>` +
            `<ul style="margin:0;padding-left:18px;font-size:0.8rem;display:flex;flex-direction:column;gap:4px;">` +
              details.map((line) => `<li>${esc(line)}</li>`).join('') +
            `</ul>` +
          `</div>`
        : '') +
      `<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">` +
        `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insSwitchTxTabBtn">Lihat ${txCountAll} Transaksi ${esc(ticker)}</button>` +
      `</div>`
    );
  }

  function destroyInsiderGraphResources() {
    if (cyCleanup) {
      try { cyCleanup(); } catch (_) {}
      cyCleanup = null;
    }
    if (cyInstance) {
      try { cyInstance.destroy(); } catch (_) {}
      cyInstance = null;
    }
    if (insUi.themeObserver) {
      try { insUi.themeObserver.disconnect(); } catch (_) {}
      insUi.themeObserver = null;
    }
  }

  async function renderInsider(container, appState, navigate, setTicker) {
    destroyInsiderGraphResources();
    if (insFetchAbort) { try { insFetchAbort.abort(); } catch (_) {} }
    insFetchAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const reqSignal = insFetchAbort ? insFetchAbort.signal : undefined;

    container.innerHTML = '<section class="ac-panel" role="status"><p>Memuat intelijen kepemilikan KSEI dan transaksi insider...</p></section>';
    const params = new URLSearchParams({
      ticker: appState.ticker || 'BBCA',
      txScope: insUi.tab === 'transaksi' ? insUi.txScope : 'TICKER',
      txAction: insUi.txAction || 'ALL',
      txSort: insUi.txSort || 'date_desc',
      rosterSort: insUi.rosterSort || 'ticker_asc',
      chgScope: insUi.chgScope || 'ALL',
      chgDir: insUi.chgDir || 'ALL',
      chgSort: insUi.chgSort || 'abs_desc',
      q: insUi.searchQ || '',
      txDateFrom: insUi.txDateFrom || '',
      txDateTo: insUi.txDateTo || '',
      txPage: String(insUi.txPage || 1),
      txLimit: '80',
      rosterPage: String(insUi.rosterPage || 1),
      rosterLimit: '60',
      chgPage: String(insUi.chgPage || 1),
      chgLimit: '80'
    });
    let r;
    try {
      r = await fetch(`/api/workspace/insider?${params.toString()}`, { signal: reqSignal });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      container.innerHTML = '<section class="ac-panel"><h1>Insider</h1><p>Gagal memuat data jaringan kepemilikan. Periksa koneksi lalu coba muat ulang.</p></section>';
      return;
    }
    if (!r.ok) {
      container.innerHTML = `<section class="ac-panel"><h1>Insider</h1><p>Error ${r.status} saat memuat intelijen kepemilikan.</p></section>`;
      return;
    }
    const d = await r.json();
    if (reqSignal && reqSignal.aborted) return;

    const rawNet = d.network?.network || { nodes: [], edges: [] };
    const roster = d.ownershipRoster || [];
    const txs = d.transactions || [];
    const changes = d.ownershipChanges || [];
    const availTickers = d.availableTickers || [];
    const sum = d.summary || {};

    const filteredEdges = (rawNet.edges || []).filter((e) => {
      if (insUi.relationFilter === 'ALL') return true;
      if (insUi.relationFilter === 'OWNERSHIP_ALL') return !String(e.relationType || '').startsWith('INSIDER_');
      if (insUi.relationFilter === 'INSIDER_ALL') return String(e.relationType || '').startsWith('INSIDER_');
      if (insUi.relationFilter === 'INSIDER_BUY') return e.relationType === 'INSIDER_BUY';
      if (insUi.relationFilter === 'INSIDER_SELL') return e.relationType === 'INSIDER_SELL';
      if (insUi.relationFilter === 'CROSS') return e.relationType === 'CROSS_EMITEN';
      if (insUi.relationFilter === 'CONTROLLER') return e.relationType === 'CONTROLLER_KSEI';
      if (insUi.relationFilter === 'GE_20') return e.relationType === 'OWNERSHIP_GE_20' || e.relationType === 'CONTROLLER_KSEI';
      if (insUi.relationFilter === 'GE_5') return e.relationType === 'CONTROLLER_KSEI' || e.relationType === 'OWNERSHIP_GE_20' || e.relationType === 'OWNERSHIP_GE_5';
      if (insUi.relationFilter === 'LT_5') return e.relationType === 'OWNERSHIP_LT_5';
      return true;
    });
    const connectedIds = new Set();
    filteredEdges.forEach((e) => { connectedIds.add(e.source); connectedIds.add(e.target); });
    const filteredNodes = insUi.relationFilter === 'ALL'
      ? (rawNet.nodes || [])
      : (rawNet.nodes || []).filter((n) => resolveNodeRole(n) === 'emiten' || connectedIds.has(n.id));

    const kseiOwn = d.kseiOwnership;
    const invList = kseiOwn?.investors || [];
    const ge5Count = invList.filter((i) => Number(i.percentage) >= 5).length;
    const lt5Count = invList.filter((i) => Number(i.percentage) < 5).length;
    const tickerTxAll = Number(sum.tickerTransactionsCount || 0);

    if (!insUi.selectedEntity || insUi.selectedEntity._forTicker !== d.ticker) {
      const topInv = invList[0];
      insUi.selectedEntity = {
        _forTicker: d.ticker,
        badge: 'Ringkasan Emiten',
        title: d.ticker + (kseiOwn?.name ? ' · ' + kseiOwn.name : ''),
        subtitle: kseiOwn
          ? `Free Float KSEI ${kseiOwn.freeFloat != null ? nfDec.format(kseiOwn.freeFloat) + '%' : '-'} · ${ge5Count} entitas >=5% & ${lt5Count} entitas <5%`
          : 'Ringkasan Emiten KSEI',
        fields: [
          ['Jenis Entitas', 'Emiten Tercatat BEI'],
          ['Sektor', kseiOwn?.sector || '-'],
          ['Free Float KSEI', kseiOwn?.freeFloat != null ? nfDec.format(kseiOwn.freeFloat) + '%' : '-'],
          ['Tanggal Sumber', d.kseiAsOf || '-'],
          ['Pemegang Terbesar', topInv ? topInv.investorName : '-'],
          ['Status Kendali', topInv && (topInv.isController || topInv.controllerOrAffiliate === 'CONTROLLER') ? 'Terverifikasi KSEI' : 'Lihat Daftar KSEI'],
          ['Sumber Resmi', 'KSEI & Keterbukaan BEI'],
          ['Transaksi Emiten', `${nfInt.format(tickerTxAll)} pengungkapan`]
        ],
        txHistory: (txs || []).slice(0, 6),
        details: kseiOwn
          ? invList.slice(0, 6).map((i) => {
              const roleM = i.isController || i.controllerOrAffiliate === 'CONTROLLER'
                ? 'Pengendali Terverifikasi KSEI'
                : (i.isAffiliate || i.controllerOrAffiliate === 'AFFILIATE'
                  ? 'Afiliasi Tercatat'
                  : (Number(i.percentage) >= 20 ? 'Kepemilikan >=20% (Bukan Otomatis UBO)' : (Number(i.percentage) >= 5 ? 'Kepemilikan >=5%' : 'Tercatat <5%')));
              return `${i.investorName} (${i.percentage != null ? nfDec.format(i.percentage) + '%' : '-'} · ${roleM})`;
            })
          : ['Belum terdapat daftar kepemilikan KSEI pada basis data untuk emiten ini.']
      };
    }

    container.innerHTML =
      `<div data-testid="module-insider" data-ticker="${esc(d.ticker)}">` +
        `<header class="ac-editorial-head">` +
          `<div>` +
            `<h1>Intelijen Insider &amp; Jaringan KSEI (${esc(d.ticker)})</h1>` +
            `<p class="ac-editorial-sub">Basis data resmi KSEI per ${esc(d.kseiAsOf || '-')} (${nfInt.format(sum.totalIssuersInRoster || 0)} emiten). Memisahkan kepemilikan &gt;=20%, &gt;=5%, &lt;5%, pelaku insider, dan relasi lintas emiten.</p>` +
          `</div>` +
          `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">` +
            `<form id="insTickerGoForm" style="display:flex;gap:4px;"><input class="ac-input ac-input-sm" id="insTickerGoInp" aria-label="Ganti kode emiten insider" placeholder="Kode (mis. WMUU)" value="${esc(d.ticker)}" style="width:130px;"><button type="submit" class="ac-btn ac-btn-ghost ac-btn-sm">Muat</button></form>` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="insGoChartBtn">Buka Chart ${esc(d.ticker)}</button>` +
          `</div>` +
        `</header>` +

        `<section class="ac-ledger-strip" aria-label="Ringkasan Kepemilikan dan Transaksi">` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Emiten Basis KSEI</div><div class="ac-ledger-v">${nfInt.format(sum.totalIssuersInRoster || roster.length)}</div><div class="ac-ledger-note">KSEI resmi (${esc(d.kseiAsOf || '-')})</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Transaksi Insider (Ter-dedup)</div><div class="ac-ledger-v">${nfInt.format(sum.totalTransactionsRecorded || 0)}</div><div class="ac-ledger-note">${nfInt.format(sum.buyCount || 0)} Beli · ${nfInt.format(sum.sellCount || 0)} Jual</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Free Float KSEI (${esc(d.ticker)})</div><div class="ac-ledger-v">${kseiOwn?.freeFloat != null ? nfDec.format(kseiOwn.freeFloat) + '%' : '-'}</div><div class="ac-ledger-note">${kseiOwn ? esc(kseiOwn.sector || 'Tercatat') : 'Belum tersedia di KSEI'}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Perubahan Porsi KSEI</div><div class="ac-ledger-v">${nfInt.format(sum.ownershipChangeAlerts || 0)}</div><div class="ac-ledger-note">Perubahan &Delta;% antar-periode</div></div>` +
        `</section>` +

        `<div class="ac-filter-bar">` +
          `<div class="ac-field"><label for="insSearchInp">Filter Daftar / Transaksi</label><input type="search" class="ac-input" id="insSearchInp" placeholder="Cari emiten, pemegang saham, atau insider..." value="${esc(insUi.searchQ)}"></div>` +
          `<div class="ac-field" style="flex:2 1 320px;"><label>Emiten Populer</label>` +
            `<div style="display:flex;gap:4px;flex-wrap:wrap;">` +
              availTickers.slice(0, 14).map((tk) => `<button type="button" class="ac-btn ${tk === d.ticker ? 'ac-btn-primary' : 'ac-btn-ghost'} ac-btn-sm" data-ins-pick="${esc(tk)}">${esc(tk)}</button>`).join('') +
            `</div>` +
          `</div>` +
        `</div>` +

        `<div class="ac-subtabs-row" role="tablist" aria-label="Sub-halaman Insider Intelligence">` +
          `<button type="button" class="ac-subtab-btn" role="tab" data-ins-tab="graf" aria-selected="${insUi.tab === 'graf'}">Graf Afiliasi</button>` +
          `<button type="button" class="ac-subtab-btn" role="tab" data-ins-tab="kepemilikan" aria-selected="${insUi.tab === 'kepemilikan'}">Kepemilikan KSEI (${nfInt.format(sum.totalIssuersInRoster || roster.length)})</button>` +
          `<button type="button" class="ac-subtab-btn" role="tab" data-ins-tab="perubahan" aria-selected="${insUi.tab === 'perubahan'}">Perubahan Kepemilikan (${nfInt.format(d.ownershipChangesMatched ?? d.ownershipChangesTotal ?? changes.length)})</button>` +
          `<button type="button" class="ac-subtab-btn" role="tab" data-ins-tab="transaksi" aria-selected="${insUi.tab === 'transaksi'}">Transaksi Insider (${nfInt.format(d.allTransactionsCount || txs.length)})</button>` +
        `</div>` +

        `<div class="ac-disclosure-bar">${esc(d.disclaimer)}</div>` +
        `<div id="insTabBody" data-rendered-ins-tab="${esc(insUi.tab)}" data-rendered-txscope="${esc(insUi.txScope)}"></div>` +
      `</div>`;

    const tabBody = container.querySelector('#insTabBody');

    if (insUi.tab === 'graf') {
      tabBody.innerHTML =
        `<div class="ac-split-62-38">` +
          `<section class="ac-panel">` +
            `<div class="ac-panel-head" style="gap:10px;align-items:flex-end;">` +
              `<div><h2>Graf Jaringan Kepemilikan ${esc(d.ticker)}</h2><span class="ac-pill ac-pill-info" data-testid="ins-graph-counts">${filteredNodes.length} Node · ${filteredEdges.length} Relasi · KSEI ${esc(d.kseiAsOf || '-')}</span></div>` +
              `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">` +
                `<input type="search" class="ac-input ac-input-sm" id="insGraphSearchInp" aria-label="Cari entitas di dalam graf" placeholder="Cari entitas graf..." value="${esc(insUi.graphSearchQ)}" style="width:185px;">` +
                `<select class="ac-select" id="insRelFilterSel" aria-label="Filter jenis relasi graf" style="width:190px;">` +
                  `<option value="ALL" ${insUi.relationFilter === 'ALL' ? 'selected' : ''}>Semua Relasi</option>` +
                  `<option value="OWNERSHIP_ALL" ${insUi.relationFilter === 'OWNERSHIP_ALL' ? 'selected' : ''}>Hanya Kepemilikan KSEI</option>` +
                  `<option value="CONTROLLER" ${insUi.relationFilter === 'CONTROLLER' ? 'selected' : ''}>Pengendali Terverifikasi</option>` +
                  `<option value="GE_20" ${insUi.relationFilter === 'GE_20' ? 'selected' : ''}>Kepemilikan &gt;=20%</option>` +
                  `<option value="GE_5" ${insUi.relationFilter === 'GE_5' ? 'selected' : ''}>Kepemilikan &gt;=5%</option>` +
                  `<option value="LT_5" ${insUi.relationFilter === 'LT_5' ? 'selected' : ''}>Kepemilikan &lt;5%</option>` +
                  `<option value="INSIDER_ALL" ${insUi.relationFilter === 'INSIDER_ALL' ? 'selected' : ''}>Semua Transaksi Insider</option>` +
                  `<option value="INSIDER_BUY" ${insUi.relationFilter === 'INSIDER_BUY' ? 'selected' : ''}>Transaksi Beli Insider</option>` +
                  `<option value="INSIDER_SELL" ${insUi.relationFilter === 'INSIDER_SELL' ? 'selected' : ''}>Transaksi Jual Insider</option>` +
                  `<option value="CROSS" ${insUi.relationFilter === 'CROSS' ? 'selected' : ''}>Relasi Lintas Emiten</option>` +
                `</select>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insZoomInBtn" aria-label="Perbesar graf">Zoom +</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insZoomOutBtn" aria-label="Perkecil graf">Zoom -</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insCenterBtn" aria-label="Pusatkan graf">Center</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insFitBtn" aria-label="Fit dan reset viewport graf">Fit / Reset</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insFocusSelBtn" disabled>Fokus Entitas</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insFsGraphBtn">${insUi.graphFullscreen ? 'Tutup Layar Penuh' : 'Layar Penuh Graf'}</button>` +
              `</div>` +
            `</div>` +
            (filteredNodes.length
              ? `<div style="position:relative;">` +
                  `<div class="ac-cyto-box ${insUi.graphFullscreen ? 'is-fullscreen-graph' : ''}" id="insCytoBox" tabindex="0" role="region" aria-label="Graf jaringan kepemilikan saham ${esc(d.ticker)}" style="min-height:460px;height:${insUi.graphFullscreen ? '76vh' : 'clamp(460px,54vh,560px)'};"></div>` +
                  `<div id="insGraphHoverTip" hidden style="position:absolute;left:10px;bottom:10px;z-index:5;max-width:calc(100% - 20px);padding:6px 10px;border-radius:var(--r-sm);background:var(--ac-surface);border:1px solid var(--ac-border-strong);font-size:0.78rem;color:var(--ac-ink);box-shadow:0 4px 12px rgba(0,0,0,0.12);pointer-events:none;"></div>` +
                `</div>` +
                `<div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap;align-items:center;" aria-label="Akses cepat entitas graf via keyboard">` +
                  `<span style="font-size:0.72rem;color:var(--ac-ink-3);margin-right:4px;">Entitas:</span>` +
                  filteredNodes.slice(0, 12).map((n) => `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ins-node-pick="${esc(n.id)}" title="${esc(n.fullName || n.label)}">${esc((n.fullName || n.label || n.id).slice(0, 26))}</button>`).join('') +
                `</div>` +
                `<div data-testid="ins-graph-legend" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:0.75rem;color:var(--ac-ink-2);">` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#0E6650;display:inline-block;"></span>Emiten Utama</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#9A5B00;border:2px solid #F0B43B;display:inline-block;"></span>Pengendali / UBO Terverifikasi</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#D97706;display:inline-block;"></span>Kepemilikan &gt;=20% (Belum Tentu UBO)</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#B4532A;display:inline-block;"></span>Kepemilikan &gt;=5% (Non-Pengendali)</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#5B4B9E;display:inline-block;"></span>Kepemilikan &lt;5%</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;transform:rotate(45deg);background:#0F766E;display:inline-block;"></span>Pelaku Transaksi Insider</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:12px;height:8px;border-radius:2px;background:#1E5288;display:inline-block;"></span>Emiten Lintas Kepemilikan</span>` +
                `</div>` +
                `<div style="margin-top:4px;font-size:0.73rem;color:var(--ac-ink-3);">Porsi kepemilikan &gt;=20% tidak disamakan dengan Pengendali/UBO tanpa bukti kendali eksplisit. Klik node atau garis untuk detail penuh dan histori transaksi di Inspektor.</div>`
              : `<div style="padding:28px 16px;text-align:center;border:1px dashed var(--ac-border-strong);border-radius:var(--r-sm);" data-testid="ins-graph-empty">` +
                  `<strong>Graf Afiliasi Tidak Tersedia untuk filter / emiten ${esc(d.ticker)}.</strong>` +
                  `<p style="color:var(--ac-ink-2);margin:6px 0 0;">Data jaringan kepemilikan KSEI atau relasi yang dipilih belum ditemukan. Tidak ada node tiruan yang dibuat.</p>` +
                `</div>`) +
          `</section>` +
          `<aside class="ac-inspector-panel" id="insEntityInspector" data-testid="ins-entity-inspector" aria-label="Detail Entitas Terpilih">` +
            renderInspectorPanelHtml(insUi.selectedEntity, d.ticker, tickerTxAll) +
          `</aside>` +
        `</div>`;
    } else if (insUi.tab === 'kepemilikan') {
      tabBody.innerHTML =
        `<section class="ac-panel">` +
          `<div class="ac-panel-head"><div><h2>Komposisi Pemegang Saham Tercatat KSEI (${esc(d.ticker)})</h2><span class="ac-pill ac-pill-neutral">KSEI ${esc(d.kseiAsOf || '-')}</span></div></div>` +
          (kseiOwn
            ? `<div style="margin-bottom:14px;padding:12px;border:1px solid var(--ac-border-strong);border-radius:var(--r-sm);background:var(--ac-bg);">` +
                `<strong>${esc(kseiOwn.ticker)} · ${esc(kseiOwn.name)}</strong> (${esc(kseiOwn.sector)}) | Free Float KSEI: <strong>${kseiOwn.freeFloat != null ? nfDec.format(kseiOwn.freeFloat) + '%' : '-'}</strong>` +
                `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Komposisi pemegang saham KSEI" style="margin-top:8px;"><table class="ac-data-grid is-compact"><thead><tr><th>Pemegang Saham</th><th>Klasifikasi Porsi</th><th>Jenis</th><th>Asal / Domisili</th><th class="ac-num">Jumlah Saham</th><th class="ac-num">Porsi (%)</th></tr></thead><tbody>` +
                  invList.map((inv) => {
                    const pct = Number(inv.percentage);
                    const isVerifiedCtrl = Boolean(inv.isController || inv.controllerOrAffiliate === 'CONTROLLER' || inv.controlEvidence || inv.uboEvidence);
                    const isAffiliate = !isVerifiedCtrl && Boolean(inv.isAffiliate || inv.controllerOrAffiliate === 'AFFILIATE');
                    const cls = isVerifiedCtrl ? 'Pengendali Terverifikasi' : (isAffiliate ? 'Afiliasi Tercatat' : (pct >= 20 ? 'Kepemilikan >=20% (Belum UBO)' : (pct >= 5 ? 'Kepemilikan >=5%' : 'Tercatat <5%')));
                    const pillCls = isVerifiedCtrl ? 'ac-pill-warn' : (pct >= 5 || isAffiliate ? 'ac-pill-info' : 'ac-pill-neutral');
                    const lfText = inv.localForeignLabel || formatLocalForeignUi(inv.localForeign);
                    return `<tr><td><strong>${esc(inv.investorName)}</strong>${inv.investorSlug ? '<div style="font-size:0.7rem;color:var(--ac-ink-3);">ID: ' + esc(inv.investorSlug) + '</div>' : ''}</td><td><span class="ac-pill ${pillCls}">${cls}</span></td><td>${esc(inv.investorType || '-')}</td><td>${esc(lfText)} · ${esc(inv.domicile || '-')}</td><td class="ac-num">${inv.totalHoldingShare != null ? nfInt.format(inv.totalHoldingShare) : '-'}</td><td class="ac-num"><strong>${inv.percentage != null ? nfDec.format(inv.percentage) + '%' : '-'}</strong></td></tr>`;
                  }).join('') +
                `</tbody></table></div>` +
              `</div>`
            : `<p style="color:var(--ac-ink-2);">Belum terdapat rincian pemegang saham untuk ${esc(d.ticker)} di arsip KSEI.</p>`) +
          `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0 8px;">` +
            `<h3 style="margin:0;">Daftar Emiten Basis KSEI (Menampilkan ${roster.length} dari ${nfInt.format(d.totalRosterMatches || roster.length)} cocok)</h3>` +
            `<select class="ac-select" id="insRosterSortSel" aria-label="Urutkan daftar emiten KSEI" style="width:190px;">` +
              `<option value="ticker_asc" ${insUi.rosterSort === 'ticker_asc' ? 'selected' : ''}>Urut Kode A-Z</option>` +
              `<option value="ff_asc" ${insUi.rosterSort === 'ff_asc' ? 'selected' : ''}>Free Float Terendah</option>` +
              `<option value="ff_desc" ${insUi.rosterSort === 'ff_desc' ? 'selected' : ''}>Free Float Tertinggi</option>` +
              `<option value="inv_desc" ${insUi.rosterSort === 'inv_desc' ? 'selected' : ''}>Pemegang Terbanyak</option>` +
            `</select>` +
          `</div>` +
          `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Daftar emiten basis KSEI" style="max-height:360px;"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Nama Perusahaan</th><th>Sektor</th><th class="ac-num">Free Float KSEI</th><th class="ac-num">Entitas Tercatat</th><th>Pemegang Terbesar</th></tr></thead><tbody>` +
            (roster.length
              ? roster.map((x) => `<tr data-ins-pick="${esc(x.ticker)}"><td><button type="button" class="ac-sort-btn" data-ins-pick="${esc(x.ticker)}">${esc(x.ticker)}</button></td><td>${esc(x.name || '-')}</td><td>${esc(x.sector || '-')}</td><td class="ac-num">${x.freeFloat != null ? nfDec.format(x.freeFloat) + '%' : '-'}</td><td class="ac-num">${x.investorCount || 0}</td><td>${esc(x.investors?.[0]?.investorName || '-')}</td></tr>`).join('')
              : `<tr><td colspan="6" style="text-align:center;color:var(--ac-ink-3);padding:16px;">Tidak ada emiten yang cocok dengan pencarian.</td></tr>`) +
          `</tbody></table></div>` +
          `<div class="ac-pagination-bar" data-testid="ins-roster-pagination"><span>Hal. ${d.rosterPage || 1} / ${d.rosterTotalPages || 1} (${nfInt.format(d.totalRosterMatches || roster.length)} emiten)</span><div style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insRosterPrevBtn" ${(d.rosterPage || 1) <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insRosterNextBtn" ${(d.rosterPage || 1) >= (d.rosterTotalPages || 1) ? 'disabled' : ''}>Berikutnya</button></div></div>` +
        `</section>`;
    } else if (insUi.tab === 'perubahan') {
      tabBody.innerHTML =
        `<section class="ac-panel"><div class="ac-panel-head" style="gap:10px;align-items:flex-end;"><div><h2>Deteksi Perubahan Porsi Kepemilikan KSEI</h2><span class="ac-pill ac-pill-info">Basis ${esc(d.kseiAsOf || '-')} · Satuan Perubahan: % Poin Porsi Saham</span></div>` +
        `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">` +
          `<div class="ac-seg-group" role="group" aria-label="Cakupan Perubahan Porsi">` +
            `<button type="button" class="ac-seg-btn" data-ins-chgscope="ALL" aria-pressed="${insUi.chgScope === 'ALL'}">Semua Emiten</button>` +
            `<button type="button" class="ac-seg-btn" data-ins-chgscope="TICKER" aria-pressed="${insUi.chgScope === 'TICKER'}">Hanya ${esc(d.ticker)}</button>` +
          `</div>` +
          `<select class="ac-select" id="insChgDirSel" aria-label="Filter arah perubahan porsi" style="width:140px;">` +
            `<option value="ALL" ${insUi.chgDir === 'ALL' ? 'selected' : ''}>Semua Arah</option>` +
            `<option value="UP" ${insUi.chgDir === 'UP' ? 'selected' : ''}>Naik (+)</option>` +
            `<option value="DOWN" ${insUi.chgDir === 'DOWN' ? 'selected' : ''}>Turun (-)</option>` +
          `</select>` +
          `<select class="ac-select" id="insChgSortSel" aria-label="Urutkan perubahan porsi" style="width:190px;">` +
            `<option value="abs_desc" ${insUi.chgSort === 'abs_desc' ? 'selected' : ''}>Delta % Terbesar</option>` +
            `<option value="pct_desc" ${insUi.chgSort === 'pct_desc' ? 'selected' : ''}>Porsi Akhir Terbesar</option>` +
            `<option value="ticker_asc" ${insUi.chgSort === 'ticker_asc' ? 'selected' : ''}>Kode Emiten A-Z</option>` +
          `</select>` +
        `</div></div>` +
        (changes.length
          ? `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Perubahan porsi kepemilikan KSEI" style="max-height:460px;"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Investor</th><th>Tipe</th><th class="ac-num">Perubahan Porsi (% Poin)</th><th class="ac-num">Posisi Saham Akhir</th><th class="ac-num">Porsi %</th></tr></thead><tbody>` +
              changes.map((c) => {
                const delta = c.changePctPoints != null ? Number(c.changePctPoints) : Number(c.changeShares || 0);
                return `<tr><td><button type="button" class="ac-sort-btn" data-ins-pick="${esc(c.ticker)}">${esc(c.ticker)}</button></td><td><strong>${esc(c.investorName)}</strong>${c.companyName ? '<div style="font-size:0.7rem;color:var(--ac-ink-3);">' + esc(c.companyName) + '</div>' : ''}</td><td>${esc(c.investorType || '-')}</td><td class="ac-num ${delta >= 0 ? 'ac-pos' : 'ac-neg'}">${delta >= 0 ? '+' : ''}${nfDec.format(delta)}%</td><td class="ac-num">${c.totalHoldingShare != null ? nfInt.format(c.totalHoldingShare) : '-'}</td><td class="ac-num">${c.percentage != null ? nfDec.format(c.percentage) + '%' : '-'}</td></tr>`;
              }).join('') +
            `</tbody></table></div>` +
            `<div class="ac-pagination-bar" data-testid="ins-chg-pagination"><span>Hal. ${d.chgPage || 1} / ${d.chgTotalPages || 1} (${nfInt.format(d.ownershipChangesMatched ?? changes.length)} entri cocok dari ${nfInt.format(d.ownershipChangesTotal || changes.length)} total)</span><div style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insChgPrevBtn" ${(d.chgPage || 1) <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insChgNextBtn" ${(d.chgPage || 1) >= (d.chgTotalPages || 1) ? 'disabled' : ''}>Berikutnya</button></div></div>`
          : `<div style="padding:18px;border:1px dashed var(--ac-border-strong);border-radius:var(--r-sm);">` +
              `<strong>Tidak ada perubahan porsi untuk filter saat ini (${esc(d.ticker)} · KSEI ${esc(d.kseiAsOf || '-')}).</strong>` +
              `<p style="color:var(--ac-ink-2);margin:6px 0 0;">Coba ubah cakupan ke Semua Emiten atau periksa tab Transaksi Insider untuk melihat ${nfInt.format(d.allTransactionsCount || 0)} pengungkapan transaksi individu BEI.</p>` +
            `</div>`) +
        `</section>`;
    } else {
      tabBody.innerHTML =
        `<section class="ac-panel">` +
          `<div class="ac-panel-head">` +
            `<div><h2>Linimasa Keterbukaan Transaksi Insider (Ter-deduplikasi)</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">Menampilkan data resmi BEI secara unik per transaksi lintas snapshot SQLite tanpa duplikasi harian.</div></div>` +
            `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">` +
              `<input type="date" class="ac-input ac-input-sm" id="insTxDateFrom" aria-label="Dari tanggal transaksi" value="${esc(insUi.txDateFrom)}" style="width:146px;">` +
              `<input type="date" class="ac-input ac-input-sm" id="insTxDateTo" aria-label="Sampai tanggal transaksi" value="${esc(insUi.txDateTo)}" style="width:146px;">` +
              `<select class="ac-select" id="insTxActionSel" aria-label="Filter jenis transaksi" style="width:125px;">` +
                `<option value="ALL" ${insUi.txAction === 'ALL' ? 'selected' : ''}>Semua Aksi</option>` +
                `<option value="BUY" ${insUi.txAction === 'BUY' ? 'selected' : ''}>Pembelian</option>` +
                `<option value="SELL" ${insUi.txAction === 'SELL' ? 'selected' : ''}>Penjualan</option>` +
                `<option value="TRANSFER" ${insUi.txAction === 'TRANSFER' ? 'selected' : ''}>Pengalihan</option>` +
              `</select>` +
              `<select class="ac-select" id="insTxSortSel" aria-label="Urutkan transaksi insider" style="width:155px;">` +
                `<option value="date_desc" ${insUi.txSort === 'date_desc' ? 'selected' : ''}>Tanggal Terbaru</option>` +
                `<option value="date_asc" ${insUi.txSort === 'date_asc' ? 'selected' : ''}>Tanggal Terlama</option>` +
                `<option value="shares_desc" ${insUi.txSort === 'shares_desc' ? 'selected' : ''}>Lembar Terbesar</option>` +
                `<option value="val_desc" ${insUi.txSort === 'val_desc' ? 'selected' : ''}>Nilai Terbesar</option>` +
              `</select>` +
              `<div class="ac-seg-group" role="group" aria-label="Cakupan Transaksi Insider">` +
                `<button type="button" class="ac-seg-btn" data-ins-txscope="TICKER" aria-pressed="${insUi.txScope === 'TICKER'}">Hanya ${esc(d.ticker)} (${sum.tickerTransactionsCount || 0})</button>` +
                `<button type="button" class="ac-seg-btn" data-ins-txscope="ALL" aria-pressed="${insUi.txScope === 'ALL'}">Semua Emiten (${nfInt.format(d.allTransactionsCount || 0)})</button>` +
              `</div>` +
            `</div>` +
          `</div>` +
          `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Linimasa transaksi insider BEI" style="max-height:460px;"><table class="ac-data-grid is-compact"><thead><tr><th>Tanggal</th><th>Emiten</th><th>Pihak / Jabatan</th><th>Jenis Aksi</th><th>Broker / Asal</th><th class="ac-num">Perubahan Lembar</th><th class="ac-num">Harga</th><th class="ac-num">Nilai Estimasi</th><th class="ac-num">Porsi Sebelum &rarr; Sesudah</th></tr></thead><tbody>` +
            (txs.length
              ? txs.map((t) => `<tr><td>${esc(t.date || '-')}</td><td><button type="button" class="ac-sort-btn" data-ins-pick="${esc(t.ticker)}">${esc(t.ticker)}</button></td><td><strong>${esc(t.insider_name || t.name)}</strong>${t.position ? '<div style="font-size:0.72rem;color:var(--ac-ink-3);">' + esc(t.position) + '</div>' : ''}</td><td><span class="ac-pill ${t.action_type === 'BUY' ? 'ac-pill-ok' : (t.action_type === 'SELL' ? 'ac-pill-bad' : 'ac-pill-neutral')}">${esc(t.actionLabel || t.action_type)}</span></td><td>${esc(t.broker ? (t.broker + ' · ') : '')}${esc(t.nationality || '-')}</td><td class="ac-num ${(t.shares_change || 0) > 0 ? 'ac-pos' : ((t.shares_change || 0) < 0 ? 'ac-neg' : '')}">${t.shares_change != null ? nfInt.format(t.shares_change) : '-'}</td><td class="ac-num">${esc(formatPriceOrDash(t.price))}</td><td class="ac-num">${esc(formatCompactIdrOrDash(t.transaction_value))}</td><td class="ac-num">${esc(t.previous_percentage || '-')} &rarr; ${esc(t.shares_after_percentage || '-')}</td></tr>`).join('')
              : `<tr><td colspan="9" style="text-align:center;color:var(--ac-ink-3);padding:16px;">Belum ada keterbukaan transaksi untuk filter saat ini.</td></tr>`) +
          `</tbody></table></div>` +
          `<div class="ac-pagination-bar" data-testid="ins-tx-pagination"><span>Hal. ${d.txPage || 1} / ${d.txTotalPages || 1} (${nfInt.format(d.totalTransactionsMatched ?? txs.length)} transaksi unik)</span><div style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insTxPrevBtn" ${(d.txPage || 1) <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insTxNextBtn" ${(d.txPage || 1) >= (d.txTotalPages || 1) ? 'disabled' : ''}>Berikutnya</button></div></div>` +
        `</section>`;
    }

    container.querySelector('#insGoChartBtn')?.addEventListener('click', () => navigate('analisis-saham'));
    container.querySelector('#insTickerGoForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = container.querySelector('#insTickerGoInp')?.value?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (val) {
        if (val !== 'ZXYZ') setTicker(val);
        else appState.ticker = 'ZXYZ';
        insUi.selectedEntity = null;
        insUi.graphSearchQ = '';
        insUi.txPage = 1;
        insUi.chgPage = 1;
        renderInsider(container, appState, navigate, setTicker);
      }
    });
    container.querySelector('#insSearchInp')?.addEventListener('change', (e) => {
      insUi.searchQ = e.target.value;
      insUi.txPage = 1;
      insUi.rosterPage = 1;
      insUi.chgPage = 1;
      renderInsider(container, appState, navigate, setTicker);
    });
    container.querySelector('#insRosterSortSel')?.addEventListener('change', (e) => { insUi.rosterSort = e.target.value; insUi.rosterPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelector('#insChgDirSel')?.addEventListener('change', (e) => { insUi.chgDir = e.target.value; insUi.chgPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelector('#insChgSortSel')?.addEventListener('change', (e) => { insUi.chgSort = e.target.value; insUi.chgPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelectorAll('[data-ins-chgscope]').forEach((b) => b.addEventListener('click', () => { insUi.chgScope = b.getAttribute('data-ins-chgscope'); insUi.chgPage = 1; renderInsider(container, appState, navigate, setTicker); }));
    container.querySelector('#insTxDateFrom')?.addEventListener('change', (e) => { insUi.txDateFrom = e.target.value; insUi.txPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelector('#insTxDateTo')?.addEventListener('change', (e) => { insUi.txDateTo = e.target.value; insUi.txPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelector('#insTxActionSel')?.addEventListener('change', (e) => { insUi.txAction = e.target.value; insUi.txPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelector('#insTxSortSel')?.addEventListener('change', (e) => { insUi.txSort = e.target.value; insUi.txPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelector('#insTxPrevBtn')?.addEventListener('click', () => { if (insUi.txPage > 1) { insUi.txPage -= 1; renderInsider(container, appState, navigate, setTicker); } });
    container.querySelector('#insTxNextBtn')?.addEventListener('click', () => { if (insUi.txPage < (d.txTotalPages || 1)) { insUi.txPage += 1; renderInsider(container, appState, navigate, setTicker); } });
    container.querySelector('#insRosterPrevBtn')?.addEventListener('click', () => { if (insUi.rosterPage > 1) { insUi.rosterPage -= 1; renderInsider(container, appState, navigate, setTicker); } });
    container.querySelector('#insRosterNextBtn')?.addEventListener('click', () => { if (insUi.rosterPage < (d.rosterTotalPages || 1)) { insUi.rosterPage += 1; renderInsider(container, appState, navigate, setTicker); } });
    container.querySelector('#insChgPrevBtn')?.addEventListener('click', () => { if (insUi.chgPage > 1) { insUi.chgPage -= 1; renderInsider(container, appState, navigate, setTicker); } });
    container.querySelector('#insChgNextBtn')?.addEventListener('click', () => { if (insUi.chgPage < (d.chgTotalPages || 1)) { insUi.chgPage += 1; renderInsider(container, appState, navigate, setTicker); } });
    container.querySelectorAll('[data-ins-pick]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const tk = b.getAttribute('data-ins-pick');
      if (tk && tk !== 'ZXYZ') setTicker(tk);
      else appState.ticker = 'ZXYZ';
      insUi.selectedEntity = null;
      insUi.graphSearchQ = '';
      insUi.txPage = 1;
      insUi.chgPage = 1;
      renderInsider(container, appState, navigate, setTicker);
    }));
    container.querySelectorAll('[data-ins-tab]').forEach((b) => b.addEventListener('click', () => {
      insUi.tab = b.getAttribute('data-ins-tab');
      insUi.graphFullscreen = false;
      renderInsider(container, appState, navigate, setTicker);
    }));
    container.querySelectorAll('[data-ins-txscope]').forEach((b) => b.addEventListener('click', () => {
      insUi.txScope = b.getAttribute('data-ins-txscope');
      insUi.txPage = 1;
      renderInsider(container, appState, navigate, setTicker);
    }));
    container.querySelector('#insRelFilterSel')?.addEventListener('change', (e) => {
      insUi.relationFilter = e.target.value;
      renderInsider(container, appState, navigate, setTicker);
    });
    container.querySelector('#insFsGraphBtn')?.addEventListener('click', () => {
      insUi.graphFullscreen = !insUi.graphFullscreen;
      renderInsider(container, appState, navigate, setTicker);
    });
    container.querySelector('#insSwitchTxTabBtn')?.addEventListener('click', () => {
      insUi.tab = 'transaksi';
      insUi.txScope = 'TICKER';
      renderInsider(container, appState, navigate, setTicker);
    });

    if (insUi.tab === 'graf' && root.ACVendorLoader && filteredNodes.length) {
      try {
        await root.ACVendorLoader.loadCytoscape();
        const host = container.querySelector('#insCytoBox');
        if (host && document.contains(host) && root.cytoscape) {
          const pal = getCytoPalette();
          const compactGraphLabel = (rawName, kind) => {
            const s = String(rawName || '').trim();
            if (!s) return '';
            if (kind === 'emiten' || kind === 'emiten_linked') return s;
            const shortened = s.replace(/^PT\s+/i, 'PT ').replace(/\s+Tbk\.?$/i, '').replace(/,\s*Ir\.?$/i, '');
            return shortened.length > 26 ? (shortened.slice(0, 24).trimEnd() + '...') : shortened;
          };
          const elements = [
            ...filteredNodes.map((n) => {
              const kind = n.type || 'investor';
              const role = resolveNodeRole(n);
              const fullName = n.fullName || n.label || n.id;
              return {
                data: {
                  id: n.id,
                  label: compactGraphLabel(n.label || n.ticker || n.id, role === 'emiten' ? 'emiten' : (role === 'emiten_linked' ? 'emiten_linked' : kind)),
                  fullName,
                  kind,
                  entityRole: role,
                  entityRoleLabel: n.entityRoleLabel || describeRoleLabel(role),
                  controllerOrAffiliate: n.controllerOrAffiliate || null,
                  officialId: n.officialId || null,
                  layoutWeight: role === 'emiten' ? 4 : ((role === 'controller' || role === 'major_holder_ge20') ? 3 : (role === 'substantial_holder' || role === 'emiten_linked' ? 2 : 1)),
                  percentage: n.percentage,
                  totalHoldingShare: n.totalHoldingShare,
                  change: n.change,
                  sourceAsOf: n.sourceAsOf || d.kseiAsOf || '-',
                  investorType: n.investorType || (role === 'insider_actor' ? 'Pelaku Transaksi BEI' : 'Entitas'),
                  localForeign: n.localForeign || n.nationality || '-',
                  domicile: n.domicile || null,
                  freeFloat: n.freeFloat,
                  position: n.position || null,
                  broker: n.broker || null,
                  txHistory: Array.isArray(n.txHistory) ? n.txHistory : [],
                  txCount: n.txCount || 0,
                  netSharesDelta: n.netSharesDelta ?? null
                }
              };
            }),
            ...filteredEdges.map((e, idx) => ({
              data: {
                id: e.id || ('e' + idx),
                source: e.source,
                target: e.target,
                label: e.relationLabel || e.percentage_formatted || '',
                relationDetail: e.relationDetail || e.relationLabel || e.relationType,
                relationType: e.relationType || 'OWNERSHIP_KSEI',
                shares: e.shares || 0,
                txCount: e.txCount || 0,
                latestDate: e.latestDate || null
              }
            }))
          ];

          const buildCytoStyle = (p) => [
            {
              selector: 'node',
              style: {
                'background-color': p.emitenBg,
                label: 'data(label)',
                color: p.nodeText,
                'text-background-color': p.emitenTextBg,
                'text-background-opacity': 0.96,
                'text-background-padding': '4px',
                'text-border-width': 0.8,
                'text-border-color': p.edgeColor,
                'text-border-opacity': 0.4,
                'font-size': '11.5px',
                'font-weight': '600',
                'text-valign': 'bottom',
                'text-margin-y': 8,
                'text-wrap': 'wrap',
                'text-max-width': '185px',
                width: 28,
                height: 28
              }
            },
            { selector: 'node[entityRole = "emiten"]', style: { 'background-color': p.emitenBg, width: 38, height: 38, 'font-weight': '700', 'font-size': '12px' } },
            { selector: 'node[entityRole = "controller"]', style: { 'background-color': p.controllerBg, width: 30, height: 30, 'border-width': 2.5, 'border-color': p.emitenTextBg } },
            { selector: 'node[entityRole = "major_holder_ge20"]', style: { 'background-color': '#D97706', width: 28, height: 28, 'border-width': 1.5, 'border-color': p.emitenTextBg } },
            { selector: 'node[entityRole = "affiliate"], node[entityRole = "affiliate_non_controller"]', style: { 'background-color': '#0284C7', width: 24, height: 24 } },
            { selector: 'node[entityRole = "substantial_holder"]', style: { 'background-color': p.substantialBg, width: 24, height: 24 } },
            { selector: 'node[entityRole = "minority_holder"]', style: { 'background-color': p.minorityBg, width: 20, height: 20, 'border-width': 1.5, 'border-style': 'dashed', 'border-color': p.edgeLabel } },
            { selector: 'node[entityRole = "unknown_holder"]', style: { 'background-color': p.edgeColor, width: 20, height: 20, 'border-width': 1.5, 'border-style': 'dotted', 'border-color': p.edgeLabel } },
            { selector: 'node[entityRole = "insider_actor"]', style: { 'background-color': p.insiderBg, shape: 'diamond', width: 26, height: 26 } },
            { selector: 'node[entityRole = "emiten_linked"]', style: { 'background-color': p.linkedBg, shape: 'round-rectangle', width: 32, height: 22 } },
            { selector: 'node:selected', style: { 'border-width': 3.5, 'border-color': p.emitenBg } },
            { selector: 'node.ins-dimmed', style: { opacity: 0.25 } },
            {
              selector: 'edge',
              style: {
                width: 1.7,
                'line-color': p.edgeColor,
                'target-arrow-color': p.edgeColor,
                'target-arrow-shape': 'triangle',
                'curve-style': 'bezier',
                'control-point-step-size': 48,
                label: 'data(label)',
                'font-size': '10px',
                'text-rotation': 'autorotate',
                color: p.edgeLabel,
                'text-background-color': p.edgeLabelBg,
                'text-background-opacity': 0.94,
                'text-background-padding': '2px'
              }
            },
            { selector: 'edge.ins-dimmed', style: { opacity: 0.16, label: '' } },
            { selector: 'edge.ins-zoom-quiet', style: { label: '' } },
            { selector: 'edge[relationType = "CONTROLLER_KSEI"]', style: { width: 2.5, 'line-color': p.edgeCtrl, 'target-arrow-color': p.edgeCtrl } },
            { selector: 'edge[relationType = "OWNERSHIP_GE_20"]', style: { width: 2.2, 'line-color': '#D97706', 'target-arrow-color': '#D97706' } },
            { selector: 'edge[relationType = "OWNERSHIP_GE_5"]', style: { width: 1.9, 'line-color': p.edgeSubstantial, 'target-arrow-color': p.edgeSubstantial } },
            { selector: 'edge[relationType = "OWNERSHIP_LT_5"]', style: { width: 1.3, 'line-color': p.edgeMinority, 'target-arrow-color': p.edgeMinority, 'line-style': 'dotted' } },
            { selector: 'edge[relationType = "INSIDER_BUY"]', style: { width: 2.2, 'line-color': '#16A34A', 'target-arrow-color': '#16A34A', 'line-style': 'dashed' } },
            { selector: 'edge[relationType = "INSIDER_SELL"]', style: { width: 2.2, 'line-color': '#DC2626', 'target-arrow-color': '#DC2626', 'line-style': 'dashed' } },
            { selector: 'edge[relationType = "CROSS_EMITEN"]', style: { 'line-color': p.edgeCross, 'target-arrow-color': p.edgeCross, 'line-style': 'dashed' } }
          ];

          cyInstance = root.cytoscape({
            container: host,
            elements,
            style: buildCytoStyle(pal),
            minZoom: 0.3,
            maxZoom: 2.4,
            layout: { name: 'preset', fit: false, animate: false }
          });

          const positionRadialTiers = (cy) => {
            const nodes = cy.nodes().toArray();
            if (!nodes.length) return;
            const centerNode = nodes.find((n) => n.data('entityRole') === 'emiten') || nodes[0];
            centerNode.position({ x: 0, y: 0 });
            const others = nodes.filter((n) => n.id() !== centerNode.id());
            const ring1 = others.filter((n) => (n.data('layoutWeight') || 1) >= 3);
            const ring2 = others.filter((n) => (n.data('layoutWeight') || 1) < 3);
            const placeEllipse = (list, rx, ry, phaseOffset) => {
              const count = list.length;
              if (!count) return;
              list.forEach((n, idx) => {
                const angle = (-Math.PI / 2) + phaseOffset + ((2 * Math.PI * idx) / count);
                n.position({ x: Math.round(Math.cos(angle) * rx), y: Math.round(Math.sin(angle) * ry) });
              });
            };
            placeEllipse(ring1, Math.min(260, Math.max(165, ring1.length * 42)), Math.min(175, Math.max(125, ring1.length * 30)), 0);
            placeEllipse(ring2, Math.min(400, Math.max(265, ring2.length * 52)), Math.min(245, Math.max(185, ring2.length * 36)), ring2.length > 0 ? Math.PI / Math.max(2, ring2.length) : 0);
          };

          const applyClampedFit = (cy) => {
            if (!cy || cy.destroyed()) return;
            cy.resize();
            const elems = cy.elements();
            if (elems.length) {
              cy.fit(elems, 36);
              if (cy.zoom() > 1.05) { cy.zoom(1.05); cy.center(elems); }
              else if (cy.zoom() < 0.3) { cy.zoom(0.3); cy.center(elems); }
            }
          };

          const separateOverlappingBoxes = (cy) => {
            const nodes = cy.nodes().toArray();
            if (nodes.length < 2) return;
            const centerNode = nodes.find((n) => n.data('entityRole') === 'emiten') || nodes[0];
            const clampCoord = (p) => ({ x: Math.max(-460, Math.min(460, p.x)), y: Math.max(-310, Math.min(310, p.y)) });
            const pad = 16;
            for (let iter = 0; iter < 30; iter++) {
              let moved = false;
              for (let i = 0; i < nodes.length; i++) {
                for (let j = i + 1; j < nodes.length; j++) {
                  const a = nodes[i];
                  const b = nodes[j];
                  const ba = a.boundingBox({ includeNodes: true, includeLabels: true });
                  const bb = b.boundingBox({ includeNodes: true, includeLabels: true });
                  const ox = Math.min(ba.x2 + pad, bb.x2 + pad) - Math.max(ba.x1 - pad, bb.x1 - pad);
                  const oy = Math.min(ba.y2 + pad, bb.y2 + pad) - Math.max(ba.y1 - pad, bb.y1 - pad);
                  if (ox > 0 && oy > 0) {
                    moved = true;
                    const pa = a.position();
                    const pb = b.position();
                    let dx = pb.x - pa.x;
                    let dy = pb.y - pa.y;
                    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
                      const angle = ((i + j) * 2.39996);
                      dx = Math.cos(angle) * 20;
                      dy = Math.sin(angle) * 20;
                    }
                    const dist = Math.hypot(dx, dy) || 1;
                    const step = Math.min(22, Math.max(9, Math.min(ox, oy) * 0.5));
                    const ux = (dx / dist) * step;
                    const uy = (dy / dist) * step;
                    if (a.id() === centerNode.id()) b.position(clampCoord({ x: pb.x + ux * 1.25, y: pb.y + uy * 1.25 }));
                    else if (b.id() === centerNode.id()) a.position(clampCoord({ x: pa.x - ux * 1.25, y: pa.y - uy * 1.25 }));
                    else {
                      a.position(clampCoord({ x: pa.x - ux * 0.55, y: pa.y - uy * 0.55 }));
                      b.position(clampCoord({ x: pb.x + ux * 0.55, y: pb.y + uy * 0.55 }));
                    }
                  }
                }
              }
              centerNode.position({ x: 0, y: 0 });
              if (!moved) break;
            }
          };

          positionRadialTiers(cyInstance);
          separateOverlappingBoxes(cyInstance);
          applyClampedFit(cyInstance);
          const syncEdgeLabelDensity = () => {
            if (!cyInstance || cyInstance.destroyed()) return;
            const z = cyInstance.zoom();
            if (z < 0.72) cyInstance.edges().addClass('ins-zoom-quiet');
            else cyInstance.edges().removeClass('ins-zoom-quiet');
          };
          syncEdgeLabelDensity();
          cyInstance.on('zoom', syncEdgeLabelDensity);
          if (typeof root.requestAnimationFrame === 'function') root.requestAnimationFrame(() => { applyClampedFit(cyInstance); syncEdgeLabelDensity(); });
          const initialFitTimer = setTimeout(() => { applyClampedFit(cyInstance); syncEdgeLabelDensity(); }, 110);

          let selectedNodeRef = null;
          const focusSelBtn = container.querySelector('#insFocusSelBtn');
          const hoverTipEl = container.querySelector('#insGraphHoverTip');
          const updateInspector = (nextEntity) => {
            insUi.selectedEntity = Object.assign({ _forTicker: d.ticker }, nextEntity);
            const box = container.querySelector('#insEntityInspector');
            if (!box) return;
            box.innerHTML = renderInspectorPanelHtml(insUi.selectedEntity, d.ticker, tickerTxAll);
            box.querySelector('#insSwitchTxTabBtn')?.addEventListener('click', () => {
              insUi.tab = 'transaksi';
              insUi.txScope = 'TICKER';
              renderInsider(container, appState, navigate, setTicker);
            });
            root.ACMotion?.pulseInspector?.(box);
          };

          const selectNodeInGraph = (node, fitTarget) => {
            if (!node || !cyInstance || cyInstance.destroyed()) return;
            selectedNodeRef = node;
            if (focusSelBtn) focusSelBtn.disabled = false;
            cyInstance.elements().addClass('ins-dimmed');
            node.closedNeighborhood().removeClass('ins-dimmed');
            const dt = node.data();
            const connEdges = node.connectedEdges().map((ce) => {
              const ed = ce.data();
              return `${ed.source} -> ${ed.target}: ${ed.relationDetail || ed.label || ed.relationType}`;
            });
            const chgText = (dt.change != null && Number.isFinite(Number(dt.change)) && Number(dt.change) !== 0)
              ? `${Number(dt.change) > 0 ? '+' : ''}${nfDec.format(Number(dt.change))}% poin`
              : '-';
            updateInspector({
              badge: dt.entityRole === 'emiten' ? 'Emiten Utama' : 'Entitas Dipilih',
              title: dt.fullName || dt.label,
              subtitle: dt.entityRole === 'emiten' || dt.entityRole === 'emiten_linked'
                ? `${dt.entityRoleLabel || 'Emiten BEI'} (${dt.label})${dt.freeFloat != null ? ' · Free Float ' + nfDec.format(dt.freeFloat) + '%' : ''}`
                : `${dt.entityRoleLabel || 'Entitas Tercatat'} · ${dt.investorType || 'Entitas'} · ${dt.localForeign || '-'}${dt.domicile ? ' (' + dt.domicile + ')' : ''}`,
              fields: [
                ['Jenis Entitas', dt.investorType || '-'],
                ['Relasi / Status', dt.controllerOrAffiliate || dt.position || dt.entityRoleLabel || '-'],
                ['ID Resmi', dt.officialId || '-'],
                ['Porsi Saham', dt.percentage != null ? `${nfDec.format(dt.percentage)}%` : '-'],
                ['Jumlah Saham', dt.totalHoldingShare != null ? `${nfInt.format(dt.totalHoldingShare)} lbr` : '-'],
                ['Perubahan Porsi', chgText],
                ['Tanggal Sumber', dt.sourceAsOf || d.kseiAsOf || '-'],
                ['Sumber Resmi', dt.entityRole === 'insider_actor' ? 'Keterbukaan BEI' : 'KSEI Kepemilikan']
              ],
              txHistory: Array.isArray(dt.txHistory) ? dt.txHistory : [],
              details: connEdges.slice(0, 8)
            });
            if (fitTarget) {
              cyInstance.fit(node.closedNeighborhood(), 54);
              if (cyInstance.zoom() > 1.25) { cyInstance.zoom(1.25); cyInstance.center(node); }
            }
          };

          cyInstance.on('mouseover', 'node', (evt) => {
            if (!hoverTipEl) return;
            const dt = evt.target.data();
            hoverTipEl.innerHTML = `<strong>${esc(dt.fullName || dt.label)}</strong>${dt.entityRoleLabel ? ' [' + esc(dt.entityRoleLabel) + ']' : ''}${dt.percentage != null ? ' · Porsi ' + esc(nfDec.format(dt.percentage)) + '%' : ''}${dt.txCount ? ' · ' + dt.txCount + ' tx' : ''}`;
            hoverTipEl.hidden = false;
          });
          cyInstance.on('mouseout', 'node', () => { if (hoverTipEl) hoverTipEl.hidden = true; });
          cyInstance.on('mouseover', 'edge', (evt) => {
            if (!hoverTipEl) return;
            const ed = evt.target.data();
            hoverTipEl.innerHTML = `<strong>${esc(ed.source)} &rarr; ${esc(ed.target)}</strong>: ${esc(ed.relationDetail || ed.label || ed.relationType)}`;
            hoverTipEl.hidden = false;
          });
          cyInstance.on('mouseout', 'edge', () => { if (hoverTipEl) hoverTipEl.hidden = true; });

          cyInstance.on('tap', 'node', (evt) => selectNodeInGraph(evt.target, false));
          cyInstance.on('tap', 'edge', (evt) => {
            const ed = evt.target.data();
            updateInspector({
              badge: 'Relasi Dipilih',
              title: `Relasi ${ed.relationDetail || ed.label || ed.relationType}`,
              subtitle: `${ed.source} -> ${ed.target}`,
              fields: [
                ['Tipe Relasi', ed.relationType || '-'],
                ['Keterangan', ed.relationDetail || ed.label || '-'],
                ['Volume / Saham', ed.shares ? `${nfInt.format(ed.shares)} lbr` : '-'],
                ['Tanggal Terakhir', ed.latestDate || d.kseiAsOf || '-']
              ],
              txHistory: [],
              details: [`Arah relasi: ${ed.source} -> ${ed.target}`]
            });
          });
          cyInstance.on('tap', (evt) => {
            if (evt.target === cyInstance) {
              cyInstance.elements().removeClass('ins-dimmed');
              selectedNodeRef = null;
              if (focusSelBtn) focusSelBtn.disabled = true;
            }
          });

          const ac = new AbortController();
          container.querySelectorAll('[data-ins-node-pick]').forEach((b) => b.addEventListener('click', () => {
            const nid = b.getAttribute('data-ins-node-pick');
            const node = cyInstance ? cyInstance.getElementById(nid) : null;
            if (node && node.length) selectNodeInGraph(node, true);
          }, { signal: ac.signal }));

          container.querySelector('#insGraphSearchInp')?.addEventListener('input', (e) => {
            insUi.graphSearchQ = e.target.value;
            if (!cyInstance || cyInstance.destroyed()) return;
            const qStr = String(e.target.value || '').trim().toUpperCase();
            if (!qStr) { cyInstance.elements().removeClass('ins-dimmed'); return; }
            const matches = cyInstance.nodes().filter((n) => String(n.data('fullName') || n.data('label') || '').toUpperCase().includes(qStr));
            if (matches.length) {
              cyInstance.elements().addClass('ins-dimmed');
              matches.closedNeighborhood().removeClass('ins-dimmed');
              if (matches.length === 1) selectNodeInGraph(matches[0], true);
            }
          }, { signal: ac.signal });

          container.querySelector('#insZoomInBtn')?.addEventListener('click', () => { if (cyInstance) cyInstance.zoom(Math.min(2.4, cyInstance.zoom() * 1.2)); }, { signal: ac.signal });
          container.querySelector('#insZoomOutBtn')?.addEventListener('click', () => { if (cyInstance) cyInstance.zoom(Math.max(0.3, cyInstance.zoom() / 1.2)); }, { signal: ac.signal });
          container.querySelector('#insCenterBtn')?.addEventListener('click', () => { if (cyInstance) cyInstance.center(); }, { signal: ac.signal });
          container.querySelector('#insFitBtn')?.addEventListener('click', () => {
            if (cyInstance) {
              cyInstance.elements().removeClass('ins-dimmed');
              selectedNodeRef = null;
              if (focusSelBtn) focusSelBtn.disabled = true;
              applyClampedFit(cyInstance);
            }
          }, { signal: ac.signal });
          focusSelBtn?.addEventListener('click', () => {
            if (cyInstance && selectedNodeRef) {
              cyInstance.fit(selectedNodeRef.closedNeighborhood(), 54);
              if (cyInstance.zoom() > 1.25) { cyInstance.zoom(1.25); cyInstance.center(selectedNodeRef); }
            }
          }, { signal: ac.signal });

          const onKeydown = (ev) => {
            if (ev.key === 'Escape') {
              if (insUi.graphFullscreen) {
                insUi.graphFullscreen = false;
                renderInsider(container, appState, navigate, setTicker);
              } else if (cyInstance) {
                cyInstance.elements().removeClass('ins-dimmed');
              }
            }
          };
          document.addEventListener('keydown', onKeydown, { signal: ac.signal });

          let resizeTimer = null;
          let lastW = host.clientWidth;
          let lastH = host.clientHeight;
          const ro = (typeof ResizeObserver !== 'undefined') ? new ResizeObserver(() => {
            if (!document.contains(host)) { destroyInsiderGraphResources(); return; }
            const w = host.clientWidth;
            const h = host.clientHeight;
            if (Math.abs(w - lastW) < 12 && Math.abs(h - lastH) < 12) return;
            lastW = w; lastH = h;
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => applyClampedFit(cyInstance), 120);
          }) : null;
          if (ro) ro.observe(host);

          const unmountObs = (typeof MutationObserver !== 'undefined') ? new MutationObserver(() => {
            if (!document.contains(host)) destroyInsiderGraphResources();
          }) : null;
          if (unmountObs) unmountObs.observe(container, { childList: true });

          if (typeof MutationObserver !== 'undefined') {
            insUi.themeObserver = new MutationObserver(() => {
              if (cyInstance && !cyInstance.destroyed()) cyInstance.style().fromJson(buildCytoStyle(getCytoPalette())).update();
            });
            insUi.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          }

          cyCleanup = () => {
            clearTimeout(initialFitTimer);
            if (resizeTimer) clearTimeout(resizeTimer);
            ac.abort();
            if (ro) ro.disconnect();
            if (unmountObs) unmountObs.disconnect();
          };
        }
      } catch (_) {}
    }
  }

  function getGraphGeometry() {
    if (!cyInstance) return null;
    const nodes = cyInstance.nodes().map((n) => {
      const rb = n.renderedBoundingBox({ includeNodes: true, includeLabels: true });
      const mb = n.boundingBox({ includeNodes: true, includeLabels: true });
      return {
        id: n.id(),
        kind: n.data('kind'),
        label: n.data('label'),
        fullName: n.data('fullName'),
        renderedBox: { x1: rb.x1, y1: rb.y1, x2: rb.x2, y2: rb.y2, w: rb.w, h: rb.h },
        modelBox: { x1: mb.x1, y1: mb.y1, x2: mb.x2, y2: mb.y2 }
      };
    });
    let overlapPairs = 0;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i].modelBox;
        const b = nodes[j].modelBox;
        const ox = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
        const oy = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
        if (ox > 0 && oy > 0) overlapPairs += 1;
      }
    }
    return { zoom: Math.round(cyInstance.zoom() * 1000) / 1000, nodeCount: nodes.length, overlapPairs, nodes };
  }

  root.ACIntelBrokerInsider = { renderSinyalIntelijen, renderBrokerHunter, renderInsider, getGraphGeometry };
})(window);
