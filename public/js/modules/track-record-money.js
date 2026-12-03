/* Auto Cuan Kelola Keuangan & Track Record Module (CP1: Kelola Keuangan + Risk Calculator; CP2 upgrades Track Record & Strategy Lab). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtRp(v) {
    if (v == null || !Number.isFinite(Number(v))) return 'DATA_UNAVAILABLE';
    const n = Math.round(Number(v));
    return (n < 0 ? '-Rp ' : 'Rp ') + nfInt.format(Math.abs(n));
  }

  const mmUi = {
    tab: 'cashflow',
    banner: null,
    error: null,
    calcModal: 50000000,
    calcRiskPct: 1,
    calcEntry: 9800,
    calcSl: 9450,
    calcFca: false,
    draftRows: null
  };

  async function renderKelolaKeuangan(container, appState, navigate) {
    container.innerHTML =
      '<div class="ac-editorial-head"><div><h1>Kelola Keuangan Pribadi &amp; Risiko Modal</h1><p class="ac-editorial-sub">Memuat lembar arus kas bulanan dan kalkulator risiko...</p></div></div>';

    let res;
    try {
      const sig = typeof window !== 'undefined' ? window.__AC_ROUTE_SIGNAL : undefined;
      res = await fetch('/api/workspace/money-management', sig ? { signal: sig } : undefined);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      throw err;
    }
    if (!res.ok) {
      container.innerHTML = '<section class="ac-panel"><h1>Kelola Keuangan</h1><p>Gagal memuat (' + res.status + ').</p></section>';
      return;
    }

    const d = await res.json();
    const rec = d.record || {};
    const linked = d.linkedPortfolio || {};
    const rowsList = Array.isArray(mmUi.draftRows) ? mmUi.draftRows : (Array.isArray(rec.customRows) ? rec.customRows : []);
    const totalIncome = (Number(rec.incomeSalary) || 0) + (Number(rec.incomeSide) || 0) + (Number(rec.incomeOther) || 0);
    const totalOutflow = (Number(rec.expenseNecessities) || 0) + (Number(rec.expenseWants) || 0) + (Number(rec.savingsEmergency) || 0) + (Number(rec.tradingCapitalAllocation) || 0);
    const surplus = totalIncome - totalOutflow;
    const isMob = window.innerWidth < 768;

    const sz = root.ACSizing?.computePostCostSizing
      ? root.ACSizing.computePostCostSizing({
          modalIdr: mmUi.calcModal,
          riskPct: mmUi.calcRiskPct,
          entryPrice: mmUi.calcEntry,
          stopLossPrice: mmUi.calcSl,
          isFca: mmUi.calcFca,
          existingOpenHeatIdr: Number(linked.openPlansHeatIdr) || 0
        })
      : { valid: false, reason: 'Sizing engine tidak tersedia.' };

    container.innerHTML =
      '<div data-testid="module-kelola-keuangan">' +
        '<div class="ac-editorial-head">' +
          '<div><h1>Kelola Keuangan Pribadi &amp; Risiko Modal</h1><p class="ac-editorial-sub">Pengaturan arus kas bulanan terisolasi per akun, formula sheet aman, dan kalkulator ukuran posisi BEI.</p></div>' +
          '<span class="ac-pill ac-pill-info">' + esc(d.storageMode === 'supabase' ? 'Cloud Supabase Terisolasi' : 'Penyimpanan Dev Lokal') + '</span>' +
        '</div>' +

        (mmUi.banner ? '<div class="ac-banner-warn" style="margin-bottom:12px;" data-testid="mm-banner">' + esc(mmUi.banner) + '</div>' : '') +
        (mmUi.error ? '<div class="ac-banner-warn" style="margin-bottom:12px; border-color:var(--ac-down); color:var(--ac-down);" data-testid="mm-error">' + esc(mmUi.error) + '</div>' : '') +

        '<div class="ac-tabs-row" role="tablist">' +
          '<button type="button" class="ac-tab-btn" role="tab" data-mm-tab="cashflow" aria-selected="' + (mmUi.tab === 'cashflow') + '">Arus Kas &amp; Sheet Formula</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-mm-tab="riskcalc" aria-selected="' + (mmUi.tab === 'riskcalc') + '">Kalkulator Risiko &amp; Ukuran Posisi</button>' +
        '</div>' +

        (mmUi.tab === 'cashflow'
          ? '<div class="ac-split-55-45">' +
              '<section class="ac-panel">' +
                '<div class="ac-panel-head"><h2>Arus Kas Bulanan (' + esc(rec.month || '-') + ')</h2><span class="ac-pill ' + (surplus >= 0 ? 'ac-pill-ok' : 'ac-pill-bad') + '">Surplus: ' + fmtRp(surplus) + '</span></div>' +
                '<form id="mmForm" style="display:grid; grid-template-columns:' + (isMob ? '1fr' : '1fr 1fr') + '; gap:10px;">' +
                  '<div class="ac-field"><label for="mmSal">Penghasilan Utama</label><input class="ac-input ac-num" id="mmSal" type="number" min="0" value="' + Number(rec.incomeSalary || 0) + '"></div>' +
                  '<div class="ac-field"><label for="mmSide">Penghasilan Sampingan</label><input class="ac-input ac-num" id="mmSide" type="number" min="0" value="' + Number(rec.incomeSide || 0) + '"></div>' +
                  '<div class="ac-field"><label for="mmNeed">Kebutuhan Wajib</label><input class="ac-input ac-num" id="mmNeed" type="number" min="0" value="' + Number(rec.expenseNecessities || 0) + '"></div>' +
                  '<div class="ac-field"><label for="mmWant">Keinginan / Gaya Hidup</label><input class="ac-input ac-num" id="mmWant" type="number" min="0" value="' + Number(rec.expenseWants || 0) + '"></div>' +
                  '<div class="ac-field"><label for="mmEmg">Dana Darurat</label><input class="ac-input ac-num" id="mmEmg" type="number" min="0" value="' + Number(rec.savingsEmergency || 0) + '"></div>' +
                  '<div class="ac-field"><label for="mmTrad">Alokasi Modal Saham</label><input class="ac-input ac-num" id="mmTrad" type="number" min="0" value="' + Number(rec.tradingCapitalAllocation || 0) + '"></div>' +
                  '<div style="grid-column:1 / -1;"><button type="submit" class="ac-btn ac-btn-primary" id="mmSaveBtn">Simpan Arus Kas</button></div>' +
                '</form>' +
              '</section>' +
              '<section class="ac-panel">' +
                '<div class="ac-panel-head"><h2>Baris Formula Aman &amp; Tujuan</h2><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;"><span class="ac-pill ac-pill-warn" id="mmDirtyBadge"' + (mmUi.draftRows ? '' : ' hidden') + '>Perubahan belum disimpan</span><span class="ac-pill ac-pill-info">Whitelist SUM/AVG/MIN/MAX</span></div></div>' +
                (isMob
                  ? '<div style="display:flex; flex-direction:column; gap:8px;" data-testid="mm-mobile-cards">' +
                      rowsList.map((r, i) =>
                        '<div class="ac-mob-card" style="display:block;">' +
                          '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:0.75rem; color:var(--ac-ink-3);">Baris D' + (i + 1) + '</span><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-mm-del-row="' + i + '"' + (rowsList.length <= 1 ? ' disabled' : '') + '>Hapus</button></div>' +
                          '<input class="ac-input" data-mm-row-label="' + i + '" value="' + esc(r.label) + '" aria-label="Nama baris ' + (i + 1) + '" style="margin:4px 0;">' +
                          '<input class="ac-input ac-num" data-mm-row-raw="' + i + '" value="' + esc(r.rawValue) + '" aria-label="Rumus atau nilai baris ' + (i + 1) + '" style="font-family:var(--ac-font-mono); margin-bottom:6px;">' +
                          '<div class="ac-kpi-num">' + fmtRp(r.evaluated) + '</div>' +
                        '</div>'
                      ).join('') +
                    '</div>'
                  : '<div class="ac-data-grid-wrap" tabindex="0" role="region" aria-label="Tabel baris formula keuangan"><table class="ac-data-grid is-compact" data-testid="mm-formula-table"><thead><tr><th>Baris &amp; Label</th><th>Formula / Input</th><th class="ac-num">Hasil</th><th></th></tr></thead><tbody>' +
                      rowsList.map((r, i) =>
                        '<tr>' +
                          '<td><div style="display:flex;align-items:center;gap:5px;"><span style="font-weight:700;color:var(--ac-ink-3);min-width:22px;">D' + (i + 1) + '</span><input class="ac-input" data-mm-row-label="' + i + '" value="' + esc(r.label) + '" title="' + esc(r.label) + '" aria-label="Nama baris D' + (i + 1) + '" style="width:100%; min-width:155px; padding:4px 7px; min-height:32px; font-size:0.82rem;"></div></td>' +
                          '<td><input class="ac-input" data-mm-row-raw="' + i + '" value="' + esc(r.rawValue) + '" aria-label="Nilai atau formula baris D' + (i + 1) + '" style="width:100%; min-width:96px; max-width:130px; padding:4px 7px; min-height:32px; font-size:0.82rem; font-family:var(--ac-font-mono);"></td>' +
                          '<td class="ac-num" style="white-space:nowrap;"><strong>' + fmtRp(r.evaluated) + '</strong></td>' +
                          '<td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-mm-del-row="' + i + '" aria-label="Hapus baris D' + (i + 1) + '" style="padding:4px 8px;min-height:30px;"' + (rowsList.length <= 1 ? ' disabled' : '') + '>Hapus</button></td>' +
                        '</tr>'
                      ).join('') +
                    '</tbody></table></div>') +
                '<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">' +
                  '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="mmAddRowBtn">Tambah Baris</button>' +
                  '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="mmSaveFormulaBtn">Simpan &amp; Hitung Formula</button>' +
                '</div>' +
                '<div style="margin-top:12px; padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm); font-size:0.84rem;">Target Dana: <strong>' + esc(rec.financialGoalLabel || '-') + '</strong> (' + fmtRp(rec.financialGoalTargetIdr) + ')</div>' +
              '</section>' +
            '</div>'
          : '<section class="ac-panel">' +
              '<div class="ac-panel-head"><h2>Kalkulator Risiko Modal &amp; Rencana Portfolio</h2><span class="ac-pill ac-pill-neutral">Heat Rencana Aktif: ' + fmtRp(linked.openPlansHeatIdr || 0) + '</span></div>' +
              '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : 'repeat(4, 1fr)') + '; gap:10px; margin-bottom:12px;">' +
                '<div class="ac-field"><label for="mmCalcModal">Modal Trading (Rp)</label><input class="ac-input ac-num" id="mmCalcModal" type="number" value="' + mmUi.calcModal + '"></div>' +
                '<div class="ac-field"><label for="mmCalcRisk">Risiko Maks (%)</label><input class="ac-input ac-num" id="mmCalcRisk" type="number" step="0.25" value="' + mmUi.calcRiskPct + '"></div>' +
                '<div class="ac-field"><label for="mmCalcEntry">Harga Beli</label><input class="ac-input ac-num" id="mmCalcEntry" type="number" value="' + mmUi.calcEntry + '"></div>' +
                '<div class="ac-field"><label for="mmCalcSl">Stop Loss</label><input class="ac-input ac-num" id="mmCalcSl" type="number" value="' + mmUi.calcSl + '"></div>' +
              '</div>' +
              '<label style="display:flex; align-items:center; gap:8px; margin-bottom:10px;"><input type="checkbox" id="mmCalcFca"' + (mmUi.calcFca ? ' checked' : '') + '> Papan Pemantauan Khusus FCA (Tick Rp 1)</label>' +
              '<div style="padding:12px; border:1px solid var(--ac-border-strong); border-radius:var(--r-sm); background:var(--ac-bg);" data-testid="mm-sizing-result">' +
                (sz.valid
                  ? '<div class="ac-num">Ukuran Posisi Disarankan: <strong>' + sz.recommendedLots + ' Lot (' + nfInt.format(sz.sharesCount) + ' lbr)</strong> · Nilai Beli Kotor: ' + fmtRp(sz.estimatedBuyValueIdr) + ' · Total Risiko Pasca-Biaya: <strong>' + fmtRp(sz.estimatedStopLossRiskIdr) + '</strong></div>'
                  : '<div class="ac-neg">' + esc(sz.reason || 'Input belum valid.') + '</div>') +
              '</div>' +
            '</section>') +
      '</div>';

    container.querySelectorAll('[data-mm-tab]').forEach((b) => {
      b.addEventListener('click', () => { mmUi.tab = b.getAttribute('data-mm-tab'); mmUi.banner = null; mmUi.error = null; renderKelolaKeuangan(container, appState, navigate); });
    });

    container.querySelectorAll('[data-mm-row-label], [data-mm-row-raw]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const badge = container.querySelector('#mmDirtyBadge');
        if (badge) badge.hidden = false;
      });
    });

    container.querySelectorAll('[data-mm-del-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (rowsList.length <= 1) return;
        const delIdx = Number(btn.getAttribute('data-mm-del-row'));
        const next = rowsList.map((r, i) => ({
          id: r.id || 'r' + (i + 1),
          label: container.querySelector('[data-mm-row-label="' + i + '"]')?.value || r.label,
          rawValue: container.querySelector('[data-mm-row-raw="' + i + '"]')?.value || r.rawValue,
          evaluated: r.evaluated || 0
        })).filter((_, i) => i !== delIdx);
        mmUi.draftRows = next;
        renderKelolaKeuangan(container, appState, navigate);
      });
    });

    container.querySelector('#mmAddRowBtn')?.addEventListener('click', () => {
      const next = rowsList.map((r, i) => ({
        id: r.id || 'r' + (i + 1),
        label: container.querySelector('[data-mm-row-label="' + i + '"]')?.value || r.label,
        rawValue: container.querySelector('[data-mm-row-raw="' + i + '"]')?.value || r.rawValue,
        evaluated: r.evaluated || 0
      }));
      next.push({ id: 'r' + (next.length + 1), label: 'Pos Baru', rawValue: '0', evaluated: 0 });
      mmUi.draftRows = next;
      renderKelolaKeuangan(container, appState, navigate);
    });

    container.querySelector('#mmSaveFormulaBtn')?.addEventListener('click', async () => {
      mmUi.banner = null;
      mmUi.error = null;
      const customRows = rowsList.map((r, i) => ({
        id: r.id || 'r' + (i + 1),
        label: container.querySelector('[data-mm-row-label="' + i + '"]')?.value || r.label,
        rawValue: container.querySelector('[data-mm-row-raw="' + i + '"]')?.value || r.rawValue
      }));
      const r = await fetch('/api/workspace/money-management', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customRows })
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) mmUi.error = out.message || out.error || 'Formula ditolak.';
      else { mmUi.banner = 'Lembar formula tersimpan dan dihitung aman.'; mmUi.draftRows = null; }
      renderKelolaKeuangan(container, appState, navigate);
    });

    container.querySelector('#mmForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      mmUi.banner = null;
      mmUi.error = null;
      const payload = {
        incomeSalary: Number(container.querySelector('#mmSal')?.value || 0),
        incomeSide: Number(container.querySelector('#mmSide')?.value || 0),
        expenseNecessities: Number(container.querySelector('#mmNeed')?.value || 0),
        expenseWants: Number(container.querySelector('#mmWant')?.value || 0),
        savingsEmergency: Number(container.querySelector('#mmEmg')?.value || 0),
        tradingCapitalAllocation: Number(container.querySelector('#mmTrad')?.value || 0)
      };
      const r = await fetch('/api/workspace/money-management', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (r.ok) mmUi.banner = 'Pembaruan arus kas pribadi tersimpan.';
      else mmUi.error = 'Gagal memperbarui arus kas.';
      renderKelolaKeuangan(container, appState, navigate);
    });

    ['mmCalcModal', 'mmCalcRisk', 'mmCalcEntry', 'mmCalcSl', 'mmCalcFca'].forEach((id) => {
      container.querySelector('#' + id)?.addEventListener('change', () => {
        mmUi.calcModal = Number(container.querySelector('#mmCalcModal')?.value || 50000000);
        mmUi.calcRiskPct = Number(container.querySelector('#mmCalcRisk')?.value || 1);
        mmUi.calcEntry = Number(container.querySelector('#mmCalcEntry')?.value || 9800);
        mmUi.calcSl = Number(container.querySelector('#mmCalcSl')?.value || 9450);
        mmUi.calcFca = Boolean(container.querySelector('#mmCalcFca')?.checked);
        renderKelolaKeuangan(container, appState, navigate);
      });
    });
  }

  const trUi = {
    subTab: 'official',
    filterOutcome: 'ALL'
  };

  async function renderTrackRecord(container, appState, navigate, setTicker) {
    container.innerHTML =
      '<div class="ac-editorial-head"><div><h1>Track Record &amp; Strategy Lab</h1><p class="ac-editorial-sub">Memuat pemisahan 3 jalur: Sinyal Resmi Auto Cuan, Performa Portofolio Pribadi, dan Strategy Lab...</p></div></div>';

    const res = await fetch('/api/workspace/track-record');
    if (!res.ok) {
      container.innerHTML = '<section class="ac-panel"><h1>Track Record</h1><p>Gagal memuat (' + res.status + ').</p></section>';
      return;
    }

    const d = await res.json();
    const off = d.officialLiveSignals || {};
    const sm = off.summary || {};
    const pers = d.personalPortfolioPerformance || {};
    const signals = Array.isArray(off.signals) ? off.signals : [];
    const filteredSignals = trUi.filterOutcome === 'ALL'
      ? signals
      : signals.filter((s) => String(s.outcome || '') === trUi.filterOutcome);

    container.innerHTML =
      '<div data-testid="module-track-record">' +
        '<div class="ac-editorial-head">' +
          '<div><h1>Track Record Resmi &amp; Strategy Lab</h1><p class="ac-editorial-sub">Pemisahan ketat 3 sumber kebenaran: Sinyal Resmi Auto Cuan, Performa Realized Portofolio Anda, dan Simulasi Backtest Conditional.</p></div>' +
          '<span class="ac-pill ac-pill-info">3-Way Isolation Aktif</span>' +
        '</div>' +

        '<div class="ac-tabs-row" role="tablist">' +
          '<button type="button" class="ac-tab-btn" role="tab" data-tr-tab="official" aria-selected="' + (trUi.subTab === 'official') + '">1. Track Record Sinyal Resmi (' + Number(sm.total_signals || 0) + ')</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-tr-tab="personal" aria-selected="' + (trUi.subTab === 'personal') + '">2. Performa Portofolio Pribadi</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-tr-tab="lab" aria-selected="' + (trUi.subTab === 'lab') + '">3. Strategy Lab (Conditional)</button>' +
        '</div>' +

        '<div id="trBodySlot">' +
          (trUi.subTab === 'official'
            ? '<section class="ac-panel" style="margin-bottom:14px;">' +
                '<div class="ac-panel-head"><h2>Ledger Sinyal Resmi Auto Cuan</h2><span class="ac-pill ac-pill-neutral">' + esc(off.holdingHorizon || 'Short Swing') + '</span></div>' +
                '<p style="font-size:0.85rem; color:var(--ac-ink-2); margin-top:0;">' + esc(off.subtitle || '') + '</p>' +
                (off.sampleWarning === 'SAMPLE_TOO_SMALL'
                  ? '<div class="ac-banner-warn" style="margin-bottom:12px;">Transparansi Statistik: Jumlah sinyal terselesaikan (<strong>' + Number(sm.total_resolved || 0) + '</strong>) masih di bawah 30 sampel minimum, sehingga win rate belum dapat digeneralisasi. Posisi masih berjalan (<strong>' + Number(sm.floating_open || 0) + '</strong> WAITING/ENTERED) tidak dihitung sebagai menang maupun kalah.</div>'
                  : '') +
                '<div class="ac-kpi-grid" style="margin-bottom:12px;">' +
                  '<div class="ac-kpi-card"><div class="ac-kpi-label">Total Sinyal Terkunci</div><div class="ac-kpi-num">' + Number(sm.total_signals || 0) + '</div><div class="ac-kpi-sub">Floating Terbuka: ' + Number(sm.floating_open || 0) + '</div></div>' +
                  '<div class="ac-kpi-card"><div class="ac-kpi-label">Sinyal Selesai (Win + Loss)</div><div class="ac-kpi-num">' + Number(sm.total_resolved || 0) + '</div><div class="ac-kpi-sub">TP1: ' + Number(sm.tp1_hits || 0) + ' · TP2: ' + Number(sm.tp2_hits || 0) + ' · SL: ' + Number(sm.sl_hits || 0) + '</div></div>' +
                  '<div class="ac-kpi-card"><div class="ac-kpi-label">Win Rate (Selesai Saja)</div><div class="ac-kpi-num">' + (sm.win_rate_on_resolved_pct != null ? Number(sm.win_rate_on_resolved_pct).toFixed(1) + '%' : '-') + '</div><div class="ac-kpi-sub">' + (sm.total_resolved < 30 ? 'Sampel belum cukup (&lt;30)' : 'Terhitung dari posisi selesai') + '</div></div>' +
                  '<div class="ac-kpi-card"><div class="ac-kpi-label">Tidak Masuk / Kedaluwarsa</div><div class="ac-kpi-num">' + Number(sm.closed_without_outcome || 0) + '</div><div class="ac-kpi-sub">Dipisahkan dari pembagi win rate</div></div>' +
                '</div>' +
                '<div style="display:flex; gap:8px; align-items:center; margin-bottom:10px; flex-wrap:wrap;">' +
                  '<label for="trOutcomeFilter" style="font-size:0.84rem;">Filter Status:</label>' +
                  '<select class="ac-input" id="trOutcomeFilter" style="width:auto;">' +
                    '<option value="ALL">Semua (' + signals.length + ')</option>' +
                    ['WAITING', 'ENTERED', 'TP1_HIT', 'TP2_HIT', 'SL_HIT', 'EXPIRED', 'TIME_EXIT'].map((o) => '<option value="' + o + '"' + (trUi.filterOutcome === o ? ' selected' : '') + '>' + o + '</option>').join('') +
                  '</select>' +
                '</div>' +
                (filteredSignals.length === 0
                  ? '<p>Tidak ada sinyal pada filter terpilih.</p>'
                  : '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Tanggal</th><th>Emiten</th><th>Kategori</th><th class="ac-num">Entry</th><th class="ac-num">TP1</th><th class="ac-num">SL</th><th>Status</th><th class="ac-num">Net %</th></tr></thead><tbody>' +
                      filteredSignals.slice(0, 60).map((s) =>
                        '<tr>' +
                          '<td class="ac-num">' + esc(s.date) + '</td>' +
                          '<td><a href="#chart" data-tr-ticker="' + esc(s.ticker) + '" style="font-weight:700;">' + esc(s.ticker) + '</a></td>' +
                          '<td>' + esc(s.category || '-') + '</td>' +
                          '<td class="ac-num">' + nfInt.format(Math.round(s.entry1 || s.entry || 0)) + '</td>' +
                          '<td class="ac-num">' + (s.tp1 ? nfInt.format(Math.round(s.tp1)) : '-') + '</td>' +
                          '<td class="ac-num">' + (s.sl ? nfInt.format(Math.round(s.sl)) : '-') + '</td>' +
                          '<td><span class="ac-pill ac-pill-info">' + esc(s.outcome) + '</span></td>' +
                          '<td class="ac-num">' + (s.net_gain_pct != null ? Number(s.net_gain_pct).toFixed(2) + '%' : '-') + '</td>' +
                        '</tr>'
                      ).join('') +
                    '</tbody></table></div>') +
              '</section>'
            : trUi.subTab === 'personal'
              ? '<section class="ac-panel" data-testid="tr-personal-pnl">' +
                  '<div class="ac-panel-head"><h2>Performa Nyata Portofolio Pribadi (Terpisah dari Sinyal Resmi)</h2><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="trGoPortfolioBtn">Buka Portfolio Lengkap</button></div>' +
                  '<div class="ac-kpi-grid" style="margin-bottom:12px;">' +
                    '<div class="ac-kpi-card"><div class="ac-kpi-label">Total Ekuitas</div><div class="ac-kpi-num">' + fmtRp(pers.totalEquityIdr) + '</div></div>' +
                    '<div class="ac-kpi-card"><div class="ac-kpi-label">Realized P&amp;L Bersih</div><div class="ac-kpi-num ' + ((pers.realizedPnlIdr || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtRp(pers.realizedPnlIdr) + '</div></div>' +
                    '<div class="ac-kpi-card"><div class="ac-kpi-label">Unrealized P&amp;L</div><div class="ac-kpi-num ' + ((pers.unrealizedPnlIdr || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtRp(pers.unrealizedPnlIdr) + '</div></div>' +
                    '<div class="ac-kpi-card"><div class="ac-kpi-label">Total Dividen</div><div class="ac-kpi-num ac-pos">' + fmtRp(pers.totalDividendsIdr) + '</div><div class="ac-kpi-sub">Total Biaya/Fee: ' + fmtRp(pers.totalFeesPaidIdr) + '</div></div>' +
                  '</div>' +
                  '<p style="font-size:0.84rem; color:var(--ac-ink-2); margin:0;">Catatan: Angka ini hanya mencatat transaksi riil yang Anda masukkan pada modul Portfolio Workstation.</p>' +
                '</section>'
              : '') +
        '</div>' +
      '</div>';

    if (trUi.subTab === 'lab') {
      const labSlot = container.querySelector('#trBodySlot');
      if (labSlot && root.ACStrategyLab?.renderStrategyLab) {
        await root.ACStrategyLab.renderStrategyLab(labSlot, appState, navigate, setTicker);
      }
    }

    container.querySelectorAll('[data-tr-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        trUi.subTab = b.getAttribute('data-tr-tab');
        renderTrackRecord(container, appState, navigate, setTicker);
      });
    });

    container.querySelector('#trOutcomeFilter')?.addEventListener('change', (e) => {
      trUi.filterOutcome = e.target.value;
      renderTrackRecord(container, appState, navigate, setTicker);
    });

    container.querySelector('#trGoPortfolioBtn')?.addEventListener('click', () => {
      if (typeof navigate === 'function') navigate('portfolio');
    });

    container.querySelectorAll('[data-tr-ticker]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const tk = a.getAttribute('data-tr-ticker');
        if (typeof setTicker === 'function') setTicker(tk);
        if (typeof navigate === 'function') navigate('chart', { ticker: tk });
      });
    });
  }

  root.ACTrackRecordMoney = { renderKelolaKeuangan, renderTrackRecord };
})(window);
