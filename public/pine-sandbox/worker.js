'use strict';

importScripts('/pine-sandbox/resin-f0.iife.js', '/pine-sandbox/full_normalizer.js');

var LOCKED_POLICY = Object.freeze({
  runtimeVersion: 'resin-f0-0.4.0',
  policyVersion: 'pol-f3-1.0',
  allowMatrixAlgebra: false,
  allowStrategy: false,
  maxCodeBytes: 262144,
  maxCodeLines: 20000,
  maxBars: 1000,
  maxOutputBytes: 1048576,
  maxPlots: 200,
  maxDrawings: 500,
  maxCompileEntries: 16,
  maxCompileBytes: 2097152
});

function preflightCodeCheck(code) {
  if (typeof code !== 'string' || !code.length) return 'EMPTY_CODE';
  var bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(code).length : code.length * 2;
  if (bytes > LOCKED_POLICY.maxCodeBytes) return 'CODE_BYTES_EXCEEDED';
  var lines = 1;
  var pos = -1;
  while ((pos = code.indexOf('\n', pos + 1)) !== -1) {
    lines++;
    if (lines > LOCKED_POLICY.maxCodeLines) return 'CODE_LINES_EXCEEDED';
  }
  return null;
}

var compileCache = new Map();
var compileTotalBytes = 0;
var workerMetrics = {
  transpileCount: 0,
  compileCacheHits: 0,
  compileCacheMisses: 0,
  compileCacheEvictions: 0,
  execCount: 0,
  normalizeCount: 0
};

function estimateArtifactBytes(code, tr) {
  var codeLen = typeof code === 'string' ? code.length * 2 : 0;
  var warnLen = tr && Array.isArray(tr.warnings) ? tr.warnings.length * 64 : 0;
  return Math.max(1024, codeLen * 2 + warnLen);
}

function getCompileCacheKey(msg) {
  var s = msg.syminfo || {};
  return JSON.stringify([
    String(msg.workspaceId || 'default'),
    LOCKED_POLICY.runtimeVersion,
    LOCKED_POLICY.policyVersion,
    String(msg.chartTf || '60'),
    String(s.ticker || msg.ticker || ''),
    String(s.prefix || ''),
    String(s.timezone || ''),
    Number(s.mintick || 1),
    Number(s.minmove || 1),
    Number(s.pricescale || 1),
    String(msg.code || '')
  ]);
}

function putCompileCache(key, tr, bytes) {
  if (bytes > LOCKED_POLICY.maxCompileBytes) return;
  if (compileCache.has(key)) {
    compileTotalBytes -= compileCache.get(key).bytes;
    compileCache.delete(key);
  }
  while ((compileCache.size >= LOCKED_POLICY.maxCompileEntries || compileTotalBytes + bytes > LOCKED_POLICY.maxCompileBytes) && compileCache.size > 0) {
    var oldestKey = compileCache.keys().next().value;
    compileTotalBytes -= compileCache.get(oldestKey).bytes;
    compileCache.delete(oldestKey);
    workerMetrics.compileCacheEvictions++;
  }
  compileCache.set(key, { tr: tr, bytes: bytes });
  compileTotalBytes += bytes;
}

