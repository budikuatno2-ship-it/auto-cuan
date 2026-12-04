(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineSupervisor = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  function createSupervisor(options) {
    var opts = options || {};
    var configApi = opts.configApi || (root && root.ACPineConfig);
    var schemaApi = opts.schemaApi || (root && root.ACPineSchema);
    var cacheApi = opts.cacheApi || (root && root.ACPineCacheContract);
    if (!configApi || !schemaApi) throw new Error('PINE_DEPENDENCIES_MISSING');

    var POLICY = configApi.LOCKED_POLICY;
    var bootTimeoutMs = Number.isInteger(opts.bootTimeoutMs) && opts.bootTimeoutMs > 0 ? opts.bootTimeoutMs : POLICY.bootTimeoutMs;

    var iframe = null;
    var port = null;
    var sandboxGen = 0;
    var currentWorkerGen = 0;
    var bootToken = 0;
    var bootTimer = null;
    var bootState = 'UNINIT';
    var readyPromise = null;
    var readyResolve = null;
    var readyReject = null;

    var currentWorkspaceId = null;
    var currentAccountId = 'anon';
    var jobCounter = 0;
    var cacheRequestSeq = 0;
    var activeJob = null;
    var messageListenerAttached = false;

    var metrics = {
      sandboxBootCount: 0,
      terminationCount: 0,
      duplicateReadyCount: 0,
      staleOrWrongJobCount: 0,
      unexpectedOriginCount: 0,
      portsClosedCount: 0,
      bootTimeoutsCount: 0,
      validationCount: 0,
      resultCacheLookups: 0,
      resultCacheHits: 0,
      resultCacheMisses: 0,
      compileCacheHits: 0,
      compileCacheMisses: 0,
      transpileCount: 0,
      execCount: 0,
      normalizeCount: 0
    };

    var resultCache = cacheApi ? new cacheApi.ResultCacheStore({
      maxEntries: POLICY.cacheMaxEntries,
      maxBytes: POLICY.cacheMaxBytes
    }) : null;

    function resolveCfg() {
      if (typeof opts.getConfig === 'function') return opts.getConfig();
      return configApi.resolveRuntimeConfig();
    }

    function clearBootTimer() {
      if (bootTimer) {
        clearTimeout(bootTimer);
        bootTimer = null;
      }
    }

    function closePort() {
      if (port) {
        try { port.onmessage = null; port.close(); } catch (_) {}
        port = null;
        metrics.portsClosedCount++;
      }
    }

    function destroyIframe() {
      clearBootTimer();
      closePort();
      if (iframe) {
        try { iframe.remove(); } catch (_) {}
        iframe = null;
      }
      currentWorkerGen = 0;
    }

    function settleJob(job, result) {
      if (!job || job.settled) return false;
      job.settled = true;
      if (job.timer) {
        clearTimeout(job.timer);
        job.timer = null;
      }
      if (activeJob && activeJob.jobId === job.jobId) activeJob = null;
      job.resolve(result);
      return true;
    }

    function rejectPendingBoot(reason) {
      clearBootTimer();
      if (readyReject) {
        var rj = readyReject;
        readyReject = null;
        readyResolve = null;
        rj(reason instanceof Error ? reason : new Error(String(reason)));
      }
      readyPromise = null;
    }

    function ensureMessageOriginGuard() {
      if (messageListenerAttached || !root || !root.addEventListener) return;
      messageListenerAttached = true;
      root.addEventListener('message', function (ev) {
        var cfg = resolveCfg();
        if (ev.origin && ev.origin !== cfg.sandboxOrigin && (!root.location || ev.origin !== root.location.origin)) {
          metrics.unexpectedOriginCount++;
        }
      });
    }

    function onSandboxMessage(ev) {
      var msg = ev.data || {};
      if (msg.sandboxGen !== sandboxGen) {
        metrics.staleOrWrongJobCount++;
        return;
      }
      if (msg.workspaceId && currentWorkspaceId && msg.workspaceId !== currentWorkspaceId) {
        metrics.staleOrWrongJobCount++;
        return;
      }

      if (msg.type === 'STORAGE_CLEANUP_FAILED') {
        bootState = 'FAILED';
        destroyIframe();
        rejectPendingBoot(new Error(msg.error || 'STORAGE_CLEANUP_FAILED'));
        return;
      }

      if (msg.type === 'READY') {
        if (bootState === 'READY' && msg.workerGen === currentWorkerGen) {
          metrics.duplicateReadyCount++;
          return;
        }
        clearBootTimer();
        currentWorkerGen = msg.workerGen || currentWorkerGen;
        bootState = 'READY';
        if (readyResolve) {
          var rs = readyResolve;
          readyResolve = null;
          readyReject = null;
          rs({ sandboxGen: sandboxGen, workerGen: currentWorkerGen });
        }
        return;
      }

      if (msg.type === 'RESULT' || msg.type === 'WORKER_ERROR' || msg.type === 'RUNTIME_POLICY_ERROR') {
        if (!activeJob || msg.jobId !== activeJob.jobId || msg.workerGen !== currentWorkerGen) {
          metrics.staleOrWrongJobCount++;
          return;
        }
        if (msg.workerMetrics) {
          metrics.transpileCount = msg.workerMetrics.transpileCount || metrics.transpileCount;
          metrics.compileCacheHits = msg.workerMetrics.compileCacheHits || metrics.compileCacheHits;
          metrics.compileCacheMisses = msg.workerMetrics.compileCacheMisses || metrics.compileCacheMisses;
          metrics.execCount = msg.workerMetrics.execCount || metrics.execCount;
          metrics.normalizeCount = msg.workerMetrics.normalizeCount || metrics.normalizeCount;
        }
        if (msg.type === 'RESULT' && msg.ok && activeJob.expectedTimestamps) {
          try {
            metrics.validationCount++;
            var validated = schemaApi.validateFullOutput(msg.normalized, activeJob.expectedTimestamps);
            settleJob(activeJob, { ok: true, normalized: msg.normalized, bytes: validated.bytes, serialized: validated.serialized, timing: msg.timing || null, compileCacheHit: Boolean(msg.compileCacheHit), workerMetrics: msg.workerMetrics || null });
          } catch (valErr) {
            settleJob(activeJob, { ok: false, stage: 'SCHEMA_VALIDATION', error: valErr.message });
          }
          return;
        }
        settleJob(activeJob, msg);
      }
    }

    function bootSandbox(bootOpts) {
      var cfg = resolveCfg();
      if (!cfg.enabled) {
        return Promise.reject(new Error('PINE_DISABLED_FAIL_CLOSED'));
      }
      ensureMessageOriginGuard();

      var bOpts = bootOpts || {};
      var workspaceId = String(bOpts.workspaceId || 'default');
      var clearStorage = Boolean(bOpts.clearStorage);

      if (!clearStorage && readyPromise && currentWorkspaceId === workspaceId &&
          (bootState === 'READY' || bootState === 'WAITING_BOOT' || bootState === 'WAITING_READY')) {
        return readyPromise;
      }

      if (activeJob && !activeJob.settled && clearStorage) {
        settleJob(activeJob, { ok: false, cancelled: true, stage: 'CANCELLED_ON_BOOT_RESET' });
      }

      destroyIframe();
      currentWorkspaceId = workspaceId;
      sandboxGen++;
      var myGen = sandboxGen;
      var myToken = ++bootToken;
      bootState = 'WAITING_BOOT';
      metrics.sandboxBootCount++;

      readyPromise = new Promise(function (res, rej) {
        readyResolve = res;
        readyReject = rej;
      });

      bootTimer = setTimeout(function () {
        if (myToken !== bootToken || bootState === 'READY') return;
        metrics.bootTimeoutsCount++;
        metrics.terminationCount++;
        bootState = 'FAILED';
        destroyIframe();
        rejectPendingBoot(new Error('SANDBOX_BOOT_TIMEOUT'));
      }, bootTimeoutMs);

      var doc = root.document;
      iframe = doc.createElement('iframe');
      iframe.style.display = 'none';
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      iframe.src = cfg.sandboxOrigin + '/sandbox.html';
      doc.body.appendChild(iframe);

      function onBoot(ev) {
        if (ev.origin !== cfg.sandboxOrigin) {
          metrics.unexpectedOriginCount++;
          return;
        }
        if (!iframe || ev.source !== iframe.contentWindow) return;
        if (ev.data && ev.data.type === 'SANDBOX_BOOTSTRAPPED' && myGen === sandboxGen && myToken === bootToken) {
          root.removeEventListener('message', onBoot);
          var mc = new MessageChannel();
          port = mc.port1;
          port.onmessage = onSandboxMessage;
          bootState = 'WAITING_READY';
          iframe.contentWindow.postMessage(
            { type: 'CONNECT_PORT', sandboxGen: myGen, workspaceId: workspaceId, clearStorage: clearStorage },
            cfg.sandboxOrigin,
            [mc.port2]
          );
        }
      }
      root.addEventListener('message', onBoot);

      return readyPromise;
    }

    function runInWorker(params, runOpts) {
      var cfg = resolveCfg();
      if (!cfg.enabled) {
        return Promise.resolve({ ok: false, stage: 'DISABLED_FAIL_CLOSED', error: 'PINE_DISABLED_FAIL_CLOSED' });
      }
      var rOpts = runOpts || {};
      try {
        schemaApi.validateExecutionInput(params);
      } catch (inErr) {
        return Promise.resolve({ ok: false, stage: 'INPUT_VALIDATION', error: inErr.message });
      }

      var workspaceId = params.workspaceId;
      var budgetMs = params.deadlineBudgetMs || POLICY.defaultBudgetMs;
      var jobId = ++jobCounter;
      var expectedTimestamps = params.bars.time.slice();

      if (activeJob && !activeJob.settled) {
        settleJob(activeJob, { ok: false, cancelled: true, stage: 'SUPERSEDED_PHYSICALLY_TERMINATED' });
        metrics.terminationCount++;
        if (bootState === 'READY' && port) {
          bootState = 'WAITING_READY';
          readyPromise = new Promise(function (res, rej) { readyResolve = res; readyReject = rej; });
          port.postMessage({ type: 'TERMINATE_AND_RECREATE', workspaceId: workspaceId });
        } else if (bootState === 'WAITING_BOOT' || bootState === 'WAITING_READY') {
          destroyIframe();
          bootState = 'TERMINATED';
          rejectPendingBoot(new Error('BOOT_SUPERSEDED'));
        }
      }

      return new Promise(function (resolve) {
        var waitMs = Number.isInteger(rOpts.maxJobWallMs) && rOpts.maxJobWallMs > 0
          ? rOpts.maxJobWallMs
          : (Number.isInteger(opts.maxJobWallMs) && opts.maxJobWallMs > 0 ? opts.maxJobWallMs : (budgetMs + 800));
        var timer = setTimeout(function () {
          if (activeJob && activeJob.jobId === jobId) {
            metrics.terminationCount++;
            if (port && bootState === 'READY') {
              bootState = 'WAITING_READY';
              readyPromise = new Promise(function (res, rej) { readyResolve = res; readyReject = rej; });
              port.postMessage({ type: 'TERMINATE_AND_RECREATE', workspaceId: workspaceId });
            } else {
              destroyIframe();
              bootState = 'TERMINATED';
            }
            settleJob(activeJob, { ok: false, cancelled: true, stage: 'SUPERVISOR_TIMEOUT' });
          }
        }, waitMs);

        var job = {
          jobId: jobId,
          workspaceId: workspaceId,
          expectedTimestamps: expectedTimestamps,
          timer: timer,
          settled: false,
          resolve: resolve
        };
        activeJob = job;

        bootSandbox({ workspaceId: workspaceId }).then(function () {
          if (!activeJob || activeJob.jobId !== jobId || job.settled) return;
          port.postMessage({
            schemaVersion: POLICY.schemaVersion,
            type: 'RUN',
            jobId: jobId,
            workspaceId: workspaceId,
            code: params.code,
            bars: params.bars,
            chartTf: String(params.chartTf),
            ticker: params.ticker,
            syminfo: params.syminfo,
            inputs: params.inputs || {},
            deadlineBudgetMs: budgetMs,
            bypassCompileCache: Boolean(rOpts.bypassCompileCache)
          });
        }).catch(function (err) {
          if (activeJob && activeJob.jobId === jobId) {
            settleJob(job, { ok: false, stage: 'BOOT_OR_STORAGE_ERROR', error: err.message });
          }
        });
      });
    }

    function teardown(reasonStage) {
      bootToken++;
      if (activeJob && !activeJob.settled) {
        metrics.terminationCount++;
        settleJob(activeJob, { ok: false, cancelled: true, stage: reasonStage || 'TEARDOWN_TERMINATED' });
      }
      if (bootState === 'WAITING_BOOT' || bootState === 'WAITING_READY') {
        rejectPendingBoot(new Error(reasonStage || 'TEARDOWN_BEFORE_READY'));
      }
      destroyIframe();
      bootState = 'TERMINATED';
      if (resultCache) resultCache.invalidateAll();
    }

    async function switchAccountOrLogout(newAccountId) {
      currentAccountId = String(newAccountId || 'anon');
      teardown('CANCELLED_ON_ACCOUNT_CHANGE');
      var cfg = resolveCfg();
      if (!cfg.enabled) return { cleared: true, inactive: true };
      return bootSandbox({ workspaceId: 'ws_' + currentAccountId, clearStorage: true });
    }

    async function executeWithCache(params) {
      var cfg = resolveCfg();
      if (!cfg.enabled) {
        return { ok: false, hit: false, stage: 'DISABLED_FAIL_CLOSED', error: 'PINE_DISABLED_FAIL_CLOSED' };
      }
      if (!resultCache) {
        return { ok: false, hit: false, stage: 'CACHE_UNAVAILABLE', error: 'CACHE_CONTRACT_MISSING' };
      }

      var myReqSeq = ++cacheRequestSeq;
      var startAccount = String(params.accountId || currentAccountId);
      var startGen = resultCache.generation;
      var workerInput = {
        workspaceId: params.workspaceId,
        code: params.code,
        bars: params.bars,
        chartTf: String(params.chartTf),
        ticker: params.ticker,
        syminfo: params.syminfo,
        inputs: params.inputs || {},
        deadlineBudgetMs: params.deadlineBudgetMs
      };
      try {
        schemaApi.validateExecutionInput(workerInput);
      } catch (inErr) {
        resultCache.stats.rejected++;
        return { ok: false, hit: false, stage: 'INPUT_VALIDATION', error: inErr.message };
      }

      var tKey0 = performance.now();
      var cacheKey;
      try {
        cacheKey = await resultCache.buildResultKey({
          accountId: startAccount,
          workspaceId: params.workspaceId,
          code: params.code,
          scriptRevision: params.scriptRevision,
          ticker: params.ticker,
          chartTf: String(params.chartTf),
          syminfo: params.syminfo,
          bars: params.bars,
          adjustmentConvention: params.adjustmentConvention,
          replayCutoff: params.replayCutoff,
          inputs: params.inputs || {}
        });
      } catch (keyErr) {
        resultCache.stats.rejected++;
        return { ok: false, hit: false, stage: 'KEY_IDENTITY_ERROR', error: keyErr.message };
      }
      var tKey1 = performance.now();

      if (startGen !== resultCache.generation || startAccount !== currentAccountId) {
        resultCache.stats.staleDrops++;
        return { ok: false, hit: false, staleOrCancelled: true, stage: 'STALE_BEFORE_LOOKUP' };
      }

      if (!params.bypassResultCache) {
        metrics.resultCacheLookups++;
        var tLk0 = performance.now();
        var hitEntry = resultCache.get(cacheKey, startAccount);
        var tLk1 = performance.now();
        if (hitEntry) {
          // Cancel obsolete in-flight Worker job so it cannot overwrite this HIT
          if (activeJob && !activeJob.settled) {
            settleJob(activeJob, { ok: false, cancelled: true, stage: 'CANCELLED_BY_CACHE_HIT' });
            metrics.terminationCount++;
            if (bootState === 'READY' && port) {
              bootState = 'WAITING_READY';
              readyPromise = new Promise(function (res, rej) { readyResolve = res; readyReject = rej; });
              port.postMessage({ type: 'TERMINATE_AND_RECREATE', workspaceId: params.workspaceId });
            }
          }
          metrics.resultCacheHits++;
          var tVal0 = performance.now();
          var parsed = JSON.parse(hitEntry.serialized);
          metrics.validationCount++;
          schemaApi.validateFullOutput(parsed, params.bars.time);
          var tVal1 = performance.now();
          return {
            ok: true,
            hit: true,
            cacheKey: cacheKey,
            outputHash: hitEntry.outputHash,
            bytes: hitEntry.bytes,
            normalized: parsed,
            timing: {
              keyGenMs: +(tKey1 - tKey0).toFixed(2),
              lookupMs: +(tLk1 - tLk0).toFixed(2),
              validateMs: +(tVal1 - tVal0).toFixed(2)
            }
          };
        }
        metrics.resultCacheMisses++;
      }

      var workerRes = await runInWorker(workerInput, { bypassCompileCache: Boolean(params.bypassCompileCache), maxJobWallMs: params.maxJobWallMs });
      if (!workerRes.ok) {
        resultCache.stats.rejected++;
        return { ok: false, hit: false, cancelled: Boolean(workerRes.cancelled), stage: workerRes.stage, error: workerRes.error };
      }

      if (startGen !== resultCache.generation || startAccount !== currentAccountId || myReqSeq !== cacheRequestSeq) {
        resultCache.stats.staleDrops++;
        return { ok: false, hit: false, staleOrCancelled: true, stage: 'STALE_AFTER_EXEC' };
      }

      var outputHash = await cacheApi.sha256Hex(workerRes.serialized);
      if (!params.bypassResultCache) {
        resultCache.set(cacheKey, startAccount, workerRes.serialized, workerRes.bytes, outputHash);
      }
      return {
        ok: true,
        hit: false,
        cacheKey: cacheKey,
        outputHash: outputHash,
        bytes: workerRes.bytes,
        normalized: workerRes.normalized,
        compileCacheHit: Boolean(workerRes.compileCacheHit),
        workerMetrics: workerRes.workerMetrics || null,
        timing: Object.assign({}, workerRes.timing || {}, { keyGenMs: +(tKey1 - tKey0).toFixed(2) })
      };
    }

    return Object.freeze({
      bootSandbox: bootSandbox,
      runInWorker: runInWorker,
      executeWithCache: executeWithCache,
      clearCompileCache: function () {
        if (port && bootState === 'READY') port.postMessage({ type: 'CLEAR_COMPILE_CACHE' });
      },
      teardown: teardown,
      switchAccountOrLogout: switchAccountOrLogout,
      getResultCache: function () { return resultCache; },
      getState: function () {
        return {
          bootState: bootState,
          sandboxGen: sandboxGen,
          currentWorkerGen: currentWorkerGen,
          currentWorkspaceId: currentWorkspaceId,
          currentAccountId: currentAccountId,
          hasActiveJob: Boolean(activeJob && !activeJob.settled),
          metrics: Object.assign({}, metrics)
        };
      }
    });
  }

  return Object.freeze({ createSupervisor: createSupervisor });
});
