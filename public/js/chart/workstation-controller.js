/* Auto Cuan Professional Financial Intelligence Chart Workstation v2 (CB-01..CB-14 Complete). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const TIMEFRAMES = ['5m', '15m', '30m', '1H', '1D', '1W'];
  const PRESET_MODES = [
    { id: 'simpel', label: 'Simpel', tfDefault: '1D', layers: ['sr_levels', 'ema20', 'ma50', 'volume_bars', 'vol_avg20'], patterns: ['sr_auto'] },
    { id: 'scalping', label: 'Scalping', tfDefault: '15m', layers: ['sr_levels', 'ema9', 'ema21', 'bollinger', 'vwap_intraday', 'volume_bars', 'vol_avg20', 'rsi14', 'stoch_rsi'], patterns: ['candlestick', 'sr_auto'] },
    { id: 'swing', label: 'Swing', tfDefault: '1D', layers: ['sr_levels', 'trading_plan', 'ema20', 'ma50', 'ma200', 'volume_bars', 'vol_avg20', 'rsi14'], patterns: ['sr_auto', 'smc_bos_choch_fvg_ob', 'classical_patterns', 'candlestick'] },
    { id: 'investor', label: 'Investor', tfDefault: '1W', layers: ['sr_levels', 'ma50', 'ma100', 'ma200', 'volume_bars', 'bandar_foreign', 'obv'], patterns: ['sr_auto', 'trendline_gap'] },
    { id: 'pro', label: 'Pro', tfDefault: '1H', layers: ['sr_levels', 'trading_plan', 'ema20', 'ma50', 'bollinger', 'supertrend', 'vol_profile', 'volume_bars', 'vol_avg20', 'rsi14', 'macd'], patterns: ['sr_auto', 'smc_bos_choch_fvg_ob', 'fibonacci_auto', 'divergence', 'abcd_harmonic'] }
  ];
  const PRO_ORIGINAL_LAYERS = [
    'sr_levels', 'trading_plan', 'ema20', 'ma50', 'bollinger', 'supertrend', 'vol_profile',
    'volume_bars', 'vol_avg20', 'rsi14', 'macd', 'atr14', 'adx14', 'rvol_rolling', 'bandar_lpm'
  ];

  function normalizeChartTicker(raw, fallback = 'BBCA') {
    const s = String(raw == null ? '' : raw).trim().toUpperCase();
    if (!s) return fallback;
    if (s === 'IHSG' || s === '^JKSE' || s === 'JKSE' || s === 'JCI' || s === 'COMPOSITE' || s === '^IHSG' || s === 'IDX:COMPOSITE') return 'IHSG';
    return s.replace(/\.JK$/i, '');
  }

  const TOOL_SVGS = {
    magnet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15v-5a6 6 0 1 1 12 0v5"/><path d="M6 15h3v4H6z"/><path d="M15 15h3v4h-3z"/></svg>',
    cursor: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 9-6 2-3 6z"/></svg>',
    trendline: '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="4" y1="19" x2="20" y2="5"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/></svg>',
    hray: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2"/><line x1="7" y1="12" x2="21" y2="12"/><polyline points="17 9 21 12 17 15"/></svg>',
    hline: '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2.2"/></svg>',
    vline: '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="3" x2="12" y2="21"/><circle cx="12" cy="12" r="2.2"/></svg>',
    rect_zone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg>',
    fib_retracement: '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12" stroke-dasharray="3 2"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
    rr_box: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="6"/><rect x="4" y="13" width="16" height="6"/></svg>',
    ruler: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="8" rx="1"/><line x1="7" y1="8" x2="7" y2="12"/><line x1="12" y1="8" x2="12" y2="13"/><line x1="17" y1="8" x2="17" y2="12"/></svg>',
    text_note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16"/><path d="M12 6v13"/><path d="M9 19h6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
    redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
    del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
    clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M7 7l1 13h8l1-13"/></svg>'
  };

  const state = {
    ticker: 'BBCA',
    tf: '1D',
    mode: 'swing',
    userId: 'usr-andi',
    userRole: 'PRO',
    dualMode: false,
    indManagerOpen: false,
    indSearch: '',
    indCategory: 'Semua',
    universeOpen: false,
    universeQuery: '',
    universeItems: [],
    inspectorCollapsed: false,
    focusMode: false,
    viewMode: 'normal',
    fullscreenBackend: 'none',
    fsPlanDrawerOpen: false,
    fetchCount: 0,
    magnetEnabled: true,
    drawLocked: false,
    drawHidden: false,
    activeLayers: new Set(['sr_levels', 'trading_plan', 'ema20', 'ma50', 'ma200', 'volume_bars', 'vol_avg20', 'rsi14']),
    hiddenLayers: new Set(),
    favorites: new Set(['ema20', 'ma50', 'rsi14', 'macd']),
    paramOverrides: {},
    activePatterns: new Set(['sr_auto', 'smc_bos_choch_fvg_ob', 'classical_patterns', 'candlestick']),
    focusedPatternUid: null,
    patternFocus: null,
    tradeFocus: null,
    catatanFocus: null,
    showCatatanLines: true,
    paneOrder: ['volume', 'rsi14', 'macd', 'stochastic', 'stoch_rsi', 'atr14', 'adx14', 'rvol_rolling', 'rvol_tod', 'obv', 'bandar_cmf', 'bandar_intensity', 'bandar_rotation', 'bandar_foreign'],
    collapsedPanes: new Set(),
    soloPane: null,
    replay: { active: false, index: 0 },
    loading: false,
    loadError: null,
    requestGen: 0,
    dualRequestGen: 0,
    rejectedStaleCount: 0,
    fullCandles: [],
    meta: null,
    plan: null,
    sizingModalIdr: 50000000,
    sizingRiskPct: 1,
    dualSync: { count: 0, syncedTime1D: null, syncedPrice1D: null, syncedTime1H: null, syncedPrice1H: null },
    dualStats: null,
    experimentalPlan: false,
    showHistoricalPlanLines: false,
    dynamicVpvr: null,
    defaultVisibleBars: 130,
    preservedRangeOnce: null,
    siMataNoteOpen: false,
    mobSheetTab: null,
    univActiveIdx: 0
  };

  let mainChart = null, dualChartA = null, dualChartB = null, candleSeries = null, pineAdapter = null;
  let dualSeriesA = null, dualSeriesB = null, dualCandlesA = [], dualCandlesB = [], dualPineAdapterA = null, dualPineAdapterB = null;
  const activePineSpecs = new Map();
  const pineHiddenInstances = new Set();
  const pineInstanceSettingsOpen = new Set();
  let pineRuntimeSupervisor = null;
  let pineEditorController = null;
  let pineUiLoadPromise = null;
  let pineInstanceSeq = 0;

  function isPineFeatureEnabled() {
    try {
      return Boolean(root.ACPineConfig && root.ACPineConfig.resolveRuntimeConfig().enabled);
    } catch (_) {
      return false;
    }
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-ac-lazy-src="${src}"]`);
      if (existing) {
        if (existing.getAttribute('data-ac-loaded') === '1') return resolve();
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.setAttribute('data-ac-lazy-src', src);
      s.onload = () => { s.setAttribute('data-ac-loaded', '1'); resolve(); };
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  function ensurePineUiLoaded() {
    if (!isPineFeatureEnabled()) return Promise.resolve(false);
    if (root.ACPineLibraryStore && root.ACPineEditor) return Promise.resolve(true);
    if (!pineUiLoadPromise) {
      pineUiLoadPromise = (async () => {
        if (!root.ACPineLibraryStore) await loadScriptOnce('/js/pine/pine-library-store.js');
        if (!root.ACPineEditor) await loadScriptOnce('/js/pine/pine-editor.js');
        return Boolean(root.ACPineLibraryStore && root.ACPineEditor);
      })().catch((err) => {
        pineUiLoadPromise = null;
        throw err;
      });
    }
    return pineUiLoadPromise;
  }

  function ensurePineSupervisor() {
    if (!isPineFeatureEnabled() || !root.ACPineSupervisor) return null;
    if (!pineRuntimeSupervisor) {
      pineRuntimeSupervisor = root.ACPineSupervisor.createSupervisor();
      if (typeof pineRuntimeSupervisor.switchAccountOrLogout === 'function') {
        pineRuntimeSupervisor.switchAccountOrLogout(state.userId || 'anon');
      }
    }
    return pineRuntimeSupervisor;
  }

  async function getBarsSha256(bars, candles) {
    if (!candles || !candles.length) return '';
    if (!root.ACPineCacheContract || typeof root.ACPineCacheContract.sha256Hex !== 'function') {
      throw new Error('PINE_CRYPTO_HASH_UNAVAILABLE');
    }
    return root.ACPineCacheContract.sha256Hex(JSON.stringify(bars));
  }

  async function applyPineSpecToChart(hostEl, spec) {
    const sup = ensurePineSupervisor();
    if (!sup || !spec || !spec.instanceId) return { ok: false, error: 'RUNTIME_DISABLED' };
    if (pineHiddenInstances.has(spec.instanceId)) {
      activePineSpecs.set(spec.instanceId, { ...spec });
      root.ACChartWorkstation?.removePineInstance?.(spec.instanceId);
      return { ok: true, hidden: true, instanceId: spec.instanceId };
    }
    let res;
    if (state.dualMode) {
      const r1 = await root.ACChartWorkstation.renderPineOnDualChart('1D', sup, spec.instanceId, spec);
      const r2 = await root.ACChartWorkstation.renderPineOnDualChart('1H', sup, spec.instanceId, spec);
      res = r2.ok ? r2 : r1;
    } else {
      res = await root.ACChartWorkstation.executeAndRenderPine(sup, spec.instanceId, spec);
    }
    if (res && res.ok) {
      activePineSpecs.set(spec.instanceId, { ...spec });
    }
    return res;
  }

  async function ensurePineEditorController(hostEl) {
    const ok = await ensurePineUiLoaded();
    if (!ok || !root.ACPineEditor) return null;
    const editorHost = hostEl?.querySelector('#acCwPineEditorHost');
    if (!editorHost) return null;
    if (!pineEditorController) {
      pineEditorController = root.ACPineEditor.createEditorController({
        libraryStore: root.ACPineLibraryStore,
        getAccountId: () => state.userId || 'anon',
        onCompile: async ({ code, revision }) => {
          const sup = ensurePineSupervisor();
          if (!sup) return { ok: false, error: 'RUNTIME_DISABLED' };
          const pineTf = state.tf === '1H' ? '60' : (state.tf === '1D' ? 'D' : state.tf);
          return sup.compileOnly({ code, scriptRevision: String(revision || 1), accountId: state.userId || 'anon', ticker: state.ticker, chartTf: pineTf });
        },
        onApplyChart: async ({ scriptId, name, code, revision, instanceId: passedInstanceId, activeInstanceId }) => {
          const instanceId = passedInstanceId || activeInstanceId || `pine_${scriptId || 'unsaved'}_${++pineInstanceSeq}`;
          const prev = activePineSpecs.get(instanceId);
          const schema = root.ACPineLibraryStore ? root.ACPineLibraryStore.parseInputSchema(code) : [];
          const nextInputs = {};
          schema.forEach((f) => {
            const k = f.key || f.title || f.id;
            if (prev && prev.inputs && Object.prototype.hasOwnProperty.call(prev.inputs, k)) {
              nextInputs[k] = prev.inputs[k];
            } else {
              nextInputs[k] = f.defaultValue;
            }
          });
          const spec = {
            instanceId,
            scriptId: scriptId || null,
            title: name || 'Untitled Indicator',
            code,
            scriptRevision: String(revision || 1),
            inputs: nextInputs
          };
          const res = await applyPineSpecToChart(hostEl, spec);
          if (state.indManagerOpen) renderIndicatorManager(hostEl);
          return { ...res, instanceId };
        },
        onStop: (instanceId) => {
          if (pineRuntimeSupervisor && instanceId) pineRuntimeSupervisor.cancelInstance(instanceId);
        },
        onLibraryChanged: () => {
          if (state.indManagerOpen && containerRef) renderIndicatorManager(containerRef);
        },
        onScriptDeleted: (scriptId) => {
          Array.from(activePineSpecs.values()).forEach((sp) => {
            if (sp.scriptId === scriptId) {
              root.ACChartWorkstation?.unregisterActivePineIndicator?.(pineRuntimeSupervisor, sp.instanceId);
              pineHiddenInstances.delete(sp.instanceId);
              pineInstanceSettingsOpen.delete(sp.instanceId);
            }
          });
          if (state.indManagerOpen && containerRef) renderIndicatorManager(containerRef);
        },
        onOpenChange: (isOpen, isCollapsed, isFocus) => {
          const sh = hostEl?.querySelector('.ac-cw-shell');
          const inspBody = hostEl?.querySelector('#acCwInspectorBody');
          const inspCards = hostEl?.querySelector('#acCwInspectorCards');
          const edHost = hostEl?.querySelector('#acCwPineEditorHost');
          const isDockedRight = Boolean(isOpen && !isCollapsed && !isFocus);
          if (isOpen && !pineEditorWasOpen) {
            prevInspectorCollapsedBeforePine = Boolean(state.inspectorCollapsed);
            if (state.inspectorCollapsed) state.inspectorCollapsed = false;
          } else if (!isOpen && pineEditorWasOpen) {
            if (prevInspectorCollapsedBeforePine !== null) {
              state.inspectorCollapsed = prevInspectorCollapsedBeforePine;
              prevInspectorCollapsedBeforePine = null;
            }
          }
          pineEditorWasOpen = Boolean(isOpen);
          if (sh) {
            sh.classList.toggle('is-pine-editor-open', isDockedRight);
            if (isDockedRight && pineEditorController) {
              const w = pineEditorController.getState().widthPx || 420;
              sh.style.setProperty('--ac-cw-pine-right-w', w + 'px');
            }
          }
          if (inspBody) inspBody.classList.toggle('is-pine-dock-active', isDockedRight);
          if (inspCards) inspCards.hidden = Boolean(isOpen);
          if (edHost) edHost.hidden = !isOpen;
          hostEl?.querySelector('#cwPineEditorBtn')?.setAttribute('aria-pressed', isOpen ? 'true' : 'false');
          if (containerRef) {
            syncToolbarUi(containerRef);
            syncViewModeDom();
          }
          requestAnimationFrame(() => resizeChartsToContainer());
        },
        onWidthChange: (widthPx) => {
          const sh = hostEl?.querySelector('.ac-cw-shell');
          if (sh) sh.style.setProperty('--ac-cw-pine-right-w', Math.round(widthPx) + 'px');
          requestAnimationFrame(() => resizeChartsToContainer());
        }
      });
    }
    pineEditorController.mount(editorHost);
    return pineEditorController;
  }
  let pineEditorWasOpen = false;
  let prevInspectorCollapsedBeforePine = null;
  let chartCreationCount = 0, chartDisposalCount = 0;
  let drawingSession = null, resizeObserver = null, dualResizeObserver = null, themeObserver = null;
  let fetchController = null, dualFetchController = null, univFetchController = null;
  let vpvrTimer = null, rootContainerRef = null, containerRef = null, belowHostRef = null, hostNavigate = null;
  let fullscreenHandler = null, keyHandler = null, outsideClickHandler = null;
  const indPatCache = new Map();
  const candlesCache = new Map();
  const inFlightCandleFetches = new Map();
  const MAX_CANDLES_CACHE = 6;
  const cacheStats = { hits: 0, misses: 0, evictions: 0, coalesced: 0, staleRefreshes: 0, manualRefreshes: 0 };
  let lastCacheIdentity = '';
  let deferredBelowRaf = 0;
  let secondaryChartRaf = 0;
  let lastMainBoxSize = { w: 0, h: 0 };

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function palette() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return dark
      ? { bg: '#0E1216', surf: '#151B22', text: '#C5CED6', grid: 'rgba(255,255,255,0.06)', up: '#19A47A', down: '#E25547' }
      : { bg: '#FAF6EE', surf: '#FFFFFF', text: '#243038', grid: 'rgba(14,25,34,0.08)', up: '#0E6650', down: '#B93829' };
  }

  function formatWibLabel(timeVal, isIntraday) {
    if (!timeVal) return '';
    if (root.ACTimeframeUtils?.formatWibTimestamp) {
      return root.ACTimeframeUtils.formatWibTimestamp(timeVal, Boolean(isIntraday));
    }
    return String(timeVal).slice(0, isIntraday ? 16 : 10);
  }

  function computeInitialVisibleBars(containerWidth, tf, totalBars) {
    const w = Math.max(280, Number(containerWidth) || 780);
    const targetPxPerBar = tf === '1W' ? 8.5 : (['5m', '15m', '30m', '1H'].includes(tf) ? 6.5 : 7.0);
    const est = Math.round(Math.max(48, Math.min(180, (w - 64) / targetPxPerBar)));
    return Math.min(Math.max(1, totalBars || est), est);
  }

  function computeChartBoxHeight(subPaneCount) {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      return Math.min(520, 340 + Math.min(3, subPaneCount) * 56);
    }
    if (subPaneCount <= 0) return 460;
    if (subPaneCount === 1) return 500;
    if (subPaneCount === 2) return 540;
    if (subPaneCount === 3) return 610;
    return Math.min(820, 420 + subPaneCount * 85);
  }

  function countExpectedSubPanes() {
    const isVis = (id) => state.activeLayers.has(id) && !state.hiddenLayers.has(id);
    const volAvail = state.meta ? Boolean(state.meta.isVolumeAvailable) : true;
    const todAvail = ['5m', '15m', '30m', '1H'].includes(state.tf);
    let count = 0;
    for (const pId of state.paneOrder) {
      if (state.soloPane && state.soloPane !== pId) continue;
      if (state.collapsedPanes.has(pId)) continue;
      if (pId === 'volume' && isVis('volume_bars') && volAvail) count++;
      else if ((pId === 'rvol_rolling' || pId === 'obv' || pId === 'bandar_cmf' || pId === 'bandar_intensity' || pId === 'bandar_rotation') && isVis(pId) && volAvail) count++;
      else if (pId === 'rvol_tod' && isVis('rvol_tod') && todAvail) count++;
      else if (pId === 'bandar_foreign' && isVis('bandar_foreign') && Array.isArray(state.meta?.foreign_flow) && state.meta.foreign_flow.some((f) => f && f.has_data !== false)) count++;
      else if (['rsi14', 'macd', 'stochastic', 'stoch_rsi', 'atr14', 'adx14'].includes(pId) && isVis(pId)) count++;
    }
    return count;
  }

  function buildChartOptions(pal, isIntraday, w, h) {
    return {
      width: Math.max(240, Number(w) || 780),
      height: Math.max(240, Number(h) || 540),
      layout: { background: { color: pal.bg }, textColor: pal.text, fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif' },
      grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } },
      localization: {
        timeFormatter: (t) => formatWibLabel(t, isIntraday)
      },
      timeScale: { timeVisible: Boolean(isIntraday), secondsVisible: false, rightOffset: 8 },
      crosshair: { mode: LightweightCharts.CrosshairMode.Normal }
    };
  }

  function savePreferences() {
    try {
      localStorage.setItem(`ac_ind_prefs_v2:${state.userId}:${state.mode}`, JSON.stringify({
        layers: Array.from(state.activeLayers),
        params: state.paramOverrides,
        favorites: Array.from(state.favorites),
        paneOrder: state.paneOrder
      }));
    } catch (_) {}
  }

  function loadPreferences() {
    try {
      const raw = localStorage.getItem(`ac_ind_prefs_v2:${state.userId}:${state.mode}`);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (Array.isArray(p.layers)) state.activeLayers = new Set(p.layers);
      if (p.params && typeof p.params === 'object') state.paramOverrides = p.params;
      if (Array.isArray(p.favorites)) state.favorites = new Set(p.favorites);
      if (Array.isArray(p.paneOrder)) state.paneOrder = p.paneOrder;
    } catch (_) {}
  }

  function destroyCharts() {
    if (secondaryChartRaf) { clearTimeout(secondaryChartRaf); secondaryChartRaf = 0; }
    if (deferredBelowRaf) { clearTimeout(deferredBelowRaf); deferredBelowRaf = 0; }
    if (vpvrTimer) { clearTimeout(vpvrTimer); vpvrTimer = null; }
    if (resizeObserver) { try { resizeObserver.disconnect(); } catch (_) {} resizeObserver = null; }
    if (dualResizeObserver) { try { dualResizeObserver.disconnect(); } catch (_) {} dualResizeObserver = null; }
    if (pineAdapter) { try { pineAdapter.destroy(); } catch (_) {} pineAdapter = null; }
    if (dualPineAdapterA) { try { dualPineAdapterA.destroy(); } catch (_) {} dualPineAdapterA = null; }
    if (dualPineAdapterB) { try { dualPineAdapterB.destroy(); } catch (_) {} dualPineAdapterB = null; }
    if (drawingSession) { try { drawingSession.destroy(); } catch (_) {} drawingSession = null; }
    for (const ch of [mainChart, dualChartA, dualChartB]) {
      if (ch) { try { ch.remove(); chartDisposalCount++; } catch (_) {} }
    }
    mainChart = dualChartA = dualChartB = candleSeries = dualSeriesA = dualSeriesB = null;
    dualCandlesA = []; dualCandlesB = [];
    lastMainBoxSize = { w: 0, h: 0 };
    if (containerRef) {
      containerRef.querySelectorAll('.ac-cw-note-pop').forEach((n) => n.remove());
    }
  }

  function resizeChartsToContainer() {
    if (!containerRef) return;
    const box = containerRef.querySelector('#acCwMainBox');
    if (mainChart && box && !box.hidden && box.clientWidth > 0 && box.clientHeight > 0) {
      if (box.clientWidth !== lastMainBoxSize.w || box.clientHeight !== lastMainBoxSize.h) {
        lastMainBoxSize = { w: box.clientWidth, h: box.clientHeight };
        mainChart.applyOptions({ width: box.clientWidth, height: box.clientHeight });
        drawingSession?.render();
        pineAdapter?.redrawAllSvgInstances();
      }
    }
    const elA = containerRef.querySelector('#acCwDual1D');
    const elB = containerRef.querySelector('#acCwDual1H');
    if (dualChartA && elA && elA.clientWidth > 0 && elA.clientHeight > 0) {
      dualChartA.applyOptions({ width: elA.clientWidth, height: elA.clientHeight });
    }
    if (dualChartB && elB && elB.clientWidth > 0 && elB.clientHeight > 0) {
      dualChartB.applyOptions({ width: elB.clientWidth, height: elB.clientHeight });
    }
  }

  function mapLineData(candles, values) {
    const out = [];
    for (let i = 0; i < candles.length; i++) {
      if (values[i] != null && Number.isFinite(values[i])) {
        out.push({ time: candles[i].time, value: Math.round(values[i] * 100) / 100 });
      }
    }
    return out;
  }

  function todayWibKey() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    } catch (_) {
      return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    }
  }

  function ttlForTf(tf) {
    return ['5m', '15m', '30m', '1H'].includes(tf) ? 60000 : 180000;
  }

  function cacheIdentity() {
    return `${state.userId || 'anon'}:${state.userRole || 'GUEST'}`;
  }

  function makeCandleCacheKey(ticker, tf) {
    return `${cacheIdentity()}|${normalizeChartTicker(ticker, '')}|${tf}`;
  }

  function clearAllCaches() {
    candlesCache.clear();
    indPatCache.clear();
    for (const entry of inFlightCandleFetches.values()) {
      try { entry.ctrl.abort(); } catch (_) {}
    }
    inFlightCandleFetches.clear();
  }

  function cacheCandlesEntry(ticker, tf, status, cData) {
    const key = makeCandleCacheKey(ticker, tf);
    if (candlesCache.has(key)) candlesCache.delete(key);
    while (candlesCache.size >= MAX_CANDLES_CACHE) {
      const oldest = candlesCache.keys().next().value;
      candlesCache.delete(oldest);
      cacheStats.evictions++;
    }
    candlesCache.set(key, {
      status,
      data: cData,
      ts: Date.now(),
      wibDateKey: todayWibKey(),
      source: cData?.source || 'api'
    });
  }

  function raceSignal(promise, signal, onEnter, onAbortOrLeave) {
    if (signal?.aborted) {
      return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    }
    onEnter();
    if (!signal) {
      return promise.finally(() => onAbortOrLeave(false));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        onAbortOrLeave(true);
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      };
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then((val) => {
        signal.removeEventListener('abort', onAbort);
        if (settled) return;
        settled = true;
        onAbortOrLeave(false);
        resolve(val);
      }, (err) => {
        signal.removeEventListener('abort', onAbort);
        if (settled) return;
        settled = true;
        onAbortOrLeave(false);
        reject(err);
      });
    });
  }

  async function fetchCandlesCached(ticker, tf, signal, opts = {}) {
    const forceRefresh = Boolean(opts && opts.forceRefresh);
    const key = makeCandleCacheKey(ticker, tf);
    if (!forceRefresh) {
      const cached = candlesCache.get(key);
      if (cached) {
        const ageMs = Date.now() - cached.ts;
        const fresh = cached.status >= 200 && cached.status < 300 && ageMs < ttlForTf(tf) && cached.wibDateKey === todayWibKey();
        if (fresh) {
          candlesCache.delete(key);
          candlesCache.set(key, cached);
          cacheStats.hits++;
          return { ok: true, status: cached.status, data: cached.data, fromCache: true };
        }
        candlesCache.delete(key);
        cacheStats.staleRefreshes++;
      }
    } else {
      candlesCache.delete(key);
      cacheStats.manualRefreshes++;
    }
    if (signal?.aborted) {
      return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    }

    let entry = !forceRefresh ? inFlightCandleFetches.get(key) : null;
    if (entry) {
      cacheStats.coalesced++;
      return raceSignal(entry.promise, signal, () => { entry.waiters++; }, (aborted) => {
        entry.waiters--;
        if (aborted && entry.waiters <= 0) {
          try { entry.ctrl.abort(); } catch (_) {}
          if (inFlightCandleFetches.get(key) === entry) inFlightCandleFetches.delete(key);
        }
      });
    }

    const ctrl = new AbortController();
    state.fetchCount++;
    cacheStats.misses++;
    const p = (async () => {
      try {
        const qs = `ticker=${encodeURIComponent(ticker)}&tf=${encodeURIComponent(tf)}${forceRefresh ? '&refresh=1' : ''}`;
        const res = await fetch(`/api/chart/candles?${qs}`, { signal: ctrl.signal });
        const cData = await res.json();
        if (res.ok) cacheCandlesEntry(ticker, tf, res.status, cData);
        return { ok: res.ok, status: res.status, data: cData, fromCache: false };
      } finally {
        if (inFlightCandleFetches.get(key) === entry) inFlightCandleFetches.delete(key);
      }
    })();
    entry = { ctrl, promise: p, waiters: 0 };
    inFlightCandleFetches.set(key, entry);
    return raceSignal(p, signal, () => { entry.waiters++; }, (aborted) => {
      entry.waiters--;
      if (aborted && entry.waiters <= 0) {
        try { entry.ctrl.abort(); } catch (_) {}
        if (inFlightCandleFetches.get(key) === entry) inFlightCandleFetches.delete(key);
      }
    });
  }

  async function fetchMarketPayload(ticker, tf, mode, opts = {}) {
    const myGen = ++state.requestGen;
    if (fetchController) { try { fetchController.abort(); } catch (_) {} }
    fetchController = new AbortController();
    const signal = fetchController.signal;
    state.loading = true;
    state.loadError = null;

    try {
      const expFlag = state.experimentalPlan ? '&experimental=1' : '';
      const signalQs = state.signalId ? `&signalId=${encodeURIComponent(state.signalId)}` : '';
      const horizonQs = state.horizon ? `&horizon=${encodeURIComponent(state.horizon)}` : '';
      const [cWrap, pRes] = await Promise.all([
        fetchCandlesCached(ticker, tf, signal, opts),
        fetch(`/api/chart/trade-plan?ticker=${encodeURIComponent(ticker)}&mode=${encodeURIComponent(mode)}&tf=${encodeURIComponent(tf)}${expFlag}${signalQs}${horizonQs}`, { signal })
      ]);
      const cData = cWrap.data;
      const pData = await pRes.json();
      if (myGen !== state.requestGen) {
        state.rejectedStaleCount++;
        return false;
      }
      state.loading = false;
      if (!cWrap.ok) {
        state.loadError = { status: cWrap.status, error: cData.error, message: cData.message || 'Gagal memuat data candle.' };
        state.fullCandles = [];
        state.meta = cData;
        state.plan = pData;
        return true;
      }
      state.meta = cData;
      state.fullCandles = Array.isArray(cData.candles) ? cData.candles : [];
      state.plan = pData;
      if (!state.replay.active || state.replay.index > state.fullCandles.length) {
        state.replay.index = state.fullCandles.length;
      }
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        state.rejectedStaleCount++;
        return false;
      }
      if (myGen !== state.requestGen) return false;
      state.loading = false;
      state.loadError = { status: 0, error: 'NETWORK_ERROR', message: String(err.message || err) };
      return true;
    }
  }

  function getVisibleCandles() {
    if (!state.replay.active) return state.fullCandles;
    const end = Math.max(25, Math.min(state.fullCandles.length, state.replay.index));
    return state.fullCandles.slice(0, end);
  }

  function getReplayCutoffCloseEpoch(visibleCandles) {
    if (!state.replay.active || !visibleCandles.length) return null;
    const last = visibleCandles[visibleCandles.length - 1];
    return root.ACTimeframeUtils
      ? root.ACTimeframeUtils.getBarCloseEpochSec(last, state.tf)
      : (typeof last.closeTime === 'number' ? last.closeTime : null);
  }

  function defaultBarWindowForTf(tf) {
    if (tf === '1H') return 140;
    if (tf === '5m' || tf === '15m' || tf === '30m') return 120;
    if (tf === '1W') return 104;
    return 130;
  }

  function getEffectivePlan(visibleCandles) {
    const p = state.plan;
    if (!p) return p;
    if (state.replay.active && visibleCandles.length) {
      const last = visibleCandles[visibleCandles.length - 1];
      const cutDate = root.ACTimeframeUtils
        ? root.ACTimeframeUtils.normalizeChartTime(last.time)?.dateKey
        : String(last.time).slice(0, 10);
      const cutEpoch = getReplayCutoffCloseEpoch(visibleCandles);
      const pubEpoch = typeof p.publishedAtEpochSec === 'number' ? p.publishedAtEpochSec : null;
      // CRF-05 & BR-08: Hide plan if missing verified publication timestamp, future publication timestamp, future signalDate, or experimental mode
      if (!pubEpoch || !cutEpoch || pubEpoch > cutEpoch || !p.signalDate || !cutDate || p.signalDate > cutDate || p.isOfficialSsot === false) {
        return {
          planAvailable: false,
          actionable: false,
          sizingEnabled: false,
          actionabilityState: 'REPLAY_HIDDEN',
          reason: !pubEpoch ? 'REPLAY_PLAN_HIDDEN_NO_PUBLICATION_TIMESTAMP' : 'REPLAY_PLAN_HIDDEN_NO_FUTURE_LEAK',
          cutoffDate: cutDate,
          cutoffCloseEpochSec: cutEpoch,
          message: `Mode Bar Replay (${cutDate}): Rencana Trading (${p.signalDate || 'eksperimental'}) disembunyikan karena timestamp publikasi point-in-time belum tervalidasi untuk bar ini.`
        };
      }
    }
    return p;
  }

  function renderPatternAndPlanSvg(hostEl, candles, ind, pat, effectivePlan, cs) {
    const svgEl = hostEl.querySelector('#acCwPatSvg');
    if (!svgEl || !mainChart || !cs) return;
    const w = svgEl.clientWidth || 780;
    const h = svgEl.clientHeight || 540;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const ts = mainChart.timeScale();
    const parts = [];

    // 1. Entry Zone shaded polygon (BR-03/BR-12: draw when actionable OR user toggled historical overlay preview)
    const showPlanOverlay = state.activeLayers.has('trading_plan') && !state.hiddenLayers.has('trading_plan') && effectivePlan?.planAvailable && (effectivePlan.actionable || state.showHistoricalPlanLines);
    if (showPlanOverlay) {
      const yHi = cs.priceToCoordinate(effectivePlan.entryHigh);
      const yLo = cs.priceToCoordinate(effectivePlan.entryLow);
      if (yHi != null && yLo != null) {
        const top = Math.min(yHi, yLo);
        const boxH = Math.max(6, Math.abs(yLo - yHi));
        parts.push(`<rect data-testid="entry-zone-band" x="0" y="${top.toFixed(1)}" width="${Math.max(40, w - 68)}" height="${boxH.toFixed(1)}" fill="rgba(180,83,9,0.16)" stroke="rgba(180,83,9,0.55)" stroke-dasharray="4 3"/>`);
      }
    }

    // 2. Dynamic Visible-Range VPVR horizontal histogram strip (BR-05: uses state.dynamicVpvr or ind.series.vol_profile)
    const activeVpvr = state.dynamicVpvr || ind.series.vol_profile;
    if (state.activeLayers.has('vol_profile') && !state.hiddenLayers.has('vol_profile') && activeVpvr) {
      const vp = activeVpvr;
      const maxBinVol = Math.max(1, ...vp.bins.map((b) => b.vol));
      for (const b of vp.bins) {
        const y1 = cs.priceToCoordinate(b.high);
        const y2 = cs.priceToCoordinate(b.low);
        if (y1 == null || y2 == null) continue;
        const barW = Math.round((b.vol / maxBinVol) * 78);
        const bh = Math.max(2, Math.abs(y2 - y1) - 1);
        const inVa = b.mid >= vp.val && b.mid <= vp.vah;
        parts.push(`<rect x="${(w - 72 - barW).toFixed(1)}" y="${Math.min(y1, y2).toFixed(1)}" width="${barW}" height="${bh.toFixed(1)}" fill="${inVa ? 'rgba(217,119,6,0.34)' : 'rgba(100,116,139,0.22)'}"/>`);
      }
    }

    // 3. Trendlines, Fibonacci levels, FVG/OB zones & Classical necklines (filtered by activePatterns!)
    const show = (fam) => state.activePatterns.has(fam);
    if (show('fibonacci_auto') && pat.fibonacci) {
      const x1 = ts.timeToCoordinate(pat.fibonacci.swing.from.time) ?? 40;
      const x2 = Math.min(w - 68, (ts.timeToCoordinate(candles[candles.length - 1].time) ?? w - 70));
      for (const lv of pat.fibonacci.levels) {
        const y = cs.priceToCoordinate(lv.price);
        if (y != null) {
          parts.push(`<line x1="${Math.max(0, x1).toFixed(1)}" y1="${y.toFixed(1)}" x2="${Math.max(x1 + 60, x2).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#1E5288" stroke-width="1.1" stroke-dasharray="3 3"/>`);
        }
      }
    }
    if (show('trendline_gap')) {
      for (const tl of pat.trendlines) {
        const x1 = ts.timeToCoordinate(tl.from.time), y1 = cs.priceToCoordinate(tl.from.price);
        const x2 = ts.timeToCoordinate(tl.to.time), y2 = cs.priceToCoordinate(tl.to.price);
        if (x1 != null && y1 != null && x2 != null && y2 != null) {
          parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${tl.direction === 'bullish' ? '#0D6B4B' : '#B4233C'}" stroke-width="1.6"/>`);
        }
      }
    }
    if (show('smc_bos_choch_fvg_ob')) {
      for (const fvg of pat.smc.fvgs.slice(-3)) {
        const x = ts.timeToCoordinate(fvg.time);
        const yt = cs.priceToCoordinate(fvg.top), yb = cs.priceToCoordinate(fvg.bottom);
        if (x != null && yt != null && yb != null) {
          parts.push(`<rect x="${x.toFixed(1)}" y="${Math.min(yt, yb).toFixed(1)}" width="${Math.max(24, Math.min(120, w - 70 - x)).toFixed(1)}" height="${Math.max(4, Math.abs(yb - yt)).toFixed(1)}" fill="${fvg.direction === 'bullish' ? 'rgba(13,107,75,0.14)' : 'rgba(180,35,60,0.14)'}" stroke="none"/>`);
        }
      }
    }
    if (show('abcd_harmonic') && pat.abcdHarmonic.length) {
      const h = pat.abcdHarmonic[pat.abcdHarmonic.length - 1];
      const pts = h.points.X ? [h.points.X, h.points.A, h.points.B, h.points.C, h.points.D] : [h.points.A, h.points.B, h.points.C, h.points.D];
      const coords = pts.map((p) => ({ x: ts.timeToCoordinate(p.time), y: cs.priceToCoordinate(p.price) })).filter((c) => c.x != null && c.y != null);
      if (coords.length >= 4) {
        parts.push(`<polyline points="${coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}" fill="none" stroke="#6B4C9A" stroke-width="1.8" stroke-dasharray="4 2"/>`);
      }
    }

    svgEl.innerHTML = parts.join('');
  }

  function renderMainChart(hostEl) {
    const box = hostEl.querySelector('#acCwMainBox');
    if (!box) return;
    destroyCharts();
    if (state.loadError) {
      box.style.removeProperty('--ac-cw-chart-h');
      box.innerHTML =
        `<div class="ac-cw-unavailable" data-testid="chart-error">` +
          `<h3>Akses / Muat Data Terbatas (${state.loadError.status || 'ERR'})</h3>` +
          `<p style="color:var(--ac-ink-2);">${escapeHtml(state.loadError.message)}</p>` +
          `<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="cwRetryBtn">Muat Ulang Data</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwResetBbcaBtn">Kembali ke BBCA</button>` +
          `</div>` +
        `</div>`;
      box.querySelector('#cwRetryBtn')?.addEventListener('click', () => redrawAll({ forceRefresh: true }));
      box.querySelector('#cwResetBbcaBtn')?.addEventListener('click', () => {
        state.ticker = 'BBCA';
        try { root.__AC_SET_APP_TICKER?.('BBCA'); } catch (_) {}
        redrawAll();
      });
      return;
    }
    if (state.meta?.availabilityStatus !== 'AVAILABLE' || !state.fullCandles.length) {
      box.style.removeProperty('--ac-cw-chart-h');
      box.innerHTML =
        `<div class="ac-cw-unavailable" data-testid="chart-unavailable">` +
          `<h3>Data ${escapeHtml(state.ticker)} (${escapeHtml(state.tf)}) Tidak Tersedia</h3>` +
          `<p style="color:var(--ac-ink-2); max-width:520px; margin:8px auto;">` +
            `Status: <strong>${escapeHtml(state.meta?.availabilityStatus || 'PROVIDER_UNAVAILABLE')}</strong>. ` +
            `Workstation menolak pembuatan candle intraday sintetis dari data harian.` +
          `</p>` +
          `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="cwFallback1DBtn">Beralih ke Data Harian 1D</button>` +
        `</div>`;
      box.querySelector('#cwFallback1DBtn')?.addEventListener('click', () => switchTimeframe('1D'));
      return;
    }

    const pal = palette();
    const candles = getVisibleCandles();
    const isIntraday = root.ACTimeframeUtils ? root.ACTimeframeUtils.isIntradayTf(state.tf) : ['5m', '15m', '30m', '1H'].includes(state.tf);
    const effectivePlan = getEffectivePlan(candles);

    const expectedSubPanes = countExpectedSubPanes();
    const targetH = computeChartBoxHeight(expectedSubPanes);
    if (state.viewMode !== 'fullscreen') {
      box.style.setProperty('--ac-cw-chart-h', targetH + 'px');
    }

    box.innerHTML = `<svg class="ac-cw-pat-svg" id="acCwPatSvg"></svg><svg class="ac-cw-draw-svg" id="acCwDrawSvg"></svg>`;
    const patSvg = box.querySelector('#acCwPatSvg');
    const drawSvg = box.querySelector('#acCwDrawSvg');

    const boxW = box.clientWidth || 780;
    const boxH = state.viewMode === 'fullscreen' ? (box.clientHeight || targetH) : targetH;
    const chart = LightweightCharts.createChart(box, buildChartOptions(pal, isIntraday, boxW, boxH));
    chartCreationCount++;

    const cs = chart.addSeries(LightweightCharts.CandlestickSeries, {
      upColor: pal.up, downColor: pal.down, wickUpColor: pal.up, wickDownColor: pal.down, borderVisible: false
    }, 0);
    cs.setData(candles.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    candleSeries = cs;
    mainChart = chart;
    lastMainBoxSize = { w: boxW, h: boxH };

    const winLen = computeInitialVisibleBars(boxW, state.tf, candles.length);
    state.defaultVisibleBars = winLen;
    const visSliceInit = candles.slice(-state.defaultVisibleBars);
    const savedRange = state.preservedRangeOnce;
    state.preservedRangeOnce = null;
    if (savedRange && typeof savedRange.from === 'number' && typeof savedRange.to === 'number' && savedRange.to > savedRange.from) {
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(-2, Math.min(candles.length - 8, savedRange.from)),
        to: Math.min(candles.length + 4, savedRange.to)
      });
    } else {
      const initFrom = Math.max(0, candles.length - state.defaultVisibleBars);
      chart.timeScale().setVisibleLogicalRange({ from: initFrom, to: candles.length - 1 + 2 });
    }

    // Defer heavy indicator/pattern computation, sub-panes, SVG & inspector to next rAF so route frame commit stays sleek (FR-06)
    const runSecondaryStage = () => {
      if (mainChart !== chart || !containerRef || !document.body.contains(box)) return;

      const cacheKey = [
        state.ticker,
        state.tf,
        candles.length,
        candles[candles.length - 1]?.time,
        state.mode,
        Array.from(state.activeLayers).sort().join(','),
        Array.from(state.activePatterns).sort().join(','),
        JSON.stringify(state.paramOverrides)
      ].join('|');

      let cached = indPatCache.get(cacheKey);
      if (!cached) {
        const indComp = root.ACIndicatorsEngine.computeAll(candles, {
          tf: state.tf,
          visibleSlice: visSliceInit,
          foreignFlowSeries: state.meta.foreign_flow || [],
          paramOverrides: state.paramOverrides,
          activeLayers: state.activeLayers
        });
        const patComp = root.ACPatternsEngine.analyzeAll(candles, {
          tf: state.tf,
          rsiSeries: indComp.series.rsi14,
          maxSr: state.mode === 'simpel' ? 2 : 4,
          activeFamilies: state.activePatterns
        });
        cached = { ind: indComp, pat: patComp };
        if (indPatCache.size >= 4) {
          const oldestKey = indPatCache.keys().next().value;
          indPatCache.delete(oldestKey);
        }
        indPatCache.set(cacheKey, cached);
      }
      const ind = cached.ind;
      const pat = cached.pat;
      state.dynamicVpvr = ind.series.vol_profile;
      window.__AC_WORKSTATION_LAST_DATA__ = { candles, ind, pat, meta: state.meta, plan: effectivePlan };

    const isVisible = (id) => state.activeLayers.has(id) && !state.hiddenLayers.has(id);
    const colOf = (id, fb) => (state.paramOverrides[id]?.color) || fb;

    // Pane 0 Trend Overlays (legend in header strip, zero Y-axis crowding!)
    const maSpecs = [
      ['ema9', '#0284C7', 1.5], ['ema21', '#DB2777', 1.5], ['ema20', '#0891B2', 1.8], ['ema50', '#EA580C', 1.5],
      ['ma20', '#059669', 1.5], ['ma50', '#B45309', 1.8], ['ma100', '#2563EB', 1.5], ['ma200', '#7C3AED', 2],
      ['bandar_lpm', '#10B981', 1.7], ['bandar_avg_price', '#B45309', 1.4]
    ];
    const maLegendItems = [];
    for (const [id, fbCol, lineWidth] of maSpecs) {
      if (isVisible(id) && ind.series[id]) {
        const cHex = colOf(id, fbCol);
        const seriesOpts = id === 'bandar_lpm'
          ? { color: cHex, lineWidth, priceScaleId: 'lpm', lastValueVisible: false, priceLineVisible: false }
          : { color: cHex, lineWidth, lastValueVisible: false, priceLineVisible: false };
        const ls = chart.addSeries(LightweightCharts.LineSeries, seriesOpts, 0);
        if (id === 'bandar_lpm') {
          try { chart.priceScale('lpm').applyOptions({ visible: false, scaleMargins: { top: 0.14, bottom: 0.14 } }); } catch (_) {}
        }
        const mapped = mapLineData(candles, ind.series[id]);
        ls.setData(mapped);
        if (mapped.length) {
          const period = state.paramOverrides[id]?.period || root.ACIndicatorsEngine.INDICATOR_CATALOG.find((x) => x.id === id)?.defaultParams?.period || '';
          maLegendItems.push(`<span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:9px;height:3px;background:${cHex};display:inline-block;"></span>${id.toUpperCase()}${period ? '(' + period + ')' : ''}: ${nfInt.format(Math.round(mapped[mapped.length - 1].value))}</span>`);
        }
      }
    }
    if (isVisible('bollinger')) {
      const bbU = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('bollinger', '#4F46E5'), lineWidth: 1, lastValueVisible: false, priceLineVisible: false }, 0);
      const bbL = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('bollinger', '#4F46E5'), lineWidth: 1, lastValueVisible: false, priceLineVisible: false }, 0);
      bbU.setData(mapLineData(candles, ind.series.bollinger.upper));
      bbL.setData(mapLineData(candles, ind.series.bollinger.lower));
    }
    if (isVisible('supertrend')) {
      const stS = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('supertrend', '#0D9488'), lineWidth: 1.8, lastValueVisible: false, priceLineVisible: false }, 0);
      stS.setData(mapLineData(candles, ind.series.supertrend.line));
    }
    if (isVisible('vwap_intraday') && ind.series.vwap_intraday.available) {
      const vs = chart.addSeries(LightweightCharts.LineSeries, { color: '#D97706', lineWidth: 2, lastValueVisible: false, priceLineVisible: false }, 0);
      const mapped = mapLineData(candles, ind.series.vwap_intraday.values);
      vs.setData(mapped);
      if (mapped.length) maLegendItems.push(`<span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:9px;height:3px;background:#D97706;display:inline-block;"></span>VWAP: ${nfInt.format(Math.round(mapped[mapped.length - 1].value))}</span>`);
    }
    const maLegendEl = hostEl.querySelector('#acCwMaLegend');
    if (maLegendEl) maLegendEl.innerHTML = maLegendItems.join('') || '<span>Overlay harga nonaktif</span>';

    // S/R PriceLines (max 1 nearest R + 1 nearest S on axis)
    if ((isVisible('sr_levels') || state.activePatterns.has('sr_auto')) && pat.srLevels.length) {
      const topR = pat.srLevels.find((l) => l.direction === 'bearish');
      const topS = pat.srLevels.find((l) => l.direction === 'bullish');
      for (const lv of [topR, topS].filter(Boolean)) {
        cs.createPriceLine({
          price: lv.price,
          color: lv.direction === 'bearish' ? 'rgba(180,35,60,0.6)' : 'rgba(13,107,75,0.6)',
          lineWidth: 1,
          lineStyle: LightweightCharts.LineStyle.Dashed,
          axisLabelVisible: true,
          title: lv.direction === 'bearish' ? 'R' : 'S'
        });
      }
    }

    // Trading Plan Price Lines (BR-12: do NOT distort candle Y-scale for historical non-actionable plans unless toggled preview!)
    if (isVisible('trading_plan') && effectivePlan?.planAvailable && (effectivePlan.actionable || state.showHistoricalPlanLines)) {
      cs.createPriceLine({ price: effectivePlan.tp2, color: '#0D6B4B', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, title: 'TP2' });
      cs.createPriceLine({ price: effectivePlan.tp1, color: '#19A47A', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, title: 'TP1' });
      cs.createPriceLine({ price: effectivePlan.entryHigh, color: '#B45309', lineWidth: 1.5, title: 'ENTRY MAX' });
      cs.createPriceLine({ price: effectivePlan.stopLoss, color: '#B4233C', lineWidth: 2, title: 'SL' });
    }

    // Markers cleanly bounded to <=2 non-overlapping recent markers & filtered by activePatterns (BR-12)
    const markers = [];
    const usedMarkerTimes = new Set();
    if (state.activePatterns.has('candlestick')) {
      for (const p of pat.candlestick.slice(-1)) {
        usedMarkerTimes.add(String(p.time));
        markers.push({ time: p.time, position: p.direction === 'bearish' ? 'aboveBar' : 'belowBar', color: p.direction === 'bearish' ? pal.down : pal.up, shape: p.direction === 'bearish' ? 'arrowDown' : 'arrowUp', text: p.name });
      }
    }
    if (state.activePatterns.has('smc_bos_choch_fvg_ob') && markers.length < 2) {
      for (const s of pat.smc.structure.slice(-2).reverse()) {
        if (usedMarkerTimes.has(String(s.time))) continue;
        usedMarkerTimes.add(String(s.time));
        markers.push({ time: s.time, position: s.direction === 'bearish' ? 'aboveBar' : 'belowBar', color: '#0284C7', shape: 'circle', text: s.name.replace(' Bullish', '+').replace(' Bearish', '-') });
        if (markers.length >= 2) break;
      }
    }
    if (markers.length && LightweightCharts.createSeriesMarkers) {
      markers.sort((a, b) => (typeof a.time === 'number' && typeof b.time === 'number' ? a.time - b.time : String(a.time).localeCompare(String(b.time))));
      LightweightCharts.createSeriesMarkers(cs, markers);
    }

    // Sub-Panes ordered by state.paneOrder + respecting soloPane & collapsedPanes!
    const activePanesRendered = [];
    let nextPane = 1;
    for (const pId of state.paneOrder) {
      if (state.soloPane && state.soloPane !== pId) continue;
      if (state.collapsedPanes.has(pId)) {
        if ((pId === 'volume' && isVisible('volume_bars')) || isVisible(pId)) activePanesRendered.push({ id: pId, collapsed: true });
        continue;
      }
      if (pId === 'volume' && isVisible('volume_bars') && ind.isVolumeAvailable) {
        const vp = nextPane++;
        activePanesRendered.push({ id: 'volume', paneIdx: vp });
        const vs = chart.addSeries(LightweightCharts.HistogramSeries, { priceFormat: { type: 'volume' }, title: 'Vol', lastValueVisible: false }, vp);
        vs.setData(candles.map((c) => c.volume != null ? { time: c.time, value: c.volume, color: c.close >= c.open ? 'rgba(13,107,75,0.45)' : 'rgba(180,35,60,0.45)' } : null).filter(Boolean));
        if (state.activeLayers.has('vol_avg20') && !state.hiddenLayers.has('vol_avg20')) {
          const va = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('vol_avg20', '#475569'), lineWidth: 1.5, title: 'Vol SMA', lastValueVisible: false, priceLineVisible: false }, vp);
          va.setData(mapLineData(candles, ind.series.vol_avg20));
        }
      } else if (pId === 'rsi14' && isVisible('rsi14')) {
        const rp = nextPane++;
        activePanesRendered.push({ id: 'rsi14', paneIdx: rp });
        const rs = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('rsi14', '#EA580C'), lineWidth: 1.8, title: 'RSI', priceLineVisible: false }, rp);
        rs.setData(mapLineData(candles, ind.series.rsi14));
        rs.createPriceLine({ price: state.paramOverrides.rsi14?.ob || 70, color: 'rgba(180,35,60,0.42)', lineStyle: LightweightCharts.LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false });
        rs.createPriceLine({ price: state.paramOverrides.rsi14?.os || 30, color: 'rgba(13,107,75,0.42)', lineStyle: LightweightCharts.LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false });
      } else if (pId === 'macd' && isVisible('macd')) {
        const mp = nextPane++;
        activePanesRendered.push({ id: 'macd', paneIdx: mp });
        const mh = chart.addSeries(LightweightCharts.HistogramSeries, { title: 'MACD Hist' }, mp);
        mh.setData(candles.map((c, i) => ind.series.macd.histogram[i] != null ? { time: c.time, value: ind.series.macd.histogram[i], color: ind.series.macd.histogram[i] >= 0 ? 'rgba(13,107,75,0.6)' : 'rgba(180,35,60,0.6)' } : null).filter(Boolean));
        const ml = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('macd', '#0284C7'), lineWidth: 1.5, title: 'MACD' }, mp);
        ml.setData(mapLineData(candles, ind.series.macd.macd));
        const mSig = chart.addSeries(LightweightCharts.LineSeries, { color: '#EA580C', lineWidth: 1.5, title: 'Signal' }, mp);
        mSig.setData(mapLineData(candles, ind.series.macd.signal));
      } else if (pId === 'stochastic' && isVisible('stochastic')) {
        const sp = nextPane++;
        activePanesRendered.push({ id: 'stochastic', paneIdx: sp });
        const sk = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('stochastic', '#7C3AED'), lineWidth: 1.5, title: 'Stoch %K' }, sp);
        sk.setData(mapLineData(candles, ind.series.stochastic.k));
        const sd = chart.addSeries(LightweightCharts.LineSeries, { color: '#EA580C', lineWidth: 1.4, title: '%D' }, sp);
        sd.setData(mapLineData(candles, ind.series.stochastic.d));
      } else if (pId === 'stoch_rsi' && isVisible('stoch_rsi')) {
        const sp = nextPane++;
        activePanesRendered.push({ id: 'stoch_rsi', paneIdx: sp });
        const sk = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('stoch_rsi', '#DB2777'), lineWidth: 1.5, title: 'StochRSI %K' }, sp);
        sk.setData(mapLineData(candles, ind.series.stoch_rsi.k));
        const sd = chart.addSeries(LightweightCharts.LineSeries, { color: '#0284C7', lineWidth: 1.4, title: '%D' }, sp);
        sd.setData(mapLineData(candles, ind.series.stoch_rsi.d));
      } else if (pId === 'atr14' && isVisible('atr14')) {
        const ap = nextPane++;
        activePanesRendered.push({ id: 'atr14', paneIdx: ap });
        const as = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('atr14', '#7C3AED'), lineWidth: 1.6, title: 'ATR' }, ap);
        as.setData(mapLineData(candles, ind.series.atr14));
      } else if (pId === 'adx14' && isVisible('adx14')) {
        const xp = nextPane++;
        activePanesRendered.push({ id: 'adx14', paneIdx: xp });
        const xs = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('adx14', '#0284C7'), lineWidth: 1.8, title: 'ADX' }, xp);
        xs.setData(mapLineData(candles, ind.series.adx14.adx));
        const pd = chart.addSeries(LightweightCharts.LineSeries, { color: '#0D6B4B', lineWidth: 1.2, title: '+DI' }, xp);
        pd.setData(mapLineData(candles, ind.series.adx14.plusDi));
        const md = chart.addSeries(LightweightCharts.LineSeries, { color: '#B4233C', lineWidth: 1.2, title: '-DI' }, xp);
        md.setData(mapLineData(candles, ind.series.adx14.minusDi));
      } else if (pId === 'rvol_rolling' && isVisible('rvol_rolling') && ind.isVolumeAvailable) {
        const rp = nextPane++;
        activePanesRendered.push({ id: 'rvol_rolling', paneIdx: rp });
        const rs = chart.addSeries(LightweightCharts.HistogramSeries, { title: 'RVOL Roll' }, rp);
        rs.setData(candles.map((c, i) => ind.series.rvol_rolling[i] != null ? { time: c.time, value: ind.series.rvol_rolling[i], color: ind.series.rvol_rolling[i] >= 1.8 ? '#D97706' : '#64748B' } : null).filter(Boolean));
      } else if (pId === 'rvol_tod' && isVisible('rvol_tod') && ind.series.rvol_tod.available) {
        const rp = nextPane++;
        activePanesRendered.push({ id: 'rvol_tod', paneIdx: rp });
        const rs = chart.addSeries(LightweightCharts.HistogramSeries, { title: 'RVOL ToD' }, rp);
        rs.setData(candles.map((c, i) => ind.series.rvol_tod.values[i] != null ? { time: c.time, value: ind.series.rvol_tod.values[i], color: ind.series.rvol_tod.values[i] >= 1.8 ? '#0D9488' : '#64748B' } : null).filter(Boolean));
      } else if (pId === 'obv' && isVisible('obv') && ind.isVolumeAvailable) {
        const op = nextPane++;
        activePanesRendered.push({ id: 'obv', paneIdx: op });
        const os = chart.addSeries(LightweightCharts.LineSeries, { color: colOf('obv', '#0D9488'), lineWidth: 1.6, title: 'OBV' }, op);
        os.setData(mapLineData(candles, ind.series.obv));
      } else if (pId === 'bandar_cmf' && isVisible('bandar_cmf') && ind.isVolumeAvailable) {
        const cp = nextPane++;
        activePanesRendered.push({ id: 'bandar_cmf', paneIdx: cp });
        const csCmf = chart.addSeries(LightweightCharts.HistogramSeries, { title: 'CMF' }, cp);
        csCmf.setData(candles.map((c, i) => ind.series.bandar_cmf[i] != null ? { time: c.time, value: Math.round(ind.series.bandar_cmf[i] * 1000) / 1000, color: ind.series.bandar_cmf[i] >= 0 ? 'rgba(13,107,75,0.6)' : 'rgba(180,35,60,0.6)' } : null).filter(Boolean));
      } else if (pId === 'bandar_intensity' && isVisible('bandar_intensity') && ind.isVolumeAvailable) {
        const ip = nextPane++;
        activePanesRendered.push({ id: 'bandar_intensity', paneIdx: ip });
        const isS = chart.addSeries(LightweightCharts.HistogramSeries, { title: 'Intensity' }, ip);
        isS.setData(candles.map((c, i) => ind.series.bandar_intensity[i] ? { time: c.time, value: ind.series.bandar_intensity[i].value, color: ind.series.bandar_intensity[i].color } : null).filter(Boolean));
      } else if (pId === 'bandar_rotation' && isVisible('bandar_rotation') && ind.isVolumeAvailable) {
        const rp = nextPane++;
        activePanesRendered.push({ id: 'bandar_rotation', paneIdx: rp });
        const rotS = chart.addSeries(LightweightCharts.HistogramSeries, { title: 'Rotasi Vol' }, rp);
        rotS.setData(candles.map((c, i) => ind.series.bandar_rotation[i] ? { time: c.time, value: ind.series.bandar_rotation[i].value, color: ind.series.bandar_rotation[i].color } : null).filter(Boolean));
      } else if (pId === 'bandar_foreign' && isVisible('bandar_foreign') && ind.series.bandar_foreign.available) {
        const fp = nextPane++;
        activePanesRendered.push({ id: 'bandar_foreign', paneIdx: fp });
        const fsS = chart.addSeries(LightweightCharts.LineSeries, { color: '#2563EB', lineWidth: 1.8, title: 'Foreign Cum' }, fp);
        fsS.setData(ind.series.bandar_foreign.series.filter((f) => f.cumulative != null).map((f) => ({ time: f.time, value: f.cumulative })));
      }
    }

    const panes = chart.panes ? chart.panes() : [];
    if (panes[0]?.setStretchFactor) panes[0].setStretchFactor(3.4);
    for (let p = 1; p < panes.length; p++) if (panes[p]?.setStretchFactor) panes[p].setStretchFactor(1);

    // BR-12: Default recent comfortable visible range per timeframe, or focus exact Pattern Radar bar/date
    if (state.patternFocus && state.patternFocus.ticker === state.ticker) {
      const targetDate = String(state.patternFocus.dataDate || '');
      let focusIdx = candles.length - 1;
      let matchedDate = false;
      if (targetDate) {
        for (let ci = candles.length - 1; ci >= 0; ci--) {
          const cStr = typeof candles[ci].time === 'string'
            ? candles[ci].time.slice(0, 10)
            : new Date(Number(candles[ci].time) * 1000).toISOString().slice(0, 10);
          if (cStr <= targetDate) {
            focusIdx = ci;
            matchedDate = cStr === targetDate;
            break;
          }
        }
      }
      state.patternFocus.dateMatched = matchedDate;
      const zoomFrom = Math.max(0, focusIdx - 32);
      const zoomTo = Math.min(candles.length - 1 + 4, focusIdx + 18);
      chart.timeScale().setVisibleLogicalRange({ from: zoomFrom, to: zoomTo });
      if (state.patternFocus.breakout) {
        cs.createPriceLine({ price: Number(state.patternFocus.breakout), color: '#1E5288', lineWidth: 1.5, lineStyle: LightweightCharts.LineStyle.Dashed, title: 'KONFIRMASI POLA' });
      }
      if (state.patternFocus.invalidation) {
        cs.createPriceLine({ price: Number(state.patternFocus.invalidation), color: '#B4233C', lineWidth: 1.2, lineStyle: LightweightCharts.LineStyle.Dotted, title: 'INVALIDASI POLA' });
      }
    } else if (state.tradeFocus && state.tradeFocus.ticker === state.ticker) {
      const targetDate = String(state.tradeFocus.entryDate || '');
      let focusIdx = candles.length - 1;
      let matchedDate = false;
      if (targetDate) {
        for (let ci = candles.length - 1; ci >= 0; ci--) {
          const cStr = typeof candles[ci].time === 'string'
            ? candles[ci].time.slice(0, 10)
            : new Date(Number(candles[ci].time) * 1000).toISOString().slice(0, 10);
          if (cStr <= targetDate) {
            focusIdx = ci;
            matchedDate = cStr === targetDate;
            break;
          }
        }
      }
      state.tradeFocus.dateMatched = matchedDate;
      const zoomFrom = Math.max(0, focusIdx - 28);
      const zoomTo = Math.min(candles.length - 1 + 4, focusIdx + 24);
      chart.timeScale().setVisibleLogicalRange({ from: zoomFrom, to: zoomTo });
      if (state.tradeFocus.entryPrice) {
        cs.createPriceLine({ price: Number(state.tradeFocus.entryPrice), color: '#0E6650', lineWidth: 1.5, lineStyle: LightweightCharts.LineStyle.Solid, title: 'ENTRY REFERENSI' });
      }
      if (state.tradeFocus.initialSl) {
        cs.createPriceLine({ price: Number(state.tradeFocus.initialSl), color: '#B4233C', lineWidth: 1.3, lineStyle: LightweightCharts.LineStyle.Dashed, title: 'SL REFERENSI' });
      }
      if (state.tradeFocus.exitPrice) {
        cs.createPriceLine({ price: Number(state.tradeFocus.exitPrice), color: '#9A5B00', lineWidth: 1.3, lineStyle: LightweightCharts.LineStyle.Dotted, title: 'EXIT REFERENSI' });
      }
    } else if (state.catatanFocus && state.catatanFocus.ticker === state.ticker) {
      const winFrom = Math.max(0, candles.length - state.defaultVisibleBars);
      chart.timeScale().setVisibleLogicalRange({ from: winFrom, to: candles.length - 1 + 4 });
      if (state.showCatatanLines) {
        if (state.catatanFocus.zone_lo) cs.createPriceLine({ price: Number(state.catatanFocus.zone_lo), color: '#0E6650', lineWidth: 1.4, lineStyle: LightweightCharts.LineStyle.Dashed, title: 'PANTAU LO' });
        if (state.catatanFocus.zone_hi) cs.createPriceLine({ price: Number(state.catatanFocus.zone_hi), color: '#0E6650', lineWidth: 1.4, lineStyle: LightweightCharts.LineStyle.Dashed, title: 'PANTAU HI' });
        if (state.catatanFocus.tp1) cs.createPriceLine({ price: Number(state.catatanFocus.tp1), color: '#15803D', lineWidth: 1.6, lineStyle: LightweightCharts.LineStyle.Solid, title: 'TP1 ADMIN' });
        if (state.catatanFocus.tp2) cs.createPriceLine({ price: Number(state.catatanFocus.tp2), color: '#1E5288', lineWidth: 1.2, lineStyle: LightweightCharts.LineStyle.Dotted, title: 'TP2 ADMIN' });
        if (state.catatanFocus.risk_limit) cs.createPriceLine({ price: Number(state.catatanFocus.risk_limit), color: '#B4233C', lineWidth: 1.6, lineStyle: LightweightCharts.LineStyle.Solid, title: 'BATAS RISIKO' });
      }
    } else {
      const winFrom = Math.max(0, candles.length - state.defaultVisibleBars);
      chart.timeScale().setVisibleLogicalRange({ from: winFrom, to: candles.length - 1 + 2 });
    }
    renderPatternAndPlanSvg(hostEl, candles, ind, pat, effectivePlan, cs);
    renderPaneManagementBar(hostEl, activePanesRendered);
    if (activePineSpecs.size && pineRuntimeSupervisor) {
      root.ACChartWorkstation?.syncActivePineIndicators?.();
    }

    // BR-05: Dynamically recompute VPVR (POC/VAH/VAL) when visible logical range changes (80ms debounce)
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (state.activeLayers.has('vol_profile') && range) {
        if (vpvrTimer) clearTimeout(vpvrTimer);
        vpvrTimer = setTimeout(() => {
          const fromIdx = Math.max(0, Math.floor(range.from));
          const toIdx = Math.min(candles.length - 1, Math.ceil(range.to));
          const slice = candles.slice(fromIdx, toIdx + 1);
          if (slice.length && root.ACIndicatorsEngine?.computeVpvr) {
            const vpCfg = state.paramOverrides.vol_profile || {};
            state.dynamicVpvr = root.ACIndicatorsEngine.computeVpvr(slice, vpCfg.rows || 24, vpCfg.valueAreaPct || 70);
            renderPatternAndPlanSvg(hostEl, candles, ind, pat, effectivePlan, cs);
          }
        }, 80);
      }
      renderPatternAndPlanSvg(hostEl, candles, ind, pat, effectivePlan, cs);
    });
    const candleByKey = new Map();
    const rsiIdxByKey = new Map();
    let latestRsiVal = null;
    for (let ci = 0; ci < candles.length; ci++) {
      const k = root.ACDrawingEngine ? root.ACDrawingEngine.timeKey(candles[ci].time) : String(candles[ci].time);
      candleByKey.set(k, candles[ci]);
      const rVal = ind?.series?.rsi14?.[ci];
      if (rVal != null && Number.isFinite(rVal)) {
        rsiIdxByKey.set(k, rVal);
        latestRsiVal = rVal;
      }
    }
    let lastOhlcvRenderKey = '';
    const onCrosshair = (param) => {
      const k = param && param.time && root.ACDrawingEngine ? root.ACDrawingEngine.timeKey(param.time) : '__LATEST__';
      if (k === lastOhlcvRenderKey) return;
      lastOhlcvRenderKey = k;
      updateOhlcvStrip(hostEl, candles, param, ind, candleByKey, rsiIdxByKey, latestRsiVal);
    };
    chart.subscribeCrosshairMove(onCrosshair);

    if (drawSvg && root.ACDrawingEngine) {
      drawingSession = root.ACDrawingEngine.createSession({
        svgEl: drawSvg,
        chart,
        candleSeries: cs,
        candles,
        userId: state.userId,
        ticker: state.ticker,
        tf: state.tf,
        magnetEnabled: state.magnetEnabled,
        locked: state.drawLocked,
        hidden: state.drawHidden,
        replayCutoffEpochSec: state.replay.active ? getReplayCutoffCloseEpoch(candles) : null,
        onRequestNoteInput: (req) => openInlineNoteEditor(box, req),
        onChange: () => updateToolbarStates(hostEl)
      });
    }

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          if (mainChart === chart && !box.hidden && box.clientWidth > 0) {
            const h = box.clientHeight || 540;
            if (box.clientWidth !== lastMainBoxSize.w || h !== lastMainBoxSize.h) {
              lastMainBoxSize = { w: box.clientWidth, h };
              mainChart.applyOptions({ width: box.clientWidth, height: h });
              renderPatternAndPlanSvg(hostEl, candles, ind, pat, effectivePlan, cs);
              drawingSession?.render();
            }
          }
        });
        resizeObserver.observe(box);
      }

      updateOhlcvStrip(hostEl, candles, null, ind, candleByKey, rsiIdxByKey, latestRsiVal);
      renderInspectorContent(hostEl, candles, ind, pat, effectivePlan);
      updateToolbarStates(hostEl);
    };

    if (secondaryChartRaf) clearTimeout(secondaryChartRaf);
    secondaryChartRaf = setTimeout(() => {
      secondaryChartRaf = 0;
      runSecondaryStage();
    }, 28);
  }

  function openInlineNoteEditor(box, req) {
    box.querySelectorAll('.ac-cw-note-pop').forEach((n) => n.remove());
    const pop = document.createElement('div');
    pop.className = 'ac-cw-note-pop';
    const x = Math.max(8, Math.min((box.clientWidth || 600) - 260, Math.round(req?.coords?.x || 24)));
    const y = Math.max(8, Math.min((box.clientHeight || 420) - 52, Math.round(req?.coords?.y || 24)));
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    const defVal = req?.existingLabel || ('Catatan @ ' + Math.round(req?.pt?.price || 0));
    pop.innerHTML =
      `<input type="text" class="ac-input" maxlength="80" aria-label="Teks catatan harga" value="${escapeHtml(defVal)}">` +
      `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" data-note-act="save">Simpan</button>` +
      `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-note-act="cancel">Batal</button>`;
    box.appendChild(pop);
    const inp = pop.querySelector('input');
    const closePop = (commitFlag) => {
      const val = inp ? inp.value : '';
      pop.remove();
      if (commitFlag) req?.commit?.(val);
      else req?.cancel?.();
    };
    pop.querySelector('[data-note-act="save"]')?.addEventListener('click', () => closePop(true));
    pop.querySelector('[data-note-act="cancel"]')?.addEventListener('click', () => closePop(false));
    inp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); closePop(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(false); }
    });
    setTimeout(() => {
      if (inp) { inp.focus(); inp.select(); }
    }, 0);
  }

  function renderPaneManagementBar(hostEl, activePanes) {
    const bar = hostEl.querySelector('#acCwPaneBar');
    if (!bar) return;
    if (!activePanes.length) { bar.innerHTML = ''; return; }
    bar.innerHTML = '<strong>Pane Bawah:</strong> ' + activePanes.map((p) =>
      `<span class="ac-cw-seg" data-pane-item="${p.id}" style="padding:2px 6px; font-size:0.74rem; gap:4px; align-items:center;">` +
        `<span>${p.id.toUpperCase()}</span>` +
        `<button type="button" class="ac-cw-btn" style="min-height:24px;min-width:24px;padding:0 4px;" data-pane-act="up" data-pane="${p.id}" title="Geser Naik">↑</button>` +
        `<button type="button" class="ac-cw-btn" style="min-height:24px;min-width:24px;padding:0 4px;" data-pane-act="down" data-pane="${p.id}" title="Geser Turun">↓</button>` +
        `<button type="button" class="ac-cw-btn" style="min-height:24px;min-width:24px;padding:0 4px;" data-pane-act="collapse" data-pane="${p.id}" title="Ciutkan">${p.collapsed ? '▸' : '▾'}</button>` +
        `<button type="button" class="ac-cw-btn" style="min-height:24px;min-width:24px;padding:0 4px;" data-pane-act="solo" data-pane="${p.id}" aria-pressed="${state.soloPane === p.id}" title="Solo Pane">◈</button>` +
        `<button type="button" class="ac-cw-btn" style="min-height:24px;min-width:24px;padding:0 4px;" data-pane-act="remove" data-pane="${p.id}" title="Hapus Pane">×</button>` +
      `</span>`
    ).join('');

    bar.querySelectorAll('[data-pane-act]').forEach((b) => {
      b.addEventListener('click', () => {
        const act = b.getAttribute('data-pane-act'), id = b.getAttribute('data-pane');
        const idx = state.paneOrder.indexOf(id);
        if (act === 'up' && idx > 0) {
          [state.paneOrder[idx - 1], state.paneOrder[idx]] = [state.paneOrder[idx], state.paneOrder[idx - 1]];
        } else if (act === 'down' && idx >= 0 && idx < state.paneOrder.length - 1) {
          [state.paneOrder[idx + 1], state.paneOrder[idx]] = [state.paneOrder[idx], state.paneOrder[idx + 1]];
        } else if (act === 'collapse') {
          if (state.collapsedPanes.has(id)) state.collapsedPanes.delete(id); else state.collapsedPanes.add(id);
        } else if (act === 'solo') {
          state.soloPane = state.soloPane === id ? null : id;
        } else if (act === 'remove') {
          if (id === 'volume') state.activeLayers.delete('volume_bars'); else state.activeLayers.delete(id);
        }
        savePreferences();
        renderMainChart(hostEl);
      });
    });
  }

  function updateOhlcvStrip(hostEl, candles, param, ind, candleMap, rsiIdxMap, preLatestRsi) {
    const strip = hostEl.querySelector('#acCwOhlcvNums');
    if (!strip || !candles.length) return;
    const isIntraday = root.ACTimeframeUtils ? root.ACTimeframeUtils.isIntradayTf(state.tf) : ['5m', '15m', '30m', '1H'].includes(state.tf);
    let c = candles[candles.length - 1];
    let k = '';
    if (param && param.time && root.ACDrawingEngine) {
      k = root.ACDrawingEngine.timeKey(param.time);
      const hit = candleMap ? candleMap.get(k) : candles.find((x) => root.ACDrawingEngine.timeKey(x.time) === k);
      if (hit) c = hit;
    } else if (root.ACDrawingEngine) {
      k = root.ACDrawingEngine.timeKey(c.time);
    }
    const chg = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
    const wib = formatWibLabel(c.time, isIntraday);
    const volText = c.volume === null ? 'null' : (!state.meta?.isVolumeAvailable ? '0 (N/A)' : nfInt.format(c.volume));
    let rsiVal = rsiIdxMap && k ? rsiIdxMap.get(k) : null;
    if (rsiVal == null) {
      rsiVal = preLatestRsi != null ? preLatestRsi : (ind?.series?.rsi14?.filter((v) => v != null).slice(-1)[0] ?? null);
    }
    strip.innerHTML =
      `<span>${wib}</span>` +
      `<span>O: <strong>${nfInt.format(c.open)}</strong> H: <strong>${nfInt.format(c.high)}</strong> L: <strong>${nfInt.format(c.low)}</strong> C: <strong>${nfInt.format(c.close)}</strong> (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)</span>` +
      `<span>Vol: <strong>${volText}</strong></span>` +
      (rsiVal != null ? `<span>RSI: <strong>${rsiVal.toFixed(1)}</strong></span>` : '');
  }

  function formatDualBarHtml(c, isIntraday) {
    if (!c) return '-';
    const chg = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
    return `${formatWibLabel(c.time, isIntraday)} · O:${nfInt.format(c.open)} H:${nfInt.format(c.high)} L:${nfInt.format(c.low)} C:<strong>${nfInt.format(c.close)}</strong> (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)`;
  }

  async function renderDualCharts(hostEl, opts = {}) {
    const elA = hostEl.querySelector('#acCwDual1D'), elB = hostEl.querySelector('#acCwDual1H');
    if (!elA || !elB || !state.dualMode) return;
    destroyCharts();
    elA.innerHTML = '';
    elB.innerHTML = '';
    const myDualGen = ++state.dualRequestGen;
    if (dualFetchController) { try { dualFetchController.abort(); } catch (_) {} }
    dualFetchController = new AbortController();
    const signal = dualFetchController.signal;

    let w1d, w1h;
    try {
      [w1d, w1h] = await Promise.all([
        fetchCandlesCached(state.ticker, '1D', signal, opts),
        fetchCandlesCached(state.ticker, '1H', signal, opts)
      ]);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      return;
    }
    if (myDualGen !== state.dualRequestGen || !state.dualMode || !containerRef) return;

    const r1d = w1d?.data || {};
    const r1h = w1h?.data || {};
    let c1d = Array.isArray(r1d.candles) ? r1d.candles : [];
    let c1h = Array.isArray(r1h.candles) ? r1h.candles : [];
    if (state.replay.active && state.fullCandles.length) {
      const cutClose = getReplayCutoffCloseEpoch(getVisibleCandles());
      if (cutClose != null && root.ACTimeframeUtils?.getBarCloseEpochSec) {
        c1d = c1d.filter((c) => root.ACTimeframeUtils.getBarCloseEpochSec(c, '1D') <= cutClose);
        c1h = c1h.filter((c) => root.ACTimeframeUtils.getBarCloseEpochSec(c, '1H') <= cutClose);
      }
    }
    state.dualStats = {
      c1dLen: c1d.length,
      c1hLen: c1h.length,
      max1DDate: c1d.length ? c1d[c1d.length - 1].time : null,
      max1HCloseEpoch: c1h.length && root.ACTimeframeUtils?.getBarCloseEpochSec ? root.ACTimeframeUtils.getBarCloseEpochSec(c1h[c1h.length - 1], '1H') : null
    };
    const pal = palette();
    const wA = elA.clientWidth || 380;
    const hA = Math.max(240, elA.clientHeight || 480);
    const wB = elB.clientWidth || 380;
    const hB = Math.max(240, elB.clientHeight || 480);
    dualChartA = LightweightCharts.createChart(elA, buildChartOptions(pal, false, wA, hA));
    dualChartB = LightweightCharts.createChart(elB, buildChartOptions(pal, true, wB, hB));
    const sA = dualChartA.addSeries(LightweightCharts.CandlestickSeries, { upColor: pal.up, downColor: pal.down, wickUpColor: pal.up, wickDownColor: pal.down, borderVisible: false });
    const sB = dualChartB.addSeries(LightweightCharts.CandlestickSeries, { upColor: pal.up, downColor: pal.down, wickUpColor: pal.up, wickDownColor: pal.down, borderVisible: false });
    dualSeriesA = sA; dualSeriesB = sB;
    dualCandlesA = c1d; dualCandlesB = c1h;
    sA.setData(c1d.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    sB.setData(c1h.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));

    const dByDate = new Map();
    for (const c of c1d) {
      const k = root.ACTimeframeUtils ? root.ACTimeframeUtils.normalizeChartTime(c.time)?.dateKey : String(c.time).slice(0, 10);
      if (k) dByDate.set(k, c);
    }
    const first1HByDate = new Map();
    const h1ByKey = new Map();
    for (const c of c1h) {
      const dStr = root.ACTimeframeUtils.normalizeChartTime(c.time).dateKey;
      if (!first1HByDate.has(dStr)) first1HByDate.set(dStr, c);
      if (root.ACDrawingEngine) h1ByKey.set(root.ACDrawingEngine.timeKey(c.time), c);
    }

    const head1D = hostEl.querySelector('#acCwDual1DOhlcv');
    const head1H = hostEl.querySelector('#acCwDual1HOhlcv');
    if (head1D) head1D.innerHTML = c1d.length ? formatDualBarHtml(c1d[c1d.length - 1], false) : 'Data 1D kosong';
    if (head1H) head1H.innerHTML = c1h.length ? formatDualBarHtml(c1h[c1h.length - 1], true) : 'Data 1H tidak tersedia';

    let lock = false;
    dualChartB.subscribeCrosshairMove((p) => {
      if (lock) return;
      if (p?.time && root.ACDrawingEngine) {
        const hit1H = h1ByKey.get(root.ACDrawingEngine.timeKey(p.time));
        if (hit1H && head1H) head1H.innerHTML = formatDualBarHtml(hit1H, true);
      }
      if (!p?.time) return;
      lock = true;
      const dStr = root.ACTimeframeUtils.normalizeChartTime(p.time)?.dateKey;
      const match = dStr ? dByDate.get(dStr) : null;
      if (match) {
        dualChartA.setCrosshairPosition(match.close, match.time, sA);
        if (head1D) head1D.innerHTML = formatDualBarHtml(match, false);
        state.dualSync.count++;
        state.dualSync.syncedTime1D = match.time;
        state.dualSync.syncedPrice1D = match.close;
      }
      lock = false;
    });
    dualChartA.subscribeCrosshairMove((p) => {
      if (lock) return;
      if (p?.time) {
        const dStrSelf = root.ACTimeframeUtils.normalizeChartTime(p.time)?.dateKey;
        const selfBar = dStrSelf ? dByDate.get(dStrSelf) : null;
        if (selfBar && head1D) head1D.innerHTML = formatDualBarHtml(selfBar, false);
      }
      if (!p?.time) return;
      lock = true;
      const dStr = root.ACTimeframeUtils.normalizeChartTime(p.time)?.dateKey;
      const match = dStr ? first1HByDate.get(dStr) : null;
      if (match) {
        dualChartB.setCrosshairPosition(match.close, match.time, sB);
        if (head1H) head1H.innerHTML = formatDualBarHtml(match, true);
        state.dualSync.count++;
        state.dualSync.syncedTime1H = match.time;
        state.dualSync.syncedPrice1H = match.close;
      }
      lock = false;
    });

    const vis1D = computeInitialVisibleBars(wA, '1D', c1d.length);
    const vis1H = computeInitialVisibleBars(wB, '1H', c1h.length);
    if (c1d.length) dualChartA.timeScale().setVisibleLogicalRange({ from: Math.max(0, c1d.length - vis1D), to: c1d.length + 1 });
    if (c1h.length) dualChartB.timeScale().setVisibleLogicalRange({ from: Math.max(0, c1h.length - vis1H), to: c1h.length + 1 });

    // Populate top OHLCV strip + Inspector Panel in Dual Mode so sidebar is never blank
    const primaryBars = c1d.length ? c1d : getVisibleCandles();
    if (primaryBars.length && root.ACIndicatorsEngine && root.ACPatternsEngine) {
      const ind1D = root.ACIndicatorsEngine.computeAll(primaryBars, { tf: '1D', visibleSlice: primaryBars.slice(-vis1D), activeLayers: state.activeLayers });
      const pat1D = root.ACPatternsEngine.analyzeAll(primaryBars, { tf: '1D', rsiSeries: ind1D.series.rsi14, maxSr: 3, activeFamilies: state.activePatterns });
      updateOhlcvStrip(hostEl, primaryBars, null, ind1D);
      renderInspectorContent(hostEl, primaryBars, ind1D, pat1D, getEffectivePlan(primaryBars));
    }
    if (activePineSpecs.size && pineRuntimeSupervisor) {
      Array.from(activePineSpecs.values()).forEach((sp) => {
        if (pineHiddenInstances.has(sp.instanceId)) return;
        root.ACChartWorkstation?.renderPineOnDualChart?.('1D', pineRuntimeSupervisor, sp.instanceId, sp);
        root.ACChartWorkstation?.renderPineOnDualChart?.('1H', pineRuntimeSupervisor, sp.instanceId, sp);
      });
    }

    requestAnimationFrame(() => resizeChartsToContainer());
    setTimeout(() => resizeChartsToContainer(), 80);
    const dualWrap = hostEl.querySelector('#acCwDualWrap');
    if (dualWrap && typeof ResizeObserver !== 'undefined') {
      dualResizeObserver = new ResizeObserver(() => resizeChartsToContainer());
      dualResizeObserver.observe(dualWrap);
    }
  }

  function renderInspectorContent(hostEl, candles, ind, pat, p) {
    const insp = hostEl.querySelector('#acCwInspectorCards') || hostEl.querySelector('#acCwInspectorBody');
    if (!insp) return;

    let sizingHtml = '';
    if (p?.planAvailable && !p.sizingEnabled) {
      sizingHtml =
        `<div style="margin-top:8px; padding:7px 9px; border-radius:6px; background:var(--ac-warn-soft); color:var(--ac-warn); font-size:0.75rem;" data-testid="sizing-disabled-notice">` +
          `<strong>Kalkulator Ukuran Posisi Dinonaktifkan (${p.actionabilityState || 'STALE'}):</strong> ` +
          `${p.actionabilityReason || 'Rencana historis/tidak siap tidak dihitung untuk eksekusi langsung.'}` +
        `</div>` +
        `<div style="margin-top:6px;"><label style="font-size:0.72rem;display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="cwShowHistPlanChk" ${state.showHistoricalPlanLines ? 'checked' : ''}>Tampilkan garis level historis pada kanvas</label></div>`;
    } else if (p?.planAvailable && p.sizingEnabled && root.ACSizing) {
      const sz = root.ACSizing.computePostCostSizing({
        modalIdr: state.sizingModalIdr,
        riskPct: state.sizingRiskPct,
        isFca: Boolean(p.isFca),
        entryPrice: p.entryHigh,
        stopLossPrice: p.stopLoss,
        takeProfitPrice: p.tp1
      });
      sizingHtml =
        `<div class="ac-cw-sizing-inputs">` +
          `<label style="font-size:0.75rem;">Modal (Rp)<input type="number" id="cwSizeModal" value="${state.sizingModalIdr}" step="1000000"></label>` +
          `<label style="font-size:0.75rem;">Risiko (%)<input type="number" id="cwSizeRisk" value="${state.sizingRiskPct}" step="0.25" min="0.25" max="10"></label>` +
        `</div>` +
        (sz.valid
          ? `<div style="margin-top:6px; font-size:0.78rem; font-family:var(--ac-font-mono);">Ukuran: <strong>${sz.recommendedLots} lot</strong> (${nfInt.format(sz.recommendedLots * 100)} lbr) · Nilai: <strong>Rp ${nfInt.format(Math.round(sz.estimatedBuyValueIdr))}</strong> · Est. Risiko SL: <strong>Rp ${nfInt.format(Math.round(sz.estimatedStopLossRiskIdr))}</strong> (${sz.constraint})</div>`
          : `<div style="margin-top:6px; font-size:0.78rem;">${sz.reason}</div>`);
    }

    const planHtml = p?.planAvailable
      ? `<div style="font-size:0.74rem; color:var(--ac-ink-2); margin-bottom:6px; display:flex; flex-wrap:wrap; gap:4px; align-items:center;">` +
          `<span class="ac-pill ${p.isOfficialSsot ? 'ac-pill-info' : 'ac-pill-warn'}">${p.isOfficialSsot ? 'Rencana Trading Resmi' : 'Estimasi ATR (Non-Sinyal)'}</span> ` +
          `<span class="ac-pill ${p.actionable ? 'ac-pill-ok' : 'ac-pill-warn'}" data-testid="plan-actionability-badge">${p.actionabilityState || (p.freshness?.isStale ? 'STALE' : 'ACTIVE')}</span>` +
          (p.signalId ? `<span style="font-family:var(--ac-font-mono);">${p.signalId}</span>` : '') +
        `</div>` +
        `<div class="ac-cw-plan-grid">` +
          `<div>Entry Zone</div><div><strong>${nfInt.format(p.entryLow)} - ${nfInt.format(p.entryHigh)}</strong></div>` +
          `<div>Stop Loss</div><div class="ac-cw-neg-val"><strong>${nfInt.format(p.stopLoss)}</strong></div>` +
          `<div>Target 1 (TP1)</div><div class="ac-cw-pos-val"><strong>${nfInt.format(p.tp1)} (1:${p.rrTp1})</strong></div>` +
          (p.tp2 ? `<div>Target 2 (TP2)</div><div class="ac-cw-pos-val"><strong>${nfInt.format(p.tp2)} (1:${p.rrTp2 || '-'})</strong></div>` : '') +
          `<div>Fraksi Tick</div><div><strong>Rp ${p.tickSize}</strong></div>` +
          `<div>Tanggal / Status</div><div><strong>${p.signalDate || '-'} (${p.actionabilityState || (p.freshness?.isStale ? 'STALE' : 'OK')})</strong></div>` +
        `</div>` +
        (p.adjustedExecutionLevels ? `<div style="margin-top:4px; font-size:0.71rem; color:var(--ac-ink-3);">Level Eksekusi Terkoreksi Fraksi: Beli Rp ${nfInt.format(p.adjustedExecutionLevels.entryExecTick)}, SL Rp ${nfInt.format(p.adjustedExecutionLevels.stopLossTick)}, TP1 Rp ${nfInt.format(p.adjustedExecutionLevels.tp1Tick)}</div>` : '') +
        (p.horizonMismatchWarning ? `<div style="margin-top:6px; padding:5px 7px; border-radius:5px; background:var(--ac-warn-soft); color:var(--ac-warn); font-size:0.75rem;">${p.horizonMismatchWarning}</div>` : '') +
        sizingHtml +
        `<div style="margin-top:6px; font-size:0.72rem; color:var(--ac-ink-3);">${p.disclaimer || 'Stop loss bukan jaminan kerugian maksimum.'}</div>`
      : `<p style="font-size:0.8125rem; color:var(--ac-ink-2); margin:0;" data-testid="plan-unavailable-reason">${p?.investorHonorMessage || p?.message || p?.disclaimer || p?.reason || 'PLAN_UNAVAILABLE'}</p>`;

    // Deduplicate repeated identical pattern occurrences (e.g. multiple Bullish FVG) while preserving recency & count
    const dedupMap = new Map();
    for (const item of pat.ledger) {
      const k = `${item.name}|${item.status}`;
      const existing = dedupMap.get(k);
      if (!existing) {
        dedupMap.set(k, { ...item, repeatCount: 1 });
      } else {
        existing.repeatCount += 1;
        if ((item.availabilityIndex ?? 0) > (existing.availabilityIndex ?? 0)) {
          const cnt = existing.repeatCount;
          Object.assign(existing, item, { repeatCount: cnt });
        }
      }
    }
    const dedupLedger = Array.from(dedupMap.values());
    const ledgerHtml = dedupLedger.slice(0, 10).map((item) =>
      `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-pat-focus="${item.uid}" data-pat-idx="${item.availabilityIndex ?? candles.length - 1}" style="width:100%; height:auto; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px; padding:5px 7px; white-space:normal;">` +
        `<span style="text-align:left; min-width:0; flex:1 1 auto; white-space:normal; line-height:1.25; overflow-wrap:anywhere;"><strong>${item.name}</strong>${item.repeatCount > 1 ? ` <span class="ac-pill ac-pill-neutral" style="padding:1px 5px;font-size:0.65rem;">${item.repeatCount}x</span>` : ''} <span style="font-size:0.7rem;color:var(--ac-ink-3);">Skor ${item.heuristicScore}</span></span>` +
        `<span class="ac-pill ${item.status === 'CONFIRMED' ? 'ac-pill-ok' : item.status === 'INVALIDATED' ? 'ac-pill-bad' : 'ac-pill-warn'}">${item.status}</span>` +
      `</button>`
    ).join('') || '<div style="font-size:0.8rem; color:var(--ac-ink-3);">Tidak ada pola aktif terfilter.</div>';

    const guards = [];
    if (!state.meta?.isVolumeAvailable) guards.push('Volume positif 0 (Indikator volume dinonaktifkan)');
    if (['5m', '15m', '30m', '1H'].includes(state.tf)) guards.push('Foreign Flow hanya sah dengan seri 1D aktual');
    if (state.activeLayers.has('vol_profile') && !state.meta?.isVolumeAvailable) guards.push('VPVR tidak tersedia tanpa volume');
    guards.push(`Sumber: ${state.meta?.source || 'Basis Data BEI'}`);

    insp.innerHTML =
      `<div class="ac-cw-card" id="cwTradingPlanCard">` +
        `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;"><h2>Rencana Trading</h2><label style="font-size:0.72rem;display:flex;align-items:center;gap:4px;"><input type="checkbox" id="cwExpPlanChk" ${state.experimentalPlan ? 'checked' : ''}>Estimasi ATR</label></div>` +
        planHtml +
      `</div>` +
      `<div class="ac-cw-card" id="cwPatternLedgerCard">` +
        `<h2>Buku Besar Pola (${pat.ledger.length}/${pat.allLedgerCount})</h2>` +
        `<div style="font-size:0.72rem; color:var(--ac-ink-3); margin-bottom:6px;">Skor = heuristik struktural kausal (bukan peluang profit). Klik untuk fokus bar.</div>` +
        ledgerHtml +
      `</div>` +
      `<div class="ac-cw-card"><h2>Transparansi &amp; Validitas BEI</h2><div style="font-size:0.76rem; color:var(--ac-ink-2);">${guards.join(' · ')}</div></div>` +
      `<div class="ac-cw-card"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwSiMataToggleBtn" style="width:100%;">Bantuan Edukasi Si Mata</button>` +
        (state.siMataNoteOpen ? `<p style="font-size:0.78rem; color:var(--ac-ink-2); margin:8px 0 0;">Si Mata (on-demand): VPVR memakai aproksimasi typical-price OHLCV. R:R minimal 1:1,5 tetap tunduk pada risiko gap-down pembukaan BEI.</p>` : '') +
      `</div>`;

    insp.querySelector('#cwExpPlanChk')?.addEventListener('change', async (e) => {
      state.experimentalPlan = e.target.checked;
      await redrawAll();
    });
    insp.querySelector('#cwShowHistPlanChk')?.addEventListener('change', (e) => {
      state.showHistoricalPlanLines = e.target.checked;
      renderMainChart(hostEl);
    });
    insp.querySelector('#cwSizeModal')?.addEventListener('change', (e) => {
      state.sizingModalIdr = Math.max(100000, Number(e.target.value) || 50000000);
      renderInspectorContent(hostEl, candles, ind, pat, p);
    });
    insp.querySelector('#cwSizeRisk')?.addEventListener('change', (e) => {
      state.sizingRiskPct = Math.max(0.25, Math.min(10, Number(e.target.value) || 1));
      renderInspectorContent(hostEl, candles, ind, pat, p);
    });
    insp.querySelectorAll('[data-pat-focus]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.getAttribute('data-pat-idx')) || candles.length - 1;
        state.focusedPatternUid = b.getAttribute('data-pat-focus');
        if (mainChart) {
          const from = Math.max(0, idx - 35);
          const to = Math.min(candles.length - 1, idx + 15);
          mainChart.timeScale().setVisibleLogicalRange({ from, to });
          hostEl.querySelector('#acCwPatternFocusBadge')?.setAttribute('data-focused', state.focusedPatternUid);
        }
      });
    });
    insp.querySelector('#cwSiMataToggleBtn')?.addEventListener('click', () => {
      state.siMataNoteOpen = !state.siMataNoteOpen;
      renderInspectorContent(hostEl, candles, ind, pat, p);
    });
  }

  function renderIndicatorManagerHtml() {
    if (!state.indManagerOpen) return '';
    const cats = ['Semua', 'Level & Area', 'Tren & EMA', 'Volume', 'Osilator', 'Intraday & Volatilitas', 'Bandar Metrics', '9 Pola Otomatis'];
    const q = state.indSearch.trim().toLowerCase();
    const isPatternCat = state.indCategory === '9 Pola Otomatis';

    const indList = root.ACIndicatorsEngine.INDICATOR_CATALOG.filter((it) => {
      if (state.indCategory !== 'Semua' && it.group !== state.indCategory) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.id.toLowerCase().includes(q)) return false;
      return true;
    });

    const capLabelMap = { COMPLETE: 'Lengkap', PARTIAL: 'Parsial', EXPERIMENTAL: 'Eksperimental', INTRADAY: 'Intraday' };
    const parityLabelMap = { EXISTING_PARITY: 'Standar', PROPOSED: 'Lanjutan', DEFERRED: 'Butuh Feed Broker' };

    const bodyHtml = isPatternCat
      ? root.ACPatternsEngine.PATTERN_FAMILIES.map((f) =>
          `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--ac-border-hairline);font-size:0.8125rem;">` +
            `<label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input type="checkbox" data-cw-pat="${f.id}" ${state.activePatterns.has(f.id) ? 'checked' : ''} style="width:16px;height:16px;"><span><strong>${f.name}</strong></span></label>` +
            `<span class="ac-pill ${f.capability === 'COMPLETE' ? 'ac-pill-ok' : 'ac-pill-warn'}">${capLabelMap[f.capability] || 'Standar'}</span>` +
          `</div>`
        ).join('')
      : indList.map((it) => {
          const active = state.activeLayers.has(it.id);
          const hidden = state.hiddenLayers.has(it.id);
          const fav = state.favorites.has(it.id);
          const pDef = it.defaultParams || {};
          const pCur = state.paramOverrides[it.id] || {};
          const paramKeys = Object.keys(pDef).filter((k) => k !== 'color');
          const unavail = it.parityClass === 'DEFERRED';
          const tierLabel = parityLabelMap[it.parityClass] || 'Standar';
          return `<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--ac-border-hairline);font-size:0.8rem;" data-ind-row="${it.id}">` +
            `<div style="display:flex;align-items:center;gap:6px;">` +
              `<button type="button" class="ac-cw-btn" data-ind-fav="${it.id}" style="min-height:28px;min-width:28px;padding:0;" aria-label="Favorit ${it.name}">${fav ? '★' : '☆'}</button>` +
              `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;">` +
                `<input type="checkbox" data-cw-ind="${it.id}" ${active ? 'checked' : ''} ${unavail ? 'disabled' : ''} style="width:16px;height:16px;">` +
                `<span><strong>${it.name}</strong> <span class="ac-pill ${unavail ? 'ac-pill-warn' : 'ac-pill-neutral'}">${tierLabel}</span></span>` +
              `</label>` +
            `</div>` +
            `<div style="display:flex;align-items:center;gap:6px;">` +
              (active ? `<button type="button" class="ac-cw-btn" data-ind-eye="${it.id}" style="min-height:28px;padding:2px 7px;">${hidden ? 'Tampilkan' : 'Sembunyi'}</button>` : '') +
              (active && it.configurable && paramKeys.length
                ? paramKeys.map((pk) => `<label style="font-size:0.72rem;">${pk}<input type="number" data-ind-param="${it.id}:${pk}" value="${pCur[pk] ?? pDef[pk]}" style="width:54px;margin-left:3px;padding:2px 4px;border:1px solid var(--ac-border-control);border-radius:4px;"></label>`).join('')
                : '') +
              (active && pDef.color ? `<input type="color" data-ind-color="${it.id}" value="${pCur.color || pDef.color}" aria-label="Warna ${it.name}" style="width:28px;height:26px;padding:0;border:none;background:none;">` : '') +
              (active ? `<button type="button" class="ac-cw-btn" data-ind-remove="${it.id}" style="min-height:28px;padding:2px 7px;">×</button>` : '') +
            `</div>` +
          `</div>`;
        }).join('');

    let pineSectionHtml = '';
    if (isPineFeatureEnabled()) {
      const store = root.ACPineLibraryStore;
      const acct = state.userId || 'anon';
      const savedScripts = store ? store.listScripts(acct) : [];
      const activeSpecs = Array.from(activePineSpecs.values());
      const activeRows = activeSpecs.map((sp) => {
        const isHidden = pineHiddenInstances.has(sp.instanceId);
        const isSetOpen = pineInstanceSettingsOpen.has(sp.instanceId);
        const schema = store ? store.parseInputSchema(sp.code) : [];
        const settingsHtml = isSetOpen
          ? `<div style="width:100%;margin-top:6px;padding:8px;background:var(--ac-bg-subtle,rgba(0,0,0,0.03));border-radius:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;" data-pine-settings="${escapeHtml(sp.instanceId)}">` +
              (schema.length
                ? schema.map((f) => {
                    const fKey = f.key || f.title || f.id;
                    const curVal = sp.inputs && Object.prototype.hasOwnProperty.call(sp.inputs, fKey) ? sp.inputs[fKey] : f.defaultValue;
                    if (f.type === 'bool') {
                      return `<label style="display:flex;align-items:center;gap:4px;font-size:0.75rem;"><input type="checkbox" data-pine-in="${escapeHtml(sp.instanceId)}::${escapeHtml(fKey)}" data-pine-type="bool" ${curVal ? 'checked' : ''}><span>${escapeHtml(f.title)}</span></label>`;
                    }
                    if (f.options && f.options.length) {
                      return `<label style="display:flex;align-items:center;gap:4px;font-size:0.75rem;"><span>${escapeHtml(f.title)}</span><select data-pine-in="${escapeHtml(sp.instanceId)}::${escapeHtml(fKey)}" data-pine-type="${escapeHtml(f.type)}" style="padding:2px 5px;border:1px solid var(--ac-border-control);border-radius:4px;">${f.options.map((o) => `<option value="${escapeHtml(o)}" ${String(curVal) === String(o) ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select></label>`;
                    }
                    const inpType = (f.type === 'int' || f.type === 'float') ? 'number' : (f.type === 'color' ? 'color' : 'text');
                    const stepAttr = f.type === 'float' ? 'step="any"' : (f.type === 'int' ? 'step="1"' : '');
                    const minAttr = f.min !== null ? `min="${f.min}"` : '';
                    const maxAttr = f.max !== null ? `max="${f.max}"` : '';
                    return `<label style="display:flex;align-items:center;gap:4px;font-size:0.75rem;"><span>${escapeHtml(f.title)}</span><input type="${inpType}" ${stepAttr} ${minAttr} ${maxAttr} data-pine-in="${escapeHtml(sp.instanceId)}::${escapeHtml(fKey)}" data-pine-type="${escapeHtml(f.type)}" value="${escapeHtml(curVal)}" style="width:${inpType === 'color' ? '32px' : '72px'};padding:2px 5px;border:1px solid var(--ac-border-control);border-radius:4px;"></label>`;
                  }).join('') +
                  `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" data-pine-apply-in="${escapeHtml(sp.instanceId)}">Terapkan</button>` +
                  `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-pine-reset-in="${escapeHtml(sp.instanceId)}">Reset Default</button>` +
                  `<span class="ac-pine-in-err" data-pine-in-err="${escapeHtml(sp.instanceId)}" style="color:#b91c1c;font-size:0.75rem;"></span>`
                : `<span style="font-size:0.75rem;color:var(--ac-text-muted);">Tidak ada parameter input.* pada skrip ini.</span>`) +
            `</div>`
          : '';
        return `<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--ac-border-hairline);font-size:0.8rem;" data-pine-active-row="${escapeHtml(sp.instanceId)}">` +
          `<div><strong>${escapeHtml(sp.title)}</strong> <span class="ac-pill ac-pill-ok">Aktif</span></div>` +
          `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">` +
            `<button type="button" class="ac-cw-btn" data-pine-eye="${escapeHtml(sp.instanceId)}" style="min-height:28px;padding:2px 7px;">${isHidden ? 'Tampilkan' : 'Sembunyi'}</button>` +
            `<button type="button" class="ac-cw-btn" data-pine-cfg="${escapeHtml(sp.instanceId)}" aria-expanded="${isSetOpen}" style="min-height:28px;padding:2px 7px;">Pengaturan</button>` +
            `<button type="button" class="ac-cw-btn" data-pine-edit-inst="${escapeHtml(sp.instanceId)}" style="min-height:28px;padding:2px 7px;">Buka di Editor</button>` +
            `<button type="button" class="ac-cw-btn" data-pine-rm="${escapeHtml(sp.instanceId)}" aria-label="Hapus ${escapeHtml(sp.title)}" style="min-height:28px;padding:2px 7px;">×</button>` +
          `</div>` +
          settingsHtml +
        `</div>`;
      }).join('');

      const savedRows = store
        ? (savedScripts.length
            ? savedScripts.map((s) =>
                `<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--ac-border-hairline);font-size:0.8rem;" data-pine-saved-row="${escapeHtml(s.scriptId)}">` +
                  `<div><strong>${escapeHtml(s.name)}</strong> <span class="ac-pill ac-pill-neutral">rev ${Number(s.revision) || 1}</span></div>` +
                  `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">` +
                    `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-pine-add-lib="${escapeHtml(s.scriptId)}">+ Tambah ke Chart</button>` +
                    `<button type="button" class="ac-cw-btn" data-pine-open-lib="${escapeHtml(s.scriptId)}" style="min-height:28px;padding:2px 7px;">Edit</button>` +
                    `<button type="button" class="ac-cw-btn" data-pine-dup-lib="${escapeHtml(s.scriptId)}" style="min-height:28px;padding:2px 7px;">Duplikat</button>` +
                    `<button type="button" class="ac-cw-btn" data-pine-del-lib="${escapeHtml(s.scriptId)}" style="min-height:28px;padding:2px 7px;">Hapus</button>` +
                  `</div>` +
                `</div>`
              ).join('')
            : `<div style="font-size:0.78rem;color:var(--ac-text-muted);padding:4px 0;">Belum ada skrip Pine tersimpan untuk akun ini.</div>`)
        : `<div style="font-size:0.78rem;color:var(--ac-text-muted);padding:4px 0;">Memuat Indikator Saya (Pine)...</div>`;

      const libHealth = store ? store.getLibraryHealth(acct) : { ok: true, corrupt: false };
      const corruptBanner = libHealth.corrupt
        ? `<div style="padding:6px 8px;margin-bottom:6px;border:1px solid #b91c1c;border-radius:6px;font-size:0.78rem;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;" data-pine-corrupt-banner="1">` +
            `<span>Data library lokal rusak (${escapeHtml(libHealth.error)}). Backup mentah dipertahankan.</span>` +
            `<span style="display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwPineExportCorruptBtn">Ekspor Backup</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwPineResetCorruptBtn">Reset Library</button></span>` +
          `</div>`
        : '';

      pineSectionHtml =
        `<div class="ac-cw-pine-lib-sec" id="acCwPineMyIndicators" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--ac-border-hairline);">` +
          `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">` +
            `<strong>Indikator Saya (Pine)</strong>` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="cwPineOpenEditorFromMgrBtn">+ Editor Pine</button>` +
          `</div>` +
          corruptBanner +
          (activeRows ? `<div style="margin-bottom:6px;">${activeRows}</div>` : '') +
          `<div>${savedRows}</div>` +
        `</div>`;
    }

    return `<section class="ac-cw-ind-modal" id="acCwIndModal" role="dialog" aria-label="Indicator Manager dan Pengatur Pola">` +
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">` +
        `<strong>Indicator &amp; Pattern Manager (Konfigurasi Live)</strong>` +
        `<div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwIndProClassicBtn" title="Aktifkan semua 15 indikator Pro lengkap">Pro Klasik (15)</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwIndResetBtn">Reset Default</button><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="cwIndCloseBtn">Selesai</button></div>` +
      `</div>` +
      `<div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">` +
        `<input type="search" class="ac-input" id="cwIndSearchInp" value="${state.indSearch.replace(/"/g, '&quot;')}" placeholder="Cari RSI, VWAP, MACD, Supertrend, LPM..." style="flex:1;min-width:180px;">` +
      `</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">` +
        cats.map((c) => `<button type="button" class="ac-cw-btn" data-ind-cat="${c}" aria-pressed="${state.indCategory === c}">${c}</button>`).join('') +
      `</div>` +
      `<div>${bodyHtml}</div>` +
      pineSectionHtml +
    `</section>`;
  }

  function updateToolbarStates(hostEl) {
    if (!hostEl) return;
    hostEl.querySelectorAll('[data-cw-tf]').forEach((b) => b.setAttribute('aria-pressed', b.getAttribute('data-cw-tf') === state.tf ? 'true' : 'false'));
    hostEl.querySelectorAll('[data-cw-mode]').forEach((b) => b.setAttribute('aria-pressed', b.getAttribute('data-cw-mode') === state.mode ? 'true' : 'false'));
    const delBtn = hostEl.querySelector('#cwDeleteDrawBtn');
    if (drawingSession) {
      const ds = drawingSession.getState();
      hostEl.querySelectorAll('[data-cw-tool]').forEach((b) => b.setAttribute('aria-pressed', b.getAttribute('data-cw-tool') === ds.activeTool ? 'true' : 'false'));
      hostEl.querySelector('#cwMagnetBtn')?.setAttribute('aria-pressed', ds.magnetEnabled ? 'true' : 'false');
      hostEl.querySelector('#cwLockDrawBtn')?.setAttribute('aria-pressed', ds.locked ? 'true' : 'false');
      hostEl.querySelector('#cwHideDrawBtn')?.setAttribute('aria-pressed', ds.hidden ? 'true' : 'false');
      if (delBtn) delBtn.disabled = !ds.selectedId || ds.locked;
    } else if (delBtn) {
      delBtn.disabled = true;
    }
  }

  async function switchTimeframe(nextTf) {
    state.tf = root.ACTimeframeUtils ? (root.ACTimeframeUtils.normalizeTimeframe(nextTf) || nextTf) : nextTf;
    state.replay.active = false;
    state.preservedRangeOnce = null;
    await redrawAll();
  }

  async function ensureChartVendorLoaded() {
    if (!root.LightweightCharts && root.ACVendorLoader && root.ACVendorLoader.loadLightweightCharts) {
      await root.ACVendorLoader.loadLightweightCharts();
    }
  }

  function renderFocusBanners(hostEl) {
    const slot = hostEl.querySelector('#cwFocusBannersHost');
    if (!slot) return;
    const parts = [];
    if (state.patternFocus && state.patternFocus.ticker === state.ticker) {
      parts.push(
        `<div class="ac-disclosure-bar" data-testid="cw-pattern-focus-banner" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0;">` +
          `<span><strong>Fokus Pola Radar:</strong> ${escapeHtml(state.patternFocus.patternName)} (${escapeHtml(state.patternFocus.patternId)}) · Tanggal Snapshot ${escapeHtml(state.patternFocus.dataDate || '-')} ${state.patternFocus.dateMatched === false ? '· Tanggal di luar rentang candle terarsip, difokuskan ke bar terdekat' : '· Garis Konfirmasi & Invalidasi aktif'}</span>` +
          `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwClearPatternFocusBtn">Tutup Fokus Pola</button>` +
        `</div>`
      );
    }
    if (state.tradeFocus && state.tradeFocus.ticker === state.ticker) {
      parts.push(
        `<div class="ac-disclosure-bar" data-testid="cw-trade-focus-banner" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0;">` +
          `<span><strong>Fokus Riwayat Trade:</strong> Masuk ${escapeHtml(state.tradeFocus.entryDate || '-')} @ Rp ${escapeHtml(state.tradeFocus.entryPrice)} | Keluar ${escapeHtml(state.tradeFocus.exitDate || '-')} @ Rp ${escapeHtml(state.tradeFocus.exitPrice)} (${escapeHtml(state.tradeFocus.exitReason || '-')})</span>` +
          `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwClearTradeFocusBtn">Tutup Fokus Trade</button>` +
        `</div>`
      );
    }
    if (state.catatanFocus && state.catatanFocus.ticker === state.ticker) {
      parts.push(
        `<div class="ac-ca-chart-banner" id="catatanAdminChartBanner" data-testid="catatan-admin-chart-banner">` +
          `<span><strong>Catatan Admin (${escapeHtml(state.catatanFocus.strategy || 'DayTrade')} · ${escapeHtml(state.catatanFocus.status)}):</strong> Pantau Rp ${nfInt.format(state.catatanFocus.zone_lo || 0)} - Rp ${nfInt.format(state.catatanFocus.zone_hi || 0)} · TP1 Rp ${nfInt.format(state.catatanFocus.tp1 || 0)} · Batas Risiko Rp ${nfInt.format(state.catatanFocus.risk_limit || 0)}</span>` +
          `<div style="display:flex;gap:6px;flex-wrap:wrap;">` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="caBannerToggleLinesBtn">${state.showCatatanLines ? 'Sembunyikan Garis' : 'Tampilkan Garis'}</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwClearCatatanFocusBtn">Tutup Catatan</button>` +
          `</div>` +
        `</div>`
      );
    }
    slot.innerHTML = parts.join('');
    slot.querySelector('#cwClearPatternFocusBtn')?.addEventListener('click', () => { state.patternFocus = null; renderFocusBanners(hostEl); if (!state.dualMode) renderMainChart(hostEl); });
    slot.querySelector('#cwClearTradeFocusBtn')?.addEventListener('click', () => { state.tradeFocus = null; renderFocusBanners(hostEl); if (!state.dualMode) renderMainChart(hostEl); });
    slot.querySelector('#caBannerToggleLinesBtn')?.addEventListener('click', () => { state.showCatatanLines = !state.showCatatanLines; renderFocusBanners(hostEl); if (!state.dualMode) renderMainChart(hostEl); });
    slot.querySelector('#cwClearCatatanFocusBtn')?.addEventListener('click', () => { state.catatanFocus = null; renderFocusBanners(hostEl); if (!state.dualMode) renderMainChart(hostEl); });
  }

  function renderUniverseListOnly(hostEl) {
    const listEl = hostEl.querySelector('#cwUnivList');
    if (!listEl) return;
    if (!state.universeItems.length) {
      listEl.innerHTML = '<div style="font-size:0.78rem;color:var(--ac-ink-3);padding:4px 2px;">Tidak ada emiten BEI yang cocok.</div>';
      state.univActiveIdx = 0;
      return;
    }
    if (state.univActiveIdx >= state.universeItems.length) state.univActiveIdx = 0;
    listEl.innerHTML = state.universeItems.map((it, idx) => {
      const actCls = idx === state.univActiveIdx ? ' is-active' : '';
      return `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm ac-cw-univ-item${actCls}" data-pick-ticker="${escapeHtml(it.ticker)}" data-univ-idx="${idx}">` +
        `<span class="ac-cw-univ-main"><strong>${escapeHtml(it.ticker)}</strong><span class="ac-cw-univ-name">${escapeHtml(it.name || '')}</span></span>` +
        `<span style="font-size:0.7rem;color:var(--ac-ink-3);flex-shrink:0;">${it.mtf1HAvailable ? '1H+1D' : it.dailyAvailable ? '1D' : 'EOD'}</span>` +
      `</button>`;
    }).join('');
    listEl.querySelectorAll('[data-pick-ticker]').forEach((b) => {
      b.addEventListener('click', async () => {
        state.ticker = normalizeChartTicker(b.getAttribute('data-pick-ticker'), state.ticker);
        try { root.__AC_SET_APP_TICKER?.(state.ticker); } catch (_) {}
        state.universeOpen = false;
        renderUniversePopover(hostEl);
        await redrawAll();
      });
    });
  }

  function renderUniversePopover(hostEl) {
    const popHost = hostEl.querySelector('#cwUnivPopHost');
    const btn = hostEl.querySelector('#cwTickerBtn');
    if (btn) btn.setAttribute('aria-expanded', state.universeOpen ? 'true' : 'false');
    if (!popHost) return;
    popHost.hidden = !state.universeOpen;
    if (!state.universeOpen) {
      popHost.innerHTML = '';
      return;
    }
    popHost.innerHTML =
      `<div class="ac-cw-universe-pop" id="cwUniversePop" role="dialog" aria-label="Pilih Emiten BEI">` +
        `<input type="search" class="ac-input" id="cwUnivSearchInp" value="${escapeHtml(state.universeQuery)}" placeholder="Cari 963 emiten BEI...">` +
        `<div id="cwUnivList" style="margin-top:6px;"></div>` +
      `</div>`;
    renderUniverseListOnly(hostEl);
    const inp = popHost.querySelector('#cwUnivSearchInp');
    inp?.addEventListener('input', async (e) => {
      state.universeQuery = e.target.value;
      state.univActiveIdx = 0;
      await loadUniverse(state.universeQuery);
      if (state.universeOpen) renderUniverseListOnly(hostEl);
    });
    inp?.addEventListener('keydown', async (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      const items = popHost.querySelectorAll('[data-pick-ticker]');
      if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault();
        state.univActiveIdx = (state.univActiveIdx + 1) % items.length;
        renderUniverseListOnly(hostEl);
        popHost.querySelector('[data-univ-idx="' + state.univActiveIdx + '"]')?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp' && items.length) {
        e.preventDefault();
        state.univActiveIdx = (state.univActiveIdx - 1 + items.length) % items.length;
        renderUniverseListOnly(hostEl);
        popHost.querySelector('[data-univ-idx="' + state.univActiveIdx + '"]')?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const pick = state.universeItems[state.univActiveIdx] || state.universeItems[0];
        if (pick) {
          state.ticker = normalizeChartTicker(pick.ticker, state.ticker);
          try { root.__AC_SET_APP_TICKER?.(state.ticker); } catch (_) {}
          state.universeOpen = false;
          renderUniversePopover(hostEl);
          await redrawAll();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        state.universeOpen = false;
        renderUniversePopover(hostEl);
        btn?.focus();
      }
    });
    setTimeout(() => { try { inp?.focus(); } catch (_) {} }, 0);
  }

  function renderIndicatorManager(hostEl) {
    const slot = hostEl.querySelector('#acCwIndModalHost');
    hostEl.querySelector('#cwIndMgrBtn')?.setAttribute('aria-pressed', state.indManagerOpen ? 'true' : 'false');
    if (!slot) return;
    slot.hidden = !state.indManagerOpen;
    if (!state.indManagerOpen) {
      slot.innerHTML = '';
      return;
    }
    const prevSearchActive = document.activeElement && document.activeElement.id === 'cwIndSearchInp';
    const selStart = prevSearchActive ? document.activeElement.selectionStart : null;
    slot.innerHTML = renderIndicatorManagerHtml();

    slot.querySelector('#cwIndCloseBtn')?.addEventListener('click', () => {
      state.indManagerOpen = false;
      renderIndicatorManager(hostEl);
      hostEl.querySelector('#cwIndMgrBtn')?.focus();
    });
    slot.querySelector('#cwIndProClassicBtn')?.addEventListener('click', () => {
      state.mode = 'pro';
      state.activeLayers = new Set(PRO_ORIGINAL_LAYERS);
      state.paramOverrides = {};
      state.hiddenLayers.clear();
      savePreferences();
      syncToolbarUi(hostEl);
      renderIndicatorManager(hostEl);
      if (!state.dualMode) renderMainChart(hostEl);
    });
    slot.querySelector('#cwIndResetBtn')?.addEventListener('click', () => {
      const m = PRESET_MODES.find((x) => x.id === state.mode) || PRESET_MODES[2];
      state.activeLayers = new Set(m.layers);
      state.paramOverrides = {};
      state.hiddenLayers.clear();
      savePreferences();
      renderIndicatorManager(hostEl);
      if (!state.dualMode) renderMainChart(hostEl);
    });
    slot.querySelector('#cwIndSearchInp')?.addEventListener('input', (e) => {
      state.indSearch = e.target.value;
      renderIndicatorManager(hostEl);
    });
    slot.querySelectorAll('[data-ind-cat]').forEach((b) => b.addEventListener('click', () => {
      state.indCategory = b.getAttribute('data-ind-cat');
      renderIndicatorManager(hostEl);
    }));
    slot.querySelectorAll('[data-ind-fav]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-ind-fav');
      if (state.favorites.has(id)) state.favorites.delete(id); else state.favorites.add(id);
      savePreferences();
      renderIndicatorManager(hostEl);
    }));
    slot.querySelectorAll('[data-ind-eye]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-ind-eye');
      if (state.hiddenLayers.has(id)) state.hiddenLayers.delete(id); else state.hiddenLayers.add(id);
      renderIndicatorManager(hostEl);
      if (!state.dualMode) renderMainChart(hostEl);
    }));
    slot.querySelectorAll('[data-ind-remove]').forEach((b) => b.addEventListener('click', () => {
      state.activeLayers.delete(b.getAttribute('data-ind-remove'));
      savePreferences();
      renderIndicatorManager(hostEl);
      if (!state.dualMode) renderMainChart(hostEl);
    }));
    slot.querySelectorAll('[data-ind-param]').forEach((inp) => inp.addEventListener('change', () => {
      const [id, key] = inp.getAttribute('data-ind-param').split(':');
      state.paramOverrides[id] = { ...(state.paramOverrides[id] || {}), [key]: Number(inp.value) };
      savePreferences();
      if (!state.dualMode) renderMainChart(hostEl);
    }));
    slot.querySelectorAll('[data-ind-color]').forEach((inp) => inp.addEventListener('change', () => {
      const id = inp.getAttribute('data-ind-color');
      state.paramOverrides[id] = { ...(state.paramOverrides[id] || {}), color: inp.value };
      savePreferences();
      if (!state.dualMode) renderMainChart(hostEl);
    }));
    slot.querySelectorAll('[data-cw-ind]').forEach((cb) => cb.addEventListener('change', () => {
      const id = cb.getAttribute('data-cw-ind');
      if (cb.checked) state.activeLayers.add(id); else state.activeLayers.delete(id);
      savePreferences();
      renderIndicatorManager(hostEl);
      if (!state.dualMode) renderMainChart(hostEl);
    }));
    slot.querySelectorAll('[data-cw-pat]').forEach((cb) => cb.addEventListener('change', () => {
      const id = cb.getAttribute('data-cw-pat');
      if (cb.checked) state.activePatterns.add(id); else state.activePatterns.delete(id);
      if (!state.dualMode) renderMainChart(hostEl);
    }));

    if (isPineFeatureEnabled()) {
      if (!root.ACPineLibraryStore) {
        ensurePineUiLoaded().then(() => { if (state.indManagerOpen && containerRef) renderIndicatorManager(containerRef); });
      }
      slot.querySelector('#cwPineOpenEditorFromMgrBtn')?.addEventListener('click', async () => {
        const ctrl = await ensurePineEditorController(hostEl);
        const editorHost = hostEl.querySelector('#acCwPineEditorHost');
        if (ctrl && editorHost) {
          ctrl.open(editorHost);
          hostEl.querySelector('#cwPineEditorBtn')?.setAttribute('aria-pressed', 'true');
        }
      });
      slot.querySelectorAll('[data-pine-eye]').forEach((b) => b.addEventListener('click', async () => {
        const iid = b.getAttribute('data-pine-eye');
        if (pineHiddenInstances.has(iid)) pineHiddenInstances.delete(iid); else pineHiddenInstances.add(iid);
        const sp = activePineSpecs.get(iid);
        if (sp) await applyPineSpecToChart(hostEl, sp);
        renderIndicatorManager(hostEl);
      }));
      slot.querySelectorAll('[data-pine-cfg]').forEach((b) => b.addEventListener('click', () => {
        const iid = b.getAttribute('data-pine-cfg');
        if (pineInstanceSettingsOpen.has(iid)) pineInstanceSettingsOpen.delete(iid); else pineInstanceSettingsOpen.add(iid);
        renderIndicatorManager(hostEl);
      }));
      slot.querySelectorAll('[data-pine-apply-in]').forEach((b) => b.addEventListener('click', async () => {
        const iid = b.getAttribute('data-pine-apply-in');
        const sp = activePineSpecs.get(iid);
        if (!sp || !root.ACPineLibraryStore) return;
        const box = slot.querySelector(`[data-pine-settings="${CSS.escape(iid)}"]`);
        const errEl = box?.querySelector(`[data-pine-in-err="${CSS.escape(iid)}"]`);
        const rawByKey = {};
        box?.querySelectorAll('[data-pine-in]').forEach((inp) => {
          const fullAttr = inp.getAttribute('data-pine-in');
          const sepIdx = fullAttr.indexOf('::');
          const key = sepIdx !== -1 ? fullAttr.slice(sepIdx + 2) : fullAttr;
          const typ = inp.getAttribute('data-pine-type');
          rawByKey[key] = typ === 'bool' ? Boolean(inp.checked) : inp.value;
        });
        const schema = root.ACPineLibraryStore.parseInputSchema(sp.code);
        const valRes = root.ACPineLibraryStore.validateInputValues(schema, rawByKey);
        if (!valRes.ok) {
          if (errEl) errEl.textContent = valRes.errors.join('; ');
          return;
        }
        if (errEl) errEl.textContent = '';
        const nextSpec = { ...sp, inputs: valRes.values };
        await applyPineSpecToChart(hostEl, nextSpec);
        renderIndicatorManager(hostEl);
      }));
      slot.querySelectorAll('[data-pine-reset-in]').forEach((b) => b.addEventListener('click', async () => {
        const iid = b.getAttribute('data-pine-reset-in');
        const sp = activePineSpecs.get(iid);
        if (!sp || !root.ACPineLibraryStore) return;
        const schema = root.ACPineLibraryStore.parseInputSchema(sp.code);
        const defaults = {};
        schema.forEach((f) => { defaults[f.key || f.title || f.id] = f.defaultValue; });
        await applyPineSpecToChart(hostEl, { ...sp, inputs: defaults });
        renderIndicatorManager(hostEl);
      }));
      slot.querySelector('#cwPineExportCorruptBtn')?.addEventListener('click', () => {
        const ex = root.ACPineLibraryStore?.exportCorruptBackup(state.userId || 'anon');
        if (ex && ex.ok) {
          const blob = new Blob([ex.content], { type: 'application/json;charset=utf-8' });
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = u; a.download = ex.filename;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(u), 1000);
        }
      });
      slot.querySelector('#cwPineResetCorruptBtn')?.addEventListener('click', async () => {
        await root.ACPineLibraryStore?.resetCorruptLibrary(state.userId || 'anon');
        renderIndicatorManager(hostEl);
      });
      slot.querySelectorAll('[data-pine-edit-inst]').forEach((b) => b.addEventListener('click', async () => {
        const iid = b.getAttribute('data-pine-edit-inst');
        const sp = activePineSpecs.get(iid);
        if (!sp) return;
        const ctrl = await ensurePineEditorController(hostEl);
        const editorHost = hostEl.querySelector('#acCwPineEditorHost');
        if (ctrl && editorHost) {
          ctrl.open(editorHost, { scriptId: sp.scriptId, name: sp.title, source: sp.code, revision: Number(sp.scriptRevision) || 1 }, iid);
          hostEl.querySelector('#cwPineEditorBtn')?.setAttribute('aria-pressed', 'true');
        }
      }));
      slot.querySelectorAll('[data-pine-rm]').forEach((b) => b.addEventListener('click', () => {
        const iid = b.getAttribute('data-pine-rm');
        pineHiddenInstances.delete(iid);
        pineInstanceSettingsOpen.delete(iid);
        root.ACChartWorkstation?.unregisterActivePineIndicator?.(pineRuntimeSupervisor, iid);
        renderIndicatorManager(hostEl);
      }));
      slot.querySelectorAll('[data-pine-add-lib]').forEach((b) => b.addEventListener('click', async () => {
        const sid = b.getAttribute('data-pine-add-lib');
        const s = root.ACPineLibraryStore?.getScript(state.userId || 'anon', sid);
        if (!s) return;
        const instanceId = `pine_${s.scriptId}_${++pineInstanceSeq}`;
        const schema = root.ACPineLibraryStore.parseInputSchema(s.source);
        const inputs = {};
        schema.forEach((f) => { inputs[f.key || f.title || f.id] = f.defaultValue; });
        await applyPineSpecToChart(hostEl, {
          instanceId,
          scriptId: s.scriptId,
          title: s.name,
          code: s.source,
          scriptRevision: String(s.revision || 1),
          inputs
        });
        renderIndicatorManager(hostEl);
      }));
      slot.querySelectorAll('[data-pine-open-lib]').forEach((b) => b.addEventListener('click', async () => {
        const sid = b.getAttribute('data-pine-open-lib');
        const s = root.ACPineLibraryStore?.getScript(state.userId || 'anon', sid);
        if (!s) return;
        const ctrl = await ensurePineEditorController(hostEl);
        const editorHost = hostEl.querySelector('#acCwPineEditorHost');
        if (ctrl && editorHost) {
          ctrl.open(editorHost, s, null);
          hostEl.querySelector('#cwPineEditorBtn')?.setAttribute('aria-pressed', 'true');
        }
      }));
      slot.querySelectorAll('[data-pine-dup-lib]').forEach((b) => b.addEventListener('click', async () => {
        const sid = b.getAttribute('data-pine-dup-lib');
        await root.ACPineLibraryStore?.duplicateScript(state.userId || 'anon', sid);
        renderIndicatorManager(hostEl);
      }));
      slot.querySelectorAll('[data-pine-del-lib]').forEach((b) => b.addEventListener('click', async () => {
        const sid = b.getAttribute('data-pine-del-lib');
        await root.ACPineLibraryStore?.deleteScript(state.userId || 'anon', sid);
        Array.from(activePineSpecs.values()).forEach((sp) => {
          if (sp.scriptId === sid) {
            root.ACChartWorkstation?.unregisterActivePineIndicator?.(pineRuntimeSupervisor, sp.instanceId);
          }
        });
        renderIndicatorManager(hostEl);
      }));
    }
    if (prevSearchActive) {
      const inp = slot.querySelector('#cwIndSearchInp');
      if (inp) {
        inp.focus();
        if (typeof selStart === 'number') { try { inp.setSelectionRange(selStart, selStart); } catch (_) {} }
      }
    }
  }

  function syncToolbarUi(hostEl) {
    if (!hostEl) return;
    const shell = hostEl.querySelector('.ac-cw-shell');
    if (!shell) return;
    const isIntradayTf = ['5m', '15m', '30m', '1H'].includes(state.tf);
    const visCandles = getVisibleCandles();
    const lastFull = state.fullCandles?.[state.fullCandles.length - 1] || null;
    const lastFullLabel = lastFull ? formatWibLabel(lastFull.time, isIntradayTf) : '';
    const replayCutBar = visCandles?.[visCandles.length - 1] || null;
    const replayCutLabel = replayCutBar ? formatWibLabel(replayCutBar.time, isIntradayTf) : '';
    const sourceHost = state.meta?.sourceProvider || state.meta?.source || 'Basis Data Lokal';
    const dataNote = state.replay.active && replayCutLabel
      ? `${isIntradayTf ? 'Intraday ' + state.tf : 'EOD ' + state.tf} · Replay s/d ${replayCutLabel} · Data ${lastFullLabel}`
      : (isIntradayTf ? `Intraday ${state.tf}` : `EOD ${state.tf}`) + (lastFullLabel ? ` · ${lastFullLabel}` : '') + ` · ${sourceHost}`;

    shell.classList.toggle('is-dual', Boolean(state.dualMode));
    shell.setAttribute('data-ticker', state.ticker);
    shell.setAttribute('data-tf', state.tf);
    shell.setAttribute('data-mode', state.mode);
    shell.setAttribute('data-req-gen', String(state.requestGen));

    const h1 = shell.querySelector('.ac-cw-h1');
    if (h1) h1.textContent = `Chart ${state.ticker}`;
    const tickerBtn = shell.querySelector('#cwTickerBtn');
    if (tickerBtn) {
      tickerBtn.textContent = `${state.ticker} ▾`;
      tickerBtn.setAttribute('aria-expanded', state.universeOpen ? 'true' : 'false');
    }
    const dualBtn = shell.querySelector('#cwDualBtn');
    const mobDualBtn = shell.querySelector('#cwMobDualBtn');
    if (dualBtn) {
      dualBtn.textContent = state.dualMode ? '1 Kanvas' : 'Dual 1D+1H';
      dualBtn.setAttribute('aria-pressed', String(state.dualMode));
    }
    if (mobDualBtn) {
      mobDualBtn.textContent = state.dualMode ? '1 Kanvas' : 'Dual 1D+1H';
    }
    shell.querySelector('#cwReplayBtn')?.setAttribute('aria-pressed', String(state.replay.active));
    shell.querySelector('#cwIndMgrBtn')?.setAttribute('aria-pressed', String(state.indManagerOpen));

    const replayBar = shell.querySelector('#cwReplayBar');
    if (replayBar) {
      replayBar.hidden = !state.replay.active;
      const rc = shell.querySelector('#cwReplayCounter');
      if (rc) rc.innerHTML = `<strong>Bar Replay Historis:</strong> Bar ${state.replay.index}/${state.fullCandles.length}${replayCutLabel ? ` (${escapeHtml(replayCutLabel)})` : ''}`;
    }

    const badge = shell.querySelector('#cwSourceBadge');
    if (badge) badge.textContent = `${dataNote} · ${state.meta?.availabilityStatus || 'LOADING'}`;

    const inspToggleBtn = shell.querySelector('#cwToggleInspectorBtn');
    if (inspToggleBtn) inspToggleBtn.textContent = state.inspectorCollapsed ? 'Buka Panel' : 'Tutup Panel';

    const bodyEl = shell.querySelector('#acCwBody');
    const inspEl = shell.querySelector('#acCwInspectorBody');
    if (bodyEl) bodyEl.classList.toggle('is-inspector-collapsed', Boolean(state.inspectorCollapsed));
    if (inspEl) inspEl.hidden = Boolean(state.inspectorCollapsed);

    const mainBox = shell.querySelector('#acCwMainBox');
    const dualWrap = shell.querySelector('#acCwDualWrap');
    const paneBar = shell.querySelector('#acCwPaneBar');
    const maLegend = shell.querySelector('#acCwMaLegend');
    if (mainBox) mainBox.hidden = Boolean(state.dualMode);
    if (dualWrap) dualWrap.hidden = !state.dualMode;
    if (paneBar) paneBar.hidden = Boolean(state.dualMode);
    if (maLegend) maLegend.hidden = Boolean(state.dualMode);

    const d1Label = shell.querySelector('#acCwDual1DTitle');
    const d2Label = shell.querySelector('#acCwDual1HTitle');
    if (d1Label) d1Label.textContent = `${state.ticker} · 1D Konteks`;
    if (d2Label) d2Label.textContent = `${state.ticker} · 1H Eksekusi`;

    updateToolbarStates(hostEl);
  }

  function ensureShellMounted(hostEl) {
    if (hostEl.querySelector('.ac-cw-shell')) return;
    const isFs = state.viewMode === 'fullscreen';
    const isFocus = state.viewMode === 'focus';
    const toolDefs = root.ACDrawingEngine ? root.ACDrawingEngine.TOOLS : [];

    hostEl.innerHTML =
      `<div class="ac-cw-shell" data-testid="chart-workstation" data-ticker="${escapeHtml(state.ticker)}" data-tf="${escapeHtml(state.tf)}" data-mode="${escapeHtml(state.mode)}" data-view-mode="${escapeHtml(state.viewMode)}" data-fs-backend="${escapeHtml(state.fullscreenBackend)}" data-req-gen="${Number(state.requestGen) || 0}">` +
        `<span id="acCwPatternFocusBadge" data-focused="${escapeHtml(state.focusedPatternUid || '')}" hidden></span>` +
        `<div class="ac-cw-bar">` +
          `<div class="ac-cw-bar-left">` +
            `<h1 class="ac-cw-h1">Chart ${escapeHtml(state.ticker)}</h1>` +
            `<div class="ac-cw-ticker-wrap">` +
              `<button type="button" class="ac-cw-ticker-btn" id="cwTickerBtn" aria-expanded="false">${escapeHtml(state.ticker)} ▾</button>` +
              `<div id="cwUnivPopHost" hidden></div>` +
            `</div>` +
            `<div class="ac-cw-seg" role="group" aria-label="Pilih Timeframe">` +
              TIMEFRAMES.map((tf) => `<button type="button" class="ac-cw-btn" data-cw-tf="${tf}" aria-pressed="${state.tf === tf}">${tf}</button>`).join('') +
            `</div>` +
            `<div class="ac-cw-seg" role="group" aria-label="Pilih Mode">` +
              PRESET_MODES.map((m) => `<button type="button" class="ac-cw-btn" data-cw-mode="${m.id}" title="Default TF: ${m.tfDefault}" aria-pressed="${state.mode === m.id}">${m.label}</button>`).join('') +
            `</div>` +
          `</div>` +
          `<div class="ac-cw-bar-right ac-cw-bar-subhide">` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwZoomInBtn" aria-label="Perbesar Chart (Zoom In)" title="Zoom In">+</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwZoomOutBtn" aria-label="Perkecil Chart (Zoom Out)" title="Zoom Out">-</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwResetZoomBtn" title="Reset Rentang Zoom">Reset</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwLatestBtn" title="Lompat ke Candle Terbaru">Terbaru</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwAutoFitBtn" title="Auto-Fit Skala Harga">Fit Y</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwRefreshBtn" title="Segarkan Data Pasar (Lewati Cache)">Segarkan</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwIndMgrBtn" aria-pressed="false">Indikator &amp; Pola</button>` +
            (isPineFeatureEnabled() ? `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwPineEditorBtn" aria-pressed="false">Editor Pine</button>` : '') +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwDualBtn" aria-pressed="false">Dual 1D+1H</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwReplayBtn" aria-pressed="false">Replay</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwCsvBtn">CSV</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwFocusBtn" aria-pressed="${isFocus}" title="Mode Fokus (Ciutkan Sidebar & Panel)">Fokus</button>` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="cwFullscreenBtn" aria-label="Layar Penuh Chart (Shift+F)" title="Layar Penuh Chart (Shift+F)" aria-pressed="${isFs}" ${isFs ? 'hidden' : ''}>⛶ Layar Penuh</button>` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwFsPlanDrawerBtn" aria-pressed="${state.fsPlanDrawerOpen}" ${isFs ? '' : 'hidden'}>Panel Plan</button>` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="cwExitFullscreenBtn" aria-label="Keluar Layar Penuh (Esc)" ${isFs ? '' : 'hidden'}>Keluar (Esc)</button>` +
          `</div>` +
        `</div>` +

        `<div class="ac-cw-replay-bar" id="cwReplayBar" hidden>` +
          `<span id="cwReplayCounter"><strong>Bar Replay Historis:</strong></span>` +
          `<div style="display:flex;gap:6px;"><button type="button" class="ac-cw-btn ac-cw-btn-outline" id="cwReplayStepBtn">Langkah +1 Bar</button><button type="button" class="ac-cw-btn ac-cw-btn-outline" id="cwReplayResetBtn">Reset Akhir</button></div>` +
        `</div>` +

        `<div class="ac-cw-body" id="acCwBody">` +
          `<div id="acCwIndModalHost" hidden></div>` +
          `<aside class="ac-cw-toolrail" aria-label="Alat Gambar Teknikal">` +
            `<button type="button" class="ac-cw-toolbtn" id="cwMagnetBtn" aria-label="OHLC Magnet Snap" title="OHLC Magnet Snap" aria-pressed="${state.magnetEnabled}">${TOOL_SVGS.magnet}</button>` +
            toolDefs.map((t) =>
              `<button type="button" class="ac-cw-toolbtn" data-cw-tool="${t.id}" aria-label="${t.label}" title="${t.label}" aria-pressed="${t.id === 'cursor'}">${TOOL_SVGS[t.id] || t.id.slice(0, 2)}</button>`
            ).join('') +
            `<button type="button" class="ac-cw-toolbtn" id="cwLockDrawBtn" aria-label="Kunci Gambar" title="Kunci Gambar" aria-pressed="${state.drawLocked}">${TOOL_SVGS.lock}</button>` +
            `<button type="button" class="ac-cw-toolbtn" id="cwHideDrawBtn" aria-label="Sembunyikan Gambar" title="Sembunyikan Gambar" aria-pressed="${state.drawHidden}">${TOOL_SVGS.eye}</button>` +
            `<button type="button" class="ac-cw-toolbtn" id="cwUndoBtn" aria-label="Batalkan Gambar (Undo)" title="Undo">${TOOL_SVGS.undo}</button>` +
            `<button type="button" class="ac-cw-toolbtn" id="cwRedoBtn" aria-label="Ulangi Gambar (Redo)" title="Redo">${TOOL_SVGS.redo}</button>` +
            `<button type="button" class="ac-cw-toolbtn" id="cwDeleteDrawBtn" aria-label="Hapus Gambar Terpilih (Del)" title="Hapus Gambar Terpilih (Del)" disabled>${TOOL_SVGS.del}</button>` +
            `<button type="button" class="ac-cw-toolbtn" id="cwClearDrawBtn" aria-label="Hapus Semua Gambar" title="Hapus Semua">${TOOL_SVGS.clear}</button>` +
          `</aside>` +

          `<section class="ac-cw-stage" aria-label="Kanvas Grafik Utama">` +
            `<div class="ac-cw-ohlcv-head">` +
              `<div class="ac-cw-ohlcv-nums" id="acCwOhlcvNums">Memuat data ${escapeHtml(state.ticker)}...</div>` +
              `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;min-width:0;max-width:100%;">` +
                `<span class="ac-pill ac-pill-info" id="cwSourceBadge">Memuat...</span>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="cwToggleInspectorBtn" style="flex-shrink:0;white-space:nowrap;">${state.inspectorCollapsed ? 'Buka Panel' : 'Tutup Panel'}</button>` +
              `</div>` +
            `</div>` +
            `<div id="cwFocusBannersHost"></div>` +
            `<div class="ac-cw-ma-legend" id="acCwMaLegend"></div>` +
            `<div class="ac-cw-chart-box" id="acCwMainBox"></div>` +
            `<div class="ac-cw-canvas-grid is-dual" id="acCwDualWrap" hidden>` +
              `<div class="ac-cw-dual-pane"><div class="ac-cw-dual-head"><strong id="acCwDual1DTitle">${escapeHtml(state.ticker)} · 1D Konteks</strong><span class="ac-cw-dual-ohlcv" id="acCwDual1DOhlcv">-</span></div><div class="ac-cw-dual-canvas" id="acCwDual1D"></div></div>` +
              `<div class="ac-cw-dual-pane"><div class="ac-cw-dual-head"><strong id="acCwDual1HTitle">${escapeHtml(state.ticker)} · 1H Eksekusi</strong><span class="ac-cw-dual-ohlcv" id="acCwDual1HOhlcv">-</span></div><div class="ac-cw-dual-canvas" id="acCwDual1H"></div></div>` +
            `</div>` +
            `<div class="ac-cw-pane-ctrl" id="acCwPaneBar"></div>` +
          `</section>` +

          `<div class="ac-cw-mob-tabs">` +
            `<button type="button" class="ac-cw-btn ac-cw-btn-outline" id="cwMobFullscreenBtn">${isFs ? 'Keluar' : 'Layar Penuh'}</button>` +
            `<button type="button" class="ac-cw-btn ac-cw-btn-outline" id="cwMobIndBtn">Indikator &amp; Pola</button>` +
            (isPineFeatureEnabled() ? `<button type="button" class="ac-cw-btn ac-cw-btn-outline" id="cwMobPineBtn">Editor Pine</button>` : '') +
            `<button type="button" class="ac-cw-btn ac-cw-btn-outline" id="cwMobDualBtn">Dual 1D+1H</button>` +
            `<button type="button" class="ac-cw-btn ac-cw-btn-outline" id="cwMobReplayBtn">Replay</button>` +
          `</div>` +

          `<aside class="ac-cw-inspector" id="acCwInspectorBody" aria-label="Panel Rencana Trading dan Pola">` +
            `<div class="ac-cw-inspector-cards" id="acCwInspectorCards"></div>` +
            (isPineFeatureEnabled() ? `<div id="acCwPineEditorHost" hidden></div>` : '') +
          `</aside>` +
        `</div>` +
      `</div>`;

    // Bind persistent shell handlers ONCE
    hostEl.querySelector('#cwTickerBtn')?.addEventListener('click', async () => {
      state.universeOpen = !state.universeOpen;
      state.univActiveIdx = 0;
      if (state.universeOpen) await loadUniverse(state.universeQuery);
      renderUniversePopover(hostEl);
    });

    hostEl.querySelectorAll('[data-cw-tf]').forEach((b) => b.addEventListener('click', () => switchTimeframe(b.getAttribute('data-cw-tf'))));
    hostEl.querySelectorAll('[data-cw-mode]').forEach((b) => b.addEventListener('click', async () => {
      const m = PRESET_MODES.find((x) => x.id === b.getAttribute('data-cw-mode'));
      if (!m) return;
      const sameTf = m.tfDefault === state.tf;
      if (sameTf && mainChart) {
        try { state.preservedRangeOnce = mainChart.timeScale().getVisibleLogicalRange(); } catch (_) {}
      } else {
        state.preservedRangeOnce = null;
      }
      state.mode = m.id;
      state.tf = m.tfDefault;
      state.activeLayers = new Set(m.layers);
      state.activePatterns = new Set(m.patterns);
      loadPreferences();
      await redrawAll();
    }));

    const toggleIndMgr = () => {
      state.indManagerOpen = !state.indManagerOpen;
      renderIndicatorManager(hostEl);
    };
    hostEl.querySelector('#cwIndMgrBtn')?.addEventListener('click', toggleIndMgr);
    hostEl.querySelector('#cwMobIndBtn')?.addEventListener('click', toggleIndMgr);

    if (isPineFeatureEnabled()) {
      const togglePineEditor = async () => {
        const preEditorHost = hostEl.querySelector('#acCwPineEditorHost');
        const hadDockBefore = Boolean(preEditorHost && preEditorHost.querySelector('#acPineEditorDock'));
        const ctrl = await ensurePineEditorController(hostEl);
        const editorHost = hostEl.querySelector('#acCwPineEditorHost');
        if (!ctrl || !editorHost) return;
        const st = ctrl.getState();
        const dockEl = editorHost.querySelector('#acPineEditorDock');
        const isVisible = Boolean(hadDockBefore && dockEl && !dockEl.hidden);
        if (st.open && isVisible) {
          ctrl.close();
          hostEl.querySelector('#cwPineEditorBtn')?.setAttribute('aria-pressed', 'false');
        } else {
          ctrl.open(editorHost);
          hostEl.querySelector('#cwPineEditorBtn')?.setAttribute('aria-pressed', 'true');
        }
      };
      hostEl.querySelector('#cwPineEditorBtn')?.addEventListener('click', togglePineEditor);
      hostEl.querySelector('#cwMobPineBtn')?.addEventListener('click', togglePineEditor);
    }

    const toggleDual = () => {
      state.dualMode = !state.dualMode;
      destroyCharts();
      syncToolbarUi(hostEl);
      syncViewModeDom();
      if (state.dualMode) renderDualCharts(hostEl);
      else renderMainChart(hostEl);
    };
    hostEl.querySelector('#cwDualBtn')?.addEventListener('click', toggleDual);
    hostEl.querySelector('#cwMobDualBtn')?.addEventListener('click', toggleDual);

    hostEl.querySelector('#cwFocusBtn')?.addEventListener('click', () => {
      if (state.viewMode === 'fullscreen') exitFullscreen({ skipFocus: true });
      state.viewMode = state.viewMode === 'focus' ? 'normal' : 'focus';
      syncViewModeDom();
    });
    hostEl.querySelector('#cwFullscreenBtn')?.addEventListener('click', () => enterFullscreen());
    hostEl.querySelector('#cwMobFullscreenBtn')?.addEventListener('click', () => {
      if (state.viewMode === 'fullscreen') exitFullscreen();
      else enterFullscreen();
    });
    hostEl.querySelector('#cwExitFullscreenBtn')?.addEventListener('click', () => exitFullscreen());
    hostEl.querySelector('#cwFsPlanDrawerBtn')?.addEventListener('click', () => {
      state.fsPlanDrawerOpen = !state.fsPlanDrawerOpen;
      syncViewModeDom();
    });
    hostEl.querySelector('#cwZoomInBtn')?.addEventListener('click', () => zoomChart(0.7));
    hostEl.querySelector('#cwZoomOutBtn')?.addEventListener('click', () => zoomChart(1.4));
    hostEl.querySelector('#cwLatestBtn')?.addEventListener('click', () => {
      for (const ch of [mainChart, dualChartA, dualChartB].filter(Boolean)) ch.timeScale().scrollToRealTime();
    });
    hostEl.querySelector('#cwAutoFitBtn')?.addEventListener('click', () => {
      for (const ch of [mainChart, dualChartA, dualChartB].filter(Boolean)) ch.priceScale('right').applyOptions({ autoScale: true });
    });
    hostEl.querySelector('#cwRefreshBtn')?.addEventListener('click', () => redrawAll({ forceRefresh: true }));
    hostEl.querySelector('#cwResetZoomBtn')?.addEventListener('click', () => {
      if (mainChart) {
        const cLen = getVisibleCandles().length;
        const winLen = computeInitialVisibleBars(hostEl.querySelector('#acCwMainBox')?.clientWidth || 780, state.tf, cLen);
        mainChart.timeScale().setVisibleLogicalRange({ from: Math.max(0, cLen - winLen), to: cLen - 1 + 2 });
      }
      if (dualChartA && state.dualStats?.c1dLen) {
        const wA = hostEl.querySelector('#acCwDual1D')?.clientWidth || 380;
        const vA = computeInitialVisibleBars(wA, '1D', state.dualStats.c1dLen);
        dualChartA.timeScale().setVisibleLogicalRange({ from: Math.max(0, state.dualStats.c1dLen - vA), to: state.dualStats.c1dLen + 1 });
      }
      if (dualChartB && state.dualStats?.c1hLen) {
        const wB = hostEl.querySelector('#acCwDual1H')?.clientWidth || 380;
        const vB = computeInitialVisibleBars(wB, '1H', state.dualStats.c1hLen);
        dualChartB.timeScale().setVisibleLogicalRange({ from: Math.max(0, state.dualStats.c1hLen - vB), to: state.dualStats.c1hLen + 1 });
      }
    });

    // Inspector Collapse WITHOUT rebuilding shell or recreating charts!
    hostEl.querySelector('#cwToggleInspectorBtn')?.addEventListener('click', () => {
      state.inspectorCollapsed = !state.inspectorCollapsed;
      syncToolbarUi(hostEl);
      requestAnimationFrame(() => resizeChartsToContainer());
    });

    hostEl.querySelector('#cwCsvBtn')?.addEventListener('click', () => {
      const cList = getVisibleCandles();
      if (!cList.length) return;
      const csv = ['time,open,high,low,close,volume', ...cList.map((c) => `${c.time},${c.open},${c.high},${c.low},${c.close},${c.volume ?? ''}`)].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `autocuan_${state.ticker}_${state.tf}.csv`;
      a.click();
    });

    const syncReplayStateAndChart = () => {
      const vis = getVisibleCandles();
      const isIntra = ['5m', '15m', '30m', '1H'].includes(state.tf);
      const cutLabel = vis.length ? formatWibLabel(vis[vis.length - 1].time, isIntra) : '';
      root.ACStockAiPanel?.setReplayLocked?.(state.replay.active, state.replay.active ? cutLabel : '');
      syncToolbarUi(hostEl);
      if (state.dualMode) renderDualCharts(hostEl);
      else renderMainChart(hostEl);
    };

    const toggleReplay = () => {
      state.replay.active = !state.replay.active;
      state.replay.index = state.replay.active ? Math.max(40, state.fullCandles.length - 30) : state.fullCandles.length;
      syncReplayStateAndChart();
    };
    hostEl.querySelector('#cwReplayBtn')?.addEventListener('click', toggleReplay);
    hostEl.querySelector('#cwMobReplayBtn')?.addEventListener('click', toggleReplay);
    hostEl.querySelector('#cwReplayStepBtn')?.addEventListener('click', () => {
      state.replay.index = Math.min(state.fullCandles.length, state.replay.index + 1);
      syncReplayStateAndChart();
    });
    hostEl.querySelector('#cwReplayResetBtn')?.addEventListener('click', () => {
      state.replay.active = false;
      state.replay.index = state.fullCandles.length;
      syncReplayStateAndChart();
    });

    hostEl.querySelector('#cwMagnetBtn')?.addEventListener('click', () => { state.magnetEnabled = !state.magnetEnabled; drawingSession?.setMagnet(state.magnetEnabled); updateToolbarStates(hostEl); });
    hostEl.querySelector('#cwLockDrawBtn')?.addEventListener('click', () => { state.drawLocked = !state.drawLocked; drawingSession?.setLocked(state.drawLocked); updateToolbarStates(hostEl); });
    hostEl.querySelector('#cwHideDrawBtn')?.addEventListener('click', () => { state.drawHidden = !state.drawHidden; drawingSession?.setHidden(state.drawHidden); updateToolbarStates(hostEl); });
    hostEl.querySelectorAll('[data-cw-tool]').forEach((b) => b.addEventListener('click', () => {
      drawingSession?.setTool(b.getAttribute('data-cw-tool'));
      updateToolbarStates(hostEl);
    }));
    hostEl.querySelector('#cwUndoBtn')?.addEventListener('click', () => { drawingSession?.undo(); updateToolbarStates(hostEl); });
    hostEl.querySelector('#cwRedoBtn')?.addEventListener('click', () => { drawingSession?.redo(); updateToolbarStates(hostEl); });
    hostEl.querySelector('#cwDeleteDrawBtn')?.addEventListener('click', () => { drawingSession?.deleteSelected?.(); updateToolbarStates(hostEl); });
    hostEl.querySelector('#cwClearDrawBtn')?.addEventListener('click', () => { drawingSession?.clearAll(); updateToolbarStates(hostEl); });
  }

  async function redrawAll(opts = {}) {
    await ensureChartVendorLoaded();
    if (!containerRef) return;
    if (deferredBelowRaf) { clearTimeout(deferredBelowRaf); deferredBelowRaf = 0; }
    ensureShellMounted(containerRef);
    const stageEl = containerRef.querySelector('.ac-cw-stage');
    if (stageEl) stageEl.classList.add('is-loading');
    const ok = await fetchMarketPayload(state.ticker, state.tf, state.mode, opts);
    if (stageEl) stageEl.classList.remove('is-loading');
    if (!ok || !containerRef || !containerRef.isConnected) return;
    destroyCharts();
    const genSnapshot = state.requestGen;
    paintShell(containerRef, opts);
    if (belowHostRef && root.ACStockAiPanel) {
      deferredBelowRaf = setTimeout(() => {
        deferredBelowRaf = 0;
        if (!containerRef || !belowHostRef || genSnapshot !== state.requestGen) return;
        root.ACStockAiPanel.mount(belowHostRef, state.ticker, state.tf, state.mode, { signalId: state.signalId, horizon: state.horizon });
        const vis = getVisibleCandles();
        const isIntra = ['5m', '15m', '30m', '1H'].includes(state.tf);
        const cutLabel = state.replay.active && vis.length ? formatWibLabel(vis[vis.length - 1].time, isIntra) : '';
        root.ACStockAiPanel.setReplayLocked?.(Boolean(state.replay.active), cutLabel);
      }, 52);
    }
  }

  function syncViewModeDom() {
    const shell = containerRef?.querySelector('.ac-cw-shell');
    const bodyEl = containerRef?.querySelector('#acCwBody');
    const inspEl = containerRef?.querySelector('#acCwInspectorBody');
    const isFs = state.viewMode === 'fullscreen';
    const isFocus = state.viewMode === 'focus';
    state.focusMode = isFocus;
    document.body.classList.toggle('ac-cw-fullscreen', isFs);
    document.body.classList.toggle('ac-cw-fullscreen-fallback', isFs && state.fullscreenBackend === 'viewport_fallback');
    document.body.classList.toggle('ac-cw-focus-mode', isFocus);
    if (shell) {
      shell.classList.toggle('is-fullscreen', isFs);
      shell.setAttribute('data-view-mode', state.viewMode);
      shell.setAttribute('data-fs-backend', state.fullscreenBackend || 'none');
    }
    if (bodyEl) bodyEl.classList.toggle('is-focus-mode', isFocus);
    if (inspEl) {
      const pineRightOpen = Boolean(pineEditorWasOpen);
      inspEl.classList.toggle('is-fs-drawer', (isFs && (state.fsPlanDrawerOpen || pineRightOpen)));
      inspEl.style.display = isFs && !state.fsPlanDrawerOpen && !pineRightOpen ? 'none' : (isFocus && !state.fsPlanDrawerOpen && !pineRightOpen ? 'none' : '');
    }
    const focusBtn = containerRef?.querySelector('#cwFocusBtn');
    const fsBtn = containerRef?.querySelector('#cwFullscreenBtn');
    const exitFsBtn = containerRef?.querySelector('#cwExitFullscreenBtn');
    const drawerBtn = containerRef?.querySelector('#cwFsPlanDrawerBtn');
    if (focusBtn) focusBtn.setAttribute('aria-pressed', String(isFocus));
    if (fsBtn) { fsBtn.setAttribute('aria-pressed', String(isFs)); fsBtn.hidden = isFs; }
    if (exitFsBtn) exitFsBtn.hidden = !isFs;
    if (drawerBtn) { drawerBtn.hidden = !isFs; drawerBtn.setAttribute('aria-pressed', String(state.fsPlanDrawerOpen)); }
    requestAnimationFrame(() => resizeChartsToContainer());
    setTimeout(() => resizeChartsToContainer(), 60);
  }

  async function enterFullscreen() {
    const fsTarget = containerRef || containerRef?.querySelector('.ac-cw-shell');
    if (!fsTarget) return;
    state.viewMode = 'fullscreen';
    state.focusMode = false;
    state.fsPlanDrawerOpen = false;
    let usedNative = false;
    if (typeof fsTarget.requestFullscreen === 'function') {
      try {
        await Promise.race([
          fsTarget.requestFullscreen(),
          new Promise((_, rej) => setTimeout(() => rej(new Error('fs-timeout')), 350))
        ]);
        usedNative = Boolean(document.fullscreenElement);
      } catch (_) {
        usedNative = false;
      }
    }
    state.fullscreenBackend = usedNative ? 'native' : 'viewport_fallback';
    syncViewModeDom();
  }

  async function exitFullscreen(opts = {}) {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      try { await document.exitFullscreen(); } catch (_) {}
    }
    if (state.viewMode === 'fullscreen') {
      state.viewMode = 'normal';
    }
    state.fullscreenBackend = 'none';
    state.fsPlanDrawerOpen = false;
    syncViewModeDom();
    if (!opts.skipFocus) {
      const btn = containerRef?.querySelector('#cwFullscreenBtn');
      btn?.focus();
      requestAnimationFrame(() => containerRef?.querySelector('#cwFullscreenBtn')?.focus());
      setTimeout(() => containerRef?.querySelector('#cwFullscreenBtn')?.focus(), 50);
    }
  }

  function zoomChart(factor) {
    for (const ch of [mainChart, dualChartA, dualChartB].filter(Boolean)) {
      const ts = ch.timeScale();
      const range = ts.getVisibleLogicalRange();
      const total = getVisibleCandles().length;
      if (!range && total > 0) {
        const from = Math.max(0, total - Math.round(defaultBarWindowForTf(state.tf) * factor));
        ts.setVisibleLogicalRange({ from, to: total + 1 });
        continue;
      }
      if (!range) continue;
      const span = Math.max(8, (range.to - range.from) * factor);
      const to = range.to;
      ts.setVisibleLogicalRange({ from: Math.max(-5, to - span), to });
    }
  }

  async function loadUniverse(q) {
    if (univFetchController) { try { univFetchController.abort(); } catch (_) {} }
    univFetchController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    try {
      const r = await fetch(`/api/chart/universe?q=${encodeURIComponent(q || '')}&limit=20`, univFetchController ? { signal: univFetchController.signal } : undefined);
      if (r.ok) {
        const d = await r.json();
        state.universeItems = d.items || [];
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  function paintShell(hostEl, opts = {}) {
    ensureShellMounted(hostEl);
    syncToolbarUi(hostEl);
    renderUniversePopover(hostEl);
    renderIndicatorManager(hostEl);
    renderFocusBanners(hostEl);
    syncViewModeDom();
    if (state.dualMode) renderDualCharts(hostEl, opts);
    else renderMainChart(hostEl);
  }

  root.ACChartWorkstation = {
    mount: async function (container, appState, navigateFn) {
      rootContainerRef = container;
      container.innerHTML = '<div id="cwWorkstationHost"></div><div id="cwBelowAnalysisHost"></div>';
      containerRef = container.querySelector('#cwWorkstationHost');
      belowHostRef = container.querySelector('#cwBelowAnalysisHost');
      hostNavigate = navigateFn;
      const nextUid = appState?.user?.userId || appState?.user?.id;
      if (nextUid) state.userId = nextUid;
      if (appState?.role) state.userRole = appState.role;
      const nextIdent = cacheIdentity();
      if (lastCacheIdentity && lastCacheIdentity !== nextIdent) {
        clearAllCaches();
        pineHiddenInstances.clear();
        pineInstanceSettingsOpen.clear();
        if (pineEditorController) { try { pineEditorController.resetSession(); } catch (_) {} }
        if (pineRuntimeSupervisor || activePineSpecs.size) {
          root.ACChartWorkstation?.cleanupPineSession?.(pineRuntimeSupervisor, state.userId || 'anon');
        }
      }
      lastCacheIdentity = nextIdent;
      if (appState?.ticker) state.ticker = normalizeChartTicker(appState.ticker, state.ticker);
      loadPreferences();
      if (!appState?.initialTf) {
        let userDefaultTf = appState?.defaultTimeframe || null;
        if (!userDefaultTf) {
          try { userDefaultTf = localStorage.getItem('ac_default_tf'); } catch (_) {}
        }
        if (userDefaultTf && root.ACTimeframeUtils) {
          const normUserTf = root.ACTimeframeUtils.normalizeTimeframe(userDefaultTf);
          if (normUserTf) state.tf = normUserTf;
        }
      }
      if (appState?.initialTf && root.ACTimeframeUtils) {
        const normTf = root.ACTimeframeUtils.normalizeTimeframe(appState.initialTf);
        if (normTf) state.tf = normTf;
        appState.initialTf = null;
      }
      if (appState?.pendingPatternFocus && appState.pendingPatternFocus.ticker === state.ticker) {
        state.patternFocus = { ...appState.pendingPatternFocus };
        state.tf = root.ACTimeframeUtils?.normalizeTimeframe(state.patternFocus.timeframe || '1D') || '1D';
        appState.pendingPatternFocus = null;
      } else {
        state.patternFocus = null;
      }
      if (appState?.pendingTradeFocus && appState.pendingTradeFocus.ticker === state.ticker) {
        state.tradeFocus = { ...appState.pendingTradeFocus };
        state.tf = root.ACTimeframeUtils?.normalizeTimeframe(state.tradeFocus.timeframe || '1D') || '1D';
        appState.pendingTradeFocus = null;
      } else {
        state.tradeFocus = null;
      }
      if (appState?.pendingCatatanFocus && appState.pendingCatatanFocus.ticker === state.ticker) {
        const pf = appState.pendingCatatanFocus;
        state.catatanFocus = { ...(pf.note && typeof pf.note === 'object' ? pf.note : {}), ...pf };
        state.showCatatanLines = true;
        state.tf = state.catatanFocus.strategy === 'DayTrade' ? '1D' : state.tf;
        appState.pendingCatatanFocus = null;
      } else {
        state.catatanFocus = null;
      }

      if (!fullscreenHandler) {
        fullscreenHandler = () => {
          if (!document.fullscreenElement && state.viewMode === 'fullscreen' && state.fullscreenBackend === 'native') {
            state.viewMode = 'normal';
            state.fullscreenBackend = 'none';
            state.fsPlanDrawerOpen = false;
            syncViewModeDom();
            containerRef?.querySelector('#cwFullscreenBtn')?.focus();
          }
        };
        document.addEventListener('fullscreenchange', fullscreenHandler);
      }
      if (!keyHandler) {
        keyHandler = (e) => {
          const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
          if (e.key === 'Escape') {
            if (state.universeOpen) {
              state.universeOpen = false;
              renderUniversePopover(containerRef);
              return;
            }
            if (state.indManagerOpen) {
              state.indManagerOpen = false;
              renderIndicatorManager(containerRef);
              return;
            }
            if (state.viewMode === 'fullscreen') {
              e.preventDefault();
              exitFullscreen();
            }
          } else if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'F' || e.key === 'f')) {
            e.preventDefault();
            if (state.viewMode === 'fullscreen') exitFullscreen();
            else enterFullscreen();
          }
        };
        document.addEventListener('keydown', keyHandler);
      }

      if (!outsideClickHandler) {
        outsideClickHandler = (e) => {
          if (state.universeOpen && containerRef && e.target && typeof e.target.closest === 'function') {
            if (!e.target.closest('.ac-cw-ticker-wrap')) {
              state.universeOpen = false;
              renderUniversePopover(containerRef);
            }
          }
        };
        document.addEventListener('pointerdown', outsideClickHandler);
      }

      if (!themeObserver && typeof MutationObserver !== 'undefined') {
        themeObserver = new MutationObserver(() => {
          const pal = palette();
          for (const ch of [mainChart, dualChartA, dualChartB]) {
            if (ch) {
              try {
                ch.applyOptions({ layout: { background: { color: pal.bg }, textColor: pal.text }, grid: { vertLines: { color: pal.grid }, horzLines: { color: pal.grid } } });
              } catch (_) {}
            }
          }
        });
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      }
      await redrawAll();
    },
    unmount: function () {
      if (state.viewMode === 'fullscreen') {
        if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
          try { document.exitFullscreen(); } catch (_) {}
        }
        state.viewMode = 'normal';
        state.fullscreenBackend = 'none';
      }
      state.focusMode = false;
      state.fsPlanDrawerOpen = false;
      state.universeOpen = false;
      state.indManagerOpen = false;
      document.body.classList.remove('ac-cw-fullscreen', 'ac-cw-fullscreen-fallback', 'ac-cw-focus-mode');
      if (fullscreenHandler) { document.removeEventListener('fullscreenchange', fullscreenHandler); fullscreenHandler = null; }
      if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
      if (outsideClickHandler) { document.removeEventListener('pointerdown', outsideClickHandler); outsideClickHandler = null; }
      if (fetchController) { try { fetchController.abort(); } catch (_) {} fetchController = null; }
      if (dualFetchController) { try { dualFetchController.abort(); } catch (_) {} dualFetchController = null; }
      if (univFetchController) { try { univFetchController.abort(); } catch (_) {} univFetchController = null; }
      if (themeObserver) { try { themeObserver.disconnect(); } catch (_) {} themeObserver = null; }
      root.ACStockAiPanel?.unmount();
      destroyCharts();
      indPatCache.clear();
      if (containerRef) { try { containerRef.innerHTML = ''; } catch (_) {} }
      if (belowHostRef) { try { belowHostRef.innerHTML = ''; } catch (_) {} }
      if (rootContainerRef) { try { rootContainerRef.innerHTML = ''; } catch (_) {} }
      rootContainerRef = containerRef = belowHostRef = null;
    },
    selectTickerAndTf: async function (ticker, tf, opts = {}) {
      state.ticker = normalizeChartTicker(ticker, '') || state.ticker;
      try { root.__AC_SET_APP_TICKER?.(state.ticker); } catch (_) {}
      state.tf = root.ACTimeframeUtils?.normalizeTimeframe(tf) || tf;
      state.signalId = opts.signalId || null;
      state.horizon = opts.horizon || null;
      await redrawAll(opts);
    },
    clearCache: function () {
      clearAllCaches();
    },
    fetchCandles: function (ticker, tf, opts) {
      return fetchCandlesCached(ticker, tf, undefined, opts);
    },
    getCacheStats: function () {
      return {
        ...cacheStats,
        size: candlesCache.size,
        maxSize: MAX_CANDLES_CACHE,
        indPatSize: indPatCache.size,
        inFlight: inFlightCandleFetches.size,
        identity: cacheIdentity(),
        keys: Array.from(candlesCache.keys())
      };
    },
    applyProOriginalPreset: function () {
      state.mode = 'pro';
      state.activeLayers = new Set(PRO_ORIGINAL_LAYERS);
      state.paramOverrides = {};
      state.hiddenLayers.clear();
      savePreferences();
      if (containerRef) {
        syncToolbarUi(containerRef);
        renderIndicatorManager(containerRef);
        if (!state.dualMode) renderMainChart(containerRef);
      }
      return Array.from(state.activeLayers);
    },
    enterFullscreen,
    exitFullscreen,
    renderPineNormalized: function (instanceId, normalized, opts) {
      if (!mainChart || !candleSeries || !containerRef) return { ok: false, reason: 'CHART_NOT_READY' };
      const candles = getVisibleCandles();
      const expectedTs = candles.map((c) => (c.time > 1e11 ? c.time : c.time * 1000));
      if (root.ACPineSchema && typeof root.ACPineSchema.validateFullOutput === 'function') {
        root.ACPineSchema.validateFullOutput(normalized, expectedTs);
      }
      if (!pineAdapter && root.ACPineOverlayRenderer) {
        pineAdapter = root.ACPineOverlayRenderer.createPineOverlayAdapter({
          getChart: () => mainChart,
          getCandleSeries: () => candleSeries,
          getBox: () => containerRef?.querySelector('#acCwMainBox'),
          getCandles: () => getVisibleCandles(),
          LightweightCharts: root.LightweightCharts
        });
      }
      return pineAdapter ? pineAdapter.renderNormalized(instanceId, normalized, opts) : { ok: false, reason: 'PINE_RENDERER_UNAVAILABLE' };
    },
    executeAndRenderPine: async function (supervisor, instanceId, opts) {
      if (!supervisor || typeof supervisor.executeWithCache !== 'function') return { ok: false, stage: 'SUPERVISOR_UNAVAILABLE' };
      const reqTicker = state.ticker;
      const reqTf = state.tf;
      const reqAccount = state.userId || 'anon';
      const reqChartGen = chartCreationCount;
      const candles = getVisibleCandles();
      if (!candles.length) return { ok: false, stage: 'NO_CANDLES' };
      const reqReplay = state.replay.active ? getReplayCutoffCloseEpoch(candles) : null;
      const pineTf = reqTf === '1H' ? '60' : (reqTf === '1D' ? 'D' : reqTf);
      const bars = {
        time: candles.map((c) => (c.time > 1e11 ? c.time : c.time * 1000)),
        open: candles.map((c) => c.open),
        high: candles.map((c) => c.high),
        low: candles.map((c) => c.low),
        close: candles.map((c) => c.close),
        volume: candles.map((c) => (c.volume === undefined ? null : c.volume))
      };
      const fp = await getBarsSha256(bars, candles);
      const syminfo = (opts && opts.syminfo) || { ticker: reqTicker, prefix: 'IDX', timezone: 'Asia/Jakarta', mintick: 1, minmove: 1, pricescale: 1 };
      const tExec0 = performance.now();
      const execRes = await supervisor.executeWithCache({
        instanceId,
        accountId: reqAccount,
        workspaceId: (opts && opts.workspaceId) || 'ws_' + reqAccount,
        code: opts.code,
        scriptRevision: (opts && opts.scriptRevision) || '1',
        bars,
        chartTf: pineTf,
        ticker: reqTicker,
        syminfo,
        inputs: (opts && opts.inputs) || {},
        replayCutoff: reqReplay,
        bypassResultCache: Boolean(opts && opts.bypassResultCache),
        bypassCompileCache: Boolean(opts && opts.bypassCompileCache),
        deadlineBudgetMs: opts && opts.deadlineBudgetMs,
        maxJobWallMs: opts && opts.maxJobWallMs
      });
      if (!execRes.ok) return execRes;
      const curCandles = getVisibleCandles();
      const curReplay = state.replay.active ? getReplayCutoffCloseEpoch(curCandles) : null;
      const curBars = {
        time: curCandles.map((c) => (c.time > 1e11 ? c.time : c.time * 1000)),
        open: curCandles.map((c) => c.open),
        high: curCandles.map((c) => c.high),
        low: curCandles.map((c) => c.low),
        close: curCandles.map((c) => c.close),
        volume: curCandles.map((c) => (c.volume === undefined ? null : c.volume))
      };
      const curFp = curCandles.length ? await getBarsSha256(curBars, curCandles) : '';
      if ((state.userId || 'anon') !== reqAccount || state.ticker !== reqTicker || state.tf !== reqTf || curReplay !== reqReplay || chartCreationCount !== reqChartGen || curFp !== fp) {
        return { ok: false, staleOrCancelled: true, stage: 'STALE_CHART_IDENTITY_REJECTED' };
      }
      const tRen0 = performance.now();
      const ren = this.renderPineNormalized(instanceId, execRes.normalized, {
        title: (opts && opts.title) || instanceId,
        renderIdentity: { accountId: reqAccount, chartCreationCount: reqChartGen, instanceId, ticker: reqTicker, tf: reqTf, ohlcvFp: fp, replayCutoff: reqReplay, cacheKey: execRes.cacheKey, scriptRevision: (opts && opts.scriptRevision) || '1' }
      });
      const tRen1 = performance.now();
      return {
        ...execRes,
        renderOk: Boolean(ren && ren.ok),
        renderMs: +(tRen1 - tRen0).toFixed(2),
        totalOrchestratedMs: +(tRen1 - tExec0).toFixed(2)
      };
    },
    renderPineOnDualChart: async function (paneKey, supervisor, instanceId, opts) {
      const is1D = paneKey === '1D';
      const targetChart = is1D ? dualChartA : dualChartB;
      const targetSeries = is1D ? dualSeriesA : dualSeriesB;
      const targetBox = containerRef?.querySelector(is1D ? '#acCwDual1D' : '#acCwDual1H');
      const candles = is1D ? dualCandlesA : dualCandlesB;
      if (!targetChart || !targetSeries || !targetBox || !candles.length || !supervisor) {
        if (is1D && dualPineAdapterA) { try { dualPineAdapterA.clearAll(); } catch (_) {} }
        if (!is1D && dualPineAdapterB) { try { dualPineAdapterB.clearAll(); } catch (_) {} }
        return { ok: false, stage: 'DUAL_CHART_NOT_READY' };
      }
      const pineTf = is1D ? 'D' : '60';
      const reqAccount = state.userId || 'anon';
      const bars = {
        time: candles.map((c) => (c.time > 1e11 ? c.time : c.time * 1000)),
        open: candles.map((c) => c.open),
        high: candles.map((c) => c.high),
        low: candles.map((c) => c.low),
        close: candles.map((c) => c.close),
        volume: candles.map((c) => (c.volume === undefined ? null : c.volume))
      };
      const reqDualTicker = state.ticker;
      const reqDualAccount = state.userId || 'anon';
      const reqDualChartGen = chartCreationCount;
      const syminfo = (opts && opts.syminfo) || { ticker: reqDualTicker, prefix: 'IDX', timezone: 'Asia/Jakarta', mintick: 1, minmove: 1, pricescale: 1 };
      if (!root.ACPineCacheContract || typeof root.ACPineCacheContract.sha256Hex !== 'function') {
        return { ok: false, stage: 'PINE_CRYPTO_HASH_UNAVAILABLE' };
      }
      const dualFp = await root.ACPineCacheContract.sha256Hex(JSON.stringify(bars));
      const execRes = await supervisor.executeWithCache({
        instanceId: `dual_${paneKey}_${instanceId}`,
        accountId: reqDualAccount,
        workspaceId: (opts && opts.workspaceId) || 'ws_' + reqDualAccount,
        code: opts.code,
        scriptRevision: (opts && opts.scriptRevision) || '1',
        bars,
        chartTf: pineTf,
        ticker: reqDualTicker,
        syminfo,
        inputs: (opts && opts.inputs) || {},
        replayCutoff: state.replay.active ? getReplayCutoffCloseEpoch(getVisibleCandles()) : null
      });
      if (!execRes.ok) return execRes;
      const dualCandlesNow = is1D ? dualCandlesA : dualCandlesB;
      const curDualBars = {
        time: dualCandlesNow.map((c) => (c.time > 1e11 ? c.time : c.time * 1000)),
        open: dualCandlesNow.map((c) => c.open),
        high: dualCandlesNow.map((c) => c.high),
        low: dualCandlesNow.map((c) => c.low),
        close: dualCandlesNow.map((c) => c.close),
        volume: dualCandlesNow.map((c) => (c.volume === undefined ? null : c.volume))
      };
      const curDualFp = await root.ACPineCacheContract.sha256Hex(JSON.stringify(curDualBars));
      if ((state.userId || 'anon') !== reqDualAccount || state.ticker !== reqDualTicker || chartCreationCount !== reqDualChartGen || !state.dualMode || curDualFp !== dualFp) {
        return { ok: false, staleOrCancelled: true, stage: 'STALE_DUAL_IDENTITY_REJECTED' };
      }
      if (!root.ACPineOverlayRenderer) return { ok: false, stage: 'PINE_RENDERER_UNAVAILABLE' };
      if (is1D && !dualPineAdapterA) {
        dualPineAdapterA = root.ACPineOverlayRenderer.createPineOverlayAdapter({ getChart: () => dualChartA, getCandleSeries: () => dualSeriesA, getBox: () => containerRef?.querySelector('#acCwDual1D'), getCandles: () => dualCandlesA, LightweightCharts: root.LightweightCharts });
      } else if (!is1D && !dualPineAdapterB) {
        dualPineAdapterB = root.ACPineOverlayRenderer.createPineOverlayAdapter({ getChart: () => dualChartB, getCandleSeries: () => dualSeriesB, getBox: () => containerRef?.querySelector('#acCwDual1H'), getCandles: () => dualCandlesB, LightweightCharts: root.LightweightCharts });
      }
      const adp = is1D ? dualPineAdapterA : dualPineAdapterB;
      const ren = adp.renderNormalized(instanceId, execRes.normalized, { title: `${opts.title || instanceId} (${paneKey})`, renderIdentity: { paneKey, instanceId, ticker: state.ticker, tf: paneKey, cacheKey: execRes.cacheKey } });
      return { ...execRes, renderOk: Boolean(ren && ren.ok), diag: adp.getDiagnostics() };
    },
    registerActivePineIndicator: function (supervisor, spec) {
      pineRuntimeSupervisor = supervisor || pineRuntimeSupervisor;
      if (spec && spec.instanceId) activePineSpecs.set(spec.instanceId, { ...spec });
    },
    unregisterActivePineIndicator: function (supervisor, instanceId) {
      activePineSpecs.delete(instanceId);
      if (supervisor && typeof supervisor.cancelInstance === 'function') supervisor.cancelInstance(instanceId);
      this.removePineInstance(instanceId);
    },
    cleanupPineSession: async function (supervisor, newAccountId) {
      activePineSpecs.clear();
      this.clearPineOverlays();
      if (dualPineAdapterA) { try { dualPineAdapterA.destroy(); } catch (_) {} dualPineAdapterA = null; }
      if (dualPineAdapterB) { try { dualPineAdapterB.destroy(); } catch (_) {} dualPineAdapterB = null; }
      if (supervisor) {
        if (typeof supervisor.switchAccountOrLogout === 'function') {
          await supervisor.switchAccountOrLogout(newAccountId || 'anon');
        }
        if (typeof supervisor.teardown === 'function') {
          supervisor.teardown('ACCOUNT_SWITCH_OR_LOGOUT');
        }
      }
      return { cleared: true };
    },
    syncActivePineIndicators: async function () {
      if (!pineRuntimeSupervisor || !activePineSpecs.size) return [];
      const specs = Array.from(activePineSpecs.values()).filter((sp) => !pineHiddenInstances.has(sp.instanceId));
      return Promise.all(specs.map((sp) => this.executeAndRenderPine(pineRuntimeSupervisor, sp.instanceId, sp)));
    },
    removePineInstance: function (instanceId) {
      return pineAdapter ? pineAdapter.removeInstance(instanceId) : false;
    },
    clearPineOverlays: function () {
      if (pineAdapter) pineAdapter.clearAll();
    },
    getPineDiagnostics: function () {
      const diag = pineAdapter ? pineAdapter.getDiagnostics() : { activeInstanceCount: 0, instanceIds: [], seriesCount: 0, priceLineCount: 0, svgNodeCount: 0, tableCount: 0, renderInvocations: 0, limitations: [] };
      return { ...diag, chartCreationCount, chartDisposalCount };
    },
    getState: () => {
      const boxEl = containerRef?.querySelector(state.dualMode ? '#acCwDualWrap' : '#acCwMainBox');
      const rect = boxEl ? boxEl.getBoundingClientRect() : null;
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      return {
        ticker: state.ticker,
        tf: state.tf,
        mode: state.mode,
        viewMode: state.viewMode,
        focusMode: state.viewMode === 'focus',
        fullscreenBackend: state.fullscreenBackend,
        fsPlanDrawerOpen: state.fsPlanDrawerOpen,
        fetchCount: state.fetchCount,
        chartRect: rect ? { width: Math.round(rect.width), height: Math.round(rect.height), top: Math.round(rect.top), left: Math.round(rect.left) } : null,
        viewportRect: { width: vw, height: vh },
        chartAreaRatio: rect ? Math.round(((rect.width * rect.height) / (vw * vh)) * 1000) / 1000 : 0,
        visibleLogicalRange: mainChart ? mainChart.timeScale().getVisibleLogicalRange() : null,
        dualMode: state.dualMode,
        dualSync: { ...state.dualSync },
        dualStats: state.dualStats,
        replayActive: state.replay.active,
        replayCutoffCloseEpoch: getReplayCutoffCloseEpoch(getVisibleCandles()),
        barsRendered: getVisibleCandles().length,
        defaultVisibleBars: state.defaultVisibleBars,
        dynamicVpvr: state.dynamicVpvr ? { poc: state.dynamicVpvr.poc, vah: state.dynamicVpvr.vah, val: state.dynamicVpvr.val, barsSampled: state.dynamicVpvr.barsSampled } : null,
        rejectedStaleCount: state.rejectedStaleCount,
        drawingsCount: drawingSession ? drawingSession.getState().drawings.length : 0,
        listenerCount: drawingSession ? drawingSession.getListenerCount() : 0,
        effectivePlan: getEffectivePlan(getVisibleCandles()),
        paneOrder: state.paneOrder.slice()
      };
    }
  };
})(window);
