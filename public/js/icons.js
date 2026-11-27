/* SVG Icon Registry (stroke 1.75px, zero emoji dependency) */
(function (root) {
  'use strict';

  const PATHS = {
    'logo': '<path d="M3 17l5-6 4 4 8-9"/><path d="M16 6h4v4"/>',
    'dashboard': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="4" rx="1"/><rect x="14" y="11" width="7" height="10" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    'screener': '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    'sektor-hot': '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    'catatan-admin': '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h4"/>',
    'analisis': '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>',
    'bandarmologi': '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    'intel': '<circle cx="12" cy="12" r="8"/><path d="M12 12l4-4"/>',
    'hunter': '<path d="M4 7h16M4 12h16M4 17h10"/>',
    'insider': '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M17 11a3 3 0 000-6M21 20c0-2-1.5-4-4-4.6"/>',
    'ranking': '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    'financial': '<path d="M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6"/>',
    'struktur-pasar': '<path d="M12 3v9h9A9 9 0 1112 3z"/>',
    'watchlist': '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    'portfolio': '<path d="M4 8h16v11H4z"/><path d="M9 8V5h6v3"/>',
    'track-record': '<path d="M4 12l5 5L20 6"/>',
    'kelola-keuangan': '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 14h2"/>',
    'pusat-akun': '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/>',
    'bantuan': '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 015.8 1c0 2-3 2.5-3 4"/><path d="M12 17.5h.01"/>',
    'pattern-radar': '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    'admin-console': '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    'message': '<path d="M4 5h16v11H7l-3 3z"/>',
    'bug': '<path d="M8 7a4 4 0 018 0v8a4 4 0 01-8 0z"/><path d="M4 10h4M16 10h4M4 14h4M16 14h4M10 3l-2 2M14 3l2 2"/>',
    'lightbulb': '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0012 3z"/>',
    'book': '<path d="M4 5a2 2 0 012-2h5v16H6a2 2 0 00-2 2z"/><path d="M20 5a2 2 0 00-2-2h-5v16h5a2 2 0 012 2z"/>',
    'inbox': '<path d="M3 12l3-7h12l3 7v7H3z"/><path d="M3 12h6l1.5 3h3L15 12h6"/>',
    'send': '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    'paperclip': '<path d="M21 11.5l-8.8 8.8a5 5 0 01-7.1-7.1l9.2-9.2a3.5 3.5 0 015 5l-9.2 9.2a2 2 0 01-2.8-2.8L15 7.5"/>',
    'lock': '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    'search': '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    'sidebar': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    'moon': '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
    'eye': '<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M17.9 17.9A10.9 10.9 0 0112 18c-6.2 0-10-6-10-6a18.5 18.5 0 015.1-5.1M9.9 4.2A10.4 10.4 0 0112 4c6.2 0 10 6 10 6a18.5 18.5 0 01-2.2 3.1M2 2l20 20"/>',
    'chevron-down': '<path d="M6 9l6 6 6-6"/>',
    'chevron-right': '<path d="M9 6l6 6-6 6"/>',
    'arrow-left': '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'close': '<path d="M18 6L6 18M6 6l12 12"/>',
    'copy': '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>',
    'alert': '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>',
    'info': '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    'check': '<path d="M20 6L9 17l-5-5"/>',
    'refresh': '<path d="M21 12a9 9 0 11-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    'activity': '<path d="M22 12h-4l-3 9-6-18-3 9H2"/>',
    'external': '<path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/>',
    'si-mata': '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>'
  };

  function svg(name, opts) {
    const o = opts || {};
    const size = Number(o.size) > 0 ? Number(o.size) : 16;
    const sw = o.strokeWidth || 1.75;
    const cls = o.className ? ' class="' + String(o.className).replace(/"/g, '') + '"' : '';
    const a11y = o.label
      ? ' role="img" aria-label="' + String(o.label).replace(/[<>"&]/g, '') + '"'
      : ' aria-hidden="true" focusable="false"';
    const path = PATHS[name] || PATHS['info'];
    return '<svg' + cls + ' width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"' + a11y + '>' + path + '</svg>';
  }

  function hydrate(rootEl) {
    const scope = rootEl || document;
    scope.querySelectorAll('i[data-ac-icon]').forEach((el) => {
      const name = el.getAttribute('data-ac-icon');
      const size = el.getAttribute('data-size') || 16;
      const label = el.getAttribute('data-label') || '';
      const cls = el.className || '';
      el.outerHTML = svg(name, { size, label, className: cls });
    });
  }

  root.ACIcons = { svg, hydrate, PATHS };
})(window);
