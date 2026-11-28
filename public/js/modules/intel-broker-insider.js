'use strict';
(function (root) {
  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtIdrB(v) {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const n = Number(v);
    const abs = Math.abs(n);
    return (n < 0 ? '-' : '+') + 'Rp ' + nfDec.format(abs / 1e9) + ' M';
  }
  function fmtRp(v) {
    return (v == null || !Number.isFinite(Number(v))) ? '—' : ('Rp ' + nfInt.format(Math.round(Number(v))));
  }

  let cyInstance = null;
  let intlSearchTimer = null;
  const intlState = { cat: 'all', q: '', page: 1, limit: 120, selectedTicker: null };
  const bhState = { broker: 'AK', period: '1d' };
  const BH_QUICK_BROKERS = ['AK', 'BK', 'YP', 'ZP', 'CC', 'RX', 'KZ', 'CG'];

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
          `<input type="search" class="ac-input" id="intlSearchInp" aria-label="Cari kode saham sinyal intelijen" value="${esc(intlState.q)}" placeholder="Cari kode saham (953 emiten)..." style="width:210px;">` +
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
                ? rows.map((row) => `<tr data-intl-pick="${esc(row.ticker)}" aria-selected="${sel?.ticker === row.ticker}"><td class="ac-sticky-col"><strong>${esc(row.ticker)}</strong></td><td><span class="ac-pill ${row.confluence_badge === 'BULLISH' ? 'ac-pill-ok' : 'ac-pill-neutral'}">${esc(row.confluence_badge || 'NETRAL')}</span></td><td class="ac-num ac-pos">${row.bullish_signals_count ?? 0}</td><td class="ac-num ac-neg">${row.bearish_signals_count ?? 0}</td><td class="ac-num">${row.rsi14 != null && Number.isFinite(Number(row.rsi14)) ? nfDec.format(Number(row.rsi14)) : '—'}</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-intl-chart="${esc(row.ticker)}">Chart</button></td></tr>`).join('')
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
    graphFullscreen: false,
    relationFilter: 'ALL',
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
      case 'major_holder_ge20': return 'Kepemilikan >=20% (Tanpa Bukti UBO)';
      case 'substantial_holder': return 'Kepemilikan >=5% (5%-19.99%)';
      case 'minority_holder': return 'Kepemilikan Tercatat <5%';
      case 'unknown_holder': return 'Kepemilikan Tidak Tercantum (Data Kosong)';
      case 'insider_actor': return 'Afiliasi / Pelaku Transaksi Insider';
      case 'emiten_linked': return 'Emiten Terkait Lintas Kepemilikan';
      default: return 'Entitas Tercatat';
    }
  }

  async function renderInsider(container, appState, navigate, setTicker) {
    if (cyInstance) { try { cyInstance.destroy(); } catch (_) {} cyInstance = null; }
    if (insUi.themeObserver) { try { insUi.themeObserver.disconnect(); } catch (_) {} insUi.themeObserver = null; }

    container.innerHTML = '<section class="ac-panel"><p>Memuat intelijen kepemilikan KSEI dan transaksi insider...</p></section>';
    const params = new URLSearchParams({
      ticker: appState.ticker || 'BBCA',
      txScope: insUi.tab === 'transaksi' ? insUi.txScope : 'TICKER',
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
    const r = await fetch(`/api/workspace/insider?${params.toString()}`);
    if (!r.ok) { container.innerHTML = `<section class="ac-panel"><h1>Insider</h1><p>Error ${r.status}</p></section>`; return; }
    const d = await r.json();
    const rawNet = d.network?.network || { nodes: [], edges: [] };
    const roster = d.ownershipRoster || [];
    const txs = d.transactions || [];
    const changes = d.ownershipChanges || [];
    const availTickers = d.availableTickers || [];
    const sum = d.summary || {};

    const filteredEdges = (rawNet.edges || []).filter((e) => {
      if (insUi.relationFilter === 'ALL') return true;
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

    if (!insUi.selectedEntity || insUi.selectedEntity._forTicker !== d.ticker) {
      insUi.selectedEntity = {
        _forTicker: d.ticker,
        kind: 'emiten',
        title: d.ticker + (kseiOwn?.name ? ' · ' + kseiOwn.name : ''),
        subtitle: kseiOwn
          ? `Free Float ${nfDec.format(kseiOwn.freeFloat || 0)}% · ${ge5Count} entitas >=5% & ${lt5Count} entitas tercatat <5%`
          : 'Ringkasan Emiten KSEI',
        details: kseiOwn
          ? invList.slice(0, 6).map((i) => `${i.investorName} (${nfDec.format(i.percentage || 0)}% · ${Number(i.percentage) >= 20 ? 'Kepemilikan >=20% (Bukan Otomatis UBO)' : (Number(i.percentage) >= 5 ? 'Kepemilikan >=5%' : 'Tercatat <5%')})`)
          : ['Belum terdapat daftar kepemilikan KSEI pada basis data untuk emiten ini.']
      };
    }

    container.innerHTML =
      `<div data-testid="module-insider" data-ticker="${esc(d.ticker)}">` +
        `<header class="ac-editorial-head">` +
          `<div>` +
            `<h1>Intelijen Insider &amp; Jaringan KSEI (${esc(d.ticker)})</h1>` +
            `<p class="ac-editorial-sub">Basis data resmi KSEI per ${esc(d.kseiAsOf || '-')} (${nfInt.format(sum.totalIssuersInRoster || 0)} emiten). Memisahkan kepemilikan &gt;=20%, &gt;=5%, &lt;5%, dan relasi lintas emiten.</p>` +
          `</div>` +
          `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">` +
            `<form id="insTickerGoForm" style="display:flex;gap:4px;"><input class="ac-input ac-input-sm" id="insTickerGoInp" aria-label="Ganti kode emiten insider" placeholder="Kode (mis. ADRO)" value="${esc(d.ticker)}" style="width:120px;"><button type="submit" class="ac-btn ac-btn-ghost ac-btn-sm">Muat</button></form>` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="insGoChartBtn">Buka Chart ${esc(d.ticker)}</button>` +
          `</div>` +
        `</header>` +

        `<section class="ac-ledger-strip" aria-label="Ringkasan Kepemilikan dan Transaksi">` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Emiten Basis KSEI</div><div class="ac-ledger-v">${nfInt.format(sum.totalIssuersInRoster || roster.length)}</div><div class="ac-ledger-note">KSEI resmi (${esc(d.kseiAsOf || '-')})</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Transaksi Insider (Ter-dedup)</div><div class="ac-ledger-v">${nfInt.format(sum.totalTransactionsRecorded || 0)}</div><div class="ac-ledger-note">${nfInt.format(sum.buyCount || 0)} Beli · ${nfInt.format(sum.sellCount || 0)} Jual</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Free Float KSEI (${esc(d.ticker)})</div><div class="ac-ledger-v">${kseiOwn?.freeFloat != null ? nfDec.format(kseiOwn.freeFloat) + '%' : '—'}</div><div class="ac-ledger-note">${kseiOwn ? esc(kseiOwn.sector || 'Tercatat') : 'Belum tersedia di KSEI'}</div></div>` +
          `<div class="ac-ledger-cell"><div class="ac-ledger-k">Perubahan Kepemilikan</div><div class="ac-ledger-v">${nfInt.format(sum.ownershipChangeAlerts || 0)}</div><div class="ac-ledger-note">Relasi perubahan porsi</div></div>` +
        `</section>` +

        `<div class="ac-filter-bar">` +
          `<div class="ac-field"><label for="insSearchInp">Filter Daftar / Transaksi</label><input class="ac-input" id="insSearchInp" placeholder="Cari emiten, pemegang saham, atau insider..." value="${esc(insUi.searchQ)}"></div>` +
          `<div class="ac-field" style="flex:2 1 320px;"><label>Emiten Populer</label>` +
            `<div style="display:flex;gap:4px;flex-wrap:wrap;">` +
              availTickers.slice(0, 14).map((tk) => `<button type="button" class="ac-btn ${tk === d.ticker ? 'ac-btn-primary' : 'ac-btn-ghost'} ac-btn-sm" data-ins-pick="${esc(tk)}">${esc(tk)}</button>`).join('') +
              `<button type="button" class="ac-btn ${d.ticker === 'ZXYZ' ? 'ac-btn-primary' : 'ac-btn-ghost'} ac-btn-sm" data-ins-pick="ZXYZ" title="Uji emiten tanpa data graf">Uji Kosong</button>` +
            `</div>` +
          `</div>` +
        `</div>` +

        `<div class="ac-subtabs-row" role="tablist" aria-label="Sub-halaman Insider Intelligence">` +
          `<button type="button" class="ac-subtab-btn" role="tab" data-ins-tab="graf" aria-selected="${insUi.tab === 'graf'}">Graf Afiliasi</button>` +
          `<button type="button" class="ac-subtab-btn" role="tab" data-ins-tab="kepemilikan" aria-selected="${insUi.tab === 'kepemilikan'}">Kepemilikan KSEI (${nfInt.format(sum.totalIssuersInRoster || roster.length)})</button>` +
          `<button type="button" class="ac-subtab-btn" role="tab" data-ins-tab="perubahan" aria-selected="${insUi.tab === 'perubahan'}">Perubahan Kepemilikan (${nfInt.format(d.ownershipChangesTotal || changes.length)})</button>` +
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
            `<div class="ac-panel-head">` +
              `<div><h2>Graf Jaringan Kepemilikan ${esc(d.ticker)}</h2><span class="ac-pill ac-pill-info" data-testid="ins-graph-counts">${filteredNodes.length} Node · ${filteredEdges.length} Relasi</span></div>` +
              `<div style="display:flex;gap:6px;flex-wrap:wrap;">` +
                `<select class="ac-select" id="insRelFilterSel" aria-label="Filter jenis relasi graf" style="width:185px;">` +
                  `<option value="ALL" ${insUi.relationFilter === 'ALL' ? 'selected' : ''}>Semua Relasi</option>` +
                  `<option value="CONTROLLER" ${insUi.relationFilter === 'CONTROLLER' ? 'selected' : ''}>Pengendali / UBO Terverifikasi</option>` +
                  `<option value="GE_20" ${insUi.relationFilter === 'GE_20' ? 'selected' : ''}>Kepemilikan &gt;=20%</option>` +
                  `<option value="GE_5" ${insUi.relationFilter === 'GE_5' ? 'selected' : ''}>Kepemilikan &gt;=5%</option>` +
                  `<option value="LT_5" ${insUi.relationFilter === 'LT_5' ? 'selected' : ''}>Kepemilikan &lt;5%</option>` +
                  `<option value="CROSS" ${insUi.relationFilter === 'CROSS' ? 'selected' : ''}>Relasi Lintas Emiten</option>` +
                `</select>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insZoomInBtn">Zoom +</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insZoomOutBtn">Zoom -</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insFitBtn">Reset Fokus</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insFocusSelBtn" disabled>Fokus Entitas</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insFsGraphBtn">${insUi.graphFullscreen ? 'Tutup Layar Penuh' : 'Layar Penuh Graf'}</button>` +
              `</div>` +
            `</div>` +
            (filteredNodes.length
              ? `<div style="position:relative;">` +
                  `<div class="ac-cyto-box ${insUi.graphFullscreen ? 'is-fullscreen-graph' : ''}" id="insCytoBox" role="region" aria-label="Graf jaringan kepemilikan saham" style="min-height:clamp(280px,42vh,380px);height:${insUi.graphFullscreen ? '72vh' : 'clamp(290px,42vh,365px)'};"></div>` +
                  `<div id="insGraphHoverTip" hidden style="position:absolute;left:10px;bottom:10px;z-index:5;max-width:calc(100% - 20px);padding:6px 10px;border-radius:var(--r-sm);background:var(--ac-surface);border:1px solid var(--ac-border-strong);font-size:0.78rem;color:var(--ac-ink);box-shadow:0 4px 12px rgba(0,0,0,0.12);pointer-events:none;"></div>` +
                `</div>` +
                `<div data-testid="ins-graph-legend" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:0.75rem;color:var(--ac-ink-2);">` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#0E6650;display:inline-block;"></span>Emiten Utama</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#9A5B00;border:2px solid #F0B43B;display:inline-block;"></span>Pengendali / UBO Terverifikasi</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#D97706;display:inline-block;"></span>Kepemilikan &gt;=20% (Belum Tentu UBO)</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#B4532A;display:inline-block;"></span>Kepemilikan &gt;=5% (Non-Pengendali)</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;border-radius:50%;background:#5B4B9E;display:inline-block;"></span>Kepemilikan &lt;5%</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:10px;height:10px;transform:rotate(45deg);background:#0F766E;display:inline-block;"></span>Pelaku Insider</span>` +
                  `<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--ac-border-strong);"><span style="width:12px;height:8px;border-radius:2px;background:#1E5288;display:inline-block;"></span>Emiten Lintas Kepemilikan</span>` +
                `</div>` +
                `<div style="margin-top:4px;font-size:0.73rem;color:var(--ac-ink-3);">Porsi kepemilikan &gt;=20% tidak disamakan dengan Pengendali/UBO tanpa bukti kendali eksplisit. Pemegang &lt;5% dipisahkan tegas.</div>`
              : `<div style="padding:28px 16px;text-align:center;border:1px dashed var(--ac-border-strong);border-radius:var(--r-sm);" data-testid="ins-graph-empty">` +
                  `<strong>Graf Afiliasi Tidak Tersedia untuk ${esc(d.ticker)}.</strong>` +
                  `<p style="color:var(--ac-ink-2);margin:6px 0 0;">Data jaringan kepemilikan KSEI tidak ditemukan untuk emiten ini. Tidak ada node tiruan yang dibuat.</p>` +
                `</div>`) +
          `</section>` +
          `<aside class="ac-inspector-panel" id="insEntityInspector" data-testid="ins-entity-inspector" aria-label="Detail Entitas Terpilih">` +
            `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">` +
              `<h2 style="margin:0;font-size:1rem;">${esc(insUi.selectedEntity.title)}</h2>` +
              `<span class="ac-pill ac-pill-brand">Inspektor Entitas</span>` +
            `</div>` +
            `<p style="font-size:0.82rem;color:var(--ac-ink-2);margin:0 0 10px;">${esc(insUi.selectedEntity.subtitle)}</p>` +
            `<div style="border-top:1px solid var(--ac-border-hairline);padding-top:10px;">` +
              `<div style="font-size:0.75rem;font-weight:700;color:var(--ac-ink-3);margin-bottom:6px;">Rincian Relasi &amp; Porsi</div>` +
              `<ul style="margin:0;padding-left:18px;font-size:0.83rem;display:flex;flex-direction:column;gap:5px;">` +
                (insUi.selectedEntity.details || []).map((line) => `<li>${esc(line)}</li>`).join('') +
              `</ul>` +
            `</div>` +
            `<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;">` +
              `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insSwitchTxTabBtn">Lihat ${txs.length} Transaksi ${esc(d.ticker)}</button>` +
            `</div>` +
          `</aside>` +
        `</div>`;
    } else if (insUi.tab === 'kepemilikan') {
      tabBody.innerHTML =
        `<section class="ac-panel">` +
          `<div class="ac-panel-head"><h2>Komposisi Pemegang Saham Tercatat KSEI (${esc(d.ticker)})</h2><span class="ac-pill ac-pill-neutral">KSEI ${esc(d.kseiAsOf || '-')}</span></div>` +
          (kseiOwn
            ? `<div style="margin-bottom:14px;padding:12px;border:1px solid var(--ac-border-strong);border-radius:var(--r-sm);background:var(--ac-bg);">` +
                `<strong>${esc(kseiOwn.ticker)} · ${esc(kseiOwn.name)}</strong> (${esc(kseiOwn.sector)}) | Free Float KSEI: <strong>${nfDec.format(kseiOwn.freeFloat || 0)}%</strong>` +
                `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Komposisi pemegang saham KSEI" style="margin-top:8px;"><table class="ac-data-grid is-compact"><thead><tr><th>Pemegang Saham</th><th>Klasifikasi Porsi</th><th>Jenis</th><th>Asal / Domisili</th><th class="ac-num">Jumlah Saham</th><th class="ac-num">Porsi (%)</th></tr></thead><tbody>` +
                  invList.map((inv) => {
                    const pct = Number(inv.percentage);
                    const isVerifiedCtrl = Boolean(inv.isController || inv.controlEvidence || inv.uboEvidence);
                    const cls = isVerifiedCtrl ? 'Pengendali / UBO Terverifikasi' : (pct >= 20 ? 'Kepemilikan >=20% (Belum UBO)' : (pct >= 5 ? 'Kepemilikan >=5%' : 'Tercatat <5%'));
                    const pillCls = isVerifiedCtrl ? 'ac-pill-warn' : (pct >= 5 ? 'ac-pill-info' : 'ac-pill-neutral');
                    return `<tr><td><strong>${esc(inv.investorName)}</strong></td><td><span class="ac-pill ${pillCls}">${cls}</span></td><td>${esc(inv.investorType || '—')}</td><td>${esc(inv.localForeign === 'D' ? 'Domestik' : 'Asing')} · ${esc(inv.domicile || '—')}</td><td class="ac-num">${inv.totalHoldingShare != null ? nfInt.format(inv.totalHoldingShare) : '—'}</td><td class="ac-num"><strong>${inv.percentage != null ? nfDec.format(inv.percentage) + '%' : '—'}</strong></td></tr>`;
                  }).join('') +
                `</tbody></table></div>` +
              `</div>`
            : `<p style="color:var(--ac-ink-2);">Belum terdapat rincian pemegang saham untuk ${esc(d.ticker)} di arsip KSEI.</p>`) +
          `<h3 style="margin:12px 0 8px;">Daftar Emiten Basis KSEI (Menampilkan ${roster.length} dari ${nfInt.format(d.totalRosterMatches || roster.length)} cocok)</h3>` +
          `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Daftar emiten basis KSEI" style="max-height:360px;"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Nama Perusahaan</th><th>Sektor</th><th class="ac-num">Free Float KSEI</th><th class="ac-num">Entitas Tercatat</th><th>Pemegang Terbesar</th></tr></thead><tbody>` +
            roster.map((x) => `<tr data-ins-pick="${esc(x.ticker)}"><td><button type="button" class="ac-sort-btn" data-ins-pick="${esc(x.ticker)}">${esc(x.ticker)}</button></td><td>${esc(x.name || '—')}</td><td>${esc(x.sector || '—')}</td><td class="ac-num">${x.freeFloat != null ? nfDec.format(x.freeFloat) + '%' : '—'}</td><td class="ac-num">${x.investorCount || 0}</td><td>${esc(x.investors?.[0]?.investorName || '—')}</td></tr>`).join('') +
          `</tbody></table></div>` +
          `<div class="ac-pagination-bar" data-testid="ins-roster-pagination"><span>Hal. ${d.rosterPage || 1} / ${d.rosterTotalPages || 1} (${nfInt.format(d.totalRosterMatches || roster.length)} emiten)</span><div style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insRosterPrevBtn" ${(d.rosterPage || 1) <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insRosterNextBtn" ${(d.rosterPage || 1) >= (d.rosterTotalPages || 1) ? 'disabled' : ''}>Berikutnya</button></div></div>` +
        `</section>`;
    } else if (insUi.tab === 'perubahan') {
      tabBody.innerHTML =
        `<section class="ac-panel"><div class="ac-panel-head"><h2>Deteksi Perubahan Kepemilikan KSEI</h2><span class="ac-pill ac-pill-info">Basis ${esc(d.kseiAsOf || '-')}</span></div>` +
        (changes.length
          ? `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Perubahan kepemilikan KSEI" style="max-height:460px;"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Investor</th><th>Tipe</th><th class="ac-num">Perubahan Lembar</th><th class="ac-num">Posisi Akhir</th><th class="ac-num">Porsi %</th></tr></thead><tbody>` +
              changes.map((c) => `<tr><td><button type="button" class="ac-sort-btn" data-ins-pick="${esc(c.ticker)}">${esc(c.ticker)}</button></td><td>${esc(c.investorName)}</td><td>${esc(c.investorType || '—')}</td><td class="ac-num ${c.changeShares >= 0 ? 'ac-pos' : 'ac-neg'}">${c.changeShares >= 0 ? '+' : ''}${nfInt.format(c.changeShares)}</td><td class="ac-num">${nfInt.format(c.totalHoldingShare || 0)}</td><td class="ac-num">${nfDec.format(c.percentage || 0)}%</td></tr>`).join('') +
            `</tbody></table></div>` +
            `<div class="ac-pagination-bar" data-testid="ins-chg-pagination"><span>Hal. ${d.chgPage || 1} / ${d.chgTotalPages || 1} (${nfInt.format(d.ownershipChangesTotal || changes.length)} perubahan)</span><div style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insChgPrevBtn" ${(d.chgPage || 1) <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="insChgNextBtn" ${(d.chgPage || 1) >= (d.chgTotalPages || 1) ? 'disabled' : ''}>Berikutnya</button></div></div>`
          : `<div style="padding:18px;border:1px dashed var(--ac-border-strong);border-radius:var(--r-sm);">` +
              `<strong>Tidak ada perubahan porsi antar-periode tercatat pada KSEI ${esc(d.kseiAsOf)}.</strong>` +
              `<p style="color:var(--ac-ink-2);margin:6px 0 0;">Periksa tab Transaksi Insider untuk melihat ${nfInt.format(d.allTransactionsCount || 0)} pengungkapan transaksi individu dari keterbukaan BEI.</p>` +
            `</div>`) +
        `</section>`;
    } else {
      tabBody.innerHTML =
        `<section class="ac-panel">` +
          `<div class="ac-panel-head">` +
            `<div><h2>Linimasa Keterbukaan Transaksi Insider (Ter-deduplikasi)</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">Menampilkan data resmi BEI secara unik per transaksi lintas snapshot SQLite tanpa duplikasi harian.</div></div>` +
            `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">` +
              `<input type="date" class="ac-input ac-input-sm" id="insTxDateFrom" aria-label="Dari tanggal transaksi" value="${esc(insUi.txDateFrom)}">` +
              `<input type="date" class="ac-input ac-input-sm" id="insTxDateTo" aria-label="Sampai tanggal transaksi" value="${esc(insUi.txDateTo)}">` +
              `<div class="ac-seg-group" role="group" aria-label="Cakupan Transaksi Insider">` +
                `<button type="button" class="ac-seg-btn" data-ins-txscope="TICKER" aria-pressed="${insUi.txScope === 'TICKER'}">Hanya ${esc(d.ticker)} (${sum.tickerTransactionsCount || 0})</button>` +
                `<button type="button" class="ac-seg-btn" data-ins-txscope="ALL" aria-pressed="${insUi.txScope === 'ALL'}">Semua Emiten (${nfInt.format(d.allTransactionsCount || 0)})</button>` +
              `</div>` +
            `</div>` +
          `</div>` +
          `<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Linimasa transaksi insider BEI" style="max-height:460px;"><table class="ac-data-grid is-compact"><thead><tr><th>Tanggal</th><th>Emiten</th><th>Pihak / Jabatan</th><th>Jenis Aksi</th><th>Asal</th><th class="ac-num">Perubahan Lembar</th><th class="ac-num">Perubahan %</th><th class="ac-num">Porsi Sebelum → Sesudah</th></tr></thead><tbody>` +
            (txs.length
              ? txs.map((t) => `<tr><td>${esc(t.date || '—')}</td><td><button type="button" class="ac-sort-btn" data-ins-pick="${esc(t.ticker)}">${esc(t.ticker)}</button></td><td><strong>${esc(t.insider_name || t.name)}</strong><div style="font-size:0.72rem;color:var(--ac-ink-3);">${esc(t.position || '')}</div></td><td><span class="ac-pill ${t.action_type === 'BUY' ? 'ac-pill-ok' : (t.action_type === 'SELL' ? 'ac-pill-bad' : 'ac-pill-neutral')}">${esc(t.actionLabel || t.action_type)}</span></td><td>${esc(t.nationality || '—')}</td><td class="ac-num ${(t.shares_change || 0) > 0 ? 'ac-pos' : ((t.shares_change || 0) < 0 ? 'ac-neg' : '')}">${t.shares_change != null ? nfInt.format(t.shares_change) : '—'}</td><td class="ac-num">${esc(t.pct_change || '—')}</td><td class="ac-num">${esc(t.previous_percentage || '—')} → ${esc(t.shares_after_percentage || '—')}</td></tr>`).join('')
              : `<tr><td colspan="8" style="text-align:center;color:var(--ac-ink-3);padding:16px;">Belum ada keterbukaan transaksi untuk filter saat ini.</td></tr>`) +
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
        insUi.txPage = 1;
        renderInsider(container, appState, navigate, setTicker);
      }
    });
    container.querySelector('#insSearchInp')?.addEventListener('change', (e) => {
      insUi.searchQ = e.target.value;
      insUi.txPage = 1;
      insUi.rosterPage = 1;
      renderInsider(container, appState, navigate, setTicker);
    });
    container.querySelector('#insTxDateFrom')?.addEventListener('change', (e) => { insUi.txDateFrom = e.target.value; insUi.txPage = 1; renderInsider(container, appState, navigate, setTicker); });
    container.querySelector('#insTxDateTo')?.addEventListener('change', (e) => { insUi.txDateTo = e.target.value; insUi.txPage = 1; renderInsider(container, appState, navigate, setTicker); });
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
      insUi.txPage = 1;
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
        if (host && root.cytoscape) {
          const pal = getCytoPalette();
          const compactGraphLabel = (rawName, kind) => {
            const s = String(rawName || '').trim();
            if (!s) return '';
            if (kind === 'emiten' || kind === 'emiten_linked') return s;
            const shortened = s.replace(/^PT\s+/i, 'PT ').replace(/\s+Tbk\.?$/i, '').replace(/,\s*Ir\.?$/i, '');
            return shortened.length > 22 ? (shortened.slice(0, 20).trimEnd() + '...') : shortened;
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
                  layoutWeight: role === 'emiten' ? 4 : ((role === 'controller' || role === 'major_holder_ge20') ? 3 : (role === 'substantial_holder' || role === 'emiten_linked' ? 2 : 1)),
                  percentage: n.percentage,
                  investorType: n.investorType,
                  localForeign: n.localForeign,
                  domicile: n.domicile,
                  freeFloat: n.freeFloat
                }
              };
            }),
            ...filteredEdges.map((e, idx) => ({
              data: {
                id: e.id || ('e' + idx),
                source: e.source,
                target: e.target,
                label: e.relationLabel || e.percentage_formatted || '',
                relationType: e.relationType || 'OWNERSHIP_KSEI'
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
                'text-background-opacity': 0.94,
                'text-background-padding': '3px',
                'text-border-width': 0.5,
                'text-border-color': p.edgeColor,
                'text-border-opacity': 0.35,
                'font-size': '10px',
                'font-weight': '600',
                'text-valign': 'bottom',
                'text-margin-y': 7,
                'text-wrap': 'wrap',
                'text-max-width': '110px',
                width: 24,
                height: 24
              }
            },
            { selector: 'node[entityRole = "emiten"]', style: { 'background-color': p.emitenBg, width: 34, height: 34, 'font-weight': '700', 'font-size': '11px' } },
            { selector: 'node[entityRole = "controller"]', style: { 'background-color': p.controllerBg, width: 26, height: 26, 'border-width': 2.5, 'border-color': p.emitenTextBg } },
            { selector: 'node[entityRole = "major_holder_ge20"]', style: { 'background-color': '#D97706', width: 24, height: 24, 'border-width': 1.5, 'border-color': p.emitenTextBg } },
            { selector: 'node[entityRole = "substantial_holder"]', style: { 'background-color': p.substantialBg, width: 22, height: 22 } },
            { selector: 'node[entityRole = "minority_holder"]', style: { 'background-color': p.minorityBg, width: 18, height: 18, 'border-width': 1.5, 'border-style': 'dashed', 'border-color': p.edgeLabel } },
            { selector: 'node[entityRole = "unknown_holder"]', style: { 'background-color': p.edgeColor, width: 18, height: 18, 'border-width': 1.5, 'border-style': 'dotted', 'border-color': p.edgeLabel } },
            { selector: 'node[entityRole = "insider_actor"]', style: { 'background-color': p.insiderBg, shape: 'diamond', width: 22, height: 22 } },
            { selector: 'node[entityRole = "emiten_linked"]', style: { 'background-color': p.linkedBg, shape: 'round-rectangle', width: 28, height: 20 } },
            { selector: 'node:selected', style: { 'border-width': 3, 'border-color': p.emitenBg } },
            { selector: 'node.ins-dimmed', style: { opacity: 0.32 } },
            {
              selector: 'edge',
              style: {
                width: 1.6,
                'line-color': p.edgeColor,
                'target-arrow-color': p.edgeColor,
                'target-arrow-shape': 'triangle',
                'curve-style': 'bezier',
                'control-point-step-size': 44,
                label: 'data(label)',
                'font-size': '9px',
                'text-rotation': 'autorotate',
                color: p.edgeLabel,
                'text-background-color': p.edgeLabelBg,
                'text-background-opacity': 0.94,
                'text-background-padding': '2px'
              }
            },
            { selector: 'edge.ins-dimmed', style: { opacity: 0.25 } },
            { selector: 'edge[relationType = "CONTROLLER_KSEI"]', style: { width: 2.3, 'line-color': p.edgeCtrl, 'target-arrow-color': p.edgeCtrl } },
            { selector: 'edge[relationType = "OWNERSHIP_GE_20"]', style: { width: 2.1, 'line-color': '#D97706', 'target-arrow-color': '#D97706' } },
            { selector: 'edge[relationType = "OWNERSHIP_GE_5"]', style: { width: 1.8, 'line-color': p.edgeSubstantial, 'target-arrow-color': p.edgeSubstantial } },
            { selector: 'edge[relationType = "OWNERSHIP_LT_5"]', style: { width: 1.2, 'line-color': p.edgeMinority, 'target-arrow-color': p.edgeMinority, 'line-style': 'dotted' } },
            { selector: 'edge[relationType = "CROSS_EMITEN"]', style: { 'line-color': p.edgeCross, 'target-arrow-color': p.edgeCross, 'line-style': 'dashed' } }
          ];

          cyInstance = root.cytoscape({
            container: host,
            elements,
            style: buildCytoStyle(pal),
            minZoom: 0.25,
            maxZoom: 2.2,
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
            placeEllipse(ring1, Math.min(240, Math.max(150, ring1.length * 38)), Math.min(165, Math.max(115, ring1.length * 26)), 0);
            placeEllipse(ring2, Math.min(360, Math.max(245, ring2.length * 46)), Math.min(230, Math.max(170, ring2.length * 32)), ring2.length > 0 ? Math.PI / Math.max(2, ring2.length) : 0);
          };

          const applyClampedFit = (cy) => {
            if (!cy || cy.destroyed()) return;
            cy.resize();
            const elems = cy.elements();
            if (elems.length) {
              cy.fit(elems, 32);
              if (cy.zoom() > 1.05) { cy.zoom(1.05); cy.center(elems); }
              else if (cy.zoom() < 0.25) { cy.zoom(0.25); cy.center(elems); }
            }
          };

          const separateOverlappingBoxes = (cy) => {
            const nodes = cy.nodes().toArray();
            if (nodes.length < 2) return;
            const centerNode = nodes.find((n) => n.data('entityRole') === 'emiten') || nodes[0];
            const clampCoord = (p) => ({ x: Math.max(-420, Math.min(420, p.x)), y: Math.max(-280, Math.min(280, p.y)) });
            const pad = 12;
            for (let iter = 0; iter < 28; iter++) {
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
                    const step = Math.min(20, Math.max(8, Math.min(ox, oy) * 0.48));
                    const ux = (dx / dist) * step;
                    const uy = (dy / dist) * step;
                    if (a.id() === centerNode.id()) b.position(clampCoord({ x: pb.x + ux * 1.2, y: pb.y + uy * 1.2 }));
                    else if (b.id() === centerNode.id()) a.position(clampCoord({ x: pa.x - ux * 1.2, y: pa.y - uy * 1.2 }));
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
          if (typeof root.requestAnimationFrame === 'function') root.requestAnimationFrame(() => applyClampedFit(cyInstance));
          setTimeout(() => applyClampedFit(cyInstance), 90);

          let selectedNodeRef = null;
          const focusSelBtn = container.querySelector('#insFocusSelBtn');
          const hoverTipEl = container.querySelector('#insGraphHoverTip');
          const updateInspectorHtml = (title, subtitle, details) => {
            const box = container.querySelector('#insEntityInspector');
            if (!box) return;
            box.innerHTML =
              `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">` +
                `<h2 style="margin:0;font-size:1rem;">${esc(title)}</h2>` +
                `<span class="ac-pill ac-pill-brand">Node/Relasi Dipilih</span>` +
              `</div>` +
              `<p style="font-size:0.82rem;color:var(--ac-ink-2);margin:0 0 10px;">${esc(subtitle)}</p>` +
              `<ul style="margin:0;padding-left:18px;font-size:0.83rem;display:flex;flex-direction:column;gap:5px;">` +
                details.map((l) => `<li>${esc(l)}</li>`).join('') +
              `</ul>`;
            root.ACMotion?.pulseInspector?.(box);
          };

          cyInstance.on('mouseover', 'node', (evt) => {
            if (!hoverTipEl) return;
            const dt = evt.target.data();
            hoverTipEl.innerHTML = `<strong>${esc(dt.fullName || dt.label)}</strong>${dt.entityRoleLabel ? ' [' + esc(dt.entityRoleLabel) + ']' : ''}${dt.percentage != null ? ' · Porsi ' + esc(nfDec.format(dt.percentage)) + '%' : ''}`;
            hoverTipEl.hidden = false;
          });
          cyInstance.on('mouseout', 'node', () => { if (hoverTipEl) hoverTipEl.hidden = true; });
          cyInstance.on('mouseover', 'edge', (evt) => {
            if (!hoverTipEl) return;
            const ed = evt.target.data();
            hoverTipEl.innerHTML = `<strong>${esc(ed.source)} &rarr; ${esc(ed.target)}</strong>: ${esc(ed.label || ed.relationType)}`;
            hoverTipEl.hidden = false;
          });
          cyInstance.on('mouseout', 'edge', () => { if (hoverTipEl) hoverTipEl.hidden = true; });

          cyInstance.on('tap', 'node', (evt) => {
            selectedNodeRef = evt.target;
            if (focusSelBtn) focusSelBtn.disabled = false;
            cyInstance.elements().addClass('ins-dimmed');
            evt.target.closedNeighborhood().removeClass('ins-dimmed');
            const dt = evt.target.data();
            const connEdges = evt.target.connectedEdges().map((ce) => {
              const ed = ce.data();
              return `${ed.source} → ${ed.target}: ${ed.label || ed.relationType}`;
            });
            updateInspectorHtml(
              dt.fullName || dt.label,
              dt.entityRole === 'emiten' || dt.entityRole === 'emiten_linked'
                ? `${dt.entityRoleLabel || 'Emiten BEI'} (${dt.label})${dt.freeFloat != null ? ' · Free Float ' + nfDec.format(dt.freeFloat) + '%' : ''}`
                : `${dt.entityRoleLabel || 'Pemegang Tercatat'} · ${dt.investorType || 'Entitas'} · ${dt.localForeign || '—'}${dt.domicile ? ' (' + dt.domicile + ')' : ''}`,
              [
                ...(dt.percentage != null ? [`Porsi kepemilikan tercatat: ${nfDec.format(dt.percentage)}% (${dt.entityRoleLabel || ''})`] : []),
                ...connEdges.slice(0, 6)
              ]
            );
          });
          cyInstance.on('tap', 'edge', (evt) => {
            const ed = evt.target.data();
            updateInspectorHtml(`Relasi ${ed.label || ed.relationType}`, `${ed.source} → ${ed.target}`, [`Tipe relasi: ${ed.relationType}`, `Keterangan porsi: ${ed.label || 'Tercatat'}`]);
          });
          cyInstance.on('tap', (evt) => {
            if (evt.target === cyInstance) {
              cyInstance.elements().removeClass('ins-dimmed');
              selectedNodeRef = null;
              if (focusSelBtn) focusSelBtn.disabled = true;
            }
          });

          container.querySelector('#insZoomInBtn')?.addEventListener('click', () => { if (cyInstance) cyInstance.zoom(Math.min(2.2, cyInstance.zoom() * 1.2)); });
          container.querySelector('#insZoomOutBtn')?.addEventListener('click', () => { if (cyInstance) cyInstance.zoom(Math.max(0.25, cyInstance.zoom() / 1.2)); });
          container.querySelector('#insFitBtn')?.addEventListener('click', () => { if (cyInstance) { cyInstance.elements().removeClass('ins-dimmed'); applyClampedFit(cyInstance); } });
          focusSelBtn?.addEventListener('click', () => {
            if (cyInstance && selectedNodeRef) {
              cyInstance.fit(selectedNodeRef.closedNeighborhood(), 48);
              if (cyInstance.zoom() > 1.25) { cyInstance.zoom(1.25); cyInstance.center(selectedNodeRef); }
            }
          });

          if (typeof MutationObserver !== 'undefined') {
            insUi.themeObserver = new MutationObserver(() => {
              if (cyInstance) cyInstance.style().fromJson(buildCytoStyle(getCytoPalette())).update();
            });
            insUi.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          }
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
