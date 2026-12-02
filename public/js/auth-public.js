/* Auto Cuan Standalone Authentication Controller
   Wires directly to existing production contracts:
   - POST /api/login-user ({ username, passwordHash, deviceId, userAgent })
   - POST /api/register-user ({ username, email, passwordHash, deviceId, userAgent, termsAccepted, termsVersion })
   - POST /api/reset-password ({ action: 'request-password-reset' | 'complete-password-reset' })
   Zero dummy shortcuts, zero simulator buttons, 10s AbortController timeout on every call. */
(function () {
  'use strict';

  const TERMS_VERSION = '2026-08-16-v1';
  const USERNAME_RE = /^[a-z0-9._-]{2,30}$/i;
  const GMAIL_LOCAL_RE = /^[a-z0-9]+(?:\.[a-z0-9]+)*$/;
  const WEAK_PASSWORDS = new Set([
    'password123', 'admin123', 'qwerty123', '12345678',
    '123456789', 'nama123', 'user1234', 'budi123', 'cuan123', 'saham123'
  ]);

  const htmlEl = document.documentElement;
  const themeBtn = document.getElementById('auThemeBtn');
  function applyTheme(t) {
    const mode = t === 'dark' ? 'dark' : 'light';
    htmlEl.setAttribute('data-theme', mode);
    try { localStorage.setItem('ac_theme', mode); } catch (_) {}
    if (themeBtn && window.ACIcons) {
      themeBtn.innerHTML = window.ACIcons.svg(mode === 'dark' ? 'sun' : 'moon', { size: 16 });
      themeBtn.setAttribute('aria-label', mode === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
    }
  }
  try { applyTheme(localStorage.getItem('ac_theme') || 'light'); } catch (_) { applyTheme('light'); }
  if (themeBtn) {
    themeBtn.addEventListener('click', () => applyTheme(htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
  }

  if (window.ACIcons) window.ACIcons.hydrate(document);

  function getOrCreateDeviceId() {
    let id = '';
    try { id = localStorage.getItem('autocuan_device_id') || ''; } catch (_) {}
    if (!id) {
      const rand = (window.crypto && typeof window.crypto.randomUUID === 'function')
        ? window.crypto.randomUUID()
        : (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
      id = 'dev_' + rand;
      try { localStorage.setItem('autocuan_device_id', id); } catch (_) {}
    }
    return id;
  }

  const PASSWORD_PEPPER = '_autocuan_salt_2024';

  // Must match V6.5 client prehash contract so existing accounts in app_users verify cleanly.
  async function sha256HexWithSuffix(raw, suffix) {
    const bytes = new TextEncoder().encode(String(raw || '') + String(suffix || ''));
    const buf = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function hashPassword(raw) {
    return sha256HexWithSuffix(raw, PASSWORD_PEPPER);
  }

  async function rawSha256Hex(raw) {
    return sha256HexWithSuffix(raw, '');
  }

  async function optionalRecaptchaToken(action) {
    if (window.grecaptcha && typeof window.grecaptcha.execute === 'function' && window.__RECAPTCHA_SITE_KEY__) {
      try { return await window.grecaptcha.execute(window.__RECAPTCHA_SITE_KEY__, { action }); } catch (_) {}
    }
    return undefined;
  }

  function validateStrongPassword(pw) {
    if (!pw || pw.length < 8) return 'Kata sandi minimal 8 karakter.';
    if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw)) {
      return 'Kata sandi wajib memadukan huruf besar, huruf kecil, dan angka.';
    }
    if (WEAK_PASSWORDS.has(String(pw).toLowerCase())) {
      return 'Kata sandi terlalu umum. Gunakan kombinasi lain.';
    }
    return '';
  }

  function isValidGmail(raw) {
    const email = String(raw || '').trim().toLowerCase();
    if (!email || email.length > 100 || !email.endsWith('@gmail.com')) return false;
    const local = email.slice(0, -10);
    return local.length >= 1 && local.length <= 64 && GMAIL_LOCAL_RE.test(local);
  }

  const alertBox = document.getElementById('auAlertBox');
  const leaveConfirmBox = document.getElementById('auLeaveConfirm');
  const backLandingLink = document.getElementById('auBackLandingLink');
  let activeTabName = 'masuk';

  function hasUnsavedDraftInputs() {
    if (activeTabName === 'masuk') {
      return Boolean((document.getElementById('loginIdentifier')?.value || '').trim() || (document.getElementById('loginPassword')?.value || ''));
    }
    if (activeTabName === 'daftar') {
      const regPanel = document.getElementById('registerApprovalPanel');
      if (regPanel && !regPanel.hidden) return false;
      return Boolean(
        (document.getElementById('regUsername')?.value || '').trim() ||
        (document.getElementById('regEmail')?.value || '').trim() ||
        (document.getElementById('regPassword')?.value || '')
      );
    }
    if (activeTabName === 'reset') {
      return Boolean(
        (document.getElementById('resetUsername')?.value || '').trim() ||
        (document.getElementById('resetTokenInput')?.value || '').trim() ||
        (document.getElementById('resetNewPw')?.value || '')
      );
    }
    return false;
  }

  backLandingLink?.addEventListener('click', (ev) => {
    if (hasUnsavedDraftInputs() && leaveConfirmBox) {
      ev.preventDefault();
      leaveConfirmBox.hidden = false;
      document.getElementById('auLeaveConfirmYes')?.focus();
    }
  });
  document.getElementById('auLeaveConfirmNo')?.addEventListener('click', () => {
    if (leaveConfirmBox) leaveConfirmBox.hidden = true;
  });

  function showAlert(kind, msg, showRecovery, showHomeOnErr) {
    if (!alertBox) return;
    alertBox.hidden = false;
    alertBox.className = 'au-alert ' + (kind === 'ok' ? 'au-alert-ok' : kind === 'warn' ? 'au-alert-warn' : 'au-alert-error');
    alertBox.textContent = msg;
    if (showRecovery || showHomeOnErr) {
      const actRow = document.createElement('div');
      actRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;';
      if (showRecovery) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'au-btn au-btn-ghost';
        btn.textContent = 'Cek Status Lewat Masuk Akun';
        btn.addEventListener('click', () => activateTab('masuk'));
        actRow.appendChild(btn);
      }
      if (showHomeOnErr) {
        const homeA = document.createElement('a');
        homeA.className = 'au-btn au-btn-ghost';
        homeA.href = '/';
        homeA.textContent = 'Kembali ke Beranda';
        actRow.appendChild(homeA);
      }
      alertBox.appendChild(actRow);
    }
  }
  function clearAlert() {
    if (alertBox) {
      alertBox.hidden = true;
      alertBox.textContent = '';
    }
    if (leaveConfirmBox) leaveConfirmBox.hidden = true;
  }

  const AUTH_CONTEXT_COPY = {
    masuk: {
      heading: 'Masuk ke Workspace Auto Cuan.',
      lead: 'Gunakan alamat Gmail terdaftar atau username akun Anda beserta kata sandi untuk membuka ruang kerja analisis saham BEI.',
      bullets: [
        'Akun aktif langsung terhubung ke Dashboard, Screener, Chart, dan Watchlist.',
        'Akses akun diverifikasi sisi server dan hanya aktif pada perangkat terdaftar Anda.',
        'Status pendaftaran tertunda? Masuk tetap menampilkan kode verifikasi Telegram dan kode rujukan resmi.'
      ]
    },
    daftar: {
      heading: 'Daftar Akun Baru Auto Cuan.',
      lead: 'Lengkapi username unik, alamat Gmail aktif (@gmail.com), dan kata sandi untuk mengajukan akun serta memperoleh kode verifikasi Telegram.',
      bullets: [
        'Username 2-30 karakter (huruf kecil, angka, titik, underscore, atau hubung) serta alamat @gmail.com wajib unik.',
        'Kode verifikasi 8 karakter berlaku 15 menit dan kode rujukan AC-XXXXXX hanya terbit sesudah pendaftaran berhasil disimpan.',
        'Kembali ke Beranda tidak membatalkan permohonan akun yang sudah tersimpan.'
      ]
    },
    reset: {
      heading: 'Atur Ulang Kata Sandi via Telegram.',
      lead: 'Pemulihan sandi menggunakan konfirmasi bot Telegram resmi Auto Cuan yang sudah ditautkan ke akun Anda.',
      bullets: [
        'Masukkan username akun terdaftar untuk mengirim permintaan konfirmasi ke bot Telegram resmi.',
        'Ketuk konfirmasi di Telegram untuk membuka tautan reset dengan token sekali pakai.',
        'Kendala mengakses akun? Gunakan tautan Pusat Bantuan di bawah formulir.'
      ]
    }
  };

  function isReducedMotion() {
    try { return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
  }

  function animateOnce(el, cls, slideX) {
    if (!el || isReducedMotion()) return;
    if (slideX != null) el.style.setProperty('--au-slide-x', slideX + 'px');
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => { el.classList.remove(cls); }, 250);
  }

  const panelStage = document.getElementById('auPanelStage');
  let heightTimer = null;
  function withSmoothStageHeight(mutateFn) {
    if (!panelStage || isReducedMotion()) {
      mutateFn();
      return;
    }
    if (heightTimer) {
      clearTimeout(heightTimer);
      heightTimer = null;
    }
    const startH = panelStage.getBoundingClientRect().height;
    if (startH > 0) {
      panelStage.style.overflow = 'hidden';
      panelStage.style.height = startH + 'px';
    }
    mutateFn();
    panelStage.style.height = 'auto';
    const endH = panelStage.getBoundingClientRect().height;
    if (startH > 0 && Math.abs(endH - startH) > 2) {
      panelStage.style.height = startH + 'px';
      void panelStage.offsetHeight;
      panelStage.style.height = endH + 'px';
      heightTimer = setTimeout(() => {
        panelStage.style.height = 'auto';
        panelStage.style.overflow = '';
        heightTimer = null;
      }, 230);
    } else {
      panelStage.style.height = 'auto';
      panelStage.style.overflow = '';
    }
  }

  function setButtonLoading(btn, loading) {
    if (!btn) return;
    btn.disabled = Boolean(loading);
    btn.classList.toggle('is-loading', Boolean(loading));
    btn.setAttribute('aria-busy', loading ? 'true' : 'false');
  }

  function updateContextCopy(name, animate) {
    const cfg = AUTH_CONTEXT_COPY[name] || AUTH_CONTEXT_COPY.masuk;
    const ctxPanel = document.getElementById('auContextPanel');
    const hEl = document.getElementById('auContextHeading');
    const lEl = document.getElementById('auContextLead');
    const ulEl = document.getElementById('auContextList');
    if (hEl) hEl.textContent = cfg.heading;
    if (lEl) lEl.textContent = cfg.lead;
    if (ulEl) {
      ulEl.innerHTML = cfg.bullets.map((b) => '<li><i data-ac-icon="check" data-size="16"></i><span>' + b + '</span></li>').join('');
      if (window.ACIcons) window.ACIcons.hydrate(ulEl);
    }
    if (animate && ctxPanel) animateOnce(ctxPanel, 'is-updating');
  }

  const tabs = document.querySelectorAll('[data-auth-tab]');
  const tabIndicator = document.getElementById('auTabIndicator');
  const TAB_ORDER = { masuk: 0, daftar: 1, reset: 2 };
  const panels = {
    masuk: document.getElementById('panelMasuk'),
    daftar: document.getElementById('panelDaftar'),
    reset: document.getElementById('panelReset')
  };

  function positionTabIndicator(activeBtn) {
    if (!tabIndicator || !activeBtn) return;
    const x = Math.max(0, activeBtn.offsetLeft - 4);
    const w = activeBtn.offsetWidth;
    if (w > 0) {
      tabIndicator.style.width = w + 'px';
      tabIndicator.style.transform = 'translate3d(' + x + 'px, 0, 0)';
    }
  }

  function focusPanelPrimaryInput(name) {
    const firstMap = {
      masuk: 'loginIdentifier',
      daftar: 'regUsername',
      reset: (document.getElementById('resetCompleteForm')?.hidden === false) ? 'resetTokenInput' : 'resetUsername'
    };
    const target = document.getElementById(firstMap[name]);
    if (target && typeof target.focus === 'function') {
      requestAnimationFrame(() => target.focus({ preventScroll: true }));
    }
  }

  function activateTab(name, syncUrl = false, userTriggered = false) {
    const prevName = activeTabName;
    const prevIdx = TAB_ORDER[prevName] ?? 0;
    const nextIdx = TAB_ORDER[name] ?? 0;
    const slideX = prevName === name ? 0 : (nextIdx >= prevIdx ? 12 : -12);
    activeTabName = name;
    clearAlert();
    let activeBtn = null;
    tabs.forEach((t) => {
      const match = t.getAttribute('data-auth-tab') === name;
      t.setAttribute('aria-selected', match ? 'true' : 'false');
      if (match) activeBtn = t;
    });
    positionTabIndicator(activeBtn);
    withSmoothStageHeight(() => {
      Object.keys(panels).forEach((k) => {
        if (panels[k]) panels[k].hidden = k !== name;
      });
    });
    if (panels[name] && userTriggered) {
      animateOnce(panels[name], 'is-entering', slideX);
    }
    updateContextCopy(name, userTriggered);
    if (userTriggered) focusPanelPrimaryInput(name);
    if (syncUrl && window.history?.replaceState) {
      const mapPath = name === 'daftar' ? '/daftar' : (name === 'reset' ? '/reset-password' : '/masuk');
      if (['/masuk', '/login', '/daftar', '/register', '/reset-password'].includes(window.location.pathname)) {
        try { window.history.replaceState(null, '', mapPath + (window.location.search || '')); } catch (_) {}
      }
    }
  }

  function sanitizeSafeNextUrl(raw) {
    const val = String(raw || '').trim();
    if (!val || !val.startsWith('/') || val.startsWith('//') || val.startsWith('/\\') || /[\r\n\0\\@]/.test(val) || /:\/\/|%0d|%0a|%5c/i.test(val)) {
      return '/app';
    }
    const SAFE_BASES = {
      '/app': '/app',
      '/chart': '/chart',
      '/analisis-saham': '/analisis-saham',
      '/analisis': '/analisis',
      '/dashboard': '/dashboard',
      '/screener': '/screener',
      '/custom-screener': '/custom-screener',
      '/watchlist': '/watchlist',
      '/portfolio': '/portfolio',
      '/portofolio': '/portofolio',
      '/portfolio-command-center': '/portfolio-command-center',
      '/portfolio-planner': '/portfolio-planner',
      '/bandarmologi': '/bandarmologi',
      '/broksum': '/broksum',
      '/broker-summary': '/broker-summary',
      '/sinyal-intelijen': '/sinyal-intelijen',
      '/broker-hunter': '/broker-hunter',
      '/insider': '/insider',
      '/sektor': '/sektor',
      '/sektor-hot': '/sektor-hot',
      '/ranking': '/ranking',
      '/financial': '/financial',
      '/struktur-pasar': '/struktur-pasar',
      '/market-structure': '/market-structure',
      '/track-record': '/track-record',
      '/trackrecord': '/trackrecord',
      '/kelola-keuangan': '/kelola-keuangan',
      '/money-management': '/money-management',
      '/catatan-admin': '/catatan-admin',
      '/catatan': '/catatan',
      '/pusat-akun': '/pusat-akun',
      '/langganan': '/langganan',
      '/bantuan': '/bantuan',
      '/pattern-radar': '/pattern-radar',
      '/pattern': '/pattern',
      '/review': '/review',
      '/admin-console': '/admin-console',
      '/admin': '/admin'
    };
    const m = val.match(/^(\/[a-z0-9-]+)(\.html)?([?#].*)?$/i);
    if (!m) return '/app';
    const base = SAFE_BASES[m[1].toLowerCase()];
    if (!base) return '/app';
    const ext = m[2] ? '.html' : '';
    const suffix = m[3] ? m[3].replace(/[^a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]/g, '') : '';
    if (!suffix) return base + ext;
    if (/^\/?\s*:|\/\//.test(suffix)) return '/app';
    return base + ext + suffix;
  }
  window.__AC_SANITIZE_NEXT_URL__ = sanitizeSafeNextUrl;

  window.addEventListener('resize', () => {
    const activeBtn = document.querySelector('[data-auth-tab][aria-selected="true"]');
    positionTabIndicator(activeBtn);
  });
  try {
    document.fonts?.ready?.then?.(() => {
      const activeBtn = document.querySelector('[data-auth-tab][aria-selected="true"]');
      positionTabIndicator(activeBtn);
    });
  } catch (_) {}

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.getAttribute('data-auth-tab'), true, true));
  });

  const urlParams = new URLSearchParams(window.location.search || '');
  const resetTokenFromUrl = (urlParams.get('reset_token') || urlParams.get('token') || '').trim();
  const nextUrlParam = urlParams.get('next');
  const statusParam = urlParams.get('status');
  const resetReqForm = document.getElementById('resetRequestForm');
  const resetCompForm = document.getElementById('resetCompleteForm');

  function toggleResetStep(showComplete, userTriggered = false) {
    withSmoothStageHeight(() => {
      if (resetReqForm) resetReqForm.hidden = Boolean(showComplete);
      if (resetCompForm) resetCompForm.hidden = !showComplete;
    });
    if (userTriggered) {
      const shown = showComplete ? resetCompForm : resetReqForm;
      animateOnce(shown, 'is-entering', showComplete ? 10 : -10);
      const focusEl = document.getElementById(showComplete ? 'resetTokenInput' : 'resetUsername');
      focusEl && requestAnimationFrame(() => focusEl.focus({ preventScroll: true }));
    }
  }

  const pathname = window.location.pathname;
  if (pathname.includes('/daftar') || pathname.includes('/register')) activateTab('daftar', false, false);
  else if (pathname.includes('/reset-password') || resetTokenFromUrl) {
    activateTab('reset', false, false);
    if (resetTokenFromUrl) {
      const tokEl = document.getElementById('resetTokenInput');
      if (tokEl) tokEl.value = resetTokenFromUrl;
      toggleResetStep(true, false);
    }
  } else activateTab('masuk', false, false);

  if (statusParam === 'pending' && activeTabName === 'masuk') {
    showAlert('warn', 'Akun Anda menunggu verifikasi Telegram atau persetujuan admin. Masuk di bawah ini untuk melihat status dan kode verifikasi.', false, true);
  } else if (nextUrlParam && (activeTabName === 'masuk' || activeTabName === 'daftar')) {
    fetch('/api/reset-password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'session-status' })
    }).then((r) => r.json().catch(() => ({})).then((d) => ({ ok: r.ok, data: d }))).then((res) => {
      if (res.ok && res.data && res.data.success === true && res.data.isApproved !== false && res.data.approval_status !== 'pending') {
        window.location.href = sanitizeSafeNextUrl(nextUrlParam);
      }
    }).catch(() => {});
  }

  document.getElementById('switchToResetTokenBtn')?.addEventListener('click', () => {
    clearAlert();
    toggleResetStep(true, true);
  });
  document.getElementById('switchToResetReqBtn')?.addEventListener('click', () => {
    clearAlert();
    toggleResetStep(false, true);
  });

  // Gentle exit hint for cross-page links to Beranda / Pusat Bantuan
  document.querySelectorAll('.au-page a[href="/"], .au-page a[href="/bantuan-publik"]').forEach((link) => {
    link.addEventListener('click', (ev) => {
      if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey || isReducedMotion()) return;
      if (link.id === 'auBackLandingLink' && hasUnsavedDraftInputs()) return;
      const href = link.getAttribute('href');
      if (!href) return;
      ev.preventDefault();
      document.body.classList.add('is-navigating');
      setTimeout(() => { window.location.href = href; }, 110);
    });
  });

  document.querySelectorAll('[data-pw-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-pw-toggle');
      const input = document.getElementById(targetId);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
      if (window.ACIcons) btn.innerHTML = window.ACIcons.svg(show ? 'eye-off' : 'eye', { size: 18 });
    });
  });

  // Login submit -> real POST /api/login-user
  const loginForm = document.getElementById('panelMasuk');
  const loginSubmitBtn = document.getElementById('loginSubmitBtn');
  const loginPendingPanel = document.getElementById('loginPendingPanel');
  const loginDevicePanel = document.getElementById('loginDeviceApprovalPanel');
  const deviceStatusEl = document.getElementById('deviceApprovalStatusText');
  const deviceCountdownEl = document.getElementById('deviceApprovalCountdown');
  let devicePollTimer = null;
  let deviceCountdownTimer = null;

  function stopDeviceApprovalPolling() {
    if (devicePollTimer) { clearInterval(devicePollTimer); devicePollTimer = null; }
    if (deviceCountdownTimer) { clearInterval(deviceCountdownTimer); deviceCountdownTimer = null; }
  }

  function formatMmSs(totalSeconds) {
    const rem = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const m = String(Math.floor(rem / 60)).padStart(2, '0');
    const s = String(rem % 60).padStart(2, '0');
    return m + ':' + s;
  }

  function startDeviceApprovalPolling(data) {
    const token = data && data.approval_token;
    if (!token || !loginDevicePanel) return;
    stopDeviceApprovalPolling();
    withSmoothStageHeight(() => {
      loginDevicePanel.hidden = false;
    });
    if (deviceStatusEl) {
      deviceStatusEl.textContent = 'Menunggu respon di Telegram...';
      deviceStatusEl.style.color = 'var(--ac-warn)';
    }
    let rem = Math.max(1, Math.floor(Number(data.expires_in_seconds) || 900));
    if (deviceCountdownEl) deviceCountdownEl.textContent = formatMmSs(rem);

    deviceCountdownTimer = setInterval(() => {
      rem -= 1;
      if (deviceCountdownEl) deviceCountdownEl.textContent = formatMmSs(rem);
      if (rem <= 0) {
        stopDeviceApprovalPolling();
        if (deviceStatusEl) {
          deviceStatusEl.textContent = 'Waktu konfirmasi habis. Silakan masuk ulang.';
          deviceStatusEl.style.color = 'var(--ac-neg)';
        }
      }
    }, 1000);

    devicePollTimer = setInterval(async () => {
      try {
        const res = await fetch('/api/login-user?action=device-approval-status&token=' + encodeURIComponent(token), {
          method: 'GET',
          credentials: 'same-origin'
        });
        const json = await res.json().catch(() => ({}));
        if (json && json.status === 'approved') {
          stopDeviceApprovalPolling();
          if (deviceStatusEl) {
            deviceStatusEl.textContent = 'Disetujui! Mengalihkan ke workspace...';
            deviceStatusEl.style.color = 'var(--ac-pos)';
          }
          try {
            const approvedUser = String(json.username || 'budi').toLowerCase();
            localStorage.setItem('autocuan_user', approvedUser);
            if (json.userId) localStorage.setItem('autocuan_user_id', String(json.userId));
            localStorage.setItem('autocuan_logged_in', 'true');
            localStorage.setItem('autocuan_is_admin', json.isAdmin === true ? 'true' : 'false');
            localStorage.setItem('autocuan_login_time', String(Date.now()));
          } catch (_) {}
          setTimeout(() => {
            const safeDest = sanitizeSafeNextUrl(nextUrlParam);
            if (safeDest && safeDest.startsWith('/') && !safeDest.startsWith('//')) {
              window.location.replace(safeDest);
            } else {
              window.location.replace('/app');
            }
          }, 350);
        } else if (json && (json.status === 'denied' || json.status === 'expired' || json.status === 'invalid_token')) {
          stopDeviceApprovalPolling();
          if (deviceStatusEl) {
            deviceStatusEl.textContent = json.error || (json.status === 'denied' ? 'Login ditolak melalui Telegram.' : 'Permintaan konfirmasi kedaluwarsa.');
            deviceStatusEl.style.color = 'var(--ac-neg)';
          }
        }
      } catch (_) {}
    }, 2000);
  }

  document.getElementById('cancelDeviceApprovalBtn')?.addEventListener('click', () => {
    stopDeviceApprovalPolling();
    if (loginDevicePanel) {
      withSmoothStageHeight(() => { loginDevicePanel.hidden = true; });
    }
  });
  window.addEventListener('beforeunload', stopDeviceApprovalPolling);

  if (loginForm) {
    loginForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      clearAlert();
      stopDeviceApprovalPolling();
      if (loginPendingPanel) loginPendingPanel.hidden = true;
      if (loginDevicePanel) loginDevicePanel.hidden = true;
      const identifier = (document.getElementById('loginIdentifier')?.value || '').trim().toLowerCase();
      const password = document.getElementById('loginPassword')?.value || '';
      if (!identifier || identifier.length < 2 || !password) {
        return showAlert('error', 'Masukkan email Gmail / username dan kata sandi Anda.');
      }

      setButtonLoading(loginSubmitBtn, true);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      try {
        const [passwordHash, fallbackPasswordHash, recaptchaToken] = await Promise.all([
          hashPassword(password),
          rawSha256Hex(password),
          optionalRecaptchaToken('login')
        ]);
        const res = await fetch('/api/login-user', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: identifier,
            passwordHash,
            fallbackPasswordHash,
            deviceId: getOrCreateDeviceId(),
            userAgent: navigator.userAgent,
            recaptchaToken
          }),
          signal: ctrl.signal
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          if (data && (data.code === 'DEVICE_APPROVAL_PENDING' || data.approval_token)) {
            showAlert('warn', data.error || 'Batas perangkat tercapai (3/3). Konfirmasi login melalui Telegram admin.', false, false);
            startDeviceApprovalPolling(data);
            return;
          }
          if (res.status === 403 && data.approval_status === 'pending') {
            showAlert('warn', 'Akun ' + (data.masked_username || identifier) + ' belum disetujui admin. Selesaikan verifikasi Telegram di bawah ini.', false, true);
            if (loginPendingPanel) {
              withSmoothStageHeight(() => {
                loginPendingPanel.hidden = false;
              });
              document.getElementById('loginApprovalCodeVal').textContent = data.approval_code || '-';
              const tgWrap = document.getElementById('loginTgCodeWrap');
              const tgVal = document.getElementById('loginTgCodeVal');
              if (data.telegram_verification_code && tgWrap && tgVal) {
                tgWrap.hidden = false;
                tgVal.textContent = data.telegram_verification_code;
              } else if (tgWrap) {
                tgWrap.hidden = true;
              }
              const botLink = document.getElementById('loginTgBotLink');
              if (botLink && data.telegram_bot_url) botLink.href = data.telegram_bot_url;
            }
            return;
          }
          showAlert(res.status === 403 ? 'warn' : 'error', data.error || 'Gagal masuk.', false, res.status === 403 || res.status === 401 || res.status === 429);
          return;
        }
        try {
          localStorage.setItem('autocuan_user', String(data.username || '').toLowerCase());
          localStorage.setItem('autocuan_user_id', String(data.userId || ''));
          localStorage.setItem('autocuan_logged_in', 'true');
          localStorage.setItem('autocuan_is_admin', data.isAdmin === true ? 'true' : 'false');
          localStorage.setItem('autocuan_login_time', String(Date.now()));
        } catch (_) {}
        showAlert('ok', 'Berhasil masuk sebagai ' + (data.username || identifier) + '. Mengalihkan ke workspace...');
        setTimeout(() => { window.location.href = sanitizeSafeNextUrl(nextUrlParam); }, 220);
      } catch (e) {
        showAlert('error', e.name === 'AbortError' ? 'Permintaan melebihi batas 10 detik. Silakan ulangi.' : 'Kendala koneksi saat menghubungi server.');
      } finally {
        clearTimeout(t);
        setButtonLoading(loginSubmitBtn, false);
      }
    });
  }

  let ttlTimer = null;
  function startTtlClock(seconds) {
    const clockEl = document.getElementById('regTtlClock');
    if (ttlTimer) clearInterval(ttlTimer);
    let rem = Math.max(0, Math.floor(Number(seconds) || 900));
    const render = () => {
      const m = String(Math.floor(rem / 60)).padStart(2, '0');
      const s = String(rem % 60).padStart(2, '0');
      if (clockEl) clockEl.textContent = m + ':' + s;
    };
    render();
    ttlTimer = setInterval(() => {
      if (rem > 0) rem -= 1;
      render();
      if (rem <= 0) clearInterval(ttlTimer);
    }, 1000);
  }

  // Register submit -> real POST /api/register-user (plus non-secret draft preservation across /ketentuan.html navigation)
  const regForm = document.getElementById('registerForm');
  const regPanel = document.getElementById('registerApprovalPanel');
  const regSubmitBtn = document.getElementById('regSubmitBtn');
  const REG_DRAFT_KEY = 'ac_reg_draft_v1';

  if (regForm) {
    const regUserEl = document.getElementById('regUsername');
    const regMailEl = document.getElementById('regEmail');
    const regTermsEl = document.getElementById('regTerms');
    try {
      const saved = JSON.parse(sessionStorage.getItem(REG_DRAFT_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        if (regUserEl && !regUserEl.value && saved.u) regUserEl.value = String(saved.u);
        if (regMailEl && !regMailEl.value && saved.e) regMailEl.value = String(saved.e);
        if (regTermsEl && typeof saved.t === 'boolean') regTermsEl.checked = saved.t;
      }
    } catch (_) {}
    const saveDraft = () => {
      try {
        sessionStorage.setItem(REG_DRAFT_KEY, JSON.stringify({
          u: (regUserEl?.value || '').trim(),
          e: (regMailEl?.value || '').trim(),
          t: Boolean(regTermsEl?.checked)
        }));
      } catch (_) {}
    };
    regUserEl?.addEventListener('input', saveDraft);
    regMailEl?.addEventListener('input', saveDraft);
    regTermsEl?.addEventListener('change', saveDraft);
    document.getElementById('regTermsLink')?.addEventListener('click', saveDraft);

    regForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      clearAlert();
      const username = (document.getElementById('regUsername')?.value || '').trim().toLowerCase();
      const email = (document.getElementById('regEmail')?.value || '').trim().toLowerCase();
      const password = document.getElementById('regPassword')?.value || '';
      const acceptedTerms = Boolean(document.getElementById('regTerms')?.checked);

      if (!USERNAME_RE.test(username)) {
        return showAlert('error', 'Username harus 2-30 karakter (huruf, angka, titik, underscore, atau tanda hubung).');
      }
      if (!isValidGmail(email)) {
        return showAlert('error', 'Gunakan alamat Gmail yang aktif dan valid (@gmail.com).');
      }
      const pwErr = validateStrongPassword(password);
      if (pwErr) return showAlert('error', pwErr);
      if (!acceptedTerms) {
        return showAlert('error', 'Centang persetujuan Peraturan & Ketentuan sebelum mendaftar.');
      }

      setButtonLoading(regSubmitBtn, true);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      try {
        const [passwordHash, recaptchaToken] = await Promise.all([
          hashPassword(password),
          optionalRecaptchaToken('register')
        ]);
        const res = await fetch('/api/register-user', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            email,
            passwordHash,
            deviceId: getOrCreateDeviceId(),
            userAgent: navigator.userAgent,
            termsAccepted: true,
            termsVersion: TERMS_VERSION,
            recaptchaToken
          }),
          signal: ctrl.signal
        });
        const data = await res.json().catch(() => ({}));
        const validApproval = /^AC-[A-F0-9]{6}$/i.test(String(data.approval_code || ''));
        const validBase32 = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/.test(String(data.telegram_verification_code || ''));
        if (res.ok && data.success === true && data.approval_status === 'pending' && validApproval && validBase32) {
          document.getElementById('regApprovalCode').textContent = data.approval_code;
          document.getElementById('regTgVerifyCode').textContent = data.telegram_verification_code;
          const botLink = document.getElementById('regTgBotLink');
          if (botLink && data.telegram_bot_url) botLink.href = data.telegram_bot_url;
          let ttlSecs = 900;
          if (data.telegram_verification_expires_at) {
            const diff = Math.floor((new Date(data.telegram_verification_expires_at).getTime() - Date.now()) / 1000);
            if (Number.isFinite(diff) && diff > 0) ttlSecs = diff;
          }
          withSmoothStageHeight(() => {
            regForm.hidden = true;
            if (regPanel) regPanel.hidden = false;
          });
          setButtonLoading(regSubmitBtn, false);
          try { sessionStorage.removeItem(REG_DRAFT_KEY); } catch (_) {}
          startTtlClock(ttlSecs);
        } else {
          showAlert('error', data.error || 'Pendaftaran gagal divalidasi.', false);
          setButtonLoading(regSubmitBtn, false);
        }
      } catch (e) {
        const msg = e.name === 'AbortError'
          ? 'Permintaan pendaftaran melewati batas 10 detik. Jika akun sudah sempat dibuat, cek lewat Masuk Akun.'
          : 'Gagal terhubung ke server pendaftaran.';
        showAlert('error', msg, e.name === 'AbortError');
        setButtonLoading(regSubmitBtn, false);
      } finally {
        clearTimeout(t);
      }
    });
  }

  function wireCopy(btnId, textId) {
    document.getElementById(btnId)?.addEventListener('click', () => {
      const code = document.getElementById(textId)?.textContent || '';
      if (navigator.clipboard && code && code !== '-') {
        navigator.clipboard.writeText(code).catch(() => {});
      }
    });
  }
  wireCopy('copyCodeBtn', 'regApprovalCode');
  wireCopy('copyTgCodeBtn', 'regTgVerifyCode');
  wireCopy('copyLoginTgBtn', 'loginTgCodeVal');
  wireCopy('copyLoginApprovalBtn', 'loginApprovalCodeVal');

  document.getElementById('resetRegisterBtn')?.addEventListener('click', () => {
    if (ttlTimer) clearInterval(ttlTimer);
    withSmoothStageHeight(() => {
      if (regForm) regForm.hidden = false;
      if (regPanel) regPanel.hidden = true;
    });
    setButtonLoading(regSubmitBtn, false);
    clearAlert();
    focusPanelPrimaryInput('daftar');
  });

  // Reset Password Step 1: request-password-reset via Telegram
  const resetConfirmPanel = document.getElementById('resetRequestConfirmPanel');
  const resetBotLinkEl = document.getElementById('resetTgBotLink');
  if (resetReqForm) {
    resetReqForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      clearAlert();
      if (resetConfirmPanel) resetConfirmPanel.hidden = true;
      const identifier = (document.getElementById('resetUsername')?.value || '').trim().toLowerCase();
      const validIdent = USERNAME_RE.test(identifier) || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(identifier);
      if (!validIdent || identifier.length > 100) {
        return showAlert('error', 'Masukkan email Gmail atau username akun terdaftar yang valid.');
      }
      const reqBtn = document.getElementById('resetRequestBtn');
      setButtonLoading(reqBtn, true);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      try {
        const res = await fetch('/api/reset-password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'request-password-reset', username: identifier }),
          signal: ctrl.signal
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success === false) {
          showAlert('error', data.error || 'Permintaan pemulihan password sementara belum tersedia.');
          return;
        }
        if (resetBotLinkEl && data.telegram_bot_url) resetBotLinkEl.href = data.telegram_bot_url;
        if (resetConfirmPanel) {
          withSmoothStageHeight(() => { resetConfirmPanel.hidden = false; });
        }
        showAlert('ok', data.message || 'Jika akun terhubung ke Telegram, permintaan konfirmasi telah dikirim ke bot verifikasi.');
      } catch (e) {
        showAlert('error', e.name === 'AbortError' ? 'Permintaan melebihi batas 10 detik.' : 'Gagal menghubungi layanan pemulihan akun.');
      } finally {
        clearTimeout(t);
        setButtonLoading(reqBtn, false);
      }
    });
  }

  // Reset Password Step 2: complete-password-reset using token from Telegram
  if (resetCompForm) {
    resetCompForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      clearAlert();
      const resetToken = (document.getElementById('resetTokenInput')?.value || '').trim();
      const pw = document.getElementById('resetNewPw')?.value || '';
      if (!/^[A-Za-z0-9_-]{32,100}$/.test(resetToken)) {
        return showAlert('error', 'Token pemulihan tidak valid atau belum lengkap.');
      }
      const pwErr = validateStrongPassword(pw);
      if (pwErr) return showAlert('error', pwErr);

      const submitBtn = document.getElementById('resetSubmitBtn');
      setButtonLoading(submitBtn, true);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      try {
        const newPasswordHash = await hashPassword(pw);
        const res = await fetch('/api/reset-password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'complete-password-reset', resetToken, newPasswordHash }),
          signal: ctrl.signal
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          showAlert('error', data.error || 'Gagal menyimpan kata sandi baru.');
          return;
        }
        showAlert('ok', data.message || 'Password berhasil diperbarui. Mengalihkan ke halaman Masuk...');
        setTimeout(() => activateTab('masuk', true, true), 1200);
      } catch (e) {
        showAlert('error', e.name === 'AbortError' ? 'Permintaan melebihi batas 10 detik.' : 'Kendala koneksi saat memperbarui kata sandi.');
      } finally {
        clearTimeout(t);
        setButtonLoading(submitBtn, false);
      }
    });
  }
})();
