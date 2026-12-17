// The link reader: a small server (tools/link-reader/worker.js, not deployed yet) that opens a Shopee or TikTok share link
// and returns the caption, creator and length. Shopee and TikTok short links send no CORS headers, so a web page cannot
// read them itself. Without a reader URL the demo says so and the caption stays manual.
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

/** "Length from Shopee: 11.7 s, check with the file" */
export const lengthNote = (sec: number, from = "Shopee") => `Length from ${from}: ${Math.round(sec * 10) / 10} s, check with the file`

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

/** Checks the reader's JSON answer. Null when it is not a reading. Thumbnails must be https. */
export function parseReading(json: unknown): LinkReading | null {
  if (!json || typeof json !== "object") return null
  const o = json as Record<string, unknown>
  const kind = o.kind === "shopee-video" || o.kind === "shopee-product" || o.kind === "tiktok-video" ? o.kind : null
  const finalUrl = str(o.finalUrl)
  if (!kind || !finalUrl) return null
  const thumb = str(o.thumbnail)
  return {
    platform: kind === "tiktok-video" ? "TIKTOK" : "SHOPEE",
    kind, finalUrl,
    videoId: str(o.videoId),
    creator: str(o.creator)?.replace(/^@/, "") ?? null,
    caption: str(o.caption),
    durationSec: num(o.durationSec),
    likes: num(o.likes),
    thumbnail: thumb && /^https:\/\//i.test(thumb) ? thumb : null,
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
