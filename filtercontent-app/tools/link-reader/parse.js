// Pure helpers for the link reader worker (worker.js). No network, no Cloudflare APIs, so node --test can run them.
// Tested by parse.test.js (npm test in the app folder).

/** Hosts the reader may fetch, on the first request and on every redirect hop. Anything else is refused. */
export const ALLOWED_HOSTS = [
  "id.shp.ee", "shope.ee", "s.shopee.co.id", "sv.shopee.co.id", "shopee.co.id",
  "vt.tiktok.com", "vm.tiktok.com", "www.tiktok.com",
]
export const MAX_REDIRECTS = 5

/** A URL the reader may fetch: http(s), default port, allowed host, no user info. Returns the URL or null. */
export function allowedUrl(raw) {
  let u
  try { u = new URL(String(raw ?? "").trim()) } catch { return null }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null
  if (u.username || u.password || u.port) return null
  if (!ALLOWED_HOSTS.includes(u.hostname.toLowerCase())) return null
  u.protocol = "https:"
  return u
}

/** The Shopee Video id in sv.shopee.co.id/share-video/<id>. */
export function shopeeVideoId(url) {
  const m = /^https?:\/\/sv\.shopee\.co\.id\/share-video\/([A-Za-z0-9_\-=%+]{6,80})/i.exec(String(url))
  return m ? decodeURIComponent(m[1]) : null
}

/** What kind of page the final URL is. */
export function classify(url) {
  const u = new URL(url)
  const host = u.hostname.toLowerCase()
  if (host === "sv.shopee.co.id" && u.pathname.startsWith("/share-video/")) return "shopee-video"
  if (host === "shopee.co.id" || host === "s.shopee.co.id") return "shopee-product"
  if (host.endsWith("tiktok.com") && /\/video\/\d{5,}/.test(u.pathname)) return "tiktok-video"
  return null
}

