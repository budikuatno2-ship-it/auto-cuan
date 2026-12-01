(function () {
  'use strict';

  if (window.ACIcons) window.ACIcons.hydrate(document);

  var themeBtn = document.getElementById('themeToggleBtn');
  if (themeBtn && window.ACTheme && typeof window.ACTheme.bindToggle === 'function') {
    window.ACTheme.bindToggle(themeBtn);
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
