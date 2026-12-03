/* Auto Cuan Vector Drawing Overlay Engine v2 (CB-11: Normalized Time, 10 Tools, Lock/Hide, Schema v2 Per User, Listener Accounting). */
(function (root, factory) {
  'use strict';
  const api = factory(typeof require === 'function' ? require('./timeframe-utils.js') : (root && root.ACTimeframeUtils));
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACDrawingEngine = api;
})(typeof window !== 'undefined' ? window : globalThis, function (tfu) {
  'use strict';

  const TOOLS = [
    { id: 'cursor', label: 'Kursor (Esc)', group: 'nav' },
    { id: 'trendline', label: 'Garis Tren', group: 'line' },
    { id: 'hray', label: 'Sinar Horizontal (Ray)', group: 'line' },
    { id: 'hline', label: 'Garis Horizontal', group: 'line' },
    { id: 'vline', label: 'Garis Vertikal', group: 'line' },
    { id: 'rect_zone', label: 'Zona Persegi', group: 'zone' },
    { id: 'fib_retracement', label: 'Fibonacci Retracement', group: 'fib' },
    { id: 'rr_box', label: 'Kalkulator Risk/Reward', group: 'plan' },
    { id: 'ruler', label: 'Pengukur Harga (%)', group: 'measure' },
    { id: 'text_note', label: 'Catatan Harga', group: 'note' }
  ];

  const SINGLE_POINT_TOOLS = new Set(['hline', 'hray', 'vline', 'text_note']);

  function timeKey(t) {
    if (tfu && typeof tfu.normalizeChartTime === 'function') {
      const n = tfu.normalizeChartTime(t);
      if (n) return n.key;
    }
    if (t && typeof t === 'object' && t.year) {
      return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
    }
    return t == null ? '' : String(t);
  }

  function createSession(options) {
    const svgEl = options.svgEl;
    const chart = options.chart;
    const candleSeries = options.candleSeries;
    let candles = options.candles || [];
    const userId = options.userId || 'anon';
    let ticker = options.ticker || 'BBCA';
    let tf = options.tf || '1D';
    let storageKey = `ac_draw_v2:${userId}:${ticker}:${tf}`;
    let magnetEnabled = options.magnetEnabled !== false;
    let locked = Boolean(options.locked);
    let hidden = Boolean(options.hidden);
    let activeTool = 'cursor';
    let pendingPoint = null;
    let pointerPreview = null;
    let selectedId = null;
    let dragState = null;
    let drawings = loadStored();
    let undoStack = [];
    let redoStack = [];
    const onChange = typeof options.onChange === 'function' ? options.onChange : () => {};

    function escSvgText(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function isEditableTarget(el) {
      if (!el) return false;
      const tag = (el.tagName || '').toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    }

    const candleByKey = new Map();
    function rebuildIndex() {
      candleByKey.clear();
      for (const c of candles) candleByKey.set(timeKey(c.time), c);
    }
    rebuildIndex();

    function loadStored() {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
        if (parsed && parsed.schemaVersion === 2 && Array.isArray(parsed.items)) return parsed.items;
        return [];
      } catch (_) {
        return [];
      }
    }

    function persist() {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ schemaVersion: 2, userId, ticker, tf, updatedAt: new Date().toISOString(), items: drawings }));
      } catch (_) {}
      notify();
    }

    function notify() {
      onChange({
        drawings: drawings.slice(),
        activeTool,
        selectedId,
        magnetEnabled,
        locked,
        hidden,
        canUndo: undoStack.length > 0,
        canRedo: redoStack.length > 0,
        hasPending: Boolean(pendingPoint)
      });
    }

    function snapshotForUndo() {
      undoStack.push(JSON.stringify(drawings));
      if (undoStack.length > 40) undoStack.shift();
      redoStack = [];
    }

    function setTool(toolId) {
      activeTool = TOOLS.some((t) => t.id === toolId) ? toolId : 'cursor';
      pendingPoint = null;
      pointerPreview = null;
      if (activeTool !== 'cursor') selectedId = null;
      const interactive = activeTool !== 'cursor' && !locked && !hidden;
      svgEl.style.pointerEvents = interactive ? 'auto' : 'none';
      svgEl.style.touchAction = interactive ? 'none' : 'auto';
      svgEl.style.cursor = interactive ? 'crosshair' : 'default';
      svgEl.setAttribute('data-active-tool', activeTool);
      render();
      notify();
    }

    function selectDrawing(id) {
      const exists = id && drawings.some((d) => d.id === id);
      selectedId = exists ? id : null;
      render();
      notify();
      return selectedId;
    }

    function deleteSelected() {
      if (!selectedId || locked) return false;
      const idx = drawings.findIndex((d) => d.id === selectedId);
      if (idx < 0) {
        selectedId = null;
        notify();
        return false;
      }
      snapshotForUndo();
      drawings.splice(idx, 1);
      selectedId = null;
      persist();
      render();
      return true;
    }

    function updateNoteLabel(id, nextLabel) {
      if (locked) return false;
      const d = drawings.find((item) => item.id === id && item.type === 'text_note');
      if (!d) return false;
      const clean = String(nextLabel == null ? '' : nextLabel).trim();
      if (!clean || clean === d.label) return false;
      snapshotForUndo();
      d.label = clean.slice(0, 80);
      persist();
      render();
      return true;
    }

    function cancelPending() {
      pendingPoint = null;
      pointerPreview = null;
      setTool('cursor');
    }

    function setMagnet(flag) { magnetEnabled = Boolean(flag); notify(); }
    function setLocked(flag) {
      locked = Boolean(flag);
      if (locked) { selectedId = null; setTool('cursor'); }
      else { render(); notify(); }
    }
    function setHidden(flag) { hidden = Boolean(flag); if (hidden) selectedId = null; render(); notify(); }

    function updateData(nextCandles, nextTicker, nextTf) {
      candles = nextCandles || [];
      rebuildIndex();
      if (nextTicker || nextTf) {
        ticker = nextTicker || ticker;
        tf = nextTf || tf;
        const nextKey = `ac_draw_v2:${userId}:${ticker}:${tf}`;
        if (nextKey !== storageKey) {
          storageKey = nextKey;
          drawings = loadStored();
          selectedId = null;
          undoStack = [];
          redoStack = [];
        }
      }
      render();
    }

    function snapPoint(x, y) {
      const ts = chart.timeScale();
      let rawTime = ts.coordinateToTime(x);
      let price = candleSeries.coordinateToPrice(y);
      if (rawTime == null && candles.length) {
        const logical = ts.coordinateToLogical(x);
        if (logical != null) {
          const idx = Math.max(0, Math.min(candles.length - 1, Math.round(logical)));
          rawTime = candles[idx].time;
        }
      }
      if (rawTime == null || price == null || !Number.isFinite(price)) return null;

      let outTime = rawTime;
      const norm = tfu ? tfu.normalizeChartTime(rawTime) : null;
      const key = norm ? norm.key : timeKey(rawTime);
      const match = candleByKey.get(key) || null;
      if (match) outTime = match.time;

      if (magnetEnabled && match) {
        const ohlc = [match.open, match.high, match.low, match.close];
        let best = ohlc[0], bestDist = Math.abs(price - ohlc[0]);
        for (let i = 1; i < ohlc.length; i++) {
          const d = Math.abs(price - ohlc[i]);
          if (d < bestDist) { best = ohlc[i]; bestDist = d; }
        }
        price = best;
      }
      return { time: outTime, key: timeKey(outTime), price: Math.round(price * 100) / 100 };
    }

    function toCoords(pt) {
      if (!pt || pt.time == null) return null;
      let tQuery = pt.time;
      if (candleByKey.has(timeKey(pt.time))) tQuery = candleByKey.get(timeKey(pt.time)).time;
      const x = chart.timeScale().timeToCoordinate(tQuery);
      const y = candleSeries.priceToCoordinate(pt.price);
      if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
      return { x, y };
    }

    function finishDrag() {
      if (!dragState) return;
      const moved = dragState.moved;
      dragState = null;
      svgEl.style.pointerEvents = (activeTool !== 'cursor' && !locked && !hidden) ? 'auto' : 'none';
      window.removeEventListener('pointermove', handleWindowDragMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      try { chart.applyOptions({ handleScroll: true, handleScale: true }); } catch (_) {}
      if (moved) {
        persist();
        render();
      }
    }

    function handleWindowDragMove(ev) {
      if (!dragState) return;
      const rect = svgEl.getBoundingClientRect();
      const curX = ev.clientX - rect.left;
      const curY = ev.clientY - rect.top;
      const d = drawings.find((item) => item.id === dragState.drawId);
      if (!d) return;

      const dist = Math.hypot(curX - dragState.startX, curY - dragState.startY);
      if (!dragState.moved && dist < 3) return;
      if (!dragState.moved) {
        snapshotForUndo();
        dragState.moved = true;
      }

      if (dragState.handle === 'p1' || dragState.handle === 'p2') {
        const pt = snapPoint(curX, curY);
        if (pt) {
          d[dragState.handle] = pt;
          render();
        }
        return;
      }

      // Move entire shape preserving coordinate deltas
      const dx = curX - dragState.startX;
      const dy = curY - dragState.startY;
      if (dragState.origC1) {
        const np1 = snapPoint(dragState.origC1.x + dx, dragState.origC1.y + dy);
        if (np1) d.p1 = np1;
      }
      if (d.p2 && dragState.origC2) {
        const np2 = snapPoint(dragState.origC2.x + dx, dragState.origC2.y + dy);
        if (np2) d.p2 = np2;
      }
      render();
    }

    function requestNoteText(pt, existingId, currentLabel, clientCoords) {
      if (typeof options.onRequestNoteInput === 'function') {
        options.onRequestNoteInput({
          pt,
          coords: clientCoords,
          existingLabel: currentLabel || '',
          commit: (txt) => {
            const clean = String(txt == null ? '' : txt).trim();
            if (!clean) return;
            if (existingId) {
              updateNoteLabel(existingId, clean);
            } else {
              snapshotForUndo();
              const newId = 'drw-' + Date.now() + '-' + drawings.length;
              drawings.push({ id: newId, type: 'text_note', p1: pt, label: clean.slice(0, 80) });
              selectedId = newId;
              persist();
              render();
              setTool('cursor');
            }
          },
          cancel: () => {
            if (!existingId) setTool('cursor');
          }
        });
        return;
      }
      if (existingId) {
        const fallback = options.promptNote ? options.promptNote(pt, currentLabel) : currentLabel;
        if (fallback != null) updateNoteLabel(existingId, fallback);
        return;
      }
      snapshotForUndo();
      const newId = 'drw-' + Date.now() + '-' + drawings.length;
      const label = options.promptNote ? options.promptNote(pt) : 'Catatan @ ' + pt.price;
      drawings.push({ id: newId, type: 'text_note', p1: pt, label: String(label || ('Catatan @ ' + pt.price)).slice(0, 80) });
      selectedId = newId;
      persist();
      render();
      setTool('cursor');
    }

    function handlePointerDown(ev) {
      if (locked || hidden) return;
      if (activeTool === 'cursor') {
        const target = ev.target && typeof ev.target.closest === 'function' ? ev.target : null;
        const handleEl = target ? target.closest('[data-draw-handle]') : null;
        const groupEl = target ? target.closest('[data-draw-id]') : null;
        if (!groupEl) return;
        const drawId = groupEl.getAttribute('data-draw-id');
        const targetDrawing = drawings.find((d) => d.id === drawId);
        if (!targetDrawing) return;

        ev.preventDefault();
        ev.stopPropagation();
        const prevSelected = selectedId;
        selectedId = drawId;
        const rect = svgEl.getBoundingClientRect();
        dragState = {
          drawId,
          handle: handleEl ? handleEl.getAttribute('data-draw-handle') : 'body',
          startX: ev.clientX - rect.left,
          startY: ev.clientY - rect.top,
          origC1: toCoords(targetDrawing.p1),
          origC2: targetDrawing.p2 ? toCoords(targetDrawing.p2) : null,
          moved: false
        };
        svgEl.style.pointerEvents = 'auto';
        try { chart.applyOptions({ handleScroll: false, handleScale: false }); } catch (_) {}
        window.addEventListener('pointermove', handleWindowDragMove);
        window.addEventListener('pointerup', finishDrag);
        window.addEventListener('pointercancel', finishDrag);
        if (prevSelected !== selectedId) {
          render();
          notify();
        }
        return;
      }

      ev.preventDefault();
      ev.stopPropagation();
      const rect = svgEl.getBoundingClientRect();
      const relX = ev.clientX - rect.left;
      const relY = ev.clientY - rect.top;
      const pt = snapPoint(relX, relY);
      if (!pt) return;

      if (SINGLE_POINT_TOOLS.has(activeTool)) {
        if (activeTool === 'text_note') {
          requestNoteText(pt, null, '', { x: relX, y: relY });
          return;
        }
        snapshotForUndo();
        const newId = 'drw-' + Date.now() + '-' + drawings.length;
        drawings.push({ id: newId, type: activeTool, p1: pt });
        selectedId = newId;
        persist();
        render();
        setTool('cursor');
        return;
      }

      if (!pendingPoint) {
        pendingPoint = pt;
        pointerPreview = pt;
        render();
        notify();
      } else {
        snapshotForUndo();
        const newId = 'drw-' + Date.now() + '-' + drawings.length;
        drawings.push({ id: newId, type: activeTool, p1: pendingPoint, p2: pt });
        pendingPoint = null;
        pointerPreview = null;
        selectedId = newId;
        persist();
        render();
        setTool('cursor');
      }
    }

    function handleDoubleClick(ev) {
      if (locked || hidden || activeTool !== 'cursor') return;
      const groupEl = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-draw-id]') : null;
      if (!groupEl) return;
      const drawId = groupEl.getAttribute('data-draw-id');
      const d = drawings.find((item) => item.id === drawId);
      if (!d || d.type !== 'text_note') return;
      ev.preventDefault();
      ev.stopPropagation();
      const rect = svgEl.getBoundingClientRect();
      requestNoteText(d.p1, d.id, d.label || '', { x: ev.clientX - rect.left, y: ev.clientY - rect.top });
    }

    function handleOutsideClick(ev) {
      if (!selectedId || activeTool !== 'cursor') return;
      const el = ev.target;
      if (el && typeof el.closest === 'function' && (el.closest('[data-draw-id]') || el.closest('#cwDeleteDrawBtn') || el.closest('.ac-cw-note-pop'))) {
        return;
      }
      selectedId = null;
      render();
      notify();
    }

    function handlePointerMove(ev) {
      if (!pendingPoint || activeTool === 'cursor') return;
      const rect = svgEl.getBoundingClientRect();
      const pt = snapPoint(ev.clientX - rect.left, ev.clientY - rect.top);
      if (pt) {
        pointerPreview = pt;
        render();
      }
    }

    function handleKeyDown(ev) {
      if (isEditableTarget(document.activeElement)) return;
      if (ev.key === 'Escape') {
        if (activeTool !== 'cursor' || pendingPoint) {
          cancelPending();
        } else if (selectedId) {
          selectedId = null;
          render();
          notify();
        }
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && selectedId && !locked && activeTool === 'cursor') {
        ev.preventDefault();
        deleteSelected();
      }
    }

    function undo() {
      if (!undoStack.length || locked) return false;
      redoStack.push(JSON.stringify(drawings));
      drawings = JSON.parse(undoStack.pop());
      selectedId = null;
      persist();
      render();
      return true;
    }

    function redo() {
      if (!redoStack.length || locked) return false;
      undoStack.push(JSON.stringify(drawings));
      drawings = JSON.parse(redoStack.pop());
      selectedId = null;
      persist();
      render();
      return true;
    }

    function clearAll() {
      if (!drawings.length || locked) return;
      snapshotForUndo();
      drawings = [];
      selectedId = null;
      persist();
      render();
    }

    function handleCircle(c, which) {
      if (!c) return '';
      return `<circle class="ac-draw-handle" data-draw-handle="${which}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5.5" fill="#ffffff" stroke="#0E6650" stroke-width="2" style="pointer-events:all;cursor:grab;"/>`;
    }

    function render() {
      if (hidden) { svgEl.innerHTML = ''; return; }
      const cutoffEpoch = typeof options.replayCutoffEpochSec === 'number' ? options.replayCutoffEpochSec : null;
      const w = svgEl.clientWidth || 800;
      const h = svgEl.clientHeight || 420;
      svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const list = (pendingPoint && pointerPreview
        ? [...drawings, { id: 'preview', type: activeTool, p1: pendingPoint, p2: pointerPreview, preview: true }]
        : drawings).filter((d) => {
          if (cutoffEpoch == null || !tfu) return true;
          const n1 = d.p1 ? tfu.normalizeChartTime(d.p1.time) : null;
          const n2 = d.p2 ? tfu.normalizeChartTime(d.p2.time) : null;
          if (n1 && n1.epochSec > cutoffEpoch) return false;
          if (n2 && n2.epochSec > cutoffEpoch) return false;
          return true;
        });
      const canSelect = activeTool === 'cursor' && !locked;
      const groupPointerStyle = canSelect ? 'style="pointer-events:all;cursor:move;"' : '';
      const parts = [];

      for (const d of list) {
        const c1 = toCoords(d.p1);
        if (!c1) continue;
        const isSel = !d.preview && d.id === selectedId;
        const dash = d.preview ? 'stroke-dasharray="4 3"' : '';
        const selRing = isSel ? 'stroke-opacity="1"' : '';
        if (d.type === 'hline') {
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="hline" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><line x1="0" y1="${c1.y.toFixed(1)}" x2="${w}" y2="${c1.y.toFixed(1)}" stroke="transparent" stroke-width="12"/><line x1="0" y1="${c1.y.toFixed(1)}" x2="${w}" y2="${c1.y.toFixed(1)}" stroke="#B45309" stroke-width="${isSel ? '2.4' : '1.6'}" stroke-dasharray="6 3"/><rect x="8" y="${(c1.y - 11).toFixed(1)}" width="72" height="20" rx="3" fill="#B45309"/><text x="14" y="${(c1.y + 3).toFixed(1)}" fill="#fff" font-size="11" font-family="monospace">${Math.round(d.p1.price)}</text>${isSel ? handleCircle({ x: Math.min(w - 24, 96), y: c1.y }, 'p1') : ''}</g>`);
          continue;
        }
        if (d.type === 'hray') {
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="hray" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><line x1="${c1.x.toFixed(1)}" y1="${c1.y.toFixed(1)}" x2="${w}" y2="${c1.y.toFixed(1)}" stroke="transparent" stroke-width="12"/><line x1="${c1.x.toFixed(1)}" y1="${c1.y.toFixed(1)}" x2="${w}" y2="${c1.y.toFixed(1)}" stroke="#0284C7" stroke-width="${isSel ? '2.6' : '1.8'}"/><circle cx="${c1.x.toFixed(1)}" cy="${c1.y.toFixed(1)}" r="4" fill="#0284C7"/>${isSel ? handleCircle(c1, 'p1') : ''}</g>`);
          continue;
        }
        if (d.type === 'vline') {
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="vline" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><line x1="${c1.x.toFixed(1)}" y1="0" x2="${c1.x.toFixed(1)}" y2="${h}" stroke="transparent" stroke-width="12"/><line x1="${c1.x.toFixed(1)}" y1="0" x2="${c1.x.toFixed(1)}" y2="${h}" stroke="#4F46E5" stroke-width="${isSel ? '2.4' : '1.5'}" stroke-dasharray="4 3"/>${isSel ? handleCircle({ x: c1.x, y: Math.min(h - 24, 48) }, 'p1') : ''}</g>`);
          continue;
        }
        if (d.type === 'text_note') {
          const rawTxt = String(d.label || d.p1.price);
          const txt = escSvgText(rawTxt);
          const boxW = Math.max(96, Math.min(240, rawTxt.length * 6.6 + 18));
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="text_note" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><circle cx="${c1.x.toFixed(1)}" cy="${c1.y.toFixed(1)}" r="4" fill="#0E6650"/><rect x="${(c1.x + 8).toFixed(1)}" y="${(c1.y - 12).toFixed(1)}" width="${boxW.toFixed(0)}" height="22" rx="4" fill="#0E6650" stroke="${isSel ? '#ffffff' : 'none'}" stroke-width="${isSel ? '1.5' : '0'}"/><text x="${(c1.x + 14).toFixed(1)}" y="${(c1.y + 3).toFixed(1)}" fill="#fff" font-size="11">${txt}</text>${isSel ? handleCircle(c1, 'p1') : ''}</g>`);
          continue;
        }
        const c2 = toCoords(d.p2);
        if (!c2) continue;
        if (d.type === 'trendline') {
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="trendline" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><line x1="${c1.x.toFixed(1)}" y1="${c1.y.toFixed(1)}" x2="${c2.x.toFixed(1)}" y2="${c2.y.toFixed(1)}" stroke="transparent" stroke-width="12"/><line x1="${c1.x.toFixed(1)}" y1="${c1.y.toFixed(1)}" x2="${c2.x.toFixed(1)}" y2="${c2.y.toFixed(1)}" stroke="#0E6650" stroke-width="${isSel ? '2.8' : '2'}" ${dash} ${selRing}/><circle cx="${c1.x.toFixed(1)}" cy="${c1.y.toFixed(1)}" r="4" fill="#0E6650"/><circle cx="${c2.x.toFixed(1)}" cy="${c2.y.toFixed(1)}" r="4" fill="#0E6650"/>${isSel ? handleCircle(c1, 'p1') + handleCircle(c2, 'p2') : ''}</g>`);
        } else if (d.type === 'rect_zone') {
          const rx = Math.min(c1.x, c2.x), ry = Math.min(c1.y, c2.y);
          const rw = Math.max(8, Math.abs(c2.x - c1.x)), rh = Math.max(8, Math.abs(c2.y - c1.y));
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="rect_zone" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" fill="rgba(180,83,9,0.14)" stroke="#B45309" stroke-width="${isSel ? '2.2' : '1.5'}" ${dash}/>${isSel ? handleCircle(c1, 'p1') + handleCircle(c2, 'p2') : ''}</g>`);
        } else if (d.type === 'fib_retracement') {
          const xL = Math.min(c1.x, c2.x), xR = Math.max(c1.x + 90, c2.x);
          const span = d.p2.price - d.p1.price;
          const fibParts = [0, 0.382, 0.5, 0.618, 1].map((r) => {
            const pLvl = d.p2.price - span * r;
            const yLvl = candleSeries.priceToCoordinate(pLvl);
            if (yLvl == null) return '';
            return `<line x1="${xL.toFixed(1)}" y1="${yLvl.toFixed(1)}" x2="${xR.toFixed(1)}" y2="${yLvl.toFixed(1)}" stroke="transparent" stroke-width="10"/><line x1="${xL.toFixed(1)}" y1="${yLvl.toFixed(1)}" x2="${xR.toFixed(1)}" y2="${yLvl.toFixed(1)}" stroke="#1E5288" stroke-width="${isSel ? '1.9' : '1.3'}" stroke-dasharray="3 3"/><text x="${(xL + 4).toFixed(1)}" y="${(yLvl - 3).toFixed(1)}" fill="#1E5288" font-size="10" font-family="monospace">${(r * 100).toFixed(1)}% (${Math.round(pLvl)})</text>`;
          }).join('');
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="fib_retracement" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}>${fibParts}${isSel ? handleCircle(c1, 'p1') + handleCircle(c2, 'p2') : ''}</g>`);
        } else if (d.type === 'rr_box') {
          const rx = Math.min(c1.x, c2.x), rw = Math.max(60, Math.abs(c2.x - c1.x));
          const midY = (c1.y + c2.y) / 2;
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="rr_box" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><rect x="${rx.toFixed(1)}" y="${Math.min(c1.y, midY).toFixed(1)}" width="${rw.toFixed(1)}" height="${Math.abs(midY - c1.y).toFixed(1)}" fill="rgba(13,107,75,0.18)" stroke="#0D6B4B" stroke-width="${isSel ? '2' : '1'}"/><rect x="${rx.toFixed(1)}" y="${Math.min(midY, c2.y).toFixed(1)}" width="${rw.toFixed(1)}" height="${Math.abs(c2.y - midY).toFixed(1)}" fill="rgba(180,35,60,0.18)" stroke="#B4233C" stroke-width="${isSel ? '2' : '1'}"/>${isSel ? handleCircle(c1, 'p1') + handleCircle(c2, 'p2') : ''}</g>`);
        } else if (d.type === 'ruler') {
          const pct = d.p1.price > 0 ? (((d.p2.price - d.p1.price) / d.p1.price) * 100).toFixed(2) : '0.00';
          const mx = (c1.x + c2.x) / 2, my = (c1.y + c2.y) / 2;
          parts.push(`<g data-draw-id="${d.id}" data-draw-type="ruler" data-selected="${isSel ? 'true' : 'false'}" ${groupPointerStyle}><line x1="${c1.x.toFixed(1)}" y1="${c1.y.toFixed(1)}" x2="${c2.x.toFixed(1)}" y2="${c2.y.toFixed(1)}" stroke="transparent" stroke-width="12"/><line x1="${c1.x.toFixed(1)}" y1="${c1.y.toFixed(1)}" x2="${c2.x.toFixed(1)}" y2="${c2.y.toFixed(1)}" stroke="#1E5288" stroke-width="${isSel ? '2.4' : '1.6'}" stroke-dasharray="3 2"/><rect x="${(mx - 42).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="84" height="20" rx="4" fill="#1E5288"/><text x="${(mx - 34).toFixed(1)}" y="${(my + 3).toFixed(1)}" fill="#fff" font-size="11" font-family="monospace">${pct}%</text>${isSel ? handleCircle(c1, 'p1') + handleCircle(c2, 'p2') : ''}</g>`);
        }
      }
      svgEl.innerHTML = parts.join('');
    }

    let listenersActive = 6;
    svgEl.addEventListener('pointerdown', handlePointerDown);
    svgEl.addEventListener('pointermove', handlePointerMove);
    svgEl.addEventListener('dblclick', handleDoubleClick);
    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    chart.timeScale().subscribeVisibleLogicalRangeChange(render);

    return {
      TOOLS,
      setTool,
      cancelPending,
      selectDrawing,
      deleteSelected,
      updateNoteLabel,
      setMagnet,
      setLocked,
      setHidden,
      updateData,
      undo,
      redo,
      clearAll,
      render,
      getListenerCount: () => listenersActive,
      getState: () => ({ drawings: drawings.slice(), activeTool, selectedId, magnetEnabled, locked, hidden, canUndo: undoStack.length > 0, canRedo: redoStack.length > 0, storageKey, schemaVersion: 2 }),
      destroy: () => {
        finishDrag();
        svgEl.removeEventListener('pointerdown', handlePointerDown);
        svgEl.removeEventListener('pointermove', handlePointerMove);
        svgEl.removeEventListener('dblclick', handleDoubleClick);
        document.removeEventListener('pointerdown', handleOutsideClick);
        document.removeEventListener('keydown', handleKeyDown);
        try { chart.timeScale().unsubscribeVisibleLogicalRangeChange(render); } catch (_) {}
        listenersActive = 0;
      }
    };
  }

  return { TOOLS, timeKey, createSession };
});
