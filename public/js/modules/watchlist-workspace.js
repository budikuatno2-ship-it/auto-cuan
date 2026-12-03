/* Auto Cuan Watchlist Personal Workspace (Multiple Lists, 963 Issuers Search, 5s Undo, Honest EOD Prices). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nfDec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtRp(v) {
    return v == null || !Number.isFinite(Number(v)) ? 'DATA_UNAVAILABLE' : ('Rp ' + nfInt.format(Math.round(Number(v))));
  }

  const ui = {
    activeListId: null,
    sortBy: 'ticker',
    filterQuery: '',
    searchQuery: '',
    undoPayload: null,
    undoTimer: null,
    bannerMsg: null
  };

  async function render(container, appState, navigate, setTicker) {
    container.innerHTML =
      '<div class="ac-editorial-head"><div><h1>Watchlist Personal</h1><p class="ac-editorial-sub">Daftar pantau saham BEI terisolasi per akun dengan harga penutupan EOD terkini.</p></div></div>' +
      '<section class="ac-panel" data-testid="watchlist-loading"><p style="color:var(--ac-ink-2);">Memuat daftar pantau pribadi Anda...</p></section>';

    let res;
    try {
      const sig = typeof window !== 'undefined' ? window.__AC_ROUTE_SIGNAL : undefined;
      res = await fetch('/api/workspace/watchlist', sig ? { signal: sig } : undefined);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      throw err;
    }
    if (res.status === 403) {
      container.innerHTML =
        '<div class="ac-editorial-head"><div><h1>Watchlist Personal</h1><p class="ac-editorial-sub">Fitur khusus paket PRO, VIP, dan Admin.</p></div></div>' +
        '<section class="ac-panel" data-testid="watchlist-free-gate">' +
          '<h2>Akses Watchlist Personal Terkunci</h2>' +
          '<p style="color:var(--ac-ink-2);">Akun FREE dapat melihat pratinjau pasar di Dashboard, sedangkan penyimpanan multi-daftar pantau pribadi tersedia pada paket PRO dan VIP.</p>' +
          '<div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">' +
            '<button type="button" class="ac-btn ac-btn-primary" id="wlUpgradeBtn">Lihat Paket Langganan VIP</button>' +
            '<button type="button" class="ac-btn ac-btn-ghost" id="wlBackDashBtn">Kembali ke Dashboard</button>' +
          '</div>' +
        '</section>';
      container.querySelector('#wlUpgradeBtn')?.addEventListener('click', () => navigate('langganan'));
      container.querySelector('#wlBackDashBtn')?.addEventListener('click', () => navigate('dashboard'));
      return;
    }

    if (!res.ok) {
      container.innerHTML =
        '<div class="ac-editorial-head"><div><h1>Watchlist Personal</h1></div></div>' +
        '<section class="ac-panel" data-testid="watchlist-error">' +
          '<h2>Gagal Memuat Watchlist</h2>' +
          '<p style="color:var(--ac-ink-2);">Status server: ' + res.status + '. Coba muat ulang daftar pantau Anda.</p>' +
          '<button type="button" class="ac-btn ac-btn-primary" id="wlRetryBtn">Muat Ulang</button>' +
        '</section>';
      container.querySelector('#wlRetryBtn')?.addEventListener('click', () => render(container, appState, navigate, setTicker));
      return;
    }

    const data = await res.json();
    const lists = Array.isArray(data.lists) ? data.lists : [];
    if (!ui.activeListId || !lists.some((l) => l.id === ui.activeListId)) {
      ui.activeListId = data.activeListId || (lists[0] && lists[0].id) || null;
    }
    const currentList = lists.find((l) => l.id === ui.activeListId) || lists[0] || { id: '', name: 'Watchlist Utama', items: [] };

    let items = [...(currentList.items || [])];
    if (ui.filterQuery.trim()) {
      const fq = ui.filterQuery.trim().toLowerCase();
      items = items.filter((it) => it.ticker.toLowerCase().includes(fq) || (it.name || '').toLowerCase().includes(fq) || (it.notes || '').toLowerCase().includes(fq));
    }
    if (ui.sortBy === 'change_desc') items.sort((a, b) => (Number(b.changePct) || -999) - (Number(a.changePct) || -999));
    else if (ui.sortBy === 'price_desc') items.sort((a, b) => (Number(b.lastPrice) || 0) - (Number(a.lastPrice) || 0));
    else items.sort((a, b) => String(a.ticker).localeCompare(String(b.ticker)));

    const isMob = window.innerWidth < 768;

    container.innerHTML =
      '<div data-testid="module-watchlist">' +
        '<div class="ac-editorial-head">' +
          '<div><h1>Watchlist Personal</h1><p class="ac-editorial-sub">Kelola multi-daftar saham BEI, harga target pantau, dan catatan setup harian.</p></div>' +
          '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' +
            '<span class="ac-pill ac-pill-info" data-testid="wl-owner-badge">Pemilik: ' + esc(appState.user?.username || data.userId) + '</span>' +
            '<span class="ac-pill ac-pill-neutral" data-testid="wl-count-badge">' + (currentList.items || []).length + ' Emiten</span>' +
          '</div>' +
        '</div>' +

        (ui.bannerMsg ? '<div class="ac-banner-warn" style="margin-bottom:12px;" data-testid="wl-banner">' + esc(ui.bannerMsg) + '</div>' : '') +

        (ui.undoPayload
          ? '<div class="ac-panel" style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; gap:10px; border-color:var(--ac-gold);" data-testid="wl-undo-bar">' +
              '<span>Emiten <strong>' + esc(ui.undoPayload.ticker) + '</strong> dihapus dari ' + esc(currentList.name) + '.</span>' +
              '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="wlUndoBtn">Batalkan Hapus (5 dtk)</button>' +
            '</div>'
          : '') +

        '<section class="ac-panel" style="margin-bottom:14px;">' +
          '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px;">' +
            '<div class="ac-tabs-row" role="tablist" style="margin-bottom:0;" aria-label="Pilih Daftar Watchlist">' +
              lists.map((l) => '<button type="button" class="ac-tab-btn" role="tab" data-wl-list="' + esc(l.id) + '" aria-selected="' + (l.id === currentList.id) + '">' + esc(l.name) + ' (' + (l.items || []).length + ')</button>').join('') +
            '</div>' +
            '<form id="wlNewListForm" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">' +
              '<label for="wlNewListName" class="sr-only">Nama daftar baru</label>' +
              '<input class="ac-input" id="wlNewListName" type="text" placeholder="Nama daftar baru..." style="width:185px; min-height:40px;" required>' +
              '<button type="submit" class="ac-btn ac-btn-ghost ac-btn-sm">Buat Daftar</button>' +
            '</form>' +
          '</div>' +

          '<form id="wlAddItemForm" style="display:grid; grid-template-columns:' + (isMob ? '1fr' : 'minmax(140px,1.2fr) minmax(120px,0.8fr) minmax(180px,1.6fr) auto') + '; gap:10px; align-items:end;">' +
            '<div class="ac-field"><label for="wlAddTicker">Cari / Kode Saham BEI</label><input class="ac-input" id="wlAddTicker" type="text" placeholder="Ketik BBCA, TLKM, BBRI..." value="' + esc(ui.searchQuery) + '" required></div>' +
            '<div class="ac-field"><label for="wlAddTarget">Target Pantau (Rp)</label><input class="ac-input ac-num" id="wlAddTarget" type="number" min="1" step="1" placeholder="Opsional (Rp)"></div>' +
            '<div class="ac-field"><label for="wlAddNotes">Catatan Setup / Alasan</label><input class="ac-input" id="wlAddNotes" type="text" maxlength="200" placeholder="Area pantau volume / support..."></div>' +
            '<button type="submit" class="ac-btn ac-btn-primary" id="wlAddSubmitBtn" style="min-height:44px;">Simpan ke Watchlist</button>' +
          '</form>' +
          '<div id="wlUniverseHints" style="margin-top:8px; display:flex; gap:6px; flex-wrap:wrap;"></div>' +
        '</section>' +

        '<section class="ac-panel">' +
          '<div class="ac-panel-head">' +
            '<h2>Daftar Emiten: ' + esc(currentList.name) + '</h2>' +
            '<div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">' +
              '<label for="wlFilterInput" class="sr-only">Saring daftar emiten</label>' +
              '<input class="ac-input" id="wlFilterInput" type="search" placeholder="Saring kode atau catatan..." value="' + esc(ui.filterQuery) + '" style="width:200px;">' +
              '<select class="ac-select" id="wlSortSel" aria-label="Urutkan Watchlist" style="width:auto; min-width:170px;">' +
                '<option value="ticker"' + (ui.sortBy === 'ticker' ? ' selected' : '') + '>Urut: Kode A-Z</option>' +
                '<option value="change_desc"' + (ui.sortBy === 'change_desc' ? ' selected' : '') + '>Urut: Perubahan %</option>' +
                '<option value="price_desc"' + (ui.sortBy === 'price_desc' ? ' selected' : '') + '>Urut: Harga Tertinggi</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          (items.length
            ? (isMob
                ? '<div style="display:flex; flex-direction:column; gap:10px;" data-testid="watchlist-mobile-cards">' +
                    items.map((it) => {
                      const chg = it.changePct != null ? Number(it.changePct) : null;
                      return '<article class="ac-mob-card" style="display:block;">' +
                        '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                          '<div><strong>' + esc(it.ticker) + '</strong><div style="font-size:0.75rem; color:var(--ac-ink-3);">' + esc(it.name || it.ticker) + '</div></div>' +
                          '<div style="text-align:right;"><strong class="ac-num">' + (it.lastPrice != null ? fmtRp(it.lastPrice) : 'DATA_UNAVAILABLE') + '</strong>' +
                            '<div class="ac-num ' + (chg == null ? '' : (chg >= 0 ? 'ac-pos' : 'ac-neg')) + '" style="font-size:0.78rem;">' + (chg != null ? ((chg >= 0 ? '+' : '') + nfDec.format(chg) + '%') : '-') + '</div></div>' +
                        '</div>' +
                        '<div style="margin:6px 0; font-size:0.8rem; color:var(--ac-ink-2);">Target: ' + (it.targetPrice != null ? fmtRp(it.targetPrice) : '-') + ' · ' + esc(it.notes || 'Tanpa catatan') + '</div>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-wl-chart="' + esc(it.ticker) + '">Chart</button>' +
                          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-wl-bandar="' + esc(it.ticker) + '">Bandar</button>' +
                          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" style="color:var(--ac-down);" data-wl-del="' + esc(it.ticker) + '">Hapus</button>' +
                        '</div>' +
                      '</article>';
                    }).join('') +
                  '</div>'
                : '<div class="ac-table-wrap" tabindex="0" role="region" aria-label="Tabel Watchlist Pribadi"><table class="ac-data-grid is-compact" data-testid="watchlist-table"><thead><tr><th class="ac-sticky-col">Emiten</th><th class="ac-num">Harga EOD</th><th class="ac-num">Perubahan</th><th class="ac-num">Target Pantau</th><th>Catatan</th><th>Aksi</th></tr></thead><tbody>' +
                    items.map((it) => {
                      const chg = it.changePct != null ? Number(it.changePct) : null;
                      return '<tr>' +
                        '<td class="ac-sticky-col"><strong>' + esc(it.ticker) + '</strong><div style="font-size:0.74rem; color:var(--ac-ink-3);">' + esc(it.name || it.ticker) + ' · ' + esc(it.sector || '-') + '</div></td>' +
                        '<td class="ac-num">' + (it.lastPrice != null ? ('<strong>' + fmtRp(it.lastPrice) + '</strong><div style="font-size:0.7rem;color:var(--ac-ink-3);">' + esc(it.priceDate || 'EOD') + '</div>') : '<span class="ac-pill ac-pill-warn">DATA_UNAVAILABLE</span>') + '</td>' +
                        '<td class="ac-num ' + (chg == null ? '' : (chg >= 0 ? 'ac-pos' : 'ac-neg')) + '">' + (chg != null ? ((chg >= 0 ? '+' : '') + nfDec.format(chg) + '%') : '-') + '</td>' +
                        '<td class="ac-num">' + (it.targetPrice != null ? fmtRp(it.targetPrice) : '-') + '</td>' +
                        '<td style="max-width:240px; color:var(--ac-ink-2); font-size:0.82rem;">' + esc(it.notes || '-') + '</td>' +
                        '<td><div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-wl-chart="' + esc(it.ticker) + '">Chart</button>' +
                          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-wl-bandar="' + esc(it.ticker) + '">Bandar</button>' +
                          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" style="color:var(--ac-down);" data-wl-del="' + esc(it.ticker) + '">Hapus</button>' +
                        '</div></td>' +
                      '</tr>';
                    }).join('') +
                    '</tbody></table></div>')
            : '<div style="padding:18px; border:1px dashed var(--ac-border-strong); border-radius:var(--r-sm);" data-testid="watchlist-empty">' +
                '<strong>Daftar Pantau Ini Masih Kosong</strong>' +
                '<p style="margin:6px 0 0; color:var(--ac-ink-2);">Gunakan kolom pencarian kode saham BEI di atas (contoh: BBCA, TLKM, BBRI, BMRI) untuk menambahkan emiten pertama Anda.</p>' +
              '</div>') +
        '</section>' +
      '</div>';

    container.querySelectorAll('[data-wl-list]').forEach((b) => {
      b.addEventListener('click', () => { ui.activeListId = b.getAttribute('data-wl-list'); ui.bannerMsg = null; render(container, appState, navigate, setTicker); });
    });

    container.querySelector('#wlNewListForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (container.querySelector('#wlNewListName')?.value || '').trim();
      if (!name) return;
      const r = await fetch('/api/workspace/watchlist/lists', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
      const resData = await r.json().catch(() => ({}));
      if (r.ok) {
        ui.activeListId = resData.list?.id || ui.activeListId;
        ui.bannerMsg = 'Daftar pantau "' + name + '" dibuat.';
      } else {
        ui.bannerMsg = resData.message || resData.error || 'Gagal membuat daftar.';
      }
      render(container, appState, navigate, setTicker);
    });

    const tkInput = container.querySelector('#wlAddTicker');
    const hintsHost = container.querySelector('#wlUniverseHints');
    tkInput?.addEventListener('input', async () => {
      const q = tkInput.value.trim();
      ui.searchQuery = q;
      if (q.length < 1 || !hintsHost) { if (hintsHost) hintsHost.innerHTML = ''; return; }
      const r = await fetch('/api/chart/universe?q=' + encodeURIComponent(q) + '&limit=6').catch(() => null);
      if (!r || !r.ok) return;
      const uData = await r.json();
      const rows = Array.isArray(uData.items) ? uData.items : (uData.rows || []);
      hintsHost.innerHTML = rows.slice(0, 6).map((x) =>
        '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-wl-pick="' + esc(x.ticker) + '">' + esc(x.ticker) + ' · ' + esc((x.name || '').slice(0, 20)) + '</button>'
      ).join('');
      hintsHost.querySelectorAll('[data-wl-pick]').forEach((btn) => {
        btn.addEventListener('click', () => { tkInput.value = btn.getAttribute('data-wl-pick'); ui.searchQuery = tkInput.value; hintsHost.innerHTML = ''; });
      });
    });

    container.querySelector('#wlAddItemForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ticker = (container.querySelector('#wlAddTicker')?.value || '').trim().toUpperCase();
      const targetVal = container.querySelector('#wlAddTarget')?.value;
      const notes = (container.querySelector('#wlAddNotes')?.value || '').trim();
      if (!ticker) return;
      const r = await fetch('/api/workspace/watchlist/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: currentList.id, ticker, targetPrice: targetVal ? Number(targetVal) : null, notes })
      });
      const out = await r.json().catch(() => ({}));
      ui.bannerMsg = r.ok ? ('Emiten ' + ticker + ' disimpan ke ' + currentList.name + '.') : (out.message || out.error || 'Gagal menyimpan emiten.');
      ui.searchQuery = '';
      render(container, appState, navigate, setTicker);
    });

    container.querySelectorAll('[data-wl-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tk = b.getAttribute('data-wl-del');
        const oldItem = (currentList.items || []).find((x) => x.ticker === tk);
        const r = await fetch('/api/workspace/watchlist/items/' + encodeURIComponent(currentList.id) + '/' + encodeURIComponent(tk), { method: 'DELETE' });
        if (r.ok && oldItem) {
          ui.undoPayload = { listId: currentList.id, ticker: oldItem.ticker, targetPrice: oldItem.targetPrice, notes: oldItem.notes };
          clearTimeout(ui.undoTimer);
          ui.undoTimer = setTimeout(() => { ui.undoPayload = null; }, 5000);
        }
        render(container, appState, navigate, setTicker);
      });
    });

    container.querySelector('#wlUndoBtn')?.addEventListener('click', async () => {
      if (!ui.undoPayload) return;
      const p = ui.undoPayload;
      ui.undoPayload = null;
      clearTimeout(ui.undoTimer);
      await fetch('/api/workspace/watchlist/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
      ui.bannerMsg = 'Penghapusan ' + p.ticker + ' dibatalkan.';
      render(container, appState, navigate, setTicker);
    });

    container.querySelector('#wlFilterInput')?.addEventListener('input', (e) => {
      ui.filterQuery = e.target.value;
      render(container, appState, navigate, setTicker);
    });
    container.querySelector('#wlSortSel')?.addEventListener('change', (e) => {
      ui.sortBy = e.target.value;
      render(container, appState, navigate, setTicker);
    });
    container.querySelectorAll('[data-wl-chart]').forEach((b) => {
      b.addEventListener('click', () => { setTicker(b.getAttribute('data-wl-chart')); navigate('analisis-saham'); });
    });
    container.querySelectorAll('[data-wl-bandar]').forEach((b) => {
      b.addEventListener('click', () => { setTicker(b.getAttribute('data-wl-bandar')); navigate('bandarmologi'); });
    });
  }

  root.ACWatchlistWorkspace = { render };
})(window);
