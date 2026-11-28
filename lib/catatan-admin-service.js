'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const VALID_STRATEGIES = Object.freeze(['DayTrade', 'Swing']);
const VALID_STATUSES = Object.freeze([
  'Aktif',
  'Di area pantau',
  'Kena target',
  'Kena batas risiko',
  'Ditutup admin',
  'Kedaluwarsa',
  'Draft'
]);
const ACTIVE_STATUSES = new Set(['Aktif', 'Di area pantau']);
const HISTORY_STATUSES = new Set(['Kena target', 'Kena batas risiko', 'Ditutup admin', 'Kedaluwarsa']);

const FORBIDDEN_WORDS_RE = /(pasti\s*(?:cuan|profit|untung)|dijamin\s*(?:cuan|profit|untung|naik)|garansi\s*(?:cuan|profit|untung)|beli\s*sekarang\s*juga|wajib\s*beli|harus\s*beli|tanpa\s*risiko|anti\s*rugi|pom-?pom|100%\s*(?:cuan|profit|akurat)|all[- ]in\s*sekarang)/i;

function getBeiTick(price, isFca = false) {
  if (isFca) return 1;
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) return 1;
  if (p < 200) return 1;
  if (p < 500) return 2;
  if (p < 2000) return 5;
  if (p < 5000) return 10;
  return 25;
}

function isValidBeiTick(price, isFca = false) {
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) return false;
  if (Math.abs(p - Math.round(p)) > 1e-9) return false;
  const tick = getBeiTick(p, isFca);
  return Math.round(p) % tick === 0;
}

function containsForbiddenWords(...fields) {
  for (const val of fields) {
    if (val != null && FORBIDDEN_WORDS_RE.test(String(val))) return true;
  }
  return false;
}

function computeRrRatio(zoneLo, zoneHi, riskLimit, tp1) {
  const lo = Number(zoneLo);
  const hi = Number(zoneHi);
  const rl = Number(riskLimit);
  const t1 = Number(tp1);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || !Number.isFinite(rl) || !Number.isFinite(t1)) return null;
  const mid = (lo + hi) / 2;
  const risk = mid - rl;
  const reward = t1 - mid;
  if (risk <= 0 || reward <= 0) return null;
  return Math.round((reward / risk) * 100) / 100;
}

function getWibDateStr(offsetDays = 0, nowMs = Date.now()) {
  const wib = new Date(nowMs + 7 * 3600000 + offsetDays * 86400000);
  return wib.toISOString().slice(0, 10);
}

function computeExpiresAtIso(publishDateStr, validDays) {
  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(String(publishDateStr || ''))
    ? String(publishDateStr)
    : getWibDateStr(0);
  const baseMs = Date.parse(`${baseDate}T09:00:00+07:00`);
  const endMs = baseMs + Math.max(1, Number(validDays) || 3) * 86400000;
  const closeDateStr = new Date(endMs + 7 * 3600000).toISOString().slice(0, 10);
  return `${closeDateStr}T16:00:00+07:00`;
}

