'use strict';

const { createClient } = require('@supabase/supabase-js');
const {
  requireAuthenticatedSession,
  requireAdminSession,
  requireActiveAuthenticatedSession,
  requireActiveAdminSession,
  isSameOrigin
} = require('../lib/admin-session');
const {
  isTruthyFlag: isTruthyRoleFlag,
  isAdminAccount,
  checkAdminProtection,
  isMissingColumnError
} = require('../lib/account-role');
const { requirePremiumEntitlement } = require('../lib/subscription-auth');
const { handleAdminForeignUpload } = require('../lib/admin-foreign-upload');
const { handleAdminFundamentalsUpload } = require('../lib/admin-fundamentals-upload');
const originalHandler = require('../lib/admin-users-handler');
const { recordHeartbeat, getOnlineList, getDatasetFreshness, getJobPipeline, inspectDataHealth, getOperationalStatus, getSecurityStatus, getCompletenessSummary, getBackfillForecast } = require('../lib/admin-console-service');

const AI_EVAL_RUN_NAME = 'one-time-ai-data-20260803';
const AI_EVAL_MODEL = 'claude-sonnet-4.6';
const AI_EVAL_BASE_URL = 'https://openagentic.id/api/v1';
const AI_EVAL_TOKEN_BUDGET = 50000000;
const AI_EVAL_CASE_TARGET = 1000000;
const AI_EVAL_RPM = 30;
const AI_EVAL_CONCURRENCY = 4;

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

function requireBudiAdmin(req) {
  if (!isSameOrigin(req)) return { ok: false, status: 403, error: 'Permintaan ditolak.' };
  const auth = requireAdminSession(req);
  if (!auth.ok) return auth;
  if (auth.session.adm !== true || String(auth.session.un || '').trim().toLowerCase() !== 'budi') {
    return { ok: false, status: 403, error: 'Akses admin ditolak.' };
  }
  return { ok: true, auth };
}

async function requireActiveAdmin(req, opts) {
  if (!isSameOrigin(req)) return { ok: false, status: 403, error: 'Permintaan ditolak.' };
  const auth = await requireActiveAdminSession(req, getSupabase(), opts || { allowMissingConfig: true });
  if (!auth.ok) return auth;
  return { ok: true, auth };
}

async function checkLegacyAdminActive(req, res) {
  const active = await requireActiveAdminSession(req, getSupabase(), { allowMissingConfig: true });
  if (!active.ok) {
    res.status(active.status || 403).json({ success: false, error: active.error || 'Akses admin ditolak.' });
    return false;
  }
  return true;
}

function isTruthyFlag(val) {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return s === 'true' || s === '1';
  }
  return false;
}

function formatTokenBudgetMessage(tokenBudget) {
  const budgetNum = Number(tokenBudget) || AI_EVAL_TOKEN_BUDGET;
  const budgetMil = Math.round(budgetNum / 1000000);
  const budgetStr = budgetMil > 0 ? `${budgetMil} juta` : budgetNum.toLocaleString('id-ID');
  return `Budget ${budgetStr} token sudah habis.`;
}

// Approval-only access remains for legacy non-premium routes such as analytics.
// Do not reuse this helper for paid feature authorization.
async function resolveApprovedAccess(req, res) {
  if (!isSameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
  }

  const auth = requireAuthenticatedSession(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ success: false, error: auth.error });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return res.status(503).json({ success: false, error: 'Status akses belum tersedia.' });
  }

  const result = await supabase
    .from('app_users')
    .select('id, username, is_approved, is_blocked, session_revoked_at')
    .eq('id', auth.session.uid)
    .maybeSingle();

  if (result.error || !result.data) {
    return res.status(401).json({ success: false, error: 'Sesi tidak valid.' });
  }

  const account = result.data;
  if (account.session_revoked_at) {
    const revMs = Date.parse(account.session_revoked_at);
    const iatMs = Number(auth.session.iat || 0) * 1000;
    if (Number.isFinite(revMs) && (!iatMs || iatMs <= revMs)) {
      return res.status(401).json({ success: false, error: 'Sesi telah dicabut.' });
    }
  }
  const signedUsername = String(auth.session.un || '').trim().toLowerCase();
  const accountUsername = String(account.username || '').trim().toLowerCase();

  if (!signedUsername || accountUsername !== signedUsername) {
    return res.status(401).json({ success: false, error: 'Sesi tidak valid.' });
  }

  if (isTruthyFlag(account.is_blocked) || account.is_blocked === true) {
    return res.status(403).json({ success: false, error: 'Akun sedang diblokir.' });
  }

  if (!isTruthyFlag(account.is_approved) || account.is_approved !== true) {
    return res.status(403).json({ success: false, error: 'Akun belum di-approve admin.' });
  }

  return res.status(200).json({
    success: true,
    access: 'approved',
    user_id: String(account.id),
    username: accountUsername
  });
}

