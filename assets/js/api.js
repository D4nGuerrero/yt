// Talking to Monid: request building, polling, error mapping, curl, local usage counter.
import { PROVIDER, DAILY_LIMIT, HOURLY_LIMIT } from './endpoints.js';

export const DIRECT_BASE = 'https://api.monid.ai';
// Default CORS proxy (Cloudflare Worker, deployed). Browsers can't call api.monid.ai directly.
// Override it in Settings; enter "direct" there to call api.monid.ai without a proxy.
export const DEFAULT_PROXY = 'https://monid-proxy.dannyguerrero2.workers.dev';
const LS = {
  key: 'socialapi.key',
  proxy: 'socialapi.proxy',
  usage: 'socialapi.usage.v1',
  schemas: 'socialapi.schemas.v1',
  theme: 'socialapi.theme',
};

// ------------------------------------------------------------------ storage
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
export { store, LS };

export const getKey = () => (store.get(LS.key) || '').trim();
export const setKey = (v) => (v ? store.set(LS.key, v.trim()) : store.del(LS.key));
export const getProxy = () => (store.get(LS.proxy) || '').trim().replace(/\/+$/, '');
export const setProxy = (v) => (v ? store.set(LS.proxy, v.trim().replace(/\/+$/, '')) : store.del(LS.proxy));
export const apiBase = () => { const p = getProxy(); return p === 'direct' ? DIRECT_BASE : p || DEFAULT_PROXY; };

export function getSchemas() { try { return JSON.parse(store.get(LS.schemas) || '{}'); } catch { return {}; } }
export function saveSchema(id, fields) {
  const all = getSchemas();
  if (fields) all[id] = fields; else delete all[id];
  store.set(LS.schemas, JSON.stringify(all));
}

// -------------------------------------------------------------------- usage
// Local estimate only: Monid counts per workspace, so calls made elsewhere
// with the same key (CLI, MCP, agents) are not visible here.
const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

function readUsage() {
  let u;
  try { u = JSON.parse(store.get(LS.usage) || 'null'); } catch { u = null; }
  const today = utcDay();
  if (!u || u.day !== today) u = { day: today, stamps: [] };
  return u;
}
export function usage(now = Date.now()) {
  const u = readUsage();
  const hourAgo = now - 3600_000;
  return {
    day: u.stamps.length,
    hour: u.stamps.filter((t) => t > hourAgo).length,
    dayLimit: DAILY_LIMIT,
    hourLimit: HOURLY_LIMIT,
    resetsAt: Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1),
  };
}
export function countCall() {
  const u = readUsage();
  u.stamps.push(Date.now());
  store.set(LS.usage, JSON.stringify(u));
  return usage();
}
export function resetUsage() { store.del(LS.usage); }

// --------------------------------------------------------------------- curl
const shq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
export function buildBody(endpointPath, input) {
  return { provider: PROVIDER, endpoint: endpointPath, input };
}
export function curlFor(endpointPath, input) {
  const body = JSON.stringify(buildBody(endpointPath, input));
  return [
    `curl -X POST ${DIRECT_BASE}/v1/run \\`,
    `  -H "Authorization: Bearer $MONID_API_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d ${shq(body)}`,
  ].join('\n');
}

// ------------------------------------------------------------------- errors
export class ApiError extends Error {
  constructor(title, detail, extra = {}) { super(title); this.title = title; this.detail = detail || ''; Object.assign(this, extra); }
}

function messageFrom(body) {
  if (!body) return '';
  if (typeof body === 'string') return body.slice(0, 400);
  const m = body.message || body.error?.message || body.reason || body.error;
  return typeof m === 'string' ? m : JSON.stringify(m ?? body).slice(0, 400);
}

function httpError(status, body, headers) {
  const detail = messageFrom(body);
  switch (status) {
    case 400: return new ApiError('Monid rejected the input (400)', detail || 'Check the field names and values. Use "Sync live schema" to fetch the exact parameters.', { status });
    case 401: return new ApiError('API key not accepted (401)', 'Add a valid Monid key in Settings. ' + detail, { status });
    case 403: return new ApiError('Not allowed (403)', 'This key lacks permission or has no workspace. ' + detail, { status });
    case 404: return new ApiError('Not found (404)', detail || 'Endpoint or target not found. Free endpoints answer 404 for private, deleted or empty results.', { status });
    case 408: return new ApiError('Timed out (408)', 'Monid timed out waiting for the provider. Try again.', { status });
    case 429: {
      const ra = headers?.get?.('retry-after');
      return new ApiError('Rate limited (429)', `You hit a free-tier limit (50/hour, 200/day). ${ra ? `Retry in ${ra}s. ` : ''}${detail}`, { status });
    }
    default:
      return new ApiError(`Monid returned HTTP ${status}`, detail, { status });
  }
}

