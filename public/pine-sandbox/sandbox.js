'use strict';
(function () {
  let port = null;
  let sandboxGen = 0;
  let workspaceId = 'default';
  let worker = null;
  let workerGen = 0;

  function terminateWorker() {
    if (worker) {
      try { worker.terminate(); } catch (_) {}
      worker = null;
    }
  }

  async function clearSandboxStorageFailClosed() {
    try { localStorage.clear(); } catch (_) {}
    try { sessionStorage.clear(); } catch (_) {}
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      for (const db of dbs) {
        if (!db || !db.name) continue;
        await new Promise((resolve, reject) => {
          const req = indexedDB.deleteDatabase(db.name);
          req.onsuccess = () => resolve();
          req.onblocked = () => reject(new Error('IDB_DELETE_BLOCKED:' + db.name));
          req.onerror = () => reject(req.error || new Error('IDB_DELETE_ERROR:' + db.name));
        });
      }
    }
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      const keys = await caches.keys();
      for (const k of keys) {
        const deleted = await caches.delete(k);
        if (!deleted) throw new Error('CACHE_STORAGE_DELETE_FAILED:' + k);
      }
    }
  }

  function bootWorker() {
    terminateWorker();
    workerGen++;
    const myWorkerGen = workerGen;
    worker = new Worker('/pine-sandbox/worker.js?v=v8j1-20261205');
    worker.onmessage = function (ev) {
      if (!port || myWorkerGen !== workerGen) return;
      const msg = ev.data || {};
      port.postMessage(Object.assign({}, msg, { sandboxGen: sandboxGen, workerGen: myWorkerGen, workspaceId: workspaceId }));
    };
    worker.onerror = function (err) {
      if (!port || myWorkerGen !== workerGen) return;
      port.postMessage({
        type: 'WORKER_ERROR',
        ok: false,
        stage: 'WORKER_FAILURE',
        error: err && err.message ? err.message : 'WORKER_CRASH',
        sandboxGen: sandboxGen,
        workerGen: myWorkerGen,
        workspaceId: workspaceId
      });
    };
  }

  function isAllowedParentOrigin(origin) {
    if (!origin || origin === 'null') return false;
    var meta = document.querySelector('meta[name="ac-pine-allowed-parents"]');
    var raw = meta ? String(meta.getAttribute('content') || '') : 'https://autocuan.web.id';
    var allowed = raw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (allowed.indexOf(origin) !== -1) return true;
    var isLoopbackHost = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    if (isLoopbackHost && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
      return true;
    }
    return false;
  }

  window.addEventListener('message', async function onParentMessage(ev) {
    if (ev.source !== window.parent) return;
    if (!isAllowedParentOrigin(ev.origin)) return;
    const msg = ev.data || {};
    if (msg.type === 'CONNECT_PORT' && ev.ports && ev.ports[0]) {
      sandboxGen = Number(msg.sandboxGen) || 0;
      workspaceId = String(msg.workspaceId || 'default');
      if (port) {
        try { port.onmessage = null; port.close(); } catch (_) {}
      }
      port = ev.ports[0];
      port.onmessage = function (pev) {
        const pmsg = pev.data || {};
        if (pmsg.type === 'TERMINATE_AND_RECREATE') {
          terminateWorker();
          bootWorker();
          return;
        }
        if (pmsg.type === 'CLEAR_COMPILE_CACHE' && worker) {
          worker.postMessage({ type: 'CLEAR_COMPILE_CACHE', requestId: pmsg.requestId });
          return;
        }
        if ((pmsg.type === 'RUN' || pmsg.type === 'COMPILE_ONLY') && worker) {
          worker.postMessage(pmsg);
        }
      };

      if (msg.clearStorage) {
        try {
          await clearSandboxStorageFailClosed();
        } catch (err) {
          port.postMessage({
            type: 'STORAGE_CLEANUP_FAILED',
            sandboxGen: sandboxGen,
            workspaceId: workspaceId,
            error: err && err.message ? err.message : 'STORAGE_CLEANUP_FAILED'
          });
          return;
        }
      }
      bootWorker();
    }
  });

  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'SANDBOX_BOOTSTRAPPED' }, '*');
  }
})();
