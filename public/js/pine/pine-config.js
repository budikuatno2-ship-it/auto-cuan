(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineConfig = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var LOCKED_POLICY = Object.freeze({
    runtimeVersion: 'resin-f0-0.4.0',
    schemaVersion: '2.0-dr',
    policyVersion: 'pol-f1-1.0',
    allowMatrixAlgebra: false,
    allowStrategy: false,
    maxCodeBytes: 262144,
    maxBars: 10000,
    minBudgetMs: 100,
    maxBudgetMs: 15000,
    defaultBudgetMs: 2000,
    bootTimeoutMs: 5000,
    maxOutputBytes: 1048576,
    cacheMaxEntries: 8,
    cacheMaxBytes: 4194304
  });

  function readSandboxOrigin() {
    if (!root || !root.document) return '';
    var meta = root.document.querySelector('meta[name="ac-pine-sandbox-origin"]');
    var raw = meta ? String(meta.getAttribute('content') || '').trim() : '';
    if (!raw) return '';
    try {
      var parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      if (root.location && parsed.origin === root.location.origin) return '';
      return parsed.origin;
    } catch (_) {
      return '';
    }
  }

  function readFlagEnabled() {
    if (!root || !root.document) return false;
    var meta = root.document.querySelector('meta[name="ac-pine-enabled"]');
    return Boolean(meta && String(meta.getAttribute('content') || '').trim() === 'true');
  }

  function resolveRuntimeConfig() {
    var sandboxOrigin = readSandboxOrigin();
    var flagEnabled = readFlagEnabled();
    var enabled = Boolean(flagEnabled && sandboxOrigin);
    return Object.freeze({
      enabled: enabled,
      failClosed: !enabled,
      sandboxOrigin: sandboxOrigin,
      policy: LOCKED_POLICY
    });
  }

  return Object.freeze({
    LOCKED_POLICY: LOCKED_POLICY,
    resolveRuntimeConfig: resolveRuntimeConfig
  });
});
