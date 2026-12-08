import { PLATFORMS, ENDPOINTS, byId, forPlatform, fieldsFromInspect, DAILY_LIMIT, HOURLY_LIMIT } from './endpoints.js';
import * as api from './api.js';
import { h, renderResult } from './render.js';

const $ = (s, r = document) => r.querySelector(s);
const state = {
  platform: 'reddit',
  endpointId: 'reddit/search',
  values: {},          // endpointId -> {field: value}
  customJson: null,    // string when the user hand-edited the JSON box
  view: 'rendered',
  lastRaw: null,
  abort: null,
};

// ------------------------------------------------------------------- helpers
function fieldsOf(ep) { return api.getSchemas()[ep.id] || ep.fields; }
const isLive = (ep) => Boolean(api.getSchemas()[ep.id]);

async function copyText(text, btn, label = 'Copy') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ } ta.remove();
  }
  if (btn) { btn.textContent = 'Copied \u2713'; setTimeout(() => { btn.textContent = label; }, 1400); }
}

function collectInput(ep) {
  const vals = state.values[ep.id] || {};
  const out = {};
  for (const f of fieldsOf(ep)) {
    let v = vals[f.name];
    if (v === undefined || v === '' || v === null) continue;
    if (f.type === 'number') { v = Number(v); if (Number.isNaN(v)) continue; }
    if (f.type === 'json') { try { v = JSON.parse(v); } catch { continue; } }
    if (f.type === 'text') v = String(v).trim();
    out[f.name] = v;
  }
  return out;
}
function currentInput(ep) {
  if (state.customJson != null) {
    try { const o = JSON.parse(state.customJson || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) return { input: o }; return { error: 'Input JSON must be an object.' }; }
    catch (e) { return { error: 'Input JSON is not valid: ' + e.message }; }
  }
  return { input: collectInput(ep) };
}

// ------------------------------------------------------------------ platform
function renderPlatforms() {
  const seg = $('#platformSeg');
  seg.style.setProperty('--seg-n', PLATFORMS.length);
  seg.style.setProperty('--seg-i', PLATFORMS.findIndex((p) => p.id === state.platform));
  seg.replaceChildren(h('span', { class: 'seg__indicator' }), ...PLATFORMS.map((p) => h('button', {
    class: 'seg__item', type: 'button', role: 'tab', 'aria-selected': String(p.id === state.platform), 'data-platform': p.id,
    onclick: () => selectEndpoint(forPlatform(p.id)[0].id),
  }, p.label)));
}
function renderChips() {
  $('#endpointChips').replaceChildren(...forPlatform(state.platform).map((e) => h('button', {
    class: 'chip' + (e.id === state.endpointId ? ' is-selected' : ''), type: 'button', role: 'tab',
    'aria-selected': String(e.id === state.endpointId), 'data-endpoint': e.id, onclick: () => selectEndpoint(e.id),
  }, e.label)));
}

function selectEndpoint(id, { fromHash = false } = {}) {
  const ep = byId(id) || ENDPOINTS[0];
  state.endpointId = ep.id; state.platform = ep.platform; state.customJson = null;
  if (!fromHash) history.replaceState(null, '', '#' + ep.id);
  renderPlatforms(); renderChips(); renderForm(); refreshCurl();
  clearResult();
}

