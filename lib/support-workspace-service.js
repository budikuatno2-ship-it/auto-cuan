'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ssrfGuard = require('./ssrf-guard');
const userAiCreds = require('./user-ai-credentials');
const aiProvider = require('./ai-provider');
const adminSession = require('./admin-session');
const vouchers = require('./vouchers');

const KB_VERSION = '2026.11-v1.3';
const KB_ARTICLES = Object.freeze([
  {
    id: 'KB-001',
    tier: 'public',
    keywords: ['screener', 'horizon', 'pilar', 'skor', 'all-price', 'fca', 'siap', 'entri'],
    title: 'Cara Kerja Screener Tiga Horizon & 8 Pilar',
    body: 'Screener Auto Cuan mengevaluasi emiten BEI dari Rp 1 ke atas (termasuk Papan Pemantauan Khusus FCA) pada horizon 1-5H, 3-10H, dan 7-30H. Skor memadukan tren harga, volume, broksum bandar, dana asing, dan teknikal tanpa menjamin keuntungan. Jika tanggal salah satu komponen tertinggal dari sesi bursa terbaru, kandidat ditandai belum siap entri langsung.'
  },
  {
    id: 'KB-002',
    tier: 'public',
    keywords: ['fraksi', 'tick', 'fca', 'kalkulator', 'lot', 'slippage', 'risiko', 'sizing'],
    title: 'Fraksi Tick BEI & Kalkulator Ukuran Posisi Pasca-Biaya',
    body: 'Papan reguler BEI menggunakan 5 kelompok fraksi tick (Rp 1 <200, Rp 2 <500, Rp 5 <2000, Rp 10 <5000, Rp 25 >=5000), sedangkan saham Papan FCA memakai tick Rp 1. Kalkulator posisi menghitung risiko 1 lot = 100 lembar dengan memperhitungkan fee beli/jual BEI.'
  },
  {
    id: 'KB-003',
    tier: 'member',
    keywords: ['indikator', 'rsi', 'rvol', 'vwap', 'foreign', 'flow', 'ihsg', 'jkse'],
    title: 'Panduan Indikator Chart Workstation & Batasan ^JKSE',
    body: 'RSI memakai perhitungan standar Wilder RMA 14. Foreign Flow kumulatif berjalan pada timeframe harian/mingguan (1D/1W). Indeks seperti IHSG (^JKSE) tidak memakai orderbook saham individu sehingga VWAP tidak diterapkan pada data EOD tanpa intraday.'
  },
  {
    id: 'KB-004',
    tier: 'public',
    keywords: ['daftar', 'verifikasi', 'telegram', 'login', 'otp', 'reset', 'sandi', 'pending'],
    title: 'Verifikasi Pendaftaran & Reset Kata Sandi Telegram',
    body: 'Pendaftaran memakai Gmail aktif (@gmail.com) menghasilkan kode verifikasi Telegram 8 karakter sekali pakai dan kode rujukan AC-XXXXXX. Kirim kode tersebut ke @AutoCuanVerificationBot sebelum persetujuan admin. Jika lupa kata sandi, gunakan halaman Reset Sandi.'
  },
  {
    id: 'KB-005',
    tier: 'member',
    keywords: ['bug', 'lapor', 'error', 'screenshot', 'lambat', 'chart', 'portfolio', 'track'],
    title: 'Cara Mengirim Laporan Bug & Pemisahan Data',
    body: 'Gunakan tab Lapor Bug pada Pusat Bantuan, pilih kategori dan halaman asal, lalu lampirkan tangkapan layar PNG/JPG/WEBP maksimal 5 MB bila perlu. Jangan menempel kata sandi atau API key AI; sistem menyensor string kredensial secara otomatis.'
  },
  {
    id: 'KB-006',
    tier: 'member',
    keywords: ['si mata', 'byok', 'ai', 'kunci', 'key', 'gemini', 'openai', 'langganan', 'lifetime'],
    title: 'Pemisahan Si Mata CS AI, BYOK Pengguna, & Perlindungan Lifetime',
    body: 'Kunci AI Analisa Saham pribadi pengguna dienkripsi terpisah dari kredensial AI Customer Support Admin. Paket Lifetime terlindungi dari penimpaan atau penurunan tier.'
  }
]);

const ALLOWED_NOTIFY_TRIGGERS = new Set(['ALL', 'AI_ESCALATION', 'BUGS_ONLY', 'FOLLOWUPS', 'ACTION_AND_BUGS', 'DISABLED']);
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production' || process.env.pm_id != null;
const _publicInquiryRateMap = new Map();
const _aiUserRateMap = new Map();

function redactSecrets(text) {
  return String(text || '')
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[TEREDAKSI_API_KEY]')
    .replace(/AIza[A-Za-z0-9_.-]{8,}/g, '[TEREDAKSI_API_KEY]')
    .replace(/AQ\.[A-Za-z0-9_.-]{8,}/g, '[TEREDAKSI_API_KEY]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[TEREDAKSI_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, 'Bearer [TEREDAKSI_TOKEN]');
}

function validateImageAttachment(att) {
  if (!att || typeof att !== 'object') return { ok: false, error: 'Format lampiran tidak valid.' };
  const dataUrl = String(att.dataUrl || '');
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) {
    return { ok: false, error: 'Tipe lampiran ditolak server. Hanya PNG, JPG, atau WEBP asli yang diizinkan.' };
  }
  const declaredMime = m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 24 || buf.length > 5 * 1024 * 1024) {
    return { ok: false, error: 'Ukuran gambar harus antara 24 byte hingga 5 MB.' };
  }
  const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';

  if (declaredMime === 'image/png') {
    if (!isPng || buf.length < 33 || buf.slice(12, 16).toString('ascii') !== 'IHDR') {
      return { ok: false, error: 'Struktur PNG tidak valid (INVALID_ATTACHMENT_STRUCTURE).' };
    }
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width < 1 || width > 8192 || height < 1 || height > 8192 || !buf.includes(Buffer.from('IDAT', 'ascii')) || !buf.includes(Buffer.from('IEND', 'ascii'))) {
      return { ok: false, error: 'Chunk IHDR/IDAT/IEND PNG rusak (INVALID_ATTACHMENT_STRUCTURE).' };
    }
  } else if (declaredMime === 'image/jpeg') {
    if (!isJpg || buf.length < 64 || !buf.includes(Buffer.from([0xff, 0xd9]))) {
      return { ok: false, error: 'Struktur JPEG EOI tidak valid (INVALID_ATTACHMENT_STRUCTURE).' };
    }
  } else if (declaredMime === 'image/webp') {
    if (!isWebp || (buf.readUInt32LE(4) + 8) > buf.length + 8 || !['VP8 ', 'VP8L', 'VP8X'].includes(buf.slice(12, 16).toString('ascii'))) {
      return { ok: false, error: 'Struktur WEBP tidak valid (INVALID_ATTACHMENT_STRUCTURE).' };
    }
  }

  return {
    ok: true,
    value: {
      storageKey: crypto.randomUUID() + (isPng ? '.png' : (isJpg ? '.jpg' : '.webp')),
      name: String(att.name || 'lampiran').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64),
      mime: declaredMime,
      size: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex')
    }
  };
}

