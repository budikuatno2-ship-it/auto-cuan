(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ACPineEditor = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var DEFAULT_TEMPLATE = [
    '//@version=5',
    'indicator("My Custom Indicator", overlay=true)',
    'len = input.int(20, "EMA Length", minval=2, maxval=200)',
    'emaVal = ta.ema(close, len)',
    'plot(emaVal, title="EMA", color=color.blue, linewidth=2)'
  ].join('\n');

  var KW_RE = /\b(indicator|strategy|library|import|export|if|else|for|while|switch|var|varip|true|false|na|and|or|not|return|break|continue)\b/;
  var TOK_RE = /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:indicator|strategy|library|import|export|if|else|for|while|switch|var|varip|true|false|na|and|or|not|return|break|continue)\b|\b(?:ta|input|math|color|str|array|line|box|label|table|syminfo|timeframe|barstate)\.[a-zA-Z_]\w*|\b(?:plot|plotshape|plotchar|plotarrow|plotbar|plotcandle|hline|fill|bgcolor|barcolor)\b|\b\d+(?:\.\d+)?\b)/g;

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlightLine(line) {
    if (!line) return '';
    var out = '';
    var last = 0;
    TOK_RE.lastIndex = 0;
    var m;
    while ((m = TOK_RE.exec(line)) !== null) {
      if (m.index > last) out += escapeHtml(line.slice(last, m.index));
      var tok = m[0];
      var cls = 'ac-pine-tok-num';
      if (tok.startsWith('//')) cls = 'ac-pine-tok-com';
      else if (tok.startsWith('"') || tok.startsWith("'")) cls = 'ac-pine-tok-str';
      else if (KW_RE.test(tok) && tok.indexOf('.') === -1) cls = 'ac-pine-tok-kw';
      else if (tok.indexOf('.') !== -1 || /^(plot|hline|fill|bgcolor|barcolor)/.test(tok)) cls = 'ac-pine-tok-ns';
      out += '<span class="' + cls + '">' + escapeHtml(tok) + '</span>';
      last = TOK_RE.lastIndex;
    }
    if (last < line.length) out += escapeHtml(line.slice(last));
    return out;
  }

  function ensureCssLoaded() {
    var doc = root && root.document;
    if (!doc || doc.getElementById('acPineEditorCss')) return;
    var link = doc.createElement('link');
    link.id = 'acPineEditorCss';
    link.rel = 'stylesheet';
    link.href = '/css/pine-editor.css';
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
    var onOpenChange = opts.onOpenChange || function () {};
    var onWidthChange = opts.onWidthChange || function () {};

    var dockEl = null;
    var textareaEl = null;
    var highlightEl = null;
    var gutterEl = null;
    var nameInpEl = null;
    var unsavedDotEl = null;
    var statusBadgeEl = null;
    var statusMsgEl = null;
    var findBarEl = null;
    var findInpEl = null;
    var confirmBarEl = null;
    var confirmMsgEl = null;
    var morePopEl = null;
    var fileInpEl = null;
    var prevFocusEl = null;

    var lastGutterCount = 0;
    var rafToken = 0;
    var pendingConfirmAction = null;

    var state = {
      open: false,
      collapsed: false,
      focusMode: false,
      widthPx: Math.min(420, Math.max(320, Math.floor(((root && root.innerWidth) || 1280) * 0.42))),
      heightPx: 240,
      sessionEpoch: 0,
      opSeq: 0,
      activeOpToken: 0,
      inFlightInstanceId: null,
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

    function updateGutterAndHighlight() {
      if (!textareaEl) return;
      var val = textareaEl.value;
      var lineH = 18;
      var viewH = textareaEl.clientHeight || 220;
      var firstVis = Math.max(0, Math.floor(textareaEl.scrollTop / lineH) - 8);
      var visCount = Math.ceil(viewH / lineH) + 20;
      var lastVis = firstVis + visCount;

      var count = 1;
      var pos = -1;
      var visLines = [];
      var curLineStart = 0;
      while ((pos = val.indexOf('\n', curLineStart)) !== -1) {
        var lineIdx = count - 1;
        if (lineIdx >= firstVis && lineIdx < lastVis) {
          visLines.push(val.slice(curLineStart, pos));
        }
        count++;
        curLineStart = pos + 1;
      }
      if (count - 1 >= firstVis && count - 1 < lastVis) {
        visLines.push(val.slice(curLineStart));
      }

      if (gutterEl && count !== lastGutterCount) {
        var nums = new Array(count);
        for (var i = 0; i < count; i++) nums[i] = i + 1;
        gutterEl.textContent = nums.join('\n');
        lastGutterCount = count;
      }
      if (gutterEl) gutterEl.scrollTop = textareaEl.scrollTop;

      if (highlightEl) {
        var codeStageEl = highlightEl.parentElement;
        try {
          var htmlParts = new Array(visLines.length);
          for (var li = 0; li < visLines.length; li++) {
            htmlParts[li] = highlightLine(visLines[li]);
          }
          highlightEl.innerHTML = htmlParts.join('\n');
          var offsetY = (firstVis * lineH) - textareaEl.scrollTop;
          var offsetX = -textareaEl.scrollLeft;
          highlightEl.style.transform = 'translate3d(' + offsetX + 'px, ' + offsetY + 'px, 0)';
          if (codeStageEl) codeStageEl.classList.remove('is-plain-fallback');
        } catch (_hlErr) {
          if (codeStageEl) codeStageEl.classList.add('is-plain-fallback');
        }
      }
    }

    function scheduleRender() {
      if (rafToken) return;
      rafToken = root.requestAnimationFrame(function () {
        rafToken = 0;
        updateGutterAndHighlight();
      });
    }

    function syncDirty() {
      state.dirty = state.currentSource !== state.savedSource;
      if (unsavedDotEl) unsavedDotEl.hidden = !state.dirty;
      if (state.dirty && state.status !== 'Calculating' && state.status !== 'Compiling') {
        setStatus('Unsaved', 'warn', 'Perubahan belum disimpan');
      }
    }

    function updateApplyLabel() {
      if (!dockEl) return;
      var applyBtn = dockEl.querySelector('#acPineApplyBtn');
      if (applyBtn) applyBtn.textContent = state.activeInstanceId ? 'Perbarui di Chart' : 'Tambah ke Chart';
    }

    function loadScriptIntoEditor(scriptObj, activeInstanceId) {
      state.scriptId = scriptObj ? scriptObj.scriptId : null;
      state.activeInstanceId = activeInstanceId || null;
      state.name = scriptObj ? scriptObj.name : 'Untitled Indicator';
      state.savedSource = scriptObj ? scriptObj.source : DEFAULT_TEMPLATE;
      state.currentSource = state.savedSource;
      state.revision = scriptObj ? (scriptObj.revision || 1) : 1;
      state.dirty = false;
      if (nameInpEl) nameInpEl.value = state.name;
      if (textareaEl) {
        textareaEl.value = state.currentSource;
        textareaEl.scrollTop = 0;
        textareaEl.scrollLeft = 0;
        updateGutterAndHighlight();
      }
      if (unsavedDotEl) unsavedDotEl.hidden = true;
      updateApplyLabel();
      setStatus(scriptObj ? 'Ready' : 'Draft', 'neutral', scriptObj ? ('Rev ' + state.revision + ' dimuat') : 'Skrip baru');
    }

    function askConfirm(message, onProceed, optsConfirm) {
      if (!confirmBarEl || !confirmMsgEl) { onProceed(); return; }
      pendingConfirmAction = { onProceed: onProceed, showSave: Boolean(optsConfirm && optsConfirm.showSave) };
      confirmMsgEl.textContent = message;
      var saveBtn = confirmBarEl.querySelector('#acPineConfirmSaveBtn');
      if (saveBtn) saveBtn.hidden = !pendingConfirmAction.showSave;
      confirmBarEl.hidden = false;
    }

    function guardDirty(actionLabel, onProceed) {
      if (!state.dirty) { onProceed(); return; }
      askConfirm('Ada perubahan belum disimpan sebelum ' + actionLabel + '.', onProceed, { showSave: true });
    }

    async function doSave() {
      var acct = getAccountId();
      var name = String((nameInpEl && nameInpEl.value) || state.name).trim() || 'Untitled Indicator';
      var epoch = state.sessionEpoch;
      var res;
      if (state.scriptId) {
        res = await store.saveScript(acct, state.scriptId, state.currentSource, name);
      } else {
        res = await store.createScript(acct, name, state.currentSource);
      }
      if (epoch !== state.sessionEpoch) return { ok: false, staleSession: true };
      if (!res.ok) {
        setStatus('Resource rejection', 'err', res.error);
        return res;
      }
      loadScriptIntoEditor(res.script, state.activeInstanceId);
      onLibraryChanged();
      setStatus('Saved', 'ok', 'Tersimpan (Rev ' + res.script.revision + ')');
      return res;
    }

    function closeMoreMenu() {
      if (morePopEl) {
        morePopEl.hidden = true;
        var moreBtn = dockEl && dockEl.querySelector('#acPineMoreBtn');
        if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false');
      }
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
      resizer.setAttribute('role', 'separator');
      resizer.setAttribute('aria-orientation', 'vertical');
      resizer.setAttribute('aria-label', 'Ubah lebar editor Pine');
      resizer.tabIndex = 0;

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

      var btnSave = mkBtn('acPineSaveBtn', 'Simpan');
      var btnCompile = mkBtn('acPineCompileBtn', 'Kompilasi');
      var btnApply = mkBtn('acPineApplyBtn', 'Tambah ke Chart', 'ac-btn ac-btn-primary ac-btn-sm');
      var btnStop = mkBtn('acPineStopBtn', 'Hentikan');
      var btnClose = mkBtn('acPineCloseBtn', 'Tutup');

      var moreWrap = doc.createElement('div');
      moreWrap.className = 'ac-pine-more-wrap';
      var btnMore = mkBtn('acPineMoreBtn', 'Lainnya', 'ac-btn ac-btn-ghost ac-btn-sm', 'Menu aksi sekunder editor');
      btnMore.setAttribute('aria-expanded', 'false');
      btnMore.setAttribute('aria-haspopup', 'true');

      morePopEl = doc.createElement('div');
      morePopEl.id = 'acPineMorePop';
      morePopEl.className = 'ac-pine-more-pop';
      morePopEl.hidden = true;

      var btnNew = mkBtn('acPineNewBtn', 'Baru');
      var btnImport = mkBtn('acPineImportBtn', 'Impor');
      var btnSaveAs = mkBtn('acPineSaveAsBtn', 'Duplikat');
      var btnExport = mkBtn('acPineExportBtn', 'Ekspor');
      var btnDelete = mkBtn('acPineDeleteBtn', 'Hapus');
      var btnFind = mkBtn('acPineFindBtn', 'Cari');
      var btnFocus = mkBtn('acPineFocusBtn', 'Fokus');
      var btnCollapse = mkBtn('acPineCollapseBtn', 'Ciutkan');

      morePopEl.append(btnNew, btnImport, btnSaveAs, btnExport, btnFind, btnFocus, btnCollapse, btnDelete);
      moreWrap.append(btnMore, morePopEl);

      fileInpEl = doc.createElement('input');
      fileInpEl.type = 'file';
      fileInpEl.id = 'acPineFileInp';
      fileInpEl.accept = '.pine,.txt';
      fileInpEl.hidden = true;

      gLeft.append(nameInpEl, unsavedDotEl, moreWrap, fileInpEl);

      var gRight = doc.createElement('div');
      gRight.className = 'ac-pine-toolbar-group';
      gRight.append(btnSave, btnCompile, btnApply, btnStop, btnClose);

      toolbar.append(gLeft, gRight);

      confirmBarEl = doc.createElement('div');
      confirmBarEl.id = 'acPineConfirmBar';
      confirmBarEl.className = 'ac-pine-confirm-bar';
      confirmBarEl.hidden = true;
      confirmMsgEl = doc.createElement('span');
      var btnConfirmSave = mkBtn('acPineConfirmSaveBtn', 'Simpan & Lanjut', 'ac-btn ac-btn-primary ac-btn-sm');
      var btnConfirmProceed = mkBtn('acPineConfirmProceedBtn', 'Lanjut Tanpa Simpan');
      var btnConfirmCancel = mkBtn('acPineConfirmCancelBtn', 'Batal');
      confirmBarEl.append(confirmMsgEl, btnConfirmSave, btnConfirmProceed, btnConfirmCancel);

      findBarEl = doc.createElement('div');
      findBarEl.id = 'acPineFindBar';
      findBarEl.className = 'ac-pine-findbar';
      findBarEl.hidden = true;
      findInpEl = doc.createElement('input');
      findInpEl.type = 'search';
      findInpEl.id = 'acPineFindInp';
      findInpEl.className = 'ac-input';
      findInpEl.placeholder = 'Cari teks dalam skrip...';
      findInpEl.style.maxWidth = '240px';
      var btnFindNext = mkBtn('acPineFindNextBtn', 'Cari Berikutnya');
      var btnFindClose = mkBtn('acPineFindCloseBtn', 'Tutup');
      findBarEl.append(findInpEl, btnFindNext, btnFindClose);

      var wrap = doc.createElement('div');
      wrap.className = 'ac-pine-editor-wrap';
      gutterEl = doc.createElement('div');
      gutterEl.className = 'ac-pine-gutter';
      gutterEl.setAttribute('aria-hidden', 'true');

      var codeStage = doc.createElement('div');
      codeStage.className = 'ac-pine-code-stage';
      highlightEl = doc.createElement('pre');
      highlightEl.className = 'ac-pine-highlight';
      highlightEl.setAttribute('aria-hidden', 'true');
      textareaEl = doc.createElement('textarea');
      textareaEl.id = 'acPineSourceTextarea';
      textareaEl.className = 'ac-pine-textarea';
      textareaEl.spellcheck = false;
      textareaEl.setAttribute('aria-label', 'Kode Pine Script');
      textareaEl.value = state.currentSource;
      codeStage.append(highlightEl, textareaEl);
      wrap.append(gutterEl, codeStage);

      var statusBar = doc.createElement('div');
      statusBar.className = 'ac-pine-statusbar';
      statusBadgeEl = doc.createElement('span');
      statusBadgeEl.id = 'acPineStatusBadge';
      statusBadgeEl.className = 'ac-pine-badge';
      statusBadgeEl.textContent = state.status;
      statusMsgEl = doc.createElement('span');
      statusMsgEl.id = 'acPineStatusMsg';
      statusMsgEl.textContent = state.statusDetail;
      statusBar.append(statusBadgeEl, statusMsgEl);

      var mainCol = doc.createElement('div');
      mainCol.className = 'ac-pine-main';
      mainCol.append(toolbar, confirmBarEl, findBarEl, wrap, statusBar);
      dockEl.append(resizer, mainCol);
      hostContainer.innerHTML = '';
      hostContainer.appendChild(dockEl);
      lastGutterCount = 0;
      updateGutterAndHighlight();

      var dragging = false;
      var dragStartX = 0;
      var dragStartW = state.widthPx;
      function clampWidth(w) {
        var vw = (root && root.innerWidth) || 1280;
        var maxW = Math.max(340, Math.min(720, Math.floor(vw * 0.6)));
        return Math.max(300, Math.min(maxW, Math.round(w)));
      }
      resizer.addEventListener('pointerdown', function (e) {
        dragging = true;
        dragStartX = e.clientX;
        dragStartW = state.widthPx;
        try { resizer.setPointerCapture(e.pointerId); } catch (_) {}
      });
      resizer.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var nextW = clampWidth(dragStartW + (dragStartX - e.clientX));
        state.widthPx = nextW;
        onWidthChange(nextW);
      });
      resizer.addEventListener('pointerup', function () { dragging = false; });
      resizer.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          state.widthPx = clampWidth(state.widthPx + (e.key === 'ArrowLeft' ? 24 : -24));
          onWidthChange(state.widthPx);
        }
      });

      btnMore.addEventListener('click', function () {
        var nextHidden = !morePopEl.hidden;
        morePopEl.hidden = nextHidden;
        btnMore.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
      });

      textareaEl.addEventListener('input', function () {
        state.currentSource = textareaEl.value;
        if (gutterEl) gutterEl.scrollTop = textareaEl.scrollTop;
        updateGutterAndHighlight();
        syncDirty();
      });
      textareaEl.addEventListener('paste', function (ev) {
        var pasted = '';
        try {
          pasted = (ev.clipboardData && ev.clipboardData.getData('text/plain')) || '';
        } catch (_) {}
        var wasFullReplace = (textareaEl.selectionStart === 0 && textareaEl.selectionEnd === textareaEl.value.length) || textareaEl.value.trim().length <= DEFAULT_TEMPLATE.length;
        var isLargePaste = pasted.length >= 2000 || (pasted.split('\n').length >= 40);
        setTimeout(function () {
          if (!textareaEl) return;
          state.currentSource = textareaEl.value;
          if (isLargePaste && wasFullReplace) {
            textareaEl.scrollTop = 0;
            textareaEl.scrollLeft = 0;
            try { textareaEl.setSelectionRange(0, 0); } catch (_) {}
          }
          updateGutterAndHighlight();
          syncDirty();
        }, 0);
      });
      textareaEl.addEventListener('scroll', function () {
        if (gutterEl) gutterEl.scrollTop = textareaEl.scrollTop;
        if (highlightEl) {
          var lineH = 18;
          var firstVis = Math.max(0, Math.floor(textareaEl.scrollTop / lineH) - 8);
          highlightEl.style.transform = 'translate3d(' + (-textareaEl.scrollLeft) + 'px, ' + ((firstVis * lineH) - textareaEl.scrollTop) + 'px, 0)';
        }
        scheduleRender();
      });
      textareaEl.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          doSave();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          findBarEl.hidden = false;
          findInpEl.focus();
        } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          btnApply.click();
        }
      });

      dockEl.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          if (!morePopEl.hidden) { closeMoreMenu(); btnMore.focus(); return; }
          if (!findBarEl.hidden) { findBarEl.hidden = true; textareaEl.focus(); return; }
          if (!confirmBarEl.hidden) { confirmBarEl.hidden = true; pendingConfirmAction = null; return; }
          if (state.focusMode) {
            state.focusMode = false;
            dockEl.classList.remove('is-focus');
            btnFocus.textContent = 'Fokus';
            return;
          }
          close();
        }
      });

      nameInpEl.addEventListener('input', function () {
        state.name = nameInpEl.value;
      });

      btnConfirmSave.addEventListener('click', async function () {
        var act = pendingConfirmAction;
        confirmBarEl.hidden = true;
        pendingConfirmAction = null;
        var sr = await doSave();
        if (sr && sr.ok && act && act.onProceed) act.onProceed();
      });
      btnConfirmProceed.addEventListener('click', function () {
        var act = pendingConfirmAction;
        confirmBarEl.hidden = true;
        pendingConfirmAction = null;
        if (act && act.onProceed) act.onProceed();
      });
      btnConfirmCancel.addEventListener('click', function () {
        confirmBarEl.hidden = true;
        pendingConfirmAction = null;
      });

      btnNew.addEventListener('click', function () {
        closeMoreMenu();
        guardDirty('membuat skrip baru', function () {
          loadScriptIntoEditor(null, null);
        });
      });

      btnImport.addEventListener('click', function () {
        closeMoreMenu();
        guardDirty('mengimpor skrip', function () {
          if (fileInpEl) fileInpEl.click();
        });
      });
      fileInpEl.addEventListener('change', async function () {
        var f = fileInpEl.files && fileInpEl.files[0];
        fileInpEl.value = '';
        if (!f) return;
        var epoch = state.sessionEpoch;
        if (!/\.(pine|txt)$/i.test(f.name)) {
          setStatus('Resource rejection', 'err', 'UNSUPPORTED_FILE_EXTENSION');
          return;
        }
        if (f.size > store.MAX_SOURCE_BYTES) {
          setStatus('Resource rejection', 'err', 'File melebihi batas 256 KiB');
          return;
        }
        var text = await f.text();
        if (epoch !== state.sessionEpoch) return;
        var res = await store.importSource(getAccountId(), f.name, text);
        if (epoch !== state.sessionEpoch) return;
        if (!res.ok) {
          setStatus('Resource rejection', 'err', res.error);
          return;
        }
        loadScriptIntoEditor(res.script, null);
        onLibraryChanged();
        setStatus('Ready', 'ok', 'Diimpor: ' + res.script.name);
      });

      btnSave.addEventListener('click', function () { doSave(); });

      btnSaveAs.addEventListener('click', async function () {
        closeMoreMenu();
        var acct = getAccountId();
        var epoch = state.sessionEpoch;
        var nm = (String(nameInpEl.value || state.name).trim() || 'Indicator') + ' (Copy)';
        var res = await store.createScript(acct, nm, state.currentSource);
        if (epoch !== state.sessionEpoch) return;
        if (!res.ok) { setStatus('Resource rejection', 'err', res.error); return; }
        loadScriptIntoEditor(res.script, null);
        onLibraryChanged();
        setStatus('Saved', 'ok', 'Duplikat tersimpan');
      });

      btnExport.addEventListener('click', function () {
        closeMoreMenu();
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
        setStatus('Saved', 'ok', 'Diekspor: ' + ex.filename);
      });

      btnDelete.addEventListener('click', function () {
        closeMoreMenu();
        if (!state.scriptId) { loadScriptIntoEditor(null, null); return; }
        var delId = state.scriptId;
        var delName = state.name;
        askConfirm('Hapus skrip "' + delName + '" dari library?', async function () {
          var epoch = state.sessionEpoch;
          var res = await store.deleteScript(getAccountId(), delId);
          if (epoch !== state.sessionEpoch) return;
          if (res.ok) {
            onScriptDeleted(delId);
            loadScriptIntoEditor(null, null);
            onLibraryChanged();
            setStatus('Draft', 'neutral', 'Skrip dihapus dari library lokal');
          } else {
            setStatus('Runtime error', 'err', res.error);
          }
        }, { showSave: false });
      });

      btnFind.addEventListener('click', function () {
        closeMoreMenu();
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
        var epoch = state.sessionEpoch;
        var opTok = ++state.opSeq;
        state.activeOpToken = opTok;
        state.inFlightInstanceId = '__editor_compile__';
        setStatus('Compiling', 'warn', 'Mengompilasi skrip di Worker terisolasi...');
        var cRes = await onCompile({ code: state.currentSource, scriptId: state.scriptId, revision: state.revision });
        if (epoch !== state.sessionEpoch || opTok !== state.activeOpToken) return;
        state.inFlightInstanceId = null;
        if (!cRes || !cRes.ok) {
          var stLabel = (cRes && cRes.stage === 'DISABLED_FAIL_CLOSED') ? 'Security unavailable'
            : ((cRes && cRes.cancelled) ? 'Cancelled' : 'Compile error');
          setStatus(stLabel, cRes && cRes.cancelled ? 'warn' : 'err', (cRes && cRes.error) || 'Kompilasi gagal');
          return;
        }
        setStatus('Compiled', 'ok', 'Kompilasi berhasil (' + (cRes.compileMs || 0) + ' ms)');
      });

      btnApply.addEventListener('click', async function () {
        var epoch = state.sessionEpoch;
        var opTok = ++state.opSeq;
        state.activeOpToken = opTok;
        var targetId = state.activeInstanceId || ('pine_' + (state.scriptId || 'unsaved') + '_' + opTok);
        state.inFlightInstanceId = targetId;
        setStatus('Calculating', 'warn', 'Menjalankan indikator pada chart...');
        var aRes = await onApplyChart({
          scriptId: state.scriptId,
          instanceId: targetId,
          isUpdate: Boolean(state.activeInstanceId),
          name: String(nameInpEl.value || state.name).trim() || 'Custom Pine',
          code: state.currentSource,
          revision: state.revision
        });
        if (epoch !== state.sessionEpoch || opTok !== state.activeOpToken) return;
        state.inFlightInstanceId = null;
        if (!aRes || !aRes.ok) {
          var errSt = aRes && aRes.cancelled ? 'Cancelled'
            : (aRes && aRes.stage === 'NO_CANDLES' ? 'Missing data'
              : (aRes && aRes.stage === 'DISABLED_FAIL_CLOSED' ? 'Security unavailable'
                : (aRes && aRes.staleOrCancelled ? 'Stale output' : 'Runtime error')));
          setStatus(errSt, aRes && aRes.cancelled ? 'warn' : 'err', (aRes && aRes.error) || (aRes && aRes.stage) || 'Eksekusi gagal');
          return;
        }
        state.activeInstanceId = aRes.instanceId || targetId;
        updateApplyLabel();
        setStatus('Active', 'ok', (aRes.hit ? 'Dipulihkan dari cache' : 'Aktif') + ' (' + (aRes.totalOrchestratedMs || 0) + ' ms)');
      });

      btnStop.addEventListener('click', function () {
        var cancelTarget = state.inFlightInstanceId || state.activeInstanceId || '__editor_compile__';
        state.activeOpToken = ++state.opSeq;
        state.inFlightInstanceId = null;
        onStop(cancelTarget);
        setStatus('Cancelled', 'warn', 'Eksekusi dihentikan');
      });

      btnFocus.addEventListener('click', function () {
        closeMoreMenu();
        state.focusMode = !state.focusMode;
        dockEl.classList.toggle('is-focus', state.focusMode);
        btnFocus.textContent = state.focusMode ? 'Normal' : 'Fokus';
        onOpenChange(state.open, state.collapsed, state.focusMode);
        if (textareaEl) textareaEl.focus();
      });

      btnCollapse.addEventListener('click', function () {
        closeMoreMenu();
        state.collapsed = !state.collapsed;
        dockEl.classList.toggle('is-collapsed', state.collapsed);
        btnCollapse.textContent = state.collapsed ? 'Buka' : 'Ciutkan';
        onOpenChange(state.open, state.collapsed, state.focusMode);
        btnMore.focus();
      });

      btnClose.addEventListener('click', function () { close(); });

      return dockEl;
    }

    function open(hostContainer, scriptObj, activeInstanceId) {
      prevFocusEl = doc.activeElement;
      mount(hostContainer);
      state.open = true;
      state.collapsed = false;
      dockEl.classList.remove('is-collapsed');
      dockEl.hidden = false;
      if (scriptObj) loadScriptIntoEditor(scriptObj, activeInstanceId || null);
      else updateApplyLabel();
      scheduleRender();
      onOpenChange(true, false, state.focusMode);
    }

    function close() {
      state.open = false;
      state.focusMode = false;
      closeMoreMenu();
      if (dockEl) {
        dockEl.classList.remove('is-focus');
        dockEl.hidden = true;
      }
      onOpenChange(false, state.collapsed, false);
      if (prevFocusEl && typeof prevFocusEl.focus === 'function' && doc.contains(prevFocusEl)) {
        try { prevFocusEl.focus(); } catch (_) {}
      }
    }

    function resetSession() {
      state.sessionEpoch++;
      state.activeOpToken = ++state.opSeq;
      if (state.inFlightInstanceId) {
        try { onStop(state.inFlightInstanceId); } catch (_) {}
      }
      state.inFlightInstanceId = null;
      state.scriptId = null;
      state.activeInstanceId = null;
      state.name = 'Untitled Indicator';
      state.savedSource = DEFAULT_TEMPLATE;
      state.currentSource = DEFAULT_TEMPLATE;
      state.revision = 1;
      state.dirty = false;
      if (nameInpEl) nameInpEl.value = state.name;
      if (textareaEl) {
        textareaEl.value = DEFAULT_TEMPLATE;
        updateGutterAndHighlight();
      }
      if (unsavedDotEl) unsavedDotEl.hidden = true;
      if (confirmBarEl) confirmBarEl.hidden = true;
      if (findBarEl) findBarEl.hidden = true;
      pendingConfirmAction = null;
      updateApplyLabel();
      setStatus('Draft', 'neutral', 'Siap dikompilasi');
      close();
    }

    return Object.freeze({
      mount: mount,
      open: open,
      close: close,
      resetSession: resetSession,
      loadScriptIntoEditor: loadScriptIntoEditor,
      getState: function () { return Object.assign({}, state); }
    });
  }

  return Object.freeze({ createEditorController: createEditorController });
});
