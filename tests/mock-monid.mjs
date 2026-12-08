// Tiny local stand-in for api.monid.ai used by browser-test.mjs. Shapes follow Monid's public
// endpoint summaries. It sends CORS headers (the real API does not), so the app can be tested
// end-to-end with Settings → Proxy URL = the printed address
import http from 'node:http';

let BASE = 'http://localhost:0';
// thumbnails are served by this mock (the app only renders http(s) image URLs)
const img = (t, c) => `__BASE__/img?t=${encodeURIComponent(t)}&c=${encodeURIComponent(c)}`;
const now = Date.now();
const iso = (d) => new Date(now - d * 3600_000).toISOString();

const posts = Array.from({ length: 4 }, (_, i) => ({ id: 'p' + i, url: 'https://www.reddit.com/r/programming/comments/abc' + i, title: ['Show HN-style: I built a tiny API playground', 'Why does my build take 40 minutes?', 'Rust vs Go for CLI tools in 2026', 'What editor are you all using now?'][i], subreddit: 'programming', author: { handle: 'user' + i, displayName: null }, likes: 1200 - i * 300, comments: 88 + i * 20, postedAt: iso(5 + i * 9), thumbnailUrl: i % 2 ? null : img('r/programming', '#444'), text: i === 0 ? null : 'Body text of the post that goes on for a bit. '.repeat(8) }));
const videos = (kind) => Array.from({ length: 4 }, (_, i) => ({ id: 'v' + i, url: 'https://example.com/v' + i, title: kind === 'yt' ? ['Claude Code in 10 minutes', 'I tried every AI editor', 'Build an app in a day', 'Terminal setup tour'][i] : undefined, text: kind === 'tt' ? ['claude code tips #ai #coding', 'one weird trick for devs', 'day in the life', 'setup tour'][i] : undefined, channel: kind === 'yt' ? { id: 'UC1', name: 'DevChannel' } : undefined, author: kind === 'tt' ? { handle: 'techguy', displayName: 'Tech Guy' } : { handle: 'DevChannel', displayName: 'DevChannel' }, views: 358_300 - i * 80_000, likes: 24_100 - i * 3000, comments: 640 + i, shares: kind === 'tt' ? 1200 + i : undefined, durationSeconds: 45 + i * 400, postedAt: iso(30 + i * 40), thumbnailUrl: img('video ' + (i + 1), ['#222', '#555', '#333', '#666'][i]) }));
const comments = Array.from({ length: 5 }, (_, i) => ({ id: 'c' + i, author: 'commenter' + i, text: 'This is comment number ' + (i + 1) + '.\nSecond line.', likes: 50 - i * 9, replies: i, postedAt: iso(i + 1), parentId: i ? 'c0' : null, depth: i ? 1 : 0 }));
const profile = { handle: 'spez', displayName: 'spez', bio: 'Reddit CEO. Hello from the mock.', followers: 912345, following: 12, postKarma: 123456, commentKarma: 789000, posts: 321, likes: 99, verified: true, private: false, avatarUrl: img('avatar', '#777'), url: 'https://www.reddit.com/user/spez', joinedAt: '2005-06-06T00:00:00Z' };
const transcript = { videoId: 'dQw4w9WgXcQ', language: 'en', text: 'We are no strangers to love. You know the rules and so do I.', segments: [{ startMs: 0, durationMs: 3000, text: 'We are no strangers to love.' }, { startMs: 3000, durationMs: 3500, text: 'You know the rules and so do I.' }, { startMs: 3725000, durationMs: 2000, text: 'Late segment past one hour.' }] };

const outputs = {
  '/free/reddit/search': { query: 'q', posts }, '/free/reddit/subreddit-posts': { subreddit: 'programming', posts }, '/free/reddit/post': { ...posts[1], upvoteRatio: 0.93 },
  '/free/reddit/comments': { postId: 'p1', comments }, '/free/reddit/user': profile,
  '/free/tiktok/search': { query: 'q', videos: videos('tt') }, '/free/tiktok/videos': { handle: 'tiktok', videos: videos('tt') }, '/free/tiktok/video': { ...videos('tt')[0], hashtags: ['ai', 'coding'] },
  '/free/tiktok/profile': { ...profile, handle: 'tiktok', displayName: 'TikTok', posts: 1200, likes: 1.2e9, bio: 'Official' }, '/free/tiktok/comments': { videoId: 'v0', comments }, '/free/tiktok/transcript': { ...transcript, language: null },
  '/free/youtube/search': { query: 'q', videos: videos('yt') }, '/free/youtube/channel-videos': { channel: 'mkbhd', videos: videos('yt') }, '/free/youtube/video': { ...videos('yt')[0], text: 'Description line one\nline two' },
  '/free/youtube/comments': { videoId: 'v0', comments }, '/free/youtube/transcript': transcript,
  '/free/youtube/channel': { handle: '@mkbhd', displayName: 'Marques Brownlee', bio: 'Quality tech videos', followers: 19_800_000, posts: 1700, verified: true, avatarUrl: img('mkbhd', '#999'), url: 'https://youtube.com/@mkbhd', channelId: 'UC123' },
};

