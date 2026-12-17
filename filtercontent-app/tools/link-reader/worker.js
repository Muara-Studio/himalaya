// Link reader for the Himalaya Content Filter demo. A Cloudflare Worker, live as himalaya-link-reader (approved by Thomas, 17 Dec 2026).
// GET /?url=<encoded share link>  ->  JSON { platform, kind, finalUrl, videoId, creator, caption, durationSec, likes, thumbnail,
//   width, height, ratio, isAd, createTime, stats }
// It follows up to 5 redirects on an allowlist of Shopee and TikTok hosts only, so it is not an open proxy.
// Shopee Video: reads __NEXT_DATA__ from the share page. TikTok: resolves the short link, reads the video page's
// rehydration JSON (desktop user agent), and asks oEmbed only when the page has no video data.
// CORS for https://muara-studio.github.io and localhost only. Answers are cached for 10 minutes.
import { allowedOrigin, allowedUrl, classify, cleanTiktokUrl, MAX_REDIRECTS, parseShopeeProductHtml, parseShopeeVideoHtml, parseTiktokHtml, parseTiktokOembed } from "./parse.js"

// The Shopee Video page needs a phone browser user agent to send __NEXT_DATA__. The short-link hosts answer a phone
// with an app-open page instead of the 301, so short links get a plain client name (tested 17 Dec 2026).
const PHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
const PLAIN_UA = "LinkReader/1.0 (+content check demo)"
// The TikTok video page sends its rehydration JSON to a desktop browser user agent (tested 17 Dec 2026).
const DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
const uaFor = (url) => (url.hostname === "sv.shopee.co.id" || url.hostname === "shopee.co.id" ? PHONE_UA : url.hostname === "www.tiktok.com" ? DESKTOP_UA : PLAIN_UA)
const CACHE_SECONDS = 600
const MAX_HTML_BYTES = 2_000_000

function cors(origin) {
  const ok = allowedOrigin(origin)
  return ok ? { "Access-Control-Allow-Origin": ok, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "86400", Vary: "Origin" } : { Vary: "Origin" }
}

function json(body, status, origin, cache = false) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache ? `public, max-age=${CACHE_SECONDS}` : "no-store", "X-Content-Type-Options": "nosniff", ...cors(origin) },
  })
}

/** Follows redirects by hand, so every hop is checked against the allowlist. */
async function follow(start) {
  let url = start
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(url.toString(), { redirect: "manual", headers: { "User-Agent": uaFor(url), "Accept-Language": "id-ID,id;q=0.9,en;q=0.8", Accept: "text/html,application/xhtml+xml" } })
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("Location")
      if (!loc) throw new Error("Redirect without a location.")
      const next = allowedUrl(new URL(loc, url).toString())
      if (!next) return { blocked: new URL(loc, url).hostname }
      url = next
      continue
    }
    // A failed page still gives its final URL: the TikTok path can fall back to oEmbed with it.
    if (!res.ok) return { url: url.toString(), html: "", status: res.status }
    const text = await res.text()
    return { url: url.toString(), html: text.length > MAX_HTML_BYTES ? text.slice(0, MAX_HTML_BYTES) : text, status: res.status }
  }
  throw new Error("Too many redirects.")
}

async function read(target) {
  const done = await follow(target)
  if (done.blocked) return { error: `The link goes to ${done.blocked}, which this reader does not read.`, status: 422 }
  const kind = classify(done.url)
  // The share URL carries tracking values (shareUserId and so on). Only the path is returned.
  if (kind === "tiktok-video") {
    // The tracking values (_d, u_code, share ids) are dropped. The page first, oEmbed when the page has no video data.
    const page = parseTiktokHtml(done.html, done.url)
    if (page) return { body: page }
    const clean = cleanTiktokUrl(done.url)
    const res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(clean)}`, { headers: { "User-Agent": PLAIN_UA, Accept: "application/json" } })
    return { body: parseTiktokOembed(res.ok ? await res.json().catch(() => ({})) : {}, clean) }
  }
  if (done.status >= 400) throw new Error(`Upstream answered ${done.status}.`)
  if (kind === "shopee-video") return { body: parseShopeeVideoHtml(done.html, done.url.split("?")[0]) }
  if (kind === "shopee-product") return { body: parseShopeeProductHtml(done.html, done.url.split("?")[0]) }
  return { error: "This link is not a Shopee Video, a Shopee product or a TikTok video.", status: 422 }
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin")
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) })
    if (request.method !== "GET") return json({ error: "GET only." }, 405, origin)
    const target = allowedUrl(new URL(request.url).searchParams.get("url"))
    if (!target) return json({ error: "Send ?url= with a Shopee or TikTok share link." }, 400, origin)

    // Cache by the target link only. CORS headers are added per request, so one cached answer serves every allowed origin.
    const cache = caches.default
    const key = new Request(`https://link-reader.cache/?url=${encodeURIComponent(target.toString())}`)
    const hit = await cache.match(key)
    if (hit) return json(await hit.json(), 200, origin, true)

    try {
      const out = await read(target)
      if (out.error) return json({ error: out.error }, out.status, origin)
      ctx.waitUntil(cache.put(key, new Response(JSON.stringify(out.body), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_SECONDS}` } })))
      return json(out.body, 200, origin, true)
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "The link could not be read." }, 502, origin)
    }
  },
}
