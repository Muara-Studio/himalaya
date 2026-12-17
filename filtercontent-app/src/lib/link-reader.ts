// The link reader: a small server (tools/link-reader/worker.js, live since 17 Dec 2026) that opens a Shopee or TikTok link
// and returns the caption, creator, length and (TikTok) the frame size, the ad flag and the stats. Shopee and TikTok send
// no CORS headers, so a web page cannot read them itself. Without a reader URL the demo says so and the caption stays manual.
// With a reading, the length, vertical and resolution checks are scored from the link, without the file (17 Dec 2026).
// Pure helpers plus one fetch. Tested by src/lib/link-reader.test.ts (npm test).

export type ReaderKind = "shopee-video" | "shopee-product" | "tiktok-video"

/** What the reader returns for one link. */
export interface LinkReading {
  platform: "SHOPEE" | "TIKTOK"
  kind: ReaderKind
  finalUrl: string
  videoId: string | null
  creator: string | null
  caption: string | null
  durationSec: number | null
  likes: number | null
  thumbnail: string | null
  /** Frame size from the platform. TikTok gives it; Shopee did not on 17 Dec 2026. */
  width: number | null
  height: number | null
  /** TikTok's quality name, for example "540p". */
  ratio: string | null
  /** TikTok marks the post as an ad (the commercial content label). */
  isAd: boolean | null
  createTime: string | null
  /** Small info only, never scored. */
  stats: LinkStats | null
}

export interface LinkStats { views: number | null; likes: number | null; comments: number | null; shares: number | null }

/** What the link says about the video file: scored when there is no file, compared with the file when there is one. */
export interface LinkMeta {
  source: "TIKTOK" | "SHOPEE"
  durationSec: number | null
  width: number | null
  height: number | null
  isAd: boolean | null
  views: number | null
  likes: number | null
}

/** The link facts from a reading. Null when the reading has nothing the checks can use. */
export function metaOf(r: LinkReading | null | undefined): LinkMeta | null {
  if (!r || r.kind === "shopee-product") return null
  const m: LinkMeta = {
    source: r.platform, durationSec: r.durationSec, width: r.width, height: r.height, isAd: r.isAd,
    views: r.stats?.views ?? null, likes: r.stats?.likes ?? r.likes,
  }
  return m.durationSec || (m.width && m.height) || m.isAd !== null ? m : null
}

/** "138 s, 576 x 1024 (540p)" from the link facts. */
export function metaLine(m: LinkMeta, ratio?: string | null): string {
  const parts: string[] = []
  if (m.durationSec) parts.push(`${Math.round(m.durationSec * 10) / 10} s`)
  if (m.width && m.height) parts.push(`${m.width} x ${m.height}${ratio ? ` (${ratio})` : ""}`)
  return parts.join(", ")
}

export type ReaderLookup =
  | { state: "IDLE" }
  /** No reader URL is set: the browser cannot read the link. */
  | { state: "OFF" }
  | { state: "LOADING" }
  | { state: "FOUND"; reading: LinkReading }
  | { state: "FAILED"; reason: string }

/** localStorage key (with the demo's "hcf:" prefix) for the Settings field "Link reader URL". */
export const READER_STORAGE_KEY = "hcf:link-reader-url"

export const READER_OFF_NOTE = "Shopee does not let a web page read this link directly. In the live system our link reader fills the caption and creator. Paste them here for now."

/** Shown when the link reader could not read the link. The manual flow stays. */
export const READER_FAILED_NOTE = "Could not read this link. Paste the caption and pick the video file."
/** The face tag and the frame strip read the file. They never block the score. */
export const FILE_OPTIONAL_NOTE = "Upload the file to add the face tag and frames (optional)."

const SHOPEE_SHORT_HOSTS = ["id.shp.ee", "shope.ee", "s.shopee.co.id"]

