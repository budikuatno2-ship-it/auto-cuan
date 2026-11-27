(function (root) {
  'use strict';

  const loaded = new Map();

  function loadScript(src) {
    if (loaded.has(src)) return loaded.get(src);
    const p = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-ac-vendor="' + src + '"]');
      if (existing) {
        if (existing.getAttribute('data-loaded') === '1') return resolve();
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', (e) => reject(e));
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.setAttribute('data-ac-vendor', src);
      s.onload = () => { s.setAttribute('data-loaded', '1'); resolve(); };
      s.onerror = (e) => reject(e);
      document.head.appendChild(s);
    });
    loaded.set(src, p);
    return p;
  }

  function loadStyle(href) {
    if (document.querySelector('link[data-ac-vendor="' + href + '"]')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    l.setAttribute('data-ac-vendor', href);
    document.head.appendChild(l);
  }

  root.ACVendorLoader = {
    loadLightweightCharts: () => root.LightweightCharts
      ? Promise.resolve(root.LightweightCharts)
      : loadScript('/vendor/lightweight-charts-v5.min.js').then(() => root.LightweightCharts),
    loadECharts: () => root.echarts
      ? Promise.resolve(root.echarts)
      : loadScript('/vendor/echarts-custom.min.js').then(() => root.echarts),
    loadCytoscape: () => root.cytoscape
      ? Promise.resolve(root.cytoscape)
      : loadScript('/vendor/cytoscape.min.js').then(() => root.cytoscape),
    loadTabulator: () => {
      loadStyle('/vendor/tabulator.min.css');
      return root.Tabulator
        ? Promise.resolve(root.Tabulator)
        : loadScript('/vendor/tabulator.min.js').then(() => root.Tabulator);
    },
    loadTanStackVirtual: () => root.TanStackVirtual
      ? Promise.resolve(root.TanStackVirtual)
      : loadScript('/vendor/tanstack-virtual.min.js').then(() => root.TanStackVirtual)
  };
})(window);