async function resolvePremiumPortfolioAccess(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!isSameOrigin(req)) {
    return res.status(403).json({ success:false, code:'ORIGIN_DENIED', error:'Permintaan ditolak.' });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return res.status(503).json({ success:false, code:'PREMIUM_ACCESS_UNAVAILABLE', error:'Status subscription belum tersedia.' });
  }

  let access;
  try { access = await requirePremiumEntitlement(req, supabase); }
  catch (_) {
    return res.status(503).json({ success:false, code:'PREMIUM_ACCESS_UNAVAILABLE', error:'Status subscription belum tersedia.' });
  }

  if (!access.ok) {
    return res.status(access.status || 403).json({
      success:false,
      code:access.code || 'PREMIUM_ACCESS_DENIED',
      error:access.error || 'Akses premium diperlukan.',
      access_level:access.access_level || 'free'
    });
  }

  return res.status(200).json({
    success:true,
    access:'premium',
    premium:true,
    access_level:access.access_level || 'premium',
    user_id:String(access.account.id),
    username:String(access.account.username || '').trim().toLowerCase(),
    current_plan:access.entitlement && access.entitlement.current_plan || null,
    expires_at:access.entitlement && access.entitlement.expires_at || null
  });
}

async function resolvePatternMapAccess(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, allowed: false, error: 'Method not allowed' });
  }

  const syncAccess = requireBudiAdmin(req);
  if (!syncAccess.ok) {
    return res.status(syncAccess.status || 403).json({ success: false, allowed: false, error: syncAccess.error });
  }

  const access = await requireActiveAdmin(req, { allowMissingConfig: true });
  if (!access.ok) {
    return res.status(access.status || 403).json({ success: false, allowed: false, error: access.error });
  }

  return res.status(200).json({
    success: true,
    allowed: true,
    access: 'admin',
    username: (access.auth && access.auth.session && access.auth.session.un) || 'admin',
    expires_at: new Date(access.auth.session.exp * 1000).toISOString()
  });
}

async function foreignUpload(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const access = requireBudiAdmin(req);
  if (!access.ok) {
    return res.status(access.status || 403).json({ success: false, error: access.error });
  }
  const activeAccess = await requireActiveAdmin(req, { allowMissingConfig: true });
  if (!activeAccess.ok) {
    return res.status(activeAccess.status || 403).json({ success: false, error: activeAccess.error });
  }

  const mode = String(req.body && req.body.mode || '').trim().toLowerCase();
  let supabase = null;
  if (mode === 'import') {
    supabase = getSupabase();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database belum dikonfigurasi.' });
    }
  }

  return handleAdminForeignUpload(req, res, supabase);
}

async function fundamentalsUpload(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const access = requireBudiAdmin(req);
  if (!access.ok) {
    return res.status(access.status || 403).json({ success: false, error: access.error });
  }
  const activeAccess = await requireActiveAdmin(req, { allowMissingConfig: true });
  if (!activeAccess.ok) {
    return res.status(activeAccess.status || 403).json({ success: false, error: activeAccess.error });
  }

  const mode = String(req.body && req.body.mode || '').trim().toLowerCase();
  let supabase = null;
  if (mode === 'import') {
    supabase = getSupabase();
    if (!supabase) {
      return res.status(503).json({ success: false, error: 'Database belum dikonfigurasi.' });
    }
  }

  return handleAdminFundamentalsUpload(req, res, supabase);
}

