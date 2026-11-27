/* Auto Cuan Motion Controller: rAF telemetry and reduced-motion enforcement. */
(function (root) {
  'use strict';

  const telemetry = {
    transitions: [],
    reducedMotion: false
  };

  function isReducedMotion() {
    try {
      const m = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      telemetry.reducedMotion = Boolean(m);
      return telemetry.reducedMotion;
    } catch (_) {
      return false;
    }
  }

  function onRouteEnter(viewEl, routeId) {
    if (!viewEl) return;
    if (isReducedMotion()) {
      viewEl.classList.remove('ac-route-enter');
      telemetry.transitions.push({ route: routeId, durationMs: 0, reduced: true, at: Date.now() });
      return;
    }
    const t0 = performance.now();
    viewEl.classList.remove('ac-route-enter');
    // Apply enter class directly without synchronous offsetWidth reflow or extra outer rAF delay (FR-06)
    viewEl.classList.add('ac-route-enter');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const dt = Math.round((performance.now() - t0) * 100) / 100;
        telemetry.transitions.push({ route: routeId, durationMs: dt, reduced: false, at: Date.now() });
        if (telemetry.transitions.length > 40) telemetry.transitions.shift();
      });
    });
  }

  function pulseInspector(el) {
    if (!el || isReducedMotion()) return;
    el.classList.remove('is-updating');
    requestAnimationFrame(() => el.classList.add('is-updating'));
  }

  function getTelemetry() {
    const vals = telemetry.transitions.map((x) => x.durationMs);
    const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : 0;
    return {
      reducedMotion: isReducedMotion(),
      transitionCount: telemetry.transitions.length,
      avgFrameCommitMs: avg,
      maxFrameCommitMs: vals.length ? Math.max(...vals) : 0,
      transitions: telemetry.transitions.slice(-10)
    };
  }

  root.ACMotion = { isReducedMotion, onRouteEnter, pulseInspector, getTelemetry };
})(window);