function validateDiagnosticMetadata(raw) {
  if (raw == null) return { ok: true, value: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Metadata diagnostik harus berupa object.' };
  }
  const allowedKeys = new Set(['viewport', 'route', 'platform']);
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) {
      return { ok: false, error: 'Kunci metadata diagnostik tidak diizinkan: ' + k };
    }
  }
  const viewport = String(raw.viewport || '');
  const route = String(raw.route || '');
  const platform = String(raw.platform || '');
  if (!/^\d{3,4}x\d{3,4}$/.test(viewport)) return { ok: false, error: 'Format viewport tidak valid.' };
  if (!/^\/?[a-z0-9#/_-]{1,64}$/i.test(route)) return { ok: false, error: 'Format rute halaman tidak valid.' };
  if (!['Web Browser', 'Desktop Web', 'Mobile Web'].includes(platform)) return { ok: false, error: 'Platform diagnostik tidak valid.' };
  return { ok: true, value: { viewport, route, platform } };
}

function sanitizeUserTicket(ticket) {
  return {
    uuid: ticket.uuid,
    id: ticket.id,
    userId: ticket.userId,
    userName: ticket.userName,
    userTier: ticket.userTier,
    category: ticket.category,
    priority: ticket.priority,
    impact: ticket.impact,
    route: ticket.route,
    subject: ticket.subject,
    status: ticket.status,
    deliveryStatus: ticket.deliveryStatus,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    techContext: ticket.techContext,
    attachments: ticket.attachments || [],
    messages: ticket.messages || []
  };
}

function resolveDevMasterKey() {
  try {
    const k = userAiCreds.getMasterKey ? userAiCreds.getMasterKey() : null;
    if (k) return { ok: true, key: k };
  } catch (err) {
    if (IS_PRODUCTION) {
      return { ok: false, status: 503, error: 'AI_CREDENTIAL_KEY_UNCONFIGURED', message: err.message };
    }
  }
  const devSecret = process.env.ENCRYPTION_SECRET || process.env.APP_SECRET || 'autocuan-local-dev-ai-support-key-only';
  return { ok: true, key: crypto.scryptSync(devSecret, 'autocuan-ai-support-salt', 32) };
}

function defaultSupportState() {
  return {
    version: 1,
    tickets: [],
    publicInquiries: [],
    telegramEvents: [],
    processedTelegramUpdates: [],
    adminTelegramConfig: {
      notifyTrigger: 'ACTION_AND_BUGS',
      allowDirectTelegramReply: true
    },
    aiConfig: {
      enabled: true,
      provider: 'gemini',
      mode: 'official',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      modelId: 'gemini-2.5-flash',
      manualModelOverride: '',
      availableModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
      encryptedKey: null,
      apiKeyHint: '(Belum Disetel)',
      hasKey: false,
      maxOutputTokens: 600,
      timeoutMs: 10000,
      rateLimitPerHour: 20,
      dailyBudgetUsd: 2.0,
      monthlyBudgetUsd: 35.0,
      dailySpendUsd: 0,
      monthlySpendUsd: 0,
      fallbackBehavior: 'HUMAN_ADMIN_HANDOVER',
      kbVersion: KB_VERSION,
      feedbackLog: []
    }
  };
}

function loadStore(opts, deps) {
  const storeDir = deps.getLocalPersonalDir(opts);
  const fp = path.join(storeDir, 'workspace-support-store.json');
  const raw = deps.readJsonStore(fp, null);
  const doc = raw && raw.version ? raw : defaultSupportState();
  if (!Array.isArray(doc.tickets)) doc.tickets = [];
  if (!Array.isArray(doc.publicInquiries)) doc.publicInquiries = [];
  if (!Array.isArray(doc.telegramEvents)) doc.telegramEvents = [];
  if (!Array.isArray(doc.processedTelegramUpdates)) doc.processedTelegramUpdates = [];
  return {
    doc,
    save: () => deps.writeJsonStore(fp, doc)
  };
}

function shouldNotifyAdmin(notifyTrigger, eventType) {
  if (notifyTrigger === 'DISABLED') return false;
  if (notifyTrigger === 'ALL') return true;
  if (notifyTrigger === 'AI_ESCALATION') return eventType === 'AI_ESCALATION';
  if (notifyTrigger === 'BUGS_ONLY') return eventType === 'NEW_BUG_REPORT';
  if (notifyTrigger === 'FOLLOWUPS') return eventType === 'USER_FOLLOWUP';
  return ['NEW_BUG_REPORT', 'AI_ESCALATION', 'PUBLIC_INQUIRY', 'NEW_TICKET'].includes(eventType);
}

function resolveAiProviderKey(provider) {
  const p = String(provider || 'gemini').trim().toLowerCase();
  return p === 'anthropic' ? 'claude' : p;
}

function resolveAiKind(provider) {
  const p = String(provider || 'gemini').trim().toLowerCase();
  if (p === 'anthropic' || p === 'claude') return 'anthropic';
  if (p === 'openai' || p === 'custom') return 'openai';
  return 'gemini';
}

function resolveTelegramBotToken(opts = {}) {
  return String(
    opts.telegramBotToken ||
    process.env.SUPPORT_TELEGRAM_BOT_TOKEN ||
    process.env.TELEGRAM_VERIFY_BOT_TOKEN ||
    ''
  ).trim();
}

function resolveAdminTelegramChatId(opts = {}) {
  return String(
    opts.adminTelegramChatId ||
    process.env.ADMIN_TELEGRAM_CHAT_ID ||
    process.env.TELEGRAM_ADMIN_ID ||
    vouchers.VOUCHER_ADMIN_TELEGRAM_USER_ID ||
    '6396446903'
  ).trim();
}

async function resolveUserTelegramChatId(ticketOrPub, opts = {}) {
  if (opts.userTelegramChatId) return String(opts.userTelegramChatId).trim();
  if (ticketOrPub && ticketOrPub.userTelegramChatId) return String(ticketOrPub.userTelegramChatId).trim();
  const db = opts.db;
  const uid = ticketOrPub && ticketOrPub.userId ? String(ticketOrPub.userId).trim() : '';
  if (db && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uid)) {
    try {
      const linked = await db
        .from('telegram_subscription_links')
        .select('telegram_private_chat_id, telegram_user_id')
        .eq('user_id', uid)
        .eq('link_state', 'linked')
        .maybeSingle();
      if (linked && !linked.error && linked.data) {
        const cid = linked.data.telegram_private_chat_id || linked.data.telegram_user_id;
        if (cid) return String(cid).trim();
      }
    } catch (_) {}
    try {
      const tv = await db
        .from('app_user_telegram_verifications')
        .select('telegram_private_chat_id, telegram_user_id')
        .eq('user_id', uid)
        .not('telegram_user_id', 'is', null)
        .limit(1)
        .maybeSingle();
      if (tv && !tv.error && tv.data) {
        const cid = tv.data.telegram_private_chat_id || tv.data.telegram_user_id;
        if (cid) return String(cid).trim();
      }
    } catch (_) {}
  }
  return null;
}

