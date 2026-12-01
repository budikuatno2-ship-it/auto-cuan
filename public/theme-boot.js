(function () {
  'use strict';

  var CANON_KEY = 'ac_theme';
  var LEGACY_KEY = 'autocuan_theme';

  function readPref() {
    var mode = '';
    try { mode = localStorage.getItem(CANON_KEY) || ''; } catch (_) {}
    if (mode !== 'light' && mode !== 'dark') {
      var legacy = '';
      try { legacy = localStorage.getItem(LEGACY_KEY) || ''; } catch (_) {}
      if (legacy === 'light' || legacy === 'dark') {
        mode = legacy;
      } else if (legacy === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        mode = 'dark';
      } else {
        mode = 'light';
      }
      try { localStorage.setItem(CANON_KEY, mode); } catch (_) {}
    }
    return mode === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(mode, persist) {
    var resolved = mode === 'dark' ? 'dark' : 'light';
    var isDark = resolved === 'dark';
    var root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-pref', resolved);
    root.classList.toggle('dark', isDark);
    root.classList.toggle('light', !isDark);
    root.classList.toggle('is-dark', isDark);
    root.style.colorScheme = resolved;

    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#101413' : '#F4F3EE');

    if (persist) {
      try {
        localStorage.setItem(CANON_KEY, resolved);
        localStorage.setItem(LEGACY_KEY, resolved);
      } catch (_) {}
    }
    return resolved;
  }

  var initial = applyTheme(readPref(), false);

  window.ACTheme = {
    get: function () {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    },
    set: function (mode) {
      var next = applyTheme(mode, true);
      try {
        window.dispatchEvent(new CustomEvent('ac:theme-change', { detail: { theme: next } }));
      } catch (_) {}
      return next;
    },
    toggle: function () {
      return window.ACTheme.set(window.ACTheme.get() === 'dark' ? 'light' : 'dark');
    },
    bindToggle: function (btnEl) {
      if (!btnEl) return;
      function syncBtn(theme) {
        var isDark = theme === 'dark';
        btnEl.setAttribute('aria-pressed', isDark ? 'true' : 'false');
        btnEl.setAttribute('aria-label', isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
        if (window.ACIcons) {
          btnEl.innerHTML = window.ACIcons.svg(isDark ? 'sun' : 'moon', { size: 16 });
        } else {
          btnEl.innerHTML = isDark
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>'
            : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/></svg>';
        }
      }
      syncBtn(initial);
      btnEl.addEventListener('click', function () {
        syncBtn(window.ACTheme.toggle());
      });
      window.addEventListener('ac:theme-change', function (e) {
        syncBtn((e && e.detail && e.detail.theme) || window.ACTheme.get());
      });
    }
  };
})();
