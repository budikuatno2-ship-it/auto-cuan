'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const adminConsoleService = require('./admin-console-service');
const couponSsot = require('./coupon-ssot-store');
const quotaState = require('./quota-state');

const ADMIN_SUB_TABS = Object.freeze([
  { id: 0, key: 'ringkasan', label: 'Ringkasan', group: 'Operasional' },
  { id: 1, key: 'online', label: 'Online', group: 'Operasional' },
  { id: 2, key: 'persetujuan', label: 'Persetujuan Akun', group: 'Pengguna & Akses' },
  { id: 3, key: 'pengguna', label: 'Pengguna', group: 'Pengguna & Akses' },
  { id: 4, key: 'maintenance', label: 'Mode Maintenance', group: 'Operasional' },
  { id: 5, key: 'kupon', label: 'Kupon', group: 'Bisnis & Siaran' },
  { id: 6, key: 'pengumuman', label: 'Pengumuman & Telegram', group: 'Bisnis & Siaran' },
  { id: 7, key: 'performa', label: 'Pipeline & Data', group: 'Pipeline & Data' },
  { id: 8, key: 'keamanan', label: 'Keamanan & Audit', group: 'Keamanan' },
  { id: 9, key: 'support-inbox', label: 'Support Inbox', group: 'Dukungan' },
  { id: 10, key: 'ai-provider', label: 'AI Provider & Telegram Support', group: 'Dukungan' }
]);

const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const ALL_WEEK_DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function computeNextRunsWib(timeWib, enabledDays, count = 5) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(timeWib || '').trim());
  if (!m) return [];
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const daySet = new Set(Array.isArray(enabledDays) && enabledDays.length ? enabledDays : ['Sen', 'Sel', 'Rab', 'Kam', 'Jum']);
  const nowWibMs = Date.now() + 7 * 3600 * 1000;
  const cursor = new Date(nowWibMs);
  cursor.setUTCHours(0, 0, 0, 0);

  const runs = [];
  for (let offset = 0; offset < 30 && runs.length < count; offset++) {
    const d = new Date(cursor.getTime() + offset * 86400000);
    const dayName = DAYS_ID[d.getUTCDay()];
    if (!daySet.has(dayName)) continue;
    const candidate = new Date(d.getTime());
    candidate.setUTCHours(hh, mm, 0, 0);
    if (candidate.getTime() <= nowWibMs) continue;
    const yyyy = candidate.getUTCFullYear();
    const mon = String(candidate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(candidate.getUTCDate()).padStart(2, '0');
    runs.push(`${yyyy}-${mon}-${dd} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} WIB (${dayName})`);
  }
  return runs;
}

