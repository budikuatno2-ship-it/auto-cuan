/* Auto Cuan Pusat Bantuan (7 Views: Chat Admin, Tanya Si Mata AI, Lapor Bug, Saran & Masukan, Panduan, Riwayat, Status)
   + Admin Console Support Inbox (Tab 9 w/ Telegram Two-Way) + Admin AI Provider Manager (Tab 10). */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function statusBadgeClass(st) {
    if (st === 'Selesai') return 'ac-pill-ok';
    if (st === 'Menunggu Balasan Anda' || st === 'Dibuka Kembali') return 'ac-pill-warn';
    if (st === 'Sedang Diperiksa') return 'ac-pill-info';
    return 'ac-pill-neutral';
  }
  function formatTimeWib(iso) {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB';
    } catch (_) {
      return String(iso);
    }
  }
  function isAdminUser(state) {
    return state?.user?.isAdmin === true || String(state?.role || state?.user?.role || '').toUpperCase() === 'ADMIN';
  }

  function renderChatThreadHtml(t) {
    const msgsHtml = (t.messages || []).map((m) =>
      '<div class="ac-chat-msg ' + (m.senderRole === 'user' ? 'is-user' : 'is-admin') + '">' +
        '<div class="ac-chat-msg-meta"><strong>' + esc(m.senderLabel) + '</strong><span>' + esc(formatTimeWib(m.createdAt)) + ' · ' + esc(m.deliveryStatus || 'TERCATAT') + '</span></div>' +
        '<div class="ac-msg-body">' + esc(m.body) + '</div>' +
      '</div>'
    ).join('');

    return (
      '<div class="ac-panel-head">' +
        '<div><h3>' + esc(t.subject) + '</h3><div style="font-size:0.75rem;color:var(--ac-ink-3);">' + esc(t.id) + ' · ' + esc(t.category) + '</div></div>' +
        '<span class="ac-pill ' + statusBadgeClass(t.status) + '">' + esc(t.status) + '</span>' +
      '</div>' +
      '<div class="ac-chat-log" tabindex="0" role="region" aria-label="Riwayat percakapan dukungan">' + (msgsHtml || '<p>Belum ada pesan.</p>') + '</div>' +
      '<form id="supReplyForm">' +
        '<div class="ac-field"><label for="supReplyBody">Tulis Balasan</label><textarea class="ac-textarea" id="supReplyBody" placeholder="Ketik balasan untuk Admin..." style="min-height:72px;"></textarea></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="submit" class="ac-btn ac-btn-primary">Kirim Balasan</button>' +
          ((t.status === 'Selesai' || t.status === 'Ditutup') ? '<button type="button" class="ac-btn ac-btn-ghost" id="supReopenBtn">Buka Kembali Tiket</button>' : '') +
        '</div>' +
      '</form>'
    );
  }

  async function renderPusatBantuan(container, state, navigate) {
    const view = state.supportView || 'chat-admin';
    let tickets = [];
    try {
      const sig = typeof window !== 'undefined' ? window.__AC_ROUTE_SIGNAL : undefined;
      const r = await fetch('/api/workspace/support/tickets', sig ? { signal: sig } : undefined);
      if (r.ok) {
        const d = await r.json();
        tickets = Array.isArray(d.tickets) ? d.tickets : [];
      }
    } catch (_) {}

    let activeId = state.activeTicketId || tickets[0]?.id || null;
    if (activeId && !tickets.some((t) => t.id === activeId)) activeId = tickets[0]?.id || null;

    container.innerHTML =
      '<div data-testid="module-pusat-bantuan">' +
        '<div class="ac-editorial-head">' +
          '<div><h1>Pusat Bantuan dan Dukungan Admin</h1><p class="ac-editorial-sub">Komunikasi langsung dengan Admin, asisten dokumentasi Si Mata, pelaporan bug, serta status layanan.</p></div>' +
          '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="supGoAdminDirectBtn">Hubungi Admin Sekarang</button>' +
        '</div>' +
        '<div class="ac-tabs-row" role="tablist" aria-label="Menu Pusat Bantuan">' +
          '<button type="button" class="ac-tab-btn" role="tab" data-sup-view="chat-admin" aria-selected="' + (view === 'chat-admin') + '">Chat Admin</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-sup-view="si-mata" aria-selected="' + (view === 'si-mata') + '">Tanya Si Mata (AI)</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-sup-view="lapor-bug" aria-selected="' + (view === 'lapor-bug') + '">Lapor Bug</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-sup-view="saran" aria-selected="' + (view === 'saran') + '">Saran &amp; Masukan</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-sup-view="panduan" aria-selected="' + (view === 'panduan') + '">Panduan</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-sup-view="riwayat" aria-selected="' + (view === 'riwayat') + '">Riwayat (' + tickets.length + ')</button>' +
          '<button type="button" class="ac-tab-btn" role="tab" data-sup-view="status" aria-selected="' + (view === 'status') + '">Status Layanan</button>' +
        '</div>' +
        '<div id="supViewBody" data-sup-active-view="' + esc(view) + '"></div>' +
      '</div>';

    container.querySelector('#supGoAdminDirectBtn')?.addEventListener('click', () => {
      state.supportView = 'chat-admin';
      renderPusatBantuan(container, state, navigate);
    });
    container.querySelectorAll('[data-sup-view]').forEach((b) => b.addEventListener('click', () => {
      state.supportView = b.getAttribute('data-sup-view');
      renderPusatBantuan(container, state, navigate);
    }));

    const host = container.querySelector('#supViewBody');

    if (view === 'chat-admin') {
      const current = tickets.find((t) => t.id === activeId) || null;
      host.innerHTML =
        '<div class="ac-support-layout">' +
          '<section class="ac-panel">' +
            '<div class="ac-panel-head"><h2>Percakapan Anda</h2><button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="supNewChatToggle">Topik Baru</button></div>' +
            '<div class="ac-ticket-list">' +
              (tickets.length
                ? tickets.map((t) =>
                    '<button type="button" class="ac-ticket-item" data-pick-ticket="' + esc(t.id) + '" aria-current="' + (current?.id === t.id ? 'true' : 'false') + '">' +
                      '<div style="display:flex;justify-content:space-between;gap:8px;"><strong>' + esc(t.subject) + '</strong><span class="ac-pill ' + statusBadgeClass(t.status) + '">' + esc(t.status) + '</span></div>' +
                      '<div style="font-size:0.75rem;color:var(--ac-ink-3);">' + esc(t.id) + ' · ' + esc(t.category) + '</div>' +
                    '</button>'
                  ).join('')
                : '<p style="font-size:0.84rem;color:var(--ac-ink-3);">Belum ada percakapan aktif.</p>') +
            '</div>' +
          '</section>' +
          '<section class="ac-panel" id="supThreadPanel">' +
            (current ? renderChatThreadHtml(current) : '<p>Klik <strong>Topik Baru</strong> untuk mengirim pertanyaan langsung ke Admin manusia.</p>') +
          '</section>' +
        '</div>' +
        '<div class="ac-panel" id="supNewTopicCard" style="margin-top:16px;" hidden>' +
          '<div class="ac-panel-head"><h3>Mulai Percakapan Baru dengan Admin</h3></div>' +
          '<form id="supNewTopicForm" style="display:flex;flex-direction:column;gap:8px;">' +
            '<div class="ac-field"><label for="supNewSubject">Judul Singkat</label><input class="ac-input" id="supNewSubject" required placeholder="Contoh: Kendala verifikasi akun Telegram"></div>' +
            '<div class="ac-field"><label for="supNewBody">Pesan ke Admin</label><textarea class="ac-textarea" id="supNewBody" required placeholder="Jelaskan kendala secara ringkas (jangan tempel password/API key)..."></textarea></div>' +
            '<button type="submit" class="ac-btn ac-btn-primary">Kirim Pesan Baru</button>' +
          '</form>' +
        '</div>';

      host.querySelectorAll('[data-pick-ticket]').forEach((b) => b.addEventListener('click', () => { state.activeTicketId = b.getAttribute('data-pick-ticket'); renderPusatBantuan(container, state, navigate); }));
      host.querySelector('#supNewChatToggle')?.addEventListener('click', () => {
        const box = host.querySelector('#supNewTopicCard');
        if (box) box.hidden = !box.hidden;
      });
      host.querySelector('#supNewTopicForm')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const r = await fetch('/api/workspace/support/tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ category: 'Chat Admin', subject: host.querySelector('#supNewSubject').value, message: host.querySelector('#supNewBody').value })
        });
        const out = await r.json().catch(() => ({}));
        if (r.ok && out.ticket) state.activeTicketId = out.ticket.id;
        renderPusatBantuan(container, state, navigate);
      });
      host.querySelector('#supReplyForm')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const txt = host.querySelector('#supReplyBody')?.value.trim();
        if (!txt || !current) return;
        const r = await fetch('/api/workspace/support/tickets/' + encodeURIComponent(current.id) + '/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: txt })
        });
        if (r.ok) renderPusatBantuan(container, state, navigate);
      });
      host.querySelector('#supReopenBtn')?.addEventListener('click', async () => {
        if (!current) return;
        await fetch('/api/workspace/support/tickets/' + encodeURIComponent(current.id) + '/reopen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Pengguna membuka kembali tiket untuk tindak lanjut.' })
        });
        renderPusatBantuan(container, state, navigate);
      });
      return;
    }

    if (view === 'si-mata') {
      state.aiTurns = state.aiTurns || [{
        role: 'ai',
        badge: 'Si Mata · Asisten AI (Bukan Admin Manusia)',
        body: 'Halo! Saya Si Mata. Tanyakan cara kerja Screener 3 Horizon, fraksi tick BEI / FCA, indikator, atau cara melapor bug. Si Mata bersifat opsional dan tidak pernah menghalangi akses Chat Admin.',
        citations: []
      }];
      host.innerHTML =
        '<section class="ac-panel">' +
          '<div class="ac-panel-head">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><h2>Tanya Si Mata (Panduan Produk)</h2><span class="ac-pill ac-pill-warn">Asisten AI · Bukan Admin Manusia</span></div>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiDirectHumanBtn">Hubungi Admin Manusia</button>' +
          '</div>' +
          '<div class="ac-chat-log" id="aiChatLog" tabindex="0" role="region" aria-label="Percakapan Si Mata">' +
            state.aiTurns.map((t, idx) =>
              '<div class="ac-chat-msg ' + (t.role === 'user' ? 'is-user' : 'is-admin') + '">' +
                '<div class="ac-chat-msg-meta"><strong>' + esc(t.badge) + '</strong></div>' +
                '<div>' + esc(t.body) + '</div>' +
                (Array.isArray(t.citations) && t.citations.length ? '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">' + t.citations.map((c) => '<span class="ac-pill ac-pill-info">Sumber: ' + esc(c.id + ' (' + c.version + ') · ' + c.title) + '</span>').join('') + '</div>' : '') +
                (t.role === 'ai' && idx > 0 ? '<div style="margin-top:6px;display:flex;gap:6px;"><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ai-fb="1">Membantu</button><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-ai-fb="0">Belum Terjawab</button></div>' : '') +
              '</div>'
            ).join('') +
          '</div>' +
          '<form id="aiAskForm" style="margin:12px 0;">' +
            '<div class="ac-field"><label for="aiPromptInput">Tanyakan ke Si Mata</label><input class="ac-input" id="aiPromptInput" placeholder="Contoh: Bagaimana aturan fraksi tick FCA dan kalkulator lot?"></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
              '<button type="submit" class="ac-btn ac-btn-primary">Tanya Si Mata</button>' +
              '<button type="button" class="ac-btn ac-btn-ghost" data-quick-ai="Bagaimana aturan fraksi tick BEI dan Papan FCA?">Contoh: Fraksi &amp; FCA</button>' +
              '<button type="button" class="ac-btn ac-btn-ghost" data-quick-ai="Kenapa kandidat Screener bisa bertanda belum siap entri?">Contoh: Screener</button>' +
            '</div>' +
          '</form>' +
          '<div style="padding:12px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);background:var(--ac-bg);">' +
            '<strong>Eskalasi ke Admin Manusia (Persetujuan Eksplisit)</strong>' +
            '<label style="display:flex;align-items:center;gap:8px;margin:8px 0;font-size:0.84rem;"><input type="checkbox" id="aiHandoverConsent"> Saya setuju meneruskan ringkasan percakapan menjadi tiket Admin.</label>' +
            '<button type="button" class="ac-btn ac-btn-primary ac-btn-sm" id="aiHandoverBtn">Buat Tiket Eskalasi Admin</button>' +
            '<div id="aiHandoverMsg" style="margin-top:8px;font-size:0.82rem;" hidden></div>' +
          '</div>' +
        '</section>';

      host.querySelector('#aiDirectHumanBtn')?.addEventListener('click', () => { state.supportView = 'chat-admin'; renderPusatBantuan(container, state, navigate); });
      host.querySelectorAll('[data-quick-ai]').forEach((b) => b.addEventListener('click', () => {
        host.querySelector('#aiPromptInput').value = b.getAttribute('data-quick-ai');
        host.querySelector('#aiAskForm').requestSubmit();
      }));
      host.querySelectorAll('[data-ai-fb]').forEach((b) => b.addEventListener('click', async () => {
        await fetch('/api/workspace/support/ai/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ helpful: b.getAttribute('data-ai-fb') === '1' }) });
        b.textContent = 'Tercatat';
      }));
      host.querySelector('#aiAskForm')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const q = host.querySelector('#aiPromptInput').value.trim();
        if (!q) return;
        state.aiTurns.push({ role: 'user', badge: state.user?.username || 'Anda', body: q, citations: [] });
        const r = await fetch('/api/workspace/support/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: q }) });
        const out = await r.json().catch(() => ({}));
        state.aiTurns.push({
          role: 'ai',
          badge: out.speakerBadge || 'Si Mata · Asisten AI',
          body: out.answer || 'Layanan Si Mata sementara dialihkan ke Chat Admin.',
          citations: out.citations || []
        });
        renderPusatBantuan(container, state, navigate);
      });
      host.querySelector('#aiHandoverBtn')?.addEventListener('click', async () => {
        const consent = Boolean(host.querySelector('#aiHandoverConsent')?.checked);
        const msgEl = host.querySelector('#aiHandoverMsg');
        const transcript = state.aiTurns.map((t) => t.badge + ': ' + t.body).join('\n');
        const r = await fetch('/api/workspace/support/ai/handover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userConsent: consent, transcript })
        });
        const out = await r.json().catch(() => ({}));
        msgEl.hidden = false;
        if (r.ok && out.ticket) {
          state.activeTicketId = out.ticket.id;
          msgEl.textContent = 'Tiket ' + out.ticket.id + ' diteruskan ke antrean Admin.';
          msgEl.style.color = 'var(--ac-up)';
        } else {
          msgEl.textContent = out.message || 'Centang persetujuan terlebih dahulu.';
          msgEl.style.color = 'var(--ac-down)';
        }
      });
      return;
    }

    if (view === 'lapor-bug') {
      const preRoute = state.lastRouteForBug || 'bantuan';
      let selectedAtt = null;
      host.innerHTML =
        '<section class="ac-panel" style="max-width:780px;">' +
          '<div class="ac-panel-head"><h2>Formulir Lapor Bug Teknis</h2><span class="ac-pill ac-pill-info" data-testid="bug-origin-badge">Asal Rute: /app#' + esc(preRoute) + '</span></div>' +
          '<form id="bugReportForm" style="display:flex;flex-direction:column;gap:10px;">' +
            '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;">' +
              '<div class="ac-field"><label for="bugImpact">Dampak</label><select class="ac-input" id="bugImpact"><option>Menghambat pekerjaan utama</option><option selected>Sedang</option><option>Ringan</option></select></div>' +
              '<div class="ac-field"><label for="bugMenu">Halaman Terkait</label><input class="ac-input" id="bugMenu" value="' + esc('/app#' + preRoute) + '"></div>' +
            '</div>' +
            '<div class="ac-field"><label for="bugSubject">Ringkasan Masalah</label><input class="ac-input" id="bugSubject" required placeholder="Contoh: Tabel portfolio terpotong di layar 360px"></div>' +
            '<div class="ac-field"><label for="bugSteps">Langkah Reproduksi (Kunci AI/token otomatis disensor)</label><textarea class="ac-textarea" id="bugSteps" rows="3" required></textarea></div>' +
            '<div class="ac-field"><label for="bugFile">Lampiran Gambar Opsional (PNG/JPG/WEBP maks 5 MB)</label><input class="ac-input" id="bugFile" type="file" accept="image/png,image/jpeg,image/webp"><div id="bugFileFeedback" style="font-size:0.8rem;margin-top:4px;"></div></div>' +
            '<div id="bugSubmitNotice" class="ac-pill ac-pill-ok" hidden></div>' +
            '<button type="submit" class="ac-btn ac-btn-primary">Kirim Laporan Bug</button>' +
          '</form>' +
        '</section>';

      host.querySelector('#bugFile')?.addEventListener('change', (ev) => {
        selectedAtt = null;
        const f = ev.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          selectedAtt = { name: f.name, dataUrl: String(reader.result || '') };
          host.querySelector('#bugFileFeedback').textContent = 'Berkas siap dikirim untuk pemeriksaan biner: ' + f.name;
        };
        reader.readAsDataURL(f);
      });
      host.querySelector('#bugReportForm')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const noticeEl = host.querySelector('#bugSubmitNotice');
        const r = await fetch('/api/workspace/support/tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: 'Lapor Bug',
            impact: host.querySelector('#bugImpact').value,
            subject: host.querySelector('#bugSubject').value,
            message: host.querySelector('#bugSteps').value,
            techContext: { viewport: window.innerWidth + 'x' + window.innerHeight, route: host.querySelector('#bugMenu').value, platform: 'Web Browser' },
            attachments: selectedAtt ? [selectedAtt] : []
          })
        });
        const out = await r.json().catch(() => ({}));
        noticeEl.hidden = false;
        noticeEl.className = 'ac-pill ' + (r.ok ? 'ac-pill-ok' : 'ac-pill-bad');
        noticeEl.textContent = r.ok ? ('Laporan ' + out.ticket.id + ' tersimpan' + (out.redacted ? ' (string token disensor).' : '.')) : (out.message || 'Gagal mengirim.');
      });
      return;
    }

    if (view === 'saran') {
      host.innerHTML =
        '<section class="ac-panel" style="max-width:680px;"><h2>Saran &amp; Masukan Fitur</h2>' +
          '<form id="saranForm" style="display:flex;flex-direction:column;gap:8px;">' +
            '<div class="ac-field"><label for="saranTitle">Judul Saran</label><input class="ac-input" id="saranTitle" required></div>' +
            '<div class="ac-field"><label for="saranDetail">Detail Manfaat</label><textarea class="ac-textarea" id="saranDetail" rows="3" required></textarea></div>' +
            '<div id="saranStatus" class="ac-pill ac-pill-ok" hidden></div>' +
            '<button type="submit" class="ac-btn ac-btn-primary">Kirim Saran</button>' +
          '</form>' +
        '</section>';
      host.querySelector('#saranForm')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const r = await fetch('/api/workspace/support/tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ category: 'Saran & Masukan', subject: host.querySelector('#saranTitle').value, message: host.querySelector('#saranDetail').value })
        });
        const out = await r.json().catch(() => ({}));
        const st = host.querySelector('#saranStatus');
        st.hidden = false;
        st.textContent = r.ok ? 'Saran tersimpan (' + out.ticket.id + ').' : 'Gagal menyimpan saran.';
      });
      return;
    }

    if (view === 'panduan') {
      host.innerHTML = '<section class="ac-panel"><h2>Panduan Penggunaan Auto Cuan</h2><ul><li><strong>Screener 3 Horizon:</strong> Cek status freshness pilar sebelum eksekusi.</li><li><strong>Portfolio &amp; Sizing:</strong> Mendukung 1 lot = 100 lembar, fraksi BEI/FCA, serta SPLIT/DIVIDEND.</li><li><strong>Kredensial BYOK &amp; AI CS:</strong> Terenkripsi terpisah &amp; disensor otomatis bila tertempel di formulir bantuan.</li></ul></section>';
      return;
    }

    if (view === 'riwayat') {
      host.innerHTML =
        '<section class="ac-panel"><h2>Riwayat Tiket Bantuan Anda (' + tickets.length + ')</h2>' +
          '<div class="ac-data-grid-wrap"><table class="ac-data-grid is-compact"><thead><tr><th>ID Tiket</th><th>Kategori</th><th>Ringkasan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
            tickets.map((t) => '<tr><td><strong>' + esc(t.id) + '</strong></td><td>' + esc(t.category) + '</td><td>' + esc(t.subject) + '</td><td><span class="ac-pill ' + statusBadgeClass(t.status) + '">' + esc(t.status) + '</span></td><td><button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-open-thread="' + esc(t.id) + '">Buka</button></td></tr>').join('') +
          '</tbody></table></div>' +
        '</section>';
      host.querySelectorAll('[data-open-thread]').forEach((b) => b.addEventListener('click', () => { state.activeTicketId = b.getAttribute('data-open-thread'); state.supportView = 'chat-admin'; renderPusatBantuan(container, state, navigate); }));
      return;
    }

    host.innerHTML = '<section class="ac-panel"><h2>Status Operasional Layanan</h2><p>Database EOD BEI SQLite aktif; layanan Pusat Bantuan &amp; Tiket beroperasi terisolasi per akun.</p></section>';
  }

  async function renderAdminSupportInbox(container, state) {
    if (!isAdminUser(state)) {
      container.innerHTML = '<section class="ac-panel"><h2>Akses Ditolak (403)</h2><p>Khusus Administrator.</p></section>';
      return;
    }
    const [tickRes, tgRes, pubRes] = await Promise.all([
      fetch('/api/workspace/admin-support/tickets'),
      fetch('/api/workspace/telegram-support/inbox'),
      fetch('/api/workspace/admin-support/public-inquiries')
    ]);
    if (!tickRes.ok) {
      container.innerHTML = '<section class="ac-panel"><h2>Gagal Memuat Antrean Support (' + tickRes.status + ')</h2></section>';
      return;
    }
    const tickData = await tickRes.json();
    const tgData = tgRes.ok ? await tgRes.json() : { config: {}, events: [] };
    const pubData = pubRes.ok ? await pubRes.json() : { inquiries: [] };
    const allTickets = tickData.tickets || [];
    const active = allTickets.find((t) => t.id === state.adminSelectedTicketId) || allTickets[0] || null;
    const pubList = pubData.inquiries || [];

    container.innerHTML =
      '<div class="ac-support-layout">' +
        '<section class="ac-panel">' +
          '<div class="ac-panel-head"><h2>Antrean Tiket Member (' + allTickets.length + ')</h2></div>' +
          '<div class="ac-ticket-list">' +
            (allTickets.length
              ? allTickets.map((t) => '<button type="button" class="ac-ticket-item" data-adm-pick="' + esc(t.id) + '" aria-current="' + (active?.id === t.id ? 'true' : 'false') + '"><strong>' + esc(t.userName) + ' · ' + esc(t.id) + '</strong><div>' + esc(t.subject) + '</div><span class="ac-pill ' + statusBadgeClass(t.status) + '">' + esc(t.status) + '</span></button>').join('')
              : '<p>Belum ada tiket masuk.</p>') +
          '</div>' +
        '</section>' +
        '<section class="ac-panel">' +
          (active
            ? '<div class="ac-panel-head"><h3>' + esc(active.subject) + ' (' + esc(active.id) + ')</h3><span class="ac-pill ' + statusBadgeClass(active.status) + '">' + esc(active.status) + '</span></div>' +
              '<div class="ac-chat-log" style="max-height:240px;">' +
                (active.messages || []).map((m) => '<div class="ac-chat-msg ' + (m.senderRole === 'user' ? 'is-user' : 'is-admin') + '"><div class="ac-chat-msg-meta"><strong>' + esc(m.senderLabel) + '</strong> · ' + esc(formatTimeWib(m.createdAt)) + '</div><div>' + esc(m.body) + '</div></div>').join('') +
              '</div>' +
              '<form id="admSupReplyForm" style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">' +
                '<div class="ac-field"><label for="admStatusSel">Status</label><select class="ac-input" id="admStatusSel">' + ['Diterima', 'Sedang Diperiksa', 'Menunggu Balasan Anda', 'Selesai', 'Ditutup'].map((s) => '<option' + (active.status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></div>' +
                '<div class="ac-field"><label for="admPubReply">Balasan Resmi ke Pengguna</label><textarea class="ac-textarea" id="admPubReply" rows="2"></textarea></div>' +
                '<div class="ac-internal-box"><strong>Catatan Internal Admin (Rahasia)</strong><input class="ac-input" id="admInternalNote" placeholder="Tidak pernah dikirim ke member..." style="margin-top:6px;"></div>' +
                '<label style="font-size:0.82rem;"><input type="checkbox" id="admNotifyTg" checked> Kirim notifikasi ke saluran Telegram terpisah</label>' +
                '<button type="submit" class="ac-btn ac-btn-primary ac-btn-sm">Simpan &amp; Balas</button>' +
              '</form>' +
              '<div style="margin-top:14px;padding:10px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);">' +
                '<strong>Saluran Notifikasi &amp; Balasan Dua Arah Telegram (' + (tgData.events || []).length + ' Log)</strong>' +
                '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">' +
                  '<select class="ac-input" id="tgTriggerSel" style="width:auto;">' +
                    ['ACTION_AND_BUGS', 'ALL', 'AI_ESCALATION', 'BUGS_ONLY', 'FOLLOWUPS', 'DISABLED'].map((tr) => '<option value="' + tr + '"' + (tgData.config?.notifyTrigger === tr ? ' selected' : '') + '>' + tr + '</option>').join('') +
                  '</select>' +
                  '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="tgSaveTriggerBtn">Simpan Aturan</button>' +
                '</div>' +
                ((tgData.events || []).length
                  ? '<div style="margin-top:8px;display:flex;flex-direction:column;gap:4px;max-height:140px;overflow:auto;">' +
                      (tgData.events || []).slice(0, 6).map((ev) =>
                        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:0.74rem;padding:4px 6px;background:var(--ac-bg);border-radius:4px;">' +
                          '<span><code>' + esc(ev.ticketCode || '-') + '</code> · ' + esc(ev.recipientType || '') + ' · <span class="ac-pill ac-pill-info">' + esc(ev.deliveryStatus || 'QUEUED_ISOLATED') + '</span></span>' +
                          (['DELIVERY_FAILED', 'QUEUED_ISOLATED'].includes(ev.deliveryStatus)
                            ? '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" data-tg-retry="' + esc(ev.eventId) + '">Kirim Ulang</button>'
                            : '') +
                        '</div>'
                      ).join('') +
                    '</div>'
                  : '') +
              '</div>'
            : '<p>Pilih tiket untuk meninjau &amp; membalas.</p>') +
        '</section>' +
      '</div>' +
      '<section class="ac-panel" style="margin-top:14px;"><div class="ac-panel-head"><h2>Antrean Bantuan Publik (PUB-*) (' + pubList.length + ')</h2></div>' +
        (pubList.length
          ? pubList.map((p) =>
              '<div style="padding:10px;border:1px solid var(--ac-border-hairline);border-radius:var(--r-sm);margin-bottom:8px;">' +
                '<div><strong>' + esc(p.refId) + ' · ' + esc(p.email) + '</strong> <span class="ac-pill ac-pill-info">' + esc(p.status) + '</span></div>' +
                '<div style="margin:4px 0;">' + esc(p.message) + '</div>' +
                (Array.isArray(p.replies) && p.replies.length
                  ? p.replies.map((rp) => '<div style="margin-top:4px;padding:4px 8px;background:var(--ac-bg);border-radius:4px;font-size:0.8rem;"><strong>' + esc(rp.author || 'Admin') + ':</strong> ' + esc(rp.body) + '</div>').join('')
                  : '') +
                '<form data-pub-reply-form="' + esc(p.refId) + '" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">' +
                  '<input class="ac-input" data-pub-reply-inp="' + esc(p.refId) + '" placeholder="Balas pertanyaan publik ini..." style="flex:1;min-width:180px;">' +
                  '<select class="ac-input" data-pub-reply-status="' + esc(p.refId) + '" style="width:auto;">' +
                    ['Baru', 'Diproses', 'Selesai'].map((st) => '<option value="' + st + '"' + (p.status === st ? ' selected' : '') + '>' + st + '</option>').join('') +
                  '</select>' +
                  '<button type="submit" class="ac-btn ac-btn-primary ac-btn-sm">Balas</button>' +
                '</form>' +
              '</div>'
            ).join('')
          : '<p>Belum ada pertanyaan publik masuk.</p>') +
      '</section>';

    container.querySelectorAll('[data-adm-pick]').forEach((b) => b.addEventListener('click', () => { state.adminSelectedTicketId = b.getAttribute('data-adm-pick'); renderAdminSupportInbox(container, state); }));
    container.querySelector('#admSupReplyForm')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!active) return;
      await fetch('/api/workspace/admin-support/tickets/' + encodeURIComponent(active.id) + '/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: container.querySelector('#admStatusSel').value,
          replyBody: container.querySelector('#admPubReply').value,
          internalNote: container.querySelector('#admInternalNote').value,
          notifyTelegram: Boolean(container.querySelector('#admNotifyTg').checked)
        })
      });
      renderAdminSupportInbox(container, state);
    });
    container.querySelector('#tgSaveTriggerBtn')?.addEventListener('click', async () => {
      await fetch('/api/workspace/telegram-support/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifyTrigger: container.querySelector('#tgTriggerSel').value })
      });
      renderAdminSupportInbox(container, state);
    });
    container.querySelectorAll('[data-tg-retry]').forEach((b) => b.addEventListener('click', async () => {
      await fetch('/api/workspace/admin-support/telegram/retry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: b.getAttribute('data-tg-retry') })
      });
      renderAdminSupportInbox(container, state);
    }));
    container.querySelectorAll('[data-pub-reply-form]').forEach((f) => f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const refId = f.getAttribute('data-pub-reply-form');
      const replyBody = f.querySelector('[data-pub-reply-inp]')?.value || '';
      const status = f.querySelector('[data-pub-reply-status]')?.value || 'Diproses';
      await fetch('/api/workspace/admin-support/public-inquiries/' + encodeURIComponent(refId) + '/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyBody, status })
      });
      renderAdminSupportInbox(container, state);
    }));
  }

  async function renderAdminAiManager(container, state) {
    if (!isAdminUser(state)) {
      container.innerHTML = '<section class="ac-panel"><h2>Akses Ditolak (403)</h2></section>';
      return;
    }
    const r = await fetch('/api/workspace/admin-support/ai/config');
    if (!r.ok) {
      container.innerHTML = '<section class="ac-panel"><h2>Sesi Admin Diperlukan</h2></section>';
      return;
    }
    const payload = await r.json();
    const cfg = payload.config || {};

    container.innerHTML =
      '<section class="ac-panel">' +
        '<div class="ac-panel-head"><div><h2>Admin AI Provider Manager (Si Mata CS)</h2><div style="font-size:0.78rem;color:var(--ac-ink-3);">Terenkripsi AES-256-GCM, terpisah dari BYOK member, pagar SSRF + DNS-pinning aktif.</div></div></div>' +
        '<form id="aiCfgForm">' +
          '<label style="display:flex;align-items:center;gap:8px;margin-bottom:12px;font-weight:700;"><input type="checkbox" id="aiCfgEnabled"' + (cfg.enabled ? ' checked' : '') + '> Aktifkan Si Mata AI</label>' +
          '<div class="ac-config-grid">' +
            '<div class="ac-field"><label for="aiCfgProvider">Penyedia</label><select class="ac-input" id="aiCfgProvider">' + ['gemini', 'openai', 'anthropic', 'custom'].map((p) => '<option value="' + p + '"' + (cfg.provider === p ? ' selected' : '') + '>' + p.toUpperCase() + '</option>').join('') + '</select></div>' +
            '<div class="ac-field"><label for="aiCfgBaseUrl">Base URL (HTTPS + Anti-SSRF)</label><input class="ac-input" id="aiCfgBaseUrl" value="' + esc(cfg.baseUrl || '') + '"></div>' +
            '<div class="ac-field"><label for="aiCfgApiKey">API Key Baru (Write-Only · Saat ini: ' + esc(cfg.apiKeyHint || 'Kosong') + ')</label><input class="ac-input" id="aiCfgApiKey" type="password" placeholder="Masukkan kunci baru..."></div>' +
            '<div class="ac-field"><label for="aiCfgModelSel">Model ID</label><select class="ac-input" id="aiCfgModelSel">' + (cfg.availableModels || ['gemini-2.5-flash']).map((m) => '<option' + (cfg.modelId === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></div>' +
            '<div class="ac-field"><label for="aiCfgManualModel">Override Model Manual (Opsional)</label><input class="ac-input" id="aiCfgManualModel" value="' + esc(cfg.manualModelOverride || '') + '" placeholder="Mis. gemini-2.5-pro"></div>' +
            '<div class="ac-field"><label for="aiCfgRate">Rate Limit / User / Jam</label><input class="ac-input ac-num" id="aiCfgRate" type="number" value="' + Number(cfg.rateLimitPerHour || 20) + '"></div>' +
            '<div class="ac-field"><label for="aiCfgDaily">Anggaran Harian (USD)</label><input class="ac-input ac-num" id="aiCfgDaily" type="number" step="0.5" value="' + Number(cfg.dailyBudgetUsd || 2) + '"></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">' +
            '<button type="submit" class="ac-btn ac-btn-primary ac-btn-sm">Simpan Konfigurasi</button>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiCfgDiscoverBtn">Muat Daftar Model</button>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiCfgTestBtn">Uji Validasi SSRF &amp; Kredensial (0 Biaya)</button>' +
            '<button type="button" class="ac-btn ac-btn-ghost ac-btn-sm" id="aiCfgDelKeyBtn">Hapus API Key</button>' +
          '</div>' +
          '<div id="aiCfgStatusMsg" class="ac-pill ac-pill-info" style="margin-top:10px;" hidden></div>' +
        '</form>' +
      '</section>';

    const stEl = container.querySelector('#aiCfgStatusMsg');
    const showSt = (ok, m) => { stEl.hidden = false; stEl.className = 'ac-pill ' + (ok ? 'ac-pill-ok' : 'ac-pill-bad'); stEl.textContent = m; };
    container.querySelector('#aiCfgForm')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const resSave = await fetch('/api/workspace/admin-support/ai/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: Boolean(container.querySelector('#aiCfgEnabled').checked),
          provider: container.querySelector('#aiCfgProvider').value,
          baseUrl: container.querySelector('#aiCfgBaseUrl').value,
          apiKey: container.querySelector('#aiCfgApiKey').value,
          modelId: container.querySelector('#aiCfgModelSel').value,
          manualModelOverride: container.querySelector('#aiCfgManualModel')?.value || '',
          rateLimitPerHour: Number(container.querySelector('#aiCfgRate').value || 20),
          dailyBudgetUsd: Number(container.querySelector('#aiCfgDaily').value || 2)
        })
      });
      const dSave = await resSave.json().catch(() => ({}));
      if (resSave.ok) { await renderAdminAiManager(container, state); }
      else showSt(false, dSave.message || 'Gagal menyimpan.');
    });
    container.querySelector('#aiCfgDiscoverBtn')?.addEventListener('click', async () => {
      const rm = await fetch('/api/workspace/admin-support/ai/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const dm = await rm.json().catch(() => ({}));
      if (rm.ok) { await renderAdminAiManager(container, state); }
      else showSt(false, dm.message || 'Gagal memuat daftar model.');
    });
    container.querySelector('#aiCfgTestBtn')?.addEventListener('click', async () => {
      const rt = await fetch('/api/workspace/admin-support/ai/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ liveHandshake: false }) });
      const dt = await rt.json().catch(() => ({}));
      showSt(rt.ok, (dt.verificationState ? '[' + dt.verificationState + '] ' : '') + (dt.message || 'Gagal validasi.'));
    });
    container.querySelector('#aiCfgDelKeyBtn')?.addEventListener('click', async () => {
      await fetch('/api/workspace/admin-support/ai/key', { method: 'DELETE' });
      renderAdminAiManager(container, state);
    });
  }

  root.ACSupportCenter = { renderPusatBantuan, renderAdminSupportInbox, renderAdminAiManager };
})(window);
