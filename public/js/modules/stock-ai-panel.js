/* Auto Cuan Panel Analisis Saham: Lembar Fakta + Fibonacci, Rincian 4 Pilar, Analisis AI & BYOK Multi-Provider. */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID');
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  let hostRef = null;
  let ctxAbort = null;
  let aiAbort = null;
  let byokDefaults = {};

  const state = {
    ticker: 'BBCA',
    tf: '1D',
    mode: 'swing',
    activeTab: 'facts', // 'facts' | 'pillars' | 'ai'
    collapsed: false,
    replayLocked: false,
    replayCutoffDate: '',
    loadingCtx: false,
    context: null,
    ctxError: null,
    aiLoading: false,
    aiResult: null,
    aiError: null,
    aiQuestion: '',
    byokOpen: false,
    byokStatusMsg: '',
    modelsCatalog: [],
    byok: null,
    byokDraft: {
      provider: 'gemini',
      providerMode: 'official',
      baseUrl: '',
      modelId: '',
      manualModelId: '',
      apiKey: ''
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

  async function refreshContext(ticker, tf, mode) {
    state.ticker = ticker || state.ticker || 'BBCA';
    state.tf = tf || state.tf || '1D';
    state.mode = mode || state.mode || 'swing';
    if (ctxAbort) { try { ctxAbort.abort(); } catch (_) {} }
    ctxAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
    state.loadingCtx = true;
    state.ctxError = null;
    render();
    try {
      const r = await fetch(
        '/api/workspace/stock-ai/context?ticker=' + encodeURIComponent(state.ticker) +
        '&tf=' + encodeURIComponent(state.tf) +
        '&mode=' + encodeURIComponent(state.mode),
        ctxAbort ? { signal: ctxAbort.signal } : undefined
      );
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        state.ctxError = d.message || d.error || ('HTTP ' + r.status);
        state.context = null;
      } else {
        state.context = d;
        byokDefaults = d.byokDefaults || byokDefaults;
        state.byok = d.byok || null;
        if (state.byok) {
          state.byokDraft.provider = state.byok.provider || 'gemini';
          state.byokDraft.providerMode = state.byok.providerMode || 'official';
          state.byokDraft.baseUrl = state.byok.baseUrl || byokDefaults[state.byokDraft.provider] || '';
          state.byokDraft.modelId = state.byok.modelId || '';
          state.byokDraft.manualModelId = state.byok.manualModelId || '';
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      state.ctxError = String((err && err.message) || err);
    }
    state.loadingCtx = false;
    render();
  }

  async function runAnalysis(question, modeOverride) {
    if (state.replayLocked) return;
    if (aiAbort) { try { aiAbort.abort(); } catch (_) {} }
    aiAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
    state.aiLoading = true;
    state.aiError = null;
    state.activeTab = 'ai';
    state.collapsed = false;
    render();

    try {
      const r = await fetch('/api/workspace/stock-ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: aiAbort ? aiAbort.signal : undefined,
        body: JSON.stringify({
          ticker: state.ticker,
          question: question || state.aiQuestion || '',
          mode: modeOverride || undefined
        })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        state.aiError = d.error || d.message || ('Gagal analisis AI (HTTP ' + r.status + ')');
        state.aiResult = null;
      } else {
        state.aiResult = d;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      state.aiError = String((err && err.message) || err);
    }
    state.aiLoading = false;
    render();
  }

  function renderFactsTab() {
    const ctx = state.context;
    const mx = ctx && ctx.matrix;
    const cs = ctx && ctx.candleSource;
    const cacheBanner = (cs && cs.availabilityStatus === 'CACHED_HISTORICAL')
      ? '<div class="ac-disclosure-bar" data-testid="ai-cached-historical-banner"><strong>Arsip Cache Historis (' + esc(ctx.tf || state.tf) + '):</strong> Feed intraday live tidak aktif; menampilkan cache historis ' + esc(cs.lastBarTime || '-') + ' tanpa simulasi bar baru.</div>'
      : '';
    if (!mx) {
      if (ctx && ctx.matrixFallbackReason) {
        return cacheBanner + '<div class="ac-disclosure-bar" data-testid="ai-intraday-unavailable-banner"><strong>Matriks Intraday ' + esc(ctx.tf || state.tf) + ' Tidak Tersedia:</strong> ' + esc(ctx.matrixNote || 'Data candle intraday belum mencukupi/tidak tersedia dan tidak disubstitusi oleh data 1D.') + '</div>';
      }
      return cacheBanner + '<div style="color:var(--ac-ink-2);">Data historis untuk ' + esc(state.ticker) + ' belum mencukupi untuk menghitung Lembar Fakta &amp; Fibonacci.</div>';
    }
    const fund = ctx.fundamentals?.values || {};
    const extra = ctx.fundamentals?.extra || {};
    const m = mx.metrics || {};
    const fmtMetric = (v, suffix = '') => (v != null && Number.isFinite(Number(v))) ? (nfInt.format(Math.round(Number(v))) + suffix) : '-';
    const fmtDecMetric = (v, suffix = '') => (v != null && Number.isFinite(Number(v))) ? (nfDec.format(Number(v)) + suffix) : '-';

    return (
      cacheBanner +
      '<div class="ac-facts-grid">' +
        '<div class="ac-fact-card"><span class="ac-fact-label">Penutupan (' + esc(mx.as_of) + ')</span><strong class="ac-fact-val">' + fmtRp(mx.last) + '</strong></div>' +
        '<div class="ac-fact-card"><span class="ac-fact-label">Papan / Sektor</span><strong class="ac-fact-val">' + esc(ctx.board || '-') + ' · ' + esc(extra.sector || '-') + '</strong></div>' +
        '<div class="ac-fact-card"><span class="ac-fact-label">MA20 / MA50 / MA200</span><strong class="ac-fact-val">' + fmtMetric(m.ma20) + ' / ' + fmtMetric(m.ma50) + ' / ' + fmtMetric(m.ma200) + '</strong></div>' +
        '<div class="ac-fact-card"><span class="ac-fact-label">RSI(14) Wilder &amp; RVOL(20)</span><strong class="ac-fact-val">' + fmtDecMetric(m.rsi14) + ' · ' + fmtDecMetric(m.volume_vs_avg20, 'x') + '</strong></div>' +
        '<div class="ac-fact-card"><span class="ac-fact-label">PBV / ROE TTM / DER</span><strong class="ac-fact-val">' + fmtDecMetric(fund.pbv, 'x') + ' / ' + fmtDecMetric(fund.roe_ttm, '%') + ' / ' + fmtDecMetric(fund.der, 'x') + '</strong></div>' +
        '<div class="ac-fact-card"><span class="ac-fact-label">Rentang Swing 60H</span><strong class="ac-fact-val">' + fmtRp(mx.swing?.low) + ' - ' + fmtRp(mx.swing?.high) + '</strong></div>' +
      '</div>' +
      '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Tabel Fibonacci Retracement 60H">' +
        '<table class="ac-data-grid">' +
          '<thead><tr><th>Rasio Fibonacci Retracement (60H)</th><th class="ac-num">Level Harga</th><th class="ac-num">Jarak dari Penutupan</th></tr></thead>' +
          '<tbody>' +
            (mx.fibo || []).map((f) => {
              const dist = mx.last > 0 ? ((f.price - mx.last) / mx.last) * 100 : 0;
              return '<tr><td><strong>' + esc(f.label) + '</strong></td><td class="ac-num">' + fmtRp(f.price) + '</td><td class="ac-num ' + (dist >= 0 ? 'ac-pos' : 'ac-neg') + '">' + (dist >= 0 ? '+' : '') + nfDec.format(dist) + '%</td></tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function renderPillarsTab() {
    const pillars = state.context?.matrix?.pillars || [];
    if (!pillars.length) return '<div style="color:var(--ac-ink-2);">Rincian 4 Pilar belum tersedia.</div>';
    return (
      '<div class="ac-facts-grid">' +
        pillars.map((p) =>
          '<div class="ac-fact-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;">' +
              '<span class="ac-fact-label">' + esc(p.label) + '</span>' +
              '<span class="ac-pill ' + ((p.score || 0) >= 60 ? 'ac-pill-ok' : 'ac-pill-warn') + '">' + (p.score != null ? (p.score + '/100') : 'N/A') + '</span>' +
            '</div>' +
            '<strong class="ac-fact-val">' + esc(p.display || '-') + '</strong>' +
            '<div style="font-size:0.78rem;color:var(--ac-ink-2);">' + esc(p.note || '') + '</div>' +
          '</div>'
        ).join('') +
      '</div>'
    );
  }

  function renderAiAndByokTab() {
    const byok = state.byok || {};
    const draft = state.byokDraft;
    const ctx = state.context || {};
    const cs = ctx.candleSource || null;
    const feedBanner = (cs && cs.availabilityStatus === 'CACHED_HISTORICAL')
      ? '<div class="ac-disclosure-bar" style="margin-bottom:8px;"><strong>Sumber Intraday: Arsip Cache Historis (' + esc(ctx.tf || state.tf) + ')</strong> · Bukan feed live.</div>'
      : (ctx.matrixFallbackReason
        ? '<div class="ac-disclosure-bar" style="margin-bottom:8px;"><strong>Catatan Timeframe ' + esc(ctx.tf || state.tf) + ':</strong> Matriks intraday tidak tersedia; analisis tidak memakai data 1D sebagai substitusi intraday.</div>'
        : '');
    return (
      '<div>' +
        feedBanner +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="aiQuickQuantBtn">Ringkasan Kuantitatif Lokal</button>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiQuickStructBtn">Struktur &amp; Momentum</button>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiQuickRiskBtn">Cek Risiko &amp; Level Kunci</button>' +
          '</div>' +
          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiToggleByokBtn">' +
            (byok.hasKey ? ('BYOK Aktif: ' + esc(byok.provider) + ' (' + esc(byok.maskedKey) + ')') : 'Atur Kunci BYOK Pribadi') +
          '</button>' +
        '</div>' +

        '<form id="aiAskForm" style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">' +
          '<input class="ac-input" id="aiQuestionInp" type="text" value="' + esc(state.aiQuestion) + '" placeholder="Tanyakan analisis teknikal atau skenario risiko ' + esc(state.ticker) + '..." aria-label="Pertanyaan analisis saham" style="flex:1;min-width:220px;">' +
          '<button type="submit" class="ac-btn ac-btn-primary ac-btn-sm" ' + (state.aiLoading ? 'disabled' : '') + '>' + (state.aiLoading ? 'Memproses...' : 'Kirim Pertanyaan') + '</button>' +
          (state.aiLoading ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiCancelBtn">Batalkan</button>' : '') +
        '</form>' +

        (state.aiError
          ? '<div class="ac-disclosure-bar" style="background:var(--ac-warn-soft);color:var(--ac-warn);">' + esc(state.aiError) + '</div>'
          : '') +

        (state.aiResult
          ? '<div class="ac-cw-card" style="margin-bottom:12px;" data-testid="ai-result-card">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;">' +
                '<strong>' + esc(state.aiResult.ticker) + ' · ' + esc(state.aiResult.sourceMode) + '</strong>' +
                '<span class="ac-pill ' + (state.aiResult.isAiGenerated ? 'ac-pill-ok' : 'ac-pill-info') + '">' + (state.aiResult.isAiGenerated ? ('AI ' + esc(state.aiResult.provider || 'BYOK')) : 'Fakta Kuantitatif OHLCV') + '</span>' +
              '</div>' +
              '<pre style="margin:0;white-space:pre-wrap;font-family:inherit;font-size:0.86rem;line-height:1.5;color:var(--ac-ink);">' + esc(state.aiResult.answer || '') + '</pre>' +
              (state.aiResult.note ? '<div style="margin-top:6px;font-size:0.75rem;color:var(--ac-ink-3);">' + esc(state.aiResult.note) + '</div>' : '') +
            '</div>'
          : '') +

        (state.byokOpen
          ? '<div class="ac-rule-card" id="aiByokConfigBox" data-testid="ai-byok-box">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
                '<strong>Konfigurasi BYOK Multi-Provider (Terenkripsi AES-256-GCM, Write-Only)</strong>' +
                '<span class="ac-pill ac-pill-neutral">' + (byok.hasKey ? esc(byok.maskedKey) : 'Belum Ada Kunci') + '</span>' +
              '</div>' +
              '<div class="ac-grid-2-asym">' +
                '<label style="font-size:0.78rem;">Provider AI' +
                  '<select class="ac-select" id="aiByokProvSel" style="width:100%;margin-top:4px;">' +
                    '<option value="gemini"' + (draft.provider === 'gemini' ? ' selected' : '') + '>Google Gemini</option>' +
                    '<option value="openai"' + (draft.provider === 'openai' ? ' selected' : '') + '>OpenAI</option>' +
                    '<option value="deepseek"' + (draft.provider === 'deepseek' ? ' selected' : '') + '>DeepSeek</option>' +
                    '<option value="claude"' + (draft.provider === 'claude' ? ' selected' : '') + '>Anthropic Claude</option>' +
                    '<option value="custom"' + (draft.provider === 'custom' ? ' selected' : '') + '>Custom / OpenRouter</option>' +
                  '</select>' +
                '</label>' +
                '<label style="font-size:0.78rem;">Base URL (Wajib HTTPS Publik)' +
                  '<input class="ac-input" id="aiByokUrlInp" type="url" value="' + esc(draft.baseUrl) + '" style="width:100%;margin-top:4px;">' +
                '</label>' +
                '<label style="font-size:0.78rem;">Pilih Model' +
                  '<select class="ac-select" id="aiByokModelSel" style="width:100%;margin-top:4px;">' +
                    '<option value="">Gunakan Default Provider</option>' +
                    state.modelsCatalog.map((m) => '<option value="' + esc(m) + '"' + (draft.modelId === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('') +
                  '</select>' +
                '</label>' +
                '<label style="font-size:0.78rem;">Atau Nama Model Manual' +
                  '<input class="ac-input" id="aiByokManualModelInp" type="text" value="' + esc(draft.manualModelId) + '" placeholder="Mis. deepseek/deepseek-chat" style="width:100%;margin-top:4px;">' +
                '</label>' +
              '</div>' +
              '<div style="margin-top:8px;">' +
                '<label style="font-size:0.78rem;">API Key Pribadi (Write-Only, tidak pernah ditampilkan ulang)' +
                  '<input class="ac-input" id="aiByokKeyInp" type="password" value="' + esc(draft.apiKey) + '" placeholder="Tempel API key baru Anda..." autocomplete="off" style="width:100%;margin-top:4px;">' +
                '</label>' +
              '</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;">' +
                '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiByokDiscoverBtn">Daftar Model Provider</button>' +
                '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="aiByokSaveBtn">Simpan Terenkripsi</button>' +
                '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiByokTestBtn">Validasi Koneksi</button>' +
                '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiByokDelBtn">Hapus Kunci</button>' +
                (state.byokStatusMsg ? '<span class="ac-pill ac-pill-info" data-testid="ai-byok-status">' + esc(state.byokStatusMsg) + '</span>' : '') +
              '</div>' +
            '</div>'
          : '') +
      '</div>'
    );
  }

  function render() {
    if (!hostRef) return;
    if (state.loadingCtx && !state.context) {
      hostRef.innerHTML = '<section class="ac-panel" style="margin-top:12px;">Memuat ringkasan analitik ' + esc(state.ticker) + '...</section>';
      return;
    }

    const tabs = [
      { id: 'facts', label: 'Lembar Fakta & Fibonacci' },
      { id: 'pillars', label: 'Rincian 4 Pilar' },
      { id: 'ai', label: 'Analisis AI & BYOK' }
    ];

    hostRef.innerHTML =
      '<section class="ac-panel" style="margin-top:12px;" data-testid="stock-ai-panel">' +
        '<div class="ac-ai-panel-header">' +
          '<div class="ac-ai-title-wrap"><h2>Panel Analitik ' + esc(state.ticker) + '</h2></div>' +
          '<div class="ac-ai-head-controls">' +
            '<div class="ac-ai-tablist" role="tablist" aria-label="Tab Analisis Saham">' +
              tabs.map((t) => '<button type="button" role="tab" class="ac-tab-btn ac-seg-btn" data-ai-tab="' + t.id + '" aria-selected="' + (state.activeTab === t.id) + '">' + esc(t.label) + '</button>').join('') +
            '</div>' +
            '<button type="button" class="ac-collapse-utility-btn" id="aiCollapseBtn">' + (state.collapsed ? 'Buka Panel' : 'Ciutkan') + '</button>' +
          '</div>' +
        '</div>' +
        (state.replayLocked
          ? '<div class="ac-disclosure-bar" style="background:var(--ac-warn-soft);color:var(--ac-warn);margin:0;" data-testid="ai-replay-locked-banner"><strong>Mode Bar Replay Aktif (' + esc(state.replayCutoffDate || 'Historis') + '):</strong> Ringkasan Fakta, 4 Pilar, dan Analisis AI data terbaru dinonaktifkan selama Replay untuk menjaga keutuhan analisis tanpa bocor masa depan.</div>'
          : (state.collapsed
              ? ''
              : (state.ctxError
                  ? '<div style="color:var(--ac-ink-2);">' + esc(state.ctxError) + '</div>'
                  : (state.activeTab === 'facts'
                      ? renderFactsTab()
                      : (state.activeTab === 'pillars' ? renderPillarsTab() : renderAiAndByokTab()))))) +
      '</section>';

    hostRef.querySelectorAll('[data-ai-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.activeTab = b.getAttribute('data-ai-tab');
        state.collapsed = false;
        render();
      });
    });
    hostRef.querySelector('#aiCollapseBtn')?.addEventListener('click', () => {
      state.collapsed = !state.collapsed;
      render();
    });

    if (state.replayLocked || state.collapsed || state.activeTab !== 'ai') return;

    hostRef.querySelector('#aiQuickQuantBtn')?.addEventListener('click', () => runAnalysis('', 'quant'));
    hostRef.querySelector('#aiQuickStructBtn')?.addEventListener('click', () => runAnalysis('Jelaskan struktur tren, MA, dan momentum RSI saat ini.'));
    hostRef.querySelector('#aiQuickRiskBtn')?.addEventListener('click', () => runAnalysis('Apa risiko teknikal utama dan level Fibonacci penting yang perlu diperhatikan?'));
    hostRef.querySelector('#aiCancelBtn')?.addEventListener('click', () => {
      if (aiAbort) { try { aiAbort.abort(); } catch (_) {} aiAbort = null; }
      state.aiLoading = false;
      render();
    });
    hostRef.querySelector('#aiQuestionInp')?.addEventListener('input', (e) => { state.aiQuestion = e.target.value; });
    hostRef.querySelector('#aiAskForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runAnalysis(state.aiQuestion);
    });
    hostRef.querySelector('#aiToggleByokBtn')?.addEventListener('click', () => {
      state.byokOpen = !state.byokOpen;
      render();
    });

    hostRef.querySelector('#aiByokProvSel')?.addEventListener('change', (e) => {
      state.byokDraft.provider = e.target.value;
      state.byokDraft.providerMode = e.target.value === 'custom' ? 'custom' : 'official';
      state.byokDraft.baseUrl = byokDefaults[e.target.value] || '';
      state.modelsCatalog = [];
      render();
    });
    hostRef.querySelector('#aiByokUrlInp')?.addEventListener('input', (e) => { state.byokDraft.baseUrl = e.target.value; });
    hostRef.querySelector('#aiByokKeyInp')?.addEventListener('input', (e) => { state.byokDraft.apiKey = e.target.value; });
    hostRef.querySelector('#aiByokModelSel')?.addEventListener('change', (e) => { state.byokDraft.modelId = e.target.value; });
    hostRef.querySelector('#aiByokManualModelInp')?.addEventListener('input', (e) => { state.byokDraft.manualModelId = e.target.value; });

    hostRef.querySelector('#aiByokDiscoverBtn')?.addEventListener('click', async () => {
      const r = await fetch('/api/workspace/stock-ai/byok/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: state.byokDraft.provider,
          baseUrl: state.byokDraft.baseUrl,
          apiKey: state.byokDraft.apiKey || undefined
        })
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(d.models)) {
        state.modelsCatalog = d.models;
        const srcTag = d.discoverySource === 'PROVIDER_API' ? 'dari API provider langsung' : 'referensi statis (input manual tetap tersedia)';
        state.byokStatusMsg = `Tersedia ${d.models.length} model (${srcTag}).`;
      } else {
        state.byokStatusMsg = 'Gagal memuat model: ' + (d.message || d.error || ('HTTP ' + r.status));
      }
      render();
    });
    hostRef.querySelector('#aiByokSaveBtn')?.addEventListener('click', async () => {
      const r = await fetch('/api/workspace/stock-ai/byok', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.byokDraft)
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        state.byok = d.config;
        state.byokDraft.apiKey = '';
        state.byokStatusMsg = 'Konfigurasi tersimpan (' + (d.config.hasKey ? ('Kunci ' + d.config.maskedKey) : 'Tanpa kunci') + ').';
      } else {
        state.byokStatusMsg = 'Gagal simpan: ' + (d.message || d.error || ('HTTP ' + r.status));
      }
      render();
    });
    hostRef.querySelector('#aiByokTestBtn')?.addEventListener('click', async () => {
      state.byokStatusMsg = 'Menghubungi provider AI...';
      render();
      const r = await fetch('/api/workspace/stock-ai/byok/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ executeLiveHandshake: true })
      });
      const d = await r.json().catch(() => ({}));
      state.byokStatusMsg = d.message || d.error || 'Selesai.';
      render();
    });
    hostRef.querySelector('#aiByokDelBtn')?.addEventListener('click', async () => {
      const r = await fetch('/api/workspace/stock-ai/byok', { method: 'DELETE' });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        state.byok = d.config;
        state.byokStatusMsg = 'Kunci BYOK berhasil dihapus.';
      }
      render();
    });
  }

  root.ACStockAiPanel = {
    mount: function (el, ticker, tf, mode) {
      hostRef = el;
      return refreshContext(ticker, tf, mode);
    },
    setReplayLocked: function (locked, cutoffDate) {
      state.replayLocked = Boolean(locked);
      state.replayCutoffDate = cutoffDate || '';
      if (state.replayLocked && aiAbort) {
        try { aiAbort.abort(); } catch (_) {}
        aiAbort = null;
        state.aiLoading = false;
      }
      render();
    },
    unmount: function () {
      if (aiAbort) { try { aiAbort.abort(); } catch (_) {} aiAbort = null; }
      if (ctxAbort) { try { ctxAbort.abort(); } catch (_) {} ctxAbort = null; }
      state.replayLocked = false;
      state.replayCutoffDate = '';
      if (hostRef) { try { hostRef.innerHTML = ''; } catch (_) {} }
      hostRef = null;
    },
    setTab: function (tab) {
      state.activeTab = tab;
      state.collapsed = false;
      render();
    },
    getState: () => ({
      ticker: state.ticker,
      tf: state.tf,
      activeTab: state.activeTab,
      collapsed: state.collapsed,
      hasContext: Boolean(state.context),
      hasAiResult: Boolean(state.aiResult),
      byokHasKey: Boolean(state.byok?.hasKey)
    })
  };
})(window);