function detectScheduleCollisions(jobs) {
  const map = new Map();
  const collisions = [];
  for (const j of jobs || []) {
    if (j.enabled === false) continue;
    for (const d of (Array.isArray(j.days) ? j.days : ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'])) {
      const key = `${d}|${j.timeWib || ''}`;
      if (map.has(key)) {
        collisions.push({ day: d, timeWib: j.timeWib, jobs: [map.get(key), j.name] });
      } else {
        map.set(key, j.name);
      }
    }
  }
  return collisions;
}

function buildDefaultJobs(resolveDataJson) {
  let schedData = null;
  try {
    if (typeof resolveDataJson === 'function') {
      const s = resolveDataJson('admin-schedule-config.json');
      if (s?.ok && s.data?.jobs) schedData = s.data.jobs;
    }
  } catch (_) {}

  const dayMap = (arr) => Array.isArray(arr) ? arr.map((idx) => DAYS_ID[Number(idx)] || 'Sen') : ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'];
  const baseJobs = schedData
    ? Object.values(schedData).slice(0, 8).map((j) => ({
        id: j.key || 'job-' + crypto.randomBytes(2).toString('hex'),
        name: j.name || j.key,
        timeWib: j.timeWIB || '17:00',
        days: dayMap(j.days),
        enabled: j.enabled !== false,
        status: 'TERJADWAL',
        durationMs: null,
        costClass: j.costClass || 'ZERO_QUOTA'
      }))
    : [
        { id: 'yahoo-ohlcv', name: 'Yahoo OHLCV EOD (963 Saham)', timeWib: '17:00', days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'], enabled: true, status: 'TERJADWAL' },
        { id: 'lifecycle', name: 'Track Record & Lifecycle Evaluasi', timeWib: '17:15', days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'], enabled: true, status: 'TERJADWAL' },
        { id: 'telegram-2120', name: 'Siaran Top 5 Harian Telegram (Dry-Run)', timeWib: '21:20', days: ALL_WEEK_DAYS, enabled: true, status: 'TERJADWAL' }
      ];

  for (const j of baseJobs) {
    j.nextRuns = computeNextRunsWib(j.timeWib, j.days, 5);
  }
  return baseJobs;
}

function buildDefaultAdminState(resolveDataJson, quotaCfg) {
  let horData = null;
  try {
    if (typeof resolveDataJson === 'function') {
      const th = resolveDataJson('three-horizon-latest.json');
      if (th?.ok && th.data) horData = th.data;
    }
  } catch (_) {}

  return {
    version: 1,
    maintenance: {
      enabled: false,
      message: 'Sistem Auto Cuan sedang menjalani pemeliharaan terjadwal.',
      startsAt: null,
      endsAt: null,
      notifyTelegram: false
    },
    quotas: {
      maxQuota: Number(quotaCfg?.maxQuota || 18080),
      weekdayOperationalLimit: Number(quotaCfg?.reserveFloorWeekday || 5000),
      weekdayBackfill: Number(quotaCfg?.weekdayBackfillLimit || 13000),
      reserveFloor: Number(quotaCfg?.reserveFloorWeekday || 5000),
      weekendBackfill: Number(quotaCfg?.weekendBackfillLimit || 18080),
      reserveFloorWeekend: Number(quotaCfg?.reserveFloorWeekend || 0),
      holidayAutoDetect: true,
      holidayOverride: quotaCfg?.holidayManualMode === 'holiday' ? 'FORCE_HOLIDAY' : 'AUTO',
      reserveReleaseWib: '20:30',
      packageName: quotaCfg?.planName || 'Stock Arjum',
      packageExpiresAt: quotaCfg?.planExpiresAt || null
    },
    quotaAdvanced: {
      hardStopWib: quotaCfg?.hardStopWIB || '23:50',
      staleThresholdMinutes: Number(quotaCfg?.staleThresholdMinutes || 120),
      throughputRpm: 40,
      maxRetries: 2,
      emergencyKillSwitch: Boolean(quotaCfg?.lowQuotaMode),
      pausedServices: { brokerSummary: false, backfill: false, fundamentals: false, screener: false }
    },
    kseiMeta: {
      fileName: 'Balancepos KSEI',
      lastUpdatedAt: horData?.source_dates?.ksei_ownership || null,
      issuersMatched: horData?.horizons?.potensi_besok?.universe_count || 963
    },
    threeHorizonConfig: [
      { horizon: 'potensi_besok', label: 'Potensi Besok (1-5H)', minScore: 70, minRr: 1.5, maxAgeDays: 2 },
      { horizon: 'short_swing', label: 'Short Swing (3-10H)', minScore: 68, minRr: 1.5, maxAgeDays: 4 },
      { horizon: 'swing', label: 'Swing (7-30H)', minScore: 65, minRr: 1.8, maxAgeDays: 5 }
    ],
    telegramOps: {
      scheduledTimeWib: '21:20',
      dryRunEnabled: true,
      broadcastEnabled: false,
      lastDryRunAt: null,
      lastDryRunCount: 0,
      dryRunChannelMasked: '@AutoCuanChannel (Konfigurasi)'
    },
    announcements: [],
    jobs: buildDefaultJobs(resolveDataJson),
    blockedIps: [],
    pendingAccounts: [],
    users: [
      { id: 'usr-admin-budi', username: 'budi', email: 'budi@autocuan.id', role: 'ADMIN', isAdmin: true, telegramLinked: true, status: 'ACTIVE' }
    ],
    auditLogs: [],
    quotaMutations: []
  };
}

async function verifyActiveAdmin(session, db) {
  if (!session || session.isAdmin !== true) {
    return { ok: false, status: 403, error: 'FORBIDDEN_ADMIN_ONLY', message: 'Konsol Admin hanya untuk Administrator terverifikasi.' };
  }
  if (db) {
    try {
      const q = await db.from('app_users').select('id, username, is_admin, is_blocked, is_approved').eq('id', session.userId).maybeSingle();
      if (q && !q.error && q.data) {
        if (q.data.is_blocked === true || q.data.is_approved === false) {
          return { ok: false, status: 403, error: 'ADMIN_ACCOUNT_INACTIVE', message: 'Akun admin dalam keadaan diblokir atau nonaktif.' };
        }
        const isAdm = q.data.is_admin === true || String(q.data.username || '').toLowerCase() === 'budi';
        if (!isAdm) {
          return { ok: false, status: 403, error: 'FORBIDDEN_ADMIN_ONLY', message: 'Hak akses Administrator tidak aktif pada basis data.' };
        }
      }
    } catch (_) {}
  }
  return { ok: true };
}

async function handleAdminConsoleRequest(req, res, urlPath, uParams, session, deps) {
  if (!urlPath.startsWith('/api/workspace/admin-console')) return false;

  const { sendJson, readJsonBody, resolveDataJson, db, opts, getLocalPersonalDir, readJsonStore, writeJsonStore, isProduction } = deps;
  const method = String(req.method || 'GET').toUpperCase();

  const authCheck = await verifyActiveAdmin(session, db);
  if (!authCheck.ok) {
    sendJson(res, authCheck.status || 403, { ok: false, error: authCheck.error, message: authCheck.message });
    return true;
  }

  const rootDir = path.resolve(__dirname, '..');
  const storeDir = getLocalPersonalDir(opts);
  const cStore = couponSsot.getCouponStore(storeDir);
  const adminStorePath = path.join(storeDir, 'workspace-admin-console.json');

  let qCfg = {};
  let qSnap = null;
  try {
    qCfg = quotaState.loadConfig() || {};
    qSnap = typeof quotaState.snapshot === 'function' ? quotaState.snapshot() : null;
  } catch (_) {}

  let stateDoc = readJsonStore(adminStorePath, null);
  if (!stateDoc || !stateDoc.version) {
    stateDoc = buildDefaultAdminState(resolveDataJson, qCfg);
    writeJsonStore(adminStorePath, stateDoc);
  } else {
    stateDoc.jobs = (Array.isArray(stateDoc.jobs) ? stateDoc.jobs : buildDefaultJobs(resolveDataJson)).map((j) => ({
      ...j,
      nextRuns: computeNextRunsWib(j.timeWib || '17:00', j.days || ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'], 5)
    }));
  }

  async function buildOverviewPayload() {
    let realUsers = stateDoc.users;
    let pendingList = stateDoc.pendingAccounts;

    if (db) {
      try {
        const uq = await db.from('app_users').select('id, username, email, is_blocked, is_approved, is_admin, created_at').order('created_at', { ascending: false }).limit(200);
        if (uq && !uq.error && Array.isArray(uq.data)) {
          realUsers = uq.data.map((u) => ({
            id: String(u.id),
            username: String(u.username || ''),
            email: u.email || '—',
            role: (u.is_admin === true || String(u.username || '').toLowerCase() === 'budi') ? 'ADMIN' : 'MEMBER',
            isAdmin: u.is_admin === true || String(u.username || '').toLowerCase() === 'budi',
            status: u.is_blocked ? 'SUSPENDED' : 'ACTIVE',
            approved: u.is_approved !== false,
            telegramLinked: null
          }));
          pendingList = realUsers.filter((u) => !u.approved && u.status !== 'SUSPENDED').map((u) => ({
            id: u.id,
            username: u.username,
            email: u.email,
            status: 'PENDING'
          }));
        }
      } catch (_) {}
    }

    const secStatus = adminConsoleService.getSecurityStatus(opts.customRootDir || rootDir);
    const opStatus = adminConsoleService.getOperationalStatus(opts.customRootDir || rootDir);
    const completeness = adminConsoleService.getCompletenessSummary(opts.customRootDir || rootDir);
    const forecast = adminConsoleService.getBackfillForecast(opts.customRootDir || rootDir);
    const freshness = adminConsoleService.getDatasetFreshness(opts.customRootDir || rootDir);
    const onlineUsers = adminConsoleService.getOnlineList();
    const coupons = cStore.listAllForAdmin();

    return {
      ok: true,
      storageMode: db ? 'supabase' : 'local_dev_store',
      subTabs: ADMIN_SUB_TABS,
      summary: {
        onlineCount: onlineUsers.length,
        activeUsers7d: realUsers.filter((u) => u.status === 'ACTIVE').length,
        pendingApprovals: pendingList.filter((a) => a.status === 'PENDING').length,
        totalUsers: realUsers.length,
        maintenanceEnabled: Boolean(stateDoc.maintenance?.enabled),
        activeCoupons: coupons.filter((c) => c.effectiveStatus === 'AKTIF').length,
        apiLatencyP95Ms: opStatus?.api_p95_ms ?? null,
        securityStatus: secStatus?.status || 'UNAVAILABLE',
        securityBanner: secStatus?.banner || 'Keamanan tidak tersedia'
      },
      quotaSummary: {
        providerTelemetryStatus: qSnap?.upstreamDailyLimit != null ? 'LIVE_UPSTREAM' : 'DATA_UNAVAILABLE_UPSTREAM',
        serviceStatus: opStatus?.ok ? 'OPERASIONAL' : 'PERLU_PERHATIAN',
        packageName: stateDoc.quotas.packageName || 'Stock Arjum',
        packageExpiresAt: stateDoc.quotas.packageExpiresAt,
        resetScheduleWib: '00:00 WIB',
        usedToday: qSnap?.usedToday ?? 0,
        dailyLimit: qSnap?.limit ?? stateDoc.quotas.maxQuota,
        configuredCap: stateDoc.quotas,
        advancedControls: stateDoc.quotaAdvanced,
        upstreamReadOnlyNotice: 'Statistik pemakaian langsung Stock Arjum bersifat read-only dari telemetri pipeline server; tidak pernah memanggil API berbayar dari browser.'
      },
      securityTelemetry: secStatus,
      operationalTelemetry: opStatus,
      completenessSummary: completeness,
      backfillForecast: forecast,
      datasetFreshness: freshness,
      scheduleCollisions: detectScheduleCollisions(stateDoc.jobs),
      coupons,
      data: {
        ...stateDoc,
        users: realUsers,
        pendingAccounts: pendingList,
        onlineUsers
      }
    };
  }

  if (urlPath === '/api/workspace/admin-console/overview' && method === 'GET') {
    const ov = await buildOverviewPayload();
    sendJson(res, 200, ov);
    return true;
  }

  const cpnDetailMatch = urlPath.match(/^\/api\/workspace\/admin-console\/coupons\/([A-Za-z0-9_-]+)$/);
  if (cpnDetailMatch && method === 'GET') {
    const code = cpnDetailMatch[1].toUpperCase();
    const detail = cStore.getCouponDetail ? cStore.getCouponDetail(code) : null;
    const found = detail || cStore.listAllForAdmin().find((c) => c.code === code);
    if (!found) {
      sendJson(res, 404, { ok: false, error: 'COUPON_NOT_FOUND' });
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      coupon: detail?.coupon || found,
      redemptions: detail?.redemptions || []
    });
    return true;
  }

  if (urlPath === '/api/workspace/admin-console/action' && method === 'POST') {
    if (isProduction && !db && !opts.personalStoreDir) {
      sendJson(res, 503, { ok: false, error: 'STORAGE_UNAVAILABLE', message: 'Database Admin belum tersedia.' });
      return true;
    }
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }

    const ALLOWED_ACTIONS = new Set([
      'approve_account',
      'reject_account',
      'toggle_user_status',
      'reset_user_devices',
      'toggle_maintenance',
      'update_quotas',
      'update_quota_advanced',
      'create_coupon',
      'toggle_coupon',
      'create_announcement',
      'delete_announcement',
      'update_telegram_settings',
      'run_telegram_dryrun',
      'update_schedule_job',
      'update_three_horizon',
      'block_ip',
      'unblock_ip'
    ]);

    const act = String(body.action || '').trim();
    if (!ALLOWED_ACTIONS.has(act)) {
      sendJson(res, 400, { ok: false, error: 'INVALID_ADMIN_ACTION', message: `Aksi '${act}' ditolak.` });
      return true;
    }

    const actorName = session.username || 'admin';
    let auditTarget = '-';
    let auditDetail = '';

    function countActiveAdmins(list) {
      return (list || []).filter((u) => (u.isAdmin === true || String(u.role || '').toUpperCase() === 'ADMIN' || String(u.username || '').toLowerCase() === 'budi') && u.status === 'ACTIVE').length;
    }

    if (act === 'approve_account') {
      const acc = stateDoc.pendingAccounts.find((a) => a.id === body.accountId || a.username === body.username);
      if (!acc) {
        sendJson(res, 404, { ok: false, error: 'ACCOUNT_NOT_FOUND', message: 'Antrean akun tidak ditemukan.' });
        return true;
      }
      if (acc.status !== 'PENDING') {
        sendJson(res, 409, { ok: false, error: 'INVALID_STATE_TRANSITION', message: `Akun sudah berstatus ${acc.status}.` });
        return true;
      }
      if (acc.telegramSubmitted !== true) {
        sendJson(res, 400, { ok: false, error: 'TELEGRAM_NOT_VERIFIED', message: 'Akun wajib menyelesaikan verifikasi Telegram sebelum disetujui.' });
        return true;
      }
      acc.status = 'APPROVED';
      const uTarget = stateDoc.users.find((u) => u.id === acc.id || u.username === acc.username);
      if (uTarget) uTarget.approved = true;
      auditTarget = acc.username || acc.id;
      auditDetail = 'Setujui aktivasi akun baru';
    } else if (act === 'reject_account') {
      const targetKey = String(body.accountId || body.username || '').trim().toLowerCase();
      if (targetKey === 'budi' || targetKey === String(session.userId).toLowerCase() || targetKey === String(session.username || '').toLowerCase()) {
        sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Akun Admin terlindungi tidak dapat ditolak atau dinonaktifkan.' });
        return true;
      }
      const acc = stateDoc.pendingAccounts.find((a) => a.id === body.accountId || a.username === body.username);
      if (!acc) {
        sendJson(res, 404, { ok: false, error: 'ACCOUNT_NOT_FOUND' });
        return true;
      }
      if (acc.status !== 'PENDING') {
        sendJson(res, 409, { ok: false, error: 'INVALID_STATE_TRANSITION' });
        return true;
      }
      acc.status = 'REJECTED';
      auditTarget = acc.username || acc.id;
      auditDetail = 'Tolak pendaftaran akun';
    } else if (act === 'toggle_user_status') {
      const reason = String(body.reason || '').trim();
      if (reason.length < 10) {
        sendJson(res, 400, { ok: false, error: 'REASON_TOO_SHORT', message: 'Alasan perubahan status akun wajib minimal 10 karakter.' });
        return true;
      }
      const usr = stateDoc.users.find((u) => u.id === body.userId || u.username === body.username);
      if (!usr) {
        sendJson(res, 404, { ok: false, error: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' });
        return true;
      }
      const isSelf = String(usr.id) === String(session.userId) || String(usr.username || '').toLowerCase() === String(session.username || '').toLowerCase();
      const isTargetAdmin = usr.isAdmin === true || String(usr.role || '').toUpperCase() === 'ADMIN' || String(usr.username || '').toLowerCase() === 'budi';
      if (isSelf || String(usr.username || '').toLowerCase() === 'budi' || (isTargetAdmin && usr.status === 'ACTIVE' && countActiveAdmins(stateDoc.users) <= 1)) {
        sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Dilarang memblokir atau menonaktifkan akun sendiri, budi, atau Admin aktif terakhir.' });
        return true;
      }
      usr.status = usr.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
      usr.lastStatusReason = reason.slice(0, 200);
      if (db) {
        try { await db.from('app_users').update({ is_blocked: usr.status === 'SUSPENDED' }).eq('id', usr.id); } catch (_) {}
      }
      auditTarget = usr.username || usr.id;
      auditDetail = `Status menjadi ${usr.status}: ${usr.lastStatusReason}`;
    } else if (act === 'reset_user_devices') {
      const usr = stateDoc.users.find((u) => u.id === body.userId || u.username === body.username);
      if (!usr) {
        sendJson(res, 404, { ok: false, error: 'USER_NOT_FOUND' });
        return true;
      }
      if (String(usr.username || '').toLowerCase() === 'budi') {
        sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Tidak dapat mereset perangkat akun Admin utama.' });
        return true;
      }
      if (db) {
        try { await db.from('app_users').update({ devices: [] }).eq('id', usr.id); } catch (_) {}
      }
      auditTarget = usr.username || usr.id;
      auditDetail = 'Reset daftar perangkat pengguna';
    } else if (act === 'toggle_maintenance') {
      if (typeof body.enabled !== 'boolean') {
        sendJson(res, 400, { ok: false, error: 'INVALID_BOOLEAN_FLAG', message: 'Parameter enabled wajib boolean.' });
        return true;
      }
      const msg = String(body.message || stateDoc.maintenance.message || '').trim().slice(0, 200);
      if (msg.length < 5) {
        sendJson(res, 400, { ok: false, error: 'INVALID_MAINTENANCE_MESSAGE', message: 'Pesan banner maintenance minimal 5 karakter.' });
        return true;
      }
      stateDoc.maintenance = {
        enabled: body.enabled,
        message: msg,
        startsAt: body.startsAt || null,
        endsAt: body.endsAt || null,
        notifyTelegram: Boolean(body.notifyTelegram)
      };
      auditTarget = body.enabled ? 'MAINT_ON' : 'MAINT_OFF';
      auditDetail = msg;
    } else if (act === 'update_quotas') {
      const maxQuota = Number(body.maxQuota);
      const weekdayBackfill = Number(body.weekdayBackfill);
      const reserveFloor = Number(body.reserveFloor);
      const weekendBackfill = Number(body.weekendBackfill);
      const reserveFloorWeekend = Number(body.reserveFloorWeekend);
      if ([maxQuota, weekdayBackfill, reserveFloor, weekendBackfill, reserveFloorWeekend].some((n) => !Number.isFinite(n) || n < 0) || reserveFloor > maxQuota) {
        sendJson(res, 400, { ok: false, error: 'INVALID_QUOTA_CONFIG', message: 'Konfigurasi kuota tidak valid atau cadangan melebihi batas harian.' });
        return true;
      }
      stateDoc.quotas = {
        ...stateDoc.quotas,
        maxQuota: Math.round(maxQuota),
        weekdayBackfill: Math.round(weekdayBackfill),
        reserveFloor: Math.round(reserveFloor),
        weekendBackfill: Math.round(weekendBackfill),
        reserveFloorWeekend: Math.round(reserveFloorWeekend),
        holidayOverride: ['AUTO', 'FORCE_HOLIDAY', 'FORCE_WORKDAY'].includes(body.holidayOverride) ? body.holidayOverride : stateDoc.quotas.holidayOverride
      };
      stateDoc.quotaMutations.unshift({
        id: 'qmut-' + crypto.randomBytes(3).toString('hex'),
        at: new Date().toISOString(),
        actor: actorName,
        summary: `Cap=${stateDoc.quotas.maxQuota}, Cadangan=${stateDoc.quotas.reserveFloor}`
      });
      stateDoc.quotaMutations = stateDoc.quotaMutations.slice(0, 30);
      auditTarget = 'QUOTA_POLICY';
      auditDetail = `Max=${stateDoc.quotas.maxQuota}, Reserve=${stateDoc.quotas.reserveFloor}`;
    } else if (act === 'update_quota_advanced') {
      stateDoc.quotaAdvanced = {
        ...stateDoc.quotaAdvanced,
        hardStopWib: /^\d{2}:\d{2}$/.test(String(body.hardStopWib || '')) ? body.hardStopWib : stateDoc.quotaAdvanced.hardStopWib,
        staleThresholdMinutes: Math.max(5, Math.min(1440, Number(body.staleThresholdMinutes) || 120)),
        throughputRpm: Math.max(1, Math.min(300, Number(body.throughputRpm) || 40)),
        emergencyKillSwitch: Boolean(body.emergencyKillSwitch),
        pausedServices: body.pausedServices && typeof body.pausedServices === 'object' ? body.pausedServices : stateDoc.quotaAdvanced.pausedServices
      };
      auditTarget = 'QUOTA_ADVANCED';
      auditDetail = `KillSwitch=${stateDoc.quotaAdvanced.emergencyKillSwitch}, HardStop=${stateDoc.quotaAdvanced.hardStopWib}`;
    } else if (act === 'create_coupon') {
      try {
        const cpn = await cStore.createCoupon(body, actorName);
        auditTarget = cpn.code;
        auditDetail = `Kupon baru (${cpn.discountType} ${cpn.discountValue})`;
      } catch (err) {
        sendJson(res, err.status || 400, { ok: false, error: err.error || 'COUPON_ERROR', message: err.message });
        return true;
      }
    } else if (act === 'toggle_coupon') {
      try {
        const cpn = await cStore.toggleCoupon(body.code, body.active, actorName);
        auditTarget = cpn.code;
        auditDetail = cpn.active ? 'Diaktifkan' : 'Dinonaktifkan';
      } catch (err) {
        sendJson(res, err.status || 404, { ok: false, error: err.error || 'COUPON_ERROR', message: err.message });
        return true;
      }
    } else if (act === 'create_announcement') {
      const title = String(body.title || '').trim().slice(0, 90);
      const msg = String(body.message || '').trim().slice(0, 260);
      if (title.length < 3 || msg.length < 5) {
        sendJson(res, 400, { ok: false, error: 'INVALID_ANNOUNCEMENT', message: 'Judul dan pesan pengumuman wajib diisi.' });
        return true;
      }
      stateDoc.announcements.unshift({ id: 'ann-' + crypto.randomBytes(3).toString('hex'), title, message: msg, at: new Date().toISOString(), by: actorName });
      auditTarget = title;
      auditDetail = 'Terbitkan pengumuman in-app';
    } else if (act === 'delete_announcement') {
      stateDoc.announcements = stateDoc.announcements.filter((a) => a.id !== body.id);
      auditTarget = String(body.id || '-');
      auditDetail = 'Hapus pengumuman in-app';
    } else if (act === 'update_telegram_settings') {
      stateDoc.telegramOps.scheduledTimeWib = /^\d{2}:\d{2}$/.test(String(body.scheduledTimeWib || '')) ? body.scheduledTimeWib : stateDoc.telegramOps.scheduledTimeWib;
      stateDoc.telegramOps.dryRunEnabled = typeof body.dryRunEnabled === 'boolean' ? body.dryRunEnabled : stateDoc.telegramOps.dryRunEnabled;
      stateDoc.telegramOps.broadcastEnabled = typeof body.broadcastEnabled === 'boolean' ? body.broadcastEnabled : stateDoc.telegramOps.broadcastEnabled;
      auditTarget = 'TELEGRAM_OPS';
      auditDetail = `Jadwal=${stateDoc.telegramOps.scheduledTimeWib} WIB, DryRun=${stateDoc.telegramOps.dryRunEnabled}`;
    } else if (act === 'run_telegram_dryrun') {
      stateDoc.telegramOps.lastDryRunAt = new Date().toISOString();
      stateDoc.telegramOps.lastDryRunCount = Math.max(0, Number(body.candidateCount) || 0);
      auditTarget = 'TELEGRAM_DRYRUN';
      auditDetail = 'Simulasi siaran kering tercatat tanpa mengirim pesan ke API Telegram';
    } else if (act === 'update_schedule_job') {
      const j = stateDoc.jobs.find((x) => x.id === body.jobId);
      if (!j) {
        sendJson(res, 404, { ok: false, error: 'JOB_NOT_FOUND' });
        return true;
      }
      if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(String(body.timeWib || ''))) j.timeWib = body.timeWib;
      if (typeof body.enabled === 'boolean') j.enabled = body.enabled;
      if (Array.isArray(body.days) && body.days.length) j.days = body.days;
      j.nextRuns = computeNextRunsWib(j.timeWib, j.days, 5);
      auditTarget = j.id;
      auditDetail = `Jadwal ${j.timeWib} WIB (${j.enabled ? 'Aktif' : 'Nonaktif'})`;
    } else if (act === 'update_three_horizon') {
      const hz = stateDoc.threeHorizonConfig.find((h) => h.horizon === body.horizon);
      if (!hz) {
        sendJson(res, 404, { ok: false, error: 'HORIZON_NOT_FOUND' });
        return true;
      }
      const ms = Number(body.minScore);
      const mr = Number(body.minRr);
      if (!Number.isFinite(ms) || ms < 1 || ms > 100 || !Number.isFinite(mr) || mr < 1 || mr > 10) {
        sendJson(res, 400, { ok: false, error: 'INVALID_HORIZON_THRESHOLDS', message: 'Skor min 1-100 dan R:R 1.0-10.0.' });
        return true;
      }
      hz.minScore = ms;
      hz.minRr = Math.round(mr * 10) / 10;
      if (body.maxAgeDays != null) hz.maxAgeDays = Math.max(1, Math.min(30, Number(body.maxAgeDays) || 5));
      auditTarget = hz.horizon;
      auditDetail = `Skor>=${hz.minScore}, R:R>=${hz.minRr}`;
    } else if (act === 'block_ip') {
      const rawIp = String(body.ip || '').trim();
      const reason = String(body.reason || '').trim();
      if (!/^([0-9]{1,3}\.){2,3}([0-9]{1,3}|\*)$/.test(rawIp) || reason.length < 10) {
        sendJson(res, 400, { ok: false, error: 'INVALID_IP_OR_REASON', message: 'IP valid dan alasan minimal 10 karakter wajib diisi.' });
        return true;
      }
      if (stateDoc.blockedIps.some((x) => x.ip === rawIp)) {
        sendJson(res, 409, { ok: false, error: 'IP_ALREADY_BLOCKED' });
        return true;
      }
      stateDoc.blockedIps.unshift({ ip: rawIp, reason: reason.slice(0, 140), at: new Date().toISOString(), by: actorName });
      auditTarget = rawIp;
      auditDetail = `Tambah daftar blokir IP: ${reason.slice(0, 80)}`;
    } else if (act === 'unblock_ip') {
      const reason = String(body.reason || '').trim();
      if (reason.length < 10) {
        sendJson(res, 400, { ok: false, error: 'REASON_TOO_SHORT', message: 'Alasan buka blokir IP minimal 10 karakter.' });
        return true;
      }
      const idx = stateDoc.blockedIps.findIndex((x) => x.ip === String(body.ip || '').trim());
      if (idx < 0) {
        sendJson(res, 404, { ok: false, error: 'IP_NOT_FOUND' });
        return true;
      }
      stateDoc.blockedIps.splice(idx, 1);
      auditTarget = String(body.ip);
      auditDetail = `Buka blokir IP: ${reason.slice(0, 80)}`;
    }

    stateDoc.auditLogs.unshift({
      id: 'aud-' + crypto.randomBytes(4).toString('hex'),
      at: new Date().toISOString(),
      actor: actorName,
      action: act,
      target: auditTarget,
      detail: auditDetail
    });
    stateDoc.auditLogs = stateDoc.auditLogs.slice(0, 120);
    writeJsonStore(adminStorePath, stateDoc);

    const ov = await buildOverviewPayload();
    sendJson(res, 200, { ok: true, action: act, overview: ov });
    return true;
  }

  sendJson(res, 404, { ok: false, error: 'NOT_FOUND' });
  return true;
}

module.exports = {
  ADMIN_SUB_TABS,
  verifyActiveAdmin,
  handleAdminConsoleRequest
};
