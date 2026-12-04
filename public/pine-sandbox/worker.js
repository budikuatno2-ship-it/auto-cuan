'use strict';

importScripts('/pine-sandbox/resin-f0.iife.js', '/pine-sandbox/full_normalizer.js');

var LOCKED_POLICY = Object.freeze({
  allowMatrixAlgebra: false,
  allowStrategy: false,
  maxBars: 1000,
  maxOutputBytes: 1048576,
  maxPlots: 200,
  maxDrawings: 500
});

self.onmessage = function (ev) {
  var msg = ev.data || {};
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
    var transpileRes = rt.transpile(msg.code, {
      chartTf: String(msg.chartTf || '60'),
      syminfo: msg.syminfo
    });
    if (!transpileRes || transpileRes.ok === false) {
      self.postMessage({
        type: 'WORKER_ERROR',
        jobId: jobId,
        ok: false,
        stage: 'COMPILE',
        error: transpileRes && Array.isArray(transpileRes.errors) ? transpileRes.errors.join('; ') : 'TRANSPILE_FAILED'
      });
      return;
    }
    var t1 = performance.now();

    var budgetMs = Math.min(15000, Math.max(100, Number(msg.deadlineBudgetMs) || 2000));
    var out = rt.run(transpileRes, msg.bars, {
      inputs: msg.inputs || {},
      limits: {
        allowMatrixAlgebra: LOCKED_POLICY.allowMatrixAlgebra,
        allowStrategy: LOCKED_POLICY.allowStrategy,
        deadlineMs: Date.now() + budgetMs
      }
    });
    var t2 = performance.now();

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
      error: errMsg
    });
  }
};

self.postMessage({ type: 'READY' });
