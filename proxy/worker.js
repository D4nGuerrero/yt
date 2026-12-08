/**
 * Social API Playground — CORS proxy for Monid (Cloudflare Worker).
 *
 * Why: api.monid.ai does not send Access-Control-Allow-Origin for other sites,
 * so a browser page on https://dannyg.dev cannot call it directly. This worker
 * forwards a small allow-list of requests to https://api.monid.ai and adds CORS
 * headers for the origins below.
 *
 * Safety:
 *  - Stateless. It never stores or logs the API key; the browser sends its own
 *    `Authorization: Bearer monid_live_…` header and the worker passes it on.
 *  - CORS only for ALLOWED_ORIGINS (https://dannyg.dev and localhost for dev).
 *  - Only POST /v1/run for FREE endpoints (provider "sft", endpoint "/free/…"),
 *    GET /v1/runs/:id, POST /v1/inspect (sft only) and GET /v1/auth/whoami.
 *    Paid endpoints cannot be run through it.
 *
 * Deployed as Worker `monid-proxy` on Danny's Cloudflare account (workers.dev).
 */

const UPSTREAM = 'https://api.monid.ai';
const ALLOWED_ORIGINS = ['https://dannyg.dev'];            // exact matches
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/; // local dev
const MAX_BODY_BYTES = 16 * 1024;

const isAllowedOrigin = (o) => Boolean(o) && (ALLOWED_ORIGINS.includes(o) || LOCAL_ORIGIN.test(o));

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Expose-Headers': 'Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(status, obj, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...(origin ? corsHeaders(origin) : {}) },
  });
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin');
    const url = new URL(request.url);

    if (url.pathname === '/' || url.pathname === '/health') {
      return json(200, { ok: true, service: 'monid-cors-proxy', upstream: UPSTREAM }, isAllowedOrigin(origin) ? origin : null);
    }

    // Browsers only: refuse anything from an origin that is not ours.
    if (!isAllowedOrigin(origin)) {
      return json(403, { code: 403, message: 'Origin not allowed' }, null);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    // No key check here: Monid answers missing/invalid keys itself (401), and its
    // response (status + body) is passed straight back to the browser.
    const auth = request.headers.get('Authorization');

    const path = url.pathname;
    let upstreamBody;

    if (request.method === 'POST' && (path === '/v1/run' || path === '/v1/inspect')) {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) return json(413, { code: 413, message: 'Body too large' }, origin);
      let body;
      try { body = JSON.parse(raw); } catch { return json(400, { code: 400, message: 'Body must be JSON' }, origin); }
      if (body?.provider !== 'sft' || typeof body?.endpoint !== 'string' || !body.endpoint.startsWith('/free/')) {
        return json(403, { code: 403, message: 'This proxy only forwards free endpoints (provider "sft", endpoint "/free/…")' }, origin);
      }
      upstreamBody = raw;  // forward exactly as sent
    } else if (request.method === 'GET' && /^\/v1\/runs\/[A-Za-z0-9_-]{8,64}$/.test(path)) {
      upstreamBody = undefined;
    } else if (request.method === 'GET' && path === '/v1/auth/whoami') {
      upstreamBody = undefined;
    } else {
      return json(404, { code: 404, message: 'Not proxied' }, origin);
    }

    let upstream;
    try {
      upstream = await fetch(UPSTREAM + path, {
        method: request.method,
        headers: { ...(auth ? { Authorization: auth } : {}), ...(upstreamBody ? { 'Content-Type': 'application/json' } : {}), Accept: 'application/json' },
        body: upstreamBody,
      });
    } catch (err) {
      return json(502, { code: 502, message: 'Could not reach Monid' }, origin);
    }

    const headers = new Headers(corsHeaders(origin));
    headers.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json');
    for (const h of ['Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset']) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
