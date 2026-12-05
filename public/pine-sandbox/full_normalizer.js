'use strict';

function normNum(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') {
    if (Number.isNaN(v) || !Number.isFinite(v)) return null;
    return Object.is(v, -0) ? 0 : +v.toFixed(8);
  }
  return v;
}

function normNumArray(arr) {
  if (!arr || typeof arr.length !== 'number') return [];
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = normNum(arr[i]);
  return out;
}

function normStrArray(arr) {
  if (!arr || typeof arr.length !== 'number') return null;
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = arr[i] == null ? null : String(arr[i]);
  return out;
}

function normBoolArray(arr) {
  if (!arr || typeof arr.length !== 'number') return [];
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = Boolean(arr[i]);
  return out;
}

function normDrawingState(kind, st) {
  if (!st || typeof st !== 'object') return {};
  if (kind === 'box') {
    return {
      left: normNum(st.left ?? null),
      top: normNum(st.top ?? null),
      right: normNum(st.right ?? null),
      bottom: normNum(st.bottom ?? null),
      xloc: st.xloc ?? 'bar_index',
      extend: st.extend ?? 'none',
      bgcolor: st.bgcolor ?? null,
      border_color: st.border_color ?? null,
      border_width: normNum(st.border_width ?? 1),
      border_style: st.border_style ?? 'solid',
      text: st.text ?? null,
      text_color: st.text_color ?? null
    };
  }
  if (kind === 'line') {
    return {
      x1: normNum(st.x1 ?? null),
      y1: normNum(st.y1 ?? null),
      x2: normNum(st.x2 ?? null),
      y2: normNum(st.y2 ?? null),
      xloc: st.xloc ?? 'bar_index',
      extend: st.extend ?? 'none',
      color: st.color ?? null,
      style: st.style ?? 'solid',
      width: normNum(st.width ?? 1)
    };
  }
  if (kind === 'label') {
    return {
      x: normNum(st.x ?? null),
      y: normNum(st.y ?? null),
      xloc: st.xloc ?? 'bar_index',
      yloc: st.yloc ?? 'price',
      text: st.text ?? null,
      style: st.style ?? null,
      size: st.size ?? 'normal',
      color: st.color ?? null,
      textcolor: st.textcolor ?? null
    };
  }
  if (kind === 'table') {
    const out = {
      position: st.position ?? 'top_right',
      columns: normNum(st.columns ?? null),
      rows: normNum(st.rows ?? null),
      bgcolor: st.bgcolor ?? null,
      border_color: st.border_color ?? null,
      border_width: normNum(st.border_width ?? 0),
      frame_color: st.frame_color ?? null,
      frame_width: normNum(st.frame_width ?? 0)
    };
    for (const [k, v] of Object.entries(st)) {
      if (k.startsWith('cell:')) out[k] = v == null ? null : String(v);
    }
    return out;
  }
  const cloned = {};
  for (const [k, v] of Object.entries(st)) cloned[k] = normNum(v);
  return cloned;
}

