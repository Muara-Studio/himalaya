# Link reader (Cloudflare Worker), not deployed

Reads a Shopee Video or TikTok share link for the Content Filter demo and returns JSON:

```json
{ "platform": "SHOPEE", "kind": "shopee-video", "finalUrl": "https://sv.shopee.co.id/share-video/<id>",
  "videoId": "<id>", "creator": "<username>", "caption": "...", "durationSec": 11.7, "likes": 0, "thumbnail": "https://..." }
```

Why it exists: `id.shp.ee`, `sv.shopee.co.id` and `vt.tiktok.com` send no CORS headers, so a page on github.io cannot read them.

Rules in `worker.js`:
- GET `?url=<encoded link>` only. Hosts on the allowlist only (`id.shp.ee`, `shope.ee`, `s.shopee.co.id`, `sv.shopee.co.id`, `shopee.co.id`, `vt.tiktok.com`, `vm.tiktok.com`, `www.tiktok.com`), on the first request and on every redirect hop. Anything else gets 400 or 422, so it is not an open proxy.
- At most 5 redirects, followed by hand.
- Shopee Video: `__NEXT_DATA__` on the share page (`props.pageProps.mediaInfo`). The short-link hop uses a plain client name (a phone user agent gets an app-open page instead of the 301); the share page uses a phone user agent. Tracking values in the share URL are not returned.
- TikTok: the short link is resolved, then `https://www.tiktok.com/oembed` is asked. TikTok often sends no creator or caption.
- CORS for `https://muara-studio.github.io` and `http://localhost` / `http://127.0.0.1` only. Answers are cached for 10 minutes (Workers Cache API).
- Parsers live in `parse.js` and are tested by `parse.test.js` (`npm test` in the app folder, fixture text written for the test).

## Local test (no account needed)

```sh
node tools/link-reader/local.mjs 8787       # runs worker.js with Node on http://127.0.0.1:8787/
curl "http://127.0.0.1:8787/?url=https%3A%2F%2Fid.shp.ee%2F94dy5ry6"
```
Then open the demo, Settings, Advanced, "Link reader URL" = `http://127.0.0.1:8787/`.
`node tools/check-bulk.mjs <demo url> <outDir> http://127.0.0.1:8787/` also checks the filled result.

## Deploy (only after Thomas approves)

Free Workers plan is enough (100,000 requests a day). Wrangler pinned:

```sh
cd tools/link-reader
npx wrangler@4.175.0 login
npx wrangler@4.175.0 deploy worker.js --name himalaya-link-reader --compatibility-date 2026-12-01
# prints https://himalaya-link-reader.<account>.workers.dev
```
Then either set the URL in the demo's Settings (per browser), or build it in for everyone:

```sh
VITE_LINK_READER_URL=https://himalaya-link-reader.<account>.workers.dev/ npm run build
```
Risks to know: Shopee may change the page or block the Workers IP range; the reader then answers 422 or 502 and the demo falls back to the manual caption with the same message as today.
