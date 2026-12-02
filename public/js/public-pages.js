(function () {
  'use strict';

  if (window.ACIcons) window.ACIcons.hydrate(document);

  try {
    var pubParams = new URLSearchParams(window.location.search || '');
    if (pubParams.get('from') === 'daftar') {
      var regBackBar = document.getElementById('ketentuanBackToRegisterBar');
      if (regBackBar) regBackBar.hidden = false;
      var topBackLink = document.getElementById('pubBackLandingLink');
      if (topBackLink) {
        topBackLink.setAttribute('href', '/daftar');
        var topLabel = topBackLink.querySelector('span');
        if (topLabel) topLabel.textContent = 'Kembali ke Daftar';
      }
    }
  } catch (_) {}

  var themeBtn = document.getElementById('themeToggleBtn');
  if (themeBtn && window.ACTheme && typeof window.ACTheme.bindToggle === 'function') {
    window.ACTheme.bindToggle(themeBtn);
  }

  // Staggered card/section entrance on public editorial pages (zero scroll-hijack)
  var pubCards = Array.prototype.slice.call(document.querySelectorAll('.ac-pub-card, .ac-pub-doc-sec, .ac-pub-section'));
  if (pubCards.length) {
    if (window.IntersectionObserver) {
      var pubIo = new IntersectionObserver(function (entries) {
        var batchIdx = 0;
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.style.setProperty('--pub-i', String(batchIdx++));
            entry.target.classList.add('ac-pub-revealed');
            pubIo.unobserve(entry.target);
          }
        });
      }, { threshold: 0.06 });
      pubCards.forEach(function (c) { pubIo.observe(c); });
    } else {
      pubCards.forEach(function (c, i) { c.style.setProperty('--pub-i', String(i)); c.classList.add('ac-pub-revealed'); });
    }
  }

  // Sticky TOC scroll-spy and smooth focus jump
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.ac-pub-toc a[href^="#"]'));
  if (tocLinks.length) {
    function setActiveToc(id) {
      tocLinks.forEach(function (link) {
        var isTarget = link.getAttribute('href') === '#' + id;
        link.classList.toggle('is-active', isTarget);
        link.setAttribute('aria-current', isTarget ? 'true' : 'false');
      });
    }

    var targets = tocLinks
      .map(function (l) { return document.getElementById((l.getAttribute('href') || '').slice(1)); })
      .filter(Boolean);

    if (window.IntersectionObserver && targets.length) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) setActiveToc(entry.target.id);
        });
      }, { rootMargin: '-18% 0px -65% 0px' });
      targets.forEach(function (el) { io.observe(el); });
    }

    window.addEventListener('hashchange', function () {
      var id = (window.location.hash || '').replace('#', '');
      if (id) setActiveToc(id);
    });
    if (window.location.hash) {
      setActiveToc(window.location.hash.replace('#', ''));
    }
  }
})();
