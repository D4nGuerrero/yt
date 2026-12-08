# Social API Playground

A tiny static web app to try out **every endpoint of [Monid's Free Social API](https://monid.ai/lp/free-social-api)**: Reddit, TikTok and YouTube. Pick an endpoint, fill the auto-built form, press **Run**, and get:

- rendered results (post/video cards with thumbnails and stats, profiles, comment threads, transcripts with timestamps)
- the raw JSON, with a copy button
- a copyable `curl` command for the exact request
- a local counter for today's calls against the 200/day free limit

Plain HTML, CSS and JavaScript (ES modules). No build step, no backend, no dependencies. Made by Danny, to live at <https://dannyg.dev/yt/>.

> Unofficial. Not affiliated with Monid, Reddit, TikTok or YouTube.

## Endpoints

All calls are `POST https://api.monid.ai/v1/run` with `Authorization: Bearer <key>` and the body
`{ "provider": "sft", "endpoint": "/free/…", "input": { … } }`. Slow runs return `202` plus a run ID; the app polls `GET /v1/runs/:id` until it finishes.

| Platform | Endpoints |
| --- | --- |
| Reddit | `/free/reddit/search`, `subreddit-posts`, `post`, `comments`, `user` |
| TikTok | `/free/tiktok/search`, `profile`, `videos`, `video`, `comments`, `transcript` |
| YouTube | `/free/youtube/search`, `video`, `transcript`, `comments`, `channel`, `channel-videos` |

Free limits (per Monid workspace): **50 calls/hour and 200/day** across Reddit, TikTok and YouTube (300/day across all of Monid's free tools), reset at 00:00 UTC. Empty results don't count. The counter in this app is a local estimate: it only knows about calls made from this browser.

## Get a free Monid key

1. Create an account at <https://app.monid.ai>.
2. Open <https://app.monid.ai/access/api-keys> and create an API key. Copy it, it is shown once.
3. In the playground press **Settings**, paste it, and **Save**. Use **Test key** to check it.

## Privacy

Your API key is stored **only in your browser's localStorage**. It is never written to this repo, never put in the URL, and never shown in the page or the generated curl (which uses `$MONID_API_KEY`). It is sent only to the API base you configure: `https://api.monid.ai`, or your own proxy URL (below). There is no analytics and no server of mine in the loop. Clear it any time with **Settings → Clear key**.

## Browser access needs a proxy (CORS)

Monid's API does **not** send CORS headers for other sites (tested: the `OPTIONS` preflight from `https://dannyg.dev` returns `204` with no `Access-Control-Allow-Origin`; only `https://app.monid.ai` is allowed). A browser page on `dannyg.dev` therefore can't call `api.monid.ai` directly.

The fix is a small stateless Cloudflare Worker in [`proxy/worker.js`](proxy/worker.js):

- CORS only for `https://dannyg.dev` and `http://localhost`
- forwards just `POST /v1/run` and `POST /v1/inspect` for **free** endpoints (`provider: "sft"`, `endpoint: "/free/…"`), `GET /v1/runs/:id` and `GET /v1/auth/whoami`; paid endpoints can't be run through it
- never stores or logs the key; it just passes your `Authorization` header through

**Deployed:** <https://monid-proxy.dannyguerrero2.workers.dev> on Danny's Cloudflare account (free plan, workers.dev route enabled). The app uses it as the **default proxy**, so it works out of the box on dannyg.dev.

In **Settings → Proxy URL** you can paste a different proxy, or type `direct` to call `api.monid.ai` with no proxy (browsers block that because of CORS; the curl command works from a terminal).

To deploy your own copy:

```bash
cd proxy
npx wrangler login      # once
npx wrangler deploy
```

Offline test: `node proxy/test-worker.mjs`.

## Input field names

The form fields match Monid's real input schemas, read from `POST /v1/inspect` on 2026-12-08 and checked with real free calls. Earlier versions guessed `url` and `username`, which Monid rejects (`Unrecognized key: "url"`). The real names:

| Endpoint | Required | Optional |
| --- | --- | --- |
| `/free/reddit/search` | `query` | `limit` (1-10, default 10) |
| `/free/reddit/subreddit-posts` | `subreddit` | `sort` (`hot`/`new`/`top`), `limit` (1-25, default 10) |
| `/free/reddit/post` | `post` | none |
| `/free/reddit/comments` | `post` | `limit` (1-50, default 20) |
| `/free/reddit/user` | `handle` | none |
| `/free/tiktok/search` | `query` | `limit` (1-20, default 10) |
| `/free/tiktok/profile` | `handle` | none |
| `/free/tiktok/videos` | `handle` | `limit` (1-10, default 10) |
| `/free/tiktok/video` | `video` | none |
| `/free/tiktok/comments` | `video` | `limit` (1-50, default 20) |
| `/free/tiktok/transcript` | `video` | none |
| `/free/youtube/search` | `query` | `limit` (1-10, default 10) |
| `/free/youtube/video` | `video` | none |
| `/free/youtube/transcript` | `video` | `language` (two-letter code) |
| `/free/youtube/comments` | `video` | `limit` (1-20, default 20) |
| `/free/youtube/channel` | `channel` | none |
| `/free/youtube/channel-videos` | `channel` | `limit` (1-10, default 10) |

The REST API takes these flat inside `input`, e.g. `{ "provider": "sft", "endpoint": "/free/youtube/video", "input": { "video": "https://youtu.be/jNQXAC9IVRw" } }`.

If Monid changes a schema, **Sync live schema** (inside *Input JSON*, or Settings → *Sync all live schemas*) calls `/v1/inspect` with your key and rebuilds the form. It is remembered in localStorage. The **Input JSON** box shows the exact `input` that will be sent and can be edited by hand.

## Run it locally

```bash
python3 -m http.server 8000     # then open http://localhost:8000/
```

It uses the default proxy above, so nothing else is needed (the proxy also allows `http://localhost` origins).

## Tests

`tests/` has a mock Monid API and a headless Chrome test that exercises all 17 endpoints, the renderers, errors, settings, the live-schema sync, dark mode and a phone-sized viewport:

```bash
python3 -m http.server 8765 &     # from the repo root
cd tests && npm install && node browser-test.mjs
```

(Needs Chrome/Chromium; set `CHROME=/path/to/chrome`. Screenshots go to `SHOTS`, default `/workspace/yt-app-shots`.)

## Hosting on GitHub Pages

This repo is `D4nGuerrero/yt`, a project site under the user site `D4nGuerrero.github.io`, which has the custom domain `dannyg.dev` (its `CNAME`). So this repo is served at `https://dannyg.dev/yt/`.

It uses the same setup as Danny's [`mlb-stat-underground`](https://github.com/D4nGuerrero/mlb-stat-underground) repo: **GitHub Actions deploys to Pages**. The workflow is [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). On every push to `main` it uploads the static site files and deploys them with `actions/deploy-pages`. There is no build step because this app is plain HTML/CSS/JS. (mlb-stat-underground runs `npm run build` with Vite and `base: '/mlb-stat-underground/'`; this app uses relative asset paths instead, so it works under `/yt/`.)

One-time setting (can't be done through the API connector): repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then re-run the workflow from the Actions tab if needed.

All asset URLs are relative, and `.nojekyll` is included so nothing is filtered out. No `CNAME` file is needed here; the domain lives on the user site.

## Files

```
index.html            page
assets/css/style.css  styles (light/dark, monochrome)
assets/js/endpoints.js  endpoint catalog + live-schema parsing
assets/js/api.js        requests, polling, errors, curl, usage counter
assets/js/render.js     result renderers
assets/js/app.js        UI wiring
proxy/worker.js         Cloudflare Worker CORS proxy (+ wrangler.toml, test-worker.mjs)
tests/                  mock API + headless browser test
```

Design inspired by the clean monochrome feel of ihatefiles.com; all code and the logo mark are original.
