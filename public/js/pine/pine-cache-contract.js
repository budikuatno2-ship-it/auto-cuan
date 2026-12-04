(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineCacheContract = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var DEFAULT_MAX_ENTRIES = 8;
  var DEFAULT_MAX_BYTES = 4 * 1024 * 1024;

  function stableStringify(val) {
    if (val === null || typeof val !== 'object') return JSON.stringify(val);
    if (Array.isArray(val)) {
      var parts = [];
      for (var i = 0; i < val.length; i++) parts.push(stableStringify(val[i]));
      return '[' + parts.join(',') + ']';
    }
    var keys = Object.keys(val).sort();
    var kvs = [];
    for (var j = 0; j < keys.length; j++) {
      kvs.push(JSON.stringify(keys[j]) + ':' + stableStringify(val[keys[j]]));
    }
    return '{' + kvs.join(',') + '}';
  }

  async function sha256Hex(text) {
    var str = String(text || '');
    if (root && root.crypto && root.crypto.subtle) {
      var buf = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    var nodeCrypto = require('crypto');
    return nodeCrypto.createHash('sha256').update(str).digest('hex');
  }

  function ResultCacheStore(options) {
    var opts = options || {};
    this.maxEntries = Number.isInteger(opts.maxEntries) && opts.maxEntries > 0 ? opts.maxEntries : DEFAULT_MAX_ENTRIES;
    this.maxBytes = Number.isInteger(opts.maxBytes) && opts.maxBytes > 0 ? opts.maxBytes : DEFAULT_MAX_BYTES;
    this.map = new Map();
    this.totalBytes = 0;
    this.evictions = 0;
    this.generation = 1;
    this.stats = { hits: 0, misses: 0, rejected: 0, staleDrops: 0 };
  }

  ResultCacheStore.prototype.buildResultKey = async function (p) {
    var payload = {
      accountId: String(p.accountId || ''),
      workspaceId: String(p.workspaceId || ''),
      scriptSha256: await sha256Hex(p.code),
      scriptRevision: String(p.scriptRevision || '1'),
      runtimeVersion: String(p.runtimeVersion || 'resin-f0-0.4.0'),
      adapterVersion: String(p.adapterVersion || 'pine-renderer-f2-1.0'),
      policyVersion: String(p.policyVersion || 'pol-f2-1.0'),
      schemaVersion: String(p.schemaVersion || '2.0-dr'),
      ticker: String(p.ticker || ''),
      chartTf: String(p.chartTf || ''),
      syminfoSha256: await sha256Hex(stableStringify(p.syminfo || {})),
      ohlcvSha256: await sha256Hex(JSON.stringify(p.bars || { time: p.timestamps || [] })),
      replayCutoff: p.replayCutoff !== undefined && p.replayCutoff !== null ? String(p.replayCutoff) : 'none',
      inputsSha256: await sha256Hex(stableStringify(p.inputs || {}))
    };
    return sha256Hex(stableStringify(payload));
  };

  ResultCacheStore.prototype.get = function (key, accountId) {
    var entry = this.map.get(key);
    if (!entry || entry.accountId !== accountId || entry.generation !== this.generation) {
      this.stats.misses++;
      return null;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    this.stats.hits++;
    return entry;
  };

  ResultCacheStore.prototype.set = function (key, accountId, serialized, bytes, outputHash) {
    if (!serialized || typeof bytes !== 'number' || bytes <= 0 || bytes > this.maxBytes) return false;
    if (this.map.has(key)) {
      var prev = this.map.get(key);
      this.totalBytes -= prev.bytes;
      this.map.delete(key);
    }
    while ((this.map.size >= this.maxEntries || (this.totalBytes + bytes) > this.maxBytes) && this.map.size > 0) {
      var oldestKey = this.map.keys().next().value;
      var oldest = this.map.get(oldestKey);
      this.totalBytes -= oldest.bytes;
      this.map.delete(oldestKey);
      this.evictions++;
    }
    this.map.set(key, {
      accountId: accountId,
      generation: this.generation,
      serialized: serialized,
      bytes: bytes,
      outputHash: outputHash
    });
    this.totalBytes += bytes;
    return true;
  };

  ResultCacheStore.prototype.invalidateAll = function () {
    this.generation++;
    this.map.clear();
    this.totalBytes = 0;
  };

  return Object.freeze({
    DEFAULT_MAX_ENTRIES: DEFAULT_MAX_ENTRIES,
    DEFAULT_MAX_BYTES: DEFAULT_MAX_BYTES,
    stableStringify: stableStringify,
    sha256Hex: sha256Hex,
    ResultCacheStore: ResultCacheStore
  });
});
