(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineSchema = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';

  var SCHEMA_VERSION = '2.0-dr';
  var MAX_OUTPUT_BYTES = 1048576;
  var MAX_CODE_BYTES = 262144;
  var MAX_BARS = 10000;
  var MAX_DEPTH = 8;
  var MAX_TEXT_LEN = 2048;
  var MAX_WARNING_LEN = 512;
  var MAX_WARNINGS = 100;
  var MAX_COLOR_LEN = 64;
  var MAX_PLOTS = 200;
  var MAX_DRAWINGS = 500;
  var MAX_TABLE_ROWS = 50;
  var MAX_TABLE_COLS = 20;
  var MAX_TABLE_CELLS = 500;

  var ENVELOPE_KEYS = new Set(['schemaVersion', 'timestamps', 'viz', 'warnings']);
  var VIZ_KEYS = new Set(['overlay', 'plots', 'shapes', 'chars', 'arrows', 'hlines', 'fills', 'barcolors', 'bgcolors', 'candles', 'plotbars', 'drawings']);
  var PLOT_KEYS = new Set(['id', 'title', 'style', 'linewidth', 'color', 'colors', 'display', 'forceOverlay', 'histbase', 'offset', 'trackprice', 'values']);
  var SHAPE_KEYS = new Set(['title', 'style', 'location', 'color', 'colors', 'textcolor', 'size', 'text', 'offset', 'forceOverlay', 'condition', 'values']);
  var CHAR_KEYS = new Set(['title', 'char', 'location', 'color', 'colors', 'textcolor', 'size', 'text', 'offset', 'forceOverlay', 'condition', 'values']);
  var ARROW_KEYS = new Set(['title', 'color', 'colors', 'offset', 'forceOverlay', 'minheight', 'maxheight', 'values']);
  var HLINE_KEYS = new Set(['price', 'title', 'color', 'linestyle', 'linewidth']);
  var FILL_KEYS = new Set(['a', 'b', 'title', 'color', 'colors']);
  var FILL_REF_KEYS = new Set(['kind', 'index']);
  var BARCOLOR_KEYS = new Set(['color', 'colors', 'offset']);
  var BGCOLOR_KEYS = new Set(['color', 'colors', 'offset', 'forceOverlay']);
  var CANDLE_KEYS = new Set(['title', 'color', 'colors', 'wickcolor', 'bordercolor', 'forceOverlay', 'open', 'high', 'low', 'close']);
  var PLOTBAR_KEYS = new Set(['title', 'color', 'colors', 'forceOverlay', 'open', 'high', 'low', 'close']);
  var DRAWING_ENVELOPE_KEYS = new Set(['kind', 'id', 'bar', 'state']);
  var LINE_STATE_KEYS = new Set(['x1', 'y1', 'x2', 'y2', 'xloc', 'extend', 'color', 'style', 'width']);
  var LABEL_STATE_KEYS = new Set(['x', 'y', 'xloc', 'yloc', 'text', 'style', 'size', 'color', 'textcolor']);
  var BOX_STATE_KEYS = new Set(['left', 'top', 'right', 'bottom', 'xloc', 'extend', 'bgcolor', 'border_color', 'border_width', 'border_style', 'text', 'text_color']);
  var TABLE_BASE_KEYS = new Set(['position', 'rows', 'columns', 'bgcolor', 'frame_color', 'frame_width', 'border_color', 'border_width', 'cells']);
  var TABLE_CELL_KEYS = new Set(['row', 'col', 'text', 'bgcolor', 'text_color', 'text_size', 'text_halign', 'text_valign']);

  var PLOT_STYLES = new Set(['line', 'stepline', 'histogram', 'area', 'columns', 'circles', 'cross', 'linebr', 'steplinebr', 'areabr']);
  var DISPLAY_VALUES = new Set(['all', 'none', 'pane', 'data_window', 'status_line', 'price_scale']);
  var XLOC_VALUES = new Set(['bar_index', 'bar_time']);
  var YLOC_VALUES = new Set(['price', 'abovebar', 'belowbar']);
  var EXTEND_VALUES = new Set(['none', 'left', 'right', 'both']);
  var LINE_STYLES = new Set(['solid', 'dotted', 'dashed', 'arrow_left', 'arrow_right', 'arrow_both']);
  var SIZE_VALUES = new Set(['auto', 'tiny', 'small', 'normal', 'large', 'huge']);
  var INPUT_KEYS = new Set(['workspaceId', 'code', 'bars', 'chartTf', 'ticker', 'syminfo', 'inputs', 'deadlineBudgetMs', 'scriptRevision']);
  var BAR_KEYS = new Set(['time', 'open', 'high', 'low', 'close', 'volume']);

  function isPlainObject(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    var proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
  }

  function assertAllowedKeys(obj, allowed, label) {
    if (!isPlainObject(obj)) throw new Error('INVALID_OBJECT:' + label);
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      if (!allowed.has(keys[i])) throw new Error('UNKNOWN_FIELD:' + label + '.' + keys[i]);
    }
  }

  function checkDepth(v, depth) {
    if (depth > MAX_DEPTH) throw new Error('MAX_DEPTH_EXCEEDED');
    if (v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (var i = 0; i < v.length; i++) checkDepth(v[i], depth + 1);
      return;
    }
    if (!isPlainObject(v)) throw new Error('INVALID_PROTOTYPE');
    var keys = Object.keys(v);
    for (var j = 0; j < keys.length; j++) checkDepth(v[keys[j]], depth + 1);
  }

  function assertNumOrNull(v, label) {
    if (v === null) return;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('INVALID_NUM:' + label);
  }

  function assertFiniteNum(v, label) {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('INVALID_FINITE_NUM:' + label);
  }

  function assertIntRange(v, min, max, label) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
      throw new Error('INVALID_INT_RANGE:' + label);
    }
  }

  function assertOptText(v, maxLen, label) {
    if (v === null || v === undefined) return;
    if (typeof v !== 'string' || v.length > maxLen) throw new Error('INVALID_TEXT:' + label);
  }

  function assertOptColor(v, label) {
    if (v === null || v === undefined) return;
    if (typeof v !== 'string' || v.length === 0 || v.length > MAX_COLOR_LEN) {
      throw new Error('INVALID_COLOR:' + label);
    }
  }

  function assertEnumOrNull(v, allowed, label) {
    if (v === null || v === undefined) return;
    if (typeof v !== 'string' || !allowed.has(v)) throw new Error('INVALID_ENUM:' + label);
  }

  function assertSeriesValues(arr, n, label) {
    if (!Array.isArray(arr) || arr.length !== n) throw new Error('INVALID_SERIES_LEN:' + label);
    for (var i = 0; i < arr.length; i++) assertNumOrNull(arr[i], label + '[' + i + ']');
  }

  function assertSeriesColors(arr, n, label) {
    if (arr === null || arr === undefined) return;
    if (!Array.isArray(arr) || arr.length !== n) throw new Error('INVALID_COLOR_SERIES_LEN:' + label);
    for (var i = 0; i < arr.length; i++) assertOptColor(arr[i], label + '[' + i + ']');
  }

  function assertConditionSeries(arr, n, label) {
    if (!Array.isArray(arr) || arr.length !== n) throw new Error('INVALID_CONDITION_LEN:' + label);
    for (var i = 0; i < arr.length; i++) {
      var v = arr[i];
      if (v !== null && typeof v !== 'boolean' && (typeof v !== 'number' || !Number.isFinite(v))) {
        throw new Error('INVALID_CONDITION_VAL:' + label + '[' + i + ']');
      }
    }
  }

  function assertFillRef(ref, label) {
    if (ref === null) return;
    assertAllowedKeys(ref, FILL_REF_KEYS, label);
    if (ref.kind !== 'plot' && ref.kind !== 'hline') throw new Error('INVALID_FILL_REF_KIND:' + label);
    assertIntRange(ref.index, 0, MAX_PLOTS - 1, label + '.index');
  }

  function validateExecutionInput(input) {
    assertAllowedKeys(input, INPUT_KEYS, 'input');
    checkDepth(input, 0);
    if (typeof input.workspaceId !== 'string' || !input.workspaceId || input.workspaceId.length > 64) {
      throw new Error('INVALID_WORKSPACE_ID');
    }
    if (typeof input.code !== 'string' || input.code.length === 0) throw new Error('INVALID_CODE');
    var codeBytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(input.code).length : Buffer.byteLength(input.code, 'utf8');
    if (codeBytes > MAX_CODE_BYTES) throw new Error('CODE_TOO_LARGE');

    assertAllowedKeys(input.bars, BAR_KEYS, 'input.bars');
    if (!Array.isArray(input.bars.time) || input.bars.time.length === 0 || input.bars.time.length > MAX_BARS) {
      throw new Error('INVALID_BARS_TIME');
    }
    var n = input.bars.time.length;
    var reqFields = ['time', 'open', 'high', 'low', 'close'];
    for (var f = 0; f < reqFields.length; f++) {
      var arr = input.bars[reqFields[f]];
      if (!Array.isArray(arr) || arr.length !== n) throw new Error('INVALID_BARS_LEN:' + reqFields[f]);
      for (var i = 0; i < n; i++) assertFiniteNum(arr[i], 'bars.' + reqFields[f] + '[' + i + ']');
    }
    if (input.bars.volume !== undefined) {
      if (!Array.isArray(input.bars.volume) || input.bars.volume.length !== n) throw new Error('INVALID_BARS_LEN:volume');
      for (var v = 0; v < n; v++) assertNumOrNull(input.bars.volume[v], 'bars.volume[' + v + ']');
    }

    if (typeof input.chartTf !== 'string' || !input.chartTf || input.chartTf.length > 16) throw new Error('INVALID_CHART_TF');
    if (typeof input.ticker !== 'string' || !input.ticker || input.ticker.length > 32) throw new Error('INVALID_TICKER');
    if (!isPlainObject(input.syminfo)) throw new Error('INVALID_SYMINFO');
    if (input.inputs !== undefined && !isPlainObject(input.inputs)) throw new Error('INVALID_INPUTS');
    if (input.deadlineBudgetMs !== undefined) assertIntRange(input.deadlineBudgetMs, 100, 15000, 'deadlineBudgetMs');
    return true;
  }

  function validateFullOutput(out, expectedTimestamps) {
    assertAllowedKeys(out, ENVELOPE_KEYS, 'output');
    checkDepth(out, 0);
    if (out.schemaVersion !== SCHEMA_VERSION) throw new Error('INVALID_SCHEMA_VERSION');
    if (!Array.isArray(expectedTimestamps) || expectedTimestamps.length === 0) throw new Error('INVALID_EXPECTED_TIMESTAMPS');
    if (!Array.isArray(out.timestamps) || out.timestamps.length === 0 || out.timestamps.length !== expectedTimestamps.length) {
      throw new Error('TIMESTAMP_LENGTH_MISMATCH');
    }
    var n = expectedTimestamps.length;
    for (var t = 0; t < n; t++) {
      assertFiniteNum(out.timestamps[t], 'timestamps[' + t + ']');
      if (out.timestamps[t] !== expectedTimestamps[t]) throw new Error('TIMESTAMP_VALUE_MISMATCH');
    }

    if (!Array.isArray(out.warnings) || out.warnings.length > MAX_WARNINGS) throw new Error('INVALID_WARNINGS');
    for (var w = 0; w < out.warnings.length; w++) {
      if (typeof out.warnings[w] !== 'string' || out.warnings[w].length > MAX_WARNING_LEN) throw new Error('INVALID_WARNING_ITEM');
    }

    var viz = out.viz;
    assertAllowedKeys(viz, VIZ_KEYS, 'viz');
    if (typeof viz.overlay !== 'boolean') throw new Error('INVALID_VIZ_OVERLAY');

    var arrayFields = ['plots', 'shapes', 'chars', 'arrows', 'hlines', 'fills', 'barcolors', 'bgcolors', 'candles', 'plotbars', 'drawings'];
    for (var af = 0; af < arrayFields.length; af++) {
      var k = arrayFields[af];
      if (!Array.isArray(viz[k])) throw new Error('INVALID_' + k.toUpperCase() + '_ARRAY');
    }

    if (viz.plots.length > MAX_PLOTS) throw new Error('PLOTS_LIMIT');
    for (var pi = 0; pi < viz.plots.length; pi++) {
      var p = viz.plots[pi];
      assertAllowedKeys(p, PLOT_KEYS, 'plot');
      assertFiniteNum(p.id, 'plot.id');
      assertOptText(p.title, MAX_TEXT_LEN, 'plot.title');
      if (p.style !== undefined && p.style !== null && !PLOT_STYLES.has(p.style)) throw new Error('INVALID_PLOT_STYLE');
      if (p.linewidth !== undefined && p.linewidth !== null) assertIntRange(p.linewidth, 1, 10, 'plot.linewidth');
      assertOptColor(p.color, 'plot.color');
      assertSeriesColors(p.colors, n, 'plot.colors');
      assertEnumOrNull(p.display, DISPLAY_VALUES, 'plot.display');
      if (p.forceOverlay !== undefined && typeof p.forceOverlay !== 'boolean') throw new Error('INVALID_PLOT_FORCE_OVERLAY');
      if (p.histbase !== undefined && p.histbase !== null) assertFiniteNum(p.histbase, 'plot.histbase');
      if (p.offset !== undefined && p.offset !== null) assertIntRange(p.offset, -500, 500, 'plot.offset');
      if (p.trackprice !== undefined && typeof p.trackprice !== 'boolean') throw new Error('INVALID_PLOT_TRACKPRICE');
      assertSeriesValues(p.values, n, 'plot.values');
    }

    for (var si = 0; si < viz.shapes.length; si++) {
      var sh = viz.shapes[si];
      assertAllowedKeys(sh, SHAPE_KEYS, 'shape');
      assertOptText(sh.title, MAX_TEXT_LEN, 'shape.title');
      assertOptText(sh.text, MAX_TEXT_LEN, 'shape.text');
      assertOptColor(sh.color, 'shape.color');
      assertSeriesColors(sh.colors, n, 'shape.colors');
      assertOptColor(sh.textcolor, 'shape.textcolor');
      if (sh.offset !== undefined && sh.offset !== null) assertIntRange(sh.offset, -500, 500, 'shape.offset');
      assertConditionSeries(sh.condition, n, 'shape.condition');
      if (sh.values !== null && sh.values !== undefined) assertSeriesValues(sh.values, n, 'shape.values');
    }

    for (var ci = 0; ci < viz.chars.length; ci++) {
      var ch = viz.chars[ci];
      assertAllowedKeys(ch, CHAR_KEYS, 'char');
      assertOptText(ch.title, MAX_TEXT_LEN, 'char.title');
      assertOptText(ch.char, 16, 'char.char');
      assertOptText(ch.text, MAX_TEXT_LEN, 'char.text');
      assertOptColor(ch.color, 'char.color');
      assertSeriesColors(ch.colors, n, 'char.colors');
      assertOptColor(ch.textcolor, 'char.textcolor');
      if (ch.offset !== undefined && ch.offset !== null) assertIntRange(ch.offset, -500, 500, 'char.offset');
      assertConditionSeries(ch.condition, n, 'char.condition');
      if (ch.values !== null && ch.values !== undefined) assertSeriesValues(ch.values, n, 'char.values');
    }

    for (var ai = 0; ai < viz.arrows.length; ai++) {
      var ar = viz.arrows[ai];
      assertAllowedKeys(ar, ARROW_KEYS, 'arrow');
      assertOptText(ar.title, MAX_TEXT_LEN, 'arrow.title');
      assertOptColor(ar.color, 'arrow.color');
      assertSeriesColors(ar.colors, n, 'arrow.colors');
      if (ar.offset !== undefined && ar.offset !== null) assertIntRange(ar.offset, -500, 500, 'arrow.offset');
      if (ar.minheight !== undefined && ar.minheight !== null) assertFiniteNum(ar.minheight, 'arrow.minheight');
      if (ar.maxheight !== undefined && ar.maxheight !== null) assertFiniteNum(ar.maxheight, 'arrow.maxheight');
      assertSeriesValues(ar.values, n, 'arrow.values');
    }

    for (var hi = 0; hi < viz.hlines.length; hi++) {
      var hl = viz.hlines[hi];
      assertAllowedKeys(hl, HLINE_KEYS, 'hline');
      assertNumOrNull(hl.price, 'hline.price');
      assertOptText(hl.title, MAX_TEXT_LEN, 'hline.title');
      assertOptColor(hl.color, 'hline.color');
      if (hl.linewidth !== undefined && hl.linewidth !== null) assertIntRange(hl.linewidth, 1, 10, 'hline.linewidth');
    }

    for (var fi = 0; fi < viz.fills.length; fi++) {
      var fl = viz.fills[fi];
      assertAllowedKeys(fl, FILL_KEYS, 'fill');
      assertFillRef(fl.a, 'fill.a');
      assertFillRef(fl.b, 'fill.b');
      if (!fl.a || !fl.b) throw new Error('INVALID_FILL_PAIR');
      assertOptColor(fl.color, 'fill.color');
      assertSeriesColors(fl.colors, n, 'fill.colors');
      assertOptText(fl.title, MAX_TEXT_LEN, 'fill.title');
    }

    for (var bci = 0; bci < viz.barcolors.length; bci++) {
      var bc = viz.barcolors[bci];
      assertAllowedKeys(bc, BARCOLOR_KEYS, 'barcolor');
      assertOptColor(bc.color, 'barcolor.color');
      assertSeriesColors(bc.colors, n, 'barcolor.colors');
      if (bc.offset !== undefined && bc.offset !== null) assertIntRange(bc.offset, -500, 500, 'barcolor.offset');
    }

    for (var bgi = 0; bgi < viz.bgcolors.length; bgi++) {
      var bg = viz.bgcolors[bgi];
      assertAllowedKeys(bg, BGCOLOR_KEYS, 'bgcolor');
      assertOptColor(bg.color, 'bgcolor.color');
      assertSeriesColors(bg.colors, n, 'bgcolor.colors');
      if (bg.offset !== undefined && bg.offset !== null) assertIntRange(bg.offset, -500, 500, 'bgcolor.offset');
    }

    for (var cni = 0; cni < viz.candles.length; cni++) {
      var cn = viz.candles[cni];
      assertAllowedKeys(cn, CANDLE_KEYS, 'candle');
      assertSeriesColors(cn.colors, n, 'candle.colors');
      assertSeriesValues(cn.open, n, 'candle.open');
      assertSeriesValues(cn.high, n, 'candle.high');
      assertSeriesValues(cn.low, n, 'candle.low');
      assertSeriesValues(cn.close, n, 'candle.close');
    }

    for (var pbi = 0; pbi < viz.plotbars.length; pbi++) {
      var pb = viz.plotbars[pbi];
      assertAllowedKeys(pb, PLOTBAR_KEYS, 'plotbar');
      assertSeriesColors(pb.colors, n, 'plotbar.colors');
      assertSeriesValues(pb.open, n, 'plotbar.open');
      assertSeriesValues(pb.high, n, 'plotbar.high');
      assertSeriesValues(pb.low, n, 'plotbar.low');
      assertSeriesValues(pb.close, n, 'plotbar.close');
    }

    if (viz.drawings.length > MAX_DRAWINGS) throw new Error('DRAWINGS_LIMIT');
    for (var di = 0; di < viz.drawings.length; di++) {
      var d = viz.drawings[di];
      assertAllowedKeys(d, DRAWING_ENVELOPE_KEYS, 'drawing');
      assertFiniteNum(d.id, 'drawing.id');
      assertFiniteNum(d.bar, 'drawing.bar');
      if (d.kind === 'line') {
        assertAllowedKeys(d.state, LINE_STATE_KEYS, 'line.state');
        var lCoords = ['x1', 'y1', 'x2', 'y2'];
        for (var lc = 0; lc < lCoords.length; lc++) {
          var lv = d.state[lCoords[lc]];
          if (lv !== null && (typeof lv !== 'number' || !Number.isFinite(lv))) {
            throw new Error('INVALID_LINE_COORD:' + lCoords[lc]);
          }
        }
        assertEnumOrNull(d.state.xloc, XLOC_VALUES, 'line.xloc');
        assertEnumOrNull(d.state.extend, EXTEND_VALUES, 'line.extend');
        assertEnumOrNull(d.state.style, LINE_STYLES, 'line.style');
        assertOptColor(d.state.color, 'line.color');
        if (d.state.width !== undefined && d.state.width !== null) assertIntRange(d.state.width, 1, 20, 'line.width');
      } else if (d.kind === 'label') {
        assertAllowedKeys(d.state, LABEL_STATE_KEYS, 'label.state');
        assertNumOrNull(d.state.x, 'label.x');
        assertNumOrNull(d.state.y, 'label.y');
        assertEnumOrNull(d.state.xloc, XLOC_VALUES, 'label.xloc');
        assertEnumOrNull(d.state.yloc, YLOC_VALUES, 'label.yloc');
        assertEnumOrNull(d.state.size, SIZE_VALUES, 'label.size');
        assertOptText(d.state.text, MAX_TEXT_LEN, 'label.text');
        assertOptColor(d.state.color, 'label.color');
        assertOptColor(d.state.textcolor, 'label.textcolor');
      } else if (d.kind === 'box') {
        assertAllowedKeys(d.state, BOX_STATE_KEYS, 'box.state');
        var bCoords = ['left', 'top', 'right', 'bottom'];
        for (var bc2 = 0; bc2 < bCoords.length; bc2++) assertNumOrNull(d.state[bCoords[bc2]], 'box.' + bCoords[bc2]);
        assertEnumOrNull(d.state.xloc, XLOC_VALUES, 'box.xloc');
        assertEnumOrNull(d.state.extend, EXTEND_VALUES, 'box.extend');
        assertOptText(d.state.text, MAX_TEXT_LEN, 'box.text');
        assertOptColor(d.state.bgcolor, 'box.bgcolor');
        assertOptColor(d.state.border_color, 'box.border_color');
        assertOptColor(d.state.text_color, 'box.text_color');
      } else if (d.kind === 'table') {
        if (!isPlainObject(d.state)) throw new Error('INVALID_OBJECT:table.state');
        assertIntRange(d.state.rows, 0, MAX_TABLE_ROWS, 'table.rows');
        assertIntRange(d.state.columns, 0, MAX_TABLE_COLS, 'table.columns');
        var tKeys = Object.keys(d.state);
        for (var tk = 0; tk < tKeys.length; tk++) {
          var key = tKeys[tk];
          if (TABLE_BASE_KEYS.has(key)) continue;
          var m = /^cell:(\d+):(\d+)$/.exec(key);
          if (!m) throw new Error('UNKNOWN_FIELD:table.state.' + key);
          var rIdx = Number(m[1]);
          var cIdx = Number(m[2]);
          if (rIdx < 0 || rIdx >= d.state.rows || cIdx < 0 || cIdx >= d.state.columns) {
            throw new Error('TABLE_CELL_OUT_OF_RANGE:' + key);
          }
          assertOptText(d.state[key], MAX_TEXT_LEN, 'table.state.' + key);
        }
        if (d.state.cells !== undefined) {
          if (!Array.isArray(d.state.cells) || d.state.cells.length > MAX_TABLE_CELLS) throw new Error('INVALID_TABLE_CELLS');
          for (var tc = 0; tc < d.state.cells.length; tc++) {
            var cell = d.state.cells[tc];
            assertAllowedKeys(cell, TABLE_CELL_KEYS, 'table.cell');
            if (d.state.rows === 0 || d.state.columns === 0) throw new Error('TABLE_CELL_OUT_OF_RANGE');
            assertIntRange(cell.row, 0, d.state.rows - 1, 'table.cell.row');
            assertIntRange(cell.col, 0, d.state.columns - 1, 'table.cell.col');
            assertOptText(cell.text, MAX_TEXT_LEN, 'table.cell.text');
            assertOptColor(cell.bgcolor, 'table.cell.bgcolor');
            assertOptColor(cell.text_color, 'table.cell.text_color');
          }
        }
      } else {
        throw new Error('UNKNOWN_DRAWING_KIND');
      }
    }

    var serialized = JSON.stringify(out);
    var bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(serialized).length : Buffer.byteLength(serialized, 'utf8');
    if (bytes > MAX_OUTPUT_BYTES) throw new Error('OUTPUT_SIZE_EXCEEDED');
    return { serialized: serialized, bytes: bytes };
  }

  return Object.freeze({
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_OUTPUT_BYTES: MAX_OUTPUT_BYTES,
    validateExecutionInput: validateExecutionInput,
    validateFullOutput: validateFullOutput
  });
});
