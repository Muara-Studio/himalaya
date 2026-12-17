// Reads a pasted Shopee Video link through the link reader (lib/link-reader.ts), when one is set in Settings or at build.
// Without a reader the answer is OFF and the screen asks for the caption and creator by hand.
// Registered product short links are not sent: the product table already knows them.
import { useEffect, useState } from "react"
import { normalizeLink } from "@/lib/checks"
import { readerUrl, readLink, shopeeVideoLinkKind, type ReaderLookup } from "@/lib/link-reader"
import { PRODUCTS } from "@/store/products"

const DEBOUNCE_MS = 350
const TIMEOUT_MS = 12000

export const isRegisteredLink = (link: string) => PRODUCTS.some((p) => p.registeredLinks.some((l) => normalizeLink(l) === normalizeLink(link)))

/** Asks the reader about a link once it stops changing. IDLE for links the reader does not need. */
export function useReaderLookup(link: string, wants: (link: string) => boolean): ReaderLookup {
  const [lookup, setLookup] = useState<ReaderLookup>({ state: "IDLE" })
  useEffect(() => {
    const url = link.trim()
    if (!url || !wants(url)) { setLookup({ state: "IDLE" }); return }
    if (!readerUrl()) { setLookup({ state: "OFF" }); return }
    setLookup({ state: "LOADING" })
    const ctrl = new AbortController()
    let done = false
    const start = window.setTimeout(() => {
      readLink(url, { signal: ctrl.signal }).then((r) => { done = true; setLookup(r) }).catch(() => { /* aborted */ })
    }, DEBOUNCE_MS)
    const timeout = window.setTimeout(() => { if (!done) { ctrl.abort(); setLookup({ state: "FAILED", reason: "The link reader took too long." }) } }, DEBOUNCE_MS + TIMEOUT_MS)
    return () => { window.clearTimeout(start); window.clearTimeout(timeout); ctrl.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link])
  return lookup
}

const wantsShopee = (url: string) => !!shopeeVideoLinkKind(url) && !isRegisteredLink(url)

/** The Shopee Video link (Shopee tab, or the Shopee link in Both). */
export const useShopeeLookup = (link: string) => useReaderLookup(link, wantsShopee)
