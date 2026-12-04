(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineLibraryStore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var SCHEMA_VERSION = 1;
  var MAX_SOURCE_BYTES = 262144;
  var MAX_ACCOUNT_BYTES = 2097152;
  var MAX_SCRIPTS_PER_ACCOUNT = 50;
  var MAX_INPUTS = 256;
  var STORAGE_PREFIX = 'ac_pine_lib_v1:';
  var CORRUPT_PREFIX = 'ac_pine_lib_corrupt_v1:';

  var accountLocks = new Map();
  var syncChannel = (root && typeof root.BroadcastChannel === 'function')
    ? (function () { try { return new root.BroadcastChannel('ac_pine_lib_sync_v1'); } catch (_) { return null; } })()
    : null;

  function withAccountLock(accountId, fn) {
    var acct = String(accountId || 'anon');
    var runInTab = function () {
      var prev = accountLocks.get(acct) || Promise.resolve();
      var exec = function () {
        var locksApi = root && root.navigator && root.navigator.locks;
        if (locksApi && typeof locksApi.request === 'function') {
          return locksApi.request('ac_pine_lib_lock_' + acct, fn);
        }
        return Promise.resolve({ ok: false, error: 'WEBLOCK_UNAVAILABLE_WRITE_BLOCKED' });
      };
      var next = prev.then(exec, exec);
      var tail = next.then(function () {
        if (accountLocks.get(acct) === tail) accountLocks.delete(acct);
      }, function () {
        if (accountLocks.get(acct) === tail) accountLocks.delete(acct);
      });
      accountLocks.set(acct, tail);
      return next;
    };
    return runInTab();
  }

  function utf8Bytes(str) {
    var s = String(str || '');
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return Buffer.byteLength(s, 'utf8');
  }

  async function sha256Hex(str) {
    var text = String(str || '');
    if (root && root.crypto && root.crypto.subtle) {
      var buf = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    return require('crypto').createHash('sha256').update(text).digest('hex');
  }

  function storageKey(accountId) {
    return STORAGE_PREFIX + String(accountId || 'anon');
  }

  function corruptKey(accountId) {
    return CORRUPT_PREFIX + String(accountId || 'anon');
  }

  function getStorage(storageImpl) {
    return storageImpl || (root && root.localStorage) || null;
  }

  function readBucketState(accountId, storageImpl) {
    var acct = String(accountId || 'anon');
    var st = getStorage(storageImpl);
    if (!st) {
      return { ok: false, unavailable: true, error: 'STORAGE_UNAVAILABLE', bucket: null };
    }
    var raw;
    try {
      raw = st.getItem(storageKey(acct));
    } catch (err) {
      return { ok: false, error: err && err.message ? 'STORAGE_READ_FAILED:' + err.message : 'STORAGE_READ_FAILED', bucket: null };
    }
    if (!raw) {
      return {
        ok: true,
        bucket: { schemaVersion: SCHEMA_VERSION, accountId: acct, bucketRev: 0, scripts: [] }
      };
    }
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION ||
          !Array.isArray(parsed.scripts) || (parsed.accountId && String(parsed.accountId) !== acct)) {
        try { st.setItem(corruptKey(acct), raw); } catch (_) {}
        return { ok: false, corrupt: true, error: 'CORRUPT_LIBRARY_DATA', rawBackup: raw, bucket: null };
      }
      return {
        ok: true,
        bucket: {
          schemaVersion: SCHEMA_VERSION,
          accountId: acct,
          bucketRev: Number(parsed.bucketRev) || 0,
          scripts: parsed.scripts
        }
      };
    } catch (_) {
      try { st.setItem(corruptKey(acct), raw); } catch (_) {}
      return { ok: false, corrupt: true, error: 'CORRUPT_LIBRARY_DATA', rawBackup: raw, bucket: null };
    }
  }

  function writeBucket(accountId, bucket, storageImpl, opts) {
    var acct = String(accountId || 'anon');
    var st = getStorage(storageImpl);
    if (!st) return { ok: false, error: 'STORAGE_UNAVAILABLE' };
    if (!opts || !opts.forceReset) {
      var pre = readBucketState(acct, st);
      if (!pre.ok) return { ok: false, error: pre.error, corrupt: Boolean(pre.corrupt) };
      var expectedRev = Number(bucket.bucketRev) || 0;
      if (pre.bucket && Number(pre.bucket.bucketRev) !== expectedRev) {
        return { ok: false, error: 'CONCURRENT_WRITE_CONFLICT' };
      }
    }
    var nextBucket = Object.assign({}, bucket, {
      schemaVersion: SCHEMA_VERSION,
      accountId: acct,
      bucketRev: (Number(bucket.bucketRev) || 0) + 1
    });
    var serialized = JSON.stringify(nextBucket);
    if (utf8Bytes(serialized) > MAX_ACCOUNT_BYTES) {
      return { ok: false, error: 'ACCOUNT_STORAGE_BUDGET_EXCEEDED' };
    }
    try {
      st.setItem(storageKey(acct), serialized);
      if (syncChannel) {
        try { syncChannel.postMessage({ type: 'BUCKET_UPDATED', accountId: acct, bucketRev: nextBucket.bucketRev }); } catch (_) {}
      }
      return { ok: true, bucket: nextBucket };
    } catch (err) {
      return { ok: false, error: err && err.message ? 'STORAGE_WRITE_FAILED:' + err.message : 'STORAGE_WRITE_FAILED' };
    }
  }

  function splitTopLevelArgs(argStr) {
    var args = [];
    var cur = '';
    var depthParen = 0;
    var depthBrack = 0;
    var quote = null;
    for (var i = 0; i < argStr.length; i++) {
      var ch = argStr[i];
      if (quote) {
        cur += ch;
        if (ch === '\\' && i + 1 < argStr.length) {
          cur += argStr[++i];
          continue;
        }
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
      } else if (ch === '(') {
        depthParen++;
        cur += ch;
      } else if (ch === ')') {
        if (depthParen > 0) depthParen--;
        cur += ch;
      } else if (ch === '[') {
        depthBrack++;
        cur += ch;
      } else if (ch === ']') {
        if (depthBrack > 0) depthBrack--;
        cur += ch;
      } else if (ch === ',' && depthParen === 0 && depthBrack === 0) {
        args.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) args.push(cur.trim());
    return args;
  }

  function unquote(v) {
    var s = String(v || '').trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1);
    }
    return s;
  }

  function normalizeColorLiteral(raw) {
    var s = String(raw || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    var map = {
      'color.blue': '#2962ff', 'color.red': '#f23645', 'color.green': '#089981',
      'color.orange': '#ff9800', 'color.purple': '#9c27b0', 'color.yellow': '#fdd835',
      'color.white': '#ffffff', 'color.black': '#000000', 'color.gray': '#787b86',
      'color.aqua': '#00bcd4', 'color.lime': '#00e676', 'color.teal': '#00897b'
    };
    if (map[s]) return map[s];
    var rgb = /^color\.rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s);
    if (rgb) {
      return '#' + [rgb[1], rgb[2], rgb[3]].map(function (n) {
        return Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
      }).join('');
    }
    return '#2962ff';
  }

  function parseInputSchema(source) {
    var src = String(source || '');
    var inputs = [];
    var headRe = /^([a-zA-Z_]\w*)\s*=\s*input(?:\.(int|float|bool|string|color|source|timeframe))?\s*\(/gm;
    var m;
    while ((m = headRe.exec(src)) !== null && inputs.length < MAX_INPUTS) {
      var varName = m[1];
      var kind = m[2] || 'float';
      var openIdx = m.index + m[0].length;
      var depth = 1;
      var quote = null;
      var i = openIdx;
      for (; i < src.length && depth > 0; i++) {
        var ch = src[i];
        if (quote) {
          if (ch === '\\') { i++; continue; }
          if (ch === quote) quote = null;
          continue;
        }
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      if (depth !== 0) continue;
      var argsRaw = src.slice(openIdx, i - 1);
      var tokens = splitTopLevelArgs(argsRaw);
      var named = Object.create(null);
      var pos = [];
      for (var t = 0; t < tokens.length; t++) {
        var tok = tokens[t];
        var eq = /^([a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/.exec(tok);
        if (eq) named[eq[1]] = eq[2].trim();
        else pos.push(tok);
      }

      var defRaw = named.defval !== undefined ? named.defval : (pos[0] !== undefined ? pos[0] : '');
      var titleRaw = named.title !== undefined ? named.title : (pos[1] !== undefined ? pos[1] : '');
      var title = titleRaw ? unquote(titleRaw) : varName;
      var minRaw = named.minval !== undefined ? named.minval : (kind === 'int' || kind === 'float' ? pos[2] : undefined);
      var maxRaw = named.maxval !== undefined ? named.maxval : (kind === 'int' || kind === 'float' ? pos[3] : undefined);
      var stepRaw = named.step !== undefined ? named.step : (kind === 'int' || kind === 'float' ? pos[4] : undefined);
      var optsRaw = named.options !== undefined ? named.options : ((kind === 'string' || kind === 'timeframe') && pos[2] && pos[2].startsWith('[') ? pos[2] : undefined);
      var groupRaw = named.group !== undefined ? unquote(named.group) : '';
      var tooltipRaw = named.tooltip !== undefined ? unquote(named.tooltip) : '';

      var defVal;
      if (kind === 'int' || kind === 'float') {
        var num = Number(defRaw);
        defVal = Number.isFinite(num) ? num : 0;
      } else if (kind === 'bool') {
        defVal = String(defRaw).trim() === 'true';
      } else if (kind === 'color') {
        defVal = normalizeColorLiteral(defRaw);
      } else {
        defVal = unquote(defRaw);
      }

      var options = null;
      if (optsRaw && optsRaw.startsWith('[') && optsRaw.endsWith(']')) {
        options = splitTopLevelArgs(optsRaw.slice(1, -1)).map(unquote).filter(Boolean);
      }

      var minVal = minRaw !== undefined && Number.isFinite(Number(minRaw)) ? Number(minRaw) : null;
      var maxVal = maxRaw !== undefined && Number.isFinite(Number(maxRaw)) ? Number(maxRaw) : null;
      var stepVal = stepRaw !== undefined && Number.isFinite(Number(stepRaw)) ? Number(stepRaw) : (kind === 'int' ? 1 : 0.1);

      inputs.push({
        id: varName,
        key: title,
        title: title,
        type: kind,
        defaultValue: defVal,
        min: minVal,
        max: maxVal,
        step: stepVal,
        options: options,
        group: groupRaw,
        tooltip: tooltipRaw,
        supported: ['int', 'float', 'bool', 'string', 'color', 'source', 'timeframe'].indexOf(kind) !== -1
      });
    }
    return inputs;
  }

  function validateInputValues(schema, rawByKey) {
    var values = {};
    var errors = [];
    for (var i = 0; i < schema.length; i++) {
      var f = schema[i];
      var lookupKey = f.key || f.title || f.id;
      var hasVal = rawByKey && Object.prototype.hasOwnProperty.call(rawByKey, lookupKey);
      var raw = hasVal ? rawByKey[lookupKey] : f.defaultValue;
      if (f.type === 'bool') {
        values[lookupKey] = Boolean(raw);
      } else if (f.type === 'int' || f.type === 'float') {
        var n = typeof raw === 'number' ? raw : Number(String(raw).trim());
        if (String(raw).trim() === '' || !Number.isFinite(n)) {
          errors.push(lookupKey + ': harus berupa angka valid');
          continue;
        }
        if (f.type === 'int' && !Number.isInteger(n)) {
          errors.push(lookupKey + ': harus bilangan bulat');
          continue;
        }
        if (f.min !== null && n < f.min) {
          errors.push(lookupKey + ': minimum ' + f.min);
          continue;
        }
        if (f.max !== null && n > f.max) {
          errors.push(lookupKey + ': maksimum ' + f.max);
          continue;
        }
        values[lookupKey] = n;
      } else if (f.type === 'color') {
        values[lookupKey] = normalizeColorLiteral(raw);
      } else {
        var str = String(raw == null ? '' : raw);
        if (f.options && f.options.length && f.options.indexOf(str) === -1) {
          errors.push(lookupKey + ': pilihan tidak valid');
          continue;
        }
        values[lookupKey] = str;
      }
    }
    return { ok: errors.length === 0, values: values, errors: errors };
  }

  function getLibraryHealth(accountId, storageImpl) {
    var st = getStorage(storageImpl);
    var res = readBucketState(accountId, st);
    var hasBackup = false;
    if (st) {
      try { hasBackup = Boolean(st.getItem(corruptKey(accountId))); } catch (_) {}
    }
    if (!res.ok) {
      return { ok: false, corrupt: Boolean(res.corrupt), unavailable: Boolean(res.unavailable), error: res.error, hasBackup: hasBackup };
    }
    return { ok: true, corrupt: false, scriptCount: res.bucket.scripts.length, hasBackup: hasBackup };
  }

  function exportCorruptBackup(accountId, storageImpl) {
    var st = getStorage(storageImpl);
    if (!st) return { ok: false, error: 'STORAGE_UNAVAILABLE' };
    try {
      var raw = st.getItem(corruptKey(accountId)) || st.getItem(storageKey(accountId));
      if (!raw) return { ok: false, error: 'NO_BACKUP_FOUND' };
      return { ok: true, filename: 'corrupt_pine_backup_' + String(accountId || 'anon') + '.json', content: raw };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'BACKUP_READ_FAILED' };
    }
  }

  function resetCorruptLibrary(accountId, storageImpl) {
    var acct = String(accountId || 'anon');
    return withAccountLock(acct, function () {
      var empty = { schemaVersion: SCHEMA_VERSION, accountId: acct, bucketRev: 0, scripts: [] };
      return writeBucket(acct, empty, storageImpl, { forceReset: true });
    });
  }

  function listScripts(accountId, storageImpl) {
    var res = readBucketState(accountId, storageImpl);
    if (!res.ok) return [];
    return res.bucket.scripts.map(function (s) { return Object.assign({}, s); });
  }

  function getScript(accountId, scriptId, storageImpl) {
    var res = readBucketState(accountId, storageImpl);
    if (!res.ok) return null;
    for (var i = 0; i < res.bucket.scripts.length; i++) {
      if (res.bucket.scripts[i].scriptId === scriptId) return Object.assign({}, res.bucket.scripts[i]);
    }
    return null;
  }

  async function createScript(accountId, name, source, storageImpl) {
    var src = String(source || '');
    if (utf8Bytes(src) > MAX_SOURCE_BYTES) return { ok: false, error: 'SOURCE_EXCEEDS_256KB' };
    var digest = await sha256Hex(src);
    return withAccountLock(accountId, function () {
      var stRes = readBucketState(accountId, storageImpl);
      if (!stRes.ok) return { ok: false, error: stRes.error, corrupt: Boolean(stRes.corrupt) };
      var b = stRes.bucket;
      if (b.scripts.length >= MAX_SCRIPTS_PER_ACCOUNT) return { ok: false, error: 'LIBRARY_QUOTA_EXCEEDED' };
      var now = Date.now();
      var scriptId = 'pine_' + now + '_' + Math.random().toString(36).slice(2, 7);
      var item = {
        schemaVersion: SCHEMA_VERSION,
        accountId: String(accountId || 'anon'),
        scriptId: scriptId,
        name: String(name || 'Untitled Indicator').slice(0, 80),
        source: src,
        sourceSha256: digest,
        revision: 1,
        createdAt: now,
        updatedAt: now
      };
      b.scripts.push(item);
      var wr = writeBucket(accountId, b, storageImpl);
      if (!wr.ok) return wr;
      return { ok: true, script: Object.assign({}, item) };
    });
  }

  async function saveScript(accountId, scriptId, source, newName, storageImpl) {
    var src = String(source || '');
    if (utf8Bytes(src) > MAX_SOURCE_BYTES) return { ok: false, error: 'SOURCE_EXCEEDS_256KB' };
    var digest = await sha256Hex(src);
    return withAccountLock(accountId, function () {
      var stRes = readBucketState(accountId, storageImpl);
      if (!stRes.ok) return { ok: false, error: stRes.error, corrupt: Boolean(stRes.corrupt) };
      var b = stRes.bucket;
      var idx = b.scripts.findIndex(function (s) { return s.scriptId === scriptId; });
      if (idx === -1) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
      var cur = b.scripts[idx];
      var next = Object.assign({}, cur, {
        name: newName ? String(newName).slice(0, 80) : cur.name,
        source: src,
        sourceSha256: digest,
        revision: (cur.revision || 1) + 1,
        updatedAt: Date.now()
      });
      b.scripts[idx] = next;
      var wr = writeBucket(accountId, b, storageImpl);
      if (!wr.ok) return wr;
      return { ok: true, script: Object.assign({}, next) };
    });
  }

  function renameScript(accountId, scriptId, newName, storageImpl) {
    var cleanName = String(newName || '').trim().slice(0, 80);
    if (!cleanName) return Promise.resolve({ ok: false, error: 'INVALID_NAME' });
    return withAccountLock(accountId, function () {
      var stRes = readBucketState(accountId, storageImpl);
      if (!stRes.ok) return { ok: false, error: stRes.error, corrupt: Boolean(stRes.corrupt) };
      var b = stRes.bucket;
      var idx = b.scripts.findIndex(function (s) { return s.scriptId === scriptId; });
      if (idx === -1) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
      b.scripts[idx] = Object.assign({}, b.scripts[idx], { name: cleanName, updatedAt: Date.now() });
      var wr = writeBucket(accountId, b, storageImpl);
      if (!wr.ok) return wr;
      return { ok: true, script: Object.assign({}, b.scripts[idx]) };
    });
  }

  async function duplicateScript(accountId, scriptId, newName, storageImpl) {
    var orig = getScript(accountId, scriptId, storageImpl);
    if (!orig) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
    return createScript(accountId, newName || (orig.name + ' (Copy)'), orig.source, storageImpl);
  }

  function deleteScript(accountId, scriptId, storageImpl) {
    return withAccountLock(accountId, function () {
      var stRes = readBucketState(accountId, storageImpl);
      if (!stRes.ok) return { ok: false, error: stRes.error, corrupt: Boolean(stRes.corrupt) };
      var b = stRes.bucket;
      var next = b.scripts.filter(function (s) { return s.scriptId !== scriptId; });
      if (next.length === b.scripts.length) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
      b.scripts = next;
      var wr = writeBucket(accountId, b, storageImpl);
      if (!wr.ok) return wr;
      return { ok: true };
    });
  }

  async function importSource(accountId, filename, content, storageImpl) {
    var fn = String(filename || '');
    if (!/\.(pine|txt)$/i.test(fn)) {
      return { ok: false, error: 'UNSUPPORTED_FILE_EXTENSION' };
    }
    var src = String(content || '');
    if (!src.trim()) return { ok: false, error: 'EMPTY_SOURCE' };
    if (utf8Bytes(src) > MAX_SOURCE_BYTES) return { ok: false, error: 'IMPORT_EXCEEDS_256KB' };
    var baseName = fn.replace(/\.(pine|txt)$/i, '').slice(0, 80) || 'Imported Indicator';
    return createScript(accountId, baseName, src, storageImpl);
  }

  function exportScript(accountId, scriptId, storageImpl) {
    var s = getScript(accountId, scriptId, storageImpl);
    if (!s) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
    return { ok: true, filename: s.name.replace(/[^a-zA-Z0-9_-]+/g, '_') + '.pine', source: s.source, sha256: s.sourceSha256 };
  }

  return Object.freeze({
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_SOURCE_BYTES: MAX_SOURCE_BYTES,
    MAX_ACCOUNT_BYTES: MAX_ACCOUNT_BYTES,
    MAX_SCRIPTS_PER_ACCOUNT: MAX_SCRIPTS_PER_ACCOUNT,
    parseInputSchema: parseInputSchema,
    validateInputValues: validateInputValues,
    getLibraryHealth: getLibraryHealth,
    exportCorruptBackup: exportCorruptBackup,
    resetCorruptLibrary: resetCorruptLibrary,
    listScripts: listScripts,
    getScript: getScript,
    createScript: createScript,
    saveScript: saveScript,
    renameScript: renameScript,
    duplicateScript: duplicateScript,
    deleteScript: deleteScript,
    importSource: importSource,
    exportScript: exportScript
  });
});
