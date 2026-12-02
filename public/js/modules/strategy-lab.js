/* Auto Cuan Strategy Lab UI Module - Conditional 1D SQLite Backtest Engine + 20 Validity Hazards */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtRp(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    const n = Math.round(Number(v));
    return (n < 0 ? '-Rp ' : 'Rp ') + nfInt.format(Math.abs(n));
  }
  function fmtPct(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    const n = Number(v);
    return (n > 0 ? '+' : '') + nf2.format(n) + '%';
  }
  function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  const slUi = {
    context: null,
    activeTicker: 'BBCA',
    customTickerInput: '',
    mode: 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT',
    validationMethod: 'CHRONOLOGICAL_HOLDOUT_70_30',
    strategyType: 'EMA_CROSS_MOMENTUM',
    timeframe: '1D',
    evalStartDate: '',
    evalEndDate: '',
    initialCapital: 100000000,
    riskPerTradePct: 1,
    minRr: 1.5,
    maxHoldBars: 10,
    atrSlMult: 1.5,
    slippagePct: 0.25,
    partialTpEnabled: true,
    ackCorporateActionJumps: false,
    wfTrainBars: 65,
    wfTestBars: 25,
    wfStepBars: 25,
    running: false,
    result: null,
    error: null,
    viewTab: 'summary',
    showHazards: false
  };

  let equityChartInst = null;

  async function renderEquityChart(canvasEl, simPayload, benchmarkCandles) {
    if (!canvasEl) return;
    if (typeof root.echarts === 'undefined' && root.ACVendorLoader?.loadECharts) {
      try { await root.ACVendorLoader.loadECharts(); } catch (_) {}
    }
    if (typeof root.echarts === 'undefined') {
      canvasEl.innerHTML = '<p style="padding:18px; color:var(--ac-ink-3);">Grafik kurva ekuitas tidak tersedia karena pustaka ECharts gagal dimuat.</p>';
      return;
    }
    const curveSource = simPayload?.chainedOos?.equityCurve?.length
      ? simPayload.chainedOos.equityCurve
      : (simPayload?.outOfSample?.equityCurve?.length
          ? simPayload.outOfSample.equityCurve
          : (simPayload?.inSample?.equityCurve || []));

    if (!curveSource.length) {
      canvasEl.innerHTML = '<p style="padding:18px; color:var(--ac-ink-3);">Tidak ada kurva ekuitas pada segmen evaluasi terpilih.</p>';
      return;
    }

    if (equityChartInst && !equityChartInst.isDisposed?.()) {
      equityChartInst.dispose();
    }
    equityChartInst = root.echarts.init(canvasEl);

    const dark = isDarkTheme();
    const inkColor = dark ? '#E8ECE7' : '#181817';
    const gridColor = dark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,23,0.08)';
    const accentColor = dark ? '#3DC79B' : '#0E6650';
    const benchColor = dark ? '#A49B8C' : '#6A655D';
    const ddColor = dark ? '#E26A63' : '#A93226';

    const dates = curveSource.map((e) => e.date);
    const stratPct = curveSource.map((e) => Number((e.returnPct ?? 0).toFixed(2)));
    const ddPct = curveSource.map((e) => -Math.abs(Number((e.drawdownPct ?? 0).toFixed(2))));

    const ihMap = new Map((benchmarkCandles || []).map((b) => [b.date, Number(b.close)]));
    let baseIh = null;
    for (const d of dates) {
      if (ihMap.has(d) && ihMap.get(d) > 0) {
        baseIh = ihMap.get(d);
        break;
      }
    }
    let lastKnownIh = baseIh;
    const ihSeries = dates.map((d) => {
      if (ihMap.has(d) && ihMap.get(d) > 0) lastKnownIh = ihMap.get(d);
      if (!baseIh || !lastKnownIh) return null;
      return Number((((lastKnownIh - baseIh) / baseIh) * 100).toFixed(2));
    });

    equityChartInst.setOption({
      animationDuration: 220,
      tooltip: { trigger: 'axis' },
      legend: {
        data: ['Strategi (Net %)', 'IHSG Benchmark (%)', 'Drawdown MtM (%)'],
        textStyle: { color: inkColor, fontSize: 11 }
      },
      grid: { left: 48, right: 20, top: 36, bottom: 28 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLabel: { color: inkColor, fontSize: 10 },
        axisLine: { lineStyle: { color: gridColor } }
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: inkColor, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: gridColor } }
      },
      series: [
        { name: 'Strategi (Net %)', type: 'line', data: stratPct, smooth: false, showSymbol: false, lineStyle: { width: 2.2, color: accentColor }, itemStyle: { color: accentColor } },
        { name: 'IHSG Benchmark (%)', type: 'line', data: ihSeries, smooth: false, showSymbol: false, lineStyle: { width: 1.5, type: 'dashed', color: benchColor }, itemStyle: { color: benchColor } },
        { name: 'Drawdown MtM (%)', type: 'line', data: ddPct, smooth: false, showSymbol: false, lineStyle: { width: 1.3, color: ddColor }, areaStyle: { opacity: 0.14, color: ddColor }, itemStyle: { color: ddColor } }
      ]
    });
  }

  function runWorkerAsync(candles, params) {
    return new Promise((resolve, reject) => {
      if (typeof Worker === 'undefined') {
        resolve(null);
        return;
      }
      let settled = false;
      const worker = new Worker('/js/workers/backtest-worker.js');
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { worker.terminate(); } catch (_) {}
        reject(new Error('Simulasi worker melebihi batas waktu 12 detik.'));
      }, 12000);
      worker.onmessage = (ev) => {
        if (settled) return;
        const msg = ev && ev.data ? ev.data : {};
        if (msg.type === 'PROGRESS') return;
        settled = true;
        clearTimeout(timer);
        try { worker.terminate(); } catch (_) {}
        if (msg.type === 'ERROR' || msg.type === 'CANCELLED') {
          resolve(null);
          return;
        }
        resolve(msg.result || null);
      };
      worker.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { worker.terminate(); } catch (_) {}
        resolve(null);
      };
      worker.postMessage({ type: 'RUN', runId: 'sl-' + Date.now(), candles, params });
    });
  }

  async function executeSimulation(rerenderFn) {
    slUi.running = true;
    slUi.error = null;
    rerenderFn();

    const ctx = slUi.context;
    const tkData = ctx?.tickersData?.[slUi.activeTicker];
    const reqPayload = {
      ticker: slUi.activeTicker,
      mode: slUi.mode,
      validationMethod: slUi.validationMethod,
      strategyType: slUi.strategyType,
      timeframe: slUi.mode === 'INTRADAY_CONDITIONAL' ? '1H' : '1D',
      evalStartDate: slUi.evalStartDate || undefined,
      evalEndDate: slUi.evalEndDate || undefined,
      initialCapital: Number(slUi.initialCapital) || 100000000,
      riskPerTradePct: Number(slUi.riskPerTradePct) || 1,
      minRr: Number(slUi.minRr) || 1.5,
      maxHoldBars: Number(slUi.maxHoldBars) || 10,
      atrSlMult: Number(slUi.atrSlMult) || 1.5,
      slippagePct: Number(slUi.slippagePct) || 0.25,
      partialTpEnabled: Boolean(slUi.partialTpEnabled),
      ackCorporateActionJumps: Boolean(slUi.ackCorporateActionJumps),
      wfTrainBars: Number(slUi.wfTrainBars) || 65,
      wfTestBars: Number(slUi.wfTestBars) || 25,
      wfStepBars: Number(slUi.wfStepBars) || 25
    };

    try {
      // Modes that MUST be fail-closed gated by server always verify via server endpoint directly.
      const mustHitServer = slUi.mode !== 'REDUCED_PILLAR_HISTORICAL_EXPERIMENT' || !tkData?.candles?.length;
      if (!mustHitServer && tkData?.candles?.length) {
        const wRes = await runWorkerAsync(tkData.candles, {
          ...reqPayload,
          benchmarkCandles: ctx?.benchmark?.candles || [],
          verifiedPointInTime8PillarStore: false,
          allowMathematicalFixtureReplay: false,
          customSignals: null
        });
        if (wRes) {
          slUi.result = {
            ...wRes,
            ticker: slUi.activeTicker,
            dataSource: tkData.source,
            executedVia: 'Web Worker (1D SQLite Nyata)'
          };
          slUi.running = false;
          rerenderFn();
          return;
        }
      }

      const r = await fetch('/api/workspace/track-record/backtest/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqPayload)
      });
      const out = await r.json().catch(() => ({}));
      slUi.result = {
        ...out,
        executedVia: 'Backend Validator (' + r.status + ')'
      };
    } catch (err) {
      slUi.error = err?.message || 'Gagal menjalankan backtest.';
    }
    slUi.running = false;
    rerenderFn();
  }

  async function renderStrategyLab(container, appState, navigate, setTicker) {
    if (!slUi.context) {
      const targetTk = slUi.activeTicker || appState?.activeTicker || 'BBCA';
      const r = await fetch('/api/workspace/track-record/backtest/context?ticker=' + encodeURIComponent(targetTk));
      if (!r.ok) {
        container.innerHTML = '<section class="ac-panel"><h2>Strategy Lab &amp; Backtest</h2><p>Gagal memuat konteks backtest (' + r.status + ').</p></section>';
        return;
      }
      slUi.context = await r.json();
      if (slUi.context?.activeTicker) slUi.activeTicker = slUi.context.activeTicker;
      const activeCandles = slUi.context?.tickersData?.[slUi.activeTicker]?.candles || [];
      if (activeCandles.length > 45 && !slUi.evalStartDate) {
        slUi.evalStartDate = activeCandles[Math.min(35, activeCandles.length - 25)].date;
        slUi.evalEndDate = activeCandles[activeCandles.length - 1].date;
      }
    }

    const ctx = slUi.context;
    const tkData = ctx?.tickersData?.[slUi.activeTicker];
    const res = slUi.result;
    const activeMetrics = res?.chainedOos?.metrics || res?.outOfSample?.metrics || res?.inSample?.metrics || null;
    const activeTrades = res?.chainedOos?.trades || res?.outOfSample?.trades || res?.inSample?.trades || [];
    const isMob = window.innerWidth < 768;

    const doRerender = () => renderStrategyLab(container, appState, navigate, setTicker);

    container.innerHTML =
      '<div data-testid="module-strategy-lab">' +
        '<div class="ac-banner-warn" style="margin-bottom:12px;">' +
          '<strong>LABORATORIUM EKSPERIMENTAL (CONDITIONAL):</strong> Memakai <strong>1D OHLCV SQLite Nyata BEI</strong> (bukan simulasi acak &amp; bukan Track Record Sinyal Resmi). Stored-Signal Replay dan Full 8-Pillar Replay terkunci <strong>BLOCKED</strong> bila arsip point-in-time belum lengkap.' +
        '</div>' +

        '<div class="ac-split-55-45" style="margin-bottom:14px;">' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Konfigurasi Backtest BEI</h2><span class="ac-pill ac-pill-info">' + esc(tkData ? `${tkData.candlesCount} bar 1D (${tkData.startDate}..${tkData.endDate})` : 'Belum dimuat') + '</span></div>' +
            '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : '1fr 1fr') + '; gap:10px;">' +
              '<div class="ac-field"><label for="slTicker">Emiten 1D SQLite</label><select class="ac-input" id="slTicker">' +
                (ctx?.availableTickers || ['BBCA']).map((t) => '<option value="' + esc(t) + '"' + (t === slUi.activeTicker ? ' selected' : '') + '>' + esc(t) + '</option>').join('') +
              '</select></div>' +
              '<div class="ac-field"><label for="slCustomTk">Muat Kode Saham Lain (SQLite)</label><div style="display:flex; gap:6px;"><input class="ac-input" id="slCustomTk" placeholder="Mis. BRIS" value="' + esc(slUi.customTickerInput) + '"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="slLoadTkBtn">Muat</button></div></div>' +
              '<div class="ac-field"><label for="slMode">Mode Engine</label><select class="ac-input" id="slMode">' +
                (ctx?.modes || []).map((m) => '<option value="' + esc(m.id) + '"' + (m.id === slUi.mode ? ' selected' : '') + '>[' + esc(m.badge) + '] ' + esc(m.label) + '</option>').join('') +
              '</select></div>' +
              '<div class="ac-field"><label for="slValMethod">Protokol Validasi</label><select class="ac-input" id="slValMethod">' +
                (ctx?.validationMethods || []).map((v) => '<option value="' + esc(v.id) + '"' + (v.id === slUi.validationMethod ? ' selected' : '') + '>' + esc(v.label) + '</option>').join('') +
              '</select></div>' +
              '<div class="ac-field"><label for="slStrat">Strategi Teknikal (Reduced)</label><select class="ac-input" id="slStrat">' +
                '<option value="EMA_CROSS_MOMENTUM"' + (slUi.strategyType === 'EMA_CROSS_MOMENTUM' ? ' selected' : '') + '>EMA Cross + Momentum 1D</option>' +
                '<option value="DONCHIAN_BREAKOUT"' + (slUi.strategyType === 'DONCHIAN_BREAKOUT' ? ' selected' : '') + '>Donchian Breakout 20D</option>' +
                '<option value="RSI_PULLBACK"' + (slUi.strategyType === 'RSI_PULLBACK' ? ' selected' : '') + '>RSI Pullback Support</option>' +
              '</select></div>' +
              '<div class="ac-field"><label for="slCap">Modal Awal (Rp)</label><input class="ac-input ac-num" id="slCap" type="number" min="1000000" value="' + Number(slUi.initialCapital) + '"></div>' +
              '<div class="ac-field"><label for="slStart">Tanggal Mulai Eval (Warm-up Min 35 Bar)</label><input class="ac-input" id="slStart" type="date" value="' + esc(slUi.evalStartDate) + '"></div>' +
              '<div class="ac-field"><label for="slEnd">Tanggal Akhir Eval</label><input class="ac-input" id="slEnd" type="date" value="' + esc(slUi.evalEndDate) + '"></div>' +
              '<div class="ac-field"><label for="slRisk">Risiko / Trade (%)</label><input class="ac-input ac-num" id="slRisk" type="number" step="0.25" min="0.25" max="10" value="' + Number(slUi.riskPerTradePct) + '"></div>' +
              '<div class="ac-field"><label for="slSlip">Slippage / Sisi (%)</label><input class="ac-input ac-num" id="slSlip" type="number" step="0.05" min="0" max="2" value="' + Number(slUi.slippagePct) + '"></div>' +
              (slUi.validationMethod.includes('WALK_FORWARD')
                ? '<div class="ac-field"><label for="slWfTrain">WF Train Bars</label><input class="ac-input ac-num" id="slWfTrain" type="number" min="40" value="' + Number(slUi.wfTrainBars) + '"></div>' +
                  '<div class="ac-field"><label for="slWfTest">WF Test &amp; Step Bars</label><input class="ac-input ac-num" id="slWfTest" type="number" min="25" value="' + Number(slUi.wfTestBars) + '"></div>'
                : '') +
            '</div>' +
            '<div style="display:flex; flex-wrap:wrap; gap:12px; margin-top:10px; align-items:center;">' +
              '<label style="display:flex; align-items:center; gap:6px; font-size:0.84rem;"><input type="checkbox" id="slPartialTp"' + (slUi.partialTpEnabled ? ' checked' : '') + '> TP1 50% + Trailing BEP</label>' +
              '<label style="display:flex; align-items:center; gap:6px; font-size:0.84rem;"><input type="checkbox" id="slAckCorp"' + (slUi.ackCorporateActionJumps ? ' checked' : '') + '> Abaikan Flag Lompatan Corp Action (&gt;=35%)</label>' +
              '<button type="button" class="ac-btn ac-btn-primary" id="slRunBtn"' + (slUi.running ? ' disabled' : '') + ' data-testid="sl-run-btn">' + (slUi.running ? 'Menjalankan Simulasi...' : 'Jalankan Simulasi') + '</button>' +
            '</div>' +
          '</section>' +

          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Status Kesiapan Data &amp; Batas Fail-Closed</h2><span class="ac-pill ac-pill-bad">Fail-Closed Aktif</span></div>' +
            '<div style="display:flex; flex-direction:column; gap:8px; font-size:0.85rem;">' +
              '<div style="padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm);">' +
                '<strong>1. Eksperimen 1D Harga-Volume:</strong> <span class="ac-pill ac-pill-ok">AKTIF (DATA NYATA)</span><br>' +
                '<span style="color:var(--ac-ink-2);">Sumber: SQLite market.sqlite + Benchmark IHSG. T+1 Open, SL intrabar-first, Lot 100 &amp; biaya bursa BEI.</span>' +
              '</div>' +
              '<div style="padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm);">' +
                '<strong>2. Stored-Signal Replay:</strong> <span class="ac-pill ac-pill-bad">' + esc(ctx?.storedSignalAudit?.status || 'BLOCKED') + '</span><br>' +
                '<span style="color:var(--ac-ink-2);">' + esc(ctx?.storedSignalAudit?.note || 'Tidak ada histori kanonik multi-rezim.') + ' (' + (ctx?.storedSignalAudit?.checkedRows || 0) + ' baris diaudit, ' + (ctx?.storedSignalAudit?.validCanonicalRows || 0) + ' lolos penuh).</span>' +
              '</div>' +
              '<div style="padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm);">' +
                '<strong>3. Full 8-Pillar Replay:</strong> <span class="ac-pill ac-pill-bad">BLOCKED</span> · <span style="color:var(--ac-ink-2);">Arsip point-in-time Broksum, Foreign, KSEI, dan Insider historis harian tidak tersedia di server.</span>' +
              '</div>' +
              '<div style="padding:10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm);">' +
                '<strong>4. Intraday (1H / 5m):</strong> <span class="ac-pill ac-pill-neutral">DEFERRED</span> · <span style="color:var(--ac-ink-2);">Sample cache lokal BBCA 1H (' + Number(ctx?.intradaySample?.bars || 0) + ' bar) belum memenuhi uji multi-rezim >= 6 bulan &amp; tanpa bid/offer antrean.</span>' +
              '</div>' +
            '</div>' +
          '</section>' +
        '</div>' +

        (slUi.error ? '<div class="ac-banner-warn" style="border-color:var(--ac-down); color:var(--ac-down); margin-bottom:12px;">' + esc(slUi.error) + '</div>' : '') +

        (res && !res.ok
          ? '<section class="ac-panel" data-testid="sl-blocked-panel" style="border-color:var(--ac-down); margin-bottom:14px;">' +
              '<div class="ac-panel-head"><h2>Simulasi Ditolak / Diblokir (' + esc(res.status || 'BLOCKED') + ')</h2><span class="ac-pill ac-pill-bad">' + esc(res.reasonCode || 'GATE_ACTIVE') + '</span></div>' +
              '<p style="margin:0;">' + esc(res.message || 'Permintaan ditolak oleh gerbang fail-closed.') + '</p>' +
              (Array.isArray(res.missingPillars) && res.missingPillars.length ? '<p style="margin:8px 0 0; font-size:0.82rem; color:var(--ac-ink-3);">Pilar belum lengkap: <code>' + esc(res.missingPillars.join(', ')) + '</code></p>' : '') +
            '</section>'
          : '') +

        (res && res.ok && activeMetrics
          ? '<div data-testid="sl-results-panel">' +
              (res.overfitWarning ? '<div class="ac-banner-warn" style="margin-bottom:12px;">Peringatan Validasi: <strong>' + esc(res.overfitWarning) + '</strong> - gunakan Chronological Holdout 70/30 atau Walk-Forward untuk menguji ketahanan Out-of-Sample.</div>' : '') +
              '<div class="ac-kpi-grid" style="margin-bottom:12px;">' +
                '<div class="ac-kpi-card"><div class="ac-kpi-label">Return Bersih (Pasca-Biaya)</div><div class="ac-kpi-num ' + ((activeMetrics.netReturnPct || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtPct(activeMetrics.netReturnPct) + '</div><div class="ac-kpi-sub">Kotor: ' + fmtPct(activeMetrics.grossReturnPct) + ' · Biaya: ' + fmtPct(activeMetrics.costDragPct) + '</div></div>' +
                '<div class="ac-kpi-card"><div class="ac-kpi-label">vs IHSG (Alpha)</div><div class="ac-kpi-num ' + ((activeMetrics.alphaVsBenchmarkPct || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtPct(activeMetrics.alphaVsBenchmarkPct) + '</div><div class="ac-kpi-sub">IHSG Periode Sama: ' + fmtPct(activeMetrics.benchmarkReturnPct) + '</div></div>' +
                '<div class="ac-kpi-card"><div class="ac-kpi-label">Win Rate &amp; Wilson 95% CI</div><div class="ac-kpi-num">' + (activeMetrics.winRatePct != null ? nf2.format(activeMetrics.winRatePct) + '%' : '-') + '</div><div class="ac-kpi-sub">CI: ' + esc(activeMetrics.wilson95Ci?.label || '-') + ' · N=' + Number(activeMetrics.resolvedTradesCount || 0) + (activeMetrics.sampleTooSmall ? ' (SAMPEL KECIL <30)' : '') + '</div></div>' +
                '<div class="ac-kpi-card"><div class="ac-kpi-label">Max Drawdown MtM</div><div class="ac-kpi-num ac-neg">-' + nf2.format(Math.abs(activeMetrics.maxDrawdownPct || 0)) + '%</div><div class="ac-kpi-sub">PF: ' + (activeMetrics.profitFactor != null ? nf2.format(activeMetrics.profitFactor) : '-') + ' · Exp: ' + (activeMetrics.expectancyR != null ? nf2.format(activeMetrics.expectancyR) + 'R' : '-') + '</div></div>' +
              '</div>' +

              '<div class="ac-tabs-row" role="tablist">' +
                '<button type="button" class="ac-tab-btn" role="tab" data-sl-vtab="summary" aria-selected="' + (slUi.viewTab === 'summary') + '">Kurva Ekuitas &amp; Rezim</button>' +
                '<button type="button" class="ac-tab-btn" role="tab" data-sl-vtab="trades" aria-selected="' + (slUi.viewTab === 'trades') + '">Jurnal Trade (' + activeTrades.length + ')</button>' +
                (Array.isArray(res.folds) && res.folds.length ? '<button type="button" class="ac-tab-btn" role="tab" data-sl-vtab="folds" aria-selected="' + (slUi.viewTab === 'folds') + '">Walk-Forward Folds (' + res.folds.length + ')</button>' : '') +
              '</div>' +

              (slUi.viewTab === 'summary'
                ? '<section class="ac-panel" style="margin-bottom:14px;">' +
                    '<div class="ac-panel-head"><h2>Kurva Ekuitas Mark-to-Market vs IHSG (' + esc(res.validationLabel || res.validationMethod) + ')</h2><span class="ac-pill ac-pill-info">' + esc(res.executedVia || 'Engine BEI') + '</span></div>' +
                    '<div id="slEquityChart" style="width:100%; height:300px;" data-testid="sl-equity-chart"></div>' +
                    '<div style="display:grid; grid-template-columns:' + (isMob ? '1fr' : 'repeat(3,1fr)') + '; gap:8px; margin-top:10px;">' +
                      ['bull', 'sideways', 'bear'].map((rg) => {
                        const rObj = activeMetrics.regimeBreakdown?.[rg] || {};
                        return '<div style="padding:8px 10px; border:1px solid var(--ac-border-hairline); border-radius:var(--r-sm); font-size:0.82rem;">Rezim <strong>' + esc(rg.toUpperCase()) + '</strong>: N=' + Number(rObj.tradesCount || 0) + ' · Win: ' + (rObj.winRatePct != null ? nf2.format(rObj.winRatePct) + '%' : '-') + '</div>';
                      }).join('') +
                    '</div>' +
                  '</section>'
                : slUi.viewTab === 'trades'
                  ? '<section class="ac-panel" style="margin-bottom:14px;"><div class="ac-panel-head"><h2>Jurnal Trade Simulasi (Klik untuk Cek Grafik)</h2><span class="ac-pill ac-pill-neutral">SL-First &amp; T+1 Open</span></div>' +
                      (activeTrades.length === 0
                        ? '<p>Tidak ada transaksi terselesaikan pada periode evaluasi.</p>'
                        : '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Sinyal</th><th>Masuk</th><th>Keluar</th><th class="ac-num">Lot</th><th class="ac-num">Harga Masuk</th><th class="ac-num">Harga Keluar</th><th class="ac-num">Net P&amp;L</th><th>Alasan</th></tr></thead><tbody>' +
                            activeTrades.map((t) =>
                              '<tr data-sl-trade-date="' + esc(t.entryDate || t.signalDate) + '" style="cursor:pointer;">' +
                                '<td class="ac-num">' + esc(t.signalDate || '-') + '</td>' +
                                '<td class="ac-num">' + esc(t.entryDate || '-') + '</td>' +
                                '<td class="ac-num">' + esc(t.exitDate || '-') + '</td>' +
                                '<td class="ac-num">' + Number(t.lots || 0) + '</td>' +
                                '<td class="ac-num">' + nfInt.format(Math.round(t.entryPrice || 0)) + '</td>' +
                                '<td class="ac-num">' + nfInt.format(Math.round(t.exitPrice || 0)) + '</td>' +
                                '<td class="ac-num ' + ((t.netPnlIdr || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtRp(t.netPnlIdr) + '</td>' +
                                '<td><span class="ac-pill ' + ((t.netPnlIdr || 0) >= 0 ? 'ac-pill-ok' : 'ac-pill-bad') + '">' + esc(t.exitReason || '-') + '</span></td>' +
                              '</tr>'
                            ).join('') +
                          '</tbody></table></div>') +
                    '</section>'
                  : '<section class="ac-panel" style="margin-bottom:14px;"><div class="ac-panel-head"><h2>Walk-Forward Sequential Folds (Non-Overlapping OOS)</h2></div>' +
                      '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Fold</th><th>Rentang Train (IS)</th><th>Rentang Uji (OOS)</th><th class="ac-num">OOS Trade</th><th class="ac-num">OOS Win Rate</th><th class="ac-num">OOS Return</th></tr></thead><tbody>' +
                        (res.folds || []).map((f) =>
                          '<tr><td>#' + Number(f.fold) + ' (' + esc(f.type) + ')</td><td class="ac-num">' + esc(f.trainRange) + '</td><td class="ac-num">' + esc(f.testRange) + '</td><td class="ac-num">' + Number(f.oosTrades || 0) + '</td><td class="ac-num">' + (f.oosWinRatePct != null ? nf2.format(f.oosWinRatePct) + '%' : '-') + '</td><td class="ac-num ' + ((f.oosNetReturnPct || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + fmtPct(f.oosNetReturnPct) + '</td></tr>'
                        ).join('') +
                      '</tbody></table></div>' +
                    '</section>') +
            '</div>'
          : '') +

        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Audit 20 Bahaya Validitas Backtest</h2><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="slToggleHazardsBtn">' + (slUi.showHazards ? 'Tutup Tabel Audit' : 'Buka 20 Kriteria Audit') + '</button></div>' +
          (slUi.showHazards
            ? '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Kode</th><th>Kriteria Validitas</th><th>Status</th><th>Detail Mekanisme</th></tr></thead><tbody>' +
                (ctx?.validityHazards || []).map((h) =>
                  '<tr><td><code>' + esc(h.id) + '</code></td><td>' + esc(h.label) + '</td><td><span class="ac-pill ac-pill-info">' + esc(h.status) + '</span></td><td>' + esc(h.detail) + '</td></tr>'
                ).join('') +
              '</tbody></table></div>'
            : '<p style="margin:0; font-size:0.84rem; color:var(--ac-ink-2);">20 pemeriksaan kausalitas, biaya bursa, corporate action, dan fail-closed aktif pada mesin backtest.</p>') +
        '</section>' +
      '</div>';

    const chartDiv = container.querySelector('#slEquityChart');
    if (chartDiv && res?.ok) {
      await renderEquityChart(chartDiv, res, ctx?.benchmark?.candles || []);
    }

    container.querySelector('#slTicker')?.addEventListener('change', (e) => {
      slUi.activeTicker = e.target.value;
      const cArr = slUi.context?.tickersData?.[slUi.activeTicker]?.candles || [];
      if (cArr.length > 45) {
        slUi.evalStartDate = cArr[Math.min(35, cArr.length - 25)].date;
        slUi.evalEndDate = cArr[cArr.length - 1].date;
      }
      slUi.result = null;
      doRerender();
    });

    container.querySelector('#slLoadTkBtn')?.addEventListener('click', async () => {
      const raw = String(container.querySelector('#slCustomTk')?.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!raw || raw.length < 3) return;
      slUi.customTickerInput = raw;
      slUi.error = null;
      const r = await fetch('/api/workspace/track-record/backtest/context?ticker=' + encodeURIComponent(raw));
      if (r.ok) {
        const nextCtx = await r.json();
        if (nextCtx?.tickersData?.[raw]) {
          slUi.context = nextCtx;
          slUi.activeTicker = raw;
          const cArr = nextCtx.tickersData[raw].candles || [];
          if (cArr.length > 45) {
            slUi.evalStartDate = cArr[Math.min(35, cArr.length - 25)].date;
            slUi.evalEndDate = cArr[cArr.length - 1].date;
          }
          slUi.result = null;
        } else {
          slUi.error = `Candle 1D SQLite untuk ${raw} tidak ditemukan.`;
        }
      }
      doRerender();
    });

    container.querySelector('#slMode')?.addEventListener('change', (e) => { slUi.mode = e.target.value; slUi.result = null; doRerender(); });
    container.querySelector('#slValMethod')?.addEventListener('change', (e) => { slUi.validationMethod = e.target.value; slUi.result = null; doRerender(); });
    container.querySelector('#slStrat')?.addEventListener('change', (e) => { slUi.strategyType = e.target.value; });
    container.querySelector('#slCap')?.addEventListener('change', (e) => { slUi.initialCapital = Number(e.target.value) || 100000000; });
    container.querySelector('#slStart')?.addEventListener('change', (e) => { slUi.evalStartDate = e.target.value; });
    container.querySelector('#slEnd')?.addEventListener('change', (e) => { slUi.evalEndDate = e.target.value; });
    container.querySelector('#slRisk')?.addEventListener('change', (e) => { slUi.riskPerTradePct = Number(e.target.value) || 1; });
    container.querySelector('#slSlip')?.addEventListener('change', (e) => { slUi.slippagePct = Number(e.target.value) || 0.25; });
    container.querySelector('#slWfTrain')?.addEventListener('change', (e) => { slUi.wfTrainBars = Number(e.target.value) || 65; });
    container.querySelector('#slWfTest')?.addEventListener('change', (e) => { slUi.wfTestBars = Number(e.target.value) || 25; slUi.wfStepBars = slUi.wfTestBars; });
    container.querySelector('#slPartialTp')?.addEventListener('change', (e) => { slUi.partialTpEnabled = Boolean(e.target.checked); });
    container.querySelector('#slAckCorp')?.addEventListener('change', (e) => { slUi.ackCorporateActionJumps = Boolean(e.target.checked); });

    container.querySelector('#slRunBtn')?.addEventListener('click', () => executeSimulation(doRerender));
    container.querySelectorAll('[data-sl-vtab]').forEach((b) => {
      b.addEventListener('click', () => { slUi.viewTab = b.getAttribute('data-sl-vtab'); doRerender(); });
    });
    container.querySelector('#slToggleHazardsBtn')?.addEventListener('click', () => { slUi.showHazards = !slUi.showHazards; doRerender(); });

    container.querySelectorAll('[data-sl-trade-date]').forEach((row) => {
      row.addEventListener('click', () => {
        if (appState) {
          appState.pendingTradeFocus = {
            ticker: slUi.activeTicker,
            date: row.getAttribute('data-sl-trade-date')
          };
        }
        if (typeof setTicker === 'function') setTicker(slUi.activeTicker);
        if (typeof navigate === 'function') navigate('chart', { ticker: slUi.activeTicker });
      });
    });
  }

  root.ACStrategyLab = { renderStrategyLab };
})(window);