function evaluateNoteLifecycle(note, nowMs = Date.now(), priceMap = null) {
  if (!note || typeof note !== 'object') return note;
  const expStr = note.expires_at ? String(note.expires_at) : null;
  const expMs = expStr ? Date.parse(expStr) : NaN;
  const hasValidExpiry = Boolean(expStr && Number.isFinite(expMs));
  const isExpiredByTime = ACTIVE_STATUSES.has(note.status) && (!hasValidExpiry || expMs <= nowMs);
  const effectiveStatus = isExpiredByTime ? 'Kedaluwarsa' : note.status;
  const actionable = note.published === true
    && note.is_actionable !== false
    && ACTIVE_STATUSES.has(effectiveStatus)
    && hasValidExpiry
    && expMs > nowMs;

  const tk = String(note.ticker || '').toUpperCase();
  const realQuote = priceMap && typeof priceMap.get === 'function' ? priceMap.get(tk) : null;
  const realClose = realQuote && Number.isFinite(Number(realQuote.close)) && Number(realQuote.close) > 0
    ? Number(realQuote.close)
    : null;
  const fallbackClose = Number.isFinite(Number(note.current_price)) && Number(note.current_price) > 0
    ? Number(note.current_price)
    : null;
  const currentPrice = realClose != null ? realClose : fallbackClose;

  return {
    ...note,
    raw_status: note.status,
    status: effectiveStatus,
    expiredAutoEvaluated: isExpiredByTime,
    is_actionable: actionable,
    current_price: currentPrice,
    current_price_as_of: realQuote?.asOf || note.current_price_as_of || null,
    current_price_source: realClose != null
      ? 'EOD_SNAPSHOT_REAL'
      : (fallbackClose != null ? (note.current_price_source || 'NOTE_RECORDED_PRICE') : 'NOT_AVAILABLE_IN_NOTE')
  };
}