const runs = new Map();
export const requests = [];

export function start(port = 0) {
  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin || '*';
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Expose-Headers': 'Retry-After', Vary: 'Origin' };
    const send = (code, obj, extra = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', ...cors, ...extra }); res.end(JSON.stringify(obj).replaceAll('__BASE__', BASE)); };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (req.url.startsWith('/img?')) { const q = new URL(req.url, 'http://x').searchParams; res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="${q.get('c').replace(/[^#0-9a-f]/gi, '')}"/><text x="160" y="96" font-size="28" text-anchor="middle" fill="#fff" font-family="sans-serif">${(q.get('t') || '').replace(/[^\w /]/g, '')}</text></svg>`); }
    let body = ''; for await (const c of req) body += c;
    const json = body ? JSON.parse(body) : null;
    requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: json });
    if (req.headers.authorization !== 'Bearer monid_live_testkey') return send(401, { code: 401, message: 'Invalid API key', errorCode: 'UNAUTHENTICATED' });
    if (req.url === '/v1/auth/whoami') return send(200, { email: 'tester@example.com' });
    if (req.url === '/v1/inspect') {
      return send(200, { provider: 'sft', endpoint: json.endpoint, method: 'POST', input: { bodyType: 'json', body: { type: 'object', required: ['q'], properties: { q: { type: 'string', description: 'Live-schema query' }, limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Max items' }, order: { type: 'string', enum: ['hot', 'new'] } } } } });
    }
    if (req.url === '/v1/run' && req.method === 'POST') {
      const { endpoint, input } = json;
      if (input?.subreddit === 'limited') return send(429, { code: 429, message: 'Free tier limit reached' }, { 'Retry-After': '120' });
      if (input?.handle === 'ghost') return send(200, { runId: 'r1', status: 'COMPLETED', output: null, providerResponse: { httpStatus: 404, error: { message: 'Account does not exist' } } });
      if (input?.query === 'nothing') return send(200, { runId: 'r2', status: 'COMPLETED', output: [], providerResponse: { httpStatus: 200 } });
      if (input?.query === 'badfield') return send(400, { code: 400, message: 'input: unknown field "query"; expected "q"' });
      const output = outputs[endpoint];
      if (!output) return send(404, { code: 404, message: 'Endpoint not found' });
      if (endpoint === '/free/youtube/transcript') { runs.set('01ASYNCRUN000001', 0); return send(202, { runId: '01ASYNCRUN000001', status: 'READY' }); }
      return send(200, { runId: '01SYNC' + Math.random().toString(36).slice(2, 8), provider: 'sft', endpoint, status: 'COMPLETED', output, providerResponse: { httpStatus: 200 }, price: { amount: { value: 0, currency: 'USD' } }, billedUnits: Array.isArray(output) ? output.length : 1 });
    }
    const m = req.url.match(/^\/v1\/runs\/(.+)$/);
    if (m) {
      const n = (runs.get(m[1]) ?? 0) + 1; runs.set(m[1], n);
      if (n < 2) return send(200, { runId: m[1], status: 'RUNNING' });
      return send(200, { runId: m[1], status: 'COMPLETED', provider: 'sft', endpoint: '/free/youtube/transcript', output: transcript, providerResponse: { httpStatus: 200 }, price: { amount: { value: 0, currency: 'USD' } } });
    }
    send(404, { code: 404, message: 'not found' });
  });
  return new Promise((r) => server.listen(port, () => { BASE = 'http://localhost:' + server.address().port; r(server); }));
}
if (process.argv[1].endsWith('mock-monid.mjs')) { const s = await start(8799); console.log("mock monid on http://localhost:" + s.address().port); }
