// Offline test for worker.js: mocks fetch() and checks CORS + allow-list behaviour.
import worker from './worker.js';
import assert from 'node:assert/strict';

const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url, init });
  return new Response(JSON.stringify({ status: 'COMPLETED', output: [] }), { status: 200, headers: { 'Content-Type': 'application/json', 'Retry-After': '3' } });
};
const req = (path, { method = 'GET', origin = 'https://dannyg.dev', headers = {}, body } = {}) =>
  new Request('https://proxy.example' + path, { method, headers: { ...(origin ? { Origin: origin } : {}), ...headers }, body });
const auth = { Authorization: 'Bearer monid_live_test', 'Content-Type': 'application/json' };

let r = await worker.fetch(req('/v1/run', { method: 'OPTIONS' }));
assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), 'https://dannyg.dev');
r = await worker.fetch(req('/v1/run', { method: 'OPTIONS', origin: 'http://localhost:8000' }));
assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:8000');
r = await worker.fetch(req('/v1/run', { method: 'OPTIONS', origin: 'https://evil.example' }));
assert.equal(r.status, 403); assert.equal(r.headers.get('access-control-allow-origin'), null);
r = await worker.fetch(req('/v1/run', { method: 'OPTIONS', origin: 'http://localhost.evil.com' }));
assert.equal(r.status, 403);

r = await worker.fetch(req('/v1/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'sft', endpoint: '/free/reddit/user', input: {} }) }));
assert.equal(r.status, 200, 'no key: forwarded to Monid, which decides');
assert.equal(calls.at(-1).init.headers.Authorization, undefined, 'no Authorization header is invented');

const run = (body) => worker.fetch(req('/v1/run', { method: 'POST', headers: auth, body: JSON.stringify(body) }));
r = await run({ provider: 'sft', endpoint: '/free/reddit/user', input: { username: 'spez' } });
assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), 'https://dannyg.dev'); assert.equal(r.headers.get('retry-after'), '3');
assert.equal(calls.at(-1).url, 'https://api.monid.ai/v1/run'); assert.equal(calls.at(-1).init.headers.Authorization, 'Bearer monid_live_test');

const before = calls.length;
r = await run({ provider: 'exa', endpoint: '/search', input: {} }); assert.equal(r.status, 403);
r = await run({ provider: 'sft', endpoint: '/paid/thing', input: {} }); assert.equal(r.status, 403);
assert.equal(calls.length, before, 'paid calls must not reach upstream');

r = await worker.fetch(req('/v1/runs/01HXYZ1234567890ABCDEF', { headers: auth })); assert.equal(r.status, 200);
r = await worker.fetch(req('/v1/wallet/balance', { headers: auth })); assert.equal(r.status, 404);
r = await worker.fetch(req('/v1/auth/whoami', { headers: auth })); assert.equal(r.status, 200);
r = await worker.fetch(req('/health', { origin: null })); assert.equal(r.status, 200);
console.log('worker tests passed');
