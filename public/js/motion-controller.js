/* Auto Cuan Unified Motion Controller (Phase 6)
   GPU-composited transitions, staggered enters, slow-route skeleton loaders (>110ms),
   offscreen / background tab pause, and user motion-pause toggle support. */
(function (root) {
  'use strict';

  const htmlEl = document.documentElement;
  let routeTransitions = 0;
  let inspectorUpdates = 0;
  let skeletonTimer = null;

  function isReducedMotion() {
    try {
      return Boolean(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function isPaused() {
    return isReducedMotion() || htmlEl.classList.contains('ac-motion-paused');
  }

  function setPaused(paused) {
    htmlEl.classList.toggle('ac-motion-paused', Boolean(paused));
    try { localStorage.setItem('ac_motion_paused', paused ? '1' : '0'); } catch (_) {}
    return isPaused();
  }

  try {
    if (localStorage.getItem('ac_motion_paused') === '1') {
      htmlEl.classList.add('ac-motion-paused');
    }
  } catch (_) {}

  document.addEventListener('visibilitychange', () => {
    htmlEl.classList.toggle('ac-tab-hidden', Boolean(document.hidden));
  });

  function bindPauseButton(btnEl) {
    if (!btnEl) return;
    function sync() {
      const paused = htmlEl.classList.contains('ac-motion-paused');
      btnEl.setAttribute('aria-pressed', paused ? 'true' : 'false');
      btnEl.setAttribute('aria-label', paused ? 'Lanjutkan animasi dekoratif' : 'Jeda animasi dekoratif');
      btnEl.setAttribute('title', paused ? 'Animasi dijeda (klik untuk aktifkan)' : 'Jeda animasi dekoratif');
    }
    sync();
    btnEl.addEventListener('click', () => {
      setPaused(!htmlEl.classList.contains('ac-motion-paused'));
      sync();
    });
  }

  function replayClass(el, className, durationMs) {
    if (!el || isPaused()) return;
    if (!el.__acAnimTimers) el.__acAnimTimers = {};
    if (el.__acAnimTimers[className]) {
      clearTimeout(el.__acAnimTimers[className]);
      el.__acAnimTimers[className] = null;
    }
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    el.__acAnimTimers[className] = setTimeout(() => {
      el.classList.remove(className);
      if (el.__acAnimTimers) el.__acAnimTimers[className] = null;
    }, durationMs || 200);
  }

  let skeletonObserver = null;

  function showRouteSkeleton(containerEl, routeTitle) {
    cancelRouteSkeleton();
    if (!containerEl || isPaused()) return;
    if (typeof MutationObserver !== 'undefined') {
      skeletonObserver = new MutationObserver(() => {
        cancelRouteSkeleton();
      });
      skeletonObserver.observe(containerEl, { childList: true });
    }
    skeletonTimer = setTimeout(() => {
      if (skeletonObserver) {
        skeletonObserver.disconnect();
        skeletonObserver = null;
      }
      skeletonTimer = null;
      if (!containerEl || containerEl.getAttribute('data-render-ready') === 'true') return;
      containerEl.innerHTML =
        '<div class="ac-skeleton-wrap" aria-busy="true" aria-label="Memuat ' + String(routeTitle || 'halaman') + '">' +
          '<div class="ac-skeleton-card"><div class="ac-skeleton-bar is-title"></div><div class="ac-skeleton-bar is-mid"></div></div>' +
          '<div class="ac-skeleton-card"><div class="ac-skeleton-bar"></div><div class="ac-skeleton-bar is-mid"></div><div class="ac-skeleton-bar is-short"></div></div>' +
        '</div>';
    }, 115);
  }

  function cancelRouteSkeleton() {
    if (skeletonObserver) {
      skeletonObserver.disconnect();
      skeletonObserver = null;
    }
    if (skeletonTimer) {
      clearTimeout(skeletonTimer);
      skeletonTimer = null;
    }
  }

  function onRouteEnter(containerEl) {
    cancelRouteSkeleton();
    if (!containerEl) return;
    routeTransitions += 1;
    if (isPaused()) return;
    replayClass(containerEl, 'ac-route-enter', 210);
    const items = containerEl.querySelectorAll('.ac-kpi-card, .ac-panel, .ac-ledger-strip, .an-card, .ac-rule-card');
    let idx = 0;
    items.forEach((node) => {
      if (idx >= 8) return;
      if (node.closest('.ac-cw-chart-box')) return;
      node.style.setProperty('--ac-stagger-i', String(idx));
      node.classList.add('ac-stagger-item');
      idx += 1;
    });
  }

  let subpanelTimer = null;
  let lastSubInteractAt = 0;
  let wsObserved = false;

  function animateSubpanel(el) {
    if (!el || isPaused()) return;
    if (el.closest('.ac-cw-chart-box')) return;
    replayClass(el, 'ac-subpanel-enter', 180);
  }

  function observeWorkspaceInteractions(rootEl) {
    if (!rootEl || wsObserved) return;
    wsObserved = true;
    rootEl.addEventListener('click', (ev) => {
      const trigger = ev.target && ev.target.closest
        ? ev.target.closest('[role="tab"], .ac-tab-btn, .ac-subtab-btn, [data-adm-tab], [data-adm-grp], [data-pf-tab], [data-ca-tab], [data-sup-view], [data-scr-horizon], [data-ai-tab], [data-cw-mode], [data-rk-pick]')
        : null;
      if (trigger) lastSubInteractAt = Date.now();
    }, true);
    if (typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => {
        if (isPaused()) return;
        if (Date.now() - lastSubInteractAt > 900) return;
        if (subpanelTimer) clearTimeout(subpanelTimer);
        subpanelTimer = setTimeout(() => {
          subpanelTimer = 0;
          if (rootEl.getAttribute('data-render-ready') !== 'true') return;
          const target = rootEl.querySelector('#adminTabBody, #supViewHost, #stockAiPanelHost, .ac-split-55-45, .an-grid, .ac-tab-panel') || rootEl.firstElementChild;
          if (target && !target.closest('.ac-cw-chart-box') && !target.querySelector('.ac-cw-chart-box')) {
            animateSubpanel(target);
          }
        }, 16);
      });
      obs.observe(rootEl, { childList: true, subtree: true });
    }
  }

  function pulseInspector(panelEl) {
    if (!panelEl) return;
    inspectorUpdates += 1;
    replayClass(panelEl, 'is-updating', 180);
  }

  function animateNumber(el, fromVal, toVal, formatter, durationMs) {
    if (!el) return;
    if (isPaused() || !Number.isFinite(fromVal) || !Number.isFinite(toVal) || Math.abs(toVal - fromVal) < 0.01) {
      el.textContent = formatter(toVal);
      return;
    }
    const start = performance.now();
    const dur = Math.min(280, Math.max(120, Number(durationMs) || 200));
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatter(fromVal + (toVal - fromVal) * eased);
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = formatter(toVal);
    }
    requestAnimationFrame(step);
  }

  function getTelemetry() {
    return {
      reducedMotion: isReducedMotion(),
      motionPaused: isPaused(),
      routeTransitions,
      inspectorUpdates
    };
  }

  root.ACMotion = {
    isReducedMotion,
    isPaused,
    setPaused,
    bindPauseButton,
    showRouteSkeleton,
    cancelRouteSkeleton,
    onRouteEnter,
    animateSubpanel,
    observeWorkspaceInteractions,
    pulseInspector,
    animateNumber,
    getTelemetry
  };
})(window);
