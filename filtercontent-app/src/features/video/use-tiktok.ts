// Looks up a pasted TikTok video link. With a link reader (built in since 17 Dec 2026) every video link, full or vt/vm
// short, goes through the reader: it reads the video page and returns the creator, caption, length, frame size, ad flag
// and stats. A full link falls back to oEmbed (GET, CORS *) when the reader fails. Without a reader, vt and vm links
// count as LIMITED straight away: oEmbed answers them with a 400 that has no CORS header (tested 16 Dec 2026).
// Registered product short links are not looked up.
import { useEffect, useState } from "react"
import { normalizeLink } from "@/lib/checks"
import { fetchOembed, tiktokVideoLinkKind, type TiktokLookup } from "@/lib/tiktok"
import { readerUrl, readLink, type ReaderLookup } from "@/lib/link-reader"
import { PRODUCTS } from "@/store/products"

const DEBOUNCE_MS = 350
const TIMEOUT_MS = 12000

const isRegistered = (link: string) => PRODUCTS.some((p) => p.registeredLinks.some((l) => normalizeLink(l) === normalizeLink(link)))

/** Reader first, then oEmbed for a full link. Exported for the bulk check. */
export async function lookupTiktok(url: string, signal?: AbortSignal): Promise<TiktokLookup> {
  const kind = tiktokVideoLinkKind(url)
  if (!kind) return { state: "IDLE" }
  if (readerUrl()) {
    const viaReader = fromReader(await readLink(url, { signal }))
    if (viaReader.state === "FOUND" || kind === "SHORT") return viaReader
    const oembed = await fetchOembed(url, { signal })
    return oembed.state === "FAILED" ? viaReader : oembed
  }
  return kind === "SHORT" ? { state: "LIMITED", videoId: "" } : fetchOembed(url, { signal })
}

export function useTiktokLookup(link: string): TiktokLookup {
  const [lookup, setLookup] = useState<TiktokLookup>({ state: "IDLE" })
  useEffect(() => {
    const url = link.trim()
    const kind = tiktokVideoLinkKind(url)
    if (!kind || isRegistered(url)) { setLookup({ state: "IDLE" }); return }
    if (kind === "SHORT" && !readerUrl()) { setLookup({ state: "LIMITED", videoId: "" }); return }
    setLookup({ state: "LOADING" })
    const ctrl = new AbortController()
    let done = false
    const start = window.setTimeout(() => {
      lookupTiktok(url, ctrl.signal).then((r) => { done = true; setLookup(r) }).catch(() => { /* aborted: a newer link or the timeout took over */ })
    }, DEBOUNCE_MS)
    const timeout = window.setTimeout(() => { if (!done) { ctrl.abort(); setLookup({ state: "FAILED", reason: "The link reader took too long." }) } }, DEBOUNCE_MS + TIMEOUT_MS)
    return () => { window.clearTimeout(start); window.clearTimeout(timeout); ctrl.abort() }
  }, [link])
  return lookup
}

/** The reader's answer for a TikTok link, in the lookup shape the checker uses. The full reading rides along. */
export function fromReader(r: ReaderLookup): TiktokLookup {
  if (r.state === "FAILED") return { state: "FAILED", reason: r.reason }
  if (r.state !== "FOUND") return { state: "FAILED" }
  if (r.reading.kind !== "tiktok-video") return { state: "LIMITED", videoId: "" }
  const { creator, caption, thumbnail, videoId, durationSec } = r.reading
  if (!creator && !caption && !durationSec) return { state: "LIMITED", videoId: videoId ?? "" }
  return { state: "FOUND", handle: creator ?? "", authorName: "", title: caption ?? "", thumbnailUrl: thumbnail ?? "", reading: r.reading }
}