function validateLevelsAndMeta(payload = {}, isEdit = false, existing = null) {
  const errors = [];
  const isFca = payload.is_fca != null ? Boolean(payload.is_fca) : Boolean(existing?.is_fca);
  const rawStrategy = payload.strategy != null ? String(payload.strategy).trim() : (existing?.strategy || 'DayTrade');
  const strategy = rawStrategy === 'daytrade' ? 'DayTrade' : (rawStrategy === 'swing' ? 'Swing' : rawStrategy);
  if (!VALID_STRATEGIES.includes(strategy)) {
    errors.push({ code: 'INVALID_STRATEGY', msg: 'Strategi wajib DayTrade atau Swing.' });
  }

  const rawStatus = payload.status != null ? String(payload.status).trim() : (existing?.status || 'Aktif');
  const status = rawStatus === 'expired' ? 'Kedaluwarsa' : (rawStatus === 'draft' ? 'Draft' : rawStatus);
  if (!VALID_STATUSES.includes(status)) {
    errors.push({ code: 'INVALID_STATUS', msg: `Status '${status}' tidak valid.` });
  }

  const ticker = String(payload.ticker != null ? payload.ticker : (existing?.ticker || '')).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!ticker || ticker.length < 2 || ticker.length > 8) {
    errors.push({ code: 'INVALID_TICKER', msg: 'Kode emiten BEI wajib 2-8 karakter alfanumerik.' });
  }

  const zoneLo = Number(payload.zone_lo != null ? payload.zone_lo : existing?.zone_lo);
  const zoneHi = Number(payload.zone_hi != null ? payload.zone_hi : existing?.zone_hi);
  const riskLimit = Number(payload.risk_limit != null ? payload.risk_limit : existing?.risk_limit);
  const tp1Val = payload.tp1 != null ? payload.tp1 : (payload.target != null ? payload.target : existing?.tp1);
  const tp1 = Number(tp1Val);
  const hasTp2 = payload.tp2 !== undefined
    ? (payload.tp2 !== null && payload.tp2 !== '')
    : (existing?.tp2 != null);
  const tp2 = hasTp2 ? Number(payload.tp2 !== undefined ? payload.tp2 : existing?.tp2) : null;

  if (!Number.isFinite(zoneLo) || !Number.isFinite(zoneHi) || !Number.isFinite(riskLimit) || !Number.isFinite(tp1)) {
    errors.push({ code: 'MISSING_PRICE_LEVELS', msg: 'Area pantau (zone_lo, zone_hi), batas risiko, dan TP1 wajib angka valid.' });
  } else {
    if (!isValidBeiTick(zoneLo, isFca) || !isValidBeiTick(zoneHi, isFca) || !isValidBeiTick(riskLimit, isFca) || !isValidBeiTick(tp1, isFca) || (tp2 != null && !isValidBeiTick(tp2, isFca))) {
      errors.push({ code: 'INVALID_BEI_TICK', msg: isFca ? 'Harga FCA wajib kelipatan Rp 1.' : 'Seluruh level harga wajib memenuhi fraksi tick BEI yang sah.' });
    }
    if (zoneLo > zoneHi) {
      errors.push({ code: 'INVALID_ZONE_RANGE', msg: 'Batas bawah area pantau (zone_lo) tidak boleh melebihi batas atas (zone_hi).' });
    }
    if (riskLimit >= zoneLo) {
      errors.push({ code: 'INVALID_RISK_LIMIT', msg: 'Batas risiko (SL) wajib berada di bawah zone_lo area pantau.' });
    }
    if (tp1 <= zoneHi) {
      errors.push({ code: 'INVALID_TP1', msg: 'Target TP1 wajib berada di atas zone_hi area pantau.' });
    }
    if (tp2 != null && tp2 <= tp1) {
      errors.push({ code: 'INVALID_TP2', msg: 'Target TP2 wajib lebih tinggi daripada TP1.' });
    }
  }

  const validDays = Number(payload.valid_days != null ? payload.valid_days : (existing?.valid_days ?? 3));
  if (!Number.isInteger(validDays) || validDays < 1 || validDays > 30) {
    errors.push({ code: 'INVALID_VALID_DAYS', msg: 'Masa berlaku (valid_days) wajib bilangan bulat antara 1 hingga 30 hari.' });
  }

  const reason = String(payload.reason != null ? payload.reason : (existing?.reason || '')).trim();
  const invalidationCondition = String(payload.invalidation_condition != null ? payload.invalidation_condition : (existing?.invalidation_condition || '')).trim();
  const notes = String(payload.notes != null ? payload.notes : (existing?.notes || '')).trim();
  const title = String(payload.title != null ? payload.title : (existing?.title || `${ticker} ${strategy}`)).trim();

  if (reason.length < 10) {
    errors.push({ code: 'INVALID_REASON', msg: 'Alasan pemilihan wajib diisi minimal 10 karakter secara objektif.' });
  }
  if (invalidationCondition.length < 5) {
    errors.push({ code: 'INVALID_INVALIDATION', msg: 'Kondisi invalidasi wajib diisi minimal 5 karakter.' });
  }
  if (containsForbiddenWords(title, reason, invalidationCondition, notes, payload.closed_reason, payload.edit_reason)) {
    errors.push({ code: 'FORBIDDEN_PROMISE_WORDING', msg: 'Teks ditolak karena mengandung kata ajakan agresif atau janji keuntungan pasti.' });
  }

  const rrRatio = computeRrRatio(zoneLo, zoneHi, riskLimit, tp1);
  if (errors.length === 0 && (rrRatio == null || rrRatio < 1.0)) {
    errors.push({ code: 'RR_BELOW_MIN_1', msg: 'Rasio imbal hasil vs risiko minimal harus 1:1.0 agar layak dipublikasikan.' });
  }

  return {
    ok: errors.length === 0,
    error: errors[0] || null,
    normalized: {
      ticker,
      strategy,
      status,
      published: status !== 'Draft' && payload.published !== false,
      is_fca: isFca,
      title: title.slice(0, 120),
      valid_days: validDays,
      zone_lo: zoneLo,
      zone_hi: zoneHi,
      zone_mid: Math.round((zoneLo + zoneHi) / 2),
      area_pantau: `${zoneLo}-${zoneHi}`,
      risk_limit: riskLimit,
      tp1,
      tp2,
      target: tp2 != null ? `${tp1} / ${tp2}` : String(tp1),
      rr_ratio: rrRatio,
      reason: reason.slice(0, 1200),
      invalidation_condition: invalidationCondition.slice(0, 600),
      notes: notes.slice(0, 1000)
    }
  };
}

