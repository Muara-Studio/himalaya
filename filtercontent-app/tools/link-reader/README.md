# Link reader (Cloudflare Worker), live

Live at `https://himalaya-link-reader.providea-loyalty-invite.workers.dev/` (approved by Thomas, 17 Dec 2026), built into the demo with `.env.production` (`VITE_LINK_READER_URL`).

Reads a Shopee Video or TikTok link for the Content Filter demo and returns JSON. Every answer has the same keys; unknown values are null:

```json
{ "platform": "TIKTOK", "kind": "tiktok-video", "finalUrl": "https://www.tiktok.com/@<handle>/video/<id>",
  "videoId": "<id>", "creator": "<handle>", "caption": "...", "durationSec": 138, "likes": 321, "thumbnail": "https://...",
  "width": 576, "height": 1024, "ratio": "540p", "isAd": true, "createTime": "2026-04-12T17:44:36.000Z",
  "stats": { "views": 6789, "likes": 321, "comments": 45, "shares": 12 } }
```
The demo scores length, vertical 9:16 and resolution from `durationSec`, `width` and `height` when there is no file, and counts `isAd` as the ad label. Stats are shown, not scored.

Why it exists: `id.shp.ee`, `sv.shopee.co.id` and `vt.tiktok.com` send no CORS headers, so a page on github.io cannot read them.

Rules in `worker.js`:
- GET `?url=<encoded link>` only. Hosts on the allowlist only (`id.shp.ee`, `shope.ee`, `s.shopee.co.id`, `sv.shopee.co.id`, `shopee.co.id`, `vt.tiktok.com`, `vm.tiktok.com`, `www.tiktok.com`), on the first request and on every redirect hop. Anything else gets 400 or 422, so it is not an open proxy.
- At most 5 redirects, followed by hand.
- Shopee Video: `__NEXT_DATA__` on the share page (`props.pageProps.mediaInfo`). The short-link hop uses a plain client name (a phone user agent gets an app-open page instead of the 301); the share page uses a phone user agent. Tracking values in the share URL are not returned.
- TikTok (17 Dec 2026): the vt/vm short link is resolved by hand (allowlist on every hop), then the video page is read with a desktop browser user agent. `parseTiktokHtml()` reads `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">`, `__DEFAULT_SCOPE__["webapp.video-detail"].itemInfo.itemStruct` (`desc`, `author.uniqueId`, `video.duration/width/height/ratio/cover`, `stats`, `isAd`, `createTime`; `statusCode` 0 means OK). The returned URL has no tracking values. When the page has no video data (a bot check page, a removed video), `https://www.tiktok.com/oembed` is asked instead; it often sends no creator or caption. There is no product anchor data in the page.
- Shopee Video frame size: not on the share page (checked 17 Dec 2026, `mediaInfo.video` has caption, duration, hashtagContent, musicMuted and watermark urls). `video.width` and `video.height` are read if Shopee adds them.
- CORS for `https://muara-studio.github.io` and `http://localhost` / `http://127.0.0.1` only. Answers are cached for 10 minutes (Workers Cache API).
- Parsers live in `parse.js` and are tested by `parse.test.js` (`npm test` in the app folder). Fixtures (`fixtures/shopee-video.html`, `fixtures/tiktok-video.html`) are trimmed and written for the test, not copied from a creator.

## Local test (no account needed)

```sh
node tools/link-reader/local.mjs 8787       # runs worker.js with Node on http://127.0.0.1:8787/
curl "http://127.0.0.1:8787/?url=https%3A%2F%2Fid.shp.ee%2F94dy5ry6"
```
Then open the demo, Settings, Advanced, "Link reader URL" = `http://127.0.0.1:8787/`.
`node tools/check-bulk.mjs <demo url> <outDir> http://127.0.0.1:8787/` also checks the filled result.

## Deploy (approved; redeploy after a change)

Free Workers plan is enough (100,000 requests a day). Wrangler pinned:

```sh
cd tools/link-reader
npx -y wrangler@4.175.0 deploy worker.js --name himalaya-link-reader --compatibility-date 2026-12-01
# prints https://himalaya-link-reader.<account>.workers.dev
```
Then either set the URL in the demo's Settings (per browser), or build it in for everyone:

```sh
VITE_LINK_READER_URL=https://himalaya-link-reader.<account>.workers.dev/ npm run build
```
Risks to know: Shopee or TikTok may change the page or block the Workers IP range (TikTok answers some clients with a bot check page). The reader then falls back to oEmbed, or answers 422 or 502, and the demo keeps the manual flow: "Could not read this link. Paste the caption and pick the video file."
