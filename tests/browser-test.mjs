// Headless-Chrome test of the whole UI against tests/mock-monid.mjs.
// Usage: (from repo root) python3 -m http.server 8765 &  then  cd tests && npm i && node browser-test.mjs
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { start, requests } from './mock-monid.mjs';

const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS || '/workspace/yt-app-shots';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
fs.mkdirSync(SHOTS, { recursive: true });

const mock = await start(0);
const MOCK = 'http://localhost:' + mock.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
const results = []; const ok = (name) => { results.push(name); console.log('  ✓', name); };
const errors = [];

async function newPage(w = 1440, h = 1000, scheme = 'light') {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|CORS|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  return page;
}
const shot = (page, name, opts = {}) => page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts });
const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const setLS = (page, kv) => page.evaluate((kv) => { for (const [k, v] of Object.entries(kv)) v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }, kv);
async function pick(page, id) { const plat = id.split('/')[0]; if (!(await page.$(`[data-endpoint="${id}"]`))) await page.click(`[data-platform="${plat}"]`); await page.click(`[data-endpoint="${id}"]`); await page.waitForSelector(`[data-endpoint="${id}"].is-selected`); }
async function setVal(page, sel, v) { await page.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v); }
async function run(page) {
  await page.click('#runBtn');
  await page.waitForFunction(() => !document.querySelector('#runBtn').disabled && document.querySelector('#runBtn').textContent === 'Run', { timeout: 15000 });
}
async function fillRequired(page) {
  const names = await page.$$eval('#fields input[type=text], #fields input:not([type])', (els) => els.map((e) => [e.id, e.closest('.field').querySelector('.req') != null]));
  for (const [id, req] of names) if (req) { await page.$eval('#' + id, (e) => { e.value = ''; }); await page.type('#' + id, ['f-video', 'f-post'].includes(id) ? 'https://example.com/x' : id === 'f-subreddit' ? 'programming' : 'sample'); }
}