function normalizeFullOutput(out, timestamps, compileWarnings = []) {
  const viz = (out && out.viz) || {};

  const plots = (viz.plots || []).map((p, idx) => ({
    id: idx,
    title: String(p.title || `plot_${idx}`),
    style: p.style || 'line',
    linewidth: normNum(p.linewidth ?? 1),
    color: p.color ?? null,
    colors: normStrArray(p.colors),
    display: p.display || 'all',
    forceOverlay: Boolean(p.forceOverlay),
    histbase: normNum(p.histbase ?? 0),
    offset: normNum(p.offset ?? 0),
    trackprice: Boolean(p.trackprice),
    values: normNumArray(p.values)
  }));

  const shapes = (viz.shapes || []).map((s) => ({
    title: s.title ?? null,
    style: s.style || 'triangleup',
    location: s.location || 'abovebar',
    color: s.color ?? null,
    colors: normStrArray(s.colors),
    textcolor: s.textcolor ?? null,
    size: s.size || 'auto',
    text: s.text ?? null,
    offset: normNum(s.offset ?? 0),
    forceOverlay: Boolean(s.forceOverlay),
    condition: normBoolArray(s.condition),
    values: s.values ? normNumArray(s.values) : null
  }));

  const chars = (viz.chars || []).map((c) => ({
    title: c.title ?? null,
    char: c.char ?? '*',
    location: c.location || 'abovebar',
    color: c.color ?? null,
    colors: normStrArray(c.colors),
    textcolor: c.textcolor ?? null,
    size: c.size || 'auto',
    text: c.text ?? null,
    offset: normNum(c.offset ?? 0),
    forceOverlay: Boolean(c.forceOverlay),
    condition: normBoolArray(c.condition),
    values: c.values ? normNumArray(c.values) : null
  }));

  const arrows = (viz.arrows || []).map((a) => ({
    title: a.title ?? null,
    color: a.color ?? null,
    colors: normStrArray(a.colors),
    offset: normNum(a.offset ?? 0),
    forceOverlay: Boolean(a.forceOverlay),
    minheight: normNum(a.minheight ?? null),
    maxheight: normNum(a.maxheight ?? null),
    values: normNumArray(a.values)
  }));

  const hlines = (viz.hlines || []).map((h) => ({
    price: normNum(h.price ?? null),
    title: h.title ?? null,
    color: h.color ?? null,
    linestyle: h.linestyle || 'solid',
    linewidth: normNum(h.linewidth ?? 1)
  }));

  const fills = (viz.fills || []).map((f) => ({
    a: f.a ? { kind: f.a.kind, index: f.a.index } : null,
    b: f.b ? { kind: f.b.kind, index: f.b.index } : null,
    title: f.title ?? null,
    color: f.color ?? null,
    colors: normStrArray(f.colors)
  }));

  const barcolors = (viz.barcolors || []).map((b) => ({
    color: b.color ?? null,
    colors: normStrArray(b.colors),
    offset: normNum(b.offset ?? 0)
  }));

  const bgcolors = (viz.bgcolors || []).map((b) => ({
    color: b.color ?? null,
    colors: normStrArray(b.colors),
    offset: normNum(b.offset ?? 0),
    forceOverlay: Boolean(b.forceOverlay)
  }));

  const candles = (viz.candles || []).map((c) => ({
    title: c.title ?? null,
    color: c.color ?? null,
    colors: normStrArray(c.colors),
    wickcolor: c.wickcolor ?? null,
    bordercolor: c.bordercolor ?? null,
    forceOverlay: Boolean(c.forceOverlay),
    open: normNumArray(c.open),
    high: normNumArray(c.high),
    low: normNumArray(c.low),
    close: normNumArray(c.close)
  }));

  const plotbars = (viz.plotbars || []).map((c) => ({
    title: c.title ?? null,
    color: c.color ?? null,
    colors: normStrArray(c.colors),
    forceOverlay: Boolean(c.forceOverlay),
    open: normNumArray(c.open),
    high: normNumArray(c.high),
    low: normNumArray(c.low),
    close: normNumArray(c.close)
  }));

  const drawings = (viz.drawings || []).map((dr, idx) => ({
    kind: dr.kind,
    id: idx,
    bar: normNum(dr.bar ?? 0),
    state: normDrawingState(dr.kind, dr.state)
  }));

  const warnings = [
    ...(compileWarnings || []).map((w) => (typeof w === 'string' ? w : w.message || JSON.stringify(w))),
    ...((out && out.warnings) || []).map((w) => (typeof w === 'string' ? w : w.message || JSON.stringify(w)))
  ];

  return {
    schemaVersion: '2.0-dr',
    timestamps: Array.isArray(timestamps) ? timestamps.slice() : [],
    viz: {
      overlay: Boolean(viz.overlay),
      plots,
      shapes,
      chars,
      arrows,
      hlines,
      fills,
      barcolors,
      bgcolors,
      candles,
      plotbars,
      drawings
    },
    warnings
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { normalizeFullOutput, normNum };
} else if (typeof self !== 'undefined') {
  self.FullNormalizer = { normalizeFullOutput, normNum };
}
