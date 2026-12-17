// TikTok video links and the public oEmbed endpoint (https://www.tiktok.com/oembed?url=..., CORS *, GET only).
// The creator's own video link is the official one: the product is attached through the yellow cart.
// Pure helpers plus one fetch. Tested by src/lib/checks.test.ts with a mocked fetch.
import type { LinkReading } from "./link-reader.ts"

/** What the link field knows about a TikTok video link. */
export type TiktokLookup =
  | { state: "IDLE" }
  | { state: "LOADING" }
  /** `reading`: the link reader's full answer (length, size, ad flag, stats). Missing when the answer came from oEmbed. */
  | { state: "FOUND"; handle: string; authorName: string; title: string; thumbnailUrl: string; reading?: LinkReading }
  /** TikTok answered, but without the creator or the caption (common today). The video is not confirmed. videoId comes from embed_product_id. */
  | { state: "LIMITED"; videoId: string }
  /** Offline, blocked, or an error from TikTok or the link reader. */
  | { state: "FAILED"; reason?: string }

export const TIKTOK_SHORT_HOSTS = ["vt.tiktok.com", "vm.tiktok.com"]

/** "FULL" for tiktok.com/@user/video/<id>, "SHORT" for vt.tiktok.com or vm.tiktok.com links, otherwise null. */
export function tiktokVideoLinkKind(link: string): "FULL" | "SHORT" | null {
  const clean = link.trim().replace(/^[a-z]+:\/\//i, "")
  if (/^(?:www\.|m\.)?tiktok\.com\/@[\w.-]*\/video\/\d{5,}(?:[/?#]|$)/i.test(clean)) return "FULL"
  const [host, path = ""] = clean.toLowerCase().split(/\/(.*)/s)
  if (TIKTOK_SHORT_HOSTS.includes(host) && /^[a-z0-9]{4,}/i.test(path)) return "SHORT"
  return null
}

/** The handle in a full video link, without the @. TikTok's own redirect sometimes leaves it empty (tiktok.com/@/video/<id>). */
export function handleFromVideoLink(link: string): string | null {
  return /tiktok\.com\/@([\w.-]+)\/video\//i.exec(link)?.[1] ?? null
}

/** The video id in a full video link. */
export function videoIdFromLink(link: string): string | null {
  return /tiktok\.com\/@[\w.-]*\/video\/(\d{5,})/i.exec(link)?.[1] ?? null
}

/** Our own player URL for a video id (never TikTok's html). Digits only, or null. */
export const playerUrl = (videoId: string | null | undefined) => (videoId && /^\d{5,25}$/.test(videoId) ? `https://www.tiktok.com/player/v1/${videoId}` : null)

/** Shown wherever the demo cannot read the caption itself. */
export const LIVE_SYSTEM_NOTE = "In the live system the caption, creator and length come from the TikTok Display API after the creator connects TikTok."

export const oembedUrl = (link: string) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(link.trim())}`

/** Reads an oEmbed JSON answer. FOUND needs a creator or a caption; TikTok sometimes answers with only the player. */
export function parseOembed(json: unknown): TiktokLookup {
  if (!json || typeof json !== "object") return { state: "FAILED" }
  const o = json as Record<string, unknown>
  const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim() : "")
  const handle = str("author_unique_id").replace(/^@/, "") || (/tiktok\.com\/@([\w.-]+)/i.exec(str("author_url"))?.[1] ?? "")
  const title = str("title")
  const id = typeof o.embed_product_id === "string" && /^\d{5,25}$/.test(o.embed_product_id) ? o.embed_product_id : ""
  if (!handle && !title) return { state: "LIMITED", videoId: id }
  return { state: "FOUND", handle, authorName: str("author_name"), title, thumbnailUrl: /^https:\/\//i.test(str("thumbnail_url")) ? str("thumbnail_url") : "" }
}

/** GET the oEmbed answer for a video link. Never throws: offline and errors give FAILED. */
export async function fetchOembed(link: string, opts: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {}): Promise<TiktokLookup> {
  const doFetch = opts.fetchImpl ?? fetch
  try {
    const res = await doFetch(oembedUrl(link), { method: "GET", signal: opts.signal, credentials: "omit", referrerPolicy: "no-referrer" })
    if (!res.ok) return { state: "FAILED" }
    return parseOembed(await res.json())
  } catch (e) {
    if (opts.signal?.aborted) throw e
    return { state: "FAILED" }
  }
}
