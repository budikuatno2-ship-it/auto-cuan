(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineEditor = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var DEFAULT_TEMPLATE = [
    '//@version=5',
    'indicator("Custom Script", overlay=true)',
    'len = input.int(20, "Length", minval=1, maxval=200)',
    'plot(ta.ema(close, len), color=color.blue, title="EMA")'
  ].join('\n');

  function ensureCssLoaded() {
    var doc = root && root.document;
    if (!doc || doc.getElementById('acPineEditorCss')) return;
    var link = doc.createElement('link');
    link.id = 'acPineEditorCss';
    link.rel = 'stylesheet';
    link.href = '/css/pine-editor.css?v=20261204g1';
    doc.head.appendChild(link);
  }

  function createEditorController(opts) {
    var doc = root.document;
    var store = opts.libraryStore || root.ACPineLibraryStore;
    var getAccountId = opts.getAccountId || function () { return 'anon'; };
    var onCompile = opts.onCompile || function () { return Promise.resolve({ ok: false, error: 'NO_RUNTIME' }); };
    var onApplyChart = opts.onApplyChart || function () { return Promise.resolve({ ok: false, error: 'NO_CONTROLLER' }); };
    var onStop = opts.onStop || function () {};
    var onLibraryChanged = opts.onLibraryChanged || function () {};
    var onScriptDeleted = opts.onScriptDeleted || function () {};

    var dockEl = null;
    var textareaEl = null;
    var gutterEl = null;
    var nameInpEl = null;
    var unsavedDotEl = null;
    var statusBadgeEl = null;
    var statusMsgEl = null;
    var findBarEl = null;
    var findInpEl = null;
    var fileInpEl = null;

    var state = {
      open: false,
      collapsed: false,
      focusMode: false,
      heightPx: 270,
      scriptId: null,
      name: 'Untitled Indicator',
      savedSource: DEFAULT_TEMPLATE,
      currentSource: DEFAULT_TEMPLATE,
      revision: 1,
      dirty: false,
      status: 'Draft',
      statusKind: 'neutral',
      statusDetail: 'Siap dikompilasi',
      activeInstanceId: null
    };

    function updateGutter() {
      if (!gutterEl || !textareaEl) return;
      var lines = textareaEl.value.split('\n').length;
      var nums = [];
      for (var i = 1; i <= lines; i++) nums.push(i);
      gutterEl.textContent = nums.join('\n');
    }

    function setStatus(label, kind, detail) {
      state.status = label;
      state.statusKind = kind || 'neutral';
      state.statusDetail = String(detail || '');
      if (statusBadgeEl) {
        statusBadgeEl.textContent = label;
        statusBadgeEl.className = 'ac-pine-badge' + (kind === 'ok' ? ' is-ok' : (kind === 'err' ? ' is-err' : (kind === 'warn' ? ' is-warn' : '')));
      }
      if (statusMsgEl) statusMsgEl.textContent = state.statusDetail;
    }

    function syncDirty() {
      state.dirty = state.currentSource !== state.savedSource;
      if (unsavedDotEl) unsavedDotEl.hidden = !state.dirty;
      if (state.dirty && state.status !== 'Calculating' && state.status !== 'Compiling') {
        setStatus('Unsaved', 'warn', 'Perubahan belum disimpan');
      }
    }

    function loadScriptIntoEditor(scriptObj) {
      state.scriptId = scriptObj ? scriptObj.scriptId : null;
      state.name = scriptObj ? scriptObj.name : 'Untitled Indicator';
      state.savedSource = scriptObj ? scriptObj.source : DEFAULT_TEMPLATE;
      state.currentSource = state.savedSource;
      state.revision = scriptObj ? (scriptObj.revision || 1) : 1;
      state.dirty = false;
      if (nameInpEl) nameInpEl.value = state.name;
      if (textareaEl) {
        textareaEl.value = state.currentSource;
        updateGutter();
      }
      if (unsavedDotEl) unsavedDotEl.hidden = true;
      setStatus(scriptObj ? 'Ready' : 'Draft', 'neutral', scriptObj ? ('Rev ' + state.revision + ' dimuat') : 'Skrip baru');
    }

    function mount(hostContainer) {
      ensureCssLoaded();
      if (dockEl && hostContainer.contains(dockEl)) return dockEl;

      dockEl = doc.createElement('section');
      dockEl.id = 'acPineEditorDock';
      dockEl.className = 'ac-pine-dock';
      dockEl.setAttribute('aria-label', 'Pine Script Editor');
      dockEl.hidden = !state.open;

      var resizer = doc.createElement('div');
      resizer.className = 'ac-pine-resizer';
      resizer.title = 'Seret untuk mengubah tinggi editor';

      var toolbar = doc.createElement('div');
      toolbar.className = 'ac-pine-toolbar';

      var gLeft = doc.createElement('div');
      gLeft.className = 'ac-pine-toolbar-group';
      nameInpEl = doc.createElement('input');
      nameInpEl.type = 'text';
      nameInpEl.id = 'acPineNameInp';
      nameInpEl.className = 'ac-pine-title-input';
      nameInpEl.setAttribute('aria-label', 'Nama Indikator');
      nameInpEl.value = state.name;
      unsavedDotEl = doc.createElement('span');
      unsavedDotEl.id = 'acPineUnsavedDot';
      unsavedDotEl.className = 'ac-pine-unsaved-dot';
      unsavedDotEl.title = 'Perubahan belum disimpan';
      unsavedDotEl.hidden = true;

      function mkBtn(id, label, cls, aria) {
        var b = doc.createElement('button');
        b.type = 'button';
        b.id = id;
        b.className = cls || 'ac-btn ac-btn-ghost ac-btn-sm';
        b.textContent = label;
        if (aria) b.setAttribute('aria-label', aria);
        return b;
      }

      var btnNew = mkBtn('acPineNewBtn', 'Baru');
      var btnImport = mkBtn('acPineImportBtn', 'Impor');
      var btnSave = mkBtn('acPineSaveBtn', 'Simpan');
      var btnSaveAs = mkBtn('acPineSaveAsBtn', 'Duplikat');
      var btnExport = mkBtn('acPineExportBtn', 'Ekspor');
      var btnDelete = mkBtn('acPineDeleteBtn', 'Hapus');
      var btnFind = mkBtn('acPineFindBtn', 'Cari');

      fileInpEl = doc.createElement('input');
      fileInpEl.type = 'file';
      fileInpEl.id = 'acPineFileInp';
      fileInpEl.accept = '.pine,.txt';
      fileInpEl.hidden = true;

      gLeft.appendChild(nameInpEl);
      gLeft.appendChild(unsavedDotEl);
      gLeft.appendChild(btnNew);
      gLeft.appendChild(btnImport);
      gLeft.appendChild(btnSave);
      gLeft.appendChild(btnSaveAs);
      gLeft.appendChild(btnExport);
      gLeft.appendChild(btnDelete);
      gLeft.appendChild(btnFind);
      gLeft.appendChild(fileInpEl);

      var gRight = doc.createElement('div');
      gRight.className = 'ac-pine-toolbar-group';
      var btnCompile = mkBtn('acPineCompileBtn', 'Kompilasi');
      var btnApply = mkBtn('acPineApplyBtn', 'Tambah ke Chart', 'ac-btn ac-btn-primary ac-btn-sm');
      var btnStop = mkBtn('acPineStopBtn', 'Hentikan');
      var btnFocus = mkBtn('acPineFocusBtn', 'Fokus');
      var btnCollapse = mkBtn('acPineCollapseBtn', 'Ciutkan');
      var btnClose = mkBtn('acPineCloseBtn', 'Tutup');

      gRight.appendChild(btnCompile);
      gRight.appendChild(btnApply);
      gRight.appendChild(btnStop);
      gRight.appendChild(btnFocus);
      gRight.appendChild(btnCollapse);
      gRight.appendChild(btnClose);

      toolbar.appendChild(gLeft);
      toolbar.appendChild(gRight);

      findBarEl = doc.createElement('div');
      findBarEl.id = 'acPineFindBar';
      findBarEl.className = 'ac-pine-findbar';
      findBarEl.hidden = true;
      findInpEl = doc.createElement('input');
      findInpEl.type = 'text';
      findInpEl.id = 'acPineFindInp';
      findInpEl.placeholder = 'Cari teks di skrip...';
      findInpEl.className = 'ac-pine-title-input';
      var btnFindNext = mkBtn('acPineFindNextBtn', 'Cari Berikutnya');
      var btnFindClose = mkBtn('acPineFindCloseBtn', 'Tutup');
      findBarEl.appendChild(findInpEl);
      findBarEl.appendChild(btnFindNext);
      findBarEl.appendChild(btnFindClose);

      var wrap = doc.createElement('div');
      wrap.className = 'ac-pine-editor-wrap';
      gutterEl = doc.createElement('div');
      gutterEl.className = 'ac-pine-gutter';
      gutterEl.setAttribute('aria-hidden', 'true');
      textareaEl = doc.createElement('textarea');
      textareaEl.id = 'acPineSourceTextarea';
      textareaEl.className = 'ac-pine-textarea';
      textareaEl.setAttribute('aria-label', 'Kode Pine Script');
      textareaEl.spellcheck = false;
      textareaEl.value = state.currentSource;
      wrap.appendChild(gutterEl);
      wrap.appendChild(textareaEl);

      var statusBar = doc.createElement('div');
      statusBar.className = 'ac-pine-statusbar';
      statusBadgeEl = doc.createElement('span');
      statusBadgeEl.id = 'acPineStatusBadge';
      statusBadgeEl.className = 'ac-pine-badge';
      statusBadgeEl.textContent = state.status;
      statusMsgEl = doc.createElement('span');
      statusMsgEl.id = 'acPineStatusMsg';
      statusMsgEl.textContent = state.statusDetail;
      statusBar.appendChild(statusBadgeEl);
      statusBar.appendChild(statusMsgEl);

      dockEl.appendChild(resizer);
      dockEl.appendChild(toolbar);
      dockEl.appendChild(findBarEl);
      dockEl.appendChild(wrap);
      dockEl.appendChild(statusBar);
      hostContainer.appendChild(dockEl);
      updateGutter();

      // Resizer drag
      resizer.addEventListener('mousedown', function (ev) {
        ev.preventDefault();
        var startY = ev.clientY;
        var startH = dockEl.getBoundingClientRect().height;
        function onMove(mv) {
          var next = Math.max(160, Math.min(Math.round(root.innerHeight * 0.7), startH + (startY - mv.clientY)));
          state.heightPx = next;
          dockEl.style.height = next + 'px';
        }
        function onUp() {
          root.removeEventListener('mousemove', onMove);
          root.removeEventListener('mouseup', onUp);
        }
        root.addEventListener('mousemove', onMove);
        root.addEventListener('mouseup', onUp);
      });

      textareaEl.addEventListener('input', function () {
        state.currentSource = textareaEl.value;
        updateGutter();
        syncDirty();
      });
      textareaEl.addEventListener('scroll', function () {
        gutterEl.scrollTop = textareaEl.scrollTop;
      });
      nameInpEl.addEventListener('change', async function () {
        var newName = String(nameInpEl.value || '').trim();
        if (!newName) { nameInpEl.value = state.name; return; }
        state.name = newName;
        if (state.scriptId) {
          var res = store.renameScript(getAccountId(), state.scriptId, newName);
          if (res.ok) {
            onLibraryChanged();
            setStatus('Ready', 'ok', 'Nama diperbarui');
          }
        }
      });

      btnNew.addEventListener('click', function () {
        loadScriptIntoEditor(null);
        state.activeInstanceId = null;
        btnApply.textContent = 'Tambah ke Chart';
      });
      btnImport.addEventListener('click', function () { fileInpEl.click(); });
      fileInpEl.addEventListener('change', async function () {
        var f = fileInpEl.files && fileInpEl.files[0];
        fileInpEl.value = '';
        if (!f) return;
        if (f.size > store.MAX_SOURCE_BYTES) {
          setStatus('Resource rejection', 'err', 'File melebihi batas 256 KiB');
          return;
        }
        var text = await f.text();
        var res = await store.importSource(getAccountId(), f.name, text);
        if (!res.ok) {
          setStatus('Compile error', 'err', res.error);
          return;
        }
        loadScriptIntoEditor(res.script);
        onLibraryChanged();
        setStatus('Ready', 'ok', 'Berhasil diimpor: ' + res.script.name);
      });

      btnSave.addEventListener('click', async function () {
        var acct = getAccountId();
        var nm = String(nameInpEl.value || state.name).trim() || 'Untitled Indicator';
        var res = state.scriptId
          ? await store.saveScript(acct, state.scriptId, state.currentSource, nm)
          : await store.createScript(acct, nm, state.currentSource);
        if (!res.ok) {
          setStatus('Resource rejection', 'err', res.error);
          return;
        }
        loadScriptIntoEditor(res.script);
        onLibraryChanged();
        setStatus('Ready', 'ok', 'Tersimpan (Rev ' + res.script.revision + ')');
      });

      btnSaveAs.addEventListener('click', async function () {
        var acct = getAccountId();
        var nm = (String(nameInpEl.value || state.name).trim() || 'Indicator') + ' (Copy)';
        var res = await store.createScript(acct, nm, state.currentSource);
        if (!res.ok) { setStatus('Resource rejection', 'err', res.error); return; }
        loadScriptIntoEditor(res.script);
        onLibraryChanged();
        setStatus('Ready', 'ok', 'Duplikat tersimpan');
      });

      btnExport.addEventListener('click', async function () {
        if (!state.scriptId) {
          setStatus('Unsaved', 'warn', 'Simpan skrip sebelum ekspor');
          return;
        }
        var ex = store.exportScript(getAccountId(), state.scriptId);
        if (!ex.ok) { setStatus('Runtime error', 'err', ex.error); return; }
        var blob = new Blob([ex.source], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = doc.createElement('a');
        a.href = url;
        a.download = ex.filename;
        doc.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        setStatus('Ready', 'ok', 'Diekspor: ' + ex.filename);
      });

      btnDelete.addEventListener('click', function () {
        if (!state.scriptId) { loadScriptIntoEditor(null); return; }
        var delId = state.scriptId;
        var res = store.deleteScript(getAccountId(), delId);
        if (res.ok) {
          onScriptDeleted(delId);
          loadScriptIntoEditor(null);
          onLibraryChanged();
          setStatus('Draft', 'neutral', 'Skrip dihapus dari library lokal');
        }
      });

      btnFind.addEventListener('click', function () {
        findBarEl.hidden = !findBarEl.hidden;
        if (!findBarEl.hidden) findInpEl.focus();
      });
      btnFindClose.addEventListener('click', function () { findBarEl.hidden = true; });
      btnFindNext.addEventListener('click', function () {
        var q = findInpEl.value;
        if (!q || !textareaEl) return;
        var pos = textareaEl.value.indexOf(q, textareaEl.selectionEnd || 0);
        if (pos === -1) pos = textareaEl.value.indexOf(q, 0);
        if (pos !== -1) {
          textareaEl.focus();
          textareaEl.setSelectionRange(pos, pos + q.length);
        }
      });

      btnCompile.addEventListener('click', async function () {
        setStatus('Compiling', 'warn', 'Mengompilasi skrip di Worker terisolasi...');
        var cRes = await onCompile({ code: state.currentSource, scriptId: state.scriptId });
        if (!cRes || !cRes.ok) {
          var stLabel = (cRes && cRes.stage === 'DISABLED_FAIL_CLOSED') ? 'Security unavailable' : 'Compile error';
          setStatus(stLabel, 'err', (cRes && cRes.error) || 'Kompilasi gagal');
          return;
        }
        setStatus('Ready', 'ok', 'Kompilasi berhasil (' + (cRes.compileMs || 0) + ' ms)');
      });

      btnApply.addEventListener('click', async function () {
        setStatus('Calculating', 'warn', 'Menjalankan indikator pada chart...');
        var aRes = await onApplyChart({
          scriptId: state.scriptId,
          instanceId: state.activeInstanceId,
          name: String(nameInpEl.value || state.name).trim() || 'Custom Pine',
          code: state.currentSource,
          revision: state.revision
        });
        if (!aRes || !aRes.ok) {
          var errSt = aRes && aRes.cancelled ? 'Cancelled' : (aRes && aRes.stage === 'NO_CANDLES' ? 'Missing data' : (aRes && aRes.stage === 'DISABLED_FAIL_CLOSED' ? 'Security unavailable' : 'Runtime error'));
          setStatus(errSt, 'err', (aRes && aRes.error) || (aRes && aRes.stage) || 'Eksekusi gagal');
          return;
        }
        state.activeInstanceId = aRes.instanceId;
        btnApply.textContent = 'Perbarui di Chart';
        setStatus('Active', 'ok', (aRes.hit ? 'Dipulihkan dari cache' : 'Aktif') + ' (' + (aRes.totalOrchestratedMs || 0) + ' ms)');
      });

      btnStop.addEventListener('click', function () {
        onStop(state.activeInstanceId || '__editor_compile__');
        setStatus('Cancelled', 'warn', 'Eksekusi dihentikan');
      });

      btnFocus.addEventListener('click', function () {
        state.focusMode = !state.focusMode;
        dockEl.classList.toggle('is-focus', state.focusMode);
        btnFocus.textContent = state.focusMode ? 'Normal' : 'Fokus';
      });
      btnCollapse.addEventListener('click', function () {
        state.collapsed = !state.collapsed;
        dockEl.classList.toggle('is-collapsed', state.collapsed);
        btnCollapse.textContent = state.collapsed ? 'Buka' : 'Ciutkan';
      });
      btnClose.addEventListener('click', function () {
        state.open = false;
        state.focusMode = false;
        dockEl.classList.remove('is-focus');
        dockEl.hidden = true;
      });

      return dockEl;
    }

    function open(hostContainer, scriptObj, activeInstanceId) {
      mount(hostContainer);
      state.open = true;
      state.collapsed = false;
      dockEl.classList.remove('is-collapsed');
      dockEl.hidden = false;
      if (scriptObj) loadScriptIntoEditor(scriptObj);
      if (activeInstanceId) state.activeInstanceId = activeInstanceId;
      var applyBtn = dockEl.querySelector('#acPineApplyBtn');
      if (applyBtn) applyBtn.textContent = state.activeInstanceId ? 'Perbarui di Chart' : 'Tambah ke Chart';
    }

    function close() {
      state.open = false;
      state.focusMode = false;
      if (dockEl) {
        dockEl.classList.remove('is-focus');
        dockEl.hidden = true;
      }
    }

    return Object.freeze({
      mount: mount,
      open: open,
      close: close,
      loadScriptIntoEditor: loadScriptIntoEditor,
      getState: function () { return Object.assign({}, state); }
    });
  }

  return Object.freeze({ createEditorController: createEditorController });
});