function buildBriefingsMeta(allNotes, resolveDataJson) {
  const activeCount = allNotes.filter((n) => n.published && ACTIVE_STATUSES.has(n.status) && !n.expiredAutoEvaluated).length;
  let schedCfg = null;
  let top5Meta = null;
  try {
    if (typeof resolveDataJson === 'function') {
      const s = resolveDataJson('admin-schedule-config.json');
      if (s?.ok && s.data) schedCfg = s.data;
      const t = resolveDataJson('top5-radar.json');
      if (t?.ok && t.data) top5Meta = t.data;
    }
  } catch (_) {}

  const morningJob = schedCfg?.jobs?.['morning-brief'] || schedCfg?.jobs?.morning_brief || null;
  const eveningJob = schedCfg?.jobs?.['evening-brief'] || schedCfg?.jobs?.['yahoo-ohlcv'] || null;
  const lastSnapIso = top5Meta?.generated_at || null;
  const lastMarketDate = top5Meta?.trade_date || top5Meta?.market_date || null;

  return {
    morning: {
      id: 'morning-brief-0600',
      label: 'Morning Brief 06:00 WIB',
      scheduleWib: morningJob?.timeWIB ? `${morningJob.timeWIB} WIB` : '06:00 WIB',
      enabled: morningJob ? morningJob.enabled !== false : true,
      scheduleStatus: 'SCHEDULED',
      lastMarketDate,
      lastSnapshotAt: lastSnapIso,
      status: lastMarketDate ? `TERJADWAL (${lastMarketDate})` : 'TERJADWAL',
      activeNotesCount: activeCount
    },
    evening: {
      id: 'evening-brief-1700',
      label: 'Evening Brief 17:00 WIB',
      scheduleWib: eveningJob?.timeWIB ? `${eveningJob.timeWIB} WIB` : '17:00 WIB',
      enabled: eveningJob ? eveningJob.enabled !== false : true,
      scheduleStatus: 'SCHEDULED',
      lastMarketDate,
      lastSnapshotAt: lastSnapIso,
      status: lastSnapIso ? `SINKRON EOD (${lastMarketDate || 'TERBARU'})` : 'TERJADWAL',
      activeNotesCount: activeCount
    }
  };
}

function buildSummary(visibleNotes) {
  return {
    activeCount: visibleNotes.filter((n) => n.status === 'Aktif').length,
    inZoneCount: visibleNotes.filter((n) => n.status === 'Di area pantau').length,
    hitTargetCount: visibleNotes.filter((n) => n.status === 'Kena target').length,
    hitRiskCount: visibleNotes.filter((n) => n.status === 'Kena batas risiko').length,
    closedCount: visibleNotes.filter((n) => n.status === 'Ditutup admin').length,
    expiredCount: visibleNotes.filter((n) => n.status === 'Kedaluwarsa').length,
    draftCount: visibleNotes.filter((n) => n.status === 'Draft' || !n.published).length,
    historyCount: visibleNotes.filter((n) => HISTORY_STATUSES.has(n.status)).length,
    evaluatedOutcomeCount: visibleNotes.filter((n) => HISTORY_STATUSES.has(n.status) && n.result_pct != null).length,
    totalCount: visibleNotes.length
  };
}

