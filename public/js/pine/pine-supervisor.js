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
    var MAX_QUEUE_LEN = 16;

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
    var activeJob = null;
    var jobQueue = [];
    var ownerSeqMap = new Map();
    var removedOwners = new Set();
    var clearReqCounter = 0;
    var pendingClears = new Map();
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
      compileCacheClears: 0,
      transpileCount: 0,
      execCount: 0,
      normalizeCount: 0
    };

    var resultCache = cacheApi ? new cacheApi.ResultCacheStore({
      maxEntries: POLICY.cacheMaxEntries,
      maxBytes: POLICY.cacheMaxBytes,
      runtimeVersion: POLICY.runtimeVersion,
      policyVersion: POLICY.policyVersion,
      schemaVersion: POLICY.schemaVersion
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
      pendingClears.forEach(function (entry) {
        clearTimeout(entry.timer);
        entry.resolve({ cleared: false, reason: 'PORT_CLOSED' });
      });
      pendingClears.clear();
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
      var wasActive = activeJob && activeJob.jobId === job.jobId;
      if (wasActive) activeJob = null;
      job.resolve(result);
      if (wasActive) pumpQueue();
      return true;
    }

    function pumpQueue() {
      if (activeJob || !jobQueue.length) return;
      var nextJob = jobQueue.shift();
      if (!nextJob || nextJob.settled) {
        pumpQueue();
        return;
      }
      dispatchJob(nextJob);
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

      if (msg.type === 'COMPILE_CACHE_CLEARED') {
        var clr = pendingClears.get(msg.requestId);
        if (clr) {
          clearTimeout(clr.timer);
          pendingClears.delete(msg.requestId);
          metrics.compileCacheClears++;
          clr.resolve({ cleared: true, clearedEntries: msg.clearedEntries || 0, clearedBytes: msg.clearedBytes || 0 });
        }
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

      if (msg.type === 'RESULT' || msg.type === 'COMPILE_RESULT' || msg.type === 'WORKER_ERROR' || msg.type === 'RUNTIME_POLICY_ERROR') {
        if (!activeJob || msg.jobId !== activeJob.jobId || msg.workerGen !== currentWorkerGen) {
          metrics.staleOrWrongJobCount++;
          return;
        }
        if (msg.jobDelta) {
          metrics.transpileCount += (msg.jobDelta.transpile || 0);
          metrics.compileCacheHits += (msg.jobDelta.compileCacheHit || 0);
          metrics.compileCacheMisses += (msg.jobDelta.compileCacheMiss || 0);
          metrics.execCount += (msg.jobDelta.exec || 0);
          metrics.normalizeCount += (msg.jobDelta.normalize || 0);
        }
        if (msg.type === 'COMPILE_RESULT') {
          settleJob(activeJob, msg);
          return;
        }
        if (msg.type === 'RESULT' && msg.ok && activeJob.expectedTimestamps) {
          try {
            metrics.validationCount++;
            var validated = schemaApi.validateFullOutput(msg.normalized, activeJob.expectedTimestamps);
            settleJob(activeJob, {
              ok: true,
              normalized: msg.normalized,
              bytes: validated.bytes,
              serialized: validated.serialized,
              timing: msg.timing || null,
              compileCacheHit: Boolean(msg.compileCacheHit),
              workerMetrics: msg.workerMetrics || null
            });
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

    function dispatchJob(job) {
      activeJob = job;
      job.timer = setTimeout(function () {
        if (activeJob && activeJob.jobId === job.jobId) {
          metrics.terminationCount++;
          if (port && bootState === 'READY') {
            bootState = 'WAITING_READY';
            readyPromise = new Promise(function (res, rej) { readyResolve = res; readyReject = rej; });
            port.postMessage({ type: 'TERMINATE_AND_RECREATE', workspaceId: job.workspaceId });
          } else {
            destroyIframe();
            bootState = 'TERMINATED';
          }
          settleJob(job, { ok: false, cancelled: true, stage: 'SUPERVISOR_TIMEOUT' });
        }
      }, job.waitMs);

      bootSandbox({ workspaceId: job.workspaceId }).then(function () {
        if (!activeJob || activeJob.jobId !== job.jobId || job.settled) return;
        if (job.isCompileOnly) {
          port.postMessage({
            type: 'COMPILE_ONLY',
            jobId: job.jobId,
            workspaceId: job.workspaceId,
            code: job.params.code,
            chartTf: String(job.params.chartTf || '60'),
            ticker: job.params.ticker || 'SYN',
            syminfo: job.params.syminfo
          });
          return;
        }
        port.postMessage({
          schemaVersion: POLICY.schemaVersion,
          type: 'RUN',
          jobId: job.jobId,
          workspaceId: job.workspaceId,
          code: job.params.code,
          bars: job.params.bars,
          chartTf: String(job.params.chartTf),
          ticker: job.params.ticker,
          syminfo: job.params.syminfo,
          inputs: job.params.inputs || {},
          deadlineBudgetMs: job.budgetMs,
          bypassCompileCache: job.bypassCompileCache
        });
      }).catch(function (err) {
        if (activeJob && activeJob.jobId === job.jobId) {
          settleJob(job, { ok: false, stage: 'BOOT_OR_STORAGE_ERROR', error: err.message });
        }
      });
    }

    function cancelOwnerWork(ownerId, reasonStage) {
      var remaining = [];
      for (var i = 0; i < jobQueue.length; i++) {
        var q = jobQueue[i];
        if (q.ownerId === ownerId && !q.settled) {
          settleJob(q, { ok: false, cancelled: true, stage: reasonStage || 'CANCELLED_FOR_OWNER' });
        } else {
          remaining.push(q);
        }
      }
      jobQueue = remaining;

      if (activeJob && !activeJob.settled && activeJob.ownerId === ownerId) {
        var oldJob = activeJob;
        metrics.terminationCount++;
        if (bootState === 'READY' && port) {
          bootState = 'WAITING_READY';
          readyPromise = new Promise(function (res, rej) { readyResolve = res; readyReject = rej; });
          port.postMessage({ type: 'TERMINATE_AND_RECREATE', workspaceId: oldJob.workspaceId });
        } else if (bootState === 'WAITING_BOOT' || bootState === 'WAITING_READY') {
          destroyIframe();
          bootState = 'TERMINATED';
          rejectPendingBoot(new Error('BOOT_SUPERSEDED'));
        }
        settleJob(oldJob, { ok: false, cancelled: true, stage: reasonStage || 'SUPERSEDED_PHYSICALLY_TERMINATED' });
      }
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

      var ownerId = String(rOpts.ownerId || '__default__');
      var workspaceId = params.workspaceId;
      var budgetMs = params.deadlineBudgetMs || POLICY.defaultBudgetMs;
      var waitMs = Number.isInteger(rOpts.maxJobWallMs) && rOpts.maxJobWallMs > 0
        ? rOpts.maxJobWallMs
        : (Number.isInteger(opts.maxJobWallMs) && opts.maxJobWallMs > 0 ? opts.maxJobWallMs : (budgetMs + 800));
      var jobId = ++jobCounter;
      var expectedTimestamps = params.bars.time.slice();

      // Only supersede obsolete work belonging to THIS owner! Preserve unrelated valid indicator jobs.
      cancelOwnerWork(ownerId, 'SUPERSEDED_PHYSICALLY_TERMINATED');

      if (jobQueue.length >= MAX_QUEUE_LEN) {
        return Promise.resolve({ ok: false, stage: 'QUEUE_BOUND_EXCEEDED', error: 'WORKER_QUEUE_FULL' });
      }

      return new Promise(function (resolve) {
        var job = {
          jobId: jobId,
          ownerId: ownerId,
          workspaceId: workspaceId,
          params: params,
          budgetMs: budgetMs,
          waitMs: waitMs,
          bypassCompileCache: Boolean(rOpts.bypassCompileCache),
          expectedTimestamps: expectedTimestamps,
          timer: null,
          settled: false,
          resolve: resolve
        };
        if (!activeJob) {
          dispatchJob(job);
        } else {
          jobQueue.push(job);
        }
      });
    }

    async function executeWithCache(params) {
      var cfg = resolveCfg();
      if (!cfg.enabled) {
        return { ok: false, hit: false, stage: 'DISABLED_FAIL_CLOSED', error: 'PINE_DISABLED_FAIL_CLOSED' };
      }
      if (!resultCache) {
        return { ok: false, hit: false, stage: 'CACHE_UNAVAILABLE', error: 'CACHE_CONTRACT_MISSING' };
      }

      var ownerId = String(params.instanceId || '__default__');
      removedOwners.delete(ownerId);
      var mySeq = (ownerSeqMap.get(ownerId) || 0) + 1;
      ownerSeqMap.set(ownerId, mySeq);

      var startAccount = String(params.accountId || currentAccountId);
      var startWorkspace = String(params.workspaceId || '');
      var startGen = resultCache.generation;

      // Snapshot inputs before async boundaries to prevent caller mutation mismatches
      var workerInput = {
        workspaceId: startWorkspace,
        code: String(params.code || ''),
        bars: {
          time: params.bars && Array.isArray(params.bars.time) ? params.bars.time.slice() : null,
          open: params.bars && Array.isArray(params.bars.open) ? params.bars.open.slice() : null,
          high: params.bars && Array.isArray(params.bars.high) ? params.bars.high.slice() : null,
          low: params.bars && Array.isArray(params.bars.low) ? params.bars.low.slice() : null,
          close: params.bars && Array.isArray(params.bars.close) ? params.bars.close.slice() : null,
          volume: params.bars && Array.isArray(params.bars.volume) ? params.bars.volume.slice() : undefined
        },
        chartTf: String(params.chartTf || ''),
        ticker: String(params.ticker || ''),
        syminfo: params.syminfo && typeof params.syminfo === 'object' ? Object.assign({}, params.syminfo) : null,
        inputs: params.inputs ? JSON.parse(JSON.stringify(params.inputs)) : {},
        deadlineBudgetMs: params.deadlineBudgetMs
      };
      try {
        schemaApi.validateExecutionInput(workerInput);
      } catch (inErr) {
        resultCache.stats.rejected++;
        return { ok: false, hit: false, stage: 'INPUT_VALIDATION', error: inErr.message };
      }

      function isStale() {
        return removedOwners.has(ownerId) ||
          ownerSeqMap.get(ownerId) !== mySeq ||
          startGen !== resultCache.generation ||
          startAccount !== currentAccountId ||
          (currentWorkspaceId && startWorkspace !== currentWorkspaceId);
      }

      var tKey0 = performance.now();
      var cacheKey;
      try {
        cacheKey = await resultCache.buildResultKey({
          accountId: startAccount,
          workspaceId: startWorkspace,
          code: workerInput.code,
          scriptRevision: params.scriptRevision,
          ticker: workerInput.ticker,
          chartTf: workerInput.chartTf,
          syminfo: workerInput.syminfo,
          bars: workerInput.bars,
          adjustmentConvention: params.adjustmentConvention,
          replayCutoff: params.replayCutoff,
          inputs: workerInput.inputs,
          overridePolicy: params.overridePolicy
        });
      } catch (keyErr) {
        resultCache.stats.rejected++;
        return { ok: false, hit: false, stage: 'KEY_IDENTITY_ERROR', error: keyErr.message };
      }
      var tKey1 = performance.now();

      if (isStale()) {
        resultCache.stats.staleDrops++;
        return { ok: false, hit: false, staleOrCancelled: true, stage: 'STALE_BEFORE_LOOKUP' };
      }

      if (!params.bypassResultCache) {
        metrics.resultCacheLookups++;
        var tLk0 = performance.now();
        var hitEntry = resultCache.get(cacheKey, startAccount);
        var tLk1 = performance.now();
        if (hitEntry) {
          cancelOwnerWork(ownerId, 'CANCELLED_BY_CACHE_HIT');
          if (isStale()) {
            resultCache.stats.staleDrops++;
            return { ok: false, hit: false, staleOrCancelled: true, stage: 'STALE_ON_HIT' };
          }
          metrics.resultCacheHits++;
          var tVal0 = performance.now();
          var parsed = JSON.parse(hitEntry.serialized);
          metrics.validationCount++;
          schemaApi.validateFullOutput(parsed, workerInput.bars.time);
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

      var workerRes = await runInWorker(workerInput, {
        ownerId: ownerId,
        bypassCompileCache: Boolean(params.bypassCompileCache),
        maxJobWallMs: params.maxJobWallMs
      });
      if (!workerRes.ok) {
        resultCache.stats.rejected++;
        return { ok: false, hit: false, cancelled: Boolean(workerRes.cancelled), stage: workerRes.stage, error: workerRes.error };
      }

      if (isStale()) {
        resultCache.stats.staleDrops++;
        return { ok: false, hit: false, staleOrCancelled: true, stage: 'STALE_AFTER_EXEC' };
      }

      var outputHash = await cacheApi.sha256Hex(workerRes.serialized);
      if (isStale()) {
        resultCache.stats.staleDrops++;
        return { ok: false, hit: false, staleOrCancelled: true, stage: 'STALE_AFTER_HASH' };
      }

      if (!params.bypassResultCache) {
        resultCache.set(cacheKey, startAccount, workerRes.serialized, outputHash);
      }
      return {
        ok: true,
        hit: false,
        cacheKey: cacheKey,
        outputHash: outputHash,
        bytes: workerRes.bytes,
        normalized: JSON.parse(workerRes.serialized),
        compileCacheHit: Boolean(workerRes.compileCacheHit),
        workerMetrics: workerRes.workerMetrics || null,
        timing: Object.assign({}, workerRes.timing || {}, { keyGenMs: +(tKey1 - tKey0).toFixed(2) })
      };
    }

    function cancelInstance(instanceId) {
      var ownerId = String(instanceId || '__default__');
      removedOwners.add(ownerId);
      ownerSeqMap.set(ownerId, (ownerSeqMap.get(ownerId) || 0) + 1);
      cancelOwnerWork(ownerId, 'CANCELLED_ON_INSTANCE_REMOVE');
    }

    function clearCompileCache() {
      if (!port || bootState !== 'READY') {
        return Promise.resolve({ cleared: false, reason: 'WORKER_NOT_READY' });
      }
      var requestId = 'clr_' + (++clearReqCounter);
      return new Promise(function (resolve) {
        var timer = setTimeout(function () {
          if (pendingClears.has(requestId)) {
            pendingClears.delete(requestId);
            resolve({ cleared: false, reason: 'CLEAR_ACK_TIMEOUT' });
          }
        }, 1500);
        pendingClears.set(requestId, { timer: timer, resolve: resolve });
        port.postMessage({ type: 'CLEAR_COMPILE_CACHE', requestId: requestId });
      });
    }

    function teardown(reasonStage) {
      bootToken++;
      for (var i = 0; i < jobQueue.length; i++) {
        settleJob(jobQueue[i], { ok: false, cancelled: true, stage: reasonStage || 'TEARDOWN_TERMINATED' });
      }
      jobQueue = [];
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

    function compileOnly(params) {
      var cfg = resolveCfg();
      if (!cfg.enabled) {
        return Promise.resolve({ ok: false, stage: 'DISABLED_FAIL_CLOSED', error: 'PINE_DISABLED_FAIL_CLOSED' });
      }
      var codeStr = String((params && params.code) || '');
      var codeBytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(codeStr).length : codeStr.length;
      if (!codeStr || codeBytes > POLICY.maxCodeBytes) {
        return Promise.resolve({ ok: false, stage: 'INPUT_VALIDATION', error: !codeStr ? 'EMPTY_CODE' : 'CODE_TOO_LARGE' });
      }
      var ownerId = String((params && params.instanceId) || '__editor_compile__');
      var workspaceId = String((params && params.workspaceId) || ('ws_' + currentAccountId));
      var jobId = ++jobCounter;
      cancelOwnerWork(ownerId, 'SUPERSEDED_COMPILE');
      return new Promise(function (resolve) {
        var job = {
          jobId: jobId,
          ownerId: ownerId,
          workspaceId: workspaceId,
          isCompileOnly: true,
          params: { code: codeStr, chartTf: String((params && params.chartTf) || '60'), ticker: (params && params.ticker) || 'WOWS', syminfo: (params && params.syminfo) || { ticker: 'WOWS', prefix: 'IDX', timezone: 'Asia/Jakarta', mintick: 1, minmove: 1, pricescale: 1 } },
          waitMs: 4000,
          timer: null,
          settled: false,
          resolve: resolve
        };
        if (!activeJob) dispatchJob(job);
        else jobQueue.push(job);
      });
    }

    return Object.freeze({
      bootSandbox: bootSandbox,
      runInWorker: runInWorker,
      compileOnly: compileOnly,
      executeWithCache: executeWithCache,
      cancelInstance: cancelInstance,
      clearCompileCache: clearCompileCache,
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
          queueLength: jobQueue.length,
          metrics: Object.assign({}, metrics)
        };
      }
    });
  }

  return Object.freeze({ createSupervisor: createSupervisor });
});
