'use strict';

/**
 * Multi-provider BYOK AI client (Gemini / OpenAI / DeepSeek / Claude /
 * OpenRouter / custom OpenAI-compatible gateway).
 *
 * Two responsibilities:
 *  1. Normalize how a stored credential is turned into a concrete endpoint,
 *     model and auth header.
 *  2. Perform an auto-validate handshake against the provider's official
 *     endpoint so a user's key is proven usable WITHOUT manual admin approval.
 *
 * Security boundaries:
 *  - Every outbound URL must be HTTPS with no embedded credentials. Private,
 *    loopback and link-local hosts are refused for the custom gateway path so a
 *    user-supplied BASE_URL cannot be used to probe the VPS metadata service
 *    (SSRF). The refusal happens BEFORE any fetch.
 *  - Provider errors are surfaced as short, coarse codes; raw upstream bodies
 *    are never echoed back into a chat.
 */

const ssrfGuard = require('./ssrf-guard');

const PROVIDERS = Object.freeze({
  gemini: {
    key: 'gemini',
    label: 'Google Gemini',
    kind: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-4-flash',
    catalog: ['gemini-4-flash', 'gemini-2.5-flash', 'gemini-2.5-pro']
  },
  openai: {
    key: 'openai',
    label: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    catalog: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4.1']
  },
  deepseek: {
    key: 'deepseek',
    label: 'DeepSeek',
    kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    catalog: ['deepseek-chat', 'deepseek-reasoner']
  },
  claude: {
    key: 'claude',
    label: 'Claude',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-3-5-sonnet-latest',
    catalog: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest']
  },
  custom: {
    key: 'custom',
    label: 'Custom / OpenRouter',
    kind: 'openai',
    baseUrl: null,
    model: null,
    catalog: ['google/gemini-2.5-flash', 'openai/gpt-4o-mini', 'deepseek/deepseek-chat']
  }
});

const DEFAULT_TIMEOUT_MS = 15000;
const HANDSHAKE_PROMPT = 'Balas dengan satu kata: ok';

function providerMeta(key) {
  const k = String(key || '').trim().toLowerCase();
  return PROVIDERS[k] || PROVIDERS.gemini;
}

function isBlockedHost(hostname) {
  return ssrfGuard.isBlockedHost(hostname);
}

/**
 * Validate an outbound provider URL synchronously against SSRF literals.
 */
function assertSafeProviderUrl(rawUrl) {
  const res = ssrfGuard.assertSafeProviderUrl(rawUrl);
  return res.ok ? { ok: true, url: res.url } : res;
}

async function resolveAndAssertSafeUrl(rawUrl, lookupFn) {
  return ssrfGuard.resolveAndAssertSafeUrl(rawUrl, lookupFn);
}

function joinUrl(base, suffix) {
  return String(base).replace(/\/+$/, '') + suffix;
}

/**
 * Parse the CUSTOM / OpenRouter config line: BASE_URL|MODEL_NAME|API_KEY.
 * Never returns the raw key in the error text.
 */
function parseCustomConfig(raw) {
  const text = String(raw || '').trim();
  const parts = text.split('|').map((p) => p.trim());
  if (parts.length < 3) {
    return {
      ok: false,
      error: 'Format custom: BASE_URL|MODEL|API_KEY. Contoh: https://openrouter.ai/api/v1|deepseek/deepseek-r1|sk-or-v1-xxx'
    };
  }
  const baseUrl = parts[0];
  const model = parts[1];
  const apiKey = parts.slice(2).join('|').trim();
  const safe = assertSafeProviderUrl(baseUrl);
  if (!safe.ok) return { ok: false, error: safe.error };
  if (!model) return { ok: false, error: 'Nama model custom wajib diisi.' };
  if (apiKey.length < 8) return { ok: false, error: 'API key custom terlalu pendek.' };
  return { ok: true, baseUrl: safe.url, model, apiKey };
}

async function readJsonSafe(response) {
  try { return await response.json(); } catch (_) { return null; }
}