async function loadNotesStore({ db, opts, getLocalPersonalDir, readJsonStore, writeJsonStore, resolveDataJson, isProduction }) {
  if (!db) {
    if (isProduction && !opts.personalStoreDir) {
      return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Database Catatan Admin belum tersedia.' };
    }
    const storePath = path.join(getLocalPersonalDir(opts), 'workspace-catatan-admin.json');
    let doc = readJsonStore(storePath, null);
    if (!doc || !Array.isArray(doc.notes)) {
      let seedNotes = [];
      try {
        if (typeof resolveDataJson === 'function') {
          const disk = resolveDataJson('admin-notes.json');
          if (disk?.ok && Array.isArray(disk.data)) {
            seedNotes = disk.data.filter((n) => n && typeof n === 'object' && n.id);
          }
        }
      } catch (_) {}
      doc = { version: 1, notes: seedNotes };
      writeJsonStore(storePath, doc);
    }
    return {
      ok: true,
      storageMode: 'local_dev_store',
      notes: doc.notes,
      save: async (nextNotes) => {
        doc.notes = nextNotes;
        writeJsonStore(storePath, doc);
      }
    };
  }

  try {
    const res = await db.from('admin_notes').select('*, edits:admin_note_edits(*)').order('created_at', { ascending: false });
    if (res.error) {
      return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Database Catatan Admin belum siap.' };
    }
    const notes = Array.isArray(res.data) ? res.data : [];
    return {
      ok: true,
      storageMode: 'supabase',
      notes,
      saveNoteInsert: async (note) => db.from('admin_notes').insert([note]),
      saveNoteUpdate: async (id, patch, editEntry) => {
        await db.from('admin_notes').update(patch).eq('id', id);
        if (editEntry) {
          try { await db.from('admin_note_edits').insert([{ note_id: id, ...editEntry }]); } catch (_) {}
        }
      },
      saveNoteDelete: async (id) => db.from('admin_notes').delete().eq('id', id)
    };
  } catch (_) {
    return { ok: false, status: 503, error: 'STORAGE_UNAVAILABLE', message: 'Gagal terhubung ke database Catatan Admin.' };
  }
}