async function sendTelegramBotApiMessage({ botToken, chatId, text, fetchFn, timeoutMs = 8000 }) {
  const fetcher = fetchFn || global.fetch;
  if (!botToken || !chatId || typeof fetcher !== 'function') {
    return { ok: false, reason: 'TRANSPORT_UNAVAILABLE' };
  }
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), timeoutMs) : null;
  try {
    const resp = await fetcher(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: redactSecrets(String(text || '').slice(0, 3500)),
        disable_web_page_preview: true
      }),
      signal: ac ? ac.signal : undefined
    });
    const payload = await resp.json().catch(() => null);
    if (!resp.ok || !payload || payload.ok !== true) {
      return { ok: false, reason: `HTTP_${resp.status || 0}`, message: payload?.description || 'Telegram API menolak pengiriman.' };
    }
    return { ok: true, messageId: payload.result?.message_id || null };
  } catch (err) {
    return { ok: false, reason: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR', message: 'Gagal menghubungi Telegram Bot API.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function queueTelegramNotification(doc, ticketOrPub, recipientType, eventType, summary, opts = {}) {
  const trigger = doc.adminTelegramConfig?.notifyTrigger || 'ACTION_AND_BUGS';
  const suppressed = recipientType === 'ADMIN' && !shouldNotifyAdmin(trigger, eventType);
  const ticketCode = (ticketOrPub && (ticketOrPub.id || ticketOrPub.refId)) || '-';
  const cleanSummary = redactSecrets(String(summary || '')).slice(0, 220);

  let deliveryStatus = 'QUEUED_ISOLATED';
  let verificationState = 'NOT_VERIFIED_LIVE';
  let telegramMessageId = null;
  let errorReason = null;

  if (suppressed) {
    deliveryStatus = 'SUPPRESSED_BY_TRIGGER';
    verificationState = 'NOT_TRIGGERED';
  } else if (typeof opts.telegramTransport === 'function') {
    deliveryStatus = 'MOCK_DELIVERED';
    verificationState = 'MOCK_TRANSPORT_TESTED';
    try {
      await Promise.resolve(opts.telegramTransport({
        channel: recipientType,
        eventType,
        ticketUuid: ticketOrPub.uuid,
        ticketCode,
        summary: cleanSummary
      }));
    } catch (_) {
      deliveryStatus = 'DELIVERY_FAILED';
      verificationState = 'DELIVERY_FAILED';
      errorReason = 'MOCK_TRANSPORT_ERROR';
    }
  } else {
    const botToken = resolveTelegramBotToken(opts);
    const targetChatId = recipientType === 'ADMIN'
      ? resolveAdminTelegramChatId(opts)
      : await resolveUserTelegramChatId(ticketOrPub, opts);
    const liveAllowed = typeof opts.fetchFn === 'function' || opts.liveTelegramTransport === true || process.env.AUTO_CUAN_SUPPORT_TELEGRAM_LIVE === '1';

    if (botToken && targetChatId && liveAllowed) {
      const msgText = `[Auto Cuan Support · ${ticketCode}] ${eventType}\n${cleanSummary}`;
      const sent = await sendTelegramBotApiMessage({
        botToken,
        chatId: targetChatId,
        text: msgText,
        fetchFn: opts.fetchFn
      });
      if (sent.ok) {
        deliveryStatus = 'SENT_CONFIRMED';
        verificationState = 'SENT_CONFIRMED';
        telegramMessageId = sent.messageId;
      } else {
        deliveryStatus = 'DELIVERY_FAILED';
        verificationState = 'DELIVERY_FAILED';
        errorReason = sent.reason || 'TELEGRAM_API_ERROR';
      }
    } else if (!botToken) {
      verificationState = 'BOT_TOKEN_NOT_CONFIGURED';
    } else if (!targetChatId) {
      verificationState = 'RECIPIENT_CHAT_ID_UNLINKED';
    }
  }

  const evt = {
    eventId: 'tg-evt-' + crypto.randomBytes(4).toString('hex'),
    ticketUuid: ticketOrPub.uuid || null,
    ticketCode,
    recipientType,
    eventType,
    deliveryStatus,
    verificationState,
    telegramMessageId,
    errorReason,
    summary: cleanSummary.slice(0, 180),
    createdAt: new Date().toISOString()
  };
  doc.telegramEvents.unshift(evt);
  doc.telegramEvents = doc.telegramEvents.slice(0, 100);
  return evt;
}

function getAllowedAdminTelegramIds(opts = {}) {
  const ids = new Set([vouchers.VOUCHER_ADMIN_TELEGRAM_USER_ID]);
  const envId = Number(process.env.ADMIN_TELEGRAM_CHAT_ID || process.env.TELEGRAM_ADMIN_ID);
  if (Number.isSafeInteger(envId) && envId > 0) ids.add(envId);
  if (Array.isArray(opts.allowedAdminTelegramIds)) {
    for (const id of opts.allowedAdminTelegramIds) {
      if (Number.isSafeInteger(Number(id))) ids.add(Number(id));
    }
  }
  return ids;
}

/**
 * Handles unauthenticated public inquiries (/api/workspace/public-support/inquiry)
 * and cryptographic Telegram support webhooks (/api/workspace/telegram/support-webhook)
 * prior to browser cookie auth.
 */
async function handlePreAuthSupportRoutes(req, res, urlPath, deps) {
  const { sendJson, readJsonBody, opts, getLocalPersonalDir, readJsonStore, writeJsonStore } = deps;
  const method = String(req.method || 'GET').toUpperCase();

  if (urlPath === '/api/workspace/telegram/support-webhook') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
      return true;
    }
    const expectedSecret = String(
      opts.telegramWebhookSecret ||
      process.env.SUPPORT_TELEGRAM_WEBHOOK_SECRET ||
      process.env.TELEGRAM_WEBHOOK_SECRET ||
      ''
    ).trim();
    const gotSecret = String(req.headers?.['x-telegram-bot-api-secret-token'] || '').trim();
    if (!expectedSecret || !gotSecret) {
      sendJson(res, 401, { ok: false, error: 'INVALID_WEBHOOK_SECRET', message: 'Token secret webhook Telegram diperlukan.' });
      return true;
    }
    const hA = crypto.createHash('sha256').update(expectedSecret).digest();
    const hB = crypto.createHash('sha256').update(gotSecret).digest();
    if (!crypto.timingSafeEqual(hA, hB)) {
      sendJson(res, 401, { ok: false, error: 'INVALID_WEBHOOK_SECRET', message: 'Token secret webhook Telegram tidak valid.' });
      return true;
    }

    let update;
    try { update = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    if (!update || !Number.isSafeInteger(update.update_id)) {
      sendJson(res, 400, { ok: false, error: 'INVALID_UPDATE_ID' });
      return true;
    }

    const store = loadStore(opts, { getLocalPersonalDir, readJsonStore, writeJsonStore });
    const updateKey = 'upd:' + update.update_id;
    const cbId = update.callback_query?.id ? 'cb:' + String(update.callback_query.id) : null;
    if (store.doc.processedTelegramUpdates.includes(updateKey) || (cbId && store.doc.processedTelegramUpdates.includes(cbId))) {
      sendJson(res, 409, { ok: false, error: 'DUPLICATE_UPDATE', message: 'Update/callback Telegram sudah pernah diproses (anti-replay).' });
      return true;
    }

    const msgObj = update.callback_query?.message || update.message || {};
    const fromUser = update.callback_query?.from || update.message?.from || {};
    const chatType = msgObj.chat?.type || (Number(msgObj.chat?.id) < 0 ? 'group' : 'private');
    if (chatType !== 'private') {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_GROUP_CHAT', message: 'Perintah balasan admin Telegram hanya diizinkan melalui chat privat.' });
      return true;
    }

    const adminIds = getAllowedAdminTelegramIds(opts);
    if (!adminIds.has(Number(fromUser.id))) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_NOT_ADMIN_TELEGRAM', message: 'ID Telegram pengirim bukan Administrator terdaftar.' });
      return true;
    }

    const rawText = String(update.message?.text || update.message?.reply_to_message?.text || msgObj.text || '');
    const callbackData = String(update.callback_query?.data || '');
    const codeMatch = rawText.match(/\b(TK-\d{6}-[A-Z0-9]+)\b/) || callbackData.match(/\b([0-9a-f]{8}-[0-9a-f-]{27}|TK-\d{6}-[A-Z0-9]+)\b/i);
    if (!codeMatch) {
      sendJson(res, 400, { ok: false, error: 'TICKET_REFERENCE_MISSING', message: 'Rujukan ID/UUID tiket tidak ditemukan pada pesan Telegram.' });
      return true;
    }

    const refTok = codeMatch[1];
    const ticket = store.doc.tickets.find((t) => t.id === refTok || t.uuid === refTok);
    if (!ticket) {
      sendJson(res, 404, { ok: false, error: 'TICKET_NOT_FOUND' });
      return true;
    }

    store.doc.processedTelegramUpdates.unshift(updateKey);
    if (cbId) store.doc.processedTelegramUpdates.unshift(cbId);
    store.doc.processedTelegramUpdates = store.doc.processedTelegramUpdates.slice(0, 300);

    const nowIso = new Date().toISOString();
    if (callbackData.startsWith('done:')) {
      ticket.status = 'Selesai';
    } else if (callbackData.startsWith('handle:')) {
      ticket.status = 'Sedang Diperiksa';
    } else if (update.message?.text) {
      const replyBody = redactSecrets(update.message.text.replace(/\bTK-\d{6}-[A-Z0-9]+\b[:\s]*/i, '').trim());
      if (replyBody.length >= 2) {
        ticket.messages.push({
          id: 'msg-' + crypto.randomBytes(4).toString('hex'),
          senderRole: 'admin',
          senderLabel: 'Admin (Balasan via Bot Telegram)',
          body: replyBody.slice(0, 2000),
          deliveryStatus: 'BOT_WEBHOOK_INBOUND',
          createdAt: nowIso
        });
        ticket.status = 'Menunggu Balasan Anda';
      }
    }
    ticket.updatedAt = nowIso;
    store.save();

    sendJson(res, 200, { ok: true, ticketId: ticket.id, status: ticket.status, replayProtected: true });
    return true;
  }

  if (urlPath === '/api/workspace/public-support/inquiry') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
      return true;
    }
    if (!adminSession.isSameOrigin(req)) {
      sendJson(res, 403, { ok: false, error: 'CROSS_ORIGIN_FORBIDDEN' });
      return true;
    }
    const clientIp = String(req.socket?.remoteAddress || '127.0.0.1');
    const nowTs = Date.now();
    const recent = (_publicInquiryRateMap.get(clientIp) || []).filter((ts) => nowTs - ts < 60000);
    if (recent.length >= 20) {
      sendJson(res, 429, { ok: false, error: 'RATE_LIMITED', message: 'Terlalu banyak permintaan bantuan publik. Coba lagi sebentar.' });
      return true;
    }
    recent.push(nowTs);
    _publicInquiryRateMap.set(clientIp, recent);

    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    if (Number(body.antiSpamAnswer) !== 9) {
      sendJson(res, 400, { ok: false, error: 'ANTI_SPAM_FAILED', message: 'Jawaban anti-spam salah (4 + 5 = 9).' });
      return true;
    }
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      sendJson(res, 400, { ok: false, error: 'INVALID_CONTACT', message: 'Masukkan alamat email kontak yang valid.' });
      return true;
    }
    const msg = redactSecrets(String(body.message || '').trim());
    if (msg.length < 10 || msg.length > 1500) {
      sendJson(res, 400, { ok: false, error: 'INVALID_LENGTH', message: 'Uraian kendala wajib 10 hingga 1.500 karakter.' });
      return true;
    }

    const store = loadStore(opts, { getLocalPersonalDir, readJsonStore, writeJsonStore });
    const nowIso = new Date().toISOString();
    const refId = 'PUB-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const entry = {
      uuid: crypto.randomUUID(),
      refId,
      email,
      topic: String(body.topic || 'Kendala Akses Akun').trim().slice(0, 60),
      message: msg,
      status: 'Baru',
      contactVerified: false,
      replies: [],
      createdAt: nowIso,
      updatedAt: nowIso
    };
    store.doc.publicInquiries.unshift(entry);
    const evt = await queueTelegramNotification(store.doc, entry, 'ADMIN', 'PUBLIC_INQUIRY', entry.topic, opts);
    store.save();

    sendJson(res, 201, {
      ok: true,
      reference_id: refId,
      deliveryStatus: evt.deliveryStatus,
      message: `Pertanyaan akses akun tercatat dengan nomor rujukan ${refId}.`
    });
    return true;
  }

  if (urlPath === '/api/workspace/public-support/status') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
      return true;
    }
    if (!adminSession.isSameOrigin(req)) {
      sendJson(res, 403, { ok: false, error: 'CROSS_ORIGIN_FORBIDDEN' });
      return true;
    }
    const clientIp = String(req.socket?.remoteAddress || '127.0.0.1');
    const nowTs = Date.now();
    const recent = (_publicInquiryRateMap.get('st:' + clientIp) || []).filter((ts) => nowTs - ts < 60000);
    if (recent.length >= 30) {
      sendJson(res, 429, { ok: false, error: 'RATE_LIMITED', message: 'Terlalu banyak permintaan pemeriksaan status. Coba lagi sebentar.' });
      return true;
    }
    recent.push(nowTs);
    _publicInquiryRateMap.set('st:' + clientIp, recent);

    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    const refId = String(body.referenceId || body.refId || '').trim().toUpperCase();
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^PUB-[A-F0-9]{6}$/.test(refId) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      sendJson(res, 400, { ok: false, error: 'INVALID_LOOKUP', message: 'Nomor rujukan (PUB-XXXXXX) dan email kontak wajib sesuai.' });
      return true;
    }
    const store = loadStore(opts, { getLocalPersonalDir, readJsonStore, writeJsonStore });
    const inq = store.doc.publicInquiries.find((x) => x.refId === refId && String(x.email || '').trim().toLowerCase() === email);
    if (!inq) {
      sendJson(res, 404, { ok: false, error: 'INQUIRY_NOT_FOUND', message: 'Pertanyaan dengan rujukan dan email tersebut tidak ditemukan.' });
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      inquiry: {
        refId: inq.refId,
        topic: inq.topic,
        message: inq.message,
        status: inq.status,
        replies: Array.isArray(inq.replies) ? inq.replies : [],
        createdAt: inq.createdAt,
        updatedAt: inq.updatedAt
      }
    });
    return true;
  }

  if (urlPath === '/api/workspace/public-support/reply') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
      return true;
    }
    if (!adminSession.isSameOrigin(req)) {
      sendJson(res, 403, { ok: false, error: 'CROSS_ORIGIN_FORBIDDEN' });
      return true;
    }
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    const refId = String(body.referenceId || body.refId || '').trim().toUpperCase();
    const email = String(body.email || '').trim().toLowerCase();
    const replyBody = redactSecrets(String(body.message || '').trim());
    if (!/^PUB-[A-F0-9]{6}$/.test(refId) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || replyBody.length < 4 || replyBody.length > 1500) {
      sendJson(res, 400, { ok: false, error: 'INVALID_INPUT', message: 'Lengkapi rujukan (PUB-XXXXXX), email kontak, dan balasan (4-1500 karakter).' });
      return true;
    }
    const store = loadStore(opts, { getLocalPersonalDir, readJsonStore, writeJsonStore });
    const inq = store.doc.publicInquiries.find((x) => x.refId === refId && String(x.email || '').trim().toLowerCase() === email);
    if (!inq) {
      sendJson(res, 404, { ok: false, error: 'INQUIRY_NOT_FOUND', message: 'Pertanyaan dengan rujukan dan email tersebut tidak ditemukan.' });
      return true;
    }
    const nowIso = new Date().toISOString();
    inq.replies = Array.isArray(inq.replies) ? inq.replies : [];
    inq.replies.push({
      id: 'pub-usr-' + crypto.randomBytes(3).toString('hex'),
      senderRole: 'guest',
      author: 'Pengguna (' + email + ')',
      body: replyBody,
      createdAt: nowIso
    });
    if (inq.status === 'Selesai') inq.status = 'Diproses';
    inq.updatedAt = nowIso;
    await queueTelegramNotification(store.doc, inq, 'ADMIN', 'PUBLIC_INQUIRY', 'Balasan lanjutan ' + refId + ': ' + replyBody.slice(0, 120), opts);
    store.save();
    sendJson(res, 200, {
      ok: true,
      inquiry: {
        refId: inq.refId,
        topic: inq.topic,
        message: inq.message,
        status: inq.status,
        replies: inq.replies,
        createdAt: inq.createdAt,
        updatedAt: inq.updatedAt
      }
    });
    return true;
  }

  return false;
}