async function ownershipUpload(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const access = requireBudiAdmin(req);
  if (!access.ok) {
    return res.status(access.status || 403).json({ success: false, error: access.error });
  }
  const activeAccess = await requireActiveAdmin(req, { allowMissingConfig: true });
  if (!activeAccess.ok) {
    return res.status(activeAccess.status || 403).json({ success: false, error: activeAccess.error });
  }

  const adminOwnership = require('../lib/admin-ownership-import');
  const actor = (access.auth && access.auth.session && access.auth.session.un) || 'budi';

  if (req.method === 'GET') {
    const action = String(req.query && req.query.op || '').trim().toLowerCase();
    if (action === 'backups') {
      const backups = adminOwnership.listBackups();
      return res.status(200).json({ success: true, backups });
    }
    return res.status(200).json({ success: true, message: 'Ownership import admin endpoint ready.' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const mode = String(req.body && req.body.mode || 'preview').trim().toLowerCase();

  // Mode rollback
  if (mode === 'rollback') {
    const backupId = String(req.body && req.body.backup_id || '').trim();
    if (!backupId) {
      return res.status(400).json({ success: false, error: 'backup_id diperlukan untuk rollback.' });
    }
    try {
      const rollbackResult = adminOwnership.rollbackToBackup(backupId, actor);
      return res.status(200).json(rollbackResult);
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message || String(err) });
    }
  }

  // Parse & Validate
  const rawText = req.body && (req.body.content || req.body.csv || req.body.json);
  const dataType = String(req.body && req.body.data_type || 'ownership').trim().toLowerCase();
  const formatHint = String(req.body && req.body.format || 'auto').trim().toLowerCase();

  if (!rawText) {
    return res.status(400).json({ success: false, error: 'Payload data kosong.' });
  }

  try {
    let parsedResult;
    if (dataType === 'hsc' || dataType === 'market_structure') {
      parsedResult = adminOwnership.parseAndValidateHscList(rawText, formatHint);
    } else {
      parsedResult = adminOwnership.parseAndValidateOwnership(rawText, formatHint);
    }

    const summary = adminOwnership.computeDiffSummary(parsedResult);

    if (mode === 'preview') {
      return res.status(200).json({
        success: true,
        mode: 'preview',
        data_type: dataType,
        sha256: parsedResult.sha256,
        summary,
        sample: parsedResult.parsedData.slice(0, 5)
      });
    }

    if (mode === 'apply') {
      if (parsedResult.errors.length > 0 && req.body.force !== true) {
        return res.status(400).json({
          success: false,
          error: `Ditemukan ${parsedResult.errors.length} baris tidak valid. Perbaiki atau gunakan force=true.`,
          summary
        });
      }
      const applyResult = adminOwnership.applyImport(parsedResult, actor);
      return res.status(200).json({
        success: true,
        mode: 'applied',
        ...applyResult,
        summary
      });
    }

    return res.status(400).json({ success: false, error: `Mode tidak dikenal: ${mode}` });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message || String(err) });
  }
}

async function deleteUser(req, res) {
  const access = requireBudiAdmin(req);
  if (!access.ok) {
    return res.status(access.status || 403).json({ success: false, error: access.error });
  }
  const activeAccess = await requireActiveAdmin(req, { allowMissingConfig: true });
  if (!activeAccess.ok) {
    return res.status(activeAccess.status || 403).json({ success: false, error: activeAccess.error });
  }

  const targetUsername = String(req.body && req.body.username || '').trim().toLowerCase();
  if (!targetUsername) {
    return res.status(400).json({ success: false, error: 'Username diperlukan.' });
  }
  if (targetUsername === 'budi' || targetUsername === 'review') {
    return res.status(400).json({ success: false, error: 'Akun sistem tidak dapat dihapus.' });
  }

  const supabase = getSupabase();
  return deleteUserWithSupabase(targetUsername, res, supabase);
}

async function deleteUserWithSupabase(targetUsername, res, supabase) {
  if (!supabase) {
    return res.status(503).json({ success: false, error: 'Database belum dikonfigurasi.' });
  }

  const lookup = await supabase
    .from('app_users')
    .select('id, username')
    .eq('username', targetUsername)
    .maybeSingle();

  if (lookup.error) {
    return res.status(500).json({ success: false, error: 'Gagal mencari akun.' });
  }
  if (!lookup.data) {
    return res.status(404).json({ success: false, error: 'Akun tidak ditemukan.' });
  }

  const userId = lookup.data.id;
  const optionalTables = [
    'app_user_telegram_verifications',
    'app_user_devices',
    'app_user_sessions'
  ];
  for (const table of optionalTables) {
    const resDel = await supabase.from(table).delete().eq('user_id', userId);
    if (resDel && resDel.error) {
      console.error(`Gagal menghapus data dari ${table}:`, resDel.error);
      return res.status(500).json({
        success: false,
        error: `Gagal menghapus data relasi pada tahap ${table}.`,
        stage: table,
        detail: resDel.error.message
      });
    }
  }

  const removed = await supabase
    .from('app_users')
    .delete()
    .eq('id', userId)
    .select('id, username');

  if (removed.error) {
    console.error('admin delete user error:', removed.error);
    return res.status(409).json({
      success: false,
      error: 'Akun belum bisa dihapus karena masih memiliki data terkait.'
    });
  }

  if (!removed.data || removed.data.length !== 1) {
    return res.status(409).json({ success: false, error: 'Penghapusan akun tidak terkonfirmasi.' });
  }

  return res.status(200).json({
    success: true,
    username: targetUsername,
    message: 'Akun, device ID, dan data verifikasi terkait berhasil dihapus.'
  });
}

