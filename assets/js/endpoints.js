// Catalog of Monid "Simple Free Tools" (provider slug: sft) social endpoints.
// Every endpoint is called as:  POST {base}/v1/run  { provider: "sft", endpoint: "/free/...", input: {...} }
//
// The `fields` below are the REAL input schemas, taken from Monid's
// POST /v1/inspect (via the Monid connector) on 2026-12-08 and confirmed with
// real free calls. The REST API sends them as a flat `input` object, e.g.
//   { "provider": "sft", "endpoint": "/free/youtube/video", "input": { "video": "https://youtu.be/…" } }
// ("Sync live schema" can still refresh them from /v1/inspect, and the
// "Input JSON" box lets you override any request body by hand.)

export const PROVIDER = 'sft';
export const DAILY_LIMIT = 200;
export const HOURLY_LIMIT = 50;
export const DAILY_ALL_FREE = 300;

export const PLATFORMS = [
  { id: 'reddit', label: 'Reddit' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'youtube', label: 'YouTube' },
];


// ---- field builders (names/limits/defaults are Monid's own) ----
const limit = (max, def = 10) => ({
  name: 'limit', label: 'Limit', type: 'number', min: 1, max, default: def,
  hint: `Optional. Most items to return (1-${max}). Monid's default is ${def}.`,
});
const redditPost = () => ({ name: 'post', label: 'Post', type: 'text', required: true, placeholder: 'https://www.reddit.com/r/Deno/comments/1xvtz0z/', hint: 'Post URL or id.' });
const videoRef = (platform) => platform === 'tiktok'
  ? { name: 'video', label: 'Video', type: 'text', required: true, placeholder: 'https://www.tiktok.com/@nasa/video/7665075736742530317', hint: 'Video URL or numeric id.' }
  : { name: 'video', label: 'Video', type: 'text', required: true, placeholder: 'https://youtu.be/jNQXAC9IVRw', hint: 'Watch, youtu.be or shorts URL, or the 11-character id.' };
const handle = (label, placeholder, hint) => ({ name: 'handle', label, type: 'text', required: true, placeholder, hint });
const channel = () => ({ name: 'channel', label: 'Channel', type: 'text', required: true, placeholder: '@mkbhd', hint: 'Handle (@name), channel URL or channel id (UC...).' });
const query = (placeholder, max) => ({ name: 'query', label: 'Search query', type: 'text', required: true, placeholder, maxLength: max });

