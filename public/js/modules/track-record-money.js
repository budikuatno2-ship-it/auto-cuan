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

    const res = await fetch('/api/workspace/money-management');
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
                '<div class="ac-panel-head"><h2>Baris Formula Aman &amp; Tujuan</h2><span class="ac-pill ac-pill-info">Whitelist SUM/AVG/MIN/MAX</span></div>' +
                (isMob
                  ? '<div style="display:flex; flex-direction:column; gap:8px;" data-testid="mm-mobile-cards">' +
                      rowsList.map((r, i) =>
                        '<div class="ac-mob-card" style="display:block;">' +
                          '<div style="font-size:0.75rem; color:var(--ac-ink-3);">Baris D' + (i + 1) + '</div>' +
                          '<input class="ac-input" data-mm-row-label="' + i + '" value="' + esc(r.label) + '" aria-label="Nama baris ' + (i + 1) + '" style="margin:4px 0;">' +
                          '<input class="ac-input ac-num" data-mm-row-raw="' + i + '" value="' + esc(r.rawValue) + '" aria-label="Rumus atau nilai baris ' + (i + 1) + '" style="font-family:var(--ac-font-mono); margin-bottom:6px;">' +
                          '<div class="ac-kpi-num">' + fmtRp(r.evaluated) + '</div>' +
                        '</div>'
                      ).join('') +
                    '</div>'
                  : '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact" data-testid="mm-formula-table"><thead><tr><th>Baris</th><th>Formula / Input</th><th class="ac-num">Hasil Evaluasi</th></tr></thead><tbody>' +
                      rowsList.map((r, i) =>
                        '<tr>' +
                          '<td>D' + (i + 1) + ' · <input class="ac-input" data-mm-row-label="' + i + '" value="' + esc(r.label) + '" aria-label="Nama baris D' + (i + 1) + '" style="width:150px; padding:4px 8px; min-height:32px;"></td>' +
                          '<td><input class="ac-input" data-mm-row-raw="' + i + '" value="' + esc(r.rawValue) + '" aria-label="Nilai atau formula baris D' + (i + 1) + '" style="width:150px; padding:4px 8px; min-height:32px; font-family:var(--ac-font-mono);"></td>' +
                          '<td class="ac-num"><strong>' + fmtRp(r.evaluated) + '</strong></td>' +
                        '</tr>'
                      ).join('') +
                    '</tbody></table></div>') +
                '<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">' +
                  '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="mmAddRowBtn">Tambah Baris</button>' +
                  '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="mmSaveFormulaBtn">Simpan &amp; Hitung Formula</button>' +
                '</div>' +
                '<div style="margin-top:12px; padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm); font-size:0.84rem;">Target Dana: <strong>' + esc(rec.financialGoalLabel || '—') + '</strong> (' + fmtRp(rec.financialGoalTargetIdr) + ')</div>' +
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

  root.ACTrackRecordMoney = { renderKelolaKeuangan };
})(window);
