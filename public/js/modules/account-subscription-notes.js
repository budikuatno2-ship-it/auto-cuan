/* Auto Cuan Pusat Akun Module (CP1: 6 Interactive Tabs, Real Profile, Email Update, Session Revoke, Telegram & BYOK Separation). */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const ui = {
    accBanner: null,
    accError: null
  };

  async function renderPusatAkun(container, appState, navigate) {
    container.innerHTML =
      '<div class="ac-editorial-head"><div><h1>Pusat Akun</h1><p class="ac-editorial-sub">Memuat identitas, status verifikasi, BYOK pribadi, dan sesi akun...</p></div></div>';

    const res = await fetch('/api/workspace/account');
    if (!res.ok) {
      container.innerHTML = '<section class="ac-panel"><h1>Pusat Akun</h1><p>Gagal memuat (' + res.status + ').</p></section>';
      return;
    }

    const d = await res.json();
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
              '<div>Username: <strong>' + esc(prof.username || appState.user?.username || '—') + '</strong></div>' +
              '<div>Email Terdaftar: <strong data-testid="acc-email-display">' + esc(prof.email || 'Belum ditautkan') + '</strong></div>' +
              '<div>Status Persetujuan: <span class="ac-pill ac-pill-ok">' + esc(prof.approvalStatus || 'approved') + '</span></div>' +
              '<div>Tingkat Paket: <span class="ac-pill ac-pill-brand">' + esc(sub.tier || prof.role || 'MEMBER') + '</span> · Paket Aktif: <strong>' + esc(sub.activePlanCode || 'FREE') + '</strong></div>' +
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
      bodyHtml =
        '<section class="ac-panel"><h2>Preferensi Workspace</h2>' +
          '<form id="accPrefsForm" style="display:grid; gap:10px; max-width:440px;">' +
            '<div class="ac-field"><label for="prefTf">Timeframe Bawaan Chart</label><select class="ac-select" id="prefTf">' +
              ['1D', '1W', '15m', '1H'].map((tf) => '<option value="' + tf + '"' + (prefs.defaultTimeframe === tf ? ' selected' : '') + '>' + tf + '</option>').join('') +
            '</select></div>' +
            '<div class="ac-field"><label for="prefRisk">Profil Disiplin Risiko</label><select class="ac-select" id="prefRisk">' +
              ['CONSERVATIVE', 'MEDIUM', 'AGGRESSIVE'].map((rk) => '<option value="' + rk + '"' + (prefs.riskProfile === rk ? ' selected' : '') + '>' + rk + '</option>').join('') +
            '</select></div>' +
            '<button type="submit" class="ac-btn ac-btn-primary" id="accSavePrefBtn">Simpan Preferensi</button>' +
          '</form>' +
        '</section>';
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
      renderPusatAkun(container, appState, navigate);
    });

    container.querySelector('#accRevokeOthersBtn')?.addEventListener('click', async () => {
      ui.accBanner = null;
      ui.accError = null;
      const r = await fetch('/api/workspace/account/sessions/revoke-others', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const out = await r.json().catch(() => ({}));
      if (r.ok) ui.accBanner = out.message || 'Sesi perangkat lain ditandai untuk dicabut.';
      else ui.accError = out.error || 'Gagal mencabut sesi.';
      renderPusatAkun(container, appState, navigate);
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
      const r = await fetch('/api/workspace/account/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultTimeframe: container.querySelector('#prefTf')?.value,
          riskProfile: container.querySelector('#prefRisk')?.value
        })
      });
      ui.accBanner = r.ok ? 'Preferensi akun tersimpan.' : null;
      if (!r.ok) ui.accError = 'Gagal menyimpan preferensi.';
      renderPusatAkun(container, appState, navigate);
    });
  }

  root.ACAccountSubscriptionNotes = { renderPusatAkun };
})(window);