function publicAiEvalRun(row) {
  if (!row) return null;
  const budget = Number(row.token_budget) || AI_EVAL_TOKEN_BUDGET;
  const used = Number(row.tokens_used) || 0;
  return {
    id: String(row.id),
    name: row.name,
    desired_state: row.desired_state,
    status: row.status,
    model: row.model,
    base_url: AI_EVAL_BASE_URL,
    max_rpm: Number(row.max_rpm) || AI_EVAL_RPM,
    concurrency: Number(row.concurrency) || AI_EVAL_CONCURRENCY,
    token_budget: budget,
    tokens_used: used,
    tokens_remaining: Math.max(0, budget - used),
    token_progress_pct: budget ? Number((used / budget * 100).toFixed(4)) : 0,
    cases_target: Number(row.cases_target) || AI_EVAL_CASE_TARGET,
    cases_attempted: Number(row.cases_attempted) || 0,
    cases_completed: Number(row.cases_completed) || 0,
    cases_passed: Number(row.cases_passed) || 0,
    cases_failed_eval: Number(row.cases_failed_eval) || 0,
    provider_failures: Number(row.provider_failures) || 0,
    retries: Number(row.retries) || 0,
    current_shard: Number(row.current_shard) || 0,
    last_error: row.last_error || null,
    last_heartbeat_at: row.last_heartbeat_at || null,
    started_at: row.started_at || null,
    finished_at: row.finished_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    one_time_only: true,
    raw_format: 'jsonl.gz',
    summary_format: 'md.gz'
  };
}

async function getAiEvalRun(supabase) {
  const result = await supabase
    .from('ai_eval_runs')
    .select('*')
    .eq('name', AI_EVAL_RUN_NAME)
    .maybeSingle();
  if (result.error) throw result.error;
  return result.data || null;
}

async function createAiEvalRun(supabase) {
  const result = await supabase
    .from('ai_eval_runs')
    .insert({
      name: AI_EVAL_RUN_NAME,
      desired_state: 'RUNNING',
      status: 'CREATED',
      provider_kind: 'openai_compatible',
      model: AI_EVAL_MODEL,
      dataset_manifest_path: '/home/ubuntu/auto-cuan-ai-eval/dataset-1m.jsonl.gz',
      cases_target: AI_EVAL_CASE_TARGET,
      max_rpm: AI_EVAL_RPM,
      concurrency: AI_EVAL_CONCURRENCY,
      token_budget: AI_EVAL_TOKEN_BUDGET,
      config: {
        base_url: AI_EVAL_BASE_URL,
        answer_style: 'gen_z_natural_professional',
        answer_evaluation: 'deterministic_plus_same_model_judge_every_case',
        retry_policy: 'retry_until_pass_budget_stop_or_manual_stop',
        stock_ratio_pct: 60,
        portfolio_ratio_pct: 40,
        one_time_only: true,
        raw_format: 'jsonl.gz',
        summary_format: 'md.gz'
      }
    })
    .select('*')
    .single();
  if (result.error) {
    if (result.error.code === '23505' || String(result.error.message || '').includes('duplicate')) {
      const error = new Error('Run AI eval sudah ada atau terjadi konflik unik.');
      error.status = 409;
      error.code = result.error.code;
      throw error;
    }
    throw result.error;
  }
  return result.data;
}

async function setAiEvalState(supabase, row, controlAction) {
  if (controlAction === 'start' || controlAction === 'resume') {
    if (row.status === 'COMPLETED') {
      const error = new Error('Uji satu kali ini sudah selesai dan tidak dapat dimulai ulang.');
      error.status = 409;
      throw error;
    }
    if (Number(row.tokens_used) >= Number(row.token_budget)) {
      const error = new Error(formatTokenBudgetMessage(row.token_budget));
      error.status = 409;
      throw error;
    }
    const status = ['STOPPED','FAILED','BLOCKED'].includes(row.status) ? 'PAUSED' : row.status;
    const result = await supabase
      .from('ai_eval_runs')
      .update({ desired_state: 'RUNNING', status, finished_at: null })
      .eq('id', row.id)
      .select('*')
      .single();
    if (result.error) throw result.error;
    return result.data;
  }

  if (controlAction === 'pause') {
    if (['COMPLETED','STOPPED'].includes(row.status)) return row;
    const result = await supabase
      .from('ai_eval_runs')
      .update({ desired_state: 'PAUSED' })
      .eq('id', row.id)
      .select('*')
      .single();
    if (result.error) throw result.error;
    return result.data;
  }

  if (controlAction === 'stop') {
    if (row.status === 'COMPLETED') return row;
    const result = await supabase
      .from('ai_eval_runs')
      .update({ desired_state: 'STOPPED', status: row.status === 'CREATED' ? 'STOPPED' : row.status })
      .eq('id', row.id)
      .select('*')
      .single();
    if (result.error) throw result.error;
    return result.data;
  }

  const error = new Error('Aksi kontrol AI tidak dikenal.');
  error.status = 400;
  throw error;
}

