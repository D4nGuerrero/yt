// Catalog of Monid "Simple Free Tools" (provider slug: sft) social endpoints.
// Every endpoint is called as:  POST {base}/v1/run  { provider: "sft", endpoint: "/free/...", input: {...} }
//
// Descriptions and output shapes come from Monid's public endpoint registry
// (api.monid.ai/public/v1/providers/sft/endpoints/...).  Monid only publishes
// the INPUT schemas to authenticated callers, so the `fields` below are
// best-effort and flagged `verified: false`. The app can replace them with
// the real schema from POST /v1/inspect ("Sync live schema" button) and the
// "Input JSON" box lets you override any request body by hand.

export const PROVIDER = 'sft';
export const DAILY_LIMIT = 200;
export const HOURLY_LIMIT = 50;
export const DAILY_ALL_FREE = 300;

const url = (label, placeholder, hint) => ({
  name: 'url', label, type: 'text', required: true, placeholder, hint,
});

export const PLATFORMS = [
  { id: 'reddit', label: 'Reddit' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'youtube', label: 'YouTube' },
];

export const ENDPOINTS = [
  // ------------------------------------------------------------------ Reddit
  {
    id: 'reddit/search', platform: 'reddit', label: 'Search', kind: 'posts',
    desc: 'Search posts from the last month by relevance (up to 25).',
    fields: [{ name: 'query', label: 'Search query', type: 'text', required: true, placeholder: 'claude code' }],
    examples: [{ query: 'claude code' }, { query: 'best mechanical keyboard' }],
  },
  {
    id: 'reddit/subreddit-posts', platform: 'reddit', label: 'Subreddit posts', kind: 'posts',
    desc: 'Hot, new or top posts of a subreddit (up to 25).',
    fields: [
      { name: 'subreddit', label: 'Subreddit', type: 'text', required: true, placeholder: 'programming', hint: 'Name without "r/".' },
      { name: 'sort', label: 'Sort', type: 'select', options: ['hot', 'new', 'top'], hint: 'Optional.' },
    ],
    examples: [{ subreddit: 'programming', sort: 'top' }, { subreddit: 'LocalLLaMA', sort: 'hot' }],
  },
  {
    id: 'reddit/post', platform: 'reddit', label: 'Post', kind: 'post',
    desc: 'One post with its body text, score and upvote ratio.',
    fields: [url('Post URL', 'https://www.reddit.com/r/programming/comments/…', 'Full link to the post.')],
    examples: [],
  },
  {
    id: 'reddit/comments', platform: 'reddit', label: 'Comments', kind: 'comments',
    desc: 'Comments of a post in thread order (up to 50).',
    fields: [url('Post URL', 'https://www.reddit.com/r/programming/comments/…', 'Full link to the post.')],
    examples: [],
  },
  {
    id: 'reddit/user', platform: 'reddit', label: 'User', kind: 'profile',
    desc: "A user's public profile: karma, bio, join date.",
    fields: [{ name: 'username', label: 'Username', type: 'text', required: true, placeholder: 'spez', hint: 'Without "u/".' }],
    examples: [{ username: 'spez' }],
  },
  // ------------------------------------------------------------------ TikTok
  {
    id: 'tiktok/search', platform: 'tiktok', label: 'Search', kind: 'videos',
    desc: 'Search videos by relevance (up to 20).',
    fields: [{ name: 'query', label: 'Search query', type: 'text', required: true, placeholder: 'claude code tips' }],
    examples: [{ query: 'claude code tips' }, { query: 'street food' }],
  },
  {
    id: 'tiktok/profile', platform: 'tiktok', label: 'Profile', kind: 'profile',
    desc: 'Public profile: followers, following, likes, bio.',
    fields: [{ name: 'username', label: 'Username', type: 'text', required: true, placeholder: 'tiktok', hint: 'Without "@".' }],
    examples: [{ username: 'tiktok' }],
  },
  {
    id: 'tiktok/videos', platform: 'tiktok', label: 'Account videos', kind: 'videos',
    desc: "An account's most recent videos (up to 10).",
    fields: [{ name: 'username', label: 'Username', type: 'text', required: true, placeholder: 'tiktok', hint: 'Without "@".' }],
    examples: [{ username: 'tiktok' }],
  },
  {
    id: 'tiktok/video', platform: 'tiktok', label: 'Video', kind: 'video',
    desc: 'One video: caption, hashtags, stats. No download links.',
    fields: [url('Video URL', 'https://www.tiktok.com/@user/video/123…', 'Full link to the video.')],
    examples: [],
  },
  {
    id: 'tiktok/comments', platform: 'tiktok', label: 'Comments', kind: 'comments',
    desc: 'Top-level comments of a video (up to 50).',
    fields: [url('Video URL', 'https://www.tiktok.com/@user/video/123…', 'Full link to the video.')],
    examples: [],
  },
  {
    id: 'tiktok/transcript', platform: 'tiktok', label: 'Transcript', kind: 'transcript',
    desc: 'Full text and timed segments of the video speech.',
    fields: [url('Video URL', 'https://www.tiktok.com/@user/video/123…', 'Full link to the video.')],
    examples: [],
  },
  // ----------------------------------------------------------------- YouTube
  {
    id: 'youtube/search', platform: 'youtube', label: 'Search', kind: 'videos',
    desc: 'Search videos by relevance (up to 20).',
    fields: [{ name: 'query', label: 'Search query', type: 'text', required: true, placeholder: 'claude code' }],
    examples: [{ query: 'claude code' }, { query: 'how to bake sourdough' }],
  },
  {
    id: 'youtube/video', platform: 'youtube', label: 'Video', kind: 'video',
    desc: 'One video: title, description, channel, views, likes.',
    fields: [url('Video URL', 'https://www.youtube.com/watch?v=…', 'Link or video ID.')],
    examples: [{ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
  },
  {
    id: 'youtube/transcript', platform: 'youtube', label: 'Transcript', kind: 'transcript',
    desc: 'Full caption text and timed segments (low daily limit).',
    fields: [
      url('Video URL', 'https://www.youtube.com/watch?v=…', 'Link or video ID.'),
      { name: 'language', label: 'Caption language', type: 'text', placeholder: 'en', hint: 'Optional language code.' },
    ],
    examples: [{ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', language: 'en' }],
  },
  {
    id: 'youtube/comments', platform: 'youtube', label: 'Comments', kind: 'comments',
    desc: 'Top-level comments of a video (up to 50).',
    fields: [url('Video URL', 'https://www.youtube.com/watch?v=…', 'Link or video ID.')],
    examples: [{ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
  },
  {
    id: 'youtube/channel', platform: 'youtube', label: 'Channel', kind: 'profile',
    desc: 'Channel profile: subscribers, video count, description.',
    fields: [{ name: 'handle', label: 'Channel handle', type: 'text', required: true, placeholder: '@mkbhd', hint: 'Handle, URL or channel ID.' }],
    examples: [{ handle: '@mkbhd' }],
  },
  {
    id: 'youtube/channel-videos', platform: 'youtube', label: 'Channel videos', kind: 'videos',
    desc: "A channel's latest videos (up to 20).",
    fields: [{ name: 'handle', label: 'Channel handle', type: 'text', required: true, placeholder: '@mkbhd', hint: 'Handle, URL or channel ID.' }],
    examples: [{ handle: '@mkbhd' }],
  },
].map((e) => ({ ...e, path: '/free/' + e.id, verified: false }));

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
