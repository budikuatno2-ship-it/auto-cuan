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
    this.runtimeVersion = String(opts.runtimeVersion || 'resin-f0-0.4.0');
    this.policyVersion = String(opts.policyVersion || 'pol-f3-1.0');
    this.schemaVersion = String(opts.schemaVersion || '2.0-dr');
    this.map = new Map();
    this.totalBytes = 0;
    this.evictions = 0;
    this.generation = 1;
    this.stats = { hits: 0, misses: 0, rejected: 0, staleDrops: 0 };
  }

  ResultCacheStore.prototype.buildResultKey = async function (p) {
    if (!p || typeof p !== 'object') throw new Error('NOT_CACHEABLE:INVALID_PARAMS');
    if (p.limits !== undefined || p.policy !== undefined || p.overridePolicy !== undefined) {
      throw new Error('NOT_CACHEABLE:POLICY_OVERRIDE');
    }
    if (!p.accountId || !p.workspaceId || !p.code || !p.ticker || !p.chartTf) {
      throw new Error('NOT_CACHEABLE:MISSING_IDENTITY');
    }
    if (!p.bars || !Array.isArray(p.bars.time) || !p.bars.time.length ||
        !Array.isArray(p.bars.close) || p.bars.close.length !== p.bars.time.length) {
      throw new Error('NOT_CACHEABLE:MISSING_OHLCV');
    }
    if (!p.syminfo || typeof p.syminfo !== 'object') {
      throw new Error('NOT_CACHEABLE:MISSING_SYMINFO');
    }
    var n = p.bars.time.length;
    for (var i = 0; i < n; i++) {
      if (!Number.isFinite(p.bars.time[i]) || !Number.isFinite(p.bars.open[i]) ||
          !Number.isFinite(p.bars.high[i]) || !Number.isFinite(p.bars.low[i]) ||
          !Number.isFinite(p.bars.close[i])) {
        throw new Error('NOT_CACHEABLE:NON_FINITE_OHLCV');
      }
    }
    var payload = {
      accountId: String(p.accountId),
      workspaceId: String(p.workspaceId),
      scriptSha256: await sha256Hex(p.code),
      scriptRevision: String(p.scriptRevision || '1'),
      runtimeVersion: this.runtimeVersion,
      adapterVersion: 'pine-renderer-f3-1.0',
      policyVersion: this.policyVersion,
      schemaVersion: this.schemaVersion,
      ticker: String(p.ticker),
      chartTf: String(p.chartTf),
      adjustmentConvention: String(p.adjustmentConvention || 'raw'),
      syminfoSha256: await sha256Hex(stableStringify(p.syminfo)),
      ohlcvSha256: await sha256Hex(JSON.stringify(p.bars)),
      replayCutoff: p.replayCutoff !== undefined && p.replayCutoff !== null ? String(p.replayCutoff) : 'none',
      inputsSha256: await sha256Hex(stableStringify(p.inputs || {}))
    };
    return sha256Hex(stableStringify(payload));
  };

  function utf8ByteLength(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).length;
    return Buffer.byteLength(str, 'utf8');
  }

  ResultCacheStore.prototype.get = function (key, accountId) {
    var entry = this.map.get(key);
    if (!entry || entry.accountId !== accountId || entry.generation !== this.generation) {
      this.stats.misses++;
      return null;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    this.stats.hits++;
    return Object.freeze({
      accountId: entry.accountId,
      generation: entry.generation,
      serialized: entry.serialized,
      bytes: entry.bytes,
      outputHash: entry.outputHash
    });
  };

  ResultCacheStore.prototype.set = function (key, accountId, serialized, outputHashOrBytes, maybeHash) {
    if (typeof serialized !== 'string' || serialized.length === 0) return false;
    var outputHash = typeof outputHashOrBytes === 'string' ? outputHashOrBytes : maybeHash;
    var bytes = utf8ByteLength(serialized);
    if (bytes <= 0 || bytes > this.maxBytes) return false;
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
    this.map.set(key, Object.freeze({
      accountId: accountId,
      generation: this.generation,
      serialized: serialized,
      bytes: bytes,
      outputHash: outputHash
    }));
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
