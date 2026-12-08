// Result renderers. All API data goes through textContent / attributes, never innerHTML.

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

// ------------------------------------------------------------- formatting
export function compact(n) {
  if (n == null || n === '' || Number.isNaN(Number(n))) return null;
  n = Number(n);
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}
export function duration(sec) {
  if (sec == null || Number.isNaN(Number(sec))) return null;
  sec = Math.round(Number(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  const p = (x) => String(x).padStart(2, '0');
  return hh ? `${hh}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
}
export function clock(ms) {
  if (ms == null) return '';
  return duration(Number(ms) / 1000);
}
export function ago(v) {
  if (!v) return null;
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 0) return d.toLocaleDateString();
  const units = [[31536000, 'y'], [2592000, 'mo'], [604800, 'w'], [86400, 'd'], [3600, 'h'], [60, 'min']];
  for (const [sec, u] of units) if (s >= sec) return `${Math.floor(s / sec)}${u} ago`;
  return 'just now';
}
const safeHref = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

// Pull the list/object out of whatever wrapper Monid or the provider used.
export function unwrap(output) {
  if (Array.isArray(output)) return output;
  if (output && typeof output === 'object') {
    for (const k of ['items', 'results', 'data', 'videos', 'posts', 'comments']) {
      if (Array.isArray(output[k])) return output[k];
    }
    if (output.data && typeof output.data === 'object' && !Array.isArray(output.data)) return unwrap(output.data);
    if (output.output && typeof output.output === 'object') return unwrap(output.output);
  }
  return output;
}
const asList = (o) => { const u = unwrap(o); return Array.isArray(u) ? u : u && typeof u === 'object' ? [u] : []; };
const asObj = (o) => { const u = unwrap(o); return Array.isArray(u) ? u[0] || {} : u && typeof u === 'object' ? u : {}; };

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  up: 'M12 19V6M6 11l6-6 6 6',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  comment: 'M4 5h16v11H9l-5 4V5z',
  share: 'M4 12v7h16v-7M12 15V4M8 8l4-4 4 4',
  reply: 'M9 14L4 9l5-5M4 9h9a7 7 0 0 1 7 7v2',
  percent: 'M19 5L5 19M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
};
function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) svg.setAttribute(k, v);
  const path = document.createElementNS(SVG_NS, 'path'); path.setAttribute('d', ICONS[name] || ICONS.up); svg.append(path);
  return svg;
}
const stat = (ic, value, label) => (value == null || value === '' ? null
  : h('span', { class: 'stat', title: label }, icon(ic), h('span', { text: String(value) }), h('span', { class: 'sr', text: label })));

function thumb(src, alt, badge) {
  const ok = src && safeHref(src);
  return h('div', { class: 'thumb' + (ok ? '' : ' thumb--empty') },
    ok ? h('img', { src: ok, alt: alt || '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => { e.target.remove(); } }) : null,
    badge ? h('span', { class: 'thumb__badge', text: badge }) : null);
}
function linkOut(u, text = 'Open') {
  const href = safeHref(u);
  return href ? h('a', { class: 'link', href, target: '_blank', rel: 'noopener noreferrer', text: text + ' \u2197\uFE0E' }) : null;
}
const meta = (...parts) => h('div', { class: 'meta' }, parts.filter(Boolean).flatMap((p, i) => (i ? [h('span', { class: 'meta__dot', text: '\u00b7' }), p] : [p])));
const empty = (msg) => h('p', { class: 'muted', text: msg });

// Monid returns `author` as { handle, displayName } and `channel` as { id, name } (sometimes plain strings).
function who(x) {
  if (x == null || x === '') return null;
  if (typeof x === 'string') return x;
  if (typeof x === 'object') return x.displayName || x.name || x.handle || x.title || null;
  return String(x);
}
function handleOf(x) {
  if (!x) return null;
  if (typeof x === 'string') return x;
  if (typeof x === 'object') return x.handle || x.displayName || x.name || null;
  return String(x);
}

// -------------------------------------------------------------- renderers
function postCard(p) {
  const title = p.title || p.text || '(untitled)';
  return h('article', { class: 'item item--post' },
    thumb(p.thumbnailUrl, '', null),
    h('div', { class: 'item__body' },
      meta(p.subreddit ? 'r/' + String(p.subreddit).replace(/^r\//, '') : null, handleOf(p.author) ? 'u/' + String(handleOf(p.author)).replace(/^u\//, '') : null, ago(p.postedAt)),
      h('h3', { class: 'item__title', text: title }),
      p.title && p.text ? h('p', { class: 'item__text', text: String(p.text).slice(0, 280) + (String(p.text).length > 280 ? '\u2026' : '') }) : null,
      h('div', { class: 'stats' }, stat('up', compact(p.likes), 'Score'), stat('comment', compact(p.comments), 'Comments'), linkOut(p.url, 'Open on Reddit'))));
}

function videoCard(v) {
  // YouTube videos have a `title` (text = description); TikTok videos only have `text` (the caption).
  const t = v.title || v.text || v.description || '(no caption)';
  return h('article', { class: 'item item--video' },
    thumb(v.thumbnailUrl, '', duration(v.durationSeconds)),
    h('div', { class: 'item__body' },
      h('h3', { class: 'item__title', text: String(t).split('\n')[0].slice(0, 140) }),
      meta(who(v.channel) || who(v.author), ago(v.postedAt)),
      h('div', { class: 'stats' },
        stat('eye', compact(v.views), 'Views'), stat('heart', compact(v.likes), 'Likes'),
        stat('comment', compact(v.comments), 'Comments'), stat('share', compact(v.shares), 'Shares'),
        linkOut(v.url, 'Watch'))));
}

function single(o, kind) {
  const isPost = kind === 'post';
  const title = isPost ? o.title : (o.title || String(o.text || '').split('\n')[0]);
  const body = isPost ? o.text : (o.title ? o.text : String(o.text || '').split('\n').slice(1).join('\n'));
  return h('article', { class: 'hero-item' },
    thumb(o.thumbnailUrl, '', duration(o.durationSeconds)),
    h('div', { class: 'item__body' },
      meta(isPost ? 'r/' + String(o.subreddit || '').replace(/^r\//, '') : (who(o.channel) || who(o.author)), isPost && handleOf(o.author) ? 'u/' + handleOf(o.author) : null, ago(o.postedAt)),
      h('h3', { class: 'item__title item__title--lg', text: title || '(untitled)' }),
      Array.isArray(o.hashtags) && o.hashtags.length ? h('div', { class: 'chips chips--static' }, o.hashtags.slice(0, 12).map((t) => h('span', { class: 'chip chip--tag', text: '#' + String(t).replace(/^#/, '') }))) : null,
      body ? h('p', { class: 'item__text item__text--full', text: body }) : null,
      h('div', { class: 'stats' },
        stat(isPost ? 'up' : 'eye', compact(isPost ? o.likes : o.views), isPost ? 'Score' : 'Views'),
        !isPost ? stat('heart', compact(o.likes), 'Likes') : null,
        isPost && o.upvoteRatio != null ? stat('percent', Math.round(o.upvoteRatio * (o.upvoteRatio <= 1 ? 100 : 1)) + '%', 'Upvote ratio') : null,
        stat('comment', compact(o.comments), 'Comments'), stat('share', compact(o.shares), 'Shares'),
        linkOut(o.url, 'Open'))));
}

function profile(o) {
  const avatar = safeHref(o.avatarUrl);
  const cells = [
    ['Followers', compact(o.followers)], ['Following', compact(o.following)], ['Posts / videos', compact(o.posts)],
    ['Likes', compact(o.likes)], ['Post karma', compact(o.postKarma)], ['Comment karma', compact(o.commentKarma)],
  ].filter(([, v]) => v != null);
  return h('article', { class: 'profile' },
    h('div', { class: 'profile__head' },
      h('div', { class: 'avatar' }, avatar ? h('img', { src: avatar, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy', onerror: (e) => e.target.remove() }) : null),
      h('div', null,
        h('h3', { class: 'item__title item__title--lg', text: o.displayName || o.handle || '(unknown)' }),
        meta(o.handle ? '@' + String(o.handle).replace(/^@/, '') : null, o.verified ? 'verified \u2713' : null, o.private ? 'private' : null, o.joinedAt ? 'joined ' + new Date(o.joinedAt).toLocaleDateString() : null),
        linkOut(o.url, 'Open profile'))),
    o.bio ? h('p', { class: 'item__text item__text--full', text: o.bio }) : null,
    cells.length ? h('dl', { class: 'kv' }, cells.map(([k, v]) => h('div', null, h('dt', { text: k }), h('dd', { text: v })))) : null);
}

function commentList(list) {
  if (!list.length) return empty('No comments returned.');
  return h('div', { class: 'comments' }, list.map((c) => {
    const depth = Math.min(Number(c.depth) || 0, 6);
    return h('article', { class: 'comment', style: `--depth:${depth}` },
      h('div', { class: 'comment__head' }, h('strong', { text: who(c.author) || 'anonymous' }), h('span', { class: 'muted', text: ago(c.postedAt) || '' })),
      h('p', { class: 'comment__text', text: c.text || '' }),
      h('div', { class: 'stats' }, stat('up', compact(c.likes), 'Likes'), stat('reply', c.replies != null ? compact(c.replies) : null, 'Replies')));
  }));
}

function transcript(o, ctx) {
  const segs = Array.isArray(o.segments) ? o.segments : [];
  const text = o.text || segs.map((s) => s.text).join(' ');
  const showTs = h('input', { type: 'checkbox', id: 'ts-toggle' });
  const segBox = h('ol', { class: 'segments', hidden: true }, segs.map((s) => h('li', null, h('time', { text: clock(s.startMs) }), h('span', { text: s.text }))));
  showTs.addEventListener('change', () => { segBox.hidden = !showTs.checked; textBox.hidden = showTs.checked; });
  const textBox = h('p', { class: 'transcript', text: text || '(empty transcript)' });
  return h('article', { class: 'transcript-card' },
    meta(o.videoId ? 'video ' + o.videoId : null, o.language ? 'lang: ' + o.language : null, `${(text || '').split(/\s+/).filter(Boolean).length} words`, segs.length ? `${segs.length} segments` : null),
    h('div', { class: 'row' },
      segs.length ? h('label', { class: 'check' }, showTs, h('span', { text: 'Show timestamps' })) : null,
      h('button', { class: 'btn btn--sm', type: 'button', onclick: (e) => ctx?.copy?.(text, e.currentTarget, 'Copy text') }, 'Copy text')),
    textBox, segBox);
}

function generic(o) {
  return h('pre', { class: 'json json--inline' }, JSON.stringify(o, null, 2));
}

export function renderResult(kind, output, ctx) {
  const root = h('div', { class: 'rendered' });
  try {
    if (kind === 'posts') { const l = asList(output); root.append(l.length ? h('div', { class: 'list' }, l.map(postCard)) : empty('No posts returned.')); }
    else if (kind === 'videos') { const l = asList(output); root.append(l.length ? h('div', { class: 'list list--grid' }, l.map(videoCard)) : empty('No videos returned.')); }
    else if (kind === 'post' || kind === 'video') root.append(single(asObj(output), kind));
    else if (kind === 'profile') root.append(profile(asObj(output)));
    else if (kind === 'comments') root.append(commentList(asList(output)));
    else if (kind === 'transcript') root.append(transcript(asObj(output), ctx));
    else root.append(generic(output));
  } catch (err) {
    root.append(h('p', { class: 'muted', text: 'Could not render this shape (' + err.message + '). See the raw JSON tab.' }));
  }
  return root;
}