function extractText(kind, body) {
  if (!body || typeof body !== 'object') return '';
  if (kind === 'openai') {
    const choice = body.choices && body.choices[0];
    if (choice && choice.message && typeof choice.message.content === 'string') return choice.message.content;
    if (choice && typeof choice.text === 'string') return choice.text;
    return '';
  }
  if (kind === 'anthropic') {
    const block = Array.isArray(body.content) ? body.content[0] : null;
    if (block && typeof block.text === 'string') return block.text;
    return '';
  }
  if (typeof body.text === 'string') return body.text;
  return '';
}

function classifyHttpStatus(status) {
  if (status === 401 || status === 403) return 'Kunci ditolak oleh provider (auth gagal). Periksa kembali API key Anda.';
  if (status === 429) return 'Kuota provider tercapai. Coba lagi nanti atau gunakan kunci lain.';
  if (status === 400) return 'Permintaan ditolak provider. Periksa nama model dan format kunci.';
  if (status === 404) return 'Endpoint atau model tidak ditemukan. Periksa BASE_URL dan nama model.';
  if (status >= 500) return 'Provider sedang bermasalah. Coba lagi nanti.';
  return 'Provider menolak permintaan (HTTP ' + status + ').';
}

/**
 * Low-level provider call. `providerKey` selects the dialect; `baseUrl`/`model`
 * override the provider default (used by custom gateways).
 */
async function callProvider(options) {
  const opts = options || {};
  const meta = providerMeta(opts.providerKey);
  const kind = opts.kind || meta.kind;
  const apiKey = String(opts.apiKey || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'API key belum tersedia.' };
  }
  const base = opts.baseUrl || meta.baseUrl;
  const model = opts.model || meta.model;
  if (!base) return { ok: false, error: 'Base URL provider belum dikonfigurasi.' };

  // Reject an unsafe/non-HTTPS endpoint BEFORE resolving the model or issuing
  // any request, and guard against DNS rebinding on live network calls.
  const safe = assertSafeProviderUrl(base);
  if (!safe.ok) return { ok: false, error: safe.error };
  if (!opts.fetchFn || typeof opts.dnsLookup === 'function') {
    const dnsSafe = await resolveAndAssertSafeUrl(safe.url, opts.dnsLookup);
    if (!dnsSafe.ok) return { ok: false, error: dnsSafe.error };
  }
  if (!model) return { ok: false, error: 'Model provider belum dikonfigurasi.' };

  const fetchFn = opts.fetchFn || globalThis.fetch;
  const timeoutMs = Number(opts.timeoutMs) || DEFAULT_TIMEOUT_MS;
  let signal;
  try { signal = AbortSignal.timeout(timeoutMs); } catch (_) { signal = undefined; }

  const prompt = String(opts.prompt == null ? '' : opts.prompt);
  const systemPrompt = String(opts.systemPrompt == null ? '' : opts.systemPrompt);

  let url;
  let headers = { 'Content-Type': 'application/json' };
  let payload;
  if (kind === 'anthropic') {
    url = joinUrl(safe.url, '/messages');
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
    payload = {
      model,
      max_tokens: Number(opts.maxTokens) || 1024,
      messages: [{ role: 'user', content: prompt }]
    };
    if (systemPrompt) payload.system = systemPrompt;
  } else if (kind === 'gemini') {
    url = joinUrl(safe.url, '/models/' + encodeURIComponent(model) + ':generateContent');
    headers['x-goog-api-key'] = apiKey;
    payload = { contents: [{ parts: [{ text: (systemPrompt ? systemPrompt + '\n\n' : '') + prompt }] }] };
  } else {
    url = joinUrl(safe.url, '/chat/completions');
    headers.Authorization = 'Bearer ' + apiKey;
    payload = {
      model,
      messages: (systemPrompt ? [{ role: 'system', content: systemPrompt }] : []).concat([{ role: 'user', content: prompt }]),
      stream: false,
      max_tokens: Number(opts.maxTokens) || 1024
    };
  }

  let response;
  try {
    if (opts.fetchFn || opts.dnsLookup) {
      response = await fetchFn(url, { method: 'POST', headers, body: JSON.stringify(payload), signal, redirect: 'error' });
    } else {
      const safeResp = await ssrfGuard.safeHttpsRequest(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        timeoutMs,
        lookupFn: opts.dnsLookup
      });
      if (!safeResp.ok && safeResp.error && !safeResp.status) {
        return { ok: false, error: safeResp.message || 'Koneksi ke provider gagal.' };
      }
      let parsedBody = null;
      try { parsedBody = safeResp.text ? JSON.parse(safeResp.text) : null; } catch (_) {}
      response = { ok: safeResp.ok, status: safeResp.status, json: async () => parsedBody };
    }
  } catch (_) {
    return { ok: false, error: 'Koneksi ke provider gagal. Periksa jaringan lalu coba lagi.' };
  }
  const body = await readJsonSafe(response);
  if (!response.ok) {
    return { ok: false, status: response.status, error: classifyHttpStatus(response.status) };
  }
  if (kind === 'gemini') {
    const candidate = body && body.candidates && body.candidates[0];
    const text = candidate && candidate.content && Array.isArray(candidate.content.parts)
      ? candidate.content.parts.map((p) => p.text || '').join('')
      : '';
    if (!text) return { ok: false, error: 'Provider tidak mengembalikan teks.' };
    return { ok: true, text: String(text).slice(0, 6000) };
  }
  const text = extractText(kind, body);
  if (!text) return { ok: false, error: 'Provider tidak mengembalikan teks.' };
  return { ok: true, text: String(text).slice(0, 6000) };
}