export const ENDPOINTS = [
  // ------------------------------------------------------------------ Reddit
  {
    id: 'reddit/search', platform: 'reddit', label: 'Search', kind: 'posts',
    desc: 'Search posts from the last month by relevance (up to 10 per call).',
    fields: [
      query('deno vs bun', 300),
      limit(10),
    ],
    examples: [{ query: 'deno vs bun' }, { query: 'best mechanical keyboard' }],
  },
  {
    id: 'reddit/subreddit-posts', platform: 'reddit', label: 'Subreddit posts', kind: 'posts',
    desc: 'Hot, new or top posts of a subreddit (up to 25).',
    fields: [
      { name: 'subreddit', label: 'Subreddit', type: 'text', required: true, placeholder: 'programming', hint: 'Name, r/name or URL.' },
      { name: 'sort', label: 'Sort', type: 'select', options: ['hot', 'new', 'top'], hint: "Optional. hot (Monid's default), new or top." },
      limit(25),
    ],
    examples: [{ subreddit: 'programming', sort: 'top' }, { subreddit: 'LocalLLaMA', sort: 'hot' }],
  },
  {
    id: 'reddit/post', platform: 'reddit', label: 'Post', kind: 'post',
    desc: 'One post with its body text, score and upvote ratio.',
    fields: [redditPost()],
    examples: [{ post: 'https://www.reddit.com/r/Deno/comments/1xvtz0z/' }],
  },
  {
    id: 'reddit/comments', platform: 'reddit', label: 'Comments', kind: 'comments',
    desc: 'Comments of a post in thread order (up to 50).',
    fields: [redditPost(), limit(50, 20)],
    examples: [{ post: 'https://www.reddit.com/r/Deno/comments/1xvtz0z/' }],
  },
  {
    id: 'reddit/user', platform: 'reddit', label: 'User', kind: 'profile',
    desc: "A user's public profile: karma, bio, join date.",
    fields: [handle('Account', 'spez', 'Username, u/username or profile URL.')],
    examples: [{ handle: 'spez' }],
  },
  // ------------------------------------------------------------------ TikTok
  {
    id: 'tiktok/search', platform: 'tiktok', label: 'Search', kind: 'videos',
    desc: 'Search videos by relevance (up to 20).',
    fields: [
      query('space telescope', 200),
      limit(20),
    ],
    examples: [{ query: 'space telescope' }, { query: 'street food' }],
  },
  {
    id: 'tiktok/profile', platform: 'tiktok', label: 'Profile', kind: 'profile',
    desc: 'Public profile: followers, following, likes, bio.',
    fields: [handle('Account', 'nasa', 'Username, @username or profile URL.')],
    examples: [{ handle: 'nasa' }],
  },
  {
    id: 'tiktok/videos', platform: 'tiktok', label: 'Account videos', kind: 'videos',
    desc: "An account's most recent videos (up to 10).",
    fields: [handle('Account', 'nasa', 'Username, @username or profile URL.'), limit(10)],
    examples: [{ handle: 'nasa' }],
  },
  {
    id: 'tiktok/video', platform: 'tiktok', label: 'Video', kind: 'video',
    desc: 'One video: caption, hashtags, stats. No download links.',
    fields: [videoRef('tiktok')],
    examples: [{ video: 'https://www.tiktok.com/@nasa/video/7665075736742530317' }],
  },
  {
    id: 'tiktok/comments', platform: 'tiktok', label: 'Comments', kind: 'comments',
    desc: 'Top-level comments of a video (up to 50).',
    fields: [videoRef('tiktok'), limit(50, 20)],
    examples: [{ video: 'https://www.tiktok.com/@nasa/video/7665075736742530317' }],
  },
  {
    id: 'tiktok/transcript', platform: 'tiktok', label: 'Transcript', kind: 'transcript',
    desc: 'Full text and timed segments of the video speech.',
    fields: [videoRef('tiktok')],
    examples: [{ video: 'https://www.tiktok.com/@nasa/video/7665075736742530317' }],
  },
  // ----------------------------------------------------------------- YouTube
  {
    id: 'youtube/search', platform: 'youtube', label: 'Search', kind: 'videos',
    desc: 'Search videos by relevance (up to 20).',
    fields: [
      query('deno 2 release', 200),
      limit(10),
    ],
    examples: [{ query: 'deno 2 release' }, { query: 'how to bake sourdough' }],
  },
  {
    id: 'youtube/video', platform: 'youtube', label: 'Video', kind: 'video',
    desc: 'One video: title, description, channel, views, likes.',
    fields: [videoRef('youtube')],
    examples: [{ video: 'https://youtu.be/jNQXAC9IVRw' }],
  },
  {
    id: 'youtube/transcript', platform: 'youtube', label: 'Transcript', kind: 'transcript',
    desc: 'Full caption text and timed segments (low daily limit).',
    fields: [videoRef('youtube'),
      { name: 'language', label: 'Caption language', type: 'text', placeholder: 'en', pattern: '^[A-Za-z]{2}$', hint: "Optional. Two-letter language code, e.g. en. Omit for the video's own language." },
    ],
    examples: [{ video: 'https://youtu.be/jNQXAC9IVRw', language: 'en' }],
  },
  {
    id: 'youtube/comments', platform: 'youtube', label: 'Comments', kind: 'comments',
    desc: 'Top-level comments of a video (up to 50).',
    fields: [videoRef('youtube'), limit(20, 20)],
    examples: [{ video: 'https://youtu.be/jNQXAC9IVRw' }],
  },
  {
    id: 'youtube/channel', platform: 'youtube', label: 'Channel', kind: 'profile',
    desc: 'Channel profile: subscribers, video count, description.',
    fields: [channel()],
    examples: [{ channel: '@mkbhd' }],
  },
  {
    id: 'youtube/channel-videos', platform: 'youtube', label: 'Channel videos', kind: 'videos',
    desc: "A channel's latest videos (up to 20).",
    fields: [channel(), limit(10)],
    examples: [{ channel: '@mkbhd' }],
  },
].map((e) => ({ ...e, path: '/free/' + e.id, verified: true }));

export const byId = (id) => ENDPOINTS.find((e) => e.id === id);
export const forPlatform = (p) => ENDPOINTS.filter((e) => e.platform === p);

// Turn the `input` part of a /v1/inspect response (JSON Schema per location)
// into form fields. Returns null when nothing usable is found.
export function fieldsFromInspect(input) {
  if (!input || typeof input !== 'object') return null;
  const loc = [input.body, input.queryParams, input.pathParams].find(
    (s) => s && s.properties && Object.keys(s.properties).length,
  );
  if (!loc) return null;
  const req = new Set(loc.required || []);
  return Object.entries(loc.properties).map(([name, p]) => {
    p = p || {};
    const f = { name, label: p.title || name, required: req.has(name), hint: p.description || '' };
    if (Array.isArray(p.enum)) { f.type = 'select'; f.options = p.enum.map(String); }
    else if (p.type === 'integer' || p.type === 'number') { f.type = 'number'; }
    else if (p.type === 'boolean') { f.type = 'checkbox'; }
    else if (p.type === 'array' || p.type === 'object') { f.type = 'json'; }
    else f.type = 'text';
    if (p.default !== undefined) f.default = p.default;
    if (p.examples && p.examples[0] !== undefined) f.placeholder = String(p.examples[0]);
    else if (p.example !== undefined) f.placeholder = String(p.example);
    if (p.minimum !== undefined) f.min = p.minimum;
    if (p.maximum !== undefined) f.max = p.maximum;
    return f;
  });
}