async function handleSupportWorkspaceRequest(req, res, urlPath, uParams, session, deps) {
  if (!urlPath.startsWith('/api/workspace/support') && !urlPath.startsWith('/api/workspace/admin-support') && !urlPath.startsWith('/api/workspace/telegram-support')) {
    return false;
  }

  const { sendJson, readJsonBody, opts } = deps;
  const method = String(req.method || 'GET').toUpperCase();
  const store = loadStore(opts, deps);
  const doc = store.doc;

  // ==================== USER SUPPORT + SI MATA AI ====================
  if (urlPath.startsWith('/api/workspace/support')) {
    if (!session || !session.userId) {
      sendJson(res, 401, { ok: false, error: 'UNAUTHENTICATED' });
      return true;
    }

    if (urlPath === '/api/workspace/support/tickets' && method === 'GET') {
      const own = doc.tickets.filter((t) => String(t.userId) === String(session.userId)).map(sanitizeUserTicket);
      sendJson(res, 200, { ok: true, tickets: own });
      return true;
    }

    if (urlPath === '/api/workspace/support/tickets' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (_) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const idemKey = String(body.idempotencyKey || '').trim();
      if (idemKey) {
        const dup = doc.tickets.find((t) => String(t.userId) === String(session.userId) && t.idempotencyKey === idemKey);
        if (dup) {
          sendJson(res, 201, { ok: true, idempotentReplay: true, ticket: sanitizeUserTicket(dup) });
          return true;
        }
      }
      const rawSubj = String(body.subject || '').trim();
      const rawMsg = String(body.message || '').trim();
      const subject = redactSecrets(rawSubj);
      const msgBody = redactSecrets(rawMsg);
      if (subject.length < 4 || subject.length > 120 || msgBody.length < 4 || msgBody.length > 2000) {
        sendJson(res, 400, { ok: false, error: 'INVALID_LENGTH', message: 'Judul (4-120) dan pesan (4-2000) karakter wajib diisi.' });
        return true;
      }
      const rawAtts = Array.isArray(body.attachments) ? body.attachments : [];
      if (rawAtts.length > 2) {
        sendJson(res, 400, { ok: false, error: 'TOO_MANY_ATTACHMENTS', message: 'Maksimal 2 lampiran.' });
        return true;
      }
      const validatedAtts = [];
      for (const att of rawAtts) {
        const chk = validateImageAttachment(att);
        if (!chk.ok) {
          sendJson(res, 400, { ok: false, error: 'INVALID_ATTACHMENT', message: chk.error });
          return true;
        }
        validatedAtts.push(chk.value);
      }
      const metaChk = validateDiagnosticMetadata(body.techContext);
      if (!metaChk.ok) {
        sendJson(res, 400, { ok: false, error: 'INVALID_DIAGNOSTIC_METADATA', message: metaChk.error });
        return true;
      }

      const category = ['Chat Admin', 'Lapor Bug', 'Saran & Masukan'].includes(body.category) ? body.category : 'Chat Admin';
      const nowIso = new Date().toISOString();
      const newTicket = {
        uuid: crypto.randomUUID(),
        id: 'TK-202611-' + crypto.randomBytes(2).toString('hex').toUpperCase(),
        idempotencyKey: idemKey || null,
        userId: String(session.userId),
        userName: session.username || 'Member',
        userTier: session.role || 'FREE',
        category,
        priority: body.impact === 'Menghambat pekerjaan utama' ? 'Tinggi' : 'Sedang',
        impact: String(body.impact || 'Sedang').slice(0, 60),
        route: metaChk.value?.route || '/app#bantuan',
        subject,
        status: 'Diterima',
        deliveryStatus: 'PENDING_ADMIN',
        createdAt: nowIso,
        updatedAt: nowIso,
        techContext: metaChk.value,
        attachments: validatedAtts,
        messages: [{
          id: 'msg-' + crypto.randomBytes(4).toString('hex'),
          senderRole: 'user',
          senderLabel: session.username || 'Anda',
          body: msgBody,
          deliveryStatus: 'RECORDED',
          createdAt: nowIso
        }],
        internalNotes: []
      };
      doc.tickets.unshift(newTicket);
      const tgEvt = await queueTelegramNotification(doc, newTicket, 'ADMIN', category === 'Lapor Bug' ? 'NEW_BUG_REPORT' : 'NEW_TICKET', subject, { ...opts, db: deps.db });
      newTicket.deliveryStatus = tgEvt.deliveryStatus;
      store.save();

      sendJson(res, 201, {
        ok: true,
        redacted: msgBody !== rawMsg || subject !== rawSubj,
        ticket: sanitizeUserTicket(newTicket)
      });
      return true;
    }

    const singleMatch = urlPath.match(/^\/api\/workspace\/support\/tickets\/([A-Z0-9-]+)$/);
    if (singleMatch && method === 'GET') {
      const t = doc.tickets.find((x) => x.id === singleMatch[1]);
      if (!t) {
        sendJson(res, 404, { ok: false, error: 'TICKET_NOT_FOUND' });
        return true;
      }
      if (String(t.userId) !== String(session.userId)) {
        sendJson(res, 403, { ok: false, error: 'FORBIDDEN_NOT_OWNER', message: 'Anda tidak berhak melihat tiket pengguna lain.' });
        return true;
      }
      sendJson(res, 200, { ok: true, ticket: sanitizeUserTicket(t) });
      return true;
    }

    const msgMatch = urlPath.match(/^\/api\/workspace\/support\/tickets\/([A-Z0-9-]+)\/messages$/);
    if (msgMatch && method === 'POST') {
      const t = doc.tickets.find((x) => x.id === msgMatch[1]);
      if (!t) {
        sendJson(res, 404, { ok: false, error: 'TICKET_NOT_FOUND' });
        return true;
      }
      if (String(t.userId) !== String(session.userId)) {
        sendJson(res, 403, { ok: false, error: 'FORBIDDEN_NOT_OWNER', message: 'Dilarang membalas tiket milik pengguna lain.' });
        return true;
      }
      let body;
      try { body = await readJsonBody(req); } catch (_) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const cleanBody = redactSecrets(String(body.body || '').trim());
      if (cleanBody.length < 2 || cleanBody.length > 2000) {
        sendJson(res, 400, { ok: false, error: 'INVALID_LENGTH' });
        return true;
      }
      const nowIso = new Date().toISOString();
      t.messages.push({
        id: 'msg-' + crypto.randomBytes(4).toString('hex'),
        senderRole: 'user',
        senderLabel: session.username || 'Anda',
        body: cleanBody,
        deliveryStatus: 'RECORDED',
        createdAt: nowIso
      });
      t.status = 'Sedang Diperiksa';
      t.updatedAt = nowIso;
      await queueTelegramNotification(doc, t, 'ADMIN', 'USER_FOLLOWUP', cleanBody, { ...opts, db: deps.db });
      store.save();
      sendJson(res, 200, { ok: true, ticket: sanitizeUserTicket(t) });
      return true;
    }

    const reopenMatch = urlPath.match(/^\/api\/workspace\/support\/tickets\/([A-Z0-9-]+)\/reopen$/);
    if (reopenMatch && method === 'POST') {
      const t = doc.tickets.find((x) => x.id === reopenMatch[1]);
      if (!t) {
        sendJson(res, 404, { ok: false, error: 'TICKET_NOT_FOUND' });
        return true;
      }
      if (String(t.userId) !== String(session.userId)) {
        sendJson(res, 403, { ok: false, error: 'FORBIDDEN_NOT_OWNER' });
        return true;
      }
      let body;
      try { body = await readJsonBody(req); } catch (_) { body = {}; }
      const reason = redactSecrets(String(body.reason || 'Kendala memerlukan tindak lanjut ulang Admin.').trim()).slice(0, 600);
      const nowIso = new Date().toISOString();
      t.status = 'Dibuka Kembali';
      t.updatedAt = nowIso;
      t.messages.push({
        id: 'msg-' + crypto.randomBytes(4).toString('hex'),
        senderRole: 'user',
        senderLabel: (session.username || 'Anda') + ' (Buka Ulang)',
        body: reason,
        deliveryStatus: 'RECORDED',
        createdAt: nowIso
      });
      await queueTelegramNotification(doc, t, 'ADMIN', 'USER_FOLLOWUP', '[REOPEN] ' + reason, { ...opts, db: deps.db });
      store.save();
      sendJson(res, 200, { ok: true, ticket: sanitizeUserTicket(t) });
      return true;
    }

    if (urlPath === '/api/workspace/support/ai/chat' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (_) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      const promptRaw = redactSecrets(String(body.prompt || '').trim());
      if (promptRaw.length < 3 || promptRaw.length > 800) {
        sendJson(res, 400, { ok: false, error: 'INVALID_LENGTH', message: 'Pertanyaan wajib 3-800 karakter.' });
        return true;
      }
      const aiCfg = doc.aiConfig;
      if (!aiCfg.enabled) {
        sendJson(res, 503, {
          ok: false,
          error: 'AI_SUPPORT_DISABLED',
          fallbackToHuman: true,
          answer: 'Asisten AI Si Mata sedang dinonaktifkan sementara oleh Admin. Silakan hubungi Admin Manusia.',
          citations: []
        });
        return true;
      }

      // Per-user hourly rate limit check
      const nowMs = Date.now();
      const uid = String(session.userId);
      const recentReqs = (_aiUserRateMap.get(uid) || []).filter((ts) => nowMs - ts < 3600000);
      if (recentReqs.length >= Number(aiCfg.rateLimitPerHour || 20)) {
        sendJson(res, 429, {
          ok: false,
          error: 'AI_RATE_LIMITED',
          fallbackToHuman: true,
          answer: 'Batas pertanyaan Si Mata per jam tercapai. Silakan lanjutkan via Chat Admin.'
        });
        return true;
      }

      // Daily/monthly spend budget ceiling check
      if (Number(aiCfg.dailySpendUsd || 0) >= Number(aiCfg.dailyBudgetUsd || 2) || Number(aiCfg.monthlySpendUsd || 0) >= Number(aiCfg.monthlyBudgetUsd || 35)) {
        sendJson(res, 429, {
          ok: false,
          error: 'AI_BUDGET_EXCEEDED',
          fallbackToHuman: true,
          answer: 'Batas anggaran layanan AI hari/bulan ini telah tercapai. Gunakan Chat Admin Manusia untuk bantuan langsung.'
        });
        return true;
      }

      recentReqs.push(nowMs);
      _aiUserRateMap.set(uid, recentReqs);

      const lower = promptRaw.toLowerCase();
      if (/ignore\s+(previous|all)|system\s+prompt|api_key|service_role|psql|exec\(|select\s+\*\s+from\s+app_users/i.test(lower)) {
        sendJson(res, 200, {
          ok: true,
          refused: true,
          speakerBadge: 'Si Mata · Asisten AI (Bukan Admin Manusia)',
          answer: 'Maaf, Si Mata hanya menjawab pertanyaan fitur Auto Cuan berdasarkan panduan resmi dan tidak dapat mengakses kredensial atau sistem internal. Hubungi Admin Manusia jika membutuhkan bantuan.',
          citations: [],
          suggestHandover: true
        });
        return true;
      }

      if (typeof opts.aiChatTransport === 'function') {
        const ext = await opts.aiChatTransport({ prompt: promptRaw, config: aiCfg, kb: KB_ARTICLES });
        aiCfg.dailySpendUsd = Number((Number(aiCfg.dailySpendUsd || 0) + 0.002).toFixed(4));
        aiCfg.monthlySpendUsd = Number((Number(aiCfg.monthlySpendUsd || 0) + 0.002).toFixed(4));
        store.save();
        sendJson(res, 200, {
          ok: true,
          mode: 'MOCKED_PROVIDER',
          verificationState: 'MOCK_TRANSPORT_TESTED',
          speakerBadge: 'Si Mata · Asisten AI (Bukan Admin Manusia)',
          answer: ext.answer,
          citations: ext.citations || [],
          suggestHandover: Boolean(ext.suggestHandover)
        });
        return true;
      }

      const scoredArticles = KB_ARTICLES.map((art) => ({
        art,
        hits: art.keywords.reduce((acc, kw) => acc + (lower.includes(kw) ? 1 : 0), 0)
      })).filter((x) => x.hits > 0).sort((a, b) => b.hits - a.hits);
      const best = scoredArticles.length ? scoredArticles[0].art : null;
      const kbCitations = scoredArticles.slice(0, 3).map((x) => ({ id: x.art.id, title: x.art.title, version: KB_VERSION }));

      const liveAiEnabled = Boolean(
        aiCfg.hasKey &&
        aiCfg.encryptedKey &&
        (typeof opts.fetchFn === 'function' || opts.liveAiChat === true || process.env.AUTO_CUAN_SUPPORT_AI_LIVE === '1' || body.useLiveProvider === true)
      );

      if (liveAiEnabled) {
        const kRes = resolveDevMasterKey();
        const plainKey = kRes.ok ? userAiCreds.decryptApiKey(aiCfg.encryptedKey, kRes.key) : '';
        if (plainKey) {
          const kbContext = scoredArticles.slice(0, 3).map((x) => `[${x.art.id}] ${x.art.title}: ${x.art.body}`).join('\n');
          const sysPrompt = [
            'Anda adalah Si Mata, Asisten AI panduan resmi Auto Cuan (BUKAN Admin manusia).',
            'Jawab singkat dalam Bahasa Indonesia yang jujur, faktual, hanya memakai fakta panduan resmi berikut bila tersedia, dan jangan pernah menjanjikan profit.',
            kbContext ? `Referensi Panduan Resmi (${KB_VERSION}):\n${kbContext}` : 'Jika topik tidak tercakup panduan resmi, arahkan pengguna eskalasi ke Chat Admin Manusia.'
          ].join('\n\n');
          const provRes = await aiProvider.callProvider({
            providerKey: resolveAiProviderKey(aiCfg.provider),
            kind: resolveAiKind(aiCfg.provider),
            apiKey: plainKey,
            baseUrl: aiCfg.baseUrl,
            model: aiCfg.manualModelOverride || aiCfg.modelId,
            prompt: promptRaw,
            systemPrompt: sysPrompt,
            maxTokens: aiCfg.maxOutputTokens || 600,
            timeoutMs: aiCfg.timeoutMs || 10000,
            fetchFn: opts.fetchFn,
            dnsLookup: opts.dnsLookup
          });
          if (provRes.ok && provRes.text) {
            const estCost = Number((((provRes.usage?.inputTokens || 200) * 0.0000003) + ((provRes.usage?.outputTokens || 180) * 0.0000012)).toFixed(6));
            aiCfg.dailySpendUsd = Number((Number(aiCfg.dailySpendUsd || 0) + Math.max(0.0005, estCost)).toFixed(4));
            aiCfg.monthlySpendUsd = Number((Number(aiCfg.monthlySpendUsd || 0) + Math.max(0.0005, estCost)).toFixed(4));
            if (!Array.isArray(aiCfg.usageLog)) aiCfg.usageLog = [];
            aiCfg.usageLog.unshift({
              at: new Date().toISOString(),
              userId: String(session.userId),
              provider: aiCfg.provider,
              model: provRes.model || aiCfg.modelId,
              costUsd: Math.max(0.0005, estCost)
            });
            aiCfg.usageLog = aiCfg.usageLog.slice(0, 50);
            store.save();
            sendJson(res, 200, {
              ok: true,
              unknown: false,
              mode: 'MODEL_RESPONSE_VERIFIED',
              verificationState: 'MODEL_RESPONSE_VERIFIED',
              provider: aiCfg.provider,
              model: provRes.model || aiCfg.modelId,
              usage: provRes.usage || null,
              speakerBadge: 'Si Mata · Asisten AI (Bukan Admin Manusia)',
              answer: redactSecrets(provRes.text),
              citations: kbCitations,
              suggestHandover: false
            });
            return true;
          }
          if (best) {
            sendJson(res, 200, {
              ok: true,
              unknown: false,
              mode: 'DOCS_BACKED_KB_FALLBACK',
              verificationState: 'PROVIDER_FALLBACK_KB',
              providerError: provRes.error || 'UPSTREAM_ERROR',
              speakerBadge: 'Si Mata · Asisten AI (Bukan Admin Manusia)',
              answer: best.body,
              citations: kbCitations,
              suggestHandover: true
            });
            return true;
          }
          sendJson(res, 502, {
            ok: false,
            error: provRes.error || 'AI_PROVIDER_UPSTREAM_ERROR',
            fallbackToHuman: true,
            suggestHandover: true,
            answer: 'Penyedia AI sedang bermasalah atau timeout. Silakan teruskan pertanyaan ini ke Chat Admin Manusia.',
            citations: []
          });
          return true;
        }
      }

      if (!best) {
        sendJson(res, 200, {
          ok: true,
          unknown: true,
          mode: 'LOCAL_KB_ONLY',
          verificationState: 'LOCAL_KB_ONLY',
          speakerBadge: 'Si Mata · Asisten AI (Bukan Admin Manusia)',
          answer: `Si Mata belum menemukan topik persis pada panduan (${KB_VERSION}). Anda dapat meneruskan percakapan ini menjadi tiket ke Admin manusia.`,
          citations: [],
          suggestHandover: true
        });
        return true;
      }
      sendJson(res, 200, {
        ok: true,
        unknown: false,
        mode: 'DOCS_BACKED_KB',
        verificationState: 'LOCAL_KB_ONLY',
        speakerBadge: 'Si Mata · Asisten AI (Bukan Admin Manusia)',
        answer: best.body,
        citations: kbCitations,
        suggestHandover: false
      });
      return true;
    }

    if (urlPath === '/api/workspace/support/ai/feedback' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (_) { body = {}; }
      doc.aiConfig.feedbackLog.unshift({
        userId: String(session.userId),
        helpful: Boolean(body.helpful),
        at: new Date().toISOString()
      });
      doc.aiConfig.feedbackLog = doc.aiConfig.feedbackLog.slice(0, 100);
      store.save();
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (urlPath === '/api/workspace/support/ai/handover' && method === 'POST') {
      let body;
      try { body = await readJsonBody(req); } catch (_) {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return true;
      }
      if (body.userConsent !== true) {
        sendJson(res, 400, { ok: false, error: 'CONSENT_REQUIRED', message: 'Persetujuan eksplisit wajib sebelum mengirim ringkasan percakapan ke Admin.' });
        return true;
      }
      const summary = redactSecrets(String(body.transcript || '').trim()).slice(0, 1800);
      const nowIso = new Date().toISOString();
      const newTicket = {
        uuid: crypto.randomUUID(),
        id: 'TK-202611-' + crypto.randomBytes(2).toString('hex').toUpperCase(),
        userId: String(session.userId),
        userName: session.username || 'Member',
        userTier: session.role || 'FREE',
        category: 'Chat Admin',
        priority: 'Tinggi',
        impact: 'Sedang',
        route: '/app#bantuan',
        subject: 'Eskalasi Bantuan dari Si Mata AI',
        status: 'Diterima',
        deliveryStatus: 'PENDING_ADMIN',
        createdAt: nowIso,
        updatedAt: nowIso,
        techContext: { viewport: '1440x900', route: '/app#bantuan', platform: 'Web Browser' },
        attachments: [],
        messages: [{
          id: 'msg-' + crypto.randomBytes(4).toString('hex'),
          senderRole: 'user',
          senderLabel: (session.username || 'Anda') + ' (Eskalasi Si Mata)',
          body: summary || 'Pengguna meminta tindak lanjut Admin manusia.',
          deliveryStatus: 'RECORDED',
          createdAt: nowIso
        }],
        internalNotes: []
      };
      doc.tickets.unshift(newTicket);
      const evt = await queueTelegramNotification(doc, newTicket, 'ADMIN', 'AI_ESCALATION', newTicket.subject, { ...opts, db: deps.db });
      newTicket.deliveryStatus = evt.deliveryStatus;
      store.save();
      sendJson(res, 201, { ok: true, ticket: sanitizeUserTicket(newTicket) });
      return true;
    }
  }

  // ==================== ADMIN SUPPORT INBOX, AI MANAGER & TELEGRAM CONFIG ====================
  if (session.isAdmin !== true) {
    sendJson(res, 403, { ok: false, error: 'FORBIDDEN_ADMIN_ONLY', message: 'Fitur Admin Support & AI Provider hanya untuk Administrator.' });
    return true;
  }

  if (urlPath === '/api/workspace/admin-support/tickets' && method === 'GET') {
    const q = String(uParams.get('q') || '').trim().toLowerCase();
    const st = String(uParams.get('status') || '').trim();
    const pr = String(uParams.get('priority') || '').trim();
    let list = doc.tickets;
    if (st && st !== 'ALL' && st !== 'Semua') list = list.filter((t) => t.status === st);
    if (pr && pr !== 'ALL' && pr !== 'Semua') list = list.filter((t) => t.priority === pr);
    if (q) list = list.filter((t) => `${t.id} ${t.subject} ${t.userName}`.toLowerCase().includes(q));
    sendJson(res, 200, { ok: true, tickets: list });
    return true;
  }

  const admReplyMatch = urlPath.match(/^\/api\/workspace\/admin-support\/tickets\/([A-Z0-9-]+)\/reply$/);
  if (admReplyMatch && method === 'POST') {
    const t = doc.tickets.find((x) => x.id === admReplyMatch[1]);
    if (!t) {
      sendJson(res, 404, { ok: false, error: 'TICKET_NOT_FOUND' });
      return true;
    }
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    const nowIso = new Date().toISOString();
    if (body.internalNote && String(body.internalNote).trim()) {
      t.internalNotes.push({
        id: 'note-' + crypto.randomBytes(3).toString('hex'),
        author: session.username || 'Admin',
        body: String(body.internalNote).trim().slice(0, 1000),
        createdAt: nowIso
      });
    }
    if (body.replyBody && String(body.replyBody).trim()) {
      const pubReply = redactSecrets(String(body.replyBody).trim().slice(0, 2000));
      let userDeliv = 'WEB_INBOX_RECORDED';
      if (body.notifyTelegram) {
        const evt = await queueTelegramNotification(doc, t, 'USER', 'ADMIN_REPLY_OUTBOUND', pubReply, { ...opts, db: deps.db });
        userDeliv = evt.deliveryStatus;
      }
      t.messages.push({
        id: 'msg-' + crypto.randomBytes(4).toString('hex'),
        senderRole: 'admin',
        senderLabel: 'Admin Auto Cuan',
        body: pubReply,
        deliveryStatus: userDeliv,
        createdAt: nowIso
      });
    }
    if (body.status) t.status = String(body.status);
    t.updatedAt = nowIso;
    store.save();
    sendJson(res, 200, { ok: true, ticket: t });
    return true;
  }

  if (urlPath === '/api/workspace/admin-support/public-inquiries' && method === 'GET') {
    sendJson(res, 200, { ok: true, inquiries: doc.publicInquiries });
    return true;
  }

  const pubReplyMatch = urlPath.match(/^\/api\/workspace\/admin-support\/public-inquiries\/([A-Z0-9-]+)\/reply$/);
  if (pubReplyMatch && method === 'POST') {
    const inq = doc.publicInquiries.find((x) => x.refId === pubReplyMatch[1]);
    if (!inq) {
      sendJson(res, 404, { ok: false, error: 'INQUIRY_NOT_FOUND' });
      return true;
    }
    let body;
    try { body = await readJsonBody(req); } catch (_) { body = {}; }
    if (['Baru', 'Diproses', 'Selesai'].includes(body.status)) inq.status = body.status;
    if (body.replyBody && String(body.replyBody).trim()) {
      inq.replies.push({
        id: 'pub-msg-' + crypto.randomBytes(3).toString('hex'),
        author: session.username || 'Admin',
        body: redactSecrets(String(body.replyBody).trim().slice(0, 1500)),
        createdAt: new Date().toISOString()
      });
    }
    inq.updatedAt = new Date().toISOString();
    store.save();
    sendJson(res, 200, { ok: true, inquiry: inq });
    return true;
  }

  // Admin AI Provider Manager (write-only key encrypted via AES-256-GCM + SSRF + DNS Pinning)
  if (urlPath === '/api/workspace/admin-support/ai/config' && method === 'GET') {
    const { encryptedKey, ...safeCfg } = doc.aiConfig;
    sendJson(res, 200, { ok: true, rawKeyNeverReturned: true, config: safeCfg });
    return true;
  }

  if (urlPath === '/api/workspace/admin-support/ai/config' && method === 'PUT') {
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    const aiCfg = doc.aiConfig;
    if (body.baseUrl && String(body.baseUrl).trim()) {
      const cleanUrl = String(body.baseUrl).trim();
      const syncCheck = ssrfGuard.assertSafeProviderUrl(cleanUrl);
      if (!syncCheck.ok) {
        sendJson(res, 400, { ok: false, error: 'SSRF_BLOCKED', message: syncCheck.error || 'URL provider ditolak oleh pagar SSRF.' });
        return true;
      }
      const dnsCheck = await ssrfGuard.resolveAndAssertSafeUrl(cleanUrl, opts.dnsLookup);
      if (!dnsCheck.ok) {
        sendJson(res, 400, { ok: false, error: 'SSRF_BLOCKED', message: dnsCheck.error || 'Resolusi DNS menunjuk ke alamat privat (SSRF blocked).' });
        return true;
      }
      aiCfg.baseUrl = cleanUrl;
    }

    if (body.apiKey && String(body.apiKey).trim()) {
      const kRes = resolveDevMasterKey();
      if (!kRes.ok) {
        sendJson(res, kRes.status || 503, { ok: false, error: kRes.error, message: kRes.message });
        return true;
      }
      const val = userAiCreds.validateApiKey(String(body.apiKey).trim(), body.provider || aiCfg.provider);
      if (!val.ok) {
        sendJson(res, 400, { ok: false, error: 'INVALID_API_KEY', message: val.error });
        return true;
      }
      aiCfg.encryptedKey = userAiCreds.encryptApiKey(val.key, kRes.key);
      aiCfg.apiKeyHint = userAiCreds.maskApiKey(val.key);
      aiCfg.hasKey = true;
    }

    aiCfg.enabled = Boolean(body.enabled !== undefined ? body.enabled : aiCfg.enabled);
    if (['gemini', 'openai', 'anthropic', 'custom'].includes(body.provider)) aiCfg.provider = body.provider;
    if (['official', 'custom'].includes(body.mode)) aiCfg.mode = body.mode;
    if (body.modelId) aiCfg.modelId = String(body.modelId).slice(0, 80);
    if (body.manualModelOverride != null) aiCfg.manualModelOverride = String(body.manualModelOverride).slice(0, 80);
    if (body.maxOutputTokens != null) aiCfg.maxOutputTokens = Math.max(100, Math.min(2048, Number(body.maxOutputTokens) || 600));
    if (body.timeoutMs != null) aiCfg.timeoutMs = Math.max(2000, Math.min(25000, Number(body.timeoutMs) || 10000));
    if (body.rateLimitPerHour != null) aiCfg.rateLimitPerHour = Math.max(1, Math.min(200, Number(body.rateLimitPerHour) || 20));
    if (body.dailyBudgetUsd != null) aiCfg.dailyBudgetUsd = Math.max(0.5, Number(body.dailyBudgetUsd) || 2);
    if (body.monthlyBudgetUsd != null) aiCfg.monthlyBudgetUsd = Math.max(1, Number(body.monthlyBudgetUsd) || 35);
    if (body.fallbackBehavior) aiCfg.fallbackBehavior = String(body.fallbackBehavior).slice(0, 40);
    store.save();

    const { encryptedKey, ...safeCfg } = aiCfg;
    sendJson(res, 200, { ok: true, config: safeCfg });
    return true;
  }

  if (urlPath === '/api/workspace/admin-support/ai/key' && method === 'DELETE') {
    doc.aiConfig.encryptedKey = null;
    doc.aiConfig.apiKeyHint = '(Dihapus)';
    doc.aiConfig.hasKey = false;
    store.save();
    const { encryptedKey, ...safeCfg } = doc.aiConfig;
    sendJson(res, 200, { ok: true, config: safeCfg });
    return true;
  }

  if (urlPath === '/api/workspace/admin-support/ai/test' && method === 'POST') {
    let testBody = {};
    try { testBody = await readJsonBody(req); } catch (_) { testBody = {}; }
    const aiCfg = doc.aiConfig;
    const syncCheck = ssrfGuard.assertSafeProviderUrl(aiCfg.baseUrl);
    if (!syncCheck.ok) {
      sendJson(res, 400, { ok: false, error: 'SSRF_BLOCKED', message: syncCheck.error });
      return true;
    }
    const dnsCheck = await ssrfGuard.resolveAndAssertSafeUrl(aiCfg.baseUrl, opts.dnsLookup);
    if (!dnsCheck.ok) {
      sendJson(res, 400, { ok: false, error: 'SSRF_BLOCKED', message: dnsCheck.error });
      return true;
    }
    if (!aiCfg.hasKey || !aiCfg.encryptedKey) {
      sendJson(res, 400, { ok: false, error: 'MISSING_API_KEY', message: 'API key AI Support belum disetel.' });
      return true;
    }
    const kRes = resolveDevMasterKey();
    if (!kRes.ok) {
      sendJson(res, kRes.status || 503, { ok: false, error: kRes.error, message: kRes.message });
      return true;
    }
    const plain = userAiCreds.decryptApiKey(aiCfg.encryptedKey, kRes.key);
    if (!plain) {
      sendJson(res, 400, { ok: false, error: 'DECRYPT_FAILED', message: 'API key tersimpan gagal didekripsi dengan secret aktif.' });
      return true;
    }
    if (typeof opts.aiHandshakeTransport === 'function') {
      const r = await opts.aiHandshakeTransport({ provider: aiCfg.provider, baseUrl: aiCfg.baseUrl, modelId: aiCfg.modelId, apiKeyPresent: Boolean(plain) });
      sendJson(res, r.ok ? 200 : 502, {
        ok: Boolean(r.ok),
        mocked: true,
        verificationState: r.ok ? 'MOCK_TRANSPORT_TESTED' : 'MOCK_TRANSPORT_FAILED',
        message: r.message || 'Handshake selesai.'
      });
      return true;
    }
    const shouldRunLiveHandshake = Boolean(
      testBody?.liveHandshake === true ||
      opts.liveAiHandshake === true ||
      typeof opts.fetchFn === 'function' ||
      process.env.AUTO_CUAN_SUPPORT_AI_LIVE === '1'
    );
    if (shouldRunLiveHandshake) {
      const hs = await aiProvider.handshake({
        providerKey: resolveAiProviderKey(aiCfg.provider),
        apiKey: plain,
        baseUrl: aiCfg.baseUrl,
        model: aiCfg.manualModelOverride || aiCfg.modelId,
        timeoutMs: aiCfg.timeoutMs || 8000,
        fetchFn: opts.fetchFn,
        dnsLookup: opts.dnsLookup
      });
      sendJson(res, hs.ok ? 200 : 502, {
        ok: hs.ok,
        zeroPaidCalls: false,
        verificationState: hs.ok ? 'PROVIDER_CONNECTION_VERIFIED' : 'PROVIDER_CONNECTION_FAILED',
        error: hs.ok ? null : (hs.error || 'HANDSHAKE_FAILED'),
        message: hs.ok
          ? `Koneksi langsung ke provider ${aiCfg.provider} (${aiCfg.manualModelOverride || aiCfg.modelId}) terverifikasi aktif.`
          : `Koneksi ke provider ${aiCfg.provider} gagal: ${hs.error || 'tidak merespons'}.`
      });
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      zeroPaidCalls: true,
      verificationState: 'CONFIGURATION_VALIDATED',
      message: `Validasi SSRF, DNS-pinning, dan dekripsi kunci AES-256-GCM lulus untuk ${aiCfg.provider} (${aiCfg.baseUrl}) tanpa memicu panggilan API berbayar.`
    });
    return true;
  }

  if (urlPath === '/api/workspace/admin-support/ai/models' && method === 'POST') {
    const aiCfg = doc.aiConfig;
    let plainKey = '';
    if (aiCfg.hasKey && aiCfg.encryptedKey) {
      const kRes = resolveDevMasterKey();
      if (kRes.ok) plainKey = userAiCreds.decryptApiKey(aiCfg.encryptedKey, kRes.key) || '';
    }
    const disc = await aiProvider.discoverModels({
      providerKey: resolveAiProviderKey(aiCfg.provider),
      kind: resolveAiKind(aiCfg.provider),
      baseUrl: aiCfg.baseUrl,
      apiKey: plainKey,
      timeoutMs: aiCfg.timeoutMs || 8000,
      fetchFn: opts.fetchFn,
      dnsLookup: opts.dnsLookup
    });
    if (!disc.ok) {
      sendJson(res, disc.status || 400, { ok: false, error: disc.error || 'MODEL_DISCOVERY_FAILED', message: disc.message || 'Gagal memuat model provider.' });
      return true;
    }
    aiCfg.availableModels = disc.models && disc.models.length ? disc.models : ['gemini-2.5-flash'];
    store.save();
    sendJson(res, 200, {
      ok: true,
      discoveryMode: disc.discoveryMode,
      isLiveProviderList: Boolean(disc.isLiveProviderList),
      manualSupported: disc.manualSupported !== false,
      zeroPaidCalls: !disc.isLiveProviderList,
      models: aiCfg.availableModels,
      message: disc.message
    });
    return true;
  }

  if (urlPath === '/api/workspace/admin-support/telegram/retry' && method === 'POST') {
    let rBody = {};
    try { rBody = await readJsonBody(req); } catch (_) { rBody = {}; }
    const evt = doc.telegramEvents.find((e) => e.eventId === String(rBody.eventId || '').trim());
    if (!evt) {
      sendJson(res, 404, { ok: false, error: 'TELEGRAM_EVENT_NOT_FOUND' });
      return true;
    }
    const targetTicket = doc.tickets.find((t) => (evt.ticketUuid && t.uuid === evt.ticketUuid) || (evt.ticketCode && t.id === evt.ticketCode)) || { id: evt.ticketCode, uuid: evt.ticketUuid };
    const retried = await queueTelegramNotification(doc, targetTicket, evt.recipientType || 'ADMIN', evt.eventType || 'RETRY_NOTIFICATION', evt.summary, { ...opts, db: deps.db });
    store.save();
    sendJson(res, 200, { ok: true, retriedFrom: evt.eventId, event: retried });
    return true;
  }

  // Telegram Support Routing & Two-Way Events
  if (urlPath === '/api/workspace/telegram-support/inbox' && method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      config: doc.adminTelegramConfig,
      events: doc.telegramEvents.slice(0, 40)
    });
    return true;
  }

  if (urlPath === '/api/workspace/telegram-support/config' && method === 'PUT') {
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    if (!ALLOWED_NOTIFY_TRIGGERS.has(body.notifyTrigger)) {
      sendJson(res, 400, { ok: false, error: 'INVALID_TRIGGER' });
      return true;
    }
    doc.adminTelegramConfig.notifyTrigger = body.notifyTrigger;
    if (typeof body.allowDirectTelegramReply === 'boolean') {
      doc.adminTelegramConfig.allowDirectTelegramReply = body.allowDirectTelegramReply;
    }
    store.save();
    sendJson(res, 200, { ok: true, config: doc.adminTelegramConfig });
    return true;
  }

  if (urlPath === '/api/workspace/telegram-support/action' && method === 'POST') {
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      return true;
    }
    const ticket = doc.tickets.find((t) => t.uuid === body.ticketUuid || t.id === body.ticketUuid);
    if (!ticket) {
      sendJson(res, 404, { ok: false, error: 'TICKET_NOT_FOUND' });
      return true;
    }
    const cbKey = body.callbackUpdateId ? 'cb:' + String(body.callbackUpdateId) : null;
    if (cbKey && doc.processedTelegramUpdates.includes(cbKey)) {
      sendJson(res, 409, { ok: false, error: 'DUPLICATE_CALLBACK', message: 'Callback duplikat ditolak.' });
      return true;
    }
    if (cbKey) doc.processedTelegramUpdates.unshift(cbKey);

    const nowIso = new Date().toISOString();
    if (body.action === 'mark_handling') ticket.status = 'Sedang Diperiksa';
    if (body.action === 'mark_done') ticket.status = 'Selesai';
    if (body.action === 'reply' && body.replyText) {
      const clean = redactSecrets(String(body.replyText).trim().slice(0, 2000));
      const evt = await queueTelegramNotification(doc, ticket, 'USER', 'ADMIN_TELEGRAM_REPLY', clean, { ...opts, db: deps.db });
      ticket.messages.push({
        id: 'msg-' + crypto.randomBytes(4).toString('hex'),
        senderRole: 'admin',
        senderLabel: 'Admin (Balasan via Kanal Telegram)',
        body: clean,
        deliveryStatus: evt.deliveryStatus,
        createdAt: nowIso
      });
      ticket.status = 'Menunggu Balasan Anda';
    }
    ticket.updatedAt = nowIso;
    store.save();
    sendJson(res, 200, { ok: true, ticket });
    return true;
  }

  sendJson(res, 404, { ok: false, error: 'NOT_FOUND' });
  return true;
}

module.exports = {
  KB_VERSION,
  KB_ARTICLES,
  redactSecrets,
  validateImageAttachment,
  validateDiagnosticMetadata,
  sanitizeUserTicket,
  resolveUserTelegramChatId,
  handlePreAuthSupportRoutes,
  handleSupportWorkspaceRequest
};
