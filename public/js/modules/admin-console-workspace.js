/* Auto Cuan Complete 11-Subpage Admin Console (6 Task Groups, Batik Tulis Ledger, Fail-Closed Telemetry). */
(function (root) {
  'use strict';

  const nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtRp(n) { return 'Rp ' + nfInt.format(Math.round(Number(n) || 0)); }
  function fmtWib(iso) {
    if (!iso) return '-';
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return String(iso);
    const wib = new Date(ms + 7 * 3600000);
    return `${wib.getUTCFullYear()}-${String(wib.getUTCMonth() + 1).padStart(2, '0')}-${String(wib.getUTCDate()).padStart(2, '0')} ${String(wib.getUTCHours()).padStart(2, '0')}:${String(wib.getUTCMinutes()).padStart(2, '0')} WIB`;
  }

  const TABS = [
    { id: 0, label: 'Ringkasan', group: 'Operasional' },
    { id: 1, label: 'Online', group: 'Operasional' },
    { id: 2, label: 'Persetujuan Akun', group: 'Pengguna & Akses' },
    { id: 3, label: 'Pengguna', group: 'Pengguna & Akses' },
    { id: 4, label: 'Mode Maintenance', group: 'Operasional' },
    { id: 5, label: 'Kupon', group: 'Bisnis & Siaran' },
    { id: 6, label: 'Pengumuman & Telegram', group: 'Bisnis & Siaran' },
    { id: 7, label: 'Pipeline & Data', group: 'Pipeline & Data' },
    { id: 8, label: 'Keamanan & Audit', group: 'Keamanan' },
    { id: 9, label: 'Support Inbox', group: 'Dukungan' },
    { id: 10, label: 'AI Provider & Telegram Support', group: 'Dukungan' }
  ];
  const GROUPS = ['Operasional', 'Pengguna & Akses', 'Bisnis & Siaran', 'Pipeline & Data', 'Keamanan', 'Dukungan'];
  const ALL_DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  const ui = {
    banner: null,
    bannerTone: 'info',
    iaMode: 'grouped',
    secTab: 'security',
    couponSearch: '',
    userSearch: '',
    confirmModal: null,
    couponDrawerData: null,
    maintPreviewOpen: false,
    overviewCache: null
  };

  function formatAdminStatusLabel(code) {
    if (code === 'OPERASIONAL' || code === 'NORMAL' || code === 'OK') return 'Operasional';
    if (code === 'PERLU_PERHATIAN') return 'Perlu Perhatian';
    if (code === 'STALE') return 'Perlu Sinkronisasi';
    if (code === 'UNAVAILABLE' || code === 'DATA_UNAVAILABLE_UPSTREAM') return 'Belum Tersinkron';
    return code || '-';
  }

  async function postAdminAction(payload) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const r = await fetch('/api/workspace/admin-console/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, data };
    } catch (err) {
      clearTimeout(timer);
      return { ok: false, status: 0, data: { message: err?.name === 'AbortError' ? 'Permintaan admin timeout (>10s).' : 'Koneksi konsol terputus.' } };
    }
  }

  function showConfirm(opts) { ui.confirmModal = opts; }

  function mountConfirmDialog(container, appState) {
    if (!ui.confirmModal) return;
    const modal = ui.confirmModal;
    let backdrop = document.getElementById('admConfirmBackdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'admConfirmBackdrop';
      backdrop.className = 'ac-modal-backdrop';
      document.body.appendChild(backdrop);
    }
    backdrop.hidden = false;
    backdrop.innerHTML =
      `<div class="ac-modal-card" role="dialog" aria-modal="true" aria-labelledby="admConfTitle">` +
        `<h2 id="admConfTitle" style="margin:0 0 8px;font-size:1.05rem;">${esc(modal.title)}</h2>` +
        `<p style="margin:0 0 12px;color:var(--ac-ink-2);font-size:0.875rem;">${esc(modal.message)}</p>` +
        (modal.requireWord ? `<div class="ac-field"><label for="admConfWordInp">Ketik: <strong>${esc(modal.requireWord)}</strong></label><input class="ac-input" id="admConfWordInp" placeholder="${esc(modal.requireWord)}"></div>` : '') +
        (modal.requireReasonMin ? `<div class="ac-field"><label for="admConfReasonInp">Alasan wajib (min ${modal.requireReasonMin} karakter)</label><textarea class="ac-textarea" id="admConfReasonInp" rows="2"></textarea></div>` : '') +
        `<div id="admConfErr" style="color:var(--ac-down);font-size:0.82rem;margin-bottom:8px;"></div>` +
        `<div style="display:flex;justify-content:flex-end;gap:8px;">` +
          `<button type="button" class="ac-btn ac-btn-ghost" id="admConfCancel">Batal</button>` +
          `<button type="button" class="ac-btn ac-btn-primary" id="admConfProceed">Konfirmasi</button>` +
        `</div>` +
      `</div>`;
    backdrop.querySelector('#admConfCancel')?.addEventListener('click', () => { ui.confirmModal = null; backdrop.hidden = true; });
    backdrop.querySelector('#admConfProceed')?.addEventListener('click', async () => {
      const payload = { ...(modal.payload || {}) };
      if (modal.requireWord) {
        const w = String(backdrop.querySelector('#admConfWordInp')?.value || '').trim().toUpperCase();
        if (w !== modal.requireWord) { backdrop.querySelector('#admConfErr').textContent = `Harus mengetik '${modal.requireWord}'.`; return; }
      }
      if (modal.requireReasonMin) {
        const rs = String(backdrop.querySelector('#admConfReasonInp')?.value || '').trim();
        if (rs.length < modal.requireReasonMin) { backdrop.querySelector('#admConfErr').textContent = `Alasan minimal ${modal.requireReasonMin} karakter.`; return; }
        payload.reason = rs;
      }
      const res = await postAdminAction(payload);
      ui.confirmModal = null;
      backdrop.hidden = true;
      ui.bannerTone = res.ok ? 'ok' : 'bad';
      ui.banner = res.ok ? (modal.onDone || 'Aksi berhasil dicatat.') : (`Gagal (${res.status}): ${res.data?.message || res.data?.error || 'Ditolak.'}`);
      render(container, appState, { forceRefresh: true });
    });
  }

  function renderRingkasan(body, ov, container, appState) {
    const sum = ov.summary || {};
    const q = ov.quotaSummary || {};
    const cfg = q.configuredCap || {};
    const adv = q.advancedControls || {};
    const vu = q.verifiedUpstream || {};
    const opIssues = Array.isArray(ov.operationalTelemetry?.issues) ? ov.operationalTelemetry.issues : [];

    body.innerHTML =
      `<div class="ac-kpi-grid" style="margin-bottom:14px;">` +
        `<div class="ac-kpi-card"><div class="ac-kpi-label">Pengguna Aktif</div><div class="ac-kpi-num">${sum.activeUsers7d ?? 0}</div><div class="ac-kpi-sub">Online sekarang: <strong>${sum.onlineCount ?? 0}</strong> · Total terdaftar: ${sum.totalUsers ?? 0}</div></div>` +
        `<div class="ac-kpi-card"><div class="ac-kpi-label">Menunggu Persetujuan</div><div class="ac-kpi-num">${sum.pendingApprovals ?? 0}</div><div class="ac-kpi-sub">Akun berstatus pending</div></div>` +
        `<div class="ac-kpi-card"><div class="ac-kpi-label">Status Layanan &amp; Kupon</div><div class="ac-kpi-num" style="font-size:1rem;" title="${esc(q.serviceStatus || 'OPERASIONAL')}">${esc(formatAdminStatusLabel(q.serviceStatus || 'OPERASIONAL'))}</div><div class="ac-kpi-sub">Kupon aktif: ${sum.activeCoupons ?? 0} (${esc(ov.canonicalAuthorities?.coupons || '-')}) · Maintenance: ${sum.maintenanceEnabled ? 'AKTIF' : 'Normal'}</div></div>` +
        `<div class="ac-kpi-card"><div class="ac-kpi-label">Status Keamanan</div><div class="ac-kpi-num" style="font-size:0.96rem;" title="${esc(sum.securityStatus || 'UNAVAILABLE')}">${esc(formatAdminStatusLabel(sum.securityStatus || 'UNAVAILABLE'))}</div><div class="ac-kpi-sub">${esc(sum.securityBanner || '')}</div></div>` +
      `</div>` +

      (opIssues.length
        ? `<div class="ac-disclosure-bar" style="margin-bottom:14px;border-color:var(--ac-down);" data-testid="adm-op-issues"><strong>Peringatan Operasional (${opIssues.length}):</strong> ${opIssues.map((iss) => `[${esc(iss.severity || 'warn')}] ${esc(iss.detail || iss.key || '')}`).join(' | ')}</div>`
        : '') +

      `<section class="ac-panel" style="margin-bottom:14px;">` +
        `<div class="ac-panel-head"><h2>Kuota Stock Arjum (${esc(q.packageName || 'Stock Arjum')})</h2><span class="ac-pill ${q.providerTelemetryStatus === 'LIVE_UPSTREAM' ? 'ac-pill-ok' : (q.providerTelemetryStatus === 'VERIFIED_SYNC' ? 'ac-pill-info' : 'ac-pill-neutral')}">${esc(q.providerTelemetryStatus || 'READ-ONLY')}</span></div>` +
        `<p style="margin:0 0 10px;font-size:0.82rem;color:var(--ac-ink-2);">${esc(q.upstreamReadOnlyNotice || '')}</p>` +
        `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:12px;">` +
          `<div style="padding:10px;border:1px solid var(--ac-border-strong);border-radius:var(--r-sm);background:var(--ac-bg);">` +
            `<div style="font-size:0.72rem;font-weight:700;color:var(--ac-brand);">Batas Efektif Terverifikasi (Upstream / Sync)</div>` +
            `<div style="font-size:1.05rem;font-weight:700;margin:4px 0;">${vu.usedToday != null ? nfInt.format(vu.usedToday) : '0'} / ${vu.limit != null ? nfInt.format(vu.limit) : nfInt.format(q.dailyLimit || 0)}</div>` +
            `<div style="font-size:0.73rem;color:var(--ac-ink-3);">Sumber: ${esc(vu.source || 'Belum tersinkron (memakai batas lokal)')} · API p95: <strong>${sum.apiLatencyP95Ms != null ? sum.apiLatencyP95Ms + ' ms' : 'DATA_UNAVAILABLE'}</strong></div>` +
          `</div>` +
          `<div style="padding:10px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);background:var(--ac-bg);">` +
            `<div style="font-size:0.72rem;font-weight:700;color:var(--ac-ink-2);">Kebijakan Konfigurasi Lokal (config/quota.json)</div>` +
            `<div style="font-size:1.05rem;font-weight:700;margin:4px 0;">Cap: ${nfInt.format(cfg.maxQuota || 0)} · Cadangan: ${nfInt.format(cfg.reserveFloor || 0)}</div>` +
            `<div style="font-size:0.73rem;color:var(--ac-ink-3);">Backfill Hari Kerja: ${nfInt.format(cfg.weekdayBackfill || 0)} · Kedaluwarsa: ${esc(q.packageExpiresAt ? String(q.packageExpiresAt).slice(0, 10) : '-')}</div>` +
          `</div>` +
        `</div>` +
        `<form id="admQuotaForm">` +
          `<div class="ac-quota-grid">` +
            `<section class="ac-panel">` +
              `<h3 style="margin:0 0 8px;font-size:0.95rem;">Kebijakan Kuota Hari Kerja (Sen-Jum)</h3>` +
              `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">` +
                `<div class="ac-field"><label for="qfMaxQuota">Batas Harian Total</label><input class="ac-input ac-num" id="qfMaxQuota" type="number" min="0" value="${cfg.maxQuota ?? 18080}"></div>` +
                `<div class="ac-field"><label for="qfReserveFloor">Cadangan Wajib</label><input class="ac-input ac-num" id="qfReserveFloor" type="number" min="0" value="${cfg.reserveFloor ?? 5000}"></div>` +
                `<div class="ac-field"><label for="qfWeekdayBackfill">Kuota Backfill Hari Kerja</label><input class="ac-input ac-num" id="qfWeekdayBackfill" type="number" min="0" value="${cfg.weekdayBackfill ?? 13000}"></div>` +
              `</div>` +
            `</section>` +
            `<section class="ac-panel">` +
              `<h3 style="margin:0 0 8px;font-size:0.95rem;">Kebijakan Akhir Pekan &amp; Libur Bursa</h3>` +
              `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">` +
                `<div class="ac-field"><label for="qfWeekendBackfill">Backfill Akhir Pekan</label><input class="ac-input ac-num" id="qfWeekendBackfill" type="number" min="0" value="${cfg.weekendBackfill ?? 18080}"></div>` +
                `<div class="ac-field"><label for="qfReserveWeekend">Cadangan Akhir Pekan</label><input class="ac-input ac-num" id="qfReserveWeekend" type="number" min="0" value="${cfg.reserveFloorWeekend ?? 0}"></div>` +
                `<div class="ac-field"><label for="qfHolidayMode">Mode Hari Libur</label><select class="ac-input" id="qfHolidayMode"><option value="AUTO" ${cfg.holidayOverride === 'AUTO' ? 'selected' : ''}>Deteksi Otomatis BEI</option><option value="FORCE_HOLIDAY" ${cfg.holidayOverride === 'FORCE_HOLIDAY' ? 'selected' : ''}>Paksa Libur</option><option value="FORCE_WORKDAY" ${cfg.holidayOverride === 'FORCE_WORKDAY' ? 'selected' : ''}>Paksa Hari Kerja</option></select></div>` +
              `</div>` +
            `</section>` +
          `</div>` +
          `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">` +
            `<label style="font-size:0.82rem;"><input type="checkbox" id="qaKillSwitch" ${adv.emergencyKillSwitch ? 'checked' : ''}> Emergency Kill-Switch Pipa Backfill</label>` +
            `<button type="submit" class="ac-btn ac-btn-primary ac-btn-sm">Simpan Kebijakan Kuota Lokal</button>` +
          `</div>` +
        `</form>` +
      `</section>`;

    body.querySelector('#admQuotaForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const r1 = await postAdminAction({
        action: 'update_quotas',
        maxQuota: Number(body.querySelector('#qfMaxQuota')?.value || 0),
        reserveFloor: Number(body.querySelector('#qfReserveFloor')?.value || 0),
        weekdayBackfill: Number(body.querySelector('#qfWeekdayBackfill')?.value || 0),
        weekendBackfill: Number(body.querySelector('#qfWeekendBackfill')?.value || 0),
        reserveFloorWeekend: Number(body.querySelector('#qfReserveWeekend')?.value || 0),
        holidayOverride: body.querySelector('#qfHolidayMode')?.value || 'AUTO'
      });
      if (r1.ok) {
        await postAdminAction({ action: 'update_quota_advanced', emergencyKillSwitch: Boolean(body.querySelector('#qaKillSwitch')?.checked) });
      }
      ui.bannerTone = r1.ok ? 'ok' : 'bad';
      ui.banner = r1.ok ? 'Kebijakan kuota & proteksi cadangan disimpan.' : (r1.data?.message || 'Gagal memperbarui kuota.');
      render(container, appState);
    });
  }

  async function render(container, appState, opts) {
    const activeTab = Number.isInteger(appState.adminTab) && appState.adminTab >= 0 && appState.adminTab < TABS.length ? appState.adminTab : 0;
    const activeMeta = TABS[activeTab] || TABS[0];
    const visibleTabs = ui.iaMode === 'grouped' ? TABS.filter((t) => t.group === activeMeta.group) : TABS;
    const bannerCls = ui.bannerTone === 'bad' ? 'ac-pill-bad' : (ui.bannerTone === 'ok' ? 'ac-pill-ok' : 'ac-pill-info');

    container.innerHTML =
      `<div data-testid="module-admin-console">` +
        `<div class="ac-editorial-head">` +
          `<div><h1>Konsol Admin Auto Cuan</h1><p class="ac-editorial-sub">Operasional 11 sub-halaman: pengguna, kupon, kuota Stock Arjum, pipeline EOD, keamanan, support inbox, &amp; AI CS.</p></div>` +
          `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">` +
            `<button type="button" class="ac-btn ac-btn-sm ${ui.iaMode === 'grouped' ? 'ac-btn-primary' : 'ac-btn-ghost'}" data-adm-ia="grouped">Mode Terkelompok</button>` +
            `<button type="button" class="ac-btn ac-btn-sm ${ui.iaMode === 'compact' ? 'ac-btn-primary' : 'ac-btn-ghost'}" data-adm-ia="compact">Semua Tab (11)</button>` +
            `<button type="button" class="ac-btn ac-btn-sm ac-btn-ghost" id="admRefreshBtn" title="Muat ulang data konsol admin">Segarkan</button>` +
          `</div>` +
        `</div>` +
        (ui.banner ? `<div class="ac-banner-warn" style="margin-bottom:12px;" data-testid="adm-banner"><span class="ac-pill ${bannerCls}" style="margin-right:8px;">${ui.bannerTone === 'bad' ? 'DITOLAK' : 'INFO'}</span>${esc(ui.banner)}</div>` : '') +
        (ui.iaMode === 'grouped'
          ? `<div class="ac-admin-group-bar" role="group" aria-label="Kelompok Tugas Admin">${GROUPS.map((g) => `<button type="button" class="ac-admin-group-pill" data-adm-grp="${esc(g)}" aria-pressed="${activeMeta.group === g}">${esc(g)}</button>`).join('')}</div>`
          : '') +
        `<div class="ac-tabs-row ${ui.iaMode === 'compact' ? 'ac-admin-tabs-all' : ''}" role="tablist" aria-label="Sub-tab Konsol Admin" style="flex-wrap:wrap;">` +
          visibleTabs.map((t) => `<button type="button" class="ac-tab-btn" role="tab" data-adm-tab="${t.id}" aria-selected="${activeTab === t.id}">${esc(t.label)}</button>`).join('') +
        `</div>` +
        `<div id="adminTabBody">${ui.overviewCache ? '' : '<section class="ac-panel">Memuat data konsol admin...</section>'}</div>` +
      `</div>`;

    container.querySelector('#admRefreshBtn')?.addEventListener('click', () => { ui.overviewCache = null; render(container, appState, { forceRefresh: true }); });
    container.querySelectorAll('[data-adm-ia]').forEach((b) => b.addEventListener('click', () => { ui.iaMode = b.getAttribute('data-adm-ia'); render(container, appState); }));
    container.querySelectorAll('[data-adm-grp]').forEach((b) => b.addEventListener('click', () => {
      const grp = b.getAttribute('data-adm-grp');
      const first = TABS.find((t) => t.group === grp);
      if (first) appState.adminTab = first.id;
      ui.banner = null;
      render(container, appState);
    }));
    container.querySelectorAll('[data-adm-tab]').forEach((b) => b.addEventListener('click', () => {
      appState.adminTab = Number(b.getAttribute('data-adm-tab'));
      ui.banner = null;
      render(container, appState);
    }));

    const body = container.querySelector('#adminTabBody');
    if (activeTab === 9 && root.ACSupportCenter?.renderAdminSupportInbox) {
      await root.ACSupportCenter.renderAdminSupportInbox(body, appState);
      return;
    }
    if (activeTab === 10 && root.ACSupportCenter?.renderAdminAiManager) {
      await root.ACSupportCenter.renderAdminAiManager(body, appState);
      return;
    }

    let ov = (!opts?.forceRefresh && ui.overviewCache) ? ui.overviewCache : null;
    if (!ov) {
      const res = await fetch('/api/workspace/admin-console/overview');
      if (!res.ok) {
        body.innerHTML = `<section class="ac-panel"><h2>Akses Admin Diperlukan</h2><p>Status server: ${res.status} (hanya Administrator aktif).</p></section>`;
        return;
      }
      ov = await res.json();
      ui.overviewCache = ov;
    }
    const d = ov.data || {};

    if (activeTab === 0) renderRingkasan(body, ov, container, appState);
    else if (activeTab === 1) {
      const onlinePayload = d.onlineUsers || {};
      const list = Array.isArray(onlinePayload) ? onlinePayload : (onlinePayload.rows || []);
      const oSum = onlinePayload.summary || {};
      body.innerHTML = `<section class="ac-panel"><div class="ac-panel-head"><h2>Sesi Online (${list.length})</h2>` +
        `<div style="display:flex;gap:8px;flex-wrap:wrap;font-size:0.78rem;">` +
          `<span class="ac-pill ac-pill-ok">Online: ${oSum.online_now ?? list.filter((u) => u.status_code === 'online').length}</span>` +
          `<span class="ac-pill ac-pill-info">Aktif 15m: ${oSum.active_15m ?? list.length}</span>` +
          `<span class="ac-pill ac-pill-neutral">Hari Ini: ${oSum.today ?? list.length}</span>` +
        `</div></div>` +
        (list.length
          ? `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Username</th><th>Peran</th><th>Halaman</th><th>Perangkat</th><th>Durasi</th><th>Status</th></tr></thead><tbody>` +
              list.map((u) => `<tr><td><strong>${esc(u.username)}</strong></td><td>${esc(u.role)}</td><td><code>${esc(u.page)}</code></td><td>${esc(u.device)}</td><td>${esc(u.session_duration || '-')}</td><td><span class="ac-pill ${u.status_code === 'online' ? 'ac-pill-ok' : 'ac-pill-neutral'}">${esc(u.status_label || u.status || 'Online')}</span></td></tr>`).join('') +
            `</tbody></table></div>`
          : `<p>Belum ada sesi pengguna online aktif.</p>`) + `</section>`;
    } else if (activeTab === 2) {
      const pend = d.pendingAccounts || [];
      body.innerHTML = `<section class="ac-panel"><div class="ac-panel-head"><h2>Antrean Persetujuan Akun (${pend.length})</h2></div>` +
        (pend.length
          ? `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Username</th><th>Email</th><th>Telegram</th><th>Status</th><th>Aksi</th></tr></thead><tbody>` +
              pend.map((a) => `<tr><td><strong>${esc(a.username)}</strong></td><td>${esc(a.email)}</td><td>${a.telegramSubmitted ? 'Terverifikasi' : 'Belum'}</td><td><span class="ac-pill ac-pill-neutral">${esc(a.status)}</span></td><td><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" data-adm-app="${esc(a.id)}" ${a.status !== 'PENDING' ? 'disabled' : ''}>Setujui</button> <button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-adm-rej="${esc(a.id)}" ${a.status !== 'PENDING' ? 'disabled' : ''}>Tolak</button></td></tr>`).join('') +
            `</tbody></table></div>`
          : `<p>Tidak ada akun menunggu persetujuan saat ini.</p>`) + `</section>`;
      body.querySelectorAll('[data-adm-app]').forEach((b) => b.addEventListener('click', async () => {
        const r = await postAdminAction({ action: 'approve_account', accountId: b.getAttribute('data-adm-app') });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'Akun disetujui.' : (r.data?.message || 'Gagal.');
        render(container, appState);
      }));
      body.querySelectorAll('[data-adm-rej]').forEach((b) => b.addEventListener('click', async () => {
        const r = await postAdminAction({ action: 'reject_account', accountId: b.getAttribute('data-adm-rej') });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'Akun ditolak.' : (r.data?.message || 'Gagal.');
        render(container, appState);
      }));
    } else if (activeTab === 3) {
      const q = ui.userSearch.trim().toLowerCase();
      const users = (d.users || []).filter((u) => !q || `${u.username} ${u.email} ${u.role}`.toLowerCase().includes(q));
      body.innerHTML = `<section class="ac-panel"><div class="ac-panel-head"><h2>Direktori Pengguna (${users.length})</h2><input class="ac-input" id="admUsrSearch" value="${esc(ui.userSearch)}" placeholder="Cari username/email..." style="width:200px;"></div>` +
        `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Username</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>` +
          users.map((u) => `<tr><td><strong>${esc(u.username)}</strong>${u.lastStatusReason ? '<div style="font-size:0.72rem;color:var(--ac-ink-3);">' + esc(u.lastStatusReason) + '</div>' : ''}</td><td>${esc(u.email)}</td><td><span class="ac-pill ac-pill-info">${esc(u.role)}</span></td><td><span class="ac-pill ${u.status === 'ACTIVE' ? 'ac-pill-ok' : 'ac-pill-bad'}">${esc(u.status)}</span></td><td>${u.isAdmin ? '<span style="font-size:0.75rem;color:var(--ac-ink-3);">Dilindungi</span>' : `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-adm-blk="${esc(u.id)}" data-adm-nm="${esc(u.username)}" data-adm-st="${esc(u.status)}">${u.status === 'ACTIVE' ? 'Blokir' : 'Aktifkan'}</button>`}</td></tr>`).join('') +
        `</tbody></table></div></section>`;
      body.querySelector('#admUsrSearch')?.addEventListener('change', (e) => { ui.userSearch = e.target.value; render(container, appState); });
      body.querySelectorAll('[data-adm-blk]').forEach((b) => b.addEventListener('click', () => {
        const word = b.getAttribute('data-adm-st') === 'ACTIVE' ? 'BLOKIR' : 'AKTIFKAN';
        showConfirm({
          title: `${word} Akun ${b.getAttribute('data-adm-nm')}`,
          message: `Ketik '${word}' dan alasan minimal 10 karakter.`,
          requireWord: word,
          requireReasonMin: 10,
          payload: { action: 'toggle_user_status', userId: b.getAttribute('data-adm-blk') }
        });
        mountConfirmDialog(container, appState);
      }));
    } else if (activeTab === 4) {
      const m = d.maintenance || {};
      body.innerHTML = `<section class="ac-panel"><div class="ac-panel-head"><h2>Mode Maintenance Terjadwal</h2><span class="ac-pill ${m.enabled ? 'ac-pill-bad' : 'ac-pill-ok'}">${m.enabled ? 'AKTIF' : 'NORMAL'}</span></div>` +
        `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:620px;margin-bottom:10px;">` +
          `<div class="ac-field"><label for="admMaintStart">Waktu Mulai</label><input class="ac-input" id="admMaintStart" type="datetime-local" value="${esc(m.startsAt || '')}"></div>` +
          `<div class="ac-field"><label for="admMaintEnd">Estimasi Selesai</label><input class="ac-input" id="admMaintEnd" type="datetime-local" value="${esc(m.endsAt || '')}"></div>` +
        `</div>` +
        `<div class="ac-field" style="max-width:620px;"><label for="admMaintMsg">Pesan Banner Maintenance</label><textarea class="ac-textarea" id="admMaintMsg" rows="2">${esc(m.message || '')}</textarea></div>` +
        `<button type="button" class="ac-btn ac-btn-primary" id="admToggleMaintBtn">${m.enabled ? 'Matikan Maintenance' : 'Aktifkan Maintenance'}</button></section>`;
      body.querySelector('#admToggleMaintBtn')?.addEventListener('click', async () => {
        const r = await postAdminAction({
          action: 'toggle_maintenance',
          enabled: !Boolean(m.enabled),
          message: body.querySelector('#admMaintMsg')?.value || '',
          startsAt: body.querySelector('#admMaintStart')?.value || null,
          endsAt: body.querySelector('#admMaintEnd')?.value || null
        });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'Status maintenance diperbarui.' : (r.data?.message || 'Gagal.');
        render(container, appState);
      });
    } else if (activeTab === 5) {
      const coupons = ov.coupons || [];
      const isSupaMode = ov.storageMode === 'supabase';
      body.innerHTML = `<div class="ac-split-55-45">` +
        `<section class="ac-panel"><div class="ac-panel-head"><div><h2>Daftar Kupon / Voucher (${coupons.length})</h2><div style="font-size:0.74rem;color:var(--ac-ink-3);">Sumber kanonik: <code>${esc(ov.canonicalAuthorities?.coupons || '-')}</code> (${esc(ov.couponSourceStatus || '-')})</div></div></div>` +
          (ov.couponSourceStatus === 'DB_ERROR' || ov.couponSourceStatus === 'DB_UNAVAILABLE'
            ? `<div class="ac-disclosure-bar" style="border-color:var(--ac-down);margin-bottom:10px;">Koneksi ke tabel voucher Supabase bermasalah (${esc(ov.couponSourceStatus)}). Sistem gagal-tertutup dan tidak menampilkan kupon lokal palsu.</div>`
            : '') +
          `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Kode / Hint</th><th>Paket / Diskon</th><th>Kuota</th><th>Status</th><th>Aksi</th></tr></thead><tbody>` +
            (coupons.length
              ? coupons.map((c) => `<tr><td><code>${esc(c.code)}</code></td><td>${esc(c.label)}</td><td>${c.used || 0}/${c.unlimited ? 'Tak Terbatas' : c.maxRedemptions}</td><td><span class="ac-pill ${c.effectiveStatus === 'AKTIF' ? 'ac-pill-ok' : 'ac-pill-neutral'}">${esc(c.effectiveStatus)}</span></td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-adm-cpn="${esc(c.id || c.code)}" data-adm-cpn-id="${esc(c.id || '')}" data-adm-cpn-code="${esc(c.code)}">${c.active ? 'Nonaktifkan' : 'Aktifkan'}</button></td></tr>`).join('')
              : `<tr><td colspan="5" style="text-align:center;color:var(--ac-ink-3);padding:14px;">Belum ada kupon/voucher pada sumber kanonik ini.</td></tr>`) +
          `</tbody></table></div>` +
        `</section>` +
        `<section class="ac-panel"><h2>Buat ${isSupaMode ? 'Voucher Langganan (Supabase)' : 'Kupon Baru'}</h2><form id="admCpnForm" style="display:flex;flex-direction:column;gap:8px;">` +
          `<div class="ac-field"><label for="cpnCode">Kode Voucher (min 6 karakter)</label><input class="ac-input" id="cpnCode" placeholder="PROMO2026" required></div>` +
          (isSupaMode
            ? `<div class="ac-field"><label for="cpnPlanCode">Paket Langganan</label><select class="ac-input" id="cpnPlanCode"><option value="PREMIUM_1_MONTH">Premium 1 Bulan (30 hr)</option><option value="PREMIUM_2_MONTHS">Premium 2 Bulan (60 hr)</option><option value="PREMIUM_3_MONTHS">Premium 3 Bulan (90 hr)</option><option value="LIFETIME">Lifetime</option></select></div>`
            : `<div class="ac-field"><label for="cpnType">Tipe Diskon</label><select class="ac-input" id="cpnType"><option value="PERCENT">Persentase (%)</option><option value="NOMINAL_IDR">Nominal Rupiah</option><option value="LIFETIME_FREE">Gratis Lifetime</option></select></div>` +
              `<div class="ac-field"><label for="cpnVal">Nilai Diskon</label><input class="ac-input ac-num" id="cpnVal" type="number" value="25"></div>`) +
          `<div class="ac-field"><label for="cpnMax">Kuota Maksimal</label><input class="ac-input ac-num" id="cpnMax" type="number" value="50"></div>` +
          `<button type="submit" class="ac-btn ac-btn-primary">Simpan ${isSupaMode ? 'Voucher' : 'Kupon'}</button>` +
        `</form></section></div>`;
      body.querySelectorAll('[data-adm-cpn]').forEach((b) => b.addEventListener('click', async () => {
        const r = await postAdminAction({
          action: 'toggle_coupon',
          id: b.getAttribute('data-adm-cpn-id') || undefined,
          code: b.getAttribute('data-adm-cpn-code')
        });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'Status kupon diperbarui.' : (r.data?.message || 'Gagal.');
        render(container, appState);
      }));
      body.querySelector('#admCpnForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await postAdminAction({
          action: 'create_coupon',
          code: body.querySelector('#cpnCode')?.value,
          planCode: body.querySelector('#cpnPlanCode')?.value,
          discountType: body.querySelector('#cpnType')?.value,
          discountValue: Number(body.querySelector('#cpnVal')?.value || 25),
          maxRedemptions: Number(body.querySelector('#cpnMax')?.value || 50)
        });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'Kupon / voucher tersimpan.' : (r.data?.message || 'Gagal.');
        render(container, appState);
      });
    } else if (activeTab === 6) {
      const tg = d.telegramOps || {};
      body.innerHTML = `<div class="ac-split-55-45">` +
        `<section class="ac-panel"><h2>Siaran Telegram &amp; Pengumuman</h2>` +
          `<p style="font-size:0.84rem;color:var(--ac-ink-2);">Jadwal Top 5: <strong>${esc(tg.scheduledTimeWib || '21:20')} WIB</strong> · Dry-Run terakhir: ${esc(fmtWib(tg.lastDryRunAt))}</p>` +
          `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="admRunDryTgBtn" style="margin-bottom:12px;">Catat Uji Kering Siaran (0 Kiriman)</button>` +
          (d.announcements || []).map((a) => `<div style="padding:8px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);margin-bottom:6px;display:flex;justify-content:space-between;gap:8px;"><div><strong>${esc(a.title)}</strong><div>${esc(a.message)}</div></div><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-adm-del-ann="${esc(a.id)}">Hapus</button></div>`).join('') +
        `</section>` +
        `<section class="ac-panel"><h2>Buat Pengumuman In-App</h2><form id="admAnnForm" style="display:flex;flex-direction:column;gap:8px;"><div class="ac-field"><label for="annTitle">Judul</label><input class="ac-input" id="annTitle" required></div><div class="ac-field"><label for="annMsg">Pesan</label><textarea class="ac-textarea" id="annMsg" rows="3" required></textarea></div><button type="submit" class="ac-btn ac-btn-primary">Simpan Pengumuman</button></form></section></div>`;
      body.querySelector('#admRunDryTgBtn')?.addEventListener('click', async () => { await postAdminAction({ action: 'run_telegram_dryrun' }); render(container, appState); });
      body.querySelectorAll('[data-adm-del-ann]').forEach((b) => b.addEventListener('click', async () => { await postAdminAction({ action: 'delete_announcement', id: b.getAttribute('data-adm-del-ann') }); render(container, appState); }));
      body.querySelector('#admAnnForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await postAdminAction({ action: 'create_announcement', title: body.querySelector('#annTitle')?.value, message: body.querySelector('#annMsg')?.value });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'Pengumuman diterbitkan.' : (r.data?.message || 'Gagal.');
        render(container, appState);
      });
    } else if (activeTab === 7) {
      const comp = ov.completenessSummary?.categories || [];
      const healthCats = ov.dataHealth?.categories || [];
      const fresh = ov.datasetFreshness || {};
      const fc = ov.backfillForecast?.dailyTable || [];
      const col = ov.scheduleCollisions || [];
      const compGenAt = ov.completenessSummary?.generatedAt || null;
      const candleCat = healthCats.find((c) => c.id === 'candle_eod_volume') || {};
      const fundCat = healthCats.find((c) => c.id === 'fundamental' || /fundamental/i.test(c.name || '')) || {};
      const fundCount = fundCat.metrics?.fundamental_count ?? fundCat.metrics?.complete_count ?? candleCat.metrics?.total_universe ?? 0;
      const candleMaxDate = candleCat.metrics?.latest_candle_date || '-';
      const candleRowsTotal = candleCat.metrics?.total_candles ?? 0;

      body.innerHTML =
        `<section class="ac-panel" style="margin-bottom:14px;" id="admSpUploadPanel" data-testid="adm-sp-upload-panel">` +
          `<div class="ac-panel-head"><div><h2>Struktur Pasar &amp; Free Float (Upload KSEI / Lampiran BEI)</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">Memisahkan tegas data kepemilikan KSEI (.json) dan lampiran Free Float resmi BEI (.json / .csv) dengan validasi, pratinjau diff, dan rollback.</div></div><span class="ac-pill ac-pill-info" id="admSpMetaPill">Memuat metadata...</span></div>` +
          `<div id="admSpCurrentMeta" style="font-size:0.8rem;color:var(--ac-ink-2);margin-bottom:10px;">Memeriksa status KSEI dan override BEI...</div>` +
          `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-bottom:10px;">` +
            `<div class="ac-field"><label for="admSpSourceType">Jenis Sumber Data</label><select class="ac-select" id="admSpSourceType"><option value="ksei_json">A. Kepemilikan KSEI (.json)</option><option value="bei_free_float">B. Lampiran Free Float BEI (.json/.csv)</option></select></div>` +
            `<div class="ac-field"><label for="admSpAsOf">Tanggal Sumber (YYYY-MM-DD)</label><input class="ac-input" id="admSpAsOf" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>` +
            `<div class="ac-field"><label for="admSpSourceName">Keterangan / No. Pengumuman</label><input class="ac-input" id="admSpSourceName" placeholder="mis. KSEI 30 Okt 2026 / BEI Peng-..."></div>` +
            `<div class="ac-field"><label for="admSpFileInp">Pilih Berkas (.json / .csv, maks 15 MB)</label><input class="ac-input" id="admSpFileInp" type="file" accept=".json,.csv,application/json,text/csv"></div>` +
          `</div>` +
          `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">` +
            `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="admSpPreviewBtn">1. Validasi &amp; Pratinjau</button>` +
            `<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="admSpApplyBtn" disabled>2. Terapkan Pembaruan</button>` +
            `<span id="admSpFileInfo" style="font-size:0.76rem;color:var(--ac-ink-3);">Belum ada berkas dipilih.</span>` +
          `</div>` +
          `<div id="admSpPreviewResult" style="margin-bottom:10px;"></div>` +
          `<div id="admSpRollbackArea" style="border-top:1px solid var(--ac-border-hairline);padding-top:10px;font-size:0.8rem;"></div>` +
        `</section>` +

        `<section class="ac-panel" style="margin-bottom:14px;" data-testid="adm-sqlite-health-panel"><div class="ac-panel-head"><div><h2>Kesehatan Data SQLite Aktual (${healthCats.length} Kategori)</h2><div style="font-size:0.76rem;color:var(--ac-ink-3);">Sumber langsung dari SQLite &amp; cache bursa. Fundamental: ${nfInt.format(fundCount)} emiten · Histori harian s.d. ${esc(candleMaxDate)} (${nfInt.format(candleRowsTotal)} baris).</div></div></div>` +
          (healthCats.length
            ? `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Kategori</th><th>Status</th><th>Rincian Aktual</th></tr></thead><tbody>` +
                healthCats.map((h) => `<tr><td><strong>${esc(h.name)}</strong></td><td><span class="ac-pill ${h.status_code === 'ok' ? 'ac-pill-ok' : (h.status_code === 'warn' ? 'ac-pill-warn' : 'ac-pill-neutral')}">${esc(h.status_label || h.status_code)}</span></td><td style="font-size:0.78rem;">${esc(h.details || '-')}</td></tr>`).join('') +
              `</tbody></table></div>`
            : `<p style="color:var(--ac-ink-3);">Statistik inspeksi SQLite tidak tersedia pada mode terisolasi ini.</p>`) +
        `</section>` +

        `<section class="ac-panel" style="margin-bottom:14px;"><div class="ac-panel-head"><div><h2>Snapshot Arsip completeness/latest.json (${comp.length} Kategori)</h2><div style="font-size:0.76rem;color:var(--ac-ink-3);">Waktu dibuat arsip: <strong>${esc(fmtWib(compGenAt))}</strong> (snapshot statistik backfill historis; bukan pengganti tabel kesehatan SQLite aktual di atas).</div></div></div>` +
          (comp.length
            ? `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Kategori</th><th class="ac-num">Terisi (Arsip)</th><th class="ac-num">Kosong/Stale (Arsip)</th></tr></thead><tbody>` +
                comp.map((c) => `<tr><td><strong>${esc(c.name)}</strong></td><td class="ac-num">${nfInt.format(c.filled ?? c.fresh ?? c.done ?? c.emitens ?? 0)}</td><td class="ac-num">${nfInt.format(c.missing ?? c.stale ?? c.pending ?? 0)}</td></tr>`).join('') +
              `</tbody></table></div>`
            : `<p>Berkas completeness/latest.json tidak ditemukan di jalur aktif.</p>`) +
        `</section>` +
        `<section class="ac-panel"><div class="ac-panel-head"><h2>Jadwal Pipeline (${(d.jobs || []).length} Job) &amp; Bentrok (${col.length})</h2></div>` +
          `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Job Pipeline</th><th>Jam WIB</th><th>Hari</th><th>5 Jadwal Berikutnya</th><th>Aksi</th></tr></thead><tbody>` +
            (d.jobs || []).map((j) => `<tr><td><strong>${esc(j.name)}</strong></td><td><input class="ac-input ac-num" style="width:76px;" data-job-time="${esc(j.id)}" value="${esc(j.timeWib)}"></td><td>${esc((j.days || []).join(', '))}</td><td style="font-size:0.72rem;">${(j.nextRuns || []).slice(0, 3).map(esc).join('<br>')}</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-job-save="${esc(j.id)}">Simpan</button></td></tr>`).join('') +
          `</tbody></table></div>` +
          (fc.length ? `<div style="margin-top:10px;font-size:0.8rem;color:var(--ac-ink-2);">Prakiraan Backfill Sisa: <strong>${nfInt.format(ov.backfillForecast.remainingRequests || 0)}</strong> req · Perkiraan selesai: <strong>${esc(ov.backfillForecast.finishDate || '-')}</strong></div>` : '') +
        `</section>`;

      let loadedFileText = null;
      let loadedFilename = '';
      const spPreviewBox = body.querySelector('#admSpPreviewResult');
      const spApplyBtn = body.querySelector('#admSpApplyBtn');
      const refreshSpMeta = async () => {
        try {
          const mr = await fetch('/api/admin/struktur-pasar/meta');
          if (!mr.ok) return;
          const mj = await mr.json();
          const km = mj.meta || {};
          const bm = mj.beiOverrides || {};
          const metaPill = body.querySelector('#admSpMetaPill');
          const curMeta = body.querySelector('#admSpCurrentMeta');
          const rbArea = body.querySelector('#admSpRollbackArea');
          if (metaPill) metaPill.textContent = `KSEI ${km.as_of || '-'} · ${nfInt.format(km.ticker_count || 0)} emiten`;
          if (curMeta) {
            curMeta.innerHTML =
              `<strong>KSEI Aktif:</strong> ${esc(km.filename || km.active_file || '-')} (${esc(km.as_of || '-')}, ${nfInt.format(km.ticker_count || 0)} emiten, ${nfInt.format(km.shareholder_rows || 0)} baris pemegang saham, oleh ${esc(km.uploaded_by || '-')})<br>` +
              `<strong>Override BEI Resmi Aktif:</strong> ${nfInt.format(bm.count || 0)} emiten${bm.updated_at ? ' (diperbarui ' + esc(fmtWib(bm.updated_at)) + ')' : ''}`;
          }
          if (rbArea) {
            const kBackups = Array.isArray(km.backups) ? km.backups : [];
            const bBackups = Array.isArray(bm.backups) ? bm.backups : [];
            rbArea.innerHTML =
              `<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">` +
                `<span>Backup Tersedia: KSEI (${kBackups.length}), BEI Override (${bBackups.length})</span>` +
                (kBackups.length
                  ? `<select class="ac-select" id="admSpRollbackKseiSel" style="width:260px;">${kBackups.map((bk) => `<option value="${esc(bk.filename)}">${esc(bk.filename)} (${Math.round((bk.sizeBytes || 0) / 1024)} KB)</option>`).join('')}</select><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="admSpRollbackKseiBtn">Rollback KSEI</button>`
                  : '') +
                (bBackups.length
                  ? `<select class="ac-select" id="admSpRollbackBeiSel" style="width:240px;">${bBackups.map((bk) => `<option value="${esc(bk.filename)}">${esc(bk.filename)}</option>`).join('')}</select><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="admSpRollbackBeiBtn">Rollback BEI</button>`
                  : '') +
              `</div>`;
            rbArea.querySelector('#admSpRollbackKseiBtn')?.addEventListener('click', async () => {
              const fn = rbArea.querySelector('#admSpRollbackKseiSel')?.value;
              if (!fn) return;
              const rr = await fetch('/api/admin/struktur-pasar/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rollback', sourceType: 'ksei_json', backupFilename: fn }) });
              const rd = await rr.json().catch(() => ({}));
              ui.bannerTone = rr.ok ? 'ok' : 'bad';
              ui.banner = rd.message || rd.error || 'Rollback KSEI selesai.';
              render(container, appState);
            });
            rbArea.querySelector('#admSpRollbackBeiBtn')?.addEventListener('click', async () => {
              const fn = rbArea.querySelector('#admSpRollbackBeiSel')?.value;
              if (!fn) return;
              const rr = await fetch('/api/admin/struktur-pasar/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rollback', sourceType: 'bei_free_float', backupFilename: fn }) });
              const rd = await rr.json().catch(() => ({}));
              ui.bannerTone = rr.ok ? 'ok' : 'bad';
              ui.banner = rd.message || rd.error || 'Rollback BEI selesai.';
              render(container, appState);
            });
          }
        } catch (_) {}
      };
      refreshSpMeta();

      body.querySelector('#admSpFileInp')?.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        loadedFilename = file.name;
        if (file.size > 15 * 1024 * 1024) {
          body.querySelector('#admSpFileInfo').textContent = 'File terlalu besar (> 15 MB).';
          loadedFileText = null;
          if (spApplyBtn) spApplyBtn.disabled = true;
          return;
        }
        loadedFileText = await file.text();
        body.querySelector('#admSpFileInfo').textContent = `${file.name} (${Math.round(file.size / 1024)} KB) siap divalidasi.`;
        if (spApplyBtn) spApplyBtn.disabled = true;
      });

      const sendSpUpload = async (actionMode) => {
        if (!loadedFileText) {
          if (spPreviewBox) spPreviewBox.innerHTML = '<div style="color:var(--ac-down);font-size:0.82rem;">Pilih file .json atau .csv terlebih dahulu.</div>';
          return;
        }
        const sourceType = body.querySelector('#admSpSourceType')?.value || 'ksei_json';
        const asOf = body.querySelector('#admSpAsOf')?.value || '';
        const source = body.querySelector('#admSpSourceName')?.value || '';
        const resUp = await fetch('/api/admin/struktur-pasar/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: actionMode,
            sourceType,
            filename: loadedFilename,
            as_of: asOf || undefined,
            source: source || undefined,
            payload: loadedFileText
          })
        });
        const dataUp = await resUp.json().catch(() => ({}));
        if (!resUp.ok) {
          if (spPreviewBox) spPreviewBox.innerHTML = `<div class="ac-disclosure-bar" style="border-color:var(--ac-down);">Validasi ditolak: ${esc(dataUp.error || dataUp.message || 'Skema tidak sesuai')}</div>`;
          return;
        }
        if (actionMode === 'preview' && dataUp.preview) {
          const p = dataUp.preview;
          const diag = p.diagnostics || {};
          const diffs = Array.isArray(p.diff_sample) ? p.diff_sample : [];
          if (spApplyBtn) spApplyBtn.disabled = false;
          if (spPreviewBox) {
            spPreviewBox.innerHTML =
              `<div style="padding:10px;border:1px solid var(--ac-border-strong);border-radius:var(--r-sm);background:var(--ac-bg);font-size:0.8rem;">` +
                `<div><strong>Hasil Validasi (${esc(sourceType)}):</strong> ${nfInt.format(p.ticker_count || 0)} emiten · ${nfInt.format(p.shareholder_rows || p.ticker_count || 0)} baris · Tanggal: <code>${esc(p.as_of || '-')}</code></div>` +
                `<div style="margin-top:4px;color:var(--ac-ink-2);">Duplikat kode: <strong>${diag.duplicateCount || 0}</strong> · Kode tidak valid: <strong>${diag.invalidTickerCount || 0}</strong> · Nilai % tidak valid (&lt;0 / &gt;100): <strong>${diag.invalidValueCount || 0}</strong> · Emiten berubah FF%: <strong>${p.changed_free_float_count ?? diffs.length}</strong> · Emiten aktif tidak tercakup: <strong>${p.missing_tickers_count ?? 0}</strong></div>` +
                (diffs.length
                  ? `<div class="ac-data-grid-wrap" style="max-height:180px;margin-top:8px;"><table class="ac-data-grid is-compact"><thead><tr><th>Emiten</th><th>Status</th><th class="ac-num">Sebelum</th><th class="ac-num">Sesudah</th><th class="ac-num">Selisih</th></tr></thead><tbody>` +
                      diffs.slice(0, 15).map((df) => `<tr><td><strong>${esc(df.ticker)}</strong></td><td>${esc(df.status)}</td><td class="ac-num">${df.beforeFf != null ? df.beforeFf + '%' : '-'}</td><td class="ac-num">${df.afterFf != null ? df.afterFf + '%' : '-'}</td><td class="ac-num">${df.deltaFf != null ? (df.deltaFf > 0 ? '+' : '') + df.deltaFf + '%' : '-'}</td></tr>`).join('') +
                    `</tbody></table></div>`
                  : '') +
              `</div>`;
          }
        } else if (actionMode === 'apply') {
          ui.bannerTone = 'ok';
          ui.banner = dataUp.message || 'Pembaruan Struktur Pasar berhasil diterapkan.';
          render(container, appState);
        }
      };

      body.querySelector('#admSpPreviewBtn')?.addEventListener('click', () => sendSpUpload('preview'));
      body.querySelector('#admSpApplyBtn')?.addEventListener('click', () => sendSpUpload('apply'));

      body.querySelectorAll('[data-job-save]').forEach((b) => b.addEventListener('click', async () => {
        const jid = b.getAttribute('data-job-save');
        const r = await postAdminAction({ action: 'update_schedule_job', jobId: jid, timeWib: body.querySelector(`[data-job-time="${jid}"]`)?.value });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'Jadwal job diperbarui.' : 'Gagal.';
        render(container, appState);
      }));
    } else if (activeTab === 8) {
      const sec = ov.securityTelemetry || {};
      const m24 = sec.metrics24h || {};
      body.innerHTML =
        `<div class="ac-tabs-row" role="tablist"><button type="button" class="ac-tab-btn" role="tab" data-sec-sub="security" aria-selected="${ui.secTab === 'security'}">Telemetri Keamanan (${esc(sec.status || 'UNAVAILABLE')})</button><button type="button" class="ac-tab-btn" role="tab" data-sec-sub="audit" aria-selected="${ui.secTab === 'audit'}">Log Audit Admin (${(d.auditLogs || []).length})</button></div>` +
        (ui.secTab === 'security'
          ? `<section class="ac-panel" style="margin-bottom:14px;"><div class="ac-panel-head"><h2>${esc(sec.banner || 'Status Keamanan')}</h2><span class="ac-pill ${sec.available ? 'ac-pill-ok' : 'ac-pill-neutral'}">${esc(sec.status || 'UNAVAILABLE')}</span></div>` +
              `<div class="ac-kpi-grid" style="margin-bottom:12px;"><div class="ac-kpi-card"><div class="ac-kpi-label">Bot Blocked (24j)</div><div class="ac-kpi-num">${m24.botBlocked ?? 0}</div></div><div class="ac-kpi-card"><div class="ac-kpi-label">Login Gagal Diblokir</div><div class="ac-kpi-num">${m24.loginFailedBlocked ?? 0}</div></div><div class="ac-kpi-card"><div class="ac-kpi-label">Blokir IP Aktif</div><div class="ac-kpi-num">${(d.blockedIps || []).length}</div></div></div>` +
              `<form id="admBlkIpForm" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;"><input class="ac-input" id="blkIpInp" placeholder="IP (mis. 203.0.113.5)" style="width:170px;"><input class="ac-input" id="blkReasonInp" placeholder="Alasan minimal 10 karakter" style="flex:1;"><button type="submit" class="ac-btn ac-btn-primary ac-btn-sm">Blokir IP</button></form>` +
              `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>IP</th><th>Alasan</th><th>Aksi</th></tr></thead><tbody>` +
                (d.blockedIps || []).map((b) => `<tr><td><code>${esc(b.ip)}</code></td><td>${esc(b.reason)}</td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-adm-unblk="${esc(b.ip)}">Buka Blokir</button></td></tr>`).join('') +
              `</tbody></table></div></section>`
          : `<section class="ac-panel"><h2>Log Audit Aksi Admin (Append-Only)</h2><div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Target</th><th>Detail</th></tr></thead><tbody>` +
              (d.auditLogs || []).map((lg) => `<tr><td>${esc(fmtWib(lg.at))}</td><td>${esc(lg.actor)}</td><td><code>${esc(lg.action)}</code></td><td>${esc(lg.target)}</td><td>${esc(lg.detail || '')}</td></tr>`).join('') +
            `</tbody></table></div></section>`);
      body.querySelectorAll('[data-sec-sub]').forEach((b) => b.addEventListener('click', () => { ui.secTab = b.getAttribute('data-sec-sub'); render(container, appState); }));
      body.querySelector('#admBlkIpForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await postAdminAction({ action: 'block_ip', ip: body.querySelector('#blkIpInp')?.value, reason: body.querySelector('#blkReasonInp')?.value });
        ui.bannerTone = r.ok ? 'ok' : 'bad';
        ui.banner = r.ok ? 'IP ditambahkan ke daftar blokir.' : (r.data?.message || 'Gagal.');
        render(container, appState);
      });
      body.querySelectorAll('[data-adm-unblk]').forEach((b) => b.addEventListener('click', () => {
        const ip = b.getAttribute('data-adm-unblk');
        showConfirm({ title: 'Buka Blokir IP ' + ip, message: 'Masukkan alasan minimal 10 karakter.', requireReasonMin: 10, payload: { action: 'unblock_ip', ip } });
        mountConfirmDialog(container, appState);
      }));
    } else if (activeTab === 9) {
      body.innerHTML = '<section class="ac-panel" role="status"><p>Memuat Support Inbox &amp; Pertanyaan Publik...</p></section>';
      try {
        const [tkRes, pubRes, tgRes] = await Promise.all([
          fetch('/api/workspace/admin-support/tickets').then((x) => x.json().catch(() => ({}))),
          fetch('/api/workspace/admin-support/public-inquiries').then((x) => x.json().catch(() => ({}))),
          fetch('/api/workspace/telegram-support/inbox').then((x) => x.json().catch(() => ({})))
        ]);
        const tickets = tkRes.tickets || [];
        const pubInq = pubRes.inquiries || [];
        const tgEvents = tgRes.events || [];
        body.innerHTML =
          `<div class="ac-split-55-45">` +
            `<section class="ac-panel"><div class="ac-panel-head"><h2>Tiket Dukungan Member (${tickets.length})</h2></div>` +
              (tickets.length
                ? `<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>ID</th><th>Pengguna</th><th>Kategori / Subjek</th><th>Status</th></tr></thead><tbody>` +
                    tickets.slice(0, 30).map((t) => `<tr><td><code>${esc(t.id)}</code></td><td>${esc(t.username || '-')}</td><td><strong>${esc(t.subject || t.category || '-')}</strong></td><td><span class="ac-pill ac-pill-info">${esc(t.status || 'OPEN')}</span></td></tr>`).join('') +
                  `</tbody></table></div>`
                : `<p style="color:var(--ac-ink-3);">Belum ada tiket dukungan atau laporan bug masuk.</p>`) +
            `</section>` +
            `<section class="ac-panel"><div class="ac-panel-head"><h2>Pertanyaan Publik (${pubInq.length}) &amp; Antrean Telegram (${tgEvents.length})</h2></div>` +
              (pubInq.length
                ? `<div class="ac-data-grid-wrap" style="max-height:240px;"><table class="ac-data-grid is-compact"><thead><tr><th>Referensi</th><th>Topik</th><th>Status</th></tr></thead><tbody>` +
                    pubInq.slice(0, 20).map((q) => `<tr><td><code>${esc(q.referenceCode || q.id)}</code></td><td>${esc(q.subject || q.message || '-')}</td><td><span class="ac-pill ac-pill-neutral">${esc(q.status || 'NEW')}</span></td></tr>`).join('') +
                  `</tbody></table></div>`
                : `<p style="color:var(--ac-ink-3);">Belum ada pertanyaan publik masuk.</p>`) +
            `</section>` +
          `</div>`;
      } catch (_) {
        body.innerHTML = '<section class="ac-panel"><h2>Support Inbox</h2><p>Gagal memuat kotak masuk dukungan.</p></section>';
      }
    } else {
      body.innerHTML = '<section class="ac-panel" role="status"><p>Memuat konfigurasi AI Provider Support &amp; Notifikasi Telegram...</p></section>';
      try {
        const [aiRes, tgRes] = await Promise.all([
          fetch('/api/workspace/admin-support/ai/config').then((x) => x.json().catch(() => ({}))),
          fetch('/api/workspace/telegram-support/inbox').then((x) => x.json().catch(() => ({})))
        ]);
        const aiCfg = aiRes.config || aiRes || {};
        const tgCfg = tgRes.config || {};
        body.innerHTML =
          `<div class="ac-split-55-45">` +
            `<section class="ac-panel"><h2>Konfigurasi Si Mata CS AI (Server-Only Admin)</h2>` +
              `<p style="font-size:0.8rem;color:var(--ac-ink-2);">Penyedia aktif: <strong>${esc(aiCfg.provider || 'Belum Diset')}</strong> · Model: <strong>${esc(aiCfg.model || '-')}</strong> · Kunci tersimpan terenkripsi: <strong>${aiCfg.hasApiKey ? 'YA' : 'TIDAK'}</strong></p>` +
              `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="admAiTestBtn">Uji Koneksi AI CS (Handshake Aman)</button>` +
                `<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="admTgRetryBtn">Coba Kirim Ulang Antrean Telegram</button>` +
              `</div>` +
              `<div id="admAiActionOut" style="margin-top:8px;font-size:0.8rem;color:var(--ac-ink-2);"></div>` +
            `</section>` +
            `<section class="ac-panel"><h2>Kebijakan Notifikasi Telegram Support</h2>` +
              `<p style="font-size:0.82rem;color:var(--ac-ink-2);">Mode Pemicu: <strong>${esc(tgCfg.notifyTrigger || 'ACTION_AND_BUGS')}</strong> · Target Admin ID: <code>${esc(tgCfg.adminChatId || '-')}</code></p>` +
              `<div style="font-size:0.76rem;color:var(--ac-ink-3);">Untuk mengedit kunci API atau membalas percakapan lengkap, gunakan juga panel Admin CS di halaman Pusat Bantuan.</div>` +
            `</section>` +
          `</div>`;
        body.querySelector('#admAiTestBtn')?.addEventListener('click', async () => {
          const r = await fetch('/api/workspace/admin-support/ai/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ liveHandshake: false }) });
          const dTest = await r.json().catch(() => ({}));
          const out = body.querySelector('#admAiActionOut');
          if (out) out.textContent = r.ok ? `Uji konfigurasi berhasil: ${dTest.message || dTest.status || 'OK'}` : `Gagal uji: ${dTest.error || r.status}`;
        });
        body.querySelector('#admTgRetryBtn')?.addEventListener('click', async () => {
          const r = await fetch('/api/workspace/admin-support/telegram/retry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
          const dRet = await r.json().catch(() => ({}));
          const out = body.querySelector('#admAiActionOut');
          if (out) out.textContent = r.ok ? `Antrean Telegram diproses (${dRet.processed ?? 0} item).` : `Gagal: ${dRet.error || r.status}`;
        });
      } catch (_) {
        body.innerHTML = '<section class="ac-panel"><h2>AI Provider &amp; Telegram Support</h2><p>Gagal memuat konfigurasi AI Support.</p></section>';
      }
    }
  }

  root.ACAdminConsoleWorkspace = { render };
})(window);