async function aiEvalControl(req, res, statusOnly) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });

  const access = requireBudiAdmin(req);
  if (!access.ok) return res.status(access.status || 403).json({ success: false, error: access.error });
  const activeAccess = await requireActiveAdmin(req, { allowMissingConfig: true });
  if (!activeAccess.ok) return res.status(activeAccess.status || 403).json({ success: false, error: activeAccess.error });

  const supabase = getSupabase();
  if (!supabase) return res.status(503).json({ success: false, error: 'Database belum dikonfigurasi.' });

  try {
    let row = await getAiEvalRun(supabase);
    if (!statusOnly) {
      const controlAction = String(req.body && req.body.control_action || '').trim().toLowerCase();
      if (!row && (controlAction === 'start' || controlAction === 'resume')) row = await createAiEvalRun(supabase);
      else if (!row) return res.status(404).json({ success: false, error: 'Run satu kali belum dibuat.' });
      else row = await setAiEvalState(supabase, row, controlAction);
    }
    return res.status(200).json({
      success: true,
      run: publicAiEvalRun(row),
      configuration: {
        model: AI_EVAL_MODEL,
        base_url: AI_EVAL_BASE_URL,
        max_rpm: AI_EVAL_RPM,
        concurrency: AI_EVAL_CONCURRENCY,
        token_budget: AI_EVAL_TOKEN_BUDGET,
        cases_target: AI_EVAL_CASE_TARGET,
        one_time_only: true
      }
    });
  } catch (error) {
    console.error('admin AI eval error:', error && error.message);
    const status = error.status || (error.code === '23505' ? 409 : 500);
    return res.status(status).json({ success: false, error: error.message || 'Kontrol AI evaluation gagal.' });
  }
}