/**
 * Handshake an official or custom credential. Route gemini through the shared
 * Gemini provider so the model list stays in one place; everything else goes
 * through the provider dialect above.
 */
async function handshake(options) {
  const opts = options || {};
  const meta = providerMeta(opts.providerKey);
  if (meta.kind === 'gemini' && opts.gemini) {
    try {
      await opts.gemini.generateGeminiContent({
        apiKey: opts.apiKey,
        prompt: 'ok',
        fetchFn: opts.fetchFn,
        timeoutMs: opts.timeoutMs || DEFAULT_TIMEOUT_MS,
        model: opts.model || undefined
      });
      return { ok: true };
    } catch (err) {
      const msg = String((err && (err.code || err.message)) || '');
      if (msg.includes('RATE_LIMIT') || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        return { ok: false, error: 'Kuota provider tercapai. Coba lagi nanti atau gunakan kunci lain.' };
      }
      if (msg.includes('API_KEY_INVALID') || msg.includes('400') || msg.includes('401')) {
        return { ok: false, error: 'Kunci ditolak provider (auth gagal). Periksa kembali API key Anda.' };
      }
      return { ok: false, error: 'Koneksi ke provider gagal. Coba lagi nanti.' };
    }
  }

  const result = await callProvider(Object.assign({}, opts, {
    prompt: HANDSHAKE_PROMPT,
    maxTokens: 16
  }));
  if (result.ok) return { ok: true };
  return { ok: false, error: result.error };
}

/**
 * Discover available models from a provider's real /models endpoint.
 * Distinguishes LIVE_PROVIDER_LIST vs STATIC_REFERENCE_FALLBACK vs MANUAL_REQUIRED.
 */
