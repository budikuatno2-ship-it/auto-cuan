/* Auto Cuan Pusat Akun Module (CP1: 6 Interactive Tabs, Real Profile, Email Update, Session Revoke, Telegram & BYOK Separation). */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

  const ui = {
    accBanner: null,
    accError: null,
    noteTab: 'aktif',
    noteStrategy: 'ALL',
    noteStatusFilter: 'ALL',
    noteSearch: '',
    noteLayout: 'cards_2col',
    selectedNoteId: null,
    drawerMode: null,
    drawerNote: null,
    drawerForm: null,
    noteBanner: null,
    noteError: null,
    selectedPlan: 'PREMIUM_3_MONTHS',
    voucherCode: '',
    simOutcome: 'pending',
    paymentTermsAccepted: true,
    quoteResult: null,
    quotePlanCode: null,
    quoteVoucherCode: null,
    quoteError: null,
    subBanner: null,
    subError: null,
    accCache: null,
    accCacheUser: null
  };

  const RISK_PROFILE_LABELS = {
    CONSERVATIVE: 'Konservatif (Risiko Rendah)',
    MEDIUM: 'Moderat (Seimbang)',
    AGGRESSIVE: 'Agresif (Risiko Tinggi)'
  };

  async function renderPusatAkun(container, appState, navigate, opts) {
    const cacheUserKey = appState.user?.username || appState.role || 'anon';
    const forceRefresh = Boolean(opts && opts.forceRefresh);
    let d = (!forceRefresh && ui.accCache && ui.accCacheUser === cacheUserKey) ? ui.accCache : null;
    if (!d) {
      container.innerHTML =
        '<div class="ac-editorial-head"><div><h1>Pusat Akun</h1><p class="ac-editorial-sub">Memuat identitas, status verifikasi, BYOK pribadi, dan sesi akun...</p></div></div>';
      const res = await fetch('/api/workspace/account');
      if (!res.ok) {
        container.innerHTML = '<section class="ac-panel"><h1>Pusat Akun</h1><p>Gagal memuat (' + res.status + ').</p></section>';
        return;
      }
      d = await res.json();
      ui.accCache = d;
      ui.accCacheUser = cacheUserKey;
    }
    if (d.preferences && d.preferences.defaultTimeframe) {
      appState.defaultTimeframe = d.preferences.defaultTimeframe;
      try { localStorage.setItem('ac_default_tf', d.preferences.defaultTimeframe); } catch (_) {}
    }
    const tabs = [
      { id: 'profile', label: 'Profil & Email' },
      { id: 'security', label: 'Keamanan & Sesi' },
      { id: 'telegram', label: 'Telegram' },
      { id: 'byok', label: 'BYOK AI Pribadi' },
      { id: 'prefs', label: 'Preferensi' },
      { id: 'terms', label: 'Syarat & Ketentuan' }
    ];
    const activeTab = tabs.some((t) => t.id === appState.accountTab) ? appState.accountTab : 'profile';
    const prof = d.profile || {};
    const prefs = d.preferences || {};
    const byok = d.userByokSummary || {};
    const sub = d.subscription || {};

    let bodyHtml = '';
    if (activeTab === 'profile') {
      bodyHtml =
        '<div class="ac-split-55-45">' +
          '<section class="ac-panel"><h2>Informasi Profil Akun</h2>' +
            '<div style="display:grid; gap:10px;">' +
              '<div>Username: <strong>' + esc(prof.username || appState.user?.username || '-') + '</strong></div>' +
              '<div>Email Terdaftar: <strong data-testid="acc-email-display">' + esc(prof.email || 'Belum ditautkan') + '</strong></div>' +
              '<div>Status Persetujuan: <span class="ac-pill ac-pill-ok">' + esc(prof.approvalStatus || 'approved') + '</span></div>' +
              '<div>' +
                ((appState.isAdmin || String(prof.role || '').toUpperCase() === 'ADMIN')
                  ? 'Peran Akun: <span class="ac-pill ac-pill-brand">ADMIN</span> · Paket Aktif: <strong>' + esc(sub.activePlanCode && sub.activePlanCode !== 'FREE' ? sub.activePlanCode : 'Akses Penuh Admin') + '</strong>'
                  : 'Tingkat Paket: <span class="ac-pill ac-pill-brand">' + esc(sub.tier || prof.role || 'MEMBER') + '</span> · Paket Aktif: <strong>' + esc(sub.activePlanCode || 'FREE') + '</strong>') +
              '</div>' +
              '<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px;">' +
                '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="accGoLanggananBtn">Kelola Langganan VIP</button>' +
                '<a class="ac-btn ac-btn-ghost ac-btn-sm" href="/reset-password">Ubah / Reset Kata Sandi</a>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<section class="ac-panel"><h2>Perbarui Alamat Email Pemulihan</h2>' +
            '<form id="accEmailForm" style="display:grid; gap:10px;">' +
              '<div class="ac-field"><label for="accEmailInp">Email Aktif</label><input class="ac-input" id="accEmailInp" type="email" value="' + esc(prof.email || '') + '" placeholder="nama@domain.com" required></div>' +
              '<button type="submit" class="ac-btn ac-btn-primary ac-btn-sm">Simpan Alamat Email</button>' +
            '</form>' +
          '</section>' +
        '</div>';
    } else if (activeTab === 'security') {
      bodyHtml =
        '<section class="ac-panel"><h2>Keamanan &amp; Sesi Aktif</h2>' +
          '<div class="ac-data-grid-wrap" style="margin-bottom:12px;"><table class="ac-data-grid is-compact"><thead><tr><th>ID Sesi</th><th>Perangkat</th><th>Aktif Terakhir</th><th>Status</th></tr></thead><tbody>' +
            (d.sessions || []).map((s) => '<tr><td style="font-family:var(--ac-font-mono);">' + esc(s.sidPreview) + '</td><td>' + esc(s.device) + '</td><td>' + esc(s.lastActiveAt) + '</td><td><span class="ac-pill ac-pill-ok">' + (s.current ? 'Sesi Ini' : 'Aktif') + '</span></td></tr>').join('') +
          '</tbody></table></div>' +
          '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="accRevokeOthersBtn">Cabut Sesi Perangkat Lain</button>' +
            '<a class="ac-btn ac-btn-ghost ac-btn-sm" href="/reset-password">Ganti Kata Sandi</a>' +
          '</div>' +
        '</section>';
    } else if (activeTab === 'telegram') {
      bodyHtml =
        '<section class="ac-panel"><h2>Tautan Notifikasi Telegram</h2>' +
          '<p>Status Tautan: <span class="ac-pill ' + (prof.telegramLinked ? 'ac-pill-ok' : 'ac-pill-warn') + '">' + (prof.telegramLinked ? ('Terverifikasi (' + esc(prof.telegramUserId || 'Aktif') + ')') : 'Belum Terhubung') + '</span></p>' +
          '<p style="color:var(--ac-ink-2); font-size:0.86rem;">Verifikasi bot Telegram digunakan untuk persetujuan akun dan peringatan harga watchlist pribadi Anda.</p>' +
          '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
            '<a class="ac-btn ac-btn-primary ac-btn-sm" href="https://t.me/AutoCuanVerificationBot" target="_blank" rel="noopener noreferrer">Buka @AutoCuanVerificationBot</a>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="accTgTestBtn">Kirim Tes Notifikasi Pribadi</button>' +
          '</div>' +
        '</section>';
    } else if (activeTab === 'byok') {
      bodyHtml =
        '<section class="ac-panel" data-testid="account-byok-card">' +
          '<div class="ac-panel-head"><h2>Kunci AI Pribadi (BYOK Saham)</h2><span class="ac-pill ac-pill-info">Terpisah dari AI Support Si Mata</span></div>' +
          '<p>Status Kunci BYOK Pribadi Anda: <strong>' + (byok.hasKey ? esc(byok.maskedKey) + ' (' + esc(byok.provider) + ')' : 'Belum dikonfigurasi') + '</strong></p>' +
          '<p style="color:var(--ac-ink-2); font-size:0.86rem;">Kunci BYOK pribadi terenkripsi AES-256-GCM dan hanya digunakan oleh Anda pada panel Analisis AI Chart Workstation, terpisah total dari layanan dukungan Admin CS.</p>' +
          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="accOpenChartAiBtn">Kelola BYOK di Analisis Saham</button>' +
        '</section>';
    } else if (activeTab === 'prefs') {
      const curTf = prefs.defaultTimeframe || '1D';
      const curRisk = prefs.riskProfile || 'MEDIUM';
      bodyHtml =
        '<div class="ac-split-55-45">' +
          '<section class="ac-panel"><h2>Preferensi Workspace</h2>' +
            '<form id="accPrefsForm" style="display:grid; gap:12px;">' +
              '<div class="ac-field"><label for="prefTf">Timeframe Bawaan Chart</label><select class="ac-select" id="prefTf">' +
                ['1D', '1W', '15m', '1H'].map((tf) => '<option value="' + tf + '"' + (curTf === tf ? ' selected' : '') + '>' + tf + '</option>').join('') +
              '</select></div>' +
              '<div class="ac-field"><label for="prefRisk">Profil Disiplin Risiko</label><select class="ac-select" id="prefRisk">' +
                ['CONSERVATIVE', 'MEDIUM', 'AGGRESSIVE'].map((rk) => '<option value="' + rk + '"' + (curRisk === rk ? ' selected' : '') + '>' + esc(RISK_PROFILE_LABELS[rk] || rk) + '</option>').join('') +
              '</select></div>' +
              '<div><button type="submit" class="ac-btn ac-btn-primary" id="accSavePrefBtn">Simpan Preferensi</button></div>' +
            '</form>' +
          '</section>' +
          '<section class="ac-panel"><h2>Penerapan Preferensi Aktif</h2>' +
            '<dl style="display:grid; gap:10px; margin:0; font-size:0.86rem;">' +
              '<div><dt style="color:var(--ac-ink-3); font-size:0.75rem;">Timeframe Awal Analisis Saham</dt><dd style="margin:2px 0 0; font-weight:700;">' + esc(curTf) + ' <span style="font-weight:400; color:var(--ac-ink-2);">(otomatis diterapkan saat membuka Chart Workstation tanpa parameter TF khusus)</span></dd></div>' +
              '<div><dt style="color:var(--ac-ink-3); font-size:0.75rem;">Profil Disiplin Risiko</dt><dd style="margin:2px 0 0; font-weight:700;">' + esc(RISK_PROFILE_LABELS[curRisk] || curRisk) + '</dd></div>' +
            '</dl>' +
          '</section>' +
        '</div>';
    } else {
      bodyHtml =
        '<section class="ac-panel"><h2>Syarat, Ketentuan &amp; Batasan Edukasi</h2>' +
          '<p style="color:var(--ac-ink-2);">Versi Ketentuan Resmi: <strong>' + esc(prof.terms?.version || '2026-08-16-v1') + '</strong></p>' +
          '<p style="color:var(--ac-ink-2);">Seluruh informasi Auto Cuan adalah alat bantu riset pasar dan manajemen risiko pribadi. Auto Cuan tidak pernah menjamin imbal hasil atau mengeksekusi transaksi otomatis ke rekening efek sekuritas Anda.</p>' +
          '<a class="ac-btn ac-btn-ghost ac-btn-sm" href="/ketentuan">Baca Dokumen Ketentuan Lengkap</a>' +
        '</section>';
    }

    container.innerHTML =
      '<div data-testid="module-pusat-akun">' +
        '<div class="ac-editorial-head"><div><h1>Pusat Akun</h1><p class="ac-editorial-sub">Kelola profil, sesi aktif, integrasi Telegram, pemisahan BYOK pribadi, dan preferensi kerja.</p></div>' +
          '<span class="ac-pill ac-pill-info">' + esc(d.storageMode === 'supabase' ? 'Cloud Supabase' : 'Mode Dev Lokal') + '</span>' +
        '</div>' +
        (ui.accBanner ? '<div class="ac-banner-warn" style="margin-bottom:12px;" data-testid="acc-banner">' + esc(ui.accBanner) + '</div>' : '') +
        (ui.accError ? '<div class="ac-banner-warn" style="margin-bottom:12px; border-color:var(--ac-down); color:var(--ac-down);" data-testid="acc-error">' + esc(ui.accError) + '</div>' : '') +
        '<div class="ac-tabs-row" role="tablist">' +
          tabs.map((t) => '<button type="button" class="ac-tab-btn" role="tab" data-acc-tab="' + t.id + '" aria-selected="' + (activeTab === t.id) + '">' + esc(t.label) + '</button>').join('') +
        '</div>' +
        bodyHtml +
      '</div>';

    container.querySelectorAll('[data-acc-tab]').forEach((b) => {
      b.addEventListener('click', () => { appState.accountTab = b.getAttribute('data-acc-tab'); ui.accBanner = null; ui.accError = null; renderPusatAkun(container, appState, navigate); });
    });
    container.querySelector('#accGoLanggananBtn')?.addEventListener('click', () => navigate('langganan'));
    container.querySelector('#accOpenChartAiBtn')?.addEventListener('click', () => navigate('analisis-saham'));

    container.querySelector('#accEmailForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      ui.accBanner = null;
      ui.accError = null;
      const email = container.querySelector('#accEmailInp')?.value || '';
      const r = await fetch('/api/workspace/account/email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const out = await r.json().catch(() => ({}));
      if (r.ok) ui.accBanner = 'Alamat email pemulihan berhasil diperbarui.';
      else ui.accError = out.message || out.error || 'Gagal memperbarui email.';
      renderPusatAkun(container, appState, navigate, { forceRefresh: r.ok });
    });

    container.querySelector('#accRevokeOthersBtn')?.addEventListener('click', async () => {
      ui.accBanner = null;
      ui.accError = null;
      const r = await fetch('/api/workspace/account/sessions/revoke-others', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const out = await r.json().catch(() => ({}));
      if (r.ok) ui.accBanner = out.message || 'Sesi perangkat lain ditandai untuk dicabut.';
      else ui.accError = out.error || 'Gagal mencabut sesi.';
      renderPusatAkun(container, appState, navigate, { forceRefresh: r.ok });
    });

    container.querySelector('#accTgTestBtn')?.addEventListener('click', async () => {
      ui.accBanner = null;
      ui.accError = null;
      const r = await fetch('/api/reset-password?action=user-telegram-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'user-telegram-test' })
      });
      const out = await r.json().catch(() => ({}));
      if (r.ok) ui.accBanner = out.message || 'Permintaan uji notifikasi Telegram diproses.';
      else ui.accError = out.error || out.message || 'Tautan Telegram belum aktif atau belum terhubung.';
      renderPusatAkun(container, appState, navigate);
    });

    container.querySelector('#accPrefsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      ui.accBanner = null;
      ui.accError = null;
      const nextTf = container.querySelector('#prefTf')?.value;
      const nextRisk = container.querySelector('#prefRisk')?.value;
      const r = await fetch('/api/workspace/account/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultTimeframe: nextTf,
          riskProfile: nextRisk
        })
      });
      if (r.ok) {
        ui.accBanner = 'Preferensi akun tersimpan.';
        appState.defaultTimeframe = nextTf;
        try { localStorage.setItem('ac_default_tf', nextTf); } catch (_) {}
      } else {
        ui.accError = 'Gagal menyimpan preferensi.';
      }
      renderPusatAkun(container, appState, navigate, { forceRefresh: r.ok });
    });
  }

  function noteStatusClass(status) {
    if (status === 'Aktif') return 'ac-pill-info';
    if (status === 'Di area pantau' || status === 'Kena target') return 'ac-pill-ok';
    if (status === 'Kena batas risiko') return 'ac-pill-bad';
    return 'ac-pill-neutral';
  }

  function computeRangeBarGeometry(n) {
    const sl = Number(n.risk_limit);
    const lo = Number(n.zone_lo);
    const hi = Number(n.zone_hi);
    const tp1 = Number(n.tp1);
    const tp2 = n.tp2 != null ? Number(n.tp2) : tp1;
    const minP = Math.min(sl, lo) * 0.99;
    const maxP = Math.max(tp1, tp2) * 1.01;
    const span = Math.max(1, maxP - minP);
    const pct = (v) => Math.max(0, Math.min(100, ((Number(v) - minP) / span) * 100));
    return {
      slPct: pct(sl),
      zoneLeftPct: pct(lo),
      zoneWidthPct: Math.max(2, pct(hi) - pct(lo)),
      tp1Pct: pct(tp1),
      nowPct: n.current_price != null && Number.isFinite(Number(n.current_price)) ? pct(n.current_price) : null
    };
  }

  function renderNoteDetailCard(n, canEdit, compact) {
    const g = computeRangeBarGeometry(n);
    const edits = Array.isArray(n.edits) ? n.edits : [];
    const expStr = n.expires_at ? String(n.expires_at).slice(0, 16).replace('T', ' ') + ' WIB' : '-';
    return (
      '<article class="an-card" data-note-id="' + esc(n.id) + '" style="display:flex;flex-direction:column;gap:8px;padding:14px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-md);background:var(--ac-surface);">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">' +
          '<div>' +
            '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' +
              '<a href="#chart" data-ca-chart="' + esc(n.ticker) + '" data-ca-note-id="' + esc(n.id) + '" style="font-size:1.05rem;font-weight:800;">' + esc(n.ticker) + '</a>' +
              '<span class="ac-pill ac-pill-neutral">' + esc(n.strategy) + '</span>' +
              '<span class="ac-pill ' + noteStatusClass(n.status) + '">' + esc(n.status) + '</span>' +
              (n.is_fca ? '<span class="ac-pill ac-pill-neutral">FCA</span>' : '') +
            '</div>' +
            '<div style="font-size:0.86rem;font-weight:600;margin-top:2px;">' + esc(n.title || '') + '</div>' +
          '</div>' +
          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ca-viewchart="' + esc(n.ticker) + '" data-ca-note-id="' + esc(n.id) + '">Lihat di chart</button>' +
        '</div>' +

        '<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;font-size:0.78rem;padding:8px;background:var(--ac-bg);border-radius:var(--r-sm);">' +
          '<div><span style="color:var(--ac-ink-3);display:block;">Area Pantau</span><strong class="ac-num">' + nfInt.format(n.zone_lo || 0) + '–' + nfInt.format(n.zone_hi || 0) + '</strong></div>' +
          '<div><span style="color:var(--ac-ink-3);display:block;">Batas Risiko</span><strong class="ac-num ac-neg">' + nfInt.format(n.risk_limit || 0) + '</strong></div>' +
          '<div><span style="color:var(--ac-ink-3);display:block;">Target TP1 / TP2</span><strong class="ac-num ac-pos">' + nfInt.format(n.tp1 || 0) + (n.tp2 ? ' / ' + nfInt.format(n.tp2) : '') + '</strong></div>' +
          '<div><span style="color:var(--ac-ink-3);display:block;">R:R / Harga EOD</span><strong class="ac-num">' + (n.rr_ratio ? '1:' + Number(n.rr_ratio).toFixed(2) : '-') + ' · ' + (n.current_price != null ? nfInt.format(n.current_price) : '-') + '</strong></div>' +
        '</div>' +

        '<div class="rb" aria-label="Posisi harga terhadap batas risiko dan target">' +
          '<div class="trk"></div>' +
          '<div class="zone" style="left:' + g.zoneLeftPct.toFixed(1) + '%;width:' + g.zoneWidthPct.toFixed(1) + '%;"></div>' +
          '<div class="tk-sl" style="left:' + g.slPct.toFixed(1) + '%;" title="Batas Risiko"></div>' +
          '<div class="tk-tp" style="left:' + g.tp1Pct.toFixed(1) + '%;" title="Target TP1"></div>' +
          (g.nowPct != null ? '<div class="now" style="left:' + g.nowPct.toFixed(1) + '%;" title="Harga Terakhir"></div>' : '') +
        '</div>' +

        '<div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--ac-ink-3);">' +
          '<span>Berlaku: ' + Number(n.valid_days || 0) + ' hari (s.d. ' + esc(expStr) + ')</span>' +
          (n.result_pct != null ? '<span class="' + (Number(n.result_pct) >= 0 ? 'ac-pos' : 'ac-neg') + '"><strong>Hasil: ' + (Number(n.result_pct) >= 0 ? '+' : '') + Number(n.result_pct).toFixed(2) + '%</strong></span>' : '') +
        '</div>' +

        '<p style="margin:0;font-size:0.83rem;"><strong>Alasan:</strong> ' + esc(n.reason || '-') + '</p>' +
        '<div style="font-size:0.8rem;color:var(--ac-ink-2);"><strong>Invalidasi:</strong> ' + esc(n.invalidation_condition || 'Penutupan di bawah batas risiko.') + '</div>' +
        (n.notes && !compact ? '<div style="font-size:0.78rem;color:var(--ac-ink-3);">Catatan: ' + esc(n.notes) + '</div>' : '') +
        (n.closed_reason ? '<div style="font-size:0.78rem;color:var(--ac-ink-2);"><strong>Penutupan:</strong> ' + esc(n.closed_reason) + '</div>' : '') +

        (edits.length
          ? '<details class="an-log"><summary style="cursor:pointer;font-size:0.78rem;color:var(--ac-brand);">Histori Perubahan Append-Only (' + edits.length + ')</summary><div class="an-logb" style="margin-top:6px;display:flex;flex-direction:column;gap:4px;">' +
              edits.map((ed) =>
                '<div style="font-size:0.75rem;"><strong>' + esc(String(ed.at || '').slice(0, 16).replace('T', ' ')) + ' WIB · ' + esc(ed.by || 'Admin') + '</strong>: ' +
                esc(ed.reason || '') + ' (' + esc((ed.changed_fields || []).join(', ')) + ')</div>'
              ).join('') +
            '</div></details>'
          : '') +

        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--ac-border-hairline);">' +
          '<span style="font-size:0.74rem;color:var(--ac-ink-3);">Oleh ' + esc(n.author || 'Admin Operasional') + '</span>' +
          (canEdit
            ? '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ca-edit="' + esc(n.id) + '">Edit</button>' +
                (n.status === 'Draft' ? '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" data-ca-publish="' + esc(n.id) + '">Terbitkan</button>' : '') +
                (['Aktif', 'Di area pantau'].includes(n.status)
                  ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ca-close="' + esc(n.id) + '">Tutup Awal</button>' +
                    '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ca-expire="' + esc(n.id) + '">Kedaluwarsa</button>'
                  : '') +
                '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" style="color:var(--ac-down);" data-ca-del="' + esc(n.id) + '">Hapus</button>' +
              '</div>'
            : '') +
        '</div>' +
      '</article>'
    );
  }

  function renderCaDrawerHtml(d) {
    if (!d.canEdit || !ui.drawerMode) return '';
    const n = ui.drawerForm || ui.drawerNote || {};
    const isCreate = ui.drawerMode === 'create';
    const isClose = ui.drawerMode === 'close';
    const heading = isCreate ? 'Tambah Catatan Admin Baru' : (isClose ? 'Tutup Catatan Lebih Awal' : ('Edit Catatan ' + esc(n.ticker || '')));

    return (
      '<div class="ac-ca-drawer-backdrop" id="caDrawerOverlay" role="dialog" aria-modal="true" aria-labelledby="caDrawerTitle">' +
        '<div class="ac-ca-drawer">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid var(--ac-border-hairline);padding-bottom:10px;">' +
            '<h2 id="caDrawerTitle" style="margin:0;font-size:1.1rem;">' + heading + '</h2>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="caDrawerCloseBtn" aria-label="Tutup laci editor">Tutup</button>' +
          '</div>' +
          (ui.noteError ? '<div class="ac-banner-warn" data-testid="ca-drawer-error" style="border-color:var(--ac-down);color:var(--ac-down);">' + esc(ui.noteError) + '</div>' : '') +
          '<form id="caDrawerForm" style="display:flex;flex-direction:column;gap:10px;margin-top:10px;">' +
            (isClose
              ? '<div class="ac-field"><label for="caCloseStatus">Status Penutupan</label><select class="ac-select" id="caCloseStatus"><option value="Ditutup admin">Ditutup admin</option><option value="Kena target">Kena target</option><option value="Kena batas risiko">Kena batas risiko</option></select></div>' +
                '<div class="ac-field"><label for="caClosePct">Hasil Akhir (%)</label><input class="ac-input ac-num" id="caClosePct" type="number" step="0.01" value="' + esc(n.result_pct ?? '2.50') + '" required></div>' +
                '<div class="ac-field"><label for="caCloseReason">Alasan Penutupan (min. 5 karakter)</label><textarea class="ac-textarea" id="caCloseReason" rows="3" required placeholder="Contoh: Momentum melemah sebelum penutupan sesi II.">' + esc(n.closed_reason || '') + '</textarea></div>' +
                '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px;">' +
                  '<button type="button" class="ac-btn ac-btn-ghost" id="caDrawerCancelBtn">Batal</button>' +
                  '<button type="submit" class="ac-btn ac-btn-primary" id="caDrawerSaveBtn">Simpan Penutupan</button>' +
                '</div>'
              : '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                  '<div class="ac-field"><label for="caTicker">Kode Emiten BEI</label><input class="ac-input" id="caTicker" value="' + esc(n.ticker || 'BBCA') + '" required></div>' +
                  '<div class="ac-field"><label for="caStrategy">Strategi</label><select class="ac-select" id="caStrategy"><option value="DayTrade"' + ((n.strategy || 'DayTrade') === 'DayTrade' ? ' selected' : '') + '>DayTrade</option><option value="Swing"' + (n.strategy === 'Swing' ? ' selected' : '') + '>Swing</option></select></div>' +
                '</div>' +
                '<div class="ac-field"><label for="caTitle">Judul Ringkas</label><input class="ac-input" id="caTitle" value="' + esc(n.title || '') + '" placeholder="Ringkasan setup pantauan..." required></div>' +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                  '<div class="ac-field"><label for="caStatus">Status Lifecycle</label><select class="ac-select" id="caStatus">' +
                    ['Aktif', 'Di area pantau', 'Kena target', 'Kena batas risiko', 'Ditutup admin', 'Kedaluwarsa', 'Draft'].map((st) => '<option value="' + st + '"' + ((n.status || 'Aktif') === st ? ' selected' : '') + '>' + st + '</option>').join('') +
                  '</select></div>' +
                  '<div class="ac-field"><label for="caValidDays">Masa Berlaku (Hari)</label><input class="ac-input ac-num" id="caValidDays" type="number" min="1" max="30" value="' + esc(n.valid_days ?? 3) + '" required></div>' +
                '</div>' +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                  '<div class="ac-field"><label for="caZoneLo">Area Pantau Bawah</label><input class="ac-input ac-num" id="caZoneLo" type="number" value="' + esc(n.zone_lo ?? 8800) + '" required></div>' +
                  '<div class="ac-field"><label for="caZoneHi">Area Pantau Atas</label><input class="ac-input ac-num" id="caZoneHi" type="number" value="' + esc(n.zone_hi ?? 9000) + '" required></div>' +
                '</div>' +
                '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">' +
                  '<div class="ac-field"><label for="caRiskLimit">Batas Risiko</label><input class="ac-input ac-num" id="caRiskLimit" type="number" value="' + esc(n.risk_limit ?? 8600) + '" required></div>' +
                  '<div class="ac-field"><label for="caTp1">Target TP1</label><input class="ac-input ac-num" id="caTp1" type="number" value="' + esc(n.tp1 ?? 9350) + '" required></div>' +
                  '<div class="ac-field"><label for="caTp2">Target TP2</label><input class="ac-input ac-num" id="caTp2" type="number" value="' + esc(n.tp2 ?? '') + '" placeholder="Opsional"></div>' +
                '</div>' +
                '<label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;"><input type="checkbox" id="caIsFca"' + (n.is_fca ? ' checked' : '') + '> Papan Pemantauan Khusus (FCA tick Rp 1)</label>' +
                '<div class="ac-field"><label for="caReason">Alasan Pemilihan (min. 10 karakter)</label><textarea class="ac-textarea" id="caReason" rows="2" required placeholder="Jelaskan alasan teknikal/likuiditas secara objektif...">' + esc(n.reason || '') + '</textarea></div>' +
                '<div class="ac-field"><label for="caInvalidation">Kondisi Invalidasi (min. 5 karakter)</label><input class="ac-input" id="caInvalidation" value="' + esc(n.invalidation_condition || '') + '" required placeholder="Contoh: Tutup harian di bawah batas risiko"></div>' +
                '<div class="ac-field"><label for="caNotes">Catatan Tambahan (Opsional)</label><input class="ac-input" id="caNotes" value="' + esc(n.notes || '') + '"></div>' +
                (!isCreate
                  ? '<div class="ac-field"><label for="caEditReason">Alasan Perubahan (Wajib &gt;= 10 karakter)</label><input class="ac-input" id="caEditReason" value="' + esc(n.edit_reason || '') + '" required placeholder="Alasan pembaruan untuk log audit append-only..."></div>'
                  : '') +
                '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px;">' +
                  '<button type="button" class="ac-btn ac-btn-ghost" id="caDrawerCancelBtn">Batal</button>' +
                  '<button type="submit" class="ac-btn ac-btn-primary" id="caDrawerSaveBtn">' + (isCreate ? 'Simpan Catatan Baru' : 'Simpan Perubahan') + '</button>' +
                '</div>') +
          '</form>' +
        '</div>' +
      '</div>'
    );
  }

  async function renderCatatanAdmin(container, appState, navigate, setTicker) {
    container.innerHTML =
      '<div class="ac-editorial-head"><div><h1>Catatan Admin &amp; Morning/Evening Briefing</h1><p class="ac-editorial-sub">Memuat daftar pantauan admin dan jadwal briefing pasar...</p></div></div>';

    const res = await fetch('/api/workspace/catatan-admin');
    if (!res.ok) {
      container.innerHTML = '<section class="ac-panel"><h1>Catatan Admin</h1><p>Gagal memuat (' + res.status + ').</p></section>';
      return;
    }

    const d = await res.json();
    const allNotes = Array.isArray(d.notes) ? d.notes : [];
    const sum = d.summary || {};
    const brief = d.briefings || {};

    const activeNotes = allNotes.filter((n) => ['Aktif', 'Di area pantau'].includes(n.status));
    const historyNotes = allNotes.filter((n) => ['Kena target', 'Kena batas risiko', 'Ditutup admin', 'Kedaluwarsa'].includes(n.status));
    const draftNotes = allNotes.filter((n) => n.status === 'Draft' || !n.published);

    let pool = ui.noteTab === 'aktif' ? activeNotes : (ui.noteTab === 'riwayat' ? historyNotes : draftNotes);
    if (ui.noteStrategy !== 'ALL') pool = pool.filter((n) => n.strategy === ui.noteStrategy);
    if (ui.noteStatusFilter !== 'ALL') pool = pool.filter((n) => n.status === ui.noteStatusFilter);
    if (ui.noteSearch.trim()) {
      const q = ui.noteSearch.trim().toUpperCase();
      pool = pool.filter((n) => `${n.ticker} ${n.title || ''} ${n.reason || ''}`.toUpperCase().includes(q));
    }

    const evaluatedResults = historyNotes.map((n) => Number(n.result_pct)).filter((x) => Number.isFinite(x));
    const avgResultPct = evaluatedResults.length
      ? (evaluatedResults.reduce((a, b) => a + b, 0) / evaluatedResults.length)
      : null;

    const layout = ui.noteLayout === 'split_desk' ? 'split_desk' : 'cards_2col';
    const selectedNote = pool.find((n) => n.id === ui.selectedNoteId) || pool[0] || null;
    if (selectedNote) ui.selectedNoteId = selectedNote.id;

    let bodyHtml = '';
    if (pool.length === 0) {
      bodyHtml =
        '<section class="ac-panel" data-testid="ca-empty-state" style="text-align:center; padding:26px;">' +
          '<h2>Belum Ada Catatan pada Tab Ini</h2>' +
          '<p style="color:var(--ac-ink-2); max-width:52ch; margin:0 auto 12px;">' +
            (ui.noteTab === 'aktif'
              ? 'Saat ini belum ada catatan pantauan admin aktif yang memenuhi kriteria penyaringan.'
              : 'Belum ada entri riwayat atau draf pada kategori terpilih.') +
          '</p>' +
          (d.canEdit ? '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="caEmptyCreateBtn">+ Tambah Catatan Admin</button>' : '') +
        '</section>';
    } else if (layout === 'split_desk') {
      bodyHtml =
        '<div class="ac-split-55-45" data-testid="ca-alt2-split">' +
          '<section class="ac-panel">' +
            '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Strategi</th><th class="ac-num">Area Pantau</th><th class="ac-num">R:R</th><th>Status</th></tr></thead><tbody>' +
              pool.map((n) =>
                '<tr data-ca-select-row="' + esc(n.id) + '" style="cursor:pointer;' + (selectedNote?.id === n.id ? 'background:var(--ac-bg);' : '') + '">' +
                  '<td><strong>' + esc(n.ticker) + '</strong></td>' +
                  '<td>' + esc(n.strategy) + '</td>' +
                  '<td class="ac-num">' + nfInt.format(n.zone_lo || 0) + '–' + nfInt.format(n.zone_hi || 0) + '</td>' +
                  '<td class="ac-num">' + (n.rr_ratio ? '1:' + Number(n.rr_ratio).toFixed(2) : '-') + '</td>' +
                  '<td><span class="ac-pill ' + noteStatusClass(n.status) + '">' + esc(n.status) + '</span></td>' +
                '</tr>'
              ).join('') +
            '</tbody></table></div>' +
          '</section>' +
          '<aside>' + (selectedNote ? renderNoteDetailCard(selectedNote, d.canEdit, false) : '') + '</aside>' +
        '</div>';
    } else {
      bodyHtml = '<div class="an-grid" data-testid="ca-alt1-cards">' + pool.map((n) => renderNoteDetailCard(n, d.canEdit, false)).join('') + '</div>';
    }

    container.innerHTML =
      '<div data-testid="module-catatan-admin">' +
        '<div class="ac-editorial-head" style="align-items:flex-start;">' +
          '<div>' +
            '<div style="font-size:0.76rem;font-weight:700;color:var(--ac-brand);margin-bottom:2px;">Pantauan manual admin · bahan riset</div>' +
            '<h1>Catatan Admin</h1>' +
            '<p class="ac-editorial-sub" style="max-width:68ch;">Saham yang diamati admin secara langsung dengan area pantau, target TP1/TP2, batas risiko, kondisi invalidasi, dan histori perubahan transparan. Bukan rekomendasi beli atau jual.</p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;align-items:center;flex-shrink:0;">' +
            (d.canEdit ? '<button type="button" class="ac-btn ac-btn-primary" id="anNewNoteBtn">+ Catatan Baru</button>' : '<span class="ac-pill ac-pill-info">Edukasi, Bukan Ajakan Beli</span>') +
          '</div>' +
        '</div>' +

        '<div id="anBriefingScheduleBanner" class="an-sched-banner">' +
          '<div><strong>Jadwal Pengiriman Briefing:</strong> Morning Brief ' + esc(brief.morning?.scheduleWib || '06:00 WIB') + ' &amp; Evening Brief ' + esc(brief.evening?.scheduleWib || '17:00 WIB') + '</div>' +
          '<div class="an-sched-badges">' +
            '<span class="an-brief-chip" data-testid="brief-morning">Morning Brief · ' + esc(brief.morning?.status || 'TERJADWAL') + '</span>' +
            '<span class="an-brief-chip" data-testid="brief-evening">Evening Brief · ' + esc(brief.evening?.status || 'TERJADWAL') + '</span>' +
          '</div>' +
        '</div>' +

        '<div class="ac-kpi-grid" style="margin-bottom:14px;">' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Catatan Aktif</div><div class="ac-kpi-num">' + nfInt.format((sum.activeCount || 0) + (sum.inZoneCount || 0)) + '</div><div class="ac-kpi-sub">Catatan kedaluwarsa otomatis ke Riwayat</div></div>' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Tercapai TP / Riwayat</div><div class="ac-kpi-num">' + nfInt.format(sum.hitTargetCount || 0) + ' / ' + nfInt.format(sum.historyCount || 0) + '</div><div class="ac-kpi-sub">Total histori penutupan</div></div>' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Rerata Hasil Tercatat</div><div class="ac-kpi-num ' + ((avgResultPct || 0) >= 0 ? 'ac-pos' : 'ac-neg') + '">' + (avgResultPct != null ? ((avgResultPct >= 0 ? '+' : '') + avgResultPct.toFixed(2) + '%') : '-') + '</div><div class="ac-kpi-sub">Basis tengah area pantau</div></div>' +
          '<div class="ac-kpi-card"><div class="ac-kpi-label">Draf &amp; Arsip</div><div class="ac-kpi-num">' + nfInt.format(sum.historyCount || 0) + ' riwayat</div><div class="ac-kpi-sub">' + (d.canEdit ? (nfInt.format(sum.draftCount || 0) + ' draf privat admin') : 'Draf disembunyikan bagi anggota') + '</div></div>' +
        '</div>' +

        (ui.noteBanner ? '<div class="ac-banner-warn" data-testid="ca-success-banner" style="margin-bottom:12px;">' + esc(ui.noteBanner) + '</div>' : '') +
        (ui.noteError && !ui.drawerMode ? '<div class="ac-banner-warn" data-testid="ca-error-banner" style="margin-bottom:12px;border-color:var(--ac-down);color:var(--ac-down);">' + esc(ui.noteError) + '</div>' : '') +

        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
          '<div class="ac-tabs-row" role="tablist" aria-label="Tab Catatan Admin" style="margin:0;border-bottom:0;">' +
            '<button type="button" class="ac-tab-btn" role="tab" data-ca-tab="aktif" aria-selected="' + (ui.noteTab === 'aktif') + '">Aktif (' + activeNotes.length + ')</button>' +
            '<button type="button" class="ac-tab-btn" role="tab" data-ca-tab="riwayat" aria-selected="' + (ui.noteTab === 'riwayat') + '">Riwayat (' + historyNotes.length + ')</button>' +
            (d.canEdit ? '<button type="button" class="ac-tab-btn" role="tab" data-ca-tab="draft" aria-selected="' + (ui.noteTab === 'draft') + '">Draf Privat (' + draftNotes.length + ')</button>' : '') +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
            '<button type="button" class="ac-btn ac-btn-sm ' + (ui.noteStrategy === 'ALL' ? 'ac-btn-primary' : 'ac-btn-ghost') + '" data-ca-strat="ALL">Semua</button>' +
            '<button type="button" class="ac-btn ac-btn-sm ' + (ui.noteStrategy === 'DayTrade' ? 'ac-btn-primary' : 'ac-btn-ghost') + '" data-ca-strat="DayTrade">DayTrade</button>' +
            '<button type="button" class="ac-btn ac-btn-sm ' + (ui.noteStrategy === 'Swing' ? 'ac-btn-primary' : 'ac-btn-ghost') + '" data-ca-strat="Swing">Swing</button>' +
            '<select class="ac-input" id="caFilterStatus" aria-label="Saring status catatan" style="width:auto;min-width:140px;">' +
              '<option value="ALL"' + (ui.noteStatusFilter === 'ALL' ? ' selected' : '') + '>Semua Status</option>' +
              ['Aktif', 'Di area pantau', 'Kena target', 'Kena batas risiko', 'Ditutup admin', 'Kedaluwarsa'].map((st) => '<option value="' + st + '"' + (ui.noteStatusFilter === st ? ' selected' : '') + '>' + st + '</option>').join('') +
            '</select>' +
            '<input class="ac-input" id="caSearchTicker" value="' + esc(ui.noteSearch) + '" placeholder="Cari emiten..." aria-label="Cari ticker catatan" style="width:140px;">' +
            '<select class="ac-input" id="caLayoutSel" aria-label="Pilih tata letak" style="width:auto;">' +
              '<option value="cards_2col"' + (layout === 'cards_2col' ? ' selected' : '') + '>Kartu 2-Kolom</option>' +
              '<option value="split_desk"' + (layout === 'split_desk' ? ' selected' : '') + '>Meja Split</option>' +
            '</select>' +
          '</div>' +
        '</div>' +

        bodyHtml +
        '<div class="ac-banner-warn" style="margin-top:14px;">Catatan ini merupakan pengamatan pribadi admin untuk bahan riset dan edukasi, bukan perintah atau jaminan keuntungan.</div>' +
        renderCaDrawerHtml(d) +
      '</div>';

    const rerender = () => renderCatatanAdmin(container, appState, navigate, setTicker);

    container.querySelectorAll('[data-ca-tab]').forEach((b) => b.addEventListener('click', () => { ui.noteTab = b.getAttribute('data-ca-tab'); ui.noteBanner = null; ui.noteError = null; rerender(); }));
    container.querySelectorAll('[data-ca-strat]').forEach((b) => b.addEventListener('click', () => { ui.noteStrategy = b.getAttribute('data-ca-strat'); rerender(); }));
    container.querySelector('#caFilterStatus')?.addEventListener('change', (e) => { ui.noteStatusFilter = e.target.value; rerender(); });
    container.querySelector('#caSearchTicker')?.addEventListener('change', (e) => { ui.noteSearch = e.target.value; rerender(); });
    container.querySelector('#caLayoutSel')?.addEventListener('change', (e) => { ui.noteLayout = e.target.value; rerender(); });
    container.querySelectorAll('[data-ca-select-row]').forEach((rEl) => rEl.addEventListener('click', () => { ui.selectedNoteId = rEl.getAttribute('data-ca-select-row'); rerender(); }));

    container.querySelectorAll('[data-ca-viewchart], [data-ca-chart]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const tk = el.getAttribute('data-ca-viewchart') || el.getAttribute('data-ca-chart');
        const nid = el.getAttribute('data-ca-note-id');
        const noteObj = allNotes.find((x) => x.id === nid) || allNotes.find((x) => x.ticker === tk) || null;
        if (appState) appState.pendingCatatanFocus = noteObj ? { ticker: tk, noteId: noteObj.id, note: noteObj } : { ticker: tk };
        if (typeof setTicker === 'function') setTicker(tk);
        if (typeof navigate === 'function') navigate('chart', { ticker: tk });
      });
    });

    const openCreateDrawer = () => {
      ui.drawerMode = 'create';
      ui.drawerNote = { ticker: 'BBCA', strategy: 'DayTrade', status: 'Aktif', valid_days: 3, zone_lo: 8800, zone_hi: 9000, risk_limit: 8600, tp1: 9350, tp2: 9500 };
      ui.drawerForm = null;
      ui.noteError = null;
      rerender();
    };
    container.querySelector('#anNewNoteBtn')?.addEventListener('click', openCreateDrawer);
    container.querySelector('#caEmptyCreateBtn')?.addEventListener('click', openCreateDrawer);

    container.querySelectorAll('[data-ca-edit]').forEach((b) => b.addEventListener('click', () => {
      const target = allNotes.find((x) => x.id === b.getAttribute('data-ca-edit'));
      if (!target) return;
      ui.drawerMode = 'edit';
      ui.drawerNote = target;
      ui.drawerForm = { ...target, edit_reason: '' };
      ui.noteError = null;
      rerender();
    }));

    container.querySelectorAll('[data-ca-close]').forEach((b) => b.addEventListener('click', () => {
      const target = allNotes.find((x) => x.id === b.getAttribute('data-ca-close'));
      if (!target) return;
      ui.drawerMode = 'close';
      ui.drawerNote = target;
      ui.drawerForm = { ...target, result_pct: '2.50', closed_reason: '' };
      ui.noteError = null;
      rerender();
    }));

    container.querySelectorAll('[data-ca-publish]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-ca-publish');
      const r = await fetch('/api/workspace/catatan-admin/' + encodeURIComponent(id) + '/publish', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ edit_reason: 'Publikasi draf catatan admin oleh operator.' }) });
      if (r.ok) { ui.noteBanner = 'Catatan berhasil diterbitkan ke daftar Aktif.'; ui.noteTab = 'aktif'; }
      else ui.noteError = 'Gagal menerbitkan catatan.';
      rerender();
    }));

    container.querySelectorAll('[data-ca-expire]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-ca-expire');
      const r = await fetch('/api/workspace/catatan-admin/' + encodeURIComponent(id) + '/expire', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ closed_reason: 'Masa berlaku pantauan berakhir (Kedaluwarsa).' }) });
      if (r.ok) ui.noteBanner = 'Catatan dipindahkan ke Riwayat (Kedaluwarsa).';
      else ui.noteError = 'Gagal menandai kedaluwarsa.';
      rerender();
    }));

    container.querySelectorAll('[data-ca-del]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-ca-del');
      const r = await fetch('/api/workspace/catatan-admin/' + encodeURIComponent(id), { method: 'DELETE' });
      if (r.ok) ui.noteBanner = 'Catatan dihapus.';
      else ui.noteError = 'Gagal menghapus catatan.';
      rerender();
    }));

    const closeDrawer = () => { ui.drawerMode = null; ui.drawerNote = null; ui.drawerForm = null; ui.noteError = null; rerender(); };
    container.querySelector('#caDrawerCloseBtn')?.addEventListener('click', closeDrawer);
    container.querySelector('#caDrawerCancelBtn')?.addEventListener('click', closeDrawer);

    container.querySelector('#caDrawerForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      ui.noteError = null;
      if (ui.drawerMode === 'close' && ui.drawerNote) {
        const body = {
          status: container.querySelector('#caCloseStatus')?.value || 'Ditutup admin',
          result_pct: Number(container.querySelector('#caClosePct')?.value || 0),
          closed_reason: container.querySelector('#caCloseReason')?.value || ''
        };
        const r = await fetch('/api/workspace/catatan-admin/' + encodeURIComponent(ui.drawerNote.id) + '/close', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const out = await r.json().catch(() => ({}));
        if (!r.ok) { ui.noteError = out.message || out.error || 'Gagal menutup catatan.'; rerender(); return; }
        ui.drawerMode = null;
        ui.noteTab = 'riwayat';
        ui.noteBanner = 'Catatan berhasil ditutup dan dicatat ke Riwayat.';
        rerender();
        return;
      }

      const tp2Val = container.querySelector('#caTp2')?.value;
      const payload = {
        ticker: container.querySelector('#caTicker')?.value || '',
        strategy: container.querySelector('#caStrategy')?.value || 'DayTrade',
        title: container.querySelector('#caTitle')?.value || '',
        status: container.querySelector('#caStatus')?.value || 'Aktif',
        valid_days: Number(container.querySelector('#caValidDays')?.value || 3),
        zone_lo: Number(container.querySelector('#caZoneLo')?.value || 0),
        zone_hi: Number(container.querySelector('#caZoneHi')?.value || 0),
        risk_limit: Number(container.querySelector('#caRiskLimit')?.value || 0),
        tp1: Number(container.querySelector('#caTp1')?.value || 0),
        tp2: tp2Val !== '' && tp2Val != null ? Number(tp2Val) : null,
        is_fca: Boolean(container.querySelector('#caIsFca')?.checked),
        reason: container.querySelector('#caReason')?.value || '',
        invalidation_condition: container.querySelector('#caInvalidation')?.value || '',
        notes: container.querySelector('#caNotes')?.value || ''
      };
      if (ui.drawerMode === 'edit') payload.edit_reason = container.querySelector('#caEditReason')?.value || '';
      ui.drawerForm = { ...ui.drawerNote, ...payload };

      const targetUrl = ui.drawerMode === 'create'
        ? '/api/workspace/catatan-admin'
        : '/api/workspace/catatan-admin/' + encodeURIComponent(ui.drawerNote.id);
      const r = await fetch(targetUrl, {
        method: ui.drawerMode === 'create' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) {
        ui.noteError = out.message || out.error || 'Validasi gagal.';
        rerender();
        return;
      }
      const wasCreate = ui.drawerMode === 'create';
      ui.drawerMode = null;
      ui.drawerForm = null;
      ui.noteBanner = wasCreate ? 'Catatan admin baru disimpan.' : 'Perubahan catatan tercatat pada audit log append-only.';
      rerender();
    });
  }

  function fmtRp(v) {
    if (v == null || !Number.isFinite(Number(v))) return '-';
    return 'Rp ' + nfInt.format(Math.round(Number(v)));
  }

  async function renderLangganan(container, appState) {
    container.innerHTML =
      '<div class="ac-editorial-head"><div><h1>Langganan &amp; Paket Akses</h1><p class="ac-editorial-sub">Memuat katalog paket, status keanggotaan aktif, dan validator kupon server-side...</p></div></div>';

    const res = await fetch('/api/workspace/subscription');
    if (!res.ok) {
      container.innerHTML = '<section class="ac-panel"><h1>Langganan</h1><p>Gagal memuat (' + res.status + ').</p></section>';
      return;
    }

    const d = await res.json();
    const plans = Array.isArray(d.plans) ? d.plans : [];
    const promos = Array.isArray(d.availablePromos) ? d.availablePromos : [];
    const checkouts = Array.isArray(d.checkouts) ? d.checkouts : [];
    const sub = d.subscription || {};
    const selPlan = plans.find((p) => p.code === ui.selectedPlan) || plans[2] || plans[0] || {};
    const qPreview = ui.quoteResult && ui.quotePlanCode === selPlan.code && ui.quoteVoucherCode === ui.voucherCode
      ? ui.quoteResult
      : null;
    const isDevTransport = d.paymentTransport === 'isolated_local_checkout_store';
    const voucherAvailable = d.voucherAvailable !== false;
    const bankInfo = d.bankTransfer && d.bankTransfer.account_number ? d.bankTransfer : null;

    container.innerHTML =
      '<div data-testid="module-langganan">' +
        '<div class="ac-editorial-head">' +
          '<div><h1>Langganan, Checkout &amp; Kupon</h1><p class="ac-editorial-sub">Peningkatan paket PRO/VIP, perlindungan Lifetime permanen, dan penukaran kupon atomik server-side.</p></div>' +
          '<span class="ac-pill ' + (sub.lifetimeProtected ? 'ac-pill-brand' : 'ac-pill-info') + '">' +
            (sub.lifetimeProtected ? 'VIP LIFETIME TERLINDUNGI' : ('Tier Aktif: ' + esc(sub.effectiveTier || sub.tier || 'FREE'))) +
          '</span>' +
        '</div>' +

        (isDevTransport
          ? '<div class="ac-banner-warn" style="margin-bottom:12px;">Mode Transportasi Uji Terisolasi (Lokal): pembuktian alur invoice, penguncian kupon, dan pelestarian Lifetime berjalan terisolasi tanpa tagihan pembayaran produksi.</div>'
          : '') +

        (ui.subBanner ? '<div class="ac-banner-warn" data-testid="sub-banner" style="margin-bottom:12px;border-color:var(--ac-up);">' + esc(ui.subBanner) + '</div>' : '') +
        (ui.subError ? '<div class="ac-banner-warn" data-testid="sub-error" style="margin-bottom:12px;border-color:var(--ac-down);color:var(--ac-down);">' + esc(ui.subError) + '</div>' : '') +

        '<section class="ac-panel" style="margin-bottom:14px;">' +
          '<div class="ac-panel-head"><h2>Status Keanggotaan Saat Ini</h2><span class="ac-pill ac-pill-ok">' + esc(sub.status || 'ACTIVE') + '</span></div>' +
          '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:0.86rem;">' +
            '<div>Paket Aktif: <strong>' + esc(sub.activePlanCode || 'FREE') + '</strong></div>' +
            '<div>Tier Efektif: <strong>' + esc(sub.effectiveTier || 'FREE') + '</strong></div>' +
            '<div>Lifetime: <strong>' + (sub.lifetimeProtected ? 'Aktif Permanen (Tidak Dapat Ditimpa/Downgrade)' : 'Tidak') + '</strong></div>' +
            (sub.expiresAt ? '<div>Berlaku s.d.: <strong>' + esc(String(sub.expiresAt).slice(0, 10)) + '</strong></div>' : '') +
          '</div>' +
        '</section>' +

        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-bottom:16px;">' +
          plans.map((p) =>
            '<section class="ac-panel" style="' + (selPlan.code === p.code ? 'border-color:var(--ac-brand);' : '') + '" data-testid="plan-card-' + esc(p.code) + '">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;"><strong>' + esc(p.name) + '</strong><span class="ac-pill ac-pill-brand">' + esc(p.badge) + '</span></div>' +
              '<div class="ac-num" style="font-size:1.15rem;font-weight:700;">' + fmtRp(p.promoPriceIdr) + '</div>' +
              '<div class="ac-num" style="font-size:0.78rem;color:var(--ac-ink-3);text-decoration:line-through;">' + fmtRp(p.normalPriceIdr) + '</div>' +
              '<div style="margin-top:8px;font-size:0.78rem;color:var(--ac-ink-2);">Akses Tier: <strong>' + esc(p.tier) + '</strong></div>' +
              '<button type="button" class="ac-btn ' + (selPlan.code === p.code ? 'ac-btn-primary' : 'ac-btn-ghost') + ' ac-btn-sm" style="margin-top:10px;width:100%;" data-sub-pick="' + esc(p.code) + '">' + (selPlan.code === p.code ? 'Dipilih' : 'Pilih Paket Ini') + '</button>' +
            '</section>'
          ).join('') +
        '</div>' +

        (promos.length
          ? '<section class="ac-panel" style="margin-bottom:14px;"><div class="ac-panel-head"><h2>Promo &amp; Kupon Tersedia</h2></div><div style="display:flex;gap:8px;flex-wrap:wrap;">' +
              promos.map((pr) =>
                '<button type="button" class="ac-promo-chip" data-sub-promo="' + esc(pr.code) + '" data-sub-scope="' + esc(pr.planScope || 'ALL') + '">' +
                  '<strong>' + esc(pr.code) + '</strong> · ' + esc(pr.label) + (pr.remaining != null ? ' (Sisa ' + pr.remaining + ')' : '') +
                '</button>'
              ).join('') +
            '</div></section>'
          : '') +

        '<div class="ac-split-55-45">' +
          '<section class="ac-panel">' +
            '<h2>Checkout &amp; Penukaran Kupon</h2>' +
            '<form id="subCheckoutForm" style="display:flex;flex-direction:column;gap:10px;">' +
              '<div class="ac-field"><label for="coPlanSel">Paket Dipilih</label><select class="ac-input" id="coPlanSel">' +
                plans.map((p) => '<option value="' + esc(p.code) + '"' + (selPlan.code === p.code ? ' selected' : '') + '>' + esc(p.name) + ' (' + fmtRp(p.promoPriceIdr) + ')</option>').join('') +
              '</select></div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;">' +
                '<div class="ac-field" style="flex:1 1 180px;margin:0;"><label for="coVoucher">Kode Kupon</label><input class="ac-input" id="coVoucher" value="' + esc(ui.voucherCode || '') + '" placeholder="Opsional (mis. HEMAT20)"' + (!voucherAvailable ? ' disabled' : '') + '></div>' +
                '<button type="button" class="ac-btn ac-btn-ghost" id="coApplyVoucherBtn"' + (!voucherAvailable ? ' disabled' : '') + '>Cek Kupon</button>' +
              '</div>' +
              (!voucherAvailable
                ? '<div style="padding:8px 10px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);font-size:0.78rem;color:var(--ac-ink-2);" data-testid="co-voucher-unavailable-note">Validasi kupon diskon server belum diaktifkan pada lingkungan ini (memerlukan VOUCHER_CODE_PEPPER). Checkout paket standar tetap berfungsi normal.</div>'
                : '') +
              (bankInfo
                ? '<div style="padding:10px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);font-size:0.82rem;background:var(--ac-surface-sunken);" data-testid="co-bank-info">Transfer Manual Resmi: <strong>' + esc(bankInfo.bank_name || '-') + ' ' + esc(bankInfo.account_number) + '</strong> a.n. <strong>' + esc(bankInfo.account_holder || '-') + '</strong></div>'
                : (!isDevTransport ? '<div style="padding:8px 10px;border:1px solid var(--ac-warn);border-radius:var(--r-sm);font-size:0.78rem;color:var(--ac-ink-2);" data-testid="co-bank-unavailable-note">Rekening transfer manual resmi belum dikonfigurasi.</div>' : '')) +
              (qPreview
                ? '<div style="padding:10px;border:1px solid var(--ac-up);border-radius:var(--r-sm);font-size:0.84rem;" data-testid="co-quote-box">' +
                    '<div>Kupon Valid: <strong>' + esc(qPreview.coupon?.code || ui.voucherCode) + '</strong> (' + esc(qPreview.coupon?.label || '') + ')</div>' +
                    '<div>Harga Awal: <s>' + fmtRp(qPreview.basePriceIdr) + '</s> · Potongan: <strong>-' + fmtRp(qPreview.discountAmountIdr) + '</strong> · Total Server: <strong>' + fmtRp(qPreview.finalPriceIdr) + '</strong></div>' +
                  '</div>'
                : (ui.quoteError
                  ? '<div style="padding:10px;border:1px solid var(--ac-down);color:var(--ac-down);border-radius:var(--r-sm);font-size:0.84rem;" data-testid="co-quote-error">' + esc(ui.quoteError) + '</div>'
                  : '')) +
              (isDevTransport
                ? '<div class="ac-field"><label for="coOutcome">Outcome Uji Terisolasi</label><select class="ac-input" id="coOutcome">' +
                    ['pending', 'approved', 'failed', 'expired'].map((st) => '<option value="' + st + '"' + (ui.simOutcome === st ? ' selected' : '') + '>' + st.toUpperCase() + '</option>').join('') +
                  '</select></div>'
                : '') +
              '<label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;"><input type="checkbox" id="coTermsAccept"' + (ui.paymentTermsAccepted ? ' checked' : '') + '> Saya menyetujui ketentuan pembayaran &amp; layanan versi ' + esc(d.termsVersion || '2026-08-16-v1') + '</label>' +
              '<button type="submit" class="ac-btn ac-btn-primary" id="coSubmitBtn">Buat Invoice Langganan</button>' +
            '</form>' +
          '</section>' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Riwayat Tagihan</h2><span class="ac-pill ac-pill-neutral">' + checkouts.length + ' Invoice</span></div>' +
            (checkouts.length
              ? '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact" data-testid="sub-checkout-history"><thead><tr><th>Referensi</th><th>Paket &amp; Kupon</th><th class="ac-num">Total</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
                  checkouts.map((c) => {
                    const snapTxt = c.couponSnapshot
                      ? esc(c.couponSnapshot.code) + ' (-' + fmtRp(c.couponSnapshot.discountAmountIdr) + ')'
                      : (c.voucherCode ? esc(c.voucherCode) : 'Tanpa kupon');
                    const pillCls = c.status === 'approved' ? 'ac-pill-ok' : (['failed', 'cancelled', 'expired'].includes(c.status) ? 'ac-pill-bad' : 'ac-pill-warn');
                    const actionsHtml = c.status === 'pending'
                      ? '<div style="display:flex;gap:4px;"><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" data-co-settle="' + esc(c.reference) + '">Selesaikan</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-co-cancel="' + esc(c.reference) + '">Batalkan</button></div>'
                      : (['failed', 'expired', 'cancelled'].includes(c.status)
                        ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-co-retry="' + esc(c.reference) + '">Coba Lagi</button>'
                        : '<span style="font-size:0.75rem;color:var(--ac-ink-3);">Selesai</span>');
                    return '<tr><td style="font-family:var(--ac-font-mono);font-size:0.76rem;">' + esc(c.reference) + '</td><td><strong>' + esc(c.planName) + '</strong><div style="font-size:0.74rem;color:var(--ac-ink-3);">' + snapTxt + '</div></td><td class="ac-num">' + fmtRp(c.finalPriceIdr) + '</td><td><span class="ac-pill ' + pillCls + '">' + esc(c.status) + '</span></td><td>' + actionsHtml + '</td></tr>';
                  }).join('') +
                '</tbody></table></div>'
              : '<p style="color:var(--ac-ink-2);">Belum ada riwayat invoice pada akun ini.</p>') +
          '</section>' +
        '</div>' +
      '</div>';

    const rerenderSub = () => renderLangganan(container, appState);
    async function quoteCurrentVoucher() {
      ui.subBanner = null;
      ui.subError = null;
      ui.quoteError = null;
      ui.voucherCode = (container.querySelector('#coVoucher')?.value || '').trim().toUpperCase();
      if (!ui.voucherCode) {
        ui.quoteResult = null;
        ui.quoteError = 'Masukkan kode kupon sebelum memeriksa potongan.';
        rerenderSub();
        return;
      }
      const qr = await fetch('/api/workspace/voucher/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planCode: selPlan.code, voucherCode: ui.voucherCode })
      });
      const qData = await qr.json().catch(() => ({}));
      if (!qr.ok) {
        ui.quoteResult = null;
        ui.quoteError = qData.message || qData.error || 'Kode kupon ditolak.';
      } else {
        ui.quoteResult = qData;
        ui.quotePlanCode = selPlan.code;
        ui.quoteVoucherCode = ui.voucherCode;
      }
      rerenderSub();
    }

    container.querySelectorAll('[data-sub-pick]').forEach((b) => b.addEventListener('click', () => { ui.selectedPlan = b.getAttribute('data-sub-pick'); ui.quoteResult = null; ui.quoteError = null; rerenderSub(); }));
    container.querySelectorAll('[data-sub-promo]').forEach((b) => b.addEventListener('click', () => {
      const sc = b.getAttribute('data-sub-scope');
      if (sc && sc !== 'ALL') ui.selectedPlan = sc;
      ui.voucherCode = b.getAttribute('data-sub-promo');
      const inp = container.querySelector('#coVoucher');
      if (inp) inp.value = ui.voucherCode;
      quoteCurrentVoucher();
    }));
    container.querySelector('#coPlanSel')?.addEventListener('change', (e) => { ui.selectedPlan = e.target.value; ui.quoteResult = null; ui.quoteError = null; rerenderSub(); });
    container.querySelector('#coTermsAccept')?.addEventListener('change', (e) => { ui.paymentTermsAccepted = Boolean(e.target.checked); });
    container.querySelector('#coApplyVoucherBtn')?.addEventListener('click', quoteCurrentVoucher);
    container.querySelector('#subCheckoutForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      ui.subBanner = null;
      ui.subError = null;
      ui.voucherCode = (container.querySelector('#coVoucher')?.value || '').trim().toUpperCase();
      ui.simOutcome = container.querySelector('#coOutcome')?.value || 'pending';
      ui.paymentTermsAccepted = Boolean(container.querySelector('#coTermsAccept')?.checked);
      const idemKey = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID()
        : ('00000000-0000-4000-8000-' + Date.now().toString(16).padStart(12, '0').slice(-12));
      const resCo = await fetch('/api/workspace/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planCode: selPlan.code,
          voucherCode: ui.voucherCode,
          simOutcome: ui.simOutcome,
          paymentTermsAccepted: ui.paymentTermsAccepted,
          termsVersion: d.termsVersion || '2026-08-16-v1',
          idempotencyKey: idemKey
        })
      });
      const out = await resCo.json().catch(() => ({}));
      if (!resCo.ok) ui.subError = out.message || out.error || 'Checkout ditolak.';
      else {
        ui.quoteResult = null;
        ui.quoteError = null;
        ui.subBanner = 'Invoice ' + out.checkout.reference + ' dibuat dengan status ' + out.checkout.status + '.';
      }
      rerenderSub();
    });
    container.querySelectorAll('[data-co-cancel]').forEach((b) => b.addEventListener('click', async () => {
      const ref = b.getAttribute('data-co-cancel');
      const resC = await fetch('/api/workspace/checkout/' + encodeURIComponent(ref) + '/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const out = await resC.json().catch(() => ({}));
      ui.subBanner = resC.ok ? 'Invoice ' + ref + ' dibatalkan' + (out.quotaReleased ? ' dan reservasi kupon dilepaskan.' : '.') : null;
      ui.subError = !resC.ok ? (out.message || 'Gagal membatalkan invoice.') : null;
      rerenderSub();
    }));
    container.querySelectorAll('[data-co-settle]').forEach((b) => b.addEventListener('click', async () => {
      const ref = b.getAttribute('data-co-settle');
      const resS = await fetch('/api/workspace/checkout/' + encodeURIComponent(ref) + '/retry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ simOutcome: 'approved' }) });
      const out = await resS.json().catch(() => ({}));
      ui.subBanner = resS.ok ? 'Invoice ' + ref + ' diselesaikan dan paket diperbarui.' : null;
      ui.subError = !resS.ok ? (out.message || 'Gagal menyelesaikan invoice.') : null;
      rerenderSub();
    }));
    container.querySelectorAll('[data-co-retry]').forEach((b) => b.addEventListener('click', async () => {
      const ref = b.getAttribute('data-co-retry');
      const resR = await fetch('/api/workspace/checkout/' + encodeURIComponent(ref) + '/retry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ simOutcome: 'approved' }) });
      const out = await resR.json().catch(() => ({}));
      ui.subBanner = resR.ok ? 'Percobaan ulang membuat invoice ' + out.checkout.reference + ' (' + out.checkout.status + ').' : null;
      ui.subError = !resR.ok ? (out.message || 'Percobaan ulang ditolak.') : null;
      rerenderSub();
    }));
  }

  root.ACAccountSubscriptionNotes = { renderPusatAkun, renderCatatanAdmin, renderLangganan };
  root.ACAccountSubNotes = root.ACAccountSubscriptionNotes;
})(window);
