/* Auto Cuan Screener Workspace (4R-B: Three-Horizon Curated Screener + 17-Field Custom Screener & User Presets). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID');
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const HORIZONS = [
    { id: 'potensi_besok_1_5h', label: 'Potensi Besok (1-5H)' },
    { id: 'short_swing_3_10h', label: 'Short Swing (3-10H)' },
    { id: 'swing_7_30h', label: 'Swing (7-30H)' }
  ];

  const OP_LABELS = {
    gt: '> lebih dari',
    gte: '>= minimal',
    lt: '< kurang dari',
    lte: '<= maksimal',
    eq: '= sama dengan',
    neq: '!= tidak sama',
    between: 'di antara [a, b]',
    is_null: 'kosong (NULL)',
    not_null: 'terisi (NOT NULL)'
  };

  let hostRef = null;
  let navigateFn = null;
  let appStateRef = null;

  const state = {
    subTab: 'auto-cuan', // 'auto-cuan' | 'custom'
    horizon: 'short_swing_3_10h',
    searchQ: '',
    onlyFca: false,
    onlyBaru: false,
    loadingAuto: false,
    autoData: null,
    autoError: null,
    autoForbiddenFree: false,
    selectedTicker: null,

    // Custom Screener state
    schema: null,
    presets: [],
    selectedPresetId: '',
    presetNameDraft: '',
    presetMsg: '',
    loadingCustom: false,
    customError: null,
    customResult: null,
    sortField: 'value_traded',
    sortDir: 'desc',
    limit: 50,
    useDatasetClock: false,
    allowNegativePer: false,
    ruleGroup: {
      logic: 'AND',
      rules: [
        { field: 'price', op: 'gte', value: 100 },
        { field: 'value_traded', op: 'gte', value: 5000000000 }
      ]
    }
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

  function openInChart(ticker, horizon) {
    if (!ticker) return;
    if (appStateRef) appStateRef.ticker = ticker;
    navigateFn?.('analisis-saham', { ticker, horizon: horizon || '' });
  }

  async function fetchAutoScreener() {
    state.loadingAuto = true;
    state.autoError = null;
    state.autoForbiddenFree = false;
    render();
    try {
      const r = await fetch('/api/workspace/screener?horizon=' + encodeURIComponent(state.horizon));
      const d = await r.json().catch(() => ({}));
      if (r.status === 403 && d.error === 'FORBIDDEN_TIER_PRO_REQUIRED') {
        state.autoForbiddenFree = true;
        state.autoData = null;
      } else if (!r.ok) {
        state.autoError = d.message || d.error || ('HTTP ' + r.status);
      } else {
        state.autoData = d;
        const rows = d.rows || [];
        if (rows.length && (!state.selectedTicker || !rows.some((x) => x.ticker === state.selectedTicker))) {
          state.selectedTicker = rows[0].ticker;
        }
      }
    } catch (err) {
      state.autoError = String((err && err.message) || err);
    }
    state.loadingAuto = false;
    render();
  }

  async function fetchCustomBootstrap() {
    try {
      const [sRes, pRes] = await Promise.all([
        fetch('/api/custom-screener/schema'),
        fetch('/api/custom-screener/presets')
      ]);
      if (sRes.ok) state.schema = await sRes.json();
      if (pRes.ok) {
        const pd = await pRes.json();
        state.presets = pd.presets || [];
      }
    } catch (_) {}
    render();
  }

  async function runCustomScreener() {
    state.loadingCustom = true;
    state.customError = null;
    render();
    try {
      const r = await fetch('/api/custom-screener/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rules: state.ruleGroup,
          sortField: state.sortField,
          sortDir: state.sortDir,
          limit: state.limit,
          useDatasetClock: state.useDatasetClock,
          allowNegativePer: state.allowNegativePer
        })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        state.customError = d.message || d.error || ('HTTP ' + r.status);
        state.customResult = null;
      } else {
        state.customResult = d;
      }
    } catch (err) {
      state.customError = String((err && err.message) || err);
    }
    state.loadingCustom = false;
    render();
  }

  function renderAutoScreener() {
    if (state.loadingAuto && !state.autoData) {
      return '<div class="ac-panel">Memuat hasil Screener Auto Cuan (' + esc(state.horizon) + ')...</div>';
    }
    if (state.autoForbiddenFree) {
      return (
        '<div class="ac-panel" data-testid="screener-pro-gate">' +
          '<div class="ac-panel-head"><h2>Screener 3-Horizon Khusus Paket PRO / VIP</h2><span class="ac-pill ac-pill-warn">FREE TIER</span></div>' +
          '<p style="color:var(--ac-ink-2);">Screener resmi Auto Cuan (Potensi Besok, Short Swing, Swing 8 Pilar &amp; Entry/SL/TP) terbuka untuk akun PRO, VIP, atau Admin. Akun Free tetap dapat menggunakan Filter Mandiri di bawah pada kolom dasar BEI.</p>' +
          '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="scrSwitchToCustomBtn">Gunakan Filter Mandiri (Mode Free)</button>' +
        '</div>'
      );
    }
    if (state.autoError) {
      return '<div class="ac-panel"><h2>Gagal Memuat Screener</h2><p>' + esc(state.autoError) + '</p><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="scrRetryBtn">Coba Lagi</button></div>';
    }

    const d = state.autoData || {};
    const allRows = d.rows || [];
    const q = state.searchQ.trim().toUpperCase();
    const filtered = allRows.filter((r) => {
      if (q && !r.ticker.includes(q) && !String(r.companyName || '').toUpperCase().includes(q)) return false;
      if (state.onlyFca && !r.isFca) return false;
      if (state.onlyBaru && r.signalAgeStatus !== 'BARU') return false;
      return true;
    });
    const sel = filtered.find((r) => r.ticker === state.selectedTicker) || filtered[0] || null;

    return (
      '<div class="ac-grid-toolbar">' +
        '<div class="ac-seg-group" role="group" aria-label="Pilih Horizon Screener">' +
          HORIZONS.map((h) => '<button type="button" class="ac-seg-btn" data-scr-horizon="' + h.id + '" aria-pressed="' + (state.horizon === h.id) + '">' + esc(h.label) + ' (' + nfInt.format((d.counts && d.counts[h.id]) || 0) + ')</button>').join('') +
        '</div>' +
        '<div class="ac-grid-controls">' +
          '<input type="search" class="ac-input" id="scrSearchInp" value="' + esc(state.searchQ) + '" placeholder="Filter emiten..." aria-label="Filter kode atau nama emiten" style="min-width:170px;">' +
          '<label style="display:inline-flex;align-items:center;gap:5px;font-size:0.8rem;"><input type="checkbox" id="scrOnlyBaruChk" ' + (state.onlyBaru ? 'checked' : '') + '>Hanya BARU</label>' +
          '<label style="display:inline-flex;align-items:center;gap:5px;font-size:0.8rem;"><input type="checkbox" id="scrOnlyFcaChk" ' + (state.onlyFca ? 'checked' : '') + '>Hanya FCA</label>' +
        '</div>' +
      '</div>' +
      '<div class="ac-disclosure-bar">' +
        '<strong>Tanggal Snapshot:</strong> ' + esc(d.asOfDate || '-') + ' · <strong>Cakupan:</strong> All-Price (&gt;= Rp 1) · ' + esc(d.allPriceContract || '') +
      '</div>' +

      '<div class="ac-split-main-drawer">' +
        '<div>' +
          '<div class="ac-table-wrap ac-desktop-only-grid has-mob-cards" tabindex="0" role="region" aria-label="Daftar Hasil Screener Auto Cuan">' +
            '<table class="ac-data-grid">' +
              '<thead><tr><th class="ac-sticky-col">Emiten</th><th>Tag</th><th>Skor</th><th class="ac-num">Harga</th><th class="ac-num">Entry</th><th class="ac-num">SL / TP1</th><th class="ac-num">R:R</th><th>Status</th></tr></thead>' +
              '<tbody>' +
                (filtered.length
                  ? filtered.map((r) =>
                      '<tr data-scr-pick="' + esc(r.ticker) + '" aria-selected="' + (sel && sel.ticker === r.ticker) + '">' +
                        '<td class="ac-sticky-col"><strong>' + esc(r.ticker) + '</strong>' + (r.isFca ? ' <span class="ac-pill ac-pill-warn">FCA</span>' : '') + '<div style="font-size:0.72rem;color:var(--ac-ink-3);">' + esc(String(r.companyName || '').slice(0, 20)) + '</div></td>' +
                        '<td><span class="ac-pill ' + (r.signalAgeStatus === 'BARU' ? 'ac-pill-ok' : 'ac-pill-neutral') + '">' + esc(r.signalAgeStatus) + '</span></td>' +
                        '<td class="ac-num"><strong>' + (r.score != null ? nfInt.format(Math.round(r.score)) : '-') + '</strong></td>' +
                        '<td class="ac-num">' + fmtRp(r.lastPrice) + '</td>' +
                        '<td class="ac-num">' + fmtRp(r.entry_low) + ' - ' + fmtRp(r.entry_high) + '</td>' +
                        '<td class="ac-num"><span class="ac-neg">' + fmtRp(r.sl) + '</span> / <span class="ac-pos">' + fmtRp(r.tp1) + '</span></td>' +
                        '<td class="ac-num">' + (r.rr != null ? '1:' + nfDec.format(r.rr) : '-') + '</td>' +
                        '<td><span class="ac-pill ' + (r.canonicalPlan?.actionable ? 'ac-pill-ok' : 'ac-pill-warn') + '">' + esc(r.canonicalPlan?.actionabilityState || r.readiness) + '</span></td>' +
                      '</tr>'
                    ).join('')
                  : '<tr><td colspan="8">Tidak ada kandidat yang cocok dengan filter saat ini.</td></tr>') +
              '</tbody>' +
            '</table>' +
          '</div>' +

          '<div class="ac-mob-cards is-enabled">' +
            filtered.map((r) =>
              '<div class="ac-mob-card" data-scr-pick="' + esc(r.ticker) + '">' +
                '<div class="ac-mob-card-top"><div><strong>' + esc(r.ticker) + '</strong> <span class="ac-pill ac-pill-neutral">' + esc(r.signalAgeStatus) + '</span></div><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" data-scr-chart="' + esc(r.ticker) + '">Chart</button></div>' +
                '<div class="ac-mob-card-kv">' +
                  '<div><div style="font-size:0.7rem;color:var(--ac-ink-3);">Harga</div><strong>' + fmtRp(r.lastPrice) + '</strong></div>' +
                  '<div><div style="font-size:0.7rem;color:var(--ac-ink-3);">SL / TP1</div><strong>' + fmtRp(r.sl) + ' / ' + fmtRp(r.tp1) + '</strong></div>' +
                  '<div><div style="font-size:0.7rem;color:var(--ac-ink-3);">R:R</div><strong>' + (r.rr != null ? '1:' + nfDec.format(r.rr) : '-') + '</strong></div>' +
                '</div>' +
              '</div>'
            ).join('') +
          '</div>' +
        '</div>' +

        '<aside class="ac-inspector-panel" aria-label="Detail Kandidat Screener">' +
          (sel
            ? '<div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">' +
                  '<div><h2 style="margin:0;">' + esc(sel.ticker) + '</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">' + esc(sel.companyName) + ' · ' + esc(sel.sector || '-') + '</div></div>' +
                  '<span class="ac-pill ' + (sel.canonicalPlan?.actionable ? 'ac-pill-ok' : 'ac-pill-warn') + '">' + esc(sel.canonicalPlan?.actionabilityState || sel.readiness) + '</span>' +
                '</div>' +
                '<div class="ac-cw-plan-grid" style="margin-bottom:10px;">' +
                  '<div>Area Entry</div><div><strong>' + fmtRp(sel.entry_low) + ' - ' + fmtRp(sel.entry_high) + '</strong></div>' +
                  '<div>Stop Loss</div><div class="ac-neg"><strong>' + fmtRp(sel.sl) + '</strong></div>' +
                  '<div>Target 1 (TP1)</div><div class="ac-pos"><strong>' + fmtRp(sel.tp1) + '</strong></div>' +
                  '<div>Target 2 (TP2)</div><div class="ac-pos"><strong>' + fmtRp(sel.tp2) + '</strong></div>' +
                  '<div>Risk / Reward</div><div><strong>' + (sel.rr != null ? '1:' + nfDec.format(sel.rr) : '-') + '</strong></div>' +
                  '<div>Candle DB Terakhir</div><div><strong>' + (sel.latestCandleClose != null ? fmtRp(sel.latestCandleClose) + ' (' + esc(sel.latestCandleDate || '-') + ')' : '-') + '</strong></div>' +
                '</div>' +
                '<div style="border-top:1px solid var(--ac-border-hairline);padding-top:8px;margin-bottom:10px;">' +
                  '<div style="font-size:0.75rem;font-weight:700;margin-bottom:6px;">8 Pilar Evaluasi</div>' +
                  '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:0.74rem;" data-testid="screener-pillars-grid">' +
                    ((Array.isArray(sel.pillarsDetailed) && sel.pillarsDetailed.length)
                      ? sel.pillarsDetailed.map((p) =>
                          '<div style="display:flex;flex-direction:column;gap:2px;background:var(--ac-bg);padding:6px 8px;border-radius:4px;" title="' + esc(p.summary || p.name || '') + '">' +
                            '<div style="display:flex;justify-content:space-between;gap:6px;"><span>' + esc(p.shortName || p.name || '-') + '</span><strong>' + esc(p.valueText != null ? p.valueText : '-') + '</strong></div>' +
                            (p.summary ? '<div style="font-size:0.68rem;color:var(--ac-ink-3);">' + esc(p.summary) + '</div>' : '') +
                          '</div>'
                        ).join('')
                      : (d.pillars || []).map((pName, idx) => {
                          const rawVal = sel.pillars && typeof sel.pillars === 'object' ? Object.values(sel.pillars)[idx] : null;
                          const safeVal = (rawVal == null) ? '-' : (typeof rawVal === 'object' ? (rawVal.score != null ? (String(rawVal.score) + '/100') : (rawVal.signal || rawVal.pct || '-')) : String(rawVal));
                          return '<div style="display:flex;justify-content:space-between;background:var(--ac-bg);padding:4px 6px;border-radius:4px;"><span>' + esc(String(pName).split(' ')[0]) + '</span><strong>' + esc(safeVal) + '</strong></div>';
                        }).join('')) +
                  '</div>' +
                '</div>' +
                '<p style="font-size:0.74rem;color:var(--ac-ink-3);margin:0 0 10px;">' + esc(sel.canonicalPlan?.disclaimer || '') + '</p>' +
                '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" style="width:100%;" data-scr-chart="' + esc(sel.ticker) + '">Buka Analisis &amp; Chart ' + esc(sel.ticker) + '</button>' +
              '</div>'
            : '<div style="color:var(--ac-ink-3);">Pilih satu baris emiten untuk melihat inspektor 8 Pilar dan Rencana Trading.</div>') +
        '</aside>' +
      '</div>'
    );
  }

  function renderRuleRowHtml(rule, idx, parentPath, fields) {
    if (Array.isArray(rule.rules)) {
      return (
        '<div class="ac-rule-card" style="border-left:3px solid var(--ac-brand); margin-left:12px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
            '<strong>Grup Bersarang (' + esc(rule.logic) + ')</strong>' +
            '<div style="display:flex;gap:6px;">' +
              '<select class="ac-select" data-sub-logic="' + idx + '" aria-label="Logika grup bersarang"><option value="OR"' + (rule.logic === 'OR' ? ' selected' : '') + '>OR</option><option value="AND"' + (rule.logic === 'AND' ? ' selected' : '') + '>AND</option></select>' +
              '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-add-subrule="' + idx + '">+ Aturan</button>' +
              '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-del-rule="' + idx + '">Hapus Grup</button>' +
            '</div>' +
          '</div>' +
          rule.rules.map((sr, sIdx) => renderRuleRowHtml(sr, sIdx, String(idx), fields)).join('') +
        '</div>'
      );
    }
    const key = parentPath !== null ? (parentPath + '.' + idx) : String(idx);
    const meta = fields.find((f) => f.id === rule.field) || fields[0] || { id: rule.field, label: rule.field, kind: 'number', accessible: true };
    const noVal = rule.op === 'is_null' || rule.op === 'not_null';
    const isBetween = rule.op === 'between';
    const valStr = isBetween && Array.isArray(rule.value) ? (rule.value[0] + ', ' + rule.value[1]) : (rule.value != null ? String(rule.value) : '');
    const opsForKind = meta.kind === 'enum' ? ['eq', 'neq', 'is_null', 'not_null'] : Object.keys(OP_LABELS);

    return (
      '<div class="ac-rule-row" data-rule-key="' + key + '">' +
        '<select class="ac-select" data-r-field="' + key + '" aria-label="Pilih kolom screener">' +
          fields.map((f) => '<option value="' + esc(f.id) + '"' + (f.id === rule.field ? ' selected' : '') + (!f.accessible ? ' disabled' : '') + '>' + esc(f.label) + (f.accessible ? '' : ' (PRO+)') + '</option>').join('') +
        '</select>' +
        '<select class="ac-select" data-r-op="' + key + '" aria-label="Pilih operator">' +
          opsForKind.map((opId) => '<option value="' + opId + '"' + (opId === rule.op ? ' selected' : '') + '>' + esc(OP_LABELS[opId] || opId) + '</option>').join('') +
        '</select>' +
        (noVal
          ? '<span style="font-size:0.78rem;color:var(--ac-ink-3);">Tanpa nilai pembanding</span>'
          : (meta.kind === 'enum'
              ? '<select class="ac-select" data-r-val="' + key + '" aria-label="Pilih status papan"><option value="HSC"' + (valStr === 'HSC' ? ' selected' : '') + '>HSC</option><option value="NON_HSC"' + (valStr === 'NON_HSC' ? ' selected' : '') + '>NON_HSC</option><option value="UNKNOWN"' + (valStr === 'UNKNOWN' ? ' selected' : '') + '>UNKNOWN</option></select>'
              : '<input class="ac-input" type="text" data-r-val="' + key + '" value="' + esc(valStr) + '" placeholder="' + (isBetween ? 'min, maks' : 'angka...') + '" aria-label="Nilai aturan">'
            )
        ) +
        '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-del-rule="' + key + '" aria-label="Hapus aturan">×</button>' +
      '</div>'
    );
  }

  function renderCustomScreener() {
    const sc = state.schema || { fields: [], role: 'FREE', totalUniverse: 0, datasetMaxDate: null };
    const fields = sc.fields || [];
    const res = state.customResult;
    const rows = res ? (res.matched || []) : [];

    return (
      '<div class="ac-preset-bar">' +
        '<label style="font-size:0.8rem;font-weight:700;display:inline-flex;align-items:center;gap:6px;">Preset Saya (' + nfInt.format(state.presets.length) + '): ' +
          '<select class="ac-select" id="csPresetSelect" aria-label="Pilih preset filter tersimpan">' +
            '<option value="">-- Pilih Preset Tersimpan --</option>' +
            state.presets.map((p) => '<option value="' + esc(p.id) + '"' + (state.selectedPresetId === p.id ? ' selected' : '') + '>' + esc(p.name) + (p.schemaWarning ? ' [PRO+]' : '') + '</option>').join('') +
          '</select>' +
        '</label>' +
        '<input type="text" class="ac-input" id="csPresetNameInp" value="' + esc(state.presetNameDraft) + '" placeholder="Nama preset baru / ubah..." aria-label="Nama preset filter" style="min-width:170px;width:auto;">' +
        '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="csSavePresetBtn">Simpan Preset Baru</button>' +
        (state.selectedPresetId ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="csUpdatePresetBtn">Perbarui</button>' : '') +
        (state.selectedPresetId ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="csDeletePresetBtn">Hapus Preset</button>' : '') +
        (state.presetMsg ? '<span class="ac-pill ac-pill-info" data-testid="cs-preset-msg">' + esc(state.presetMsg) + '</span>' : '') +
      '</div>' +

      '<div class="ac-rule-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<label for="csMainLogicSel" style="font-weight:700;font-size:0.82rem;">Logika Utama:</label>' +
            '<select class="ac-select" id="csMainLogicSel" aria-label="Logika utama penyaringan"><option value="AND"' + (state.ruleGroup.logic === 'AND' ? ' selected' : '') + '>AND (Semua Wajib Cocok)</option><option value="OR"' + (state.ruleGroup.logic === 'OR' ? ' selected' : '') + '>OR (Salah Satu Cocok)</option></select>' +
            '<span class="ac-pill ac-pill-neutral">Logika 3 Nilai: TRUE / FALSE / UNKNOWN</span>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="csAddRuleBtn">+ Tambah Aturan</button>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="csAddOrGroupBtn">+ Grup OR Bersarang</button>' +
            '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="csRunBtn">' + (state.loadingCustom ? 'Menyaring...' : 'Jalankan Filter') + '</button>' +
          '</div>' +
        '</div>' +
        state.ruleGroup.rules.map((r, i) => renderRuleRowHtml(r, i, null, fields)).join('') +
        '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid var(--ac-border-hairline);font-size:0.8rem;">' +
          '<label style="display:inline-flex;align-items:center;gap:6px;">Urutkan: <select class="ac-select" id="csSortFieldSel" aria-label="Urutkan berdasarkan kolom">' +
            fields.filter((f) => f.accessible).map((f) => '<option value="' + esc(f.id) + '"' + (f.id === state.sortField ? ' selected' : '') + '>' + esc(f.label) + '</option>').join('') +
          '</select></label>' +
          '<select class="ac-select" id="csSortDirSel" aria-label="Urutan sortir"><option value="desc"' + (state.sortDir === 'desc' ? ' selected' : '') + '>Terbesar ke Kecil</option><option value="asc"' + (state.sortDir === 'asc' ? ' selected' : '') + '>Terkecil ke Besar</option></select>' +
          '<label style="display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" id="csAllowNegPerChk" ' + (state.allowNegativePer ? 'checked' : '') + '>Izinkan PER &lt;= 0</label>' +
          '<label style="display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" id="csUseDatasetClockChk" ' + (state.useDatasetClock ? 'checked' : '') + '>Gunakan basis tanggal dataset lokal (' + esc(sc.datasetMaxDate || '-') + ')</label>' +
        '</div>' +
      '</div>' +

      (state.customError ? '<div class="ac-disclosure-bar" style="background:var(--ac-warn-soft);color:var(--ac-warn);">' + esc(state.customError) + '</div>' : '') +

      (res
        ? '<div class="ac-disclosure-bar" data-testid="cs-coverage-bar">' +
            '<strong>Cakupan 963 Universe:</strong> ' + nfInt.format(res.matched_count) + ' cocok (ditampilkan ' + nfInt.format(res.returned_count) + '), ' +
            nfInt.format(res.excluded_stale) + ' kedaluwarsa (&gt; 14 hari), ' +
            nfInt.format(res.excluded_unknown) + ' UNKNOWN (null), ' +
            nfInt.format(res.negative_per_excluded || 0) + ' PER negatif dikecualikan scoped. ' +
            (res.staleDisclosure ? '<br>' + esc(res.staleDisclosure) + ' ' : '') +
            (!state.useDatasetClock && res.excluded_stale > 0
              ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="csAuditDatasetClockBtn" style="margin-left:6px;">Uji Mode Arsip (' + esc(res.datasetMaxDate || 'Dataset') + ')</button>'
              : '') +
          '</div>' +
          '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Hasil Filter Mandiri BEI">' +
            '<table class="ac-data-grid">' +
              '<thead><tr><th class="ac-sticky-col">Emiten</th><th>Tanggal</th><th class="ac-num">Harga</th><th class="ac-num">Chg %</th><th class="ac-num">Nilai Transaksi</th><th class="ac-num">Free Float</th><th class="ac-num">RSI(14)</th><th class="ac-num">PER / PBV</th><th>Aksi</th></tr></thead>' +
              '<tbody>' +
                (rows.length
                  ? rows.map((row) => {
                      const v = row.values || {};
                      return (
                        '<tr>' +
                          '<td class="ac-sticky-col"><strong>' + esc(row.ticker) + '</strong><div style="font-size:0.72rem;color:var(--ac-ink-3);">' + esc(String(row.name || '').slice(0, 20)) + '</div></td>' +
                          '<td>' + esc(row.asOf || '-') + '</td>' +
                          '<td class="ac-num">' + fmtRp(v.price) + '</td>' +
                          '<td class="ac-num ' + ((v.change_pct || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + (v.change_pct != null ? nfDec.format(v.change_pct) + '%' : '-') + '</td>' +
                          '<td class="ac-num">' + (v.value_traded != null ? ('Rp ' + nfInt.format(Math.round(v.value_traded / 1e9)) + ' M') : '-') + '</td>' +
                          '<td class="ac-num">' + (v.free_float_pct != null ? nfDec.format(v.free_float_pct) + '%' : '-') + '</td>' +
                          '<td class="ac-num">' + (v.rsi14 != null ? nfDec.format(v.rsi14) : '-') + '</td>' +
                          '<td class="ac-num">' + (v.per != null ? nfDec.format(v.per) : '-') + ' / ' + (v.pbv != null ? nfDec.format(v.pbv) : '-') + '</td>' +
                          '<td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-scr-chart="' + esc(row.ticker) + '">Chart</button></td>' +
                        '</tr>'
                      );
                    }).join('')
                  : '<tr><td colspan="9">Tidak ada emiten yang memenuhi seluruh aturan filter.</td></tr>') +
              '</tbody>' +
            '</table>' +
          '</div>'
        : '<div class="ac-panel" style="color:var(--ac-ink-2);">Atur kriteria di atas lalu klik <strong>Jalankan Filter</strong> untuk menyaring semesta emiten BEI secara menyeluruh tanpa pemotongan tersembunyi.</div>')
    );
  }

  function locateRuleByKey(key) {
    const parts = String(key).split('.').map(Number);
    if (parts.length === 1) return { arr: state.ruleGroup.rules, idx: parts[0] };
    const sub = state.ruleGroup.rules[parts[0]];
    if (!sub || !Array.isArray(sub.rules)) return null;
    return { arr: sub.rules, idx: parts[1] };
  }

  function render() {
    if (!hostRef) return;
    hostRef.innerHTML =
      '<div class="ac-editorial-head">' +
        '<div>' +
          '<h1>Screener Saham BEI</h1>' +
          '<p class="ac-editorial-sub">Screener 3-Horizon Resmi dengan 8 Pilar Penilaian serta Filter Mandiri 17 Kolom Terverifikasi.</p>' +
        '</div>' +
        '<div class="ac-seg-group" role="group" aria-label="Pilih Mode Screener">' +
          '<button type="button" class="ac-seg-btn" id="scrTabAutoBtn" aria-pressed="' + (state.subTab === 'auto-cuan') + '">Screener Auto Cuan</button>' +
          '<button type="button" class="ac-seg-btn" id="scrTabCustomBtn" aria-pressed="' + (state.subTab === 'custom') + '">Filter Mandiri &amp; Preset</button>' +
        '</div>' +
      '</div>' +
      (state.subTab === 'auto-cuan' ? renderAutoScreener() : renderCustomScreener());

    hostRef.querySelector('#scrTabAutoBtn')?.addEventListener('click', () => {
      state.subTab = 'auto-cuan';
      fetchAutoScreener();
    });
    hostRef.querySelector('#scrTabCustomBtn')?.addEventListener('click', async () => {
      state.subTab = 'custom';
      await fetchCustomBootstrap();
    });
    hostRef.querySelector('#scrSwitchToCustomBtn')?.addEventListener('click', async () => {
      state.subTab = 'custom';
      await fetchCustomBootstrap();
    });
    hostRef.querySelector('#scrRetryBtn')?.addEventListener('click', fetchAutoScreener);

    hostRef.querySelectorAll('[data-scr-horizon]').forEach((b) => {
      b.addEventListener('click', () => {
        state.horizon = b.getAttribute('data-scr-horizon');
        fetchAutoScreener();
      });
    });
    hostRef.querySelector('#scrSearchInp')?.addEventListener('input', (e) => {
      state.searchQ = e.target.value;
      render();
      const inp = hostRef.querySelector('#scrSearchInp');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    hostRef.querySelector('#scrOnlyBaruChk')?.addEventListener('change', (e) => { state.onlyBaru = e.target.checked; render(); });
    hostRef.querySelector('#scrOnlyFcaChk')?.addEventListener('change', (e) => { state.onlyFca = e.target.checked; render(); });
    hostRef.querySelectorAll('[data-scr-pick]').forEach((tr) => {
      tr.addEventListener('click', () => {
        state.selectedTicker = tr.getAttribute('data-scr-pick');
        render();
      });
    });
    hostRef.querySelectorAll('[data-scr-chart]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        openInChart(b.getAttribute('data-scr-chart'), state.subTab === 'auto-cuan' ? state.horizon : '');
      });
    });

    // Custom Screener Handlers
    hostRef.querySelector('#csMainLogicSel')?.addEventListener('change', (e) => { state.ruleGroup.logic = e.target.value; render(); });
    hostRef.querySelector('#csSortFieldSel')?.addEventListener('change', (e) => { state.sortField = e.target.value; });
    hostRef.querySelector('#csSortDirSel')?.addEventListener('change', (e) => { state.sortDir = e.target.value; });
    hostRef.querySelector('#csAllowNegPerChk')?.addEventListener('change', (e) => { state.allowNegativePer = e.target.checked; });
    hostRef.querySelector('#csUseDatasetClockChk')?.addEventListener('change', (e) => { state.useDatasetClock = e.target.checked; });
    hostRef.querySelector('#csAuditDatasetClockBtn')?.addEventListener('click', () => {
      state.useDatasetClock = true;
      runCustomScreener();
    });

    hostRef.querySelector('#csAddRuleBtn')?.addEventListener('click', () => {
      state.ruleGroup.rules.push({ field: 'price', op: 'gte', value: 100 });
      render();
    });
    hostRef.querySelector('#csAddOrGroupBtn')?.addEventListener('click', () => {
      state.ruleGroup.rules.push({ logic: 'OR', rules: [{ field: 'price', op: 'gte', value: 500 }] });
      render();
    });
    hostRef.querySelector('#csRunBtn')?.addEventListener('click', runCustomScreener);

    hostRef.querySelectorAll('[data-sub-logic]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const g = state.ruleGroup.rules[Number(sel.getAttribute('data-sub-logic'))];
        if (g) { g.logic = sel.value; render(); }
      });
    });
    hostRef.querySelectorAll('[data-add-subrule]').forEach((b) => {
      b.addEventListener('click', () => {
        const g = state.ruleGroup.rules[Number(b.getAttribute('data-add-subrule'))];
        if (g && Array.isArray(g.rules)) { g.rules.push({ field: 'change_pct', op: 'gt', value: 0 }); render(); }
      });
    });
    hostRef.querySelectorAll('[data-del-rule]').forEach((b) => {
      b.addEventListener('click', () => {
        const loc = locateRuleByKey(b.getAttribute('data-del-rule'));
        if (loc && loc.idx >= 0) { loc.arr.splice(loc.idx, 1); render(); }
      });
    });
    hostRef.querySelectorAll('[data-r-field]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const loc = locateRuleByKey(sel.getAttribute('data-r-field'));
        const meta = (state.schema?.fields || []).find((f) => f.id === sel.value);
        if (loc && loc.arr[loc.idx]) {
          loc.arr[loc.idx].field = sel.value;
          if (meta && meta.kind === 'enum') {
            loc.arr[loc.idx].op = 'eq';
            loc.arr[loc.idx].value = 'NON_HSC';
          }
          render();
        }
      });
    });
    hostRef.querySelectorAll('[data-r-op]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const loc = locateRuleByKey(sel.getAttribute('data-r-op'));
        if (loc && loc.arr[loc.idx]) {
          loc.arr[loc.idx].op = sel.value;
          if (sel.value === 'between') loc.arr[loc.idx].value = [50, 5000];
          render();
        }
      });
    });
    hostRef.querySelectorAll('[data-r-val]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const loc = locateRuleByKey(inp.getAttribute('data-r-val'));
        if (!loc || !loc.arr[loc.idx]) return;
        const rule = loc.arr[loc.idx];
        if (rule.op === 'between') {
          const parts = inp.value.split(',').map((s) => Number(s.trim()));
          if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
            rule.value = [parts[0], parts[1]];
          }
        } else {
          const meta = (state.schema?.fields || []).find((f) => f.id === rule.field);
          rule.value = meta && meta.kind === 'enum' ? inp.value : Number(inp.value);
        }
      });
    });

    // Presets CRUD Handlers
    hostRef.querySelector('#csPresetSelect')?.addEventListener('change', (e) => {
      state.selectedPresetId = e.target.value;
      const p = state.presets.find((x) => x.id === state.selectedPresetId);
      if (p) {
        state.ruleGroup = JSON.parse(JSON.stringify(p.rules || { logic: 'AND', rules: [] }));
        state.sortField = p.sortField || 'value_traded';
        state.sortDir = p.sortDir || 'desc';
        state.presetNameDraft = p.name;
        state.presetMsg = 'Preset dimuat: ' + p.name;
      }
      render();
    });
    hostRef.querySelector('#csPresetNameInp')?.addEventListener('input', (e) => { state.presetNameDraft = e.target.value; });
    hostRef.querySelector('#csSavePresetBtn')?.addEventListener('click', async () => {
      const r = await fetch('/api/custom-screener/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: state.presetNameDraft.trim() || ('Filter BEI ' + new Date().toLocaleDateString('id-ID')),
          rules: state.ruleGroup,
          sortField: state.sortField,
          sortDir: state.sortDir
        })
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.preset) {
        state.selectedPresetId = d.preset.id;
        state.presetMsg = 'Tersimpan (' + (d.storage_scope || 'lokal') + ').';
        await fetchCustomBootstrap();
      } else {
        state.presetMsg = d.error || 'Gagal menyimpan preset.';
        render();
      }
    });
    hostRef.querySelector('#csUpdatePresetBtn')?.addEventListener('click', async () => {
      if (!state.selectedPresetId) return;
      const r = await fetch('/api/custom-screener/presets/' + encodeURIComponent(state.selectedPresetId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: state.presetNameDraft.trim() || undefined,
          rules: state.ruleGroup,
          sortField: state.sortField,
          sortDir: state.sortDir
        })
      });
      const d = await r.json().catch(() => ({}));
      state.presetMsg = r.ok ? 'Preset diperbarui.' : (d.error || 'Gagal update preset.');
      await fetchCustomBootstrap();
    });
    hostRef.querySelector('#csDeletePresetBtn')?.addEventListener('click', async () => {
      if (!state.selectedPresetId) return;
      const r = await fetch('/api/custom-screener/presets/' + encodeURIComponent(state.selectedPresetId), { method: 'DELETE' });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        state.selectedPresetId = '';
        state.presetNameDraft = '';
        state.presetMsg = 'Preset berhasil dihapus.';
        await fetchCustomBootstrap();
      } else {
        state.presetMsg = d.error || 'Gagal menghapus preset.';
        render();
      }
    });
  }

  root.ACScreenerWorkspace = {
    mount: function (el, appState, navigate, opts) {
      hostRef = el;
      appStateRef = appState;
      navigateFn = navigate;
      if (opts && opts.tab === 'custom') {
        state.subTab = 'custom';
        return fetchCustomBootstrap();
      }
      state.subTab = 'auto-cuan';
      return fetchAutoScreener();
    },
    unmount: function () {
      hostRef = null;
    }
  };
})(window);
