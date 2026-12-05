(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineOverlayRenderer = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var adapterSeq = 0;

  function elSvg(tag, attrs) {
    var n = root.document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var ks = Object.keys(attrs);
      for (var i = 0; i < ks.length; i++) {
        if (attrs[ks[i]] !== null && attrs[ks[i]] !== undefined) {
          n.setAttribute(ks[i], String(attrs[ks[i]]));
        }
      }
    }
    return n;
  }

  function createPineOverlayAdapter(deps) {
    var instances = new Map();
    var svgEl = null;
    var clipRectEl = null;
    var clipId = 'acPineClip_' + (++adapterSeq);
    var tableHostEl = null;
    var unsubRange = null;
    var resizeObs = null;
    var rafPending = false;
    var boundChart = null;
    var renderInvocations = 0;
    var limitations = [];
    var lastLabelLayout = { placedCount: 0, overlapCount: 0, clippedCount: 0 };

    function getChart() { return deps.getChart(); }
    function getCandleSeries() { return deps.getCandleSeries(); }
    function getBox() { return deps.getBox(); }
    function getCandles() { return deps.getCandles() || []; }
    function getLwc() { return deps.LightweightCharts || root.LightweightCharts; }

    function ensureOverlayHosts() {
      var box = getBox();
      if (!box) return null;
      try {
        if (root.getComputedStyle && root.getComputedStyle(box).position === 'static') {
          box.style.position = 'relative';
        }
      } catch (_) {}
      if (!svgEl || !box.contains(svgEl)) {
        svgEl = root.document.createElementNS(SVG_NS, 'svg');
        svgEl.setAttribute('class', 'ac-pine-svg');
        svgEl.setAttribute('data-pine-svg', clipId);
        svgEl.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden;z-index:4;';
        var defs = elSvg('defs');
        var cp = elSvg('clipPath', { id: clipId });
        clipRectEl = elSvg('rect', { x: 0, y: 0, width: box.clientWidth || 780, height: box.clientHeight || 420 });
        cp.appendChild(clipRectEl);
        defs.appendChild(cp);
        svgEl.appendChild(defs);
        box.appendChild(svgEl);
      }
      if (!tableHostEl || !box.contains(tableHostEl)) {
        tableHostEl = root.document.createElement('div');
        tableHostEl.setAttribute('class', 'ac-pine-table-host');
        tableHostEl.style.cssText = 'position:absolute;top:10px;right:74px;z-index:6;display:flex;flex-direction:column;gap:6px;pointer-events:none;max-width:min(340px,calc(100% - 84px));max-height:calc(100% - 28px);overflow:hidden;';
        box.appendChild(tableHostEl);
      }
      return { box: box, svg: svgEl, tableHost: tableHostEl };
    }

    function bindChartEvents() {
      var chart = getChart();
      var box = getBox();
      if (!chart || chart === boundChart) return;
      unbindChartEvents();
      boundChart = chart;
      try {
        var handler = function () { scheduleSvgRedraw(); };
        chart.timeScale().subscribeVisibleLogicalRangeChange(handler);
        unsubRange = function () {
          try { chart.timeScale().unsubscribeVisibleLogicalRangeChange(handler); } catch (_) {}
        };
      } catch (_) {}
      if (typeof ResizeObserver === 'function' && box) {
        resizeObs = new ResizeObserver(function () { scheduleSvgRedraw(); });
        resizeObs.observe(box);
      }
    }

    function unbindChartEvents() {
      if (unsubRange) { unsubRange(); unsubRange = null; }
      if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }
      boundChart = null;
    }

    function scheduleSvgRedraw() {
      if (rafPending) return;
      rafPending = true;
      var raf = root.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
      raf(function () {
        rafPending = false;
        redrawAllSvgInstances();
      });
    }

    function clearInstanceLwc(inst) {
      var chart = getChart();
      var cs = getCandleSeries();
      if (cs && inst.priceLines.length) {
        for (var i = 0; i < inst.priceLines.length; i++) {
          try { cs.removePriceLine(inst.priceLines[i]); } catch (_) {}
        }
      }
      inst.priceLines = [];
      if (chart && inst.lwcSeries.length) {
        for (var j = 0; j < inst.lwcSeries.length; j++) {
          try { chart.removeSeries(inst.lwcSeries[j].series); } catch (_) {}
        }
      }
      inst.lwcSeries = [];
      if (inst.barcolorApplied && cs) {
        inst.barcolorApplied = false;
        var candles = getCandles();
        if (candles.length) {
          try {
            cs.setData(candles.map(function (c) { return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }; }));
          } catch (_) {}
        }
      }
    }

    function clearInstanceDom(inst) {
      if (inst.svgGroup && inst.svgGroup.parentNode) inst.svgGroup.parentNode.removeChild(inst.svgGroup);
      inst.svgGroup = null;
      if (inst.tableEl && inst.tableEl.parentNode) inst.tableEl.parentNode.removeChild(inst.tableEl);
      inst.tableEl = null;
    }

    function resolvePaneIndex(viz) {
      if (viz.overlay) return 0;
      var nonOverlayIdx = 1;
      instances.forEach(function (other) {
        if (other.normalized && !other.normalized.viz.overlay && other.paneIndex >= nonOverlayIdx) {
          nonOverlayIdx = other.paneIndex + 1;
        }
      });
      return nonOverlayIdx;
    }

    function computeCoords(chart, cs, candles) {
      var ts = chart.timeScale();
      return {
        xIdx: function (idx) {
          if (idx === null || idx === undefined || !Number.isFinite(idx)) return null;
          return ts.logicalToCoordinate(idx);
        },
        xBarTime: function (tMs) {
          if (tMs === null || tMs === undefined || !Number.isFinite(tMs)) return null;
          var sec = tMs > 1e11 ? Math.floor(tMs / 1000) : Math.floor(tMs);
          var c = ts.timeToCoordinate(sec);
          if (c !== null && c !== undefined) return c;
          for (var i = 0; i < candles.length; i++) {
            if (candles[i].time >= sec) return ts.logicalToCoordinate(i);
          }
          return null;
        },
        yPrice: function (price) {
          if (price === null || price === undefined || !Number.isFinite(price)) return null;
          return cs.priceToCoordinate(price);
        }
      };
    }

    function getMainPaneHeight(chart, box, fallbackH) {
      try {
        if (chart && typeof chart.panes === 'function') {
          var panes = chart.panes();
          if (panes && panes[0] && typeof panes[0].getHeight === 'function') {
            var ph = panes[0].getHeight();
            if (Number.isFinite(ph) && ph > 20) return ph;
          }
        }
      } catch (_) {}
      try {
        var firstPaneCanvas = box.querySelector('.tv-lightweight-charts table tr:first-child td canvas');
        if (firstPaneCanvas) {
          var r = firstPaneCanvas.getBoundingClientRect();
          if (r && r.height > 20) return Math.round(r.height);
        }
      } catch (_) {}
      return fallbackH;
    }

    function renderSvgForInstance(inst) {
      var hosts = ensureOverlayHosts();
      var chart = getChart();
      var cs = getCandleSeries();
      var candles = getCandles();
      if (!hosts || !chart || !cs || !candles.length || !inst.normalized) return;

      if (!inst.svgGroup || !hosts.svg.contains(inst.svgGroup)) {
        inst.svgGroup = elSvg('g', { 'data-pine-instance': inst.instanceId, 'clip-path': 'url(#' + clipId + ')' });
        hosts.svg.appendChild(inst.svgGroup);
      } else {
        inst.svgGroup.setAttribute('clip-path', 'url(#' + clipId + ')');
      }
      var g = inst.svgGroup;
      var frag = root.document.createDocumentFragment();

      var viz = inst.normalized.viz;
      if (!viz.overlay) {
        g.replaceChildren();
        return; // SVG overlays bind directly to main candle price scale (pane 0)
      }

      var boxW = hosts.box.clientWidth || 780;
      var boxH = hosts.box.clientHeight || 420;
      var rightAxisW = 0;
      var timeAxisH = 26;
      try { rightAxisW = chart.priceScale('right').width() || 0; } catch (_) {}
      try { timeAxisH = chart.timeScale().height() || 26; } catch (_) {}
      var pane0H = getMainPaneHeight(chart, hosts.box, Math.max(1, boxH - timeAxisH));
      var plotW = Math.max(1, boxW - rightAxisW);
      if (clipRectEl) {
        clipRectEl.setAttribute('width', String(plotW));
        clipRectEl.setAttribute('height', String(Math.max(1, pane0H)));
      }
      if (hosts.tableHost) {
        hosts.tableHost.style.maxHeight = Math.max(60, pane0H - 16) + 'px';
      }
      var placedLabels = [];
      var overlapCount = 0;
      var clippedCount = 0;
      var coords = computeCoords(chart, cs, candles);
      var xCoord = function (v, xloc) { return xloc === 'bar_time' ? coords.xBarTime(v) : coords.xIdx(v); };

      var visRange = null;
      try { visRange = chart.timeScale().getVisibleLogicalRange(); } catch (_) {}
      var visFrom = visRange && Number.isFinite(visRange.from) ? Math.max(0, Math.floor(visRange.from) - 3) : 0;
      var visTo = visRange && Number.isFinite(visRange.to) ? Math.min(candles.length - 1, Math.ceil(visRange.to) + 3) : (candles.length - 1);

      // 1. bgcolors (culled to visible range)
      for (var bgi = 0; bgi < viz.bgcolors.length; bgi++) {
        var bg = viz.bgcolors[bgi];
        var cols = bg.colors || [];
        var off = bg.offset || 0;
        var bgStart = Math.max(0, visFrom - off);
        var bgEnd = Math.min(candles.length - 1, visTo - off);
        for (var i = bgStart; i <= bgEnd; i++) {
          var col = cols[i] || bg.color;
          if (!col) continue;
          var x0 = coords.xIdx(i + off - 0.5);
          var x1 = coords.xIdx(i + off + 0.5);
          if (x0 === null || x1 === null) continue;
          var left = Math.min(x0, x1);
          var w = Math.max(1, Math.abs(x1 - x0));
          frag.appendChild(elSvg('rect', { x: left.toFixed(1), y: 0, width: w.toFixed(1), height: pane0H, fill: col, 'fill-opacity': '0.22' }));
        }
      }

      // 2. fills between two plots (culled to visible range)
      for (var fi = 0; fi < viz.fills.length; fi++) {
        var fl = viz.fills[fi];
        var fCol = fl.color || 'rgba(59, 130, 246, 0.16)';
        if (fl.a && fl.b && fl.a.kind === 'plot' && fl.b.kind === 'plot') {
          var pA = viz.plots[fl.a.index];
          var pB = viz.plots[fl.b.index];
          if (pA && pB) {
            var topPts = [];
            var botPts = [];
            for (var pi = visFrom; pi <= visTo; pi++) {
              var va = pA.values[pi];
              var vb = pB.values[pi];
              if (va === null || vb === null) continue;
              var px = coords.xIdx(pi);
              var ya = coords.yPrice(va);
              var yb = coords.yPrice(vb);
              if (px === null || ya === null || yb === null) continue;
              topPts.push(px.toFixed(1) + ',' + ya.toFixed(1));
              botPts.unshift(px.toFixed(1) + ',' + yb.toFixed(1));
            }
            if (topPts.length >= 2) {
              frag.appendChild(elSvg('polygon', { points: topPts.concat(botPts).join(' '), fill: fCol, stroke: 'none' }));
            }
          }
        }
      }

      // 3. shapes / chars / arrows (culled to visible range)
      for (var si = 0; si < viz.shapes.length; si++) {
        var sh = viz.shapes[si];
        var sOff = sh.offset || 0;
        var shStart = Math.max(0, visFrom - sOff);
        var shEnd = Math.min(candles.length - 1, visTo - sOff);
        for (var k = shStart; k <= shEnd; k++) {
          if (!sh.condition[k]) continue;
          var sx = coords.xIdx(k + sOff);
          var priceAnchor = sh.location === 'belowbar' ? candles[k].low : candles[k].high;
          var sy = coords.yPrice(priceAnchor);
          if (sx === null || sy === null) continue;
          var sCol = (sh.colors && sh.colors[k]) || sh.color || '#2563EB';
          var dy = sh.location === 'belowbar' ? 12 : -12;
          frag.appendChild(elSvg('circle', { cx: sx.toFixed(1), cy: (sy + dy).toFixed(1), r: 4, fill: sCol }));
          if (sh.text) {
            var stxt = elSvg('text', { x: sx.toFixed(1), y: (sy + dy + (dy > 0 ? 12 : -7)).toFixed(1), 'text-anchor': 'middle', fill: sh.textcolor || sCol, 'font-size': '10', 'font-weight': '600' });
            stxt.textContent = sh.text;
            frag.appendChild(stxt);
          }
        }
      }

      for (var ci = 0; ci < viz.chars.length; ci++) {
        var ch = viz.chars[ci];
        var cOff = ch.offset || 0;
        var chStart = Math.max(0, visFrom - cOff);
        var chEnd = Math.min(candles.length - 1, visTo - cOff);
        for (var ck = chStart; ck <= chEnd; ck++) {
          if (!ch.condition[ck]) continue;
          var cx = coords.xIdx(ck + cOff);
          var cy = coords.yPrice(ch.location === 'belowbar' ? candles[ck].low : candles[ck].high);
          if (cx === null || cy === null) continue;
          var ctxt = elSvg('text', { x: cx.toFixed(1), y: (cy + (ch.location === 'belowbar' ? 14 : -10)).toFixed(1), 'text-anchor': 'middle', fill: (ch.colors && ch.colors[ck]) || ch.color || '#0F172A', 'font-size': '11', 'font-weight': '700' });
          ctxt.textContent = ch.char || '*';
          frag.appendChild(ctxt);
        }
      }

      // 4. drawings: box, line, label
      for (var di = 0; di < viz.drawings.length; di++) {
        var d = viz.drawings[di];
        if (d.kind === 'box') {
          var bs = d.state;
          var bx1 = xCoord(bs.left, bs.xloc);
          var bx2 = bs.extend === 'right' || bs.extend === 'both' ? boxW - 60 : xCoord(bs.right, bs.xloc);
          var by1 = coords.yPrice(bs.top);
          var by2 = coords.yPrice(bs.bottom);
          if (bx1 !== null && bx2 !== null && by1 !== null && by2 !== null) {
            var rx = Math.min(bx1, bx2);
            var ry = Math.min(by1, by2);
            var rw = Math.max(2, Math.abs(bx2 - bx1));
            var rh = Math.max(2, Math.abs(by2 - by1));
            frag.appendChild(elSvg('rect', {
              x: rx.toFixed(1), y: ry.toFixed(1), width: rw.toFixed(1), height: rh.toFixed(1),
              fill: bs.bgcolor || 'rgba(16,185,129,0.12)',
              stroke: bs.border_color || '#10B981',
              'stroke-width': bs.border_width || 1
            }));
          }
        } else if (d.kind === 'line') {
          var ls = d.state;
          var lx1 = xCoord(ls.x1, ls.xloc);
          var ly1 = coords.yPrice(ls.y1);
          var lx2 = ls.extend === 'right' || ls.extend === 'both' ? boxW - 60 : xCoord(ls.x2, ls.xloc);
          var ly2 = coords.yPrice(ls.y2);
          if (lx1 !== null && ly1 !== null && lx2 !== null && ly2 !== null) {
            var dash = ls.style === 'dashed' ? '6 4' : (ls.style === 'dotted' ? '2 3' : null);
            frag.appendChild(elSvg('line', {
              x1: lx1.toFixed(1), y1: ly1.toFixed(1), x2: lx2.toFixed(1), y2: ly2.toFixed(1),
              stroke: ls.color || '#0284C7', 'stroke-width': ls.width || 1.5, 'stroke-dasharray': dash
            }));
          }
        } else if (d.kind === 'label') {
          var lbs = d.state;
          var px = xCoord(lbs.x, lbs.xloc);
          var py = coords.yPrice(lbs.y);
          if (px !== null && py !== null && lbs.text) {
            if (!placedLabels) placedLabels = [];
            var lines = String(lbs.text).split('\n');
            var longest = 0;
            for (var li = 0; li < lines.length; li++) if (lines[li].length > longest) longest = lines[li].length;
            var pillW = Math.min(260, Math.max(54, longest * 6.8 + 14));
            var pillH = lines.length * 14 + 10;
            var maxLabelX = Math.max(4, plotW - pillW - 6);
            var maxLabelY = Math.max(4, pane0H - pillH - 4);
            var clampedX = Math.max(4, Math.min(maxLabelX, px - pillW / 2));
            var clampedY = Math.max(4, Math.min(maxLabelY, py - pillH / 2));
            var bestX = clampedX;
            var bestY = clampedY;
            var foundFree = false;
            var dxSteps = [0, -Math.min(120, pillW + 8), Math.min(120, pillW + 8)];
            var dySteps = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
            for (var dxi = 0; dxi < dxSteps.length && !foundFree; dxi++) {
              for (var dyi = 0; dyi < dySteps.length && !foundFree; dyi++) {
                var candX = Math.max(4, Math.min(maxLabelX, clampedX + dxSteps[dxi]));
                var candY = Math.max(4, Math.min(maxLabelY, clampedY + dySteps[dyi] * (pillH + 4)));
                var hit = false;
                for (var plIdx = 0; plIdx < placedLabels.length; plIdx++) {
                  var ob = placedLabels[plIdx];
                  if (candX < ob.x + ob.w + 3 && candX + pillW + 3 > ob.x &&
                      candY < ob.y + ob.h + 3 && candY + pillH + 3 > ob.y) {
                    hit = true;
                    break;
                  }
                }
                if (!hit) { bestX = candX; bestY = candY; foundFree = true; }
              }
            }
            if (!foundFree) overlapCount++;
            if (bestX < 4 || bestX + pillW > plotW || bestY < 4 || bestY + pillH > pane0H) clippedCount++;
            clampedX = bestX;
            clampedY = bestY;
            placedLabels.push({ x: clampedX, y: clampedY, w: pillW, h: pillH });

            if (Math.abs(clampedX + pillW / 2 - px) > 8 || Math.abs(clampedY + pillH / 2 - py) > 8) {
              frag.appendChild(elSvg('line', {
                x1: px.toFixed(1), y1: py.toFixed(1),
                x2: (clampedX + pillW / 2).toFixed(1), y2: (clampedY + pillH / 2).toFixed(1),
                stroke: lbs.color || '#475569', 'stroke-width': 1, 'stroke-dasharray': '2 2'
              }));
            }
            frag.appendChild(elSvg('rect', {
              x: clampedX.toFixed(1), y: clampedY.toFixed(1), width: pillW.toFixed(1), height: pillH.toFixed(1),
              rx: 5, fill: lbs.color || '#1E293B', 'fill-opacity': '0.92'
            }));
            for (var lt = 0; lt < lines.length; lt++) {
              var tEl = elSvg('text', {
                x: (clampedX + 7).toFixed(1), y: (clampedY + 15 + lt * 14).toFixed(1),
                fill: lbs.textcolor || '#FFFFFF', 'font-size': '11', 'font-family': 'Inter, system-ui, sans-serif'
              });
              tEl.textContent = lines[lt];
              frag.appendChild(tEl);
            }
          }
        }
      }
      g.replaceChildren(frag);
      lastLabelLayout = { placedCount: placedLabels.length, overlapCount: overlapCount, clippedCount: clippedCount };
    }

    function renderTablesForInstance(inst) {
      var hosts = ensureOverlayHosts();
      if (!hosts || !inst.normalized) return;
      if (inst.tableEl && inst.tableEl.parentNode) inst.tableEl.parentNode.removeChild(inst.tableEl);
      inst.tableEl = null;

      var tables = inst.normalized.viz.drawings.filter(function (d) { return d.kind === 'table'; });
      if (!tables.length) return;

      var wrap = root.document.createElement('div');
      wrap.setAttribute('data-pine-instance', inst.instanceId);
      wrap.style.cssText = 'pointer-events:auto;background:rgba(15,23,42,0.92);color:#F8FAFC;border:1px solid rgba(148,163,184,0.35);border-radius:8px;font-size:11px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.2);';

      var head = root.document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-bottom:1px solid rgba(148,163,184,0.22);min-height:32px;';
      var title = root.document.createElement('strong');
      title.textContent = inst.title || 'Pine Table';
      var btn = root.document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Ciutkan';
      btn.style.cssText = 'background:transparent;border:1px solid rgba(148,163,184,0.4);color:#F8FAFC;border-radius:4px;padding:2px 8px;cursor:pointer;min-height:24px;font-size:11px;';
      head.appendChild(title);
      head.appendChild(btn);
      wrap.appendChild(head);

      var body = root.document.createElement('div');
      body.style.cssText = 'padding:6px 8px;max-height:240px;overflow:auto;';

      for (var ti = 0; ti < tables.length; ti++) {
        var st = tables[ti].state;
        var tbl = root.document.createElement('table');
        tbl.style.cssText = 'border-collapse:collapse;width:100%;';
        for (var r = 0; r < st.rows; r++) {
          var tr = root.document.createElement('tr');
          var hasContent = false;
          for (var c = 0; c < st.columns; c++) {
            var val = st['cell:' + r + ':' + c];
            var td = root.document.createElement('td');
            td.style.cssText = 'padding:3px 6px;border:1px solid rgba(148,163,184,0.18);white-space:pre-line;';
            td.textContent = val != null ? String(val) : '';
            if (val != null && String(val) !== '') hasContent = true;
            tr.appendChild(td);
          }
          if (hasContent) tbl.appendChild(tr);
        }
        body.appendChild(tbl);
      }

      btn.addEventListener('click', function () {
        var collapsed = !body.hidden;
        body.hidden = collapsed;
        btn.textContent = collapsed ? 'Buka' : 'Ciutkan';
      });
      wrap.appendChild(body);
      hosts.tableHost.appendChild(wrap);
      inst.tableEl = wrap;
    }

    function redrawAllSvgInstances() {
      instances.forEach(function (inst) { renderSvgForInstance(inst); });
    }

    function renderNormalized(instanceId, normalized, opts) {
      var chart = getChart();
      var cs = getCandleSeries();
      var candles = getCandles();
      var LWC = getLwc();
      if (!chart || !cs || !candles.length || !LWC) return { ok: false, reason: 'CHART_NOT_READY' };

      renderInvocations++;
      bindChartEvents();
      ensureOverlayHosts();

      var inst = instances.get(instanceId);
      if (!inst) {
        inst = {
          instanceId: instanceId,
          title: (opts && opts.title) || instanceId,
          renderIdentity: (opts && opts.renderIdentity) || null,
          paneIndex: resolvePaneIndex(normalized.viz),
          lwcSeries: [],
          priceLines: [],
          barcolorApplied: false,
          svgGroup: null,
          tableEl: null,
          normalized: null
        };
        instances.set(instanceId, inst);
      }
      clearInstanceLwc(inst);
      inst.title = (opts && opts.title) || inst.title;
      inst.renderIdentity = (opts && opts.renderIdentity) || null;
      inst.normalized = normalized;
      var viz = normalized.viz;

      // 1. Plots on persistent mainChart (overlay=pane 0, non-overlay=inst.paneIndex)
      for (var pi = 0; pi < viz.plots.length; pi++) {
        var p = viz.plots[pi];
        var pane = p.forceOverlay ? 0 : inst.paneIndex;
        var seriesType = (p.style === 'histogram' || p.style === 'columns') ? LWC.HistogramSeries : (p.style === 'area' || p.style === 'areabr' ? LWC.AreaSeries : LWC.LineSeries);
        var s = chart.addSeries(seriesType, {
          color: p.color || '#2563EB',
          lineWidth: Math.min(4, Math.max(1, p.linewidth || 1)),
          title: p.title || '',
          lastValueVisible: false,
          priceLineVisible: false
        }, pane);
        var data = [];
        for (var i = 0; i < candles.length; i++) {
          var v = p.values[i];
          if (v === null || !Number.isFinite(v)) continue;
          var pt = { time: candles[i].time, value: v };
          if (p.colors && p.colors[i]) pt.color = p.colors[i];
          data.push(pt);
        }
        s.setData(data);
        inst.lwcSeries.push({ series: s, paneIndex: pane });
      }

      // 2. Hlines via createPriceLine on primary candleSeries (when overlay) or first pane series
      var lineHost = viz.overlay ? cs : (inst.lwcSeries[0] ? inst.lwcSeries[0].series : cs);
      for (var hi = 0; hi < viz.hlines.length; hi++) {
        var hl = viz.hlines[hi];
        if (hl.price === null || !Number.isFinite(hl.price)) continue;
        try {
          var pl = lineHost.createPriceLine({
            price: hl.price,
            color: hl.color || '#64748B',
            lineWidth: Math.min(4, Math.max(1, hl.linewidth || 1)),
            lineStyle: hl.linestyle === 'dashed' ? 2 : (hl.linestyle === 'dotted' ? 1 : 0),
            axisLabelVisible: true,
            title: hl.title || ''
          });
          inst.priceLines.push(pl);
        } catch (_) {}
      }

      // 3. Plot candles / plotbars
      var candleDefs = viz.candles.concat(viz.plotbars);
      for (var ci = 0; ci < candleDefs.length; ci++) {
        var cd = candleDefs[ci];
        var cPane = cd.forceOverlay ? 0 : inst.paneIndex;
        var cSer = chart.addSeries(LWC.CandlestickSeries, { title: cd.title || 'PineCandle' }, cPane);
        var cData = [];
        for (var j = 0; j < candles.length; j++) {
          if (cd.open[j] === null || cd.high[j] === null || cd.low[j] === null || cd.close[j] === null) continue;
          cData.push({ time: candles[j].time, open: cd.open[j], high: cd.high[j], low: cd.low[j], close: cd.close[j] });
        }
        cSer.setData(cData);
        inst.lwcSeries.push({ series: cSer, paneIndex: cPane });
      }

      // 4. Barcolors on base candleSeries (single instance application)
      if (viz.barcolors.length) {
        var bcData = candles.map(function (c, idx) {
          var custom = null;
          for (var b = 0; b < viz.barcolors.length; b++) {
            var bSpec = viz.barcolors[b];
            var col = (bSpec.colors && bSpec.colors[idx]) || bSpec.color;
            if (col) custom = col;
          }
          return custom
            ? { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, color: custom, wickColor: custom, borderColor: custom }
            : { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close };
        });
        cs.setData(bcData);
        inst.barcolorApplied = true;
      }

      // 5. SVG overlays & collapsible HTML tables
      renderSvgForInstance(inst);
      renderTablesForInstance(inst);

      return { ok: true, instanceId: instanceId, seriesAdded: inst.lwcSeries.length, priceLines: inst.priceLines.length };
    }

    function removeInstance(instanceId) {
      var inst = instances.get(instanceId);
      if (!inst) return false;
      clearInstanceLwc(inst);
      clearInstanceDom(inst);
      instances.delete(instanceId);
      return true;
    }

    function clearAll() {
      instances.forEach(function (inst) {
        clearInstanceLwc(inst);
        clearInstanceDom(inst);
      });
      instances.clear();
    }

    function destroy() {
      clearAll();
      unbindChartEvents();
      if (svgEl && svgEl.parentNode) svgEl.parentNode.removeChild(svgEl);
      if (tableHostEl && tableHostEl.parentNode) tableHostEl.parentNode.removeChild(tableHostEl);
      svgEl = null;
      tableHostEl = null;
    }

    function getDiagnostics() {
      var seriesTotal = 0;
      var priceLineTotal = 0;
      var svgNodes = svgEl ? svgEl.querySelectorAll('*').length : 0;
      var tablesTotal = tableHostEl ? tableHostEl.querySelectorAll('table').length : 0;
      var outIdentities = {};
      instances.forEach(function (inst) {
        seriesTotal += inst.lwcSeries.length;
        priceLineTotal += inst.priceLines.length;
        outIdentities[inst.instanceId] = inst.renderIdentity || null;
      });
      return {
        activeInstanceCount: instances.size,
        instanceIds: Array.from(instances.keys()),
        renderIdentities: outIdentities,
        seriesCount: seriesTotal,
        priceLineCount: priceLineTotal,
        svgNodeCount: svgNodes,
        tableCount: tablesTotal,
        renderInvocations: renderInvocations,
        labelLayout: Object.assign({}, lastLabelLayout),
        limitations: limitations.slice()
      };
    }

    return Object.freeze({
      renderNormalized: renderNormalized,
      removeInstance: removeInstance,
      redrawAllSvgInstances: redrawAllSvgInstances,
      clearAll: clearAll,
      destroy: destroy,
      getDiagnostics: getDiagnostics
    });
  }

  return Object.freeze({ createPineOverlayAdapter: createPineOverlayAdapter });
});
