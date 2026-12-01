/* Auto Cuan Portfolio Command Center (7 Tabs, BEI 1-Lot=100 Accounting, Fee/Split/Dividend, EOD Real Pricing, Risk Sizing). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtRp(v) {
    if (v == null || !Number.isFinite(Number(v))) return 'DATA_UNAVAILABLE';
    const n = Math.round(Number(v));
    return (n < 0 ? '-Rp ' : 'Rp ') + nfInt.format(Math.abs(n));
  }

  const TABS = [
    { id: 'today', label: 'Hari Ini', icon: 'dashboard' },
    { id: 'planner', label: 'Rencana Posisi', icon: 'analisis' },
    { id: 'positions', label: 'Posisi Aktif & Ledger', icon: 'watchlist' },
    { id: 'transactions', label: 'Transaksi & Kas', icon: 'portfolio' },
    { id: 'risk', label: 'Risk Lab & Skenario', icon: 'admin-console' },
    { id: 'journal', label: 'Jurnal', icon: 'catatan-admin' },
    { id: 'ai', label: 'Asisten AI', icon: 'si-mata' }
  ];

  const ui = {
    selectedTicker: null,
    bannerMsg: null,
    bannerError: null,
    txType: 'BUY',
    sizingModal: 50000000,
    sizingRiskPct: 1,
    sizingEntry: 9800,
    sizingSl: 9450,
    sizingFca: false
  };
  let allocChart = null;

  async function render(container, appState, navigate, setTicker) {
    if (allocChart) { try { allocChart.dispose(); } catch (_) {} allocChart = null; }
    const activeTab = TABS.some((t) => t.id === appState.portfolioTab) ? appState.portfolioTab : 'today';

    container.innerHTML =
      '<div class="ac-editorial-head"><div><h1>Portfolio Command Center</h1><p class="ac-editorial-sub">Memuat buku besar portofolio...</p></div></div>';

    const res = await fetch('/api/workspace/portfolio');
    if (res.status === 403) {
      container.innerHTML =
        '<div class="ac-editorial-head"><div><h1>Portfolio Command Center</h1></div></div>' +
        '<section class="ac-panel" data-testid="portfolio-free-gate"><h2>Akses Portofolio Memerlukan Paket PRO atau VIP</h2><p style="color:var(--ac-ink-2);">Akun FREE tidak memiliki akses pencatatan buku besar portofolio pribadi.</p><button type="button" class="ac-btn ac-btn-primary" id="pfGoUpgrade">Lihat Paket Langganan</button></section>';
      container.querySelector('#pfGoUpgrade')?.addEventListener('click', () => navigate('langganan'));
      return;
    }
    if (!res.ok) {
      container.innerHTML = '<section class="ac-panel"><h1>Portfolio</h1><p>Gagal memuat portofolio (' + res.status + ').</p></section>';
      return;
    }

    const pf = await res.json();
    const s = pf.summary || {};
    const holdings = pf.holdings || [];
    const ledger = pf.ledger || [];
    const closed = pf.closedPositions || [];
    const plans = pf.plans || [];
    if (!ui.selectedTicker || !holdings.some((h) => h.ticker === ui.selectedTicker)) {
      ui.selectedTicker = holdings[0] ? holdings[0].ticker : null;
    }
    const inspected = holdings.find((h) => h.ticker === ui.selectedTicker) || null;
    const isMob = window.innerWidth < 768;

    let tabBodyHtml = '';
    if (activeTab === 'today') {
      tabBodyHtml =
        '<div class="ac-split-55-45">' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Ringkasan Postur &amp; Kedisiplinan Hari Ini</h2><span class="ac-pill ac-pill-info">' + holdings.length + ' Posisi Terbuka</span></div>' +
            '<div style="display:flex; flex-direction:column; gap:10px;">' +
              '<div style="padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm);"><strong>Pemisahan P&amp;L Ketat:</strong><div style="color:var(--ac-ink-2); font-size:0.84rem; margin-top:4px;">Unrealized P&amp;L (' + fmtRp(s.unrealizedPnlIdr) + ') dipisahkan tegas dari profit terealisasi (' + fmtRp(s.realizedPnlNetIdr) + ').</div></div>' +
              '<div style="padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm);"><strong>Status Rencana Posisi:</strong><div style="color:var(--ac-ink-2); font-size:0.84rem; margin-top:4px;">Tersimpan ' + plans.length + ' rencana entri terdokumentasi dengan Stop Loss eksplisit.</div></div>' +
              (s.unrealizedPartialWarning ? '<div class="ac-banner-warn" data-testid="pf-missing-price-warn">' + esc(s.unrealizedPartialWarning) + '</div>' : '') +
            '</div>' +
          '</section>' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Dividen, Biaya &amp; Arus Kas RDL</h2></div>' +
            '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><tbody>' +
              '<tr><td>Total Setoran Modal (Deposit)</td><td class="ac-num">' + fmtRp(s.totalDepositsIdr) + '</td></tr>' +
              '<tr><td>Total Penarikan Kas (Withdraw)</td><td class="ac-num">' + fmtRp(s.totalWithdrawalsIdr) + '</td></tr>' +
              '<tr><td>Kas RDL Tersedia Saat Ini</td><td class="ac-num"><strong>' + fmtRp(s.cashIdr) + '</strong></td></tr>' +
              '<tr><td>Dividen Diterima (Terpisah dari Price P&amp;L)</td><td class="ac-num ac-pos">' + fmtRp(s.dividendsReceivedIdr) + '</td></tr>' +
              '<tr><td>Total Komisi Broker Tercatat</td><td class="ac-num ac-neg">' + fmtRp(s.totalFeesPaidIdr) + '</td></tr>' +
            '</tbody></table></div>' +
          '</section>' +
        '</div>';
    } else if (activeTab === 'planner') {
      tabBodyHtml =
        '<div class="ac-split-55-45">' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Daftar Rencana Posisi</h2><span class="ac-pill ac-pill-neutral">' + plans.length + ' Rencana</span></div>' +
            (plans.length
              ? '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th class="ac-sticky-col">Emiten</th><th class="ac-num">Entry</th><th class="ac-num">SL</th><th class="ac-num">TP1</th><th class="ac-num">Lot</th><th>Catatan</th><th>Aksi</th></tr></thead><tbody>' +
                plans.map((pl) => '<tr><td class="ac-sticky-col"><strong>' + esc(pl.ticker) + '</strong></td><td class="ac-num">' + fmtRp(pl.entryPriceIdr) + '</td><td class="ac-num ac-neg">' + fmtRp(pl.stopLossIdr) + '</td><td class="ac-num ac-pos">' + (pl.tp1Idr ? fmtRp(pl.tp1Idr) : '-') + '</td><td class="ac-num">' + pl.lots + '</td><td style="font-size:0.8rem; color:var(--ac-ink-2);">' + esc(pl.note || '-') + '</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-pf-del-plan="' + esc(pl.id) + '">Hapus</button></td></tr>').join('') +
                '</tbody></table></div>'
              : '<p style="color:var(--ac-ink-2);">Belum ada rencana posisi tersimpan.</p>') +
          '</section>' +
          '<section class="ac-panel">' +
            '<h2>Tambah Rencana Posisi Baru</h2>' +
            '<form id="pfAddPlanForm" style="display:flex; flex-direction:column; gap:10px;">' +
              '<div class="ac-field"><label for="plTicker">Kode Saham</label><input class="ac-input" id="plTicker" value="' + esc(appState.ticker || 'BBCA') + '" required></div>' +
              '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : '1fr 1fr') + '; gap:8px;">' +
                '<div class="ac-field"><label for="plEntry">Harga Entry (Rp)</label><input class="ac-input ac-num" id="plEntry" type="number" min="1" required></div>' +
                '<div class="ac-field"><label for="plSl">Stop Loss (&lt; Entry)</label><input class="ac-input ac-num" id="plSl" type="number" min="1" required></div>' +
              '</div>' +
              '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : '1fr 1fr') + '; gap:8px;">' +
                '<div class="ac-field"><label for="plTp1">Target 1 (Rp)</label><input class="ac-input ac-num" id="plTp1" type="number" min="1"></div>' +
                '<div class="ac-field"><label for="plLots">Rencana Lot</label><input class="ac-input ac-num" id="plLots" type="number" min="1" value="10" required></div>' +
              '</div>' +
              '<div class="ac-field"><label for="plNote">Alasan Setup</label><input class="ac-input" id="plNote" maxlength="120" placeholder="Breakout + konfirmasi volume..."></div>' +
              '<button type="submit" class="ac-btn ac-btn-primary">Simpan Rencana Posisi</button>' +
            '</form>' +
          '</section>' +
        '</div>';
    } else if (activeTab === 'positions') {
      tabBodyHtml =
        '<div class="ac-split-60-40">' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Posisi Saham Aktif (1 Lot = 100 Lembar)</h2></div>' +
            (holdings.length
              ? '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact" data-testid="pf-holdings-table"><thead><tr><th class="ac-sticky-col">Emiten</th><th class="ac-num">Lot</th><th class="ac-num">Avg Cost</th><th class="ac-num">Harga EOD</th><th class="ac-num">Unrealized P&amp;L</th><th class="ac-num">Bobot</th></tr></thead><tbody>' +
                holdings.map((h) => {
                  const isSel = h.ticker === ui.selectedTicker;
                  const unr = h.unrealizedPnlIdr;
                  return '<tr aria-selected="' + (isSel ? 'true' : 'false') + '">' +
                    '<td class="ac-sticky-col"><button type="button" class="ac-sort-btn" data-pf-inspect="' + esc(h.ticker) + '">' + esc(h.ticker) + '</button></td>' +
                    '<td class="ac-num">' + nfInt.format(h.lots) + '</td>' +
                    '<td class="ac-num">' + fmtRp(h.avgCostIdr) + '</td>' +
                    '<td class="ac-num">' + (h.marketPriceIdr != null ? fmtRp(h.marketPriceIdr) : '<span class="ac-pill ac-pill-warn">DATA_UNAVAILABLE</span>') + '</td>' +
                    '<td class="ac-num ' + (unr == null ? '' : (unr >= 0 ? 'ac-pos' : 'ac-neg')) + '">' + (unr != null ? fmtRp(unr) + ' (' + nfDec.format(h.unrealizedPnlPct) + '%)' : 'DATA_UNAVAILABLE') + '</td>' +
                    '<td class="ac-num">' + (h.allocationPct != null ? nfDec.format(h.allocationPct) + '%' : '-') + '</td>' +
                  '</tr>';
                }).join('') +
                '</tbody></table></div>'
              : '<div style="padding:14px; border:1px dashed var(--ac-border-strong); border-radius:var(--r-sm);" data-testid="pf-empty-holdings">Belum ada posisi saham terbuka. Catat transaksi Deposit &amp; Beli pada tab Transaksi &amp; Kas.</div>') +
            '<div id="pfAllocChartHost" style="width:100%; height:220px; margin-top:12px;"></div>' +
          '</section>' +
          '<aside class="ac-inspector-panel" data-testid="pf-inspector">' +
            '<div class="ac-panel-head"><h2>Detail Posisi</h2></div>' +
            (inspected
              ? '<div style="display:flex; flex-direction:column; gap:8px;">' +
                  '<div style="display:flex; justify-content:space-between; align-items:center;"><strong style="font-size:1.1rem;">' + esc(inspected.ticker) + '</strong><span class="ac-pill ac-pill-info">' + inspected.lots + ' lot (' + nfInt.format(inspected.shares) + ' lbr)</span></div>' +
                  '<div>Biaya Pokok Tertimbang (termasuk fee): <strong class="ac-num">' + fmtRp(inspected.avgCostIdr) + '</strong></div>' +
                  '<div>Total Modal Terikat: <strong class="ac-num">' + fmtRp(inspected.costBasisIdr) + '</strong></div>' +
                  '<div>Nilai Pasar Terakhir (' + esc(inspected.priceDate || 'N/A') + '): <strong class="ac-num">' + fmtRp(inspected.marketValueIdr) + '</strong></div>' +
                  '<div>Realized P&amp;L Sejauh Ini: <strong class="ac-num">' + fmtRp(inspected.realizedPnlToDateIdr) + '</strong></div>' +
                  '<div style="display:flex; gap:8px; margin-top:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="pfInspectChartBtn">Buka Chart ' + esc(inspected.ticker) + '</button></div>' +
                '</div>'
              : '<p style="color:var(--ac-ink-2);">Pilih kode saham pada tabel untuk melihat rincian biaya rata-rata dan bobot modal.</p>') +
          '</aside>' +
        '</div>';
    } else if (activeTab === 'transactions') {
      tabBodyHtml =
        '<div class="ac-split-55-45">' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Buku Besar Transaksi &amp; Kas</h2><span class="ac-pill ac-pill-neutral">' + ledger.length + ' Baris</span></div>' +
            (ledger.length
              ? '<div class="ac-data-grid-wrap" style="max-height:360px;"><table class="ac-data-grid is-compact" data-testid="pf-ledger-table"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Kode</th><th class="ac-num">Perubahan Kas</th><th class="ac-num">Realized</th><th>Aksi</th></tr></thead><tbody>' +
                ledger.map((row) => '<tr><td>' + esc(row.date || '-') + '</td><td><strong>' + esc(row.type) + '</strong></td><td>' + esc(row.ticker || 'KAS') + '</td><td class="ac-num ' + (row.cashDeltaIdr >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtRp(row.cashDeltaIdr) + '</td><td class="ac-num">' + (row.realizedPnlDeltaIdr ? fmtRp(row.realizedPnlDeltaIdr) : '-') + '</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-pf-del-tx="' + esc(row.id) + '">Hapus</button></td></tr>').join('') +
                '</tbody></table></div>'
              : '<p style="color:var(--ac-ink-2);">Belum ada catatan transaksi di akun ini.</p>') +
            (closed.length
              ? '<h3 style="margin:14px 0 8px; font-size:0.9rem;">Arsip Posisi Tertutup</h3><div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Periode</th><th class="ac-num">Realized Bersih</th></tr></thead><tbody>' +
                closed.map((c) => '<tr><td><strong>' + esc(c.ticker) + '</strong></td><td>' + esc(c.openedDate || '-') + ' s.d. ' + esc(c.closedDate || '-') + '</td><td class="ac-num ' + (c.realizedPnlIdr >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtRp(c.realizedPnlIdr) + '</td></tr>').join('') +
                '</tbody></table></div>'
              : '') +
          '</section>' +
          '<section class="ac-panel">' +
            '<h2>Catat Transaksi Portofolio</h2>' +
            '<form id="pfTxForm" style="display:flex; flex-direction:column; gap:10px;">' +
              '<div class="ac-field"><label for="pfTxType">Jenis Transaksi</label><select class="ac-select" id="pfTxType">' +
                ['BUY', 'SELL', 'DEPOSIT', 'WITHDRAW', 'DIVIDEND', 'SPLIT'].map((tp) => '<option value="' + tp + '"' + (ui.txType === tp ? ' selected' : '') + '>' + tp + '</option>').join('') +
              '</select></div>' +
              '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : '1fr 1fr') + '; gap:8px;">' +
                '<div class="ac-field"><label for="pfTxDate">Tanggal</label><input class="ac-input" id="pfTxDate" type="date" value="' + new Date().toISOString().slice(0, 10) + '" required></div>' +
                '<div class="ac-field"><label for="pfTxTicker">Kode Saham</label><input class="ac-input" id="pfTxTicker" value="' + esc(appState.ticker || 'BBCA') + '" ' + (['DEPOSIT', 'WITHDRAW'].includes(ui.txType) ? 'disabled' : '') + '></div>' +
              '</div>' +
              (['BUY', 'SELL'].includes(ui.txType)
                ? '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : '1fr 1fr 1fr') + '; gap:8px;">' +
                    '<div class="ac-field"><label for="pfTxLots">Lot</label><input class="ac-input ac-num" id="pfTxLots" type="number" min="1" step="1" value="5" required></div>' +
                    '<div class="ac-field"><label for="pfTxPrice">Harga (Rp)</label><input class="ac-input ac-num" id="pfTxPrice" type="number" min="1" value="9800" required></div>' +
                    '<div class="ac-field"><label for="pfTxFee">Fee %</label><input class="ac-input ac-num" id="pfTxFee" type="number" step="0.01" min="0" value="' + (ui.txType === 'BUY' ? '0.15' : '0.25') + '"></div>' +
                  '</div>'
                : ui.txType === 'SPLIT'
                  ? '<div class="ac-field"><label for="pfTxSplit">Rasio Split (mis. 2 untuk 1:2)</label><input class="ac-input ac-num" id="pfTxSplit" type="number" step="0.1" min="0.1" value="2" required></div>'
                  : '<div class="ac-field"><label for="pfTxAmount">Nominal Rupiah</label><input class="ac-input ac-num" id="pfTxAmount" type="number" min="1000" step="1000" value="10000000" required></div>') +
              '<div class="ac-field"><label for="pfTxNote">Catatan Jurnal</label><input class="ac-input" id="pfTxNote" maxlength="140" placeholder="Keterangan eksekusi transaksi..."></div>' +
              '<button type="submit" class="ac-btn ac-btn-primary" id="pfTxSubmitBtn">Simpan Transaksi</button>' +
            '</form>' +
          '</section>' +
        '</div>';
    } else if (activeTab === 'risk') {
      const sz = root.ACSizing?.computePostCostSizing
        ? root.ACSizing.computePostCostSizing({
            modalIdr: ui.sizingModal,
            riskPct: ui.sizingRiskPct,
            entryPrice: ui.sizingEntry,
            stopLossPrice: ui.sizingSl,
            isFca: ui.sizingFca,
            availableCashIdr: s.cashIdr > 0 ? s.cashIdr : ui.sizingModal
          })
        : { valid: false, reason: 'Sizing engine tidak tersedia.' };
      tabBodyHtml =
        '<div class="ac-split-55-45">' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Risk Lab &amp; Ukuran Posisi BEI (Post-Cost Engine)</h2><span class="ac-pill ac-pill-info">Fraksi Harga BEI</span></div>' +
            '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : '1fr 1fr') + '; gap:10px;">' +
              '<div class="ac-field"><label for="rkModal">Modal Acuan (Rp)</label><input class="ac-input ac-num" id="rkModal" type="number" value="' + ui.sizingModal + '"></div>' +
              '<div class="ac-field"><label for="rkRiskPct">Risiko per Posisi (%)</label><input class="ac-input ac-num" id="rkRiskPct" type="number" step="0.25" value="' + ui.sizingRiskPct + '"></div>' +
              '<div class="ac-field"><label for="rkEntry">Harga Rencana Beli</label><input class="ac-input ac-num" id="rkEntry" type="number" value="' + ui.sizingEntry + '"></div>' +
              '<div class="ac-field"><label for="rkSl">Stop Loss</label><input class="ac-input ac-num" id="rkSl" type="number" value="' + ui.sizingSl + '"></div>' +
            '</div>' +
            '<label style="display:flex; align-items:center; gap:8px; margin:10px 0;"><input type="checkbox" id="rkFca"' + (ui.sizingFca ? ' checked' : '') + '> Saham Papan FCA (Tick Rp 1)</label>' +
            '<div style="padding:12px; border:1px solid var(--ac-border-strong); border-radius:var(--r-sm); background:var(--ac-bg);" data-testid="pf-risk-result">' +
              (sz.valid
                ? '<div class="ac-num">Ukuran Posisi Disarankan: <strong>' + sz.recommendedLots + ' Lot (' + nfInt.format(sz.sharesCount) + ' lbr)</strong> · Pembatas: ' + esc(sz.constraint) + '</div>' +
                  '<div class="ac-num" style="margin-top:4px; color:var(--ac-ink-2);">Tick BEI: Rp ' + sz.entryTickSize + ' | Efektif SL (pasca-slippage): ' + fmtRp(sz.slExecPx) + ' | Risiko Nyata Total: <strong>' + fmtRp(sz.estimatedStopLossRiskIdr) + '</strong></div>'
                : '<div class="ac-neg">' + esc(sz.reason || 'Input risiko belum valid.') + '</div>') +
            '</div>' +
          '</section>' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Skenario &amp; Penjaga Eksposur</h2></div>' +
            '<p style="color:var(--ac-ink-2); font-size:0.86rem;">Aturan disiplin risiko mencegah eksposur berlebihan atau average-down pada posisi yang belum terkonfirmasi aman.</p>' +
            '<div style="padding:12px; border:1px dashed var(--ac-border-strong); border-radius:var(--r-sm);">Total modal terikat posisi terbuka saat ini: <strong class="ac-num">' + fmtRp(s.totalCostOpenIdr) + '</strong> dari total ekuitas ternilai <strong class="ac-num">' + fmtRp(s.totalEquityPricedIdr) + '</strong>.</div>' +
          '</section>' +
        '</div>';
    } else if (activeTab === 'journal') {
      tabBodyHtml =
        '<section class="ac-panel"><h2>Jurnal Disiplin Eksekusi</h2>' +
        (ledger.length
          ? '<div style="display:flex; flex-direction:column; gap:8px;">' +
            ledger.map((l) => '<div style="padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm); display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap;"><div><strong>' + esc(l.date) + ' · ' + esc(l.type) + ' ' + esc(l.ticker || 'KAS') + '</strong><div style="color:var(--ac-ink-2); font-size:0.84rem;">' + esc(l.note || 'Tanpa catatan tambahan.') + '</div></div><div class="ac-num">' + fmtRp(l.cashDeltaIdr) + '</div></div>').join('') +
            '</div>'
          : '<p style="color:var(--ac-ink-2);">Jurnal akan terisi otomatis seiring pencatatan transaksi Anda.</p>') +
        '</section>';
    } else {
      tabBodyHtml =
        '<section class="ac-panel"><h2>Evaluasi AI Pribadi (Terisolasi dari Layanan Support)</h2><p style="color:var(--ac-ink-2);">Ringkasan risiko dan analisis teknikal emiten portofolio dapat ditinjau di Stock AI Panel pada halaman Chart Workstation menggunakan BYOK pribadi Anda.</p><button type="button" class="ac-btn ac-btn-primary" id="pfOpenChartAiBtn">Buka Chart &amp; Analisis AI</button></section>';
    }

    container.innerHTML =
      '<div data-testid="module-portfolio">' +
        '<div class="ac-editorial-head">' +
          '<div><h1>Portfolio Command Center</h1><p class="ac-editorial-sub">Akuntansi portofolio BEI (1 lot = 100 lbr), komisi beli/jual, kas RDL, dividen, dan manajemen risiko.</p></div>' +
          '<span class="ac-pill ac-pill-info" data-testid="pf-storage-pill">' + esc(pf.storageMode === 'supabase' ? 'Cloud Supabase Terisolasi' : 'Penyimpanan Dev Lokal Terisolasi') + '</span>' +
        '</div>' +

        (ui.bannerMsg ? '<div class="ac-banner-warn" style="margin-bottom:12px;" data-testid="pf-banner">' + esc(ui.bannerMsg) + '</div>' : '') +
        (ui.bannerError ? '<div class="ac-banner-warn" style="margin-bottom:12px; border-color:var(--ac-down); color:var(--ac-down);" data-testid="pf-error">' + esc(ui.bannerError) + '</div>' : '') +

        '<section class="ac-kpi-grid" style="margin-bottom:14px;" aria-label="Ringkasan Akuntansi Portofolio">' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Total Ekuitas Ternilai</div><div class="ac-kpi-num" data-testid="pf-equity">' + fmtRp(s.totalEquityPricedIdr) + '</div></div>' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Kas RDL Tersedia</div><div class="ac-kpi-num" data-testid="pf-cash">' + fmtRp(s.cashIdr) + '</div></div>' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Unrealized P&amp;L (Terbuka)</div><div class="ac-kpi-num ' + (Number(s.unrealizedPnlIdr) >= 0 ? 'ac-pos' : 'ac-neg') + '" data-testid="pf-unrealized">' + fmtRp(s.unrealizedPnlIdr) + '</div></div>' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Realized P&amp;L (Tutup + Fee)</div><div class="ac-kpi-num ' + (Number(s.realizedPnlNetIdr) >= 0 ? 'ac-pos' : 'ac-neg') + '" data-testid="pf-realized">' + fmtRp(s.realizedPnlNetIdr) + '</div></div>' +
        '</section>' +

        '<div class="ac-tabs-row" role="tablist" aria-label="Sub-halaman Portfolio">' +
        TABS.map((t) => '<button type="button" class="ac-tab-btn" role="tab" data-pf-tab="' + t.id + '" aria-selected="' + (activeTab === t.id) + '"><i data-ac-icon="' + t.icon + '" data-size="14"></i><span>' + esc(t.label) + '</span></button>').join('') +
        '</div>' +
        tabBodyHtml +
      '</div>';

    if (root.ACIcons) root.ACIcons.hydrate(container);

    container.querySelectorAll('[data-pf-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        appState.portfolioTab = b.getAttribute('data-pf-tab');
        ui.bannerMsg = null;
        ui.bannerError = null;
        render(container, appState, navigate, setTicker);
      });
    });

    container.querySelectorAll('[data-pf-inspect]').forEach((b) => {
      b.addEventListener('click', () => { ui.selectedTicker = b.getAttribute('data-pf-inspect'); render(container, appState, navigate, setTicker); });
    });

    container.querySelector('#pfInspectChartBtn')?.addEventListener('click', () => {
      if (ui.selectedTicker) setTicker(ui.selectedTicker);
      navigate('analisis-saham');
    });
    container.querySelector('#pfOpenChartAiBtn')?.addEventListener('click', () => navigate('analisis-saham'));

    container.querySelector('#pfTxType')?.addEventListener('change', (e) => {
      ui.txType = e.target.value;
      render(container, appState, navigate, setTicker);
    });

    container.querySelector('#pfTxForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      ui.bannerError = null;
      const payload = {
        type: ui.txType,
        date: container.querySelector('#pfTxDate')?.value,
        ticker: container.querySelector('#pfTxTicker')?.value,
        lots: container.querySelector('#pfTxLots')?.value ? Number(container.querySelector('#pfTxLots').value) : undefined,
        priceIdr: container.querySelector('#pfTxPrice')?.value ? Number(container.querySelector('#pfTxPrice').value) : undefined,
        feePct: container.querySelector('#pfTxFee')?.value ? Number(container.querySelector('#pfTxFee').value) : undefined,
        amountIdr: container.querySelector('#pfTxAmount')?.value ? Number(container.querySelector('#pfTxAmount').value) : undefined,
        splitRatio: container.querySelector('#pfTxSplit')?.value ? Number(container.querySelector('#pfTxSplit').value) : undefined,
        note: container.querySelector('#pfTxNote')?.value || ''
      };
      const r = await fetch('/api/workspace/portfolio/transactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) ui.bannerError = out.message || out.error || 'Transaksi ditolak.';
      else ui.bannerMsg = 'Transaksi ' + ui.txType + ' tersimpan dalam buku besar portofolio.';
      render(container, appState, navigate, setTicker);
    });

    container.querySelectorAll('[data-pf-del-tx]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-pf-del-tx');
        await fetch('/api/workspace/portfolio/transactions/' + encodeURIComponent(id), { method: 'DELETE' });
        ui.bannerMsg = 'Baris transaksi dihapus.';
        render(container, appState, navigate, setTicker);
      });
    });

    container.querySelectorAll('[data-pf-del-plan]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-pf-del-plan');
        await fetch('/api/workspace/portfolio/plans/' + encodeURIComponent(id), { method: 'DELETE' });
        ui.bannerMsg = 'Rencana posisi dihapus.';
        render(container, appState, navigate, setTicker);
      });
    });

    container.querySelector('#pfAddPlanForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        ticker: container.querySelector('#plTicker')?.value,
        entryPriceIdr: Number(container.querySelector('#plEntry')?.value),
        stopLossIdr: Number(container.querySelector('#plSl')?.value),
        tp1Idr: container.querySelector('#plTp1')?.value ? Number(container.querySelector('#plTp1').value) : null,
        lots: Number(container.querySelector('#plLots')?.value || 1),
        note: container.querySelector('#plNote')?.value || ''
      };
      const r = await fetch('/api/workspace/portfolio/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) ui.bannerError = out.message || out.error;
      else ui.bannerMsg = 'Rencana posisi baru ditambahkan.';
      render(container, appState, navigate, setTicker);
    });

    ['rkModal', 'rkRiskPct', 'rkEntry', 'rkSl', 'rkFca'].forEach((id) => {
      container.querySelector('#' + id)?.addEventListener('change', () => {
        ui.sizingModal = Number(container.querySelector('#rkModal')?.value || 50000000);
        ui.sizingRiskPct = Number(container.querySelector('#rkRiskPct')?.value || 1);
        ui.sizingEntry = Number(container.querySelector('#rkEntry')?.value || 9800);
        ui.sizingSl = Number(container.querySelector('#rkSl')?.value || 9450);
        ui.sizingFca = Boolean(container.querySelector('#rkFca')?.checked);
        render(container, appState, navigate, setTicker);
      });
    });

    const chartHost = container.querySelector('#pfAllocChartHost');
    if (chartHost && holdings.some((h) => h.marketValueIdr > 0) && root.ACVendorLoader) {
      try {
        await root.ACVendorLoader.loadECharts();
        if (root.echarts) {
          const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
          const allocRows = [
            ...holdings.filter((h) => h.marketValueIdr > 0).map((h) => ({ name: h.ticker, val: Math.round((h.marketValueIdr / Math.max(1, s.totalEquityPricedIdr)) * 1000) / 10 })),
            ...(s.cashIdr > 0 ? [{ name: 'Kas RDL', val: Math.round((s.cashIdr / Math.max(1, s.totalEquityPricedIdr)) * 1000) / 10 }] : [])
          ];
          allocChart = root.echarts.init(chartHost);
          allocChart.setOption({
            animation: false,
            grid: { left: 74, right: 32, top: 18, bottom: 26 },
            tooltip: { trigger: 'axis', valueFormatter: (v) => v + '%' },
            xAxis: { type: 'value', max: 100, axisLabel: { color: isDark ? '#9BA8A3' : '#525F5A', formatter: '{value}%' } },
            yAxis: { type: 'category', data: allocRows.map((x) => x.name), inverse: true, axisLabel: { color: isDark ? '#DDE5E1' : '#171D1B' } },
            series: [{
              type: 'bar',
              barWidth: 22,
              itemStyle: { color: isDark ? '#3DC79B' : '#0E6650', borderRadius: [0, 4, 4, 0] },
              data: allocRows.map((x) => x.val)
            }]
          });
          allocChart.resize();
        }
      } catch (_) {}
    }
  }

  root.ACPortfolioWorkspace = { render };
})(window);
