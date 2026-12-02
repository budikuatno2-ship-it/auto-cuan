/* Non-blocking Web Worker for Conditional BEI Backtest Engine (Zero UI thread freeze). */
/* global importScripts, self, ACBacktestEngine */

try {
  importScripts('/js/lib/bei-backtest-engine.js');
} catch (err) {
  self.postMessage({ type: 'ERROR', error: 'WORKER_ENGINE_LOAD_FAILED: ' + (err && err.message ? err.message : String(err)) });
}

let activeCancelled = false;

self.onmessage = function (evt) {
  const msg = evt && evt.data ? evt.data : {};
  if (msg.type === 'CANCEL') {
    activeCancelled = true;
    self.postMessage({ type: 'CANCELLED', runId: msg.runId || null });
    return;
  }
  if (msg.type === 'RUN' || msg.type === 'RUN_VALIDATION_SUITE') {
    activeCancelled = false;
    const t0 = Date.now();
    try {
      const candles = msg.candles || [];
      const params = {
        ...(msg.params || {}),
        benchmarkCandles: msg.benchmarkCandles || (msg.params && msg.params.benchmarkCandles) || [],
        shouldCancel: () => activeCancelled
      };
      self.postMessage({ type: 'PROGRESS', runId: msg.runId || null, pct: 25, stage: 'VALIDATING_FEASIBILITY_AND_OHLCV' });
      const result = ACBacktestEngine.runValidationSuite(candles, params);
      if (activeCancelled || result?.status === 'CANCELLED') {
        self.postMessage({ type: 'CANCELLED', runId: msg.runId || null });
        return;
      }
      self.postMessage({
        type: 'RESULT',
        runId: msg.runId || null,
        durationMs: Date.now() - t0,
        result
      });
    } catch (err) {
      self.postMessage({
        type: 'ERROR',
        runId: msg.runId || null,
        error: err && err.message ? err.message : String(err)
      });
    }
  }
};