const hostAndPath = (link: string) => {
  const clean = link.trim().replace(/^[a-z]+:\/\//i, "")
  const [host = "", path = ""] = clean.split(/\/(.*)/s)
  return { host: host.toLowerCase().replace(/^www\./, ""), path }
}

/** SHORT: id.shp.ee, shope.ee or s.shopee.co.id. VIDEO: sv.shopee.co.id/share-video/<id>. Otherwise null. */
export function shopeeVideoLinkKind(link: string): "SHORT" | "VIDEO" | null {
  const { host, path } = hostAndPath(link)
  if (SHOPEE_SHORT_HOSTS.includes(host) && /^[a-z0-9]{3,}/i.test(path)) return "SHORT"
  if (host === "sv.shopee.co.id" && /^share-video\/[A-Za-z0-9_\-=%+]{6,}/.test(path)) return "VIDEO"
  return null
}

/** The video id in a pasted sv.shopee.co.id/share-video/<id> link. */
export function shopeeVideoIdFromLink(link: string): string | null {
  const m = /sv\.shopee\.co\.id\/share-video\/([A-Za-z0-9_\-=%+]{6,80})/i.exec(link)
  if (!m) return null
  try { return decodeURIComponent(m[1]) } catch { return m[1] }
}

const env = (): string => {
  try { return ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_LINK_READER_URL ?? "").trim() } catch { return "" }
}

/** The reader URL saved in Settings, without the build value. */
export function savedReaderUrl(): string {
  try { const raw = globalThis.localStorage?.getItem(READER_STORAGE_KEY); return raw ? String(JSON.parse(raw) ?? "").trim() : "" } catch { return "" }
}

export function saveReaderUrl(url: string) {
  try {
    const v = url.trim()
    if (v) globalThis.localStorage?.setItem(READER_STORAGE_KEY, JSON.stringify(v))
    else globalThis.localStorage?.removeItem(READER_STORAGE_KEY)
  } catch { /* private mode: keep the build value */ }
}

/** Settings first, then the build value (VITE_LINK_READER_URL). Empty when there is no reader. */
export function readerUrl(): string {
  return savedReaderUrl() || env()
}

/** Only http(s) reader URLs are used. */
export function validReaderUrl(url: string): boolean {
  try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:" } catch { return false }
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null)
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null)
const side = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v < 100000 ? v : null)
function statsOf(v: unknown): LinkStats | null {
  if (!v || typeof v !== "object") return null
  const o = v as Record<string, unknown>
  const s = { views: num(o.views), likes: num(o.likes), comments: num(o.comments), shares: num(o.shares) }
  return Object.values(s).some((x) => x !== null) ? s : null
}

/** Checks the reader's JSON answer. Null when it is not a reading. Thumbnails must be https. */
export function parseReading(json: unknown): LinkReading | null {
  if (!json || typeof json !== "object") return null
  const o = json as Record<string, unknown>
  const kind = o.kind === "shopee-video" || o.kind === "shopee-product" || o.kind === "tiktok-video" ? o.kind : null
  const finalUrl = str(o.finalUrl)
  if (!kind || !finalUrl) return null
  const thumb = str(o.thumbnail)
  const width = side(o.width), height = side(o.height)
  return {
    platform: kind === "tiktok-video" ? "TIKTOK" : "SHOPEE",
    kind, finalUrl,
    videoId: str(o.videoId),
    creator: str(o.creator)?.replace(/^@/, "") ?? null,
    caption: str(o.caption),
    durationSec: num(o.durationSec),
    likes: num(o.likes),
    thumbnail: thumb && /^https:\/\//i.test(thumb) ? thumb : null,
    width: width && height ? width : null,
    height: width && height ? height : null,
    ratio: str(o.ratio),
    isAd: typeof o.isAd === "boolean" ? o.isAd : null,
    createTime: str(o.createTime),
    stats: statsOf(o.stats),
  }
}

/** Asks the reader about one link. Never throws (except on abort): no reader gives OFF, errors give FAILED. */
export async function readLink(link: string, opts: { reader?: string; signal?: AbortSignal; fetchImpl?: typeof fetch } = {}): Promise<ReaderLookup> {
  const reader = (opts.reader ?? readerUrl()).trim()
  if (!reader || !validReaderUrl(reader)) return { state: "OFF" }
  const doFetch = opts.fetchImpl ?? fetch
  try {
    const u = new URL(reader)
    u.searchParams.set("url", link.trim())
    const res = await doFetch(u.toString(), { method: "GET", signal: opts.signal, credentials: "omit", referrerPolicy: "no-referrer" })
    const body = await res.json().catch(() => null)
    if (!res.ok) return { state: "FAILED", reason: str((body as Record<string, unknown> | null)?.error) ?? `The link reader answered ${res.status}.` }
    const reading = parseReading(body)
    return reading ? { state: "FOUND", reading } : { state: "FAILED", reason: "The link reader sent an answer the demo cannot read." }
  } catch (e) {
    if (opts.signal?.aborted) throw e
    return { state: "FAILED", reason: "The link reader could not be reached." }
  }
}
