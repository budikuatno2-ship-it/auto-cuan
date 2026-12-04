'use strict';

importScripts('/pine-sandbox/resin-f0.iife.js', '/pine-sandbox/full_normalizer.js');

var LOCKED_POLICY = Object.freeze({
  allowMatrixAlgebra: false,
  allowStrategy: false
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