async function discoverModels(options) {
  const opts = options || {};
  const meta = providerMeta(opts.providerKey);
  const kind = opts.kind || meta.kind;
  const apiKey = String(opts.apiKey || '').trim();
  const base = String(opts.baseUrl || meta.baseUrl || '').trim();
  const refCatalog = Array.isArray(meta.catalog) ? meta.catalog.slice() : [];

  if (!base) {
    return {
      ok: true,
      provider: meta.key,
      discoveryMode: 'MANUAL_REQUIRED',
      isLiveProviderList: false,
      models: refCatalog,
      referenceCatalog: refCatalog,
      manualSupported: true,
      message: 'Provider kustom memerlukan BASE_URL valid untuk daftar model otomatis, atau ketik Model ID manual.'
    };
  }

  const safe = assertSafeProviderUrl(base);
  if (!safe.ok) {
    return { ok: false, status: 400, error: 'SSRF_URL_REJECTED', message: safe.error, referenceCatalog: refCatalog };
  }
  const dnsSafe = await resolveAndAssertSafeUrl(safe.url, opts.dnsLookup || opts.resolveFn);
  if (!dnsSafe.ok) {
    return { ok: false, status: 400, error: 'SSRF_DNS_REJECTED', message: dnsSafe.error, referenceCatalog: refCatalog };
  }

  if (!apiKey) {
    return {
      ok: true,
      provider: meta.key,
      discoveryMode: 'STATIC_REFERENCE_FALLBACK',
      isLiveProviderList: false,
      models: refCatalog,
      referenceCatalog: refCatalog,
      manualSupported: true,
      message: 'API key belum diisi; menampilkan katalog referensi statis (bukan daftar model live dari provider).'
    };
  }

  const listUrl = joinUrl(safe.url, '/models');
  const headers = {};
  if (kind === 'anthropic') {
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
  } else if (kind === 'gemini') {
    headers['x-goog-api-key'] = apiKey;
  } else {
    headers.Authorization = 'Bearer ' + apiKey;
  }

  const resp = await ssrfGuard.safeHttpsRequest(listUrl, {
    method: 'GET',
    headers,
    timeoutMs: Number(opts.timeoutMs) || 8000,
    fetchFn: opts.fetchFn,
    lookupFn: opts.dnsLookup || opts.resolveFn
  });

  if (!resp.ok) {
    const authFail = resp.status === 401 || resp.status === 403;
    if (authFail) {
      return {
        ok: false,
        status: 400,
        error: 'PROVIDER_AUTH_FAILED',
        message: classifyHttpStatus(resp.status),
        referenceCatalog: refCatalog,
        manualSupported: true
      };
    }
    return {
      ok: true,
      provider: meta.key,
      discoveryMode: 'STATIC_REFERENCE_FALLBACK',
      isLiveProviderList: false,
      models: refCatalog,
      referenceCatalog: refCatalog,
      manualSupported: true,
      upstreamStatus: resp.status || null,
      message: `Endpoint /models tidak merespons (${resp.status || resp.error || 'unavailable'}); menampilkan katalog referensi statis + opsi Model ID manual.`
    };
  }

  let parsed = null;
  try { parsed = resp.text ? JSON.parse(resp.text) : null; } catch (_) {}
  let ids = [];
  if (parsed && Array.isArray(parsed.data)) {
    ids = parsed.data.map((m) => String(m && (m.id || m.name) || '').trim()).filter(Boolean);
  } else if (parsed && Array.isArray(parsed.models)) {
    ids = parsed.models.map((m) => String((m && (m.name || m.id)) || '').replace(/^models\//, '').trim()).filter(Boolean);
  }
  const uniqueIds = Array.from(new Set(ids)).slice(0, 80);

  if (!uniqueIds.length) {
    return {
      ok: true,
      provider: meta.key,
      discoveryMode: 'MANUAL_REQUIRED',
      isLiveProviderList: false,
      models: refCatalog,
      referenceCatalog: refCatalog,
      manualSupported: true,
      message: 'Provider merespons tanpa daftar model yang dapat diurai; gunakan input Model ID manual.'
    };
  }

  return {
    ok: true,
    provider: meta.key,
    discoveryMode: 'LIVE_PROVIDER_LIST',
    isLiveProviderList: true,
    models: uniqueIds,
    referenceCatalog: refCatalog,
    manualSupported: true,
    message: `Berhasil memuat ${uniqueIds.length} model aktif langsung dari endpoint /models ${meta.label}.`
  };
}

module.exports = {
  PROVIDERS,
  DEFAULT_TIMEOUT_MS,
  providerMeta,
  isBlockedHost,
  assertSafeProviderUrl,
  resolveAndAssertSafeUrl,
  parseCustomConfig,
  callProvider,
  handshake,
  discoverModels
};