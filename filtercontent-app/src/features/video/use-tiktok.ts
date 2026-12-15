// Looks up a pasted TikTok video link with oEmbed (GET, CORS *). Registered product short links are not looked up.
// vt.tiktok.com and vm.tiktok.com links are not sent: oEmbed answers them with a 400 that has no CORS header, and the
// redirect to the full link cannot be read by fetch either (tested 16 Dec 2026). They count as LIMITED straight away.
import { useEffect, useState } from "react"
import { normalizeLink } from "@/lib/checks"
import { fetchOembed, tiktokVideoLinkKind, type TiktokLookup } from "@/lib/tiktok"
import { PRODUCTS } from "@/store/products"

const DEBOUNCE_MS = 350
const TIMEOUT_MS = 8000

const isRegistered = (link: string) => PRODUCTS.some((p) => p.registeredLinks.some((l) => normalizeLink(l) === normalizeLink(link)))

export function useTiktokLookup(link: string): TiktokLookup {
  const [lookup, setLookup] = useState<TiktokLookup>({ state: "IDLE" })
  useEffect(() => {
    const url = link.trim()
    const kind = tiktokVideoLinkKind(url)
    if (!kind || isRegistered(url)) { setLookup({ state: "IDLE" }); return }
    if (kind === "SHORT") { setLookup({ state: "LIMITED", videoId: "" }); return }
    setLookup({ state: "LOADING" })
    const ctrl = new AbortController()
    let done = false
    const start = window.setTimeout(() => {
      fetchOembed(url, { signal: ctrl.signal }).then((r) => { done = true; setLookup(r) }).catch(() => { /* aborted: a newer link or the timeout took over */ })
    }, DEBOUNCE_MS)
    const timeout = window.setTimeout(() => { if (!done) { ctrl.abort(); setLookup({ state: "FAILED" }) } }, DEBOUNCE_MS + TIMEOUT_MS)
    return () => { window.clearTimeout(start); window.clearTimeout(timeout); ctrl.abort() }
  }, [link])
  return lookup
}