// ---------------------------------------------------------------------- form
function renderForm() {
  const ep = byId(state.endpointId);
  $('#endpointPath').textContent = 'POST /v1/run \u2192 ' + ep.path;
  $('#endpointDesc').textContent = ep.desc;
  const vals = (state.values[ep.id] ||= {});
  const wrap = $('#fields');
  wrap.replaceChildren(...fieldsOf(ep).map((f) => {
    const id = 'f-' + f.name;
    let control;
    if (f.type === 'select') {
      control = h('select', { class: 'select', id, name: f.name }, h('option', { value: '', text: '\u2014 default \u2014' }), f.options.map((o) => h('option', { value: o, text: o })));
    } else if (f.type === 'checkbox') {
      control = h('input', { type: 'checkbox', id, name: f.name });
    } else if (f.type === 'json') {
      control = h('textarea', { class: 'input input--code', id, name: f.name, rows: 2, placeholder: '[ ] or { }' });
    } else {
      control = h('input', { class: 'input', id, name: f.name, type: f.type === 'number' ? 'number' : 'text', placeholder: f.placeholder || '', min: f.min, max: f.max, spellcheck: 'false', autocapitalize: 'off' });
    }
    if (f.type === 'checkbox') control.checked = Boolean(vals[f.name]); else if (vals[f.name] != null) control.value = vals[f.name];
    else if (f.default !== undefined && f.type !== 'checkbox') control.value = f.default;
    const onInput = () => { vals[f.name] = f.type === 'checkbox' ? control.checked : control.value; state.customJson = null; syncJsonBox(); refreshCurl(); };
    control.addEventListener('input', onInput); control.addEventListener('change', onInput);
    return h('div', { class: 'field' },
      h('label', { class: 'field__label', for: id }, f.label, f.required ? h('span', { class: 'req', title: 'Required', text: '*' }) : h('span', { class: 'muted', text: 'optional' })),
      control, f.hint ? h('p', { class: 'field__hint', text: f.hint }) : null);
  }));
  // examples
  $('#examples').replaceChildren(...(ep.examples.length ? [h('span', { class: 'label', text: 'Try:' })] : []), ...ep.examples.map((ex) => h('button', {
    class: 'chip chip--ex', type: 'button', onclick: () => { state.values[ep.id] = { ...ex }; state.customJson = null; renderForm(); refreshCurl(); },
  }, Object.values(ex)[0])));
  $('#syncSchema').textContent = isLive(ep) ? 'Re-sync live schema' : 'Sync live schema';
  $('#schemaState').textContent = isLive(ep) ? 'Using live schema from Monid' : 'Field names inferred \u00b7 not verified';
  syncJsonBox();
}
function syncJsonBox() {
  const ep = byId(state.endpointId);
  const box = $('#inputJson');
  if (state.customJson == null) box.value = JSON.stringify(collectInput(ep), null, 2);
  $('#customFlag').textContent = state.customJson != null ? '\u00b7 edited by hand' : '';
}

// ---------------------------------------------------------------------- curl
function refreshCurl() {
  const ep = byId(state.endpointId);
  const r = currentInput(ep);
  $('#curlBox').textContent = r.error ? '# ' + r.error : api.curlFor(ep.path, r.input);
}

// --------------------------------------------------------------------- usage
function refreshUsage() {
  const u = api.usage();
  $('#usagePillText').textContent = `${u.day} / ${u.dayLimit} today`;
  $('#usageDayText').textContent = `${u.day} / ${u.dayLimit}`;
  $('#usageHourText').textContent = `${u.hour} / ${u.hourLimit}`;
  const pct = (n, l) => Math.min(100, Math.round((n / l) * 100)) + '%';
  $('#usageDayBar').style.width = pct(u.day, u.dayLimit);
  $('#usageHourBar').style.width = pct(u.hour, u.hourLimit);
  $('#usageDayBar').dataset.level = u.day >= u.dayLimit ? 'full' : u.day >= u.dayLimit * 0.8 ? 'high' : 'ok';
  $('#usageHourBar').dataset.level = u.hour >= u.hourLimit ? 'full' : u.hour >= u.hourLimit * 0.8 ? 'high' : 'ok';
  const ms = u.resetsAt - Date.now();
  const hh = Math.floor(ms / 3600000), mm = Math.floor((ms % 3600000) / 60000);
  $('#usageHint').textContent = `Resets at 00:00 UTC (in ${hh}h ${mm}m). Local estimate: counts runs made from this browser that returned data.`;
}