async function call(path, { method = 'GET', body, signal } = {}) {
  const key = getKey();
  if (!key) throw new ApiError('No API key yet', 'Open Settings and paste your Monid API key (free at app.monid.ai).', { code: 'NOKEY' });
  const base = apiBase();
  let res;
  try {
    res = await fetch(base + path, {
      method,
      signal,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw new ApiError('Cancelled', '', { code: 'ABORT' });
    const direct = base === DIRECT_BASE;
    throw new ApiError(
      direct ? 'Browser blocked the request (CORS)' : 'Could not reach the proxy',
      direct
        ? 'Monid\u2019s API does not send CORS headers for this site, so browsers cannot call it directly. Settings \u2192 Proxy URL is set to "direct"; clear it to use the default proxy. The curl command below works from a terminal.'
        : `Could not connect to ${base}. Check the Proxy URL in Settings and that the worker is deployed.`,
      { code: 'NETWORK' },
    );
  }
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { res, json, text };
}

const TERMINAL = ['COMPLETED', 'FAILED', 'BLOCKED', 'STOPPED', 'TIMED_OUT'];
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new ApiError('Cancelled', '', { code: 'ABORT' })); });
});

// Runs a free endpoint. Returns { run, output, raw, httpStatus, counted }.
export async function runEndpoint(endpointPath, input, { signal, onStatus, pollMs = 1500, maxPolls = 40 } = {}) {
  if (!endpointPath.startsWith('/free/')) throw new ApiError('Refusing to run a non-free endpoint', endpointPath);
  const t0 = performance.now();
  let { res, json, text } = await call('/v1/run', { method: 'POST', body: buildBody(endpointPath, input), signal });
  const log = [{ step: 'POST /v1/run', status: res.status }];
  if (res.status !== 200 && res.status !== 202) throw httpError(res.status, json ?? text, res.headers);

  let polls = 0;
  while (res.status === 202 || (json && !TERMINAL.includes(json.status) && json.runId && json.status)) {
    if (++polls > maxPolls) throw new ApiError('Still running', `Run ${json?.runId} did not finish in time. Check it later with GET /v1/runs/${json?.runId}.`);
    onStatus?.(`Running\u2026 (${json?.status || 'queued'})`);
    await sleep(pollMs, signal);
    ({ res, json, text } = await call(`/v1/runs/${encodeURIComponent(json.runId)}`, { signal }));
    log.push({ step: 'GET /v1/runs/:id', status: res.status });
    if (res.status !== 200) throw httpError(res.status, json ?? text, res.headers);
  }

  const raw = json ?? text;
  const ms = Math.round(performance.now() - t0);
  if (!json || typeof json !== 'object') return { run: null, output: raw, raw, ms, log, counted: false };

  if (json.status === 'BLOCKED') throw new ApiError('Run blocked by workspace controls', json.reason || 'A workspace budget or run-cap gate refused this run.', { raw });
  if (json.status === 'FAILED') throw new ApiError('Run failed', messageFrom(json.providerResponse?.error) || messageFrom(json) || 'Monid reported an infrastructure error.', { raw });
  if (json.status === 'TIMED_OUT' || json.status === 'STOPPED') throw new ApiError(`Run ${json.status.toLowerCase().replace('_', ' ')}`, json.reason || '', { raw });
  const ph = json.providerResponse?.httpStatus;
  if (ph && ph >= 400) {
    const e = httpError(ph, json.providerResponse.error ?? json.output, null);
    e.title = ph === 404 ? 'Nothing found (404)' : e.title;
    if (ph === 404) e.detail = (e.detail ? e.detail + ' ' : '') + 'Free endpoints return 404 for no match, private or removed targets. Empty results do not count against your limit.';
    e.raw = raw;
    throw e;
  }
  const output = json.output;
  const empty = output == null || (Array.isArray(output) && !output.length);
  return { run: json, output, raw, ms, log, counted: !empty };
}

// Fetches the real input schema for one endpoint.
export async function inspectEndpoint(endpointPath, { signal } = {}) {
  const { res, json, text } = await call('/v1/inspect', { method: 'POST', body: { provider: PROVIDER, endpoint: endpointPath }, signal });
  if (res.status !== 200) throw httpError(res.status, json ?? text, res.headers);
  return json;
}

export async function whoami({ signal } = {}) {
  const { res, json, text } = await call('/v1/auth/whoami', { signal });
  if (res.status !== 200) throw httpError(res.status, json ?? text, res.headers);
  return json;
}