try {
  // ------------------------------------------------------------ 1. render + forms
  console.log('1. layout and forms');
  let page = await newPage();
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await setLS(page, { 'socialapi.key': null, 'socialapi.proxy': null, 'socialapi.usage.v1': null, 'socialapi.schemas.v1': null });
  await page.reload({ waitUntil: 'networkidle0' });
  assert.match(await text(page, 'h1'), /Try every free endpoint/); ok('title renders');
  assert.equal((await page.$$('#platformSeg [data-platform]')).length, 3); ok('3 platform tabs');
  assert.equal(await page.$eval('#setupNote', (e) => e.hidden), false); ok('"add your key" note shows when no key');
  await shot(page, '01-home-light-desktop');

  const expected = { 'reddit/search': ['query', 'limit'], 'reddit/subreddit-posts': ['subreddit', 'sort', 'limit'], 'reddit/post': ['post'], 'reddit/comments': ['post', 'limit'], 'reddit/user': ['handle'],
    'tiktok/search': ['query', 'limit'], 'tiktok/profile': ['handle'], 'tiktok/videos': ['handle', 'limit'], 'tiktok/video': ['video'], 'tiktok/comments': ['video', 'limit'], 'tiktok/transcript': ['video'],
    'youtube/search': ['query', 'limit'], 'youtube/video': ['video'], 'youtube/transcript': ['video', 'language'], 'youtube/comments': ['video', 'limit'], 'youtube/channel': ['channel'], 'youtube/channel-videos': ['channel', 'limit'] };
  for (const platform of ['reddit', 'tiktok', 'youtube']) {
    await page.click(`[data-platform="${platform}"]`);
    await page.waitForSelector(`[data-platform="${platform}"][aria-selected="true"]`);
    for (const e of await page.$$eval('#endpointChips [data-endpoint]', (els) => els.map((x) => x.dataset.endpoint))) {
      await pick(page, e);
      const names = await page.$$eval('#fields [name]', (els) => els.map((x) => x.name));
      assert.deepEqual(names, expected[e], e + ' fields');
      assert.match(await text(page, '#endpointPath'), new RegExp('/free/' + e));
      assert.match(await text(page, '#curlBox'), new RegExp(`"endpoint":"/free/${e}"`));
      assert.match(await text(page, '#curlBox'), /Bearer \$MONID_API_KEY/);
      assert.equal(JSON.parse(await page.$eval('#inputJson', (x) => x.value)) instanceof Object, true);
    }
  }
  ok('all 17 endpoints build the right form + curl'); await pick(page, 'youtube/search');
  await shot(page, '02-youtube-form-light-desktop');

  // typing updates curl + JSON, example chips, deep link
  await pick(page, 'reddit/search');
  await setVal(page, '#f-query', "it's a test");
  assert.match(await text(page, '#curlBox'), /it'\\''s a test/); ok("curl shell-quotes values (it's)");
  assert.equal(JSON.parse(await page.$eval('#inputJson', (x) => x.value)).query, "it's a test"); ok('Input JSON mirrors the form');
  await page.click('.chip--ex'); assert.equal(await page.$eval('#f-query', (e) => e.value), 'deno vs bun'); ok('example chip fills the form');
  assert.equal(new URL(page.url()).hash, '#reddit/search'); ok('hash deep link updates');
  await page.close();

  page = await newPage(); await page.goto(BASE + '#tiktok/transcript', { waitUntil: 'networkidle0' });
  assert.match(await text(page, '#endpointPath'), /tiktok\/transcript/); ok('opening #tiktok/transcript selects that endpoint'); await page.close();

  // ----------------------------------------------------------------- 2. CORS reality
  console.log('2. direct call (no proxy) → CORS');
  page = await newPage(); await page.goto(BASE, { waitUntil: 'networkidle0' });
  await setLS(page, { 'socialapi.key': 'monid_live_whatever', 'socialapi.proxy': 'direct' }); await page.reload({ waitUntil: 'networkidle0' });
  await pick(page, 'reddit/user'); await setVal(page, '#f-handle', 'spez'); await run(page);
  assert.equal(await page.$eval('#error', (e) => e.hidden), false);
  assert.match(await text(page, '#error'), /blocked the request \(CORS\)/); assert.match(await text(page, '#error'), /Proxy URL/);
  ok('direct browser call to api.monid.ai fails and the UI explains the proxy'); await shot(page, '03-cors-error-light-desktop');
  await page.close();

  // ------------------------------------------------------- 3. all endpoints via mock
  console.log('3. every endpoint against the mock API (via Proxy URL)');
  page = await newPage(); await page.goto(BASE, { waitUntil: 'networkidle0' });
  const store = { 'socialapi.key': 'monid_live_testkey', 'socialapi.proxy': MOCK, 'socialapi.usage.v1': null, 'socialapi.schemas.v1': null };
  await setLS(page, store); await page.reload({ waitUntil: 'networkidle0' });
  assert.equal(await page.$eval('#setupNote', (e) => e.hidden), true); ok('setup note hides once a key is saved');
  const sel = { posts: '.item--post', videos: '.item--video', post: '.hero-item', video: '.hero-item', profile: '.profile', comments: '.comment', transcript: '.transcript-card' };
  const kinds = { 'reddit/search': 'posts', 'reddit/subreddit-posts': 'posts', 'reddit/post': 'post', 'reddit/comments': 'comments', 'reddit/user': 'profile', 'tiktok/search': 'videos', 'tiktok/profile': 'profile', 'tiktok/videos': 'videos', 'tiktok/video': 'video', 'tiktok/comments': 'comments', 'tiktok/transcript': 'transcript', 'youtube/search': 'videos', 'youtube/video': 'video', 'youtube/transcript': 'transcript', 'youtube/comments': 'comments', 'youtube/channel': 'profile', 'youtube/channel-videos': 'videos' };
  const before = requests.length; let n = 0;
  for (const [e, kind] of Object.entries(kinds)) {
    await page.click(`[data-platform="${e.split('/')[0]}"]`); await pick(page, e); await fillRequired(page); await run(page);
    assert.equal(await page.$eval('#error', (x) => x.hidden), true, e + ' should not error: ' + await text(page, '#error'));
    assert.ok((await page.$$('#resultRendered ' + sel[kind])).length >= 1, e + ' renders ' + kind);
    const raw = await text(page, '#resultJson'); assert.ok(JSON.parse(raw).status === 'COMPLETED', e + ' raw JSON');
    n++;
    if (['reddit/search', 'tiktok/search', 'youtube/search', 'reddit/comments', 'tiktok/transcript', 'youtube/transcript', 'youtube/channel', 'reddit/user', 'reddit/post', 'youtube/video'].includes(e)) await shot(page, '10-' + e.replace('/', '-') + '-light-desktop');
  }
  ok(`${n}/17 endpoints run and render`);
  const posts = requests.slice(before).filter((r) => r.url === '/v1/run');
  assert.ok(posts.every((r) => r.body.provider === 'sft' && r.body.endpoint.startsWith('/free/') && r.auth === 'Bearer monid_live_testkey'));
  assert.equal(posts.length, 17); ok('requests: POST /v1/run, provider sft, /free/*, Bearer key');

  // renderer details
  await page.click('[data-platform="youtube"]'); await pick(page, 'youtube/transcript'); await fillRequired(page); await run(page);
  assert.match(await text(page, '#resultRendered'), /We are no strangers to love/); ok('async 202 run is polled to completion (transcript)');
  await page.click('#ts-toggle');
  assert.match(await text(page, '.segments'), /1:02:05/); ok('transcript timestamps incl. >1h format');
  await page.click('#viewSeg [data-view="json"]'); assert.equal(await page.$eval('#resultJson', (e) => e.hidden), false); assert.equal(await page.$eval('#resultRendered', (e) => e.hidden), true); ok('raw JSON toggle');
  await shot(page, '04-raw-json-light-desktop'); await page.click('#viewSeg [data-view="rendered"]');
  await pick(page, 'youtube/search'); await setVal(page, '#f-query', 'claude'); await run(page);
  const card = await text(page, '.item--video'); assert.match(card, /358\.3K/); assert.match(card, /6:45|0:45/); ok('video card shows compact stats + duration');
  await setVal(page, '#f-query', ''); 

  // counter
  const day = await text(page, '#usageDayText'); assert.match(day, /^\d+ \/ 200$/); assert.ok(Number(day.split(' ')[0]) >= 18); ok('local counter incremented (' + day + ')');
  assert.match(await text(page, '#usagePillText'), /\/ 200 today/); ok('header pill shows usage');

  // copy buttons (clipboard may be denied in headless: just verify the button flips)
  await page.click('#copyCurl'); await page.waitForFunction(() => /Copied/.test(document.querySelector('#copyCurl').textContent), { timeout: 3000 }); assert.match(await text(page, '#copyCurl'), /Copied/); ok('copy curl button gives feedback');

  // ------------------------------------------------------------------ 4. errors
  console.log('4. error handling');
  await pick(page, 'youtube/search'); await setVal(page, '#f-query', ''); await run(page);
  assert.match(await text(page, '#error'), /Missing required field/); ok('required-field validation');
  await page.click('[data-platform="reddit"]'); await pick(page, 'reddit/user'); await setVal(page, '#f-handle', 'ghost'); await run(page);
  assert.match(await text(page, '#error'), /Nothing found \(404\)/); assert.match(await text(page, '#error'), /Account does not exist/); ok('provider 404 shown clearly');
  const c1 = await text(page, '#usageDayText');
  await pick(page, 'reddit/search'); await setVal(page, '#f-query', ''); await setVal(page, '#f-query', 'nothing'); await run(page);
  assert.match(await text(page, '#runMeta'), /not counted/); assert.equal(await text(page, '#usageDayText'), c1); ok('empty result is not counted');
  await pick(page, 'reddit/subreddit-posts'); await setVal(page, '#f-subreddit', 'limited'); await run(page);
  assert.match(await text(page, '#error'), /Rate limited \(429\)/); assert.match(await text(page, '#error'), /120s/); ok('429 shows Retry-After');
  await pick(page, 'reddit/search'); await setVal(page, '#f-query', 'badfield'); await run(page);
  assert.match(await text(page, '#error'), /unknown field/); ok('400 validation message passed through');
  await shot(page, '05-error-400-light-desktop');
  await setLS(page, { 'socialapi.key': 'monid_live_wrong' }); await page.reload({ waitUntil: 'networkidle0' });
  await pick(page, 'reddit/user'); await setVal(page, '#f-handle', 'x'); await run(page);
  assert.match(await text(page, '#error'), /API key not accepted \(401\)/); ok('401 bad key message');
  await setLS(page, { 'socialapi.key': null }); await page.reload({ waitUntil: 'networkidle0' });
  await pick(page, 'reddit/user'); await setVal(page, '#f-handle', 'x'); await run(page);
  assert.match(await text(page, '#error'), /No API key yet/); ok('no key message');
  await page.close();

  // ------------------------------------------------- 5. settings, schema sync, raw JSON
  console.log('5. settings, live schema, hand-edited JSON');
  page = await newPage(); await page.goto(BASE, { waitUntil: 'networkidle0' });
  await setLS(page, { ...store, 'socialapi.key': null, 'socialapi.proxy': null }); await page.reload({ waitUntil: 'networkidle0' });
  await page.click('#settingsBtn'); await page.waitForSelector('#settings[open]');
  assert.equal(await page.$eval('#proxyInput', (e) => e.value), 'https://monid-proxy.dannyguerrero2.workers.dev'); ok('Settings shows the deployed default proxy');
  await shot(page, '06-settings-light-desktop');
  await page.type('#keyInput', 'monid_live_testkey'); await page.$eval('#proxyInput', (e) => (e.value = '')); await page.type('#proxyInput', MOCK);
  await page.click('#testKey'); await page.waitForFunction(() => /Key works/.test(document.querySelector('#settingsStatus').textContent));
  ok('Test key → whoami through the proxy URL');
  await page.click('#saveSettings'); await page.waitForFunction(() => !document.querySelector('#settings').open);
  assert.equal(await page.evaluate(() => localStorage.getItem('socialapi.key')), 'monid_live_testkey'); ok('key saved in localStorage');
  // key must never be in the DOM text, URL, or curl
  const html = await page.content(); assert.ok(!html.includes('monid_live_testkey'), 'key leaked into DOM'); assert.ok(!page.url().includes('monid_live')); ok('key is not in the page DOM or URL');
  await pick(page, 'reddit/search'); await page.click('#advanced summary'); await page.click('#syncSchema');
  await page.waitForFunction(() => /Using live schema/.test(document.querySelector('#schemaState').textContent));
  assert.deepEqual(await page.$$eval('#fields [name]', (e) => e.map((x) => x.name)), ['q', 'limit', 'order']); ok('Sync live schema rebuilds the form from /v1/inspect');
  await setVal(page, '#f-q', 'hello'); await run(page);
  assert.equal(requests.at(-1).body.input.q, 'hello'); assert.ok(!('query' in requests.at(-1).body.input)); ok('run uses live-schema field names');
  await page.$eval('#inputJson', (e) => { e.value = '{"q":"custom","extra":1}'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.match(await text(page, '#curlBox'), /"extra":1/); await run(page); assert.equal(requests.at(-1).body.input.extra, 1); ok('hand-edited Input JSON is sent as-is');
  await page.$eval('#inputJson', (e) => { e.value = '{oops'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await run(page);
  assert.match(await text(page, '#error'), /not valid/); ok('invalid Input JSON → clear error');
  await page.close();

  // ------------------------------------------------------- 6. dark + mobile screenshots
  console.log('6. dark mode and mobile');
  page = await newPage(1440, 1000, 'dark'); await page.goto(BASE, { waitUntil: 'networkidle0' });
  await setLS(page, store); await page.reload({ waitUntil: 'networkidle0' });
  await page.click('[data-platform="youtube"]'); await pick(page, 'youtube/search'); await page.click('.chip--ex'); await run(page);
  await shot(page, '07-youtube-search-dark-desktop'); await shot(page, '07b-youtube-search-dark-desktop-full', { fullPage: true });
  await page.click('#themeBtn'); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light'); ok('theme toggle flips dark → light'); await page.close();

  page = await newPage(390, 844, 'light'); await page.goto(BASE, { waitUntil: 'networkidle0' });
  await setLS(page, store); await page.reload({ waitUntil: 'networkidle0' });
  await shot(page, '08-home-light-mobile'); 
  await page.click('[data-platform="reddit"]'); await pick(page, 'reddit/search'); await page.click('.chip--ex'); await run(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(overflow <= 1, 'horizontal overflow ' + overflow + 'px'); ok('no horizontal overflow on a 390px phone');
  await shot(page, '09-reddit-results-light-mobile', { fullPage: true });
  await pick(page, 'reddit/comments'); await fillRequired(page); await run(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 1); await shot(page, '09b-reddit-comments-light-mobile', { fullPage: true });
  await page.click('#settingsBtn'); await page.waitForSelector('#settings[open]'); await shot(page, '09c-settings-light-mobile'); await page.close();

  // relative asset paths (works under /yt/)
  const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!/(href|src)="\//.test(idx), 'absolute asset path in index.html');
  for (const f of ['../assets/js/app.js', '../assets/js/api.js', '../assets/js/render.js', '../assets/css/style.css']) assert.ok(!/(url\(|from |import\(|src=|href=)['"]?\/(?!\/)/.test(fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/https?:\/\/\S+/g, '')), 'absolute path in ' + f);
  ok('all asset paths are relative');

  assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | ')); ok('no JS errors / console errors in any page');
  console.log(`\nALL PASSED (${results.length} checks)`);
} catch (err) {
  console.error('\nFAILED:', err.message, '\n', err.stack?.split('\n').slice(0, 4).join('\n'));
  process.exitCode = 1;
} finally { await browser.close(); mock.close(); }