async function handleCatatanAdminRequest(req, res, urlPath, uParams, session, deps) {
  const baseMatched = urlPath === '/api/workspace/catatan-admin';
  const itemMatch = urlPath.match(/^\/api\/workspace\/catatan-admin\/([a-zA-Z0-9_-]+)(?:\/(publish|close|expire))?$/);
  if (!baseMatched && !itemMatch) return false;

  const {
    sendJson,
    readJsonBody,
    priceMap,
    resolveDataJson
  } = deps;
  const method = String(req.method || 'GET').toUpperCase();
  const isAdmin = session.isAdmin === true;

  const store = await loadNotesStore(deps);
  if (!store.ok) {
    sendJson(res, store.status || 503, { ok: false, error: store.error, message: store.message });
    return true;
  }

  if (baseMatched && method === 'GET') {
    const tab = String(uParams.get('tab') || 'all').toLowerCase();
    const strategy = String(uParams.get('strategy') || 'ALL');
    const statusFilter = String(uParams.get('status') || 'ALL');
    const tickerSearch = String(uParams.get('ticker') || uParams.get('q') || '').trim().toUpperCase();
    const onlyActionable = uParams.get('onlyActionable') === '1' || uParams.get('actionable') === '1';
    const nowMs = Date.now();

    const evaluatedAll = store.notes.map((n) => evaluateNoteLifecycle(n, nowMs, priceMap));
    const pool = isAdmin
      ? evaluatedAll
      : evaluatedAll.filter((n) => n.published === true && n.status !== 'Draft');

    const summary = buildSummary(pool);
    const filtered = pool.filter((n) => {
      if (onlyActionable && !n.is_actionable) return false;
      if (tab === 'aktif' && !ACTIVE_STATUSES.has(n.status)) return false;
      if (tab === 'riwayat' && !HISTORY_STATUSES.has(n.status)) return false;
      if (tab === 'draft' && (n.status !== 'Draft' && n.published !== false)) return false;
      if (strategy !== 'ALL' && n.strategy !== strategy) return false;
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      if (tickerSearch && !`${n.ticker} ${n.title || ''} ${n.reason || ''}`.toUpperCase().includes(tickerSearch)) return false;
      return true;
    });

    sendJson(res, 200, {
      ok: true,
      role: session.role,
      canEdit: isAdmin,
      activeCount: summary.activeCount + summary.inZoneCount,
      totalNotes: summary.totalCount,
      storageMode: store.storageMode,
      evaluatedAt: new Date(nowMs).toISOString(),
      notes: filtered,
      summary,
      briefings: buildBriefingsMeta(evaluatedAll, resolveDataJson)
    });
    return true;
  }

  if (baseMatched && method === 'POST') {
    if (!isAdmin) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_ADMIN_ONLY', message: 'Hanya Admin yang berwenang membuat Catatan Admin.' });
      return true;
    }
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    const val = validateLevelsAndMeta(body || {}, false, null);
    if (!val.ok) {
      sendJson(res, 400, { ok: false, error: val.error.code, message: val.error.msg });
      return true;
    }
    const n = val.normalized;
    const nowIso = new Date().toISOString();
    const pubDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.publish_date || '')) ? String(body.publish_date) : getWibDateStr(0);
    const explicitExpiresAt = body.expires_at && Number.isFinite(Date.parse(String(body.expires_at)))
      ? String(body.expires_at)
      : computeExpiresAtIso(pubDate, n.valid_days);

    const note = {
      id: 'note-adm-' + crypto.randomBytes(4).toString('hex'),
      ...n,
      publish_date: pubDate,
      expires_at: explicitExpiresAt,
      current_price: null,
      result_pct: HISTORY_STATUSES.has(n.status) && Number.isFinite(Number(body.result_pct)) ? Number(body.result_pct) : null,
      closed_reason: body.closed_reason ? String(body.closed_reason).trim().slice(0, 300) : null,
      closed_at: HISTORY_STATUSES.has(n.status) ? nowIso : null,
      author: session.username || 'Admin Operasional',
      created_by: session.userId,
      created_at: nowIso,
      updated_at: nowIso,
      edits: []
    };

    if (typeof store.saveNoteInsert === 'function') {
      await store.saveNoteInsert(note);
    } else {
      await store.save([note, ...store.notes]);
    }
    sendJson(res, 201, { ok: true, note: evaluateNoteLifecycle(note, Date.now(), priceMap) });
    return true;
  }

  if (itemMatch && method === 'GET') {
    const id = itemMatch[1];
    const found = store.notes.find((n) => n.id === id);
    if (!found) {
      sendJson(res, 404, { ok: false, error: 'NOTE_NOT_FOUND' });
      return true;
    }
    if (!isAdmin && (!found.published || found.status === 'Draft')) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_DRAFT_NOTE' });
      return true;
    }
    sendJson(res, 200, { ok: true, canEdit: isAdmin, note: evaluateNoteLifecycle(found, Date.now(), priceMap) });
    return true;
  }

  if (itemMatch && (method === 'PATCH' || method === 'PUT')) {
    if (!isAdmin) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_ADMIN_ONLY', message: 'Hanya Admin yang berwenang mengubah Catatan Admin.' });
      return true;
    }
    const id = itemMatch[1];
    const subAction = itemMatch[2] || null;
    const idx = store.notes.findIndex((n) => n.id === id);
    if (idx < 0) {
      sendJson(res, 404, { ok: false, error: 'NOTE_NOT_FOUND' });
      return true;
    }
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    const b = body || {};
    const existing = { ...store.notes[idx] };
    const action = subAction || (b.action ? String(b.action).toLowerCase() : 'edit');
    const nowIso = new Date().toISOString();
    existing.edits = Array.isArray(existing.edits) ? [...existing.edits] : [];
    const actorName = session.username || 'Admin Operasional';

    if (action === 'publish') {
      if (existing.status !== 'Draft' && existing.published === true) {
        sendJson(res, 409, { ok: false, error: 'INVALID_STATE_TRANSITION', message: 'Hanya catatan Draft yang dapat diterbitkan ulang via aksi publish.' });
        return true;
      }
      if (containsForbiddenWords(b.edit_reason)) {
        sendJson(res, 400, { ok: false, error: 'FORBIDDEN_PROMISE_WORDING', message: 'Alasan mengandung kata terlarang.' });
        return true;
      }
      const prevStatus = existing.status;
      existing.status = 'Aktif';
      existing.published = true;
      existing.updated_at = nowIso;
      const editEntry = {
        at: nowIso,
        by: actorName,
        reason: String(b.edit_reason || 'Publikasi draf catatan ke status Aktif.').trim().slice(0, 300),
        changed_fields: ['status', 'published'],
        from_status: prevStatus,
        to_status: 'Aktif'
      };
      existing.edits.push(editEntry);
      if (typeof store.saveNoteUpdate === 'function') {
        await store.saveNoteUpdate(id, { status: existing.status, published: true, updated_at: nowIso }, editEntry);
      } else {
        const next = [...store.notes];
        next[idx] = existing;
        await store.save(next);
      }
      sendJson(res, 200, { ok: true, note: evaluateNoteLifecycle(existing, Date.now(), priceMap) });
      return true;
    }

    if (action === 'expire') {
      if (HISTORY_STATUSES.has(existing.status)) {
        sendJson(res, 409, { ok: false, error: 'INVALID_STATE_TRANSITION', message: `Catatan berstatus ${existing.status} sudah final.` });
        return true;
      }
      const prevStatus = existing.status;
      existing.status = 'Kedaluwarsa';
      existing.closed_reason = String(b.closed_reason || b.edit_reason || 'Masa pantau berakhir (Kedaluwarsa).').trim().slice(0, 300);
      existing.closed_at = nowIso;
      existing.updated_at = nowIso;
      const editEntry = {
        at: nowIso,
        by: actorName,
        reason: String(b.edit_reason || b.closed_reason || 'Penutupan masa berlaku catatan (Kedaluwarsa).').trim().slice(0, 300),
        changed_fields: ['status', 'closed_at'],
        from_status: prevStatus,
        to_status: 'Kedaluwarsa'
      };
      existing.edits.push(editEntry);
      if (typeof store.saveNoteUpdate === 'function') {
        await store.saveNoteUpdate(id, { status: existing.status, closed_reason: existing.closed_reason, closed_at: nowIso, updated_at: nowIso }, editEntry);
      } else {
        const next = [...store.notes];
        next[idx] = existing;
        await store.save(next);
      }
      sendJson(res, 200, { ok: true, note: evaluateNoteLifecycle(existing, Date.now(), priceMap) });
      return true;
    }

    if (action === 'close') {
      if (HISTORY_STATUSES.has(existing.status)) {
        sendJson(res, 409, { ok: false, error: 'INVALID_STATE_TRANSITION', message: `Catatan sudah berstatus final (${existing.status}).` });
        return true;
      }
      const resPct = Number(b.result_pct);
      const closedReason = String(b.closed_reason || b.edit_reason || '').trim();
      const targetStatus = b.status ? String(b.status).trim() : 'Ditutup admin';
      if (!HISTORY_STATUSES.has(targetStatus)) {
        sendJson(res, 400, { ok: false, error: 'INVALID_CLOSE_STATUS', message: 'Status penutupan harus salah satu status riwayat yang sah.' });
        return true;
      }
      if (!Number.isFinite(resPct) || resPct < -99 || resPct > 1000) {
        sendJson(res, 400, { ok: false, error: 'INVALID_RESULT_PCT', message: 'result_pct numerik wajib diisi saat menutup catatan.' });
        return true;
      }
      if (closedReason.length < 5) {
        sendJson(res, 400, { ok: false, error: 'INVALID_CLOSED_REASON', message: 'Alasan penutupan wajib minimal 5 karakter.' });
        return true;
      }
      if (containsForbiddenWords(closedReason)) {
        sendJson(res, 400, { ok: false, error: 'FORBIDDEN_PROMISE_WORDING', message: 'Alasan mengandung kata terlarang.' });
        return true;
      }
      const prevStatus = existing.status;
      existing.status = targetStatus;
      existing.published = true;
      existing.result_pct = Math.round(resPct * 100) / 100;
      existing.closed_reason = closedReason.slice(0, 300);
      existing.closed_at = nowIso;
      existing.updated_at = nowIso;
      const editEntry = {
        at: nowIso,
        by: actorName,
        reason: closedReason.slice(0, 300),
        changed_fields: ['status', 'result_pct', 'closed_reason'],
        from_status: prevStatus,
        to_status: targetStatus
      };
      existing.edits.push(editEntry);
      if (typeof store.saveNoteUpdate === 'function') {
        await store.saveNoteUpdate(id, {
          status: existing.status,
          published: true,
          result_pct: existing.result_pct,
          closed_reason: existing.closed_reason,
          closed_at: nowIso,
          updated_at: nowIso
        }, editEntry);
      } else {
        const next = [...store.notes];
        next[idx] = existing;
        await store.save(next);
      }
      sendJson(res, 200, { ok: true, note: evaluateNoteLifecycle(existing, Date.now(), priceMap) });
      return true;
    }

    const editReason = String(b.edit_reason || '').trim();
    if (editReason.length < 10) {
      sendJson(res, 400, { ok: false, error: 'EDIT_REASON_TOO_SHORT', message: 'Alasan perubahan (edit_reason) wajib minimal 10 karakter demi audit trail append-only.' });
      return true;
    }
    const val = validateLevelsAndMeta(b, true, existing);
    if (!val.ok) {
      sendJson(res, 400, { ok: false, error: val.error.code, message: val.error.msg });
      return true;
    }
    const changedFields = [];
    for (const k of ['ticker', 'strategy', 'status', 'title', 'valid_days', 'zone_lo', 'zone_hi', 'risk_limit', 'tp1', 'tp2', 'reason', 'invalidation_condition', 'notes']) {
      if (existing[k] !== val.normalized[k]) changedFields.push(k);
    }
    const editEntry = {
      at: nowIso,
      by: actorName,
      reason: editReason.slice(0, 400),
      changed_fields: changedFields.length ? changedFields : ['metadata']
    };
    const updated = {
      ...existing,
      ...val.normalized,
      expires_at: computeExpiresAtIso(existing.publish_date, val.normalized.valid_days),
      updated_at: nowIso,
      edits: [...existing.edits, editEntry]
    };
    if (HISTORY_STATUSES.has(updated.status) && b.result_pct != null && Number.isFinite(Number(b.result_pct))) {
      updated.result_pct = Math.round(Number(b.result_pct) * 100) / 100;
      updated.closed_at = updated.closed_at || nowIso;
      updated.closed_reason = b.closed_reason ? String(b.closed_reason).trim().slice(0, 300) : editReason;
    }
    if (typeof store.saveNoteUpdate === 'function') {
      await store.saveNoteUpdate(id, { ...val.normalized, expires_at: updated.expires_at, updated_at: nowIso }, editEntry);
    } else {
      const next = [...store.notes];
      next[idx] = updated;
      await store.save(next);
    }
    sendJson(res, 200, { ok: true, note: evaluateNoteLifecycle(updated, Date.now(), priceMap) });
    return true;
  }

  if (itemMatch && method === 'DELETE') {
    if (!isAdmin) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_ADMIN_ONLY', message: 'Hanya Admin yang berwenang menghapus Catatan Admin.' });
      return true;
    }
    const id = itemMatch[1];
    const idx = store.notes.findIndex((n) => n.id === id);
    if (idx < 0) {
      sendJson(res, 404, { ok: false, error: 'NOTE_NOT_FOUND' });
      return true;
    }
    if (typeof store.saveNoteDelete === 'function') {
      await store.saveNoteDelete(id);
    } else {
      const next = store.notes.filter((n) => n.id !== id);
      await store.save(next);
    }
    sendJson(res, 200, { ok: true, deletedId: id });
    return true;
  }

  sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  return true;
}

module.exports = {
  VALID_STRATEGIES,
  VALID_STATUSES,
  ACTIVE_STATUSES,
  HISTORY_STATUSES,
  getBeiTick,
  isValidBeiTick,
  computeRrRatio,
  evaluateNoteLifecycle,
  buildBriefingsMeta,
  handleCatatanAdminRequest
};