const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : null)
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null)
const httpsUrl = (v) => (typeof v === "string" && /^https:\/\//i.test(v) ? v : null)
const posInt = (v) => { const n = typeof v === "string" ? Number(v) : v; return typeof n === "number" && Number.isInteger(n) && n > 0 && n < 100000 ? n : null }
const count = (v) => { const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v; return num(n) }
/** Fields only TikTok's page gives. Every answer carries them, null when unknown, so the app reads one shape. */
const EMPTY_EXTRA = { width: null, height: null, ratio: null, isAd: null, createTime: null, stats: null }

/** Reads the <script id="__NEXT_DATA__"> JSON from a Shopee Video page. Null when it is missing or not JSON. */
export function nextData(html) {
  const m = /<script[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(String(html ?? ""))
  if (!m) return null
  try { return JSON.parse(m[1]) } catch { return null }
}

const meta = (html, prop) => {
  const re = new RegExp(`<meta[^>]+property=["']og:${prop}["'][^>]*content=["']([^"']*)["']`, "i")
  return re.exec(String(html ?? ""))?.[1] ?? null
}
const unescapeHtml = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")

/**
 * A Shopee Video share page: caption, creator, length (ms in the page, seconds here), likes and cover.
 * Falls back to og:title ("<user> on Shopee Video") and og:description when __NEXT_DATA__ is missing.
 */
export function parseShopeeVideoHtml(html, finalUrl) {
  const data = nextData(html)
  const media = data?.props?.pageProps?.mediaInfo ?? null
  const video = media?.video ?? {}
  const ms = num(video.duration)
  let creator = str(media?.userInfo?.videoUserName)
  let caption = str(video.caption)
  const ogTitle = meta(html, "title")
  if (!creator && ogTitle) creator = /^(.+?) on Shopee Video$/i.exec(unescapeHtml(ogTitle))?.[1]?.trim() ?? null
  if (!caption) caption = str(meta(html, "description") && unescapeHtml(meta(html, "description")))
  const likes = num(media?.count?.likeCount)
  // The share page had no frame size on 17 Dec 2026 (mediaInfo.video: caption, duration, hashtagContent, musicMuted,
  // watermark urls). Width and height are read if Shopee adds them.
  const width = posInt(video.width), height = posInt(video.height)
  return {
    platform: "SHOPEE",
    kind: "shopee-video",
    finalUrl,
    videoId: shopeeVideoId(finalUrl),
    creator: creator ? creator.replace(/^@/, "") : null,
    caption,
    durationSec: ms === null ? null : Math.round(ms / 100) / 10,
    likes,
    thumbnail: httpsUrl(video.watermarkCoverUrl) ?? httpsUrl(meta(html, "image") && unescapeHtml(meta(html, "image"))),
    ...EMPTY_EXTRA,
    width: width && height ? width : null,
    height: width && height ? height : null,
    stats: likes === null ? null : { views: null, likes, comments: null, shares: null },
  }
}

/** A Shopee product page: only the final URL, the title and the image. The app matches the URL to a Himalaya product. */
export function parseShopeeProductHtml(html, finalUrl) {
  const title = meta(html, "title")
  return {
    platform: "SHOPEE", kind: "shopee-product", finalUrl, videoId: null, creator: null,
    caption: title ? unescapeHtml(title) : null, durationSec: null, likes: null,
    thumbnail: httpsUrl(meta(html, "image") && unescapeHtml(meta(html, "image"))), ...EMPTY_EXTRA,
  }
}

/** A TikTok oEmbed answer for a resolved video URL. */
export function parseTiktokOembed(json, finalUrl) {
  const o = json && typeof json === "object" ? json : {}
  const handle = str(o.author_unique_id)?.replace(/^@/, "") ?? (/tiktok\.com\/@([\w.-]+)/i.exec(str(o.author_url) ?? "")?.[1] ?? null)
  const id = /\/video\/(\d{5,25})/.exec(finalUrl)?.[1] ?? (typeof o.embed_product_id === "string" && /^\d{5,25}$/.test(o.embed_product_id) ? o.embed_product_id : null)
  return {
    platform: "TIKTOK", kind: "tiktok-video", finalUrl, videoId: id,
    creator: handle || (/tiktok\.com\/@([\w.-]+)\/video\//i.exec(finalUrl)?.[1] ?? null),
    caption: str(o.title), durationSec: null, likes: null, thumbnail: httpsUrl(o.thumbnail_url), ...EMPTY_EXTRA,
  }
}

/** Reads the <script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"> JSON from a TikTok video page. Null when missing or not JSON. */
export function rehydrationData(html) {
  const m = /<script[^>]*\bid=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i.exec(String(html ?? ""))
  if (!m) return null
  try { return JSON.parse(m[1]) } catch { return null }
}

/** The video page URL without tracking values: https://www.tiktok.com/@<handle>/video/<id>. TikTok's redirect may leave the handle empty. */
export function cleanTiktokUrl(url, handle = null) {
  const m = /tiktok\.com\/@([\w.-]*)\/video\/(\d{5,25})/i.exec(String(url))
  if (!m) return String(url).split(/[?#]/)[0]
  return `https://www.tiktok.com/@${handle || m[1]}/video/${m[2]}`
}

/**
 * A TikTok video page (desktop user agent): __DEFAULT_SCOPE__["webapp.video-detail"].itemInfo.itemStruct.
 * Caption, creator, length (seconds), frame size, the ad flag, stats and the cover. Null when the page has no video data
 * (a bot check page, a removed video, statusCode not 0), so the worker falls back to oEmbed.
 */
export function parseTiktokHtml(html, finalUrl) {
  const detail = rehydrationData(html)?.__DEFAULT_SCOPE__?.["webapp.video-detail"]
  const item = detail?.itemInfo?.itemStruct
  if (!item || typeof item !== "object" || (detail.statusCode !== undefined && detail.statusCode !== 0)) return null
  const video = item.video ?? {}
  const stats = item.stats ?? {}
  const v2 = item.statsV2 ?? {}
  const creator = str(item.author?.uniqueId)?.replace(/^@/, "") ?? null
  const id = /^\d{5,25}$/.test(String(item.id ?? "")) ? String(item.id) : /\/video\/(\d{5,25})/.exec(finalUrl)?.[1] ?? null
  const width = posInt(video.width), height = posInt(video.height)
  const created = num(typeof item.createTime === "string" ? Number(item.createTime) : item.createTime)
  const pick = (k) => count(stats[k]) ?? count(v2[k])
  const likes = pick("diggCount")
  return {
    platform: "TIKTOK", kind: "tiktok-video", finalUrl: cleanTiktokUrl(finalUrl, creator), videoId: id,
    creator, caption: str(item.desc), durationSec: num(video.duration) || null, likes,
    thumbnail: httpsUrl(video.cover) ?? httpsUrl(video.originCover),
    width: width && height ? width : null, height: width && height ? height : null,
    ratio: str(video.ratio), isAd: typeof item.isAd === "boolean" ? item.isAd : null,
    createTime: created ? new Date(created * 1000).toISOString() : null,
    stats: { views: pick("playCount"), likes, comments: pick("commentCount"), shares: pick("shareCount") },
  }
}

/** CORS: the published demo and local development only. */
export function allowedOrigin(origin) {
  if (!origin) return null
  if (origin === "https://muara-studio.github.io") return origin
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?$/.test(origin)) return origin
  return null
}