async function handler(req, res) {
  const action = req && req.body && req.body.action;

  if (action === 'heartbeat') {
    const auth = requireAuthenticatedSession(req);
    const username = auth.ok ? (auth.session.un || 'member') : 'guest';
    const page = req.body && req.body.page;
    const device = req.body && req.body.device;
    recordHeartbeat(username, page, device);
    return res.status(200).json({ success: true });
  }

  if (action === 'online_list') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    const filter = req.body && req.body.filter;
    const query = req.body && req.body.query;
    const result = getOnlineList(filter, query);
    return res.status(200).json({ success: true, ...result });
  }

  if (action === 'admin_console_stats') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    recordHeartbeat(auth.session.un || 'budi', '/admin-console', 'Admin · Browser');
    const freshness = getDatasetFreshness();
    const jobs = getJobPipeline();
    const onlineSummary = getOnlineList().summary;
    const dataHealth = inspectDataHealth();
    const operational = getOperationalStatus();
    const security = getSecurityStatus();
    const completeness = getCompletenessSummary();
    const forecast = getBackfillForecast();
    return res.status(200).json({
      success: true,
      admin: auth.session.un,
      ...freshness,
      jobs,
      online_summary: onlineSummary,
      data_health: dataHealth,
      operational,
      security,
      completeness,
      forecast
    });
  }

  // S2 — status keamanan real-time (banner + Tab Keamanan & Audit).
  // Sumber: data/security/security-state.json. 403 untuk non-admin.
  if (action === 'security_status') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    return res.status(200).json({ success: true, security: getSecurityStatus() });
  }

  // S2 — Blokir IP manual (Block IP) + konfirmasi audit.
  // Body: { ip, reason?, ttlMinutes? }. Mencatat insiden IP_BLOCKED.
  if (action === 'security_block_ip') {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
    }
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const shield = require('../lib/security-shield');
      const ip = String((req.body && req.body.ip) || '').trim();
      const reason = String((req.body && req.body.reason) || 'diblokir manual oleh admin').slice(0, 160);
      const ttlMinutes = Number(req.body && req.body.ttlMinutes);
      const ttlMs = Number.isFinite(ttlMinutes) && ttlMinutes > 0 ? Math.min(ttlMinutes, 24 * 60) * 60 * 1000 : 60 * 60 * 1000;
      if (!ip) return res.status(400).json({ success: false, error: 'IP diperlukan.' });
      const out = shield.blockIp(ip, { reason, by: (auth.session.un || 'admin'), ttlMs });
      if (!out.ok) return res.status(400).json({ success: false, error: out.error || 'IP tidak valid.' });
      return res.status(200).json({ success: true, blocked: out, security: getSecurityStatus() });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal memblokir IP.' });
    }
  }

  // S2 — Buka blokir IP manual (Unblock IP) + konfirmasi audit.
  // Body: { ip, reason? }. Mencatat insiden IP_UNBLOCKED.
  if (action === 'security_unblock_ip') {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
    }
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const shield = require('../lib/security-shield');
      const ip = String((req.body && req.body.ip) || '').trim();
      const reason = String((req.body && req.body.reason) || 'dibuka oleh admin').slice(0, 160);
      if (!ip) return res.status(400).json({ success: false, error: 'IP diperlukan.' });
      const out = shield.unblockIp(ip, { reason, by: (auth.session.un || 'admin') });
      return res.status(200).json({ success: true, unblocked: out, security: getSecurityStatus() });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal membuka blokir IP.' });
    }
  }

  if (action === 'operational_status') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    return res.status(200).json({ success: true, operational: getOperationalStatus() });
  }

  if (action === 'data_health_inspect') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    const dataHealth = inspectDataHealth();
    return res.status(200).json({
      success: true,
      data_health: dataHealth
    });
  }

  // P4: forecast penyelesaian backfill — dibaca dari data/completeness/forecast.json
  // (dibangun tools/build-forecast.js dari antrean nyata). Tanpa hardcode angka di API/UI.
  if (action === 'backfill_forecast') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const adminSvc = require('../lib/admin-console-service');
      const forecast = adminSvc.getBackfillForecast();
      if (!forecast) {
        return res.status(404).json({ success: false, error: 'Forecast belum tersedia.' });
      }
      return res.status(200).json({ success: true, forecast });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal menghitung forecast backfill.' });
    }
  }

  // P1 / V6: endpoint kuota dinamis (baca + ubah khusus Admin).
  // V6 (Subtask C): mutasi TIDAK lagi melalui quota-state.saveConfig (yang
  // memungkinkan actor hardcoded & tanpa versioning). Seluruh mutasi config
  // operasional kini didelegasikan ke endpoint terotorisasi /api/admin/quota-settings
  // (same-origin + admin session + validasi + audit + readback + conflict).
  if (action === 'quota_get') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const quotaManager = require('../lib/quota-manager');
      const snap = quotaManager.getQuotaStatus();
      return res.status(200).json({ success: snap.ok === true, quota: snap });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal membaca kuota.' });
    }
  }

  if (action === 'quota_update') {
    // Delegasikan ke satu-satunya endpoint mutasi yang terotorisasi.
    const quotaSettings = require('./admin/quota-settings');
    return quotaSettings(req, res);
  }

  // V3-F02: Panel Kontrol Fleksibel Kuota API — semua aksi khusus admin (403 non-admin).
  // kill_jobs: SIGTERM upstream saja (web tidak dimatikan).
  if (action === 'quota_kill_jobs') {
    if (!isSameOrigin(req)) return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const quotaState = require('../lib/quota-state');
      const r = quotaState.requestKillAllJobs(auth.session.un || 'admin');
      return res.status(200).json({ success: true, ...r });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal meminta kill jobs.' });
    }
  }

  // force_catchup: antrean prioritas susulan hari ini (jalan jika kuota ada / 00:00:01 saat reset).
  if (action === 'quota_force_catchup') {
    if (!isSameOrigin(req)) return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const quotaState = require('../lib/quota-state');
      const q = quotaState.enqueuePendingCatchup('force-catchup:' + (auth.session.un || 'admin'), new Date());
      const snap = quotaState.getQuotaSnapshot();
      const gate = quotaState.shouldQueueAtReset(snap, new Date());
      return res.status(200).json({ success: true, queued: q, runNow: gate.queue === false && snap.remaining > 0, quota: snap });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal mengantre catchup.' });
    }
  }

  // trigger satuan 0 kuota: candle-yahoo | domestic-compile | accumulation | screeners-3x | reset-cache.
  if (action === 'quota_trigger_job') {
    if (!isSameOrigin(req)) return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const quotaState = require('../lib/quota-state');
      const name = req.body && req.body.job;
      const r = quotaState.triggerZeroQuotaJob(name, auth.session.un || 'admin');
      if (!r.ok) return res.status(400).json({ success: false, error: r.error });
      return res.status(200).json({ success: true, ...r });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal trigger job.' });
    }
  }

  // holiday_set: saklar manual normal/buka/libur + checkbox backfill sisa kuota.
  if (action === 'quota_holiday_set') {
    if (!isSameOrigin(req)) return res.status(403).json({ success: false, error: 'Permintaan ditolak.' });
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const quotaState = require('../lib/quota-state');
      const body = req.body || {};
      const patch = {};
      if ('mode' in body) patch.holidayManualMode = body.mode;
      if ('dateWIB' in body) patch.holidayManualDateWIB = body.dateWIB;
      if ('backfillRemainder' in body) patch.holidayBackfillRemainder = body.backfillRemainder;
      if (!('dateWIB' in body) && patch.holidayManualMode && patch.holidayManualMode !== 'normal') {
        patch.holidayManualDateWIB = quotaState.getWibDateKey(new Date());
      }
      if (patch.holidayManualMode === 'normal') patch.holidayManualDateWIB = null;
      const saved = quotaState.saveConfig(patch, auth.session.un || 'admin');
      if (!saved.ok) return res.status(400).json({ success: false, error: 'Patch libur tidak valid.', details: saved.errors });
      const snap = quotaState.getQuotaSnapshot();
      return res.status(200).json({ success: true, quota: snap, config: saved.config, holiday: snap.holiday });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal menyimpan saklar libur.' });
    }
  }

  // holiday_detect: deteksi libur 3 lapis (L1 weekend, L2 candle 17:00 0 kuota, L3 batal Broksum ~1928).
  if (action === 'quota_holiday_detect') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const quotaState = require('../lib/quota-state');
      const body = req.body || {};
      const holiday = quotaState.detectHoliday3Layer(new Date(), {
        ihsgHasNewBar: body.ihsgHasNewBar,
        majorityHasNewBar: body.majorityHasNewBar
      });
      return res.status(200).json({ success: true, holiday });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal deteksi libur.' });
    }
  }

  // preflight_check: Dynamic Preflight Gate (candle+ALL saja vs candle+ALL+Foreign).
  if (action === 'quota_preflight_check') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const quotaState = require('../lib/quota-state');
      const body = req.body || {};
      const r = quotaState.preflightAllows({ candleOk: body.candleOk, allOk: body.allOk, foreignOk: body.foreignOk });
      return res.status(200).json({ success: true, ...r });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal cek preflight.' });
    }
  }

  if (action === 'pattern_radar_scan') {
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;

    const minSim = Number(req.body && req.body.min_similarity) || 80;
    const patternFilter = String(req.body && req.body.pattern || 'all');

    const patterns = [
      {
        ticker: 'BBRI',
        name: 'Bank Rakyat Indonesia',
        pattern: 'Double Bottom',
        similarity: 92.4,
        breakout: 5100,
        target: 5450,
        target_pct: '+6,8%',
        status: 'Terkonfirmasi',
        status_key: 'g',
        shape: 'M2 4 L20 20 L34 10 L50 21 L68 6 L88 2'
      },
      {
        ticker: 'BRPT',
        name: 'Barito Pacific',
        pattern: 'Bullish Flag',
        similarity: 89.1,
        breakout: 1050,
        target: 1180,
        target_pct: '+12,4%',
        status: 'Menunggu volume',
        status_key: 'a',
        shape: 'M2 24 L22 4 L34 9 L46 6 L58 11 L70 8 L88 2'
      },
      {
        ticker: 'MEDC',
        name: 'Medco Energi',
        pattern: 'Ascending Triangle',
        similarity: 87.5,
        breakout: 1390,
        target: 1550,
        target_pct: '+11,5%',
        status: 'Terkonfirmasi',
        status_key: 'g',
        shape: 'M2 22 L18 6 L30 18 L46 6 L58 14 L72 6 L88 3'
      },
      {
        ticker: 'ICBP',
        name: 'Indofood CBP',
        pattern: 'Cup & Handle',
        similarity: 86.0,
        breakout: 11200,
        target: 11900,
        target_pct: '+6,2%',
        status: 'Membentuk handle',
        status_key: 'a',
        shape: 'M2 4 Q 24 30 46 6 L60 12 L72 8 L88 2'
      },
      {
        ticker: 'ANTM',
        name: 'Aneka Tambang',
        pattern: 'Double Bottom',
        similarity: 84.2,
        breakout: 1580,
        target: 1700,
        target_pct: '+7,6%',
        status: 'Belum breakout',
        status_key: 'm',
        shape: 'M2 4 L20 20 L34 10 L50 21 L68 6 L88 2'
      },
      {
        ticker: 'TLKM',
        name: 'Telkom Indonesia',
        pattern: 'Double Bottom',
        similarity: 81.7,
        breakout: 3020,
        target: 3210,
        target_pct: '+6,3%',
        status: 'Belum breakout',
        status_key: 'm',
        shape: 'M2 4 L20 20 L34 10 L50 21 L68 6 L88 2'
      }
    ];

    const filtered = patterns.filter(p => {
      const matchPattern = patternFilter === 'all' || p.pattern === patternFilter;
      const matchSim = p.similarity >= minSim;
      return matchPattern && matchSim;
    });

    return res.status(200).json({
      success: true,
      scanned_count: 840,
      window_size: 60,
      horizon_days: 20,
      method: 'z-score + Pearson (NCC)',
      rows: filtered
    });
  }

  if (action === 'portfolio_access') {
    return resolvePremiumPortfolioAccess(req, res);
  }

  if (action === 'pattern_map_access') {
    return resolvePatternMapAccess(req, res);
  }

  if (action === 'foreign_upload') {
    return foreignUpload(req, res);
  }

  if (action === 'fundamentals_upload') {
    return fundamentalsUpload(req, res);
  }

  if (action === 'ownership_upload') {
    return ownershipUpload(req, res);
  }

  if (action === 'delete_user') {
    return deleteUser(req, res);
  }

  if (action === 'ai_eval_status') {
    return aiEvalControl(req, res, true);
  }

  if (action === 'ai_eval_control') {
    return aiEvalControl(req, res, false);
  }

  if (action === 'telegram_preview' || action === 'telegram_test_admin') {
    if (action === 'telegram_test_admin' && !isSameOrigin(req)) {
      return res.status(403).json({ success: false, error: 'Permintaan lintas origin ditolak.' });
    }
    const auth = requireAdminSession(req);
    if (!auth.ok) return res.status(auth.status || 403).json({ success: false, error: auth.error || 'Akses admin ditolak.' });
    if (!(await checkLegacyAdminActive(req, res))) return;
    try {
      const recapService = require('../lib/telegram-daily-recap');
      const scheduleStore = require('../lib/admin-schedule-store');
      const notifier = require('../lib/telegram-notifier');
      const sched = scheduleStore.get();
      const schedDoc = sched && sched.ok ? sched.doc : null;
      const tgJob = schedDoc && schedDoc.jobs && schedDoc.jobs.telegram;
      const threeDoc = recapService.loadThreeHorizonSnapshot();
      const previewText = recapService.formatThreeHorizonRecapMessage(threeDoc, {
        timeStr: (tgJob && tgJob.timeWIB ? tgJob.timeWIB + ' WIB' : '21:20 WIB')
      });
      const adminChatId = String(process.env.TELEGRAM_ADMIN_CHAT_ID || '6396446903').trim();
      const statusMeta = {
        broadcast_enabled: Boolean(tgJob && tgJob.enabled === true),
        schedule_time_wib: (tgJob && tgJob.timeWIB) || '21:20',
        schedule_version: schedDoc ? schedDoc.version : null,
        trade_date: (threeDoc && threeDoc.trade_date) || null,
        bot_configured: Boolean(process.env.TELEGRAM_BOT_TOKEN && String(process.env.TELEGRAM_BOT_TOKEN).trim()),
        verify_bot_configured: Boolean(process.env.TELEGRAM_VERIFY_BOT_TOKEN && String(process.env.TELEGRAM_VERIFY_BOT_TOKEN).trim()),
        admin_chat_configured: Boolean(adminChatId),
        admin_chat_masked: adminChatId ? ('***' + adminChatId.slice(-4)) : null
      };
      if (action === 'telegram_preview') {
        return res.status(200).json({
          success: true,
          mode: 'dry_run_preview',
          ...statusMeta,
          preview_text: previewText
        });
      }
      // Admin-only test send: NEVER sends to public/subscriber broadcast chat ID
      const testPayload = '[UJI ADMIN SAJA · TIDAK DIKIRIM KE USER]\n\n' + previewText;
      const sendRes = await notifier.sendTelegramMessage(testPayload, {
        chat_id: adminChatId,
        skip_market_guard: true
      });
      return res.status(200).json({
        success: true,
        mode: 'admin_only_test',
        ...statusMeta,
        target: 'admin_chat_only',
        delivery: {
          sent: Boolean(sendRes && sendRes.sent),
          skipped: Boolean(sendRes && sendRes.skipped),
          dry_run: Boolean(sendRes && sendRes.dry_run),
          reason: (sendRes && sendRes.reason) || null
        },
        preview_text: testPayload
      });
    } catch (e) {
      return res.status(500).json({ success: false, error: 'Gagal memproses preview Telegram.' });
    }
  }

  if (action === 'analytics') {
    const auth = requireAuthenticatedSession(req);
    if (auth.ok && auth.session.adm !== true) {
      return resolveApprovedAccess(req, res);
    }
  }

  return originalHandler(req, res);
}

handler.isTruthyFlag = isTruthyFlag;
handler.deleteUserWithSupabase = deleteUserWithSupabase;
handler.formatTokenBudgetMessage = formatTokenBudgetMessage;
// 13C: expose the ownership upload handler so its RBAC + CSRF gate is directly
// testable (a non-admin / cross-origin caller must be rejected before any write).
handler.ownershipUpload = ownershipUpload;
handler.requireBudiAdmin = requireBudiAdmin;

module.exports = handler;