// ------------------------------------------------------------------- results
function clearResult() {
  $('#resultRendered').replaceChildren(); $('#resultJson').textContent = ''; state.lastRaw = null;
  $('#error').hidden = true; $('#status').textContent = ''; $('#runMeta').textContent = '';
  $('#copyJson').hidden = true; $('#empty').hidden = false;
}
function showError(err) {
  $('#empty').hidden = true; $('#status').textContent = '';
  const box = $('#error');
  box.replaceChildren(h('strong', { text: err.title || 'Something went wrong' }), err.detail ? h('p', { text: err.detail }) : null);
  box.hidden = false;
  $('#resultRendered').replaceChildren();
  if (err.raw) { state.lastRaw = err.raw; $('#resultJson').textContent = JSON.stringify(err.raw, null, 2); $('#copyJson').hidden = false; }
}
function setView(v) {
  state.view = v;
  for (const b of document.querySelectorAll('#viewSeg [data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === v));
  $('#viewSeg').style.setProperty('--seg-i', v === 'json' ? 1 : 0);
  $('#resultRendered').hidden = v !== 'rendered'; $('#resultJson').hidden = v !== 'json';
}

async function onRun(ev) {
  ev?.preventDefault();
  const ep = byId(state.endpointId);
  const r = currentInput(ep);
  $('#error').hidden = true;
  if (r.error) return showError({ title: 'Fix the input first', detail: r.error });
  const missing = state.customJson == null ? fieldsOf(ep).filter((f) => f.required && !(f.name in r.input)) : [];
  if (missing.length) {
    document.getElementById('f-' + missing[0].name)?.focus();
    return showError({ title: 'Missing required field', detail: missing.map((f) => f.label).join(', ') + ' is required.' });
  }
  const u = api.usage();
  if (u.day >= u.dayLimit) $('#status').textContent = 'Local counter says you reached 200 today. Trying anyway\u2026';
  state.abort = new AbortController();
  $('#runBtn').disabled = true; $('#runBtn').textContent = 'Running\u2026'; $('#cancelBtn').hidden = false;
  $('#empty').hidden = true; $('#status').textContent = 'Calling Monid\u2026';
  $('#resultRendered').replaceChildren();
  try {
    const out = await api.runEndpoint(ep.path, r.input, { signal: state.abort.signal, onStatus: (s) => { $('#status').textContent = s; } });
    $('#status').textContent = '';
    state.lastRaw = out.raw;
    $('#resultJson').textContent = typeof out.raw === 'string' ? out.raw : JSON.stringify(out.raw, null, 2);
    $('#resultRendered').replaceChildren(renderResult(ep.kind, out.output, { copy: copyText }));
    $('#copyJson').hidden = false;
    if (out.counted) api.countCall();
    const price = out.run?.price?.amount?.value;
    $('#runMeta').textContent = [`${out.ms} ms`, price != null ? `$${price}` : null, out.counted ? '1 call counted' : 'empty \u00b7 not counted'].filter(Boolean).join(' \u00b7 ');
  } catch (err) {
    if (err.code === 'ABORT') { $('#status').textContent = 'Cancelled.'; }
    else showError(err instanceof api.ApiError ? err : { title: 'Unexpected error', detail: String(err?.message || err) });
  } finally {
    $('#runBtn').disabled = false; $('#runBtn').textContent = 'Run'; $('#cancelBtn').hidden = true; state.abort = null;
    refreshUsage(); updateSetupNote();
    if (matchMedia('(max-width: 899px)').matches) $('.panel--results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ------------------------------------------------------------------ settings
function updateSetupNote() { $('#setupNote').hidden = Boolean(api.getKey()); }
function openSettings() {
  $('#keyInput').value = api.getKey(); $('#proxyInput').value = api.getProxy() || api.DEFAULT_PROXY;
  $('#keyInput').type = 'password'; $('#toggleKey').textContent = 'Show'; $('#settingsStatus').textContent = '';
  $('#settings').showModal();
}
function saveSettings() {
  const proxy = $('#proxyInput').value.trim();
  if (proxy && proxy !== 'direct' && !/^https?:\/\//i.test(proxy)) { $('#settingsStatus').textContent = 'Proxy URL must start with https:// (or http://localhost), or be "direct".'; return false; }
  api.setKey($('#keyInput').value); api.setProxy(proxy);
  updateSetupNote(); refreshUsage();
  return true;
}
async function withStatus(msg, fn) {
  const s = $('#settingsStatus'); s.textContent = msg;
  try { s.textContent = await fn(); } catch (e) { s.textContent = (e.title || 'Error') + (e.detail ? ': ' + e.detail : ''); }
}

async function syncOne(ep) {
  const info = await api.inspectEndpoint(ep.path);
  const fields = fieldsFromInspect(info.input);
  if (!fields) throw new api.ApiError('No input schema returned', 'Monid did not describe this endpoint\u2019s inputs. Use the Input JSON box instead.');
  api.saveSchema(ep.id, fields);
  return fields;
}

function initEvents() {
  $('#form').addEventListener('submit', onRun);
  $('#cancelBtn').addEventListener('click', () => state.abort?.abort());
  $('#copyCurl').addEventListener('click', (e) => copyText($('#curlBox').textContent, e.currentTarget, 'Copy curl'));
  $('#copyJson').addEventListener('click', (e) => copyText($('#resultJson').textContent, e.currentTarget, 'Copy JSON'));
  $('#viewSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  $('#inputJson').addEventListener('input', (e) => { state.customJson = e.target.value; $('#customFlag').textContent = '\u00b7 edited by hand'; refreshCurl(); });
  $('#resetJson').addEventListener('click', () => { state.customJson = null; syncJsonBox(); refreshCurl(); });
  $('#syncSchema').addEventListener('click', async (e) => {
    const ep = byId(state.endpointId); const btn = e.currentTarget; btn.disabled = true; $('#schemaState').textContent = 'Fetching\u2026';
    try { await syncOne(ep); state.customJson = null; renderForm(); refreshCurl(); }
    catch (err) { $('#schemaState').textContent = (err.title || 'Error') + (err.detail ? ' \u2013 ' + err.detail : ''); }
    finally { btn.disabled = false; }
  });
  $('#settingsBtn').addEventListener('click', openSettings);
  $('#usagePill').addEventListener('click', openSettings);
  document.querySelectorAll('[data-open-settings]').forEach((b) => b.addEventListener('click', openSettings));
  $('#toggleKey').addEventListener('click', () => { const i = $('#keyInput'); i.type = i.type === 'password' ? 'text' : 'password'; $('#toggleKey').textContent = i.type === 'password' ? 'Show' : 'Hide'; });
  $('#settingsForm').addEventListener('submit', (e) => {
    const submitter = e.submitter;
    if (submitter?.value === 'save') { if (!saveSettings()) e.preventDefault(); }
  });
  $('#clearKey').addEventListener('click', () => { api.setKey(''); $('#keyInput').value = ''; updateSetupNote(); $('#settingsStatus').textContent = 'Key removed from this browser.'; });
  $('#testKey').addEventListener('click', () => { if (!saveSettings()) return; withStatus('Checking key\u2026', async () => { const w = await api.whoami(); return 'Key works' + (w?.email ? ' (' + w.email + ')' : '') + '.'; }); });
  $('#resetUsage').addEventListener('click', () => { api.resetUsage(); refreshUsage(); $('#settingsStatus').textContent = 'Local counter reset.'; });
  $('#syncAll').addEventListener('click', () => { if (!saveSettings()) return; withStatus('Syncing\u2026', async () => {
    let ok = 0; for (const ep of ENDPOINTS) { try { await syncOne(ep); ok++; } catch (e) { if (e.status === 401 || e.code === 'NOKEY' || e.code === 'NETWORK') throw e; } }
    renderForm(); refreshCurl(); return `Synced ${ok} of ${ENDPOINTS.length} schemas.`; }); });
  $('#themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = next; api.store.set(api.LS.theme, next);
  });
  window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (byId(id) && id !== state.endpointId) selectEndpoint(id, { fromHash: true }); });
  setInterval(refreshUsage, 30_000);
}

// ---------------------------------------------------------------------- init
initEvents();
const startId = location.hash.slice(1);
selectEndpoint(byId(startId) ? startId : state.endpointId, { fromHash: true });
refreshUsage(); updateSetupNote(); setView('rendered');
window.__app = { state, selectEndpoint, onRun }; // handy for debugging in devtools
