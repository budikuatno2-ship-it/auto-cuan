'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const adminConsoleService = require('./admin-console-service');
const couponSsot = require('./coupon-ssot-store');
const quotaState = require('./quota-state');
const quotaConfigStore = require('./quota-config-store');
const adminScheduleStore = require('./admin-schedule-store');
const threeHorizonConfigStore = require('./three-horizon-config-store');
const securityState = require('./security-state');
const whatsNewStore = require('./whats-new-store');
const passwordCredential = require('./password-credential');
const adminSession = require('./admin-session');
const accountRole = require('./account-role');
const vouchers = require('./vouchers');

async function selectAppUserWithRoleFallback(db, field, value, colsWithRole, colsFallback) {
  let res = await db.from('app_users').select(colsWithRole).eq(field, value).maybeSingle();
  if (res && res.error && accountRole.isMissingColumnError(res.error)) {
    res = await db.from('app_users').select(colsFallback).eq(field, value).maybeSingle();
  }
  return res;
}

function isRowAdmin(row) {
  if (!row || typeof row !== 'object') return false;
  return row.is_admin === true || accountRole.resolveAccountRole(row) === 'admin';
}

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
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
  if (!db) {
    if (isProd) {
      return { ok: false, status: 503, error: 'ADMIN_DB_UNAVAILABLE', message: 'Verifikasi Administrator gagal karena basis data tidak tersedia.' };
    }
    return { ok: true };
  }
  try {
    const q = await selectAppUserWithRoleFallback(
      db,
      'id',
      session.userId,
      'id, username, role, is_blocked, is_approved',
      'id, username, is_blocked, is_approved'
    );
    if (!q || q.error) {
      return { ok: false, status: 503, error: 'ADMIN_DB_UNAVAILABLE', message: 'Gagal memverifikasi status Administrator pada basis data.' };
    }
    if (!q.data) {
      return { ok: false, status: 403, error: 'ADMIN_ACCOUNT_MISSING', message: 'Akun Administrator tidak ditemukan pada basis data.' };
    }
    if (q.data.is_blocked === true || q.data.is_approved === false) {
      return { ok: false, status: 403, error: 'ADMIN_ACCOUNT_INACTIVE', message: 'Akun admin dalam keadaan diblokir atau nonaktif.' };
    }
    if (!isRowAdmin(q.data)) {
      return { ok: false, status: 403, error: 'FORBIDDEN_ADMIN_ONLY', message: 'Hak akses Administrator tidak aktif pada basis data.' };
    }
    return { ok: true };
  } catch (_) {
    return { ok: false, status: 503, error: 'ADMIN_DB_UNAVAILABLE', message: 'Gagal memverifikasi status Administrator pada basis data.' };
  }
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
  const useIsoStores = Boolean(opts.personalStoreDir && !opts.useCanonicalGlobalStores);
  const quotaOpts = opts.quotaOpsConfigPath
    ? { storePath: opts.quotaOpsConfigPath, auditPath: path.join(path.dirname(opts.quotaOpsConfigPath), 'quota-ops-audit.log.jsonl') }
    : (useIsoStores
      ? { storePath: path.join(storeDir, 'quota-ops-config.json'), auditPath: path.join(storeDir, 'quota-ops-audit.log.jsonl') }
      : {});
  const schedOpts = opts.scheduleConfigPath
    ? { storePath: opts.scheduleConfigPath, historyDir: path.join(path.dirname(opts.scheduleConfigPath), 'admin-schedule-history'), auditPath: path.join(path.dirname(opts.scheduleConfigPath), 'admin-schedule-audit.log.jsonl') }
    : (useIsoStores
      ? { storePath: path.join(storeDir, 'admin-schedule-config.json'), historyDir: path.join(storeDir, 'admin-schedule-history'), auditPath: path.join(storeDir, 'admin-schedule-audit.log.jsonl') }
      : {});
  const thOpts = opts.threeHorizonConfigPath
    ? { filePath: opts.threeHorizonConfigPath, auditPath: path.join(path.dirname(opts.threeHorizonConfigPath), 'three-horizon-audit.jsonl') }
    : (useIsoStores
      ? { filePath: path.join(storeDir, 'three-horizon-config.json'), auditPath: path.join(storeDir, 'three-horizon-audit.jsonl') }
      : {});
  const wnOpts = useIsoStores
    ? { storePath: path.join(storeDir, 'whats-new-releases.json'), backupDir: path.join(storeDir, 'whats-new-backups'), acksPath: path.join(storeDir, 'whats-new-acks.jsonl'), auditPath: path.join(storeDir, 'whats-new-audit.jsonl') }
    : {};
  const secRoot = opts.customRootDir || (useIsoStores ? storeDir : rootDir);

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
  }

  function mapCanonicalJobs(schedDoc) {
    const pubDoc = adminScheduleStore.getPublicDoc(schedDoc || {});
    const list = (pubDoc && Array.isArray(pubDoc.jobs) ? pubDoc.jobs : []).slice(0, 16);
    if (!list.length) return buildDefaultJobs(resolveDataJson);
    return list.map((j) => {
      const days = Array.isArray(j.days) && j.days.length ? j.days.map((idx) => DAYS_ID[Number(idx)] || 'Sen') : ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'];
      const timeWib = j.timeWIB || '17:00';
      return {
        id: j.key,
        name: j.name || j.key,
        timeWib,
        days,
        enabled: j.enabled !== false,
        editable: j.editable !== false,
        status: j.enabled === false ? 'NONAKTIF' : 'TERJADWAL',
        costClass: j.costClass || 'ZERO_QUOTA',
        nextRuns: computeNextRunsWib(timeWib, days, 5)
      };
    });
  }

  function syncCanonicalQuotaDocIntoView(qDoc) {
    if (!qDoc || typeof qDoc !== 'object' || Number(qDoc.version || 0) === 0) return;
    if (qDoc.configuredOperatingCap != null) stateDoc.quotas.maxQuota = Number(qDoc.configuredOperatingCap);
    if (qDoc.reserveFloorWeekday != null) {
      stateDoc.quotas.reserveFloor = Number(qDoc.reserveFloorWeekday);
      stateDoc.quotas.weekdayOperationalLimit = Number(qDoc.reserveFloorWeekday);
    }
    if (qDoc.weekdayBackfillLimit != null) stateDoc.quotas.weekdayBackfill = Number(qDoc.weekdayBackfillLimit);
    if (qDoc.weekendBackfillLimit != null) stateDoc.quotas.weekendBackfill = Number(qDoc.weekendBackfillLimit);
    if (qDoc.reserveFloorWeekend != null) stateDoc.quotas.reserveFloorWeekend = Number(qDoc.reserveFloorWeekend);
    if (qDoc.holidayManualMode) {
      stateDoc.quotas.holidayOverride = qDoc.holidayManualMode === 'libur' ? 'FORCE_HOLIDAY' : (qDoc.holidayManualMode === 'buka' ? 'FORCE_WORKDAY' : 'AUTO');
    }
    if (qDoc.hardStopWIB) stateDoc.quotaAdvanced.hardStopWib = qDoc.hardStopWIB;
    if (qDoc.staleThresholdMinutes != null) stateDoc.quotaAdvanced.staleThresholdMinutes = Number(qDoc.staleThresholdMinutes);
    if (qDoc.killSwitch != null || qDoc.lowQuotaMode != null) {
      stateDoc.quotaAdvanced.emergencyKillSwitch = Boolean(qDoc.killSwitch || qDoc.lowQuotaMode);
    }
    if (qDoc.pausedServices && typeof qDoc.pausedServices === 'object') {
      stateDoc.quotaAdvanced.pausedServices = { ...stateDoc.quotaAdvanced.pausedServices, ...qDoc.pausedServices };
    }
  }

  // Hydrate canonical stores on entry so Admin UI never diverges from production SSOT
  try {
    const cq = quotaConfigStore.get(quotaOpts);
    if (cq && cq.ok && cq.doc) syncCanonicalQuotaDocIntoView(cq.doc);
  } catch (_) {}
  try {
    const cs = adminScheduleStore.get(schedOpts);
    if (cs && cs.ok && cs.doc) stateDoc.jobs = mapCanonicalJobs(cs.doc);
  } catch (_) {}
  try {
    const secFile = path.join(secRoot, 'data', 'security', 'security-state.json');
    if (fs.existsSync(secFile)) {
      const sd = securityState.readState(secRoot);
      stateDoc.blockedIps = (sd.blockedIps || []).map((b) => ({
        ip: b.ip,
        reason: b.reason,
        at: b.at || null,
        by: b.by || 'admin',
        enforcementLayer: 'APP_SHIELD'
      }));
    }
  } catch (_) {}
  try {
    const thRes = threeHorizonConfigStore.get(thOpts);
    if (thRes && thRes.ok && thRes.doc && thRes.doc.horizons) {
      const minRrGlobal = Number(thRes.doc.minRr || 1.5);
      stateDoc.threeHorizonConfig = Object.values(thRes.doc.horizons).map((h) => ({
        horizon: h.key,
        label: h.holdingLabel || h.label || h.key,
        minScore: (stateDoc.threeHorizonConfig.find((x) => x.horizon === h.key) || {}).minScore || 70,
        minRr: h.minRr != null ? Number(h.minRr) : minRrGlobal,
        lookbackDays: Number(h.lookbackDays || 5),
        maxAgeDays: (stateDoc.threeHorizonConfig.find((x) => x.horizon === h.key) || {}).maxAgeDays || 3,
        weights: h.weights || null
      }));
    }
  } catch (_) {}

  async function buildOverviewPayload() {
    let realUsers = stateDoc.users;
    let pendingList = stateDoc.pendingAccounts;

    if (db) {
      try {
        let uq = await db.from('app_users').select('id, username, email, role, is_blocked, is_approved, created_at').order('created_at', { ascending: false }).limit(200);
        if (uq && uq.error && accountRole.isMissingColumnError(uq.error)) {
          uq = await db.from('app_users').select('id, username, email, is_blocked, is_approved, created_at').order('created_at', { ascending: false }).limit(200);
        }
        if (uq && !uq.error && Array.isArray(uq.data)) {
          realUsers = uq.data.map((u) => {
            const adminFlag = isRowAdmin(u);
            return {
              id: String(u.id),
              username: String(u.username || ''),
              email: u.email || '-',
              role: adminFlag ? 'ADMIN' : 'MEMBER',
              isAdmin: adminFlag,
              status: u.is_blocked ? 'SUSPENDED' : 'ACTIVE',
              approved: u.is_approved !== false,
              telegramLinked: null
            };
          });
          pendingList = realUsers.filter((u) => !u.approved && u.status !== 'SUSPENDED').map((u) => ({
            id: u.id,
            username: u.username,
            email: u.email,
            status: 'PENDING'
          }));
        }
        const mCfgRes = await db.from('app_settings').select('value').eq('key', 'maintenance_config').maybeSingle();
        if (mCfgRes && !mCfgRes.error && mCfgRes.data && mCfgRes.data.value) {
          const mv = mCfgRes.data.value;
          stateDoc.maintenance = {
            ...stateDoc.maintenance,
            enabled: Boolean(mv.maintenanceMode),
            message: String(mv.message || stateDoc.maintenance.message || ''),
            startsAt: mv.startsAt || stateDoc.maintenance.startsAt || null,
            endsAt: mv.endsAt || stateDoc.maintenance.endsAt || null
          };
        }
      } catch (_) {}
    }

    try {
      adminConsoleService.recordHeartbeat(session.username, '/admin-console', 'Admin Web', session.role);
    } catch (_) {}

    const secStatus = adminConsoleService.getSecurityStatus(secRoot);
    const opStatus = adminConsoleService.getOperationalStatus(secRoot);
    const completeness = adminConsoleService.getCompletenessSummary(secRoot);
    const dataHealth = adminConsoleService.inspectDataHealth(secRoot);
    const forecast = adminConsoleService.getBackfillForecast(secRoot);
    const freshness = adminConsoleService.getDatasetFreshness(secRoot);
    const onlineUsers = adminConsoleService.getOnlineList();

    let coupons = [];
    let couponSourceStatus = 'LOCAL_DEV_STORE';
    if (db) {
      couponSourceStatus = 'SUPABASE_VOUCHERS';
      try {
        const vq = await db
          .from('subscription_vouchers')
          .select('id, code_hint, plan_code, duration_days, max_redemptions, redemption_count, active, expires_at, created_at, revoked_at')
          .order('created_at', { ascending: false })
          .limit(100);
        if (vq && !vq.error && Array.isArray(vq.data)) {
          coupons = vq.data.map((v) => {
            const used = Number(v.redemption_count || 0);
            const maxRed = v.max_redemptions == null ? null : Number(v.max_redemptions);
            const isActive = Boolean(v.active) && !v.revoked_at;
            const isExpired = Boolean(v.expires_at && Date.parse(v.expires_at) < Date.now());
            const exhausted = maxRed !== null && used >= maxRed;
            const effectiveStatus = !isActive ? 'NONAKTIF' : (isExpired ? 'KADALUWARSA' : (exhausted ? 'HABIS' : 'AKTIF'));
            return {
              id: v.id,
              code: '****-' + String(v.code_hint || '????'),
              codeHint: v.code_hint || null,
              planCode: v.plan_code,
              durationDays: v.duration_days,
              label: `${v.plan_code || 'PAKET'} (${v.duration_days || '-'} hr)`,
              used,
              maxRedemptions: maxRed,
              unlimited: maxRed === null,
              active: isActive,
              effectiveStatus,
              expiresAt: v.expires_at || null,
              createdAt: v.created_at || null,
              source: 'supabase:subscription_vouchers'
            };
          });
        } else {
          couponSourceStatus = 'DB_ERROR';
        }
      } catch (_) {
        couponSourceStatus = 'DB_ERROR';
      }
    } else if (!isProduction) {
      coupons = cStore.listAllForAdmin().map((c) => Object.assign({}, c, { source: 'local_dev_store' }));
    } else {
      couponSourceStatus = 'DB_UNAVAILABLE';
    }

    const onlineRows = Array.isArray(onlineUsers?.rows) ? onlineUsers.rows : (Array.isArray(onlineUsers) ? onlineUsers : []);
    const onlineCountNow = onlineUsers?.summary?.online_now != null
      ? Number(onlineUsers.summary.online_now)
      : onlineRows.filter((u) => u.status_code === 'online').length;
    const verifiedCapVal = qSnap?.upstreamDailyLimit != null
      ? qSnap.upstreamDailyLimit
      : (qSnap?.limit != null && qSnap.limit !== stateDoc.quotas.maxQuota ? qSnap.limit : null);

    return {
      ok: true,
      storageMode: db ? 'supabase' : 'local_dev_store',
      couponSourceStatus,
      canonicalAuthorities: {
        quotas: quotaOpts.storePath || quotaConfigStore.STORE_PATH,
        schedules: schedOpts.storePath || adminScheduleStore.STORE_PATH,
        threeHorizon: thOpts.filePath || 'data/three-horizon-config.json',
        security: path.join(secRoot, 'data', 'security', 'security-state.json'),
        announcements: wnOpts.storePath || whatsNewStore.STORE_PATH,
        maintenance: db ? 'supabase:app_settings' : 'local_dev_store',
        users: db ? 'supabase:app_users' : 'local_dev_store',
        coupons: db ? 'supabase:subscription_vouchers' : (isProduction ? 'unavailable' : 'coupon_ssot_store')
      },
      securityEnforcementScope: 'Application security shield & state file (not OS firewall UFW/iptables).',
      subTabs: ADMIN_SUB_TABS,
      summary: {
        onlineCount: onlineCountNow,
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
        providerTelemetryStatus: qSnap?.upstreamDailyLimit != null ? 'LIVE_UPSTREAM' : (verifiedCapVal != null ? 'VERIFIED_SYNC' : 'DATA_UNAVAILABLE_UPSTREAM'),
        serviceStatus: opStatus?.ok ? 'OPERASIONAL' : 'PERLU_PERHATIAN',
        packageName: stateDoc.quotas.packageName || 'Stock Arjum',
        packageExpiresAt: stateDoc.quotas.packageExpiresAt,
        resetScheduleWib: '00:00 WIB',
        usedToday: qSnap?.usedToday ?? 0,
        dailyLimit: qSnap?.limit ?? stateDoc.quotas.maxQuota,
        verifiedUpstream: {
          limit: qSnap?.upstreamDailyLimit ?? qSnap?.limit ?? null,
          usedToday: qSnap?.upstreamUsedToday ?? qSnap?.usedToday ?? null,
          source: qSnap?.limitSource || (qSnap?.upstreamDailyLimit != null ? 'quota-state/quota-limit' : null),
          isSynchronized: qSnap?.upstreamDailyLimit != null || qSnap?.limit != null
        },
        configuredCap: stateDoc.quotas,
        advancedControls: stateDoc.quotaAdvanced,
        upstreamReadOnlyNotice: 'Statistik pemakaian langsung Stock Arjum bersifat read-only dari telemetri pipeline server; tidak pernah memanggil API berbayar dari browser.'
      },
      securityTelemetry: secStatus,
      operationalTelemetry: opStatus,
      completenessSummary: completeness,
      dataHealth,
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
      if (db) {
        const lookup = body.accountId
          ? await db.from('app_users').select('id, username, is_approved, is_blocked').eq('id', body.accountId).maybeSingle()
          : await db.from('app_users').select('id, username, is_approved, is_blocked').eq('username', String(body.username || '').trim().toLowerCase()).maybeSingle();
        if (lookup?.error || !lookup?.data) {
          sendJson(res, 404, { ok: false, error: 'ACCOUNT_NOT_FOUND', message: 'Antrean akun tidak ditemukan pada database.' });
          return true;
        }
        const rowU = lookup.data;
        if (rowU.is_approved === true) {
          sendJson(res, 409, { ok: false, error: 'INVALID_STATE_TRANSITION', message: 'Akun sudah disetujui sebelumnya.' });
          return true;
        }
        let tgVerified = Boolean(rowU.telegram_user_id);
        if (!tgVerified) {
          try {
            const tv = await db.from('app_user_telegram_verifications').select('telegram_user_id').eq('user_id', rowU.id).not('telegram_user_id', 'is', null).limit(1).maybeSingle();
            tgVerified = Boolean(tv && !tv.error && tv.data && tv.data.telegram_user_id);
          } catch (_) {}
        }
        if (!tgVerified) {
          try {
            const tl = await db.from('telegram_subscription_links').select('telegram_user_id').eq('user_id', rowU.id).eq('link_state', 'linked').limit(1).maybeSingle();
            tgVerified = Boolean(tl && !tl.error && tl.data && tl.data.telegram_user_id);
          } catch (_) {}
        }
        if (!tgVerified) {
          sendJson(res, 400, { ok: false, error: 'TELEGRAM_NOT_VERIFIED', message: 'Akun wajib menyelesaikan verifikasi Telegram sebelum disetujui.' });
          return true;
        }
        const upd = await db.from('app_users').update({ is_approved: true }).eq('id', rowU.id);
        if (upd?.error) {
          sendJson(res, 500, { ok: false, error: 'DB_UPDATE_FAILED', message: 'Gagal menyetujui akun pada Supabase.' });
          return true;
        }
        auditTarget = rowU.username || String(rowU.id);
        auditDetail = 'Setujui aktivasi akun baru (Supabase app_users)';
      } else {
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
      }
    } else if (act === 'reject_account') {
      const targetKey = String(body.accountId || body.username || '').trim().toLowerCase();
      if (targetKey === 'budi' || targetKey === String(session.userId).toLowerCase() || targetKey === String(session.username || '').toLowerCase()) {
        sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Akun Admin terlindungi tidak dapat ditolak atau dinonaktifkan.' });
        return true;
      }
      if (db) {
        const lookup = body.accountId
          ? await selectAppUserWithRoleFallback(db, 'id', body.accountId, 'id, username, role', 'id, username')
          : await selectAppUserWithRoleFallback(db, 'username', targetKey, 'id, username, role', 'id, username');
        if (lookup?.error || !lookup?.data) {
          sendJson(res, 404, { ok: false, error: 'ACCOUNT_NOT_FOUND' });
          return true;
        }
        if (isRowAdmin(lookup.data)) {
          sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Akun Admin terlindungi tidak dapat ditolak.' });
          return true;
        }
        await db.from('app_users').update({ is_approved: false, is_blocked: true }).eq('id', lookup.data.id);
        auditTarget = lookup.data.username || String(lookup.data.id);
        auditDetail = 'Tolak pendaftaran akun (Supabase app_users)';
      } else {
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
      }
    } else if (act === 'toggle_user_status') {
      const reason = String(body.reason || '').trim();
      if (reason.length < 10) {
        sendJson(res, 400, { ok: false, error: 'REASON_TOO_SHORT', message: 'Alasan perubahan status akun wajib minimal 10 karakter.' });
        return true;
      }
      if (db) {
        const lookup = body.userId
          ? await selectAppUserWithRoleFallback(db, 'id', body.userId, 'id, username, role, is_blocked', 'id, username, is_blocked')
          : await selectAppUserWithRoleFallback(db, 'username', String(body.username || '').trim().toLowerCase(), 'id, username, role, is_blocked', 'id, username, is_blocked');
        if (lookup?.error || !lookup?.data) {
          sendJson(res, 404, { ok: false, error: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan pada Supabase.' });
          return true;
        }
        const du = lookup.data;
        const isSelf = String(du.id) === String(session.userId) || String(du.username || '').toLowerCase() === String(session.username || '').toLowerCase();
        if (isSelf || isRowAdmin(du)) {
          sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Dilarang memblokir atau menonaktifkan akun sendiri, budi, atau Admin.' });
          return true;
        }
        const nextBlocked = !Boolean(du.is_blocked);
        const upd = await db.from('app_users').update({ is_blocked: nextBlocked }).eq('id', du.id);
        if (upd?.error) {
          sendJson(res, 500, { ok: false, error: 'DB_UPDATE_FAILED', message: 'Gagal memperbarui status user di Supabase.' });
          return true;
        }
        if (nextBlocked) {
          try {
            await adminSession.setSessionRevokedAt(db, du.id);
          } catch (_) {}
        }
        auditTarget = du.username || String(du.id);
        auditDetail = `Status menjadi ${nextBlocked ? 'SUSPENDED' : 'ACTIVE'} (Supabase): ${reason.slice(0, 120)}`;
      } else {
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
        auditTarget = usr.username || usr.id;
        auditDetail = `Status menjadi ${usr.status}: ${usr.lastStatusReason}`;
      }
    } else if (act === 'reset_user_devices') {
      if (db) {
        const lookup = body.userId
          ? await selectAppUserWithRoleFallback(db, 'id', body.userId, 'id, username, role', 'id, username')
          : await selectAppUserWithRoleFallback(db, 'username', String(body.username || '').trim().toLowerCase(), 'id, username, role', 'id, username');
        if (lookup?.error || !lookup?.data) {
          sendJson(res, 404, { ok: false, error: 'USER_NOT_FOUND' });
          return true;
        }
        if (isRowAdmin(lookup.data)) {
          sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Tidak dapat mereset perangkat akun Admin utama.' });
          return true;
        }
        await db.from('app_users').update({ devices: [] }).eq('id', lookup.data.id);
        auditTarget = lookup.data.username || String(lookup.data.id);
        auditDetail = 'Reset daftar perangkat pengguna (Supabase)';
      } else {
        const usr = stateDoc.users.find((u) => u.id === body.userId || u.username === body.username);
        if (!usr) {
          sendJson(res, 404, { ok: false, error: 'USER_NOT_FOUND' });
          return true;
        }
        if (String(usr.username || '').toLowerCase() === 'budi') {
          sendJson(res, 400, { ok: false, error: 'CANNOT_MODIFY_PROTECTED_ADMIN', message: 'Tidak dapat mereset perangkat akun Admin utama.' });
          return true;
        }
        auditTarget = usr.username || usr.id;
        auditDetail = 'Reset daftar perangkat pengguna';
      }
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
      if (db) {
        const cfgPayload = {
          maintenanceMode: body.enabled,
          geminiAiEnabled: true,
          message: msg,
          startsAt: body.startsAt || null,
          endsAt: body.endsAt || null,
          updatedBy: actorName,
          updatedAt: new Date().toISOString()
        };
        const ex = await db.from('app_settings').select('key').eq('key', 'maintenance_config').maybeSingle();
        const opRes = (ex && ex.data)
          ? await db.from('app_settings').update({ value: cfgPayload }).eq('key', 'maintenance_config')
          : await db.from('app_settings').insert({ key: 'maintenance_config', value: cfgPayload });
        if (opRes?.error) {
          sendJson(res, 500, { ok: false, error: 'MAINTENANCE_DB_SAVE_FAILED', message: 'Gagal menyimpan maintenance ke app_settings.' });
          return true;
        }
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
      const holidayCanonical = body.holidayOverride === 'FORCE_HOLIDAY' ? 'libur' : (body.holidayOverride === 'FORCE_WORKDAY' ? 'buka' : 'normal');
      const putRes = quotaConfigStore.put({
        configuredOperatingCap: Math.round(maxQuota),
        reserveFloorWeekday: Math.round(reserveFloor),
        weekdayBackfillLimit: Math.round(weekdayBackfill),
        weekendBackfillLimit: Math.round(weekendBackfill),
        reserveFloorWeekend: Math.round(reserveFloorWeekend),
        holidayManualMode: holidayCanonical
      }, {
        actor: actorName,
        reason: 'Admin Console update_quotas',
        ...quotaOpts
      });
      if (!putRes.ok) {
        sendJson(res, 400, { ok: false, error: 'CANONICAL_QUOTA_SAVE_FAILED', message: (putRes.errors || [putRes.reason]).join('; ') });
        return true;
      }
      syncCanonicalQuotaDocIntoView(putRes.doc);
      stateDoc.quotas.holidayOverride = ['AUTO', 'FORCE_HOLIDAY', 'FORCE_WORKDAY'].includes(body.holidayOverride) ? body.holidayOverride : stateDoc.quotas.holidayOverride;
      stateDoc.quotaMutations.unshift({
        id: 'qmut-' + crypto.randomBytes(3).toString('hex'),
        at: new Date().toISOString(),
        actor: actorName,
        summary: `Cap=${stateDoc.quotas.maxQuota}, Cadangan=${stateDoc.quotas.reserveFloor} (v${putRes.version})`
      });
      stateDoc.quotaMutations = stateDoc.quotaMutations.slice(0, 30);
      auditTarget = 'QUOTA_POLICY';
      auditDetail = `Max=${stateDoc.quotas.maxQuota}, Reserve=${stateDoc.quotas.reserveFloor}, v${putRes.version}`;
    } else if (act === 'update_quota_advanced') {
      const hardStopWIB = /^\d{2}:\d{2}$/.test(String(body.hardStopWib || '')) ? body.hardStopWib : stateDoc.quotaAdvanced.hardStopWib;
      const staleThresholdMinutes = Math.max(5, Math.min(1440, Number(body.staleThresholdMinutes) || 120));
      const killSwitch = Boolean(body.emergencyKillSwitch);
      const pausedServices = body.pausedServices && typeof body.pausedServices === 'object' ? body.pausedServices : stateDoc.quotaAdvanced.pausedServices;
      const putRes = quotaConfigStore.put({
        hardStopWIB,
        staleThresholdMinutes,
        killSwitch,
        lowQuotaMode: killSwitch,
        pausedServices
      }, {
        actor: actorName,
        reason: 'Admin Console update_quota_advanced',
        ...quotaOpts
      });
      if (!putRes.ok) {
        sendJson(res, 400, { ok: false, error: 'CANONICAL_QUOTA_SAVE_FAILED', message: (putRes.errors || [putRes.reason]).join('; ') });
        return true;
      }
      syncCanonicalQuotaDocIntoView(putRes.doc);
      stateDoc.quotaAdvanced.throughputRpm = Math.max(1, Math.min(300, Number(body.throughputRpm) || 40));
      auditTarget = 'QUOTA_ADVANCED';
      auditDetail = `KillSwitch=${stateDoc.quotaAdvanced.emergencyKillSwitch}, HardStop=${stateDoc.quotaAdvanced.hardStopWib}, v${putRes.version}`;
    } else if (act === 'create_coupon') {
      if (db) {
        const planDaysMap = {
          PREMIUM_1_MONTH: 30,
          PREMIUM_2_MONTHS: 60,
          PREMIUM_3_MONTHS: 90,
          LIFETIME: 1
        };
        const planCode = planDaysMap[body.planCode] ? body.planCode : 'PREMIUM_1_MONTH';
        const durationDays = planDaysMap[planCode];
        const maxRed = Math.max(1, Math.min(100000, Number(body.maxRedemptions) || 50));
        const normCode = vouchers.normalizeVoucherCode(body.code || body.voucher_code || '');
        if (!normCode || normCode.length < 6) {
          sendJson(res, 400, { ok: false, error: 'INVALID_VOUCHER_CODE', message: 'Kode voucher minimal 6 karakter alfanumerik.' });
          return true;
        }
        let codeHash;
        try { codeHash = vouchers.voucherCodeHash(normCode); } catch (_) {
          sendJson(res, 400, { ok: false, error: 'INVALID_VOUCHER_CODE', message: 'Format kode voucher tidak valid.' });
          return true;
        }
        const hint = normCode.slice(-4);
        const rpcRes = await db.rpc('create_subscription_voucher', {
          p_voucher_code_hash: codeHash,
          p_voucher_code_hint: hint,
          p_plan_code: planCode,
          p_duration_days: durationDays,
          p_max_redemptions: maxRed,
          p_actor_user_id: session.userId
        });
        if (rpcRes?.error) {
          sendJson(res, 409, { ok: false, error: 'VOUCHER_CREATE_FAILED', message: rpcRes.error.message || 'Gagal membuat voucher di Supabase.' });
          return true;
        }
        auditTarget = '****-' + hint;
        auditDetail = `Buat voucher Supabase (${planCode}, kuota ${maxRed})`;
      } else if (isProduction) {
        sendJson(res, 503, { ok: false, error: 'STORAGE_UNAVAILABLE', message: 'Supabase diperlukan untuk membuat voucher di produksi.' });
        return true;
      } else {
        try {
          const cpn = await cStore.createCoupon(body, actorName);
          auditTarget = cpn.code;
          auditDetail = `Kupon baru (${cpn.discountType} ${cpn.discountValue})`;
        } catch (err) {
          sendJson(res, err.status || 400, { ok: false, error: err.error || 'COUPON_ERROR', message: err.message });
          return true;
        }
      }
    } else if (act === 'toggle_coupon') {
      if (db) {
        const voucherId = body.id ? String(body.id).trim() : null;
        if (!voucherId) {
          sendJson(res, 400, { ok: false, error: 'VOUCHER_ID_REQUIRED', message: 'ID voucher Supabase wajib disertakan.' });
          return true;
        }
        const cur = await db.from('subscription_vouchers').select('id, code_hint, active, revoked_at').eq('id', voucherId).maybeSingle();
        if (cur?.error || !cur?.data) {
          sendJson(res, 404, { ok: false, error: 'VOUCHER_NOT_FOUND', message: 'Voucher tidak ditemukan di Supabase.' });
          return true;
        }
        const nextActive = typeof body.active === 'boolean' ? body.active : !(Boolean(cur.data.active) && !cur.data.revoked_at);
        const upd = await db.from('subscription_vouchers').update({
          active: nextActive,
          revoked_at: nextActive ? null : new Date().toISOString()
        }).eq('id', voucherId);
        if (upd?.error) {
          sendJson(res, 500, { ok: false, error: 'VOUCHER_UPDATE_FAILED', message: 'Gagal memperbarui status voucher di Supabase.' });
          return true;
        }
        auditTarget = '****-' + (cur.data.code_hint || voucherId.slice(-4));
        auditDetail = nextActive ? 'Voucher diaktifkan (Supabase)' : 'Voucher dinonaktifkan (Supabase)';
      } else if (isProduction) {
        sendJson(res, 503, { ok: false, error: 'STORAGE_UNAVAILABLE', message: 'Supabase diperlukan untuk mengubah voucher di produksi.' });
        return true;
      } else {
        try {
          const cpn = await cStore.toggleCoupon(body.code, body.active, actorName);
          auditTarget = cpn.code;
          auditDetail = cpn.active ? 'Diaktifkan' : 'Dinonaktifkan';
        } catch (err) {
          sendJson(res, err.status || 404, { ok: false, error: err.error || 'COUPON_ERROR', message: err.message });
          return true;
        }
      }
    } else if (act === 'create_announcement') {
      const title = String(body.title || '').trim().slice(0, 90);
      const msg = String(body.message || '').trim().slice(0, 260);
      if (title.length < 3 || msg.length < 5) {
        sendJson(res, 400, { ok: false, error: 'INVALID_ANNOUNCEMENT', message: 'Judul dan pesan pengumuman wajib diisi.' });
        return true;
      }
      const draft = whatsNewStore.createDraft({ title, summary: msg, items: [msg] }, { actor: actorName, ...wnOpts });
      let relId = 'ann-' + crypto.randomBytes(3).toString('hex');
      if (draft.ok && draft.release) {
        whatsNewStore.publish(draft.release.release_id, { actor: actorName, ...wnOpts });
        relId = draft.release.release_id;
      }
      stateDoc.announcements.unshift({ id: relId, title, message: msg, at: new Date().toISOString(), by: actorName });
      auditTarget = title;
      auditDetail = 'Terbitkan pengumuman in-app (whats-new-store)';
    } else if (act === 'delete_announcement') {
      if (body.id && String(body.id).startsWith('rel_')) {
        whatsNewStore.archive(String(body.id), { actor: actorName, ...wnOpts });
      }
      stateDoc.announcements = stateDoc.announcements.filter((a) => a.id !== body.id);
      auditTarget = String(body.id || '-');
      auditDetail = 'Arsipkan/hapus pengumuman in-app';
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
      const jobKey = String(body.jobId || '').trim();
      const j = stateDoc.jobs.find((x) => x.id === jobKey);
      if (!j) {
        sendJson(res, 404, { ok: false, error: 'JOB_NOT_FOUND' });
        return true;
      }
      if (adminScheduleStore.JOB_BY_KEY[jobKey]) {
        const jobPatch = {};
        if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(String(body.timeWib || ''))) jobPatch.timeWIB = body.timeWib;
        if (typeof body.enabled === 'boolean') jobPatch.enabled = body.enabled;
        if (Array.isArray(body.days) && body.days.length) {
          const dayIdx = body.days.map((d) => typeof d === 'number' ? d : DAYS_ID.indexOf(String(d))).filter((n) => n >= 0 && n <= 6);
          if (dayIdx.length) jobPatch.days = dayIdx;
        }
        const putSched = adminScheduleStore.put({ jobs: { [jobKey]: jobPatch } }, {
          actor: actorName,
          reason: 'Admin Console update_schedule_job',
          ...schedOpts
        });
        if (!putSched.ok) {
          sendJson(res, putSched.reason === 'COLLISION' ? 409 : 400, {
            ok: false,
            error: putSched.reason || 'SCHEDULE_SAVE_FAILED',
            message: (putSched.errors || [putSched.reason === 'COLLISION' ? 'Bentrok jadwal pipeline terdeteksi.' : 'Pembaruan jadwal ditolak.']).join('; '),
            collisions: putSched.collisions || []
          });
          return true;
        }
        stateDoc.jobs = mapCanonicalJobs(putSched.doc);
      } else {
        if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(String(body.timeWib || ''))) j.timeWib = body.timeWib;
        if (typeof body.enabled === 'boolean') j.enabled = body.enabled;
        if (Array.isArray(body.days) && body.days.length) j.days = body.days;
        j.nextRuns = computeNextRunsWib(j.timeWib, j.days, 5);
      }
      auditTarget = jobKey;
      const updatedJob = stateDoc.jobs.find((x) => x.id === jobKey) || j;
      auditDetail = `Jadwal ${updatedJob.timeWib} WIB (${updatedJob.enabled ? 'Aktif' : 'Nonaktif'})`;
    } else if (act === 'update_three_horizon') {
      const hz = stateDoc.threeHorizonConfig.find((h) => h.horizon === body.horizon);
      if (!hz) {
        sendJson(res, 404, { ok: false, error: 'HORIZON_NOT_FOUND' });
        return true;
      }
      const ms = Number(body.minScore);
      const mr = Number(body.minRr);
      if (!Number.isFinite(ms) || ms < 1 || ms > 100 || !Number.isFinite(mr) || mr < 1.2 || mr > 5) {
        sendJson(res, 400, { ok: false, error: 'INVALID_HORIZON_THRESHOLDS', message: 'Skor min 1-100 dan R:R 1.2-5.0.' });
        return true;
      }
      const thPut = threeHorizonConfigStore.put(
        { minRr: Math.round(mr * 10) / 10, horizons: { [hz.horizon]: body.lookbackDays ? { lookbackDays: Number(body.lookbackDays) } : {} } },
        { actor: actorName, reason: `Admin Console update_three_horizon (${hz.horizon})` },
        thOpts
      );
      if (!thPut.ok) {
        sendJson(res, 400, { ok: false, error: 'THREE_HORIZON_SAVE_FAILED', message: (thPut.errors || [thPut.reason]).join('; ') });
        return true;
      }
      hz.minScore = ms;
      hz.minRr = Math.round(mr * 10) / 10;
      if (body.maxAgeDays != null) hz.maxAgeDays = Math.max(1, Math.min(30, Number(body.maxAgeDays) || 5));
      auditTarget = hz.horizon;
      auditDetail = `Skor>=${hz.minScore}, R:R>=${hz.minRr} (v${thPut.version})`;
    } else if (act === 'block_ip') {
      const rawIp = String(body.ip || '').trim();
      const reason = String(body.reason || '').trim();
      if (!/^([0-9]{1,3}\.){2,3}([0-9]{1,3}|\*)$/.test(rawIp) || reason.length < 10) {
        sendJson(res, 400, { ok: false, error: 'INVALID_IP_OR_REASON', message: 'IP valid dan alasan minimal 10 karakter wajib diisi.' });
        return true;
      }
      const secDoc = securityState.readState(secRoot);
      if ((secDoc.blockedIps || []).some((x) => String(x.ip) === rawIp) || stateDoc.blockedIps.some((x) => x.ip === rawIp)) {
        sendJson(res, 409, { ok: false, error: 'IP_ALREADY_BLOCKED' });
        return true;
      }
      securityState.upsertBlockedIp(secDoc, { ip: rawIp, reason: reason.slice(0, 140), by: actorName });
      securityState.refreshDerived(secDoc);
      securityState.writeState(secDoc, secRoot);
      stateDoc.blockedIps = (secDoc.blockedIps || []).map((b) => ({
        ip: b.ip,
        reason: b.reason,
        at: b.at,
        by: b.by,
        enforcementLayer: 'APP_SHIELD'
      }));
      auditTarget = rawIp;
      auditDetail = `Tambah daftar blokir IP app-shield: ${reason.slice(0, 80)}`;
    } else if (act === 'unblock_ip') {
      const reason = String(body.reason || '').trim();
      if (reason.length < 10) {
        sendJson(res, 400, { ok: false, error: 'REASON_TOO_SHORT', message: 'Alasan buka blokir IP minimal 10 karakter.' });
        return true;
      }
      const targetIp = String(body.ip || '').trim();
      const secDoc = securityState.readState(secRoot);
      const removedCanonical = securityState.removeBlockedIp(secDoc, targetIp);
      const idx = stateDoc.blockedIps.findIndex((x) => x.ip === targetIp);
      if (!removedCanonical && idx < 0) {
        sendJson(res, 404, { ok: false, error: 'IP_NOT_FOUND' });
        return true;
      }
      if (removedCanonical) {
        securityState.refreshDerived(secDoc);
        securityState.writeState(secDoc, secRoot);
      }
      if (idx >= 0) stateDoc.blockedIps.splice(idx, 1);
      auditTarget = targetIp;
      auditDetail = `Buka blokir IP app-shield: ${reason.slice(0, 80)}`;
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
