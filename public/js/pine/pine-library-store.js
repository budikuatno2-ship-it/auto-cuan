(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineLibraryStore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var SCHEMA_VERSION = 1;
  var MAX_SOURCE_BYTES = 262144;
  var MAX_SCRIPTS_PER_ACCOUNT = 50;
  var STORAGE_PREFIX = 'ac_pine_lib_v1:';

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).length;
    return Buffer.byteLength(str, 'utf8');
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

  function readBucket(accountId, storageImpl) {
    var st = storageImpl || (root && root.localStorage);
    if (!st) return { schemaVersion: SCHEMA_VERSION, accountId: String(accountId || 'anon'), scripts: [] };
    try {
      var raw = st.getItem(storageKey(accountId));
      if (!raw) return { schemaVersion: SCHEMA_VERSION, accountId: String(accountId || 'anon'), scripts: [] };
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.scripts)) {
        return { schemaVersion: SCHEMA_VERSION, accountId: String(accountId || 'anon'), scripts: [] };
      }
      return parsed;
    } catch (_) {
      return { schemaVersion: SCHEMA_VERSION, accountId: String(accountId || 'anon'), scripts: [] };
    }
  }

  function writeBucket(accountId, bucket, storageImpl) {
    var st = storageImpl || (root && root.localStorage);
    if (!st) return { ok: false, error: 'STORAGE_UNAVAILABLE' };
    try {
      st.setItem(storageKey(accountId), JSON.stringify(bucket));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? 'STORAGE_WRITE_FAILED:' + err.message : 'STORAGE_WRITE_FAILED' };
    }
  }

  function parseInputSchema(source) {
    var src = String(source || '');
    var inputs = [];
    var re = /^([a-zA-Z_]\w*)\s*=\s*input(?:\.(int|float|bool|string|color|source|timeframe))?\s*\(([^)\n]+)\)/gm;
    var m;
    while ((m = re.exec(src)) !== null && inputs.length < 64) {
      var varName = m[1];
      var kind = m[2] || 'float';
      var argsRaw = m[3];
      var parts = argsRaw.split(',').map(function (s) { return s.trim(); });
      var defRaw = parts[0] || '';
      var defVal = defRaw;
      if (kind === 'int' || kind === 'float') {
        var num = Number(defRaw);
        defVal = Number.isFinite(num) ? num : 0;
      } else if (kind === 'bool') {
        defVal = defRaw === 'true';
      } else {
        defVal = defRaw.replace(/^["']|["']$/g, '');
      }
      var titleMatch = /(?:title\s*=\s*|,\s*)["']([^"']+)["']/.exec(argsRaw);
      var minMatch = /minval\s*=\s*([-+]?\d*\.?\d+)/.exec(argsRaw);
      var maxMatch = /maxval\s*=\s*([-+]?\d*\.?\d+)/.exec(argsRaw);
      var stepMatch = /step\s*=\s*([-+]?\d*\.?\d+)/.exec(argsRaw);
      var optsMatch = /options\s*=\s*\[([^\]]+)\]/.exec(argsRaw);
      var options = optsMatch ? optsMatch[1].split(',').map(function (x) { return x.trim().replace(/^["']|["']$/g, ''); }) : null;
      inputs.push({
        id: varName,
        title: titleMatch ? titleMatch[1] : varName,
        type: kind,
        defaultValue: defVal,
        min: minMatch ? Number(minMatch[1]) : null,
        max: maxMatch ? Number(maxMatch[1]) : null,
        step: stepMatch ? Number(stepMatch[1]) : (kind === 'int' ? 1 : 0.1),
        options: options,
        supported: ['int', 'float', 'bool', 'string', 'color', 'source', 'timeframe'].indexOf(kind) !== -1
      });
    }
    return inputs;
  }

  function listScripts(accountId, storageImpl) {
    var b = readBucket(accountId, storageImpl);
    return b.scripts.map(function (s) { return Object.assign({}, s); });
  }

  function getScript(accountId, scriptId, storageImpl) {
    var b = readBucket(accountId, storageImpl);
    for (var i = 0; i < b.scripts.length; i++) {
      if (b.scripts[i].scriptId === scriptId) return Object.assign({}, b.scripts[i]);
    }
    return null;
  }

  async function createScript(accountId, name, source, storageImpl) {
    var src = String(source || '');
    if (utf8Bytes(src) > MAX_SOURCE_BYTES) return { ok: false, error: 'SOURCE_EXCEEDS_256KB' };
    var b = readBucket(accountId, storageImpl);
    if (b.scripts.length >= MAX_SCRIPTS_PER_ACCOUNT) return { ok: false, error: 'LIBRARY_QUOTA_EXCEEDED' };
    var now = Date.now();
    var scriptId = 'pine_' + now + '_' + Math.random().toString(36).slice(2, 7);
    var item = {
      schemaVersion: SCHEMA_VERSION,
      accountId: String(accountId || 'anon'),
      scriptId: scriptId,
      name: String(name || 'Untitled Indicator').slice(0, 80),
      source: src,
      sourceSha256: await sha256Hex(src),
      revision: 1,
      createdAt: now,
      updatedAt: now
    };
    b.scripts.push(item);
    var wr = writeBucket(accountId, b, storageImpl);
    if (!wr.ok) return wr;
    return { ok: true, script: Object.assign({}, item) };
  }

  async function saveScript(accountId, scriptId, source, newName, storageImpl) {
    var src = String(source || '');
    if (utf8Bytes(src) > MAX_SOURCE_BYTES) return { ok: false, error: 'SOURCE_EXCEEDS_256KB' };
    var b = readBucket(accountId, storageImpl);
    var idx = b.scripts.findIndex(function (s) { return s.scriptId === scriptId; });
    if (idx === -1) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
    var cur = b.scripts[idx];
    var next = Object.assign({}, cur, {
      name: newName ? String(newName).slice(0, 80) : cur.name,
      source: src,
      sourceSha256: await sha256Hex(src),
      revision: (cur.revision || 1) + 1,
      updatedAt: Date.now()
    });
    b.scripts[idx] = next;
    var wr = writeBucket(accountId, b, storageImpl);
    if (!wr.ok) return wr;
    return { ok: true, script: Object.assign({}, next) };
  }

  function renameScript(accountId, scriptId, newName, storageImpl) {
    var cleanName = String(newName || '').trim().slice(0, 80);
    if (!cleanName) return { ok: false, error: 'INVALID_NAME' };
    var b = readBucket(accountId, storageImpl);
    var idx = b.scripts.findIndex(function (s) { return s.scriptId === scriptId; });
    if (idx === -1) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
    b.scripts[idx] = Object.assign({}, b.scripts[idx], { name: cleanName, updatedAt: Date.now() });
    var wr = writeBucket(accountId, b, storageImpl);
    if (!wr.ok) return wr;
    return { ok: true, script: Object.assign({}, b.scripts[idx]) };
  }

  async function duplicateScript(accountId, scriptId, newName, storageImpl) {
    var orig = getScript(accountId, scriptId, storageImpl);
    if (!orig) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
    return createScript(accountId, newName || (orig.name + ' (Copy)'), orig.source, storageImpl);
  }

  function deleteScript(accountId, scriptId, storageImpl) {
    var b = readBucket(accountId, storageImpl);
    var next = b.scripts.filter(function (s) { return s.scriptId !== scriptId; });
    if (next.length === b.scripts.length) return { ok: false, error: 'SCRIPT_NOT_FOUND' };
    b.scripts = next;
    var wr = writeBucket(accountId, b, storageImpl);
    if (!wr.ok) return wr;
    return { ok: true };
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
    parseInputSchema: parseInputSchema,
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