self.onmessage = function (ev) {
  var msg = ev.data || {};
  if (msg.type === 'CLEAR_COMPILE_CACHE') {
    var clearedEntries = compileCache.size;
    var clearedBytes = compileTotalBytes;
    compileCache.clear();
    compileTotalBytes = 0;
    self.postMessage({
      type: 'COMPILE_CACHE_CLEARED',
      requestId: msg.requestId || null,
      clearedEntries: clearedEntries,
      clearedBytes: clearedBytes
    });
    return;
  }
  if (msg.type === 'COMPILE_ONLY') {
    var cJobId = msg.jobId;
    var ct0 = performance.now();
    try {
      if (msg.limits !== undefined || msg.policy !== undefined) {
        self.postMessage({ type: 'COMPILE_RESULT', jobId: cJobId, ok: false, stage: 'POLICY_OVERRIDE_FORBIDDEN', error: 'USER_POLICY_OVERRIDE_REJECTED' });
        return;
      }
      var cPrefErr = preflightCodeCheck(msg.code);
      if (cPrefErr) {
        self.postMessage({ type: 'COMPILE_RESULT', jobId: cJobId, ok: false, stage: 'PREFLIGHT_CODE_LIMIT', error: cPrefErr });
        return;
      }
      var cRt = self.ResinRuntime;
      var cTr = cRt.transpile(msg.code, { chartTf: String(msg.chartTf || '60'), syminfo: msg.syminfo });
      var ct1 = performance.now();
      if (!cTr || cTr.ok === false) {
        self.postMessage({
          type: 'COMPILE_RESULT', jobId: cJobId, ok: false, stage: 'COMPILE',
          error: cTr && Array.isArray(cTr.errors) ? cTr.errors.join('; ') : 'TRANSPILE_FAILED',
          jobDelta: { transpile: 1, compileCacheHit: 0, compileCacheMiss: 1, exec: 0, normalize: 0 },
          workerMetrics: Object.assign({}, workerMetrics)
        });
        return;
      }
      workerMetrics.transpileCount++;
      workerMetrics.compileCacheMisses++;
      putCompileCache(getCompileCacheKey(msg), cTr, estimateArtifactBytes(msg.code, cTr));
      self.postMessage({
        type: 'COMPILE_RESULT', jobId: cJobId, ok: true,
        warnings: cTr.warnings || [],
        compileMs: +(ct1 - ct0).toFixed(2),
        jobDelta: { transpile: 1, compileCacheHit: 0, compileCacheMiss: 1, exec: 0, normalize: 0 },
        workerMetrics: Object.assign({}, workerMetrics, { compileEntries: compileCache.size, compileBytes: compileTotalBytes })
      });
    } catch (cErr) {
      self.postMessage({
        type: 'COMPILE_RESULT', jobId: cJobId, ok: false, stage: 'COMPILE',
        error: cErr && cErr.message ? cErr.message : String(cErr),
        jobDelta: { transpile: 1, compileCacheHit: 0, compileCacheMiss: 1, exec: 0, normalize: 0 },
        workerMetrics: Object.assign({}, workerMetrics)
      });
    }
    return;
  }
  if (msg.type !== 'RUN') return;

  var jobId = msg.jobId;
  var t0 = performance.now();
  try {
    if (msg.limits !== undefined || msg.policy !== undefined) {
      self.postMessage({
        type: 'RUNTIME_POLICY_ERROR',
        jobId: jobId,
        ok: false,
        stage: 'POLICY_OVERRIDE_FORBIDDEN',
        error: 'USER_POLICY_OVERRIDE_REJECTED'
      });
      return;
    }

    var rPrefErr = preflightCodeCheck(msg.code);
    if (rPrefErr) {
      self.postMessage({
        type: 'RUNTIME_POLICY_ERROR',
        jobId: jobId,
        ok: false,
        stage: 'PREFLIGHT_CODE_LIMIT',
        error: rPrefErr
      });
      return;
    }

    if (!msg.bars || !Array.isArray(msg.bars.time) || msg.bars.time.length === 0 || msg.bars.time.length > LOCKED_POLICY.maxBars) {
      self.postMessage({
        type: 'RUNTIME_POLICY_ERROR',
        jobId: jobId,
        ok: false,
        stage: 'POLICY_BARS_LIMIT',
        error: 'BARS_LIMIT_EXCEEDED'
      });
      return;
    }

    var rt = self.ResinRuntime;
    var cKey = getCompileCacheKey(msg);
    var cachedCompile = !msg.bypassCompileCache ? compileCache.get(cKey) : null;
    var transpileRes = null;
    var compileHit = false;

    if (cachedCompile) {
      compileCache.delete(cKey);
      compileCache.set(cKey, cachedCompile);
      transpileRes = cachedCompile.tr;
      compileHit = true;
      workerMetrics.compileCacheHits++;
    } else {
      workerMetrics.compileCacheMisses++;
      workerMetrics.transpileCount++;
      transpileRes = rt.transpile(msg.code, {
        chartTf: String(msg.chartTf || '60'),
        syminfo: msg.syminfo
      });
      if (!transpileRes || transpileRes.ok === false) {
        self.postMessage({
          type: 'WORKER_ERROR',
          jobId: jobId,
          ok: false,
          stage: 'COMPILE',
          error: transpileRes && Array.isArray(transpileRes.errors) ? transpileRes.errors.join('; ') : 'TRANSPILE_FAILED',
          workerMetrics: Object.assign({}, workerMetrics)
        });
        return;
      }
      putCompileCache(cKey, transpileRes, estimateArtifactBytes(msg.code, transpileRes));
    }
    var t1 = performance.now();

    var budgetMs = Math.min(15000, Math.max(100, Number(msg.deadlineBudgetMs) || 2000));
    workerMetrics.execCount++;
    var out = rt.run(transpileRes, msg.bars, {
      inputs: msg.inputs || {},
      limits: {
        allowMatrixAlgebra: LOCKED_POLICY.allowMatrixAlgebra,
        allowStrategy: LOCKED_POLICY.allowStrategy,
        deadlineMs: Date.now() + budgetMs
      }
    });
    var t2 = performance.now();

    workerMetrics.normalizeCount++;
    var normalized = self.FullNormalizer.normalizeFullOutput(out, msg.bars.time, transpileRes.warnings);
    var t3 = performance.now();

    if (normalized.viz.plots.length > LOCKED_POLICY.maxPlots || normalized.viz.drawings.length > LOCKED_POLICY.maxDrawings) {
      self.postMessage({
        type: 'WORKER_ERROR',
        jobId: jobId,
        ok: false,
        stage: 'WORKER_OUTPUT_BUDGET',
        error: 'OUTPUT_PRIMITIVE_COUNT_EXCEEDED'
      });
      return;
    }
    var serialized = JSON.stringify(normalized);
    var outBytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(serialized).length : serialized.length;
    if (outBytes > LOCKED_POLICY.maxOutputBytes) {
      self.postMessage({
        type: 'WORKER_ERROR',
        jobId: jobId,
        ok: false,
        stage: 'WORKER_OUTPUT_BUDGET',
        error: 'OUTPUT_SIZE_EXCEEDED_BEFORE_TRANSFER'
      });
      return;
    }

    self.postMessage({
      type: 'RESULT',
      jobId: jobId,
      ok: true,
      normalized: normalized,
      compileCacheHit: compileHit,
      jobDelta: {
        transpile: compileHit ? 0 : 1,
        compileCacheHit: compileHit ? 1 : 0,
        compileCacheMiss: compileHit ? 0 : 1,
        exec: 1,
        normalize: 1
      },
      workerMetrics: Object.assign({}, workerMetrics, { compileEntries: compileCache.size, compileBytes: compileTotalBytes }),
      timing: {
        compileMs: +(t1 - t0).toFixed(2),
        execMs: +(t2 - t1).toFixed(2),
        normalizeMs: +(t3 - t2).toFixed(2)
      }
    });
  } catch (err) {
    var errMsg = err && err.message ? err.message : String(err);
    var stage = /compile|parse|syntax|transpile|token/i.test(errMsg) ? 'COMPILE' : 'RUNTIME';
    self.postMessage({
      type: 'WORKER_ERROR',
      jobId: jobId,
      ok: false,
      stage: stage,
      error: errMsg,
      workerMetrics: Object.assign({}, workerMetrics)
    });
  }
};

self.postMessage({ type: 'READY' });
