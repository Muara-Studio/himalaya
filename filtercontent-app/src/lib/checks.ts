// Video checks for the Content Filter. Pure functions, no network. Scoring uses rules only.
// Rules: CONTRACT.md "Video checks". Every check says where it is read from (source). Tested by src/lib/checks.test.ts (npm test).
// Each check has a maximum (weight) and earned points (points). Length, resolution and hashtags can earn part of their points.
import type { Check, CheckState, FaceTag, Platform, Product, VideoStatus } from "../store/types"
import { handleFromVideoLink, tiktokVideoLinkKind, type TiktokLookup } from "./tiktok.ts"
import { FILE_OPTIONAL_NOTE, shopeeVideoIdFromLink, shopeeVideoLinkKind, type LinkMeta, type ReaderLookup } from "./link-reader.ts"
export { LIVE_SYSTEM_NOTE } from "./tiktok.ts"

export const PASS_MARK = 65
/** Under 15 s the video is not used. 15 s earns 8 points, rising in a straight line to the full 20 at 60 s and over. */
export const MIN_SEC = 15
export const FULL_SEC = 60
export const MIN_SEC_POINTS = 8

export const WEIGHTS = { duration: 20, link: 20, vertical: 10, resolution: 10, hashtags: 12, mention: 8, words: 12, adLabel: 8 } as const
/** Resolution by the short side: 360 px or less earns 0, rising in a straight line to the full 10 at 1080 px. */
export const RES_ZERO_SIDE = 360
export const RES_FULL_SIDE = 1080
/** Hashtags: #himalayaid alone earns 8 of 12; the variant hashtag adds the rest. */
export const BRAND_TAG_POINTS = 8
/** Face tag: a face in this many sampled frames or more means "Face". */
export const FACE_MIN_FRAMES = 2
export const FACE_SAMPLE_FRAMES = 8
/** 9:16 is 0.5625. Accept a little crop either way (phones record 9:19.5 too, but those are flagged). */
export const VERTICAL_RATIO = 9 / 16
export const RATIO_TOLERANCE = 0.06

/** Where each rule is read from. The UI shows it next to every check. */
export const SOURCES = { file: "From the video file", caption: "From the caption", link: "From the link", reviewer: "Reviewer", faceDetector: "From the video file (on-device face detector)", tiktok: "From TikTok", shopee: "From Shopee" } as const
/** "From TikTok" or "From Shopee": the length, vertical and resolution read from the link (17 Dec 2026). */
export const linkSource = (m: Pick<LinkMeta, "source">) => (m.source === "TIKTOK" ? SOURCES.tiktok : SOURCES.shopee)

/** The plain line used on every page that explains how scoring works. */
export const RULES_ONLY_LINE = "Scoring uses rules only. The face tag uses a small face detector that runs in this browser."

const stateOf = (points: number, weight: number): CheckState => (points >= weight ? "PASS" : points > 0 ? "PARTIAL" : "FAIL")
/** Builds a scored check: state and pass follow from points and weight. */
function scored(c: Omit<Check, "pass" | "state">, state: CheckState = stateOf(c.points, c.weight)): Check {
  return { ...c, state, pass: state === "PASS" }
}
/** A check that is either met (full points) or not (0). */
const allOrNothing = (ok: boolean, c: Omit<Check, "pass" | "state" | "points">): Check => scored({ ...c, points: ok ? c.weight : 0 })
/** True when the check failed outright. A failed required check means Not used. */
export const isFail = (c: Check) => c.state === "FAIL"

/** Caption as TikTok and Shopee really send it: NFKC, no zero-width characters, full-width # and @ made plain. */
export function normalizeCaption(caption: string): string {
  return caption.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF\u2060]/g, "").replace(/\uFF03/g, "#").replace(/\uFF20/g, "@")
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/**
 * The tag appears anywhere, case-insensitive. Captions glue tags together ("care#himalayaid#neem"), so no character is needed before it.
 * A following letter, digit or underscore blocks the match (#himalayaidn, @himalayaid_x); "." or "#" does not.
 */
export const hasTag = (caption: string, tag: string) => new RegExp(`${escapeRe(tag)}(?![\\p{L}\\p{N}_])`, "iu").test(normalizeCaption(caption))


/** Restricted claim words, each with a safer word to suggest. */
export const RESTRICTED_WORDS: { word: string; pattern: RegExp; suggestion: string }[] = [
  { word: "cures", pattern: /\bcure[sd]?\b/i, suggestion: "helps care for" },
  { word: "removes", pattern: /\bremove[sd]?\b/i, suggestion: "helps reduce the look of" },
  { word: "menyembuhkan", pattern: /\bmenyembuhkan\b/i, suggestion: "membantu merawat" },
  { word: "menghilangkan", pattern: /\bmenghilangkan\b/i, suggestion: "membantu menyamarkan" },
  { word: "antibacterial", pattern: /\banti-?bacterial\b/i, suggestion: "helps keep skin feeling clean" },
  { word: "7 days", pattern: /\b7\s*days?\b/i, suggestion: "with regular use" },
  { word: "before after", pattern: /\bbefore\s*(?:&|and|\/|-|\+)?\s*after\b/i, suggestion: "show the texture or your routine instead" },
]

export type LinkMatch =
  | { ok: true; product: Product; platform: Platform; detail: string }
  | { ok: false; reason: string }

/** Lower case, no protocol, no "www.", no query or hash, no trailing slash. */
export function normalizeLink(link: string): string {
  return link.trim().toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
}


/** Which links a platform tab accepts. */
export type LinkPlatform = "SHOPEE" | "TIKTOK"
const SHOPEE_SHORT = ["shope.ee", "id.shp.ee", "s.shopee.co.id"]
const SHOPEE_HOSTS = ["shopee.co.id", "sv.shopee.co.id", ...SHOPEE_SHORT]
const TIKTOK_SHORT = ["vt.tiktok.com", "vm.tiktok.com"]
export const platformName = (p: Platform) => (p === "SHOPEE" ? "Shopee" : p === "TIKTOK" ? "TikTok" : "Shopee and TikTok")

/** Hints shown in each platform tab of the link and video check. */
export const PLATFORM_HINTS: Record<Platform, string[]> = {
  SHOPEE: [
    "Paste the Shopee Video share link (id.shp.ee, shope.ee, s.shopee.co.id or sv.shopee.co.id/share-video/...), or a shopee.co.id Himalaya product page.",
    "Share links bring 70% of Himalaya's Shopee affiliate sales today.",
    "Nano creators need Affiliate Center access to request samples through Seller Center.",
  ],
  TIKTOK: [
    "Paste the link of the creator's own TikTok video: tiktok.com/@user/video/... or a vt.tiktok.com or vm.tiktok.com short link. The caption and creator come from TikTok.",
    "Pin the product to the yellow cart before you post. The live system confirms it from the TikTok Shop affiliate report.",
    "Turn on the commercial content toggle when you post.",
  ],
  BOTH: [
    "Add one Shopee link and one TikTok video link. Each is checked against its own platform.",
    "Both links must pass for the video to be used.",
  ],
}

/**
 * Finds the Himalaya product a link points to, or says why it does not count.
 * With `only`, the link must belong to that platform (the Shopee or TikTok tab). Without it, either platform is accepted.
 */
export function matchProductLink(link: string, products: Product[], only?: LinkPlatform): LinkMatch {
  const clean = normalizeLink(link)
  if (!clean) return { ok: false, reason: only ? `No ${platformName(only)} link was added.` : "No link was added." }
  const host = clean.split("/")[0]
  const isShopeeHost = SHOPEE_HOSTS.includes(host)
  const isTiktokHost = host.endsWith("tiktok.com")
  if (only === "SHOPEE" && isTiktokHost) return { ok: false, reason: "This is a TikTok link. The Shopee tab needs a Shopee link." }
  if (only === "TIKTOK" && isShopeeHost) return { ok: false, reason: "This is a Shopee link. The TikTok tab needs a TikTok link." }

  // 1. A short link must be registered in the product table.
  if (SHOPEE_SHORT.includes(host) || TIKTOK_SHORT.includes(host)) {
    const product = products.find((p) => p.registeredLinks.some((l) => normalizeLink(l) === clean))
    if (!product) return { ok: false, reason: `${host} short link is not registered to a Himalaya product.` }
    const platform: Platform = TIKTOK_SHORT.includes(host) ? "TIKTOK" : "SHOPEE"
    return { ok: true, product, platform, detail: `Registered ${platformName(platform)} link for ${product.name}.` }
  }

  // 2. A full product URL must match a product pattern of the allowed platform.
  for (const product of products) {
    if (only !== "TIKTOK" && new RegExp(product.shopeeUrlPattern, "i").test(clean)) return { ok: true, product, platform: "SHOPEE", detail: `Shopee product page for ${product.name}.` }
    if (only !== "SHOPEE" && new RegExp(product.tiktokUrlPattern, "i").test(clean)) return { ok: true, product, platform: "TIKTOK", detail: `TikTok Shop product for ${product.name}.` }
  }
  if (host === "shopee.co.id" && clean.includes("himalaya")) return { ok: false, reason: "Himalaya link, but not a product page from the product table." }
  if (host === "shopee.co.id") return { ok: false, reason: "Shopee link to a product that is not Himalaya." }
  if (isTiktokHost) return { ok: false, reason: "TikTok link that is not a registered Himalaya product." }
  return { ok: false, reason: `${host} is not a ${only ? platformName(only) : "Shopee or TikTok"} product link.` }
}

/** Length points: 0 under 15 s, 8 at 15 s, straight line to 20 at 60 s, 20 from 60 s. */
export function durationPoints(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec < MIN_SEC) return 0
  if (durationSec >= FULL_SEC) return WEIGHTS.duration
  return Math.round(MIN_SEC_POINTS + (WEIGHTS.duration - MIN_SEC_POINTS) * (durationSec - MIN_SEC) / (FULL_SEC - MIN_SEC))
}

export function checkDuration(durationSec: number): Check {
  const sec = Math.round(durationSec * 10) / 10
  const known = Number.isFinite(durationSec) && durationSec > 0
  const points = known ? durationPoints(durationSec) : 0
  const detail = !known ? "The video length could not be read."
    : durationSec < MIN_SEC ? `${sec} s. Shorter than ${MIN_SEC} s, so the video is not used.`
    : points < WEIGHTS.duration ? `${sec} s. Longer is better: full points from ${FULL_SEC} s.`
    : `${sec} s. Full points from ${FULL_SEC} s.`
  return scored({ key: "duration", label: `Length (${MIN_SEC} s minimum, longer is better)`, points, detail, required: true, weight: WEIGHTS.duration, source: SOURCES.file })
}

/** Vertical 9:16: taller than wide, and the ratio close to 9:16. */
export function checkVertical(width: number, height: number): Check {
  const known = width > 0 && height > 0
  const ratio = known ? width / height : 0
  const pass = known && height > width && Math.abs(ratio - VERTICAL_RATIO) <= RATIO_TOLERANCE
  const size = known ? `${width} x ${height}` : ""
  const detail = !known ? "The frame size could not be read."
    : width >= height ? `${size}. Landscape or square, not vertical 9:16.`
    : !pass ? `${size}. Vertical, but not close to 9:16.`
    : `${size}. Vertical 9:16.`
  return allOrNothing(pass, { key: "vertical", label: "Vertical 9:16", detail, required: false, weight: WEIGHTS.vertical, source: SOURCES.file })
}

/** Resolution points by the short side: 0 at 360 px or less, straight line to 10 at 1080 px and over. */
export function resolutionPoints(width: number, height: number): number {
  if (!(width > 0 && height > 0)) return 0
  const short = Math.min(width, height)
  if (short <= RES_ZERO_SIDE) return 0
  if (short >= RES_FULL_SIDE) return WEIGHTS.resolution
  return Math.round(WEIGHTS.resolution * (short - RES_ZERO_SIDE) / (RES_FULL_SIDE - RES_ZERO_SIDE))
}

export function checkResolution(width: number, height: number): Check {
  const known = width > 0 && height > 0
  const short = Math.min(width, height)
  const points = resolutionPoints(width, height)
  const detail = !known ? "The frame size could not be read."
    : points >= WEIGHTS.resolution ? `${short} px short side. Full points from ${RES_FULL_SIDE} px.`
    : `${short} px short side. Downloaded copies are often lower than the original.`
  return scored({ key: "resolution", label: `Resolution (full points at ${RES_FULL_SIDE}p)`, points, detail, required: false, weight: WEIGHTS.resolution, source: SOURCES.file })
}

export const TIKTOK_CONFIRMED = "Yellow-cart product is confirmed from the TikTok Shop affiliate report in the live system."
export const SHOPEE_CONFIRMED = "The Himalaya product tag is confirmed from the AMS report in the live system."

/**
 * A link check. Registered product links pass as before. On TikTok, the creator's own video link also passes:
 * tiktok.com/@user/video/<id> or a vt.tiktok.com / vm.tiktok.com short link, confirmed by oEmbed (`tiktok`).
 * A well-formed full video link passes without oEmbed too, with "video not confirmed".
 */
export function checkLink(link: string, products: Product[], only?: LinkPlatform, weight: number = WEIGHTS.link, tiktok?: TiktokLookup | null, shopee?: ReaderLookup | null): Check {
  const match = matchProductLink(link, products, only)
  const base = { key: only ? `link.${only.toLowerCase()}` : "link", label: only ? `${platformName(only)} link` : "Himalaya product link", required: true, weight, source: SOURCES.link }
  if (match.ok) return allOrNothing(true, { ...base, detail: match.detail })
  // Shopee Video share links (17 Dec 2026): a short link or sv.shopee.co.id/share-video/<id>. The product tag comes from AMS.
  const sv = only === "TIKTOK" ? null : shopeeVideoLinkKind(link)
  if (sv) {
    const reading = shopee?.state === "FOUND" ? shopee.reading : null
    if (reading?.kind === "shopee-product") {
      const product = matchProductLink(reading.finalUrl, products, "SHOPEE")
      return allOrNothing(product.ok, { ...base, detail: product.ok ? `${product.detail} Read from the short link.` : product.reason })
    }
    const id = sv === "VIDEO" ? shopeeVideoIdFromLink(link) : reading?.videoId ?? null
    const by = reading?.creator ? ` by @${reading.creator}` : ""
    return allOrNothing(true, { ...base, detail: `Shopee Video link${by}${id ? ` (video ${id})` : ""}. ${SHOPEE_CONFIRMED}` })
  }
  const kind = only === "SHOPEE" ? null : tiktokVideoLinkKind(link)
  if (kind) {
    const state = tiktok?.state ?? "IDLE"
    if (tiktok?.state === "FOUND" && tiktok.handle) return allOrNothing(true, { ...base, detail: `TikTok video by @${tiktok.handle}. ${TIKTOK_CONFIRMED}` })
    if (kind === "FULL") {
      const handle = handleFromVideoLink(link)
      const detail = state === "LOADING" || state === "IDLE" ? `TikTok video link${handle ? ` by @${handle}` : ""}. Asking TikTok to confirm the video.`
        : state === "FOUND" || state === "LIMITED" ? "Link format is valid; video not confirmed (TikTok sent no creator)."
        : "Link format is valid; video not confirmed (offline)."
      return allOrNothing(true, { ...base, detail })
    }
    // A vt or vm short link cannot be resolved in the browser (the redirect has no CORS header).
    return allOrNothing(true, { ...base, detail: "Short link, video not confirmed in this demo." })
  }
  return allOrNothing(false, { ...base, detail: match.reason })
}

/**
 * The link checks for a platform tab. SHOPEE and TIKTOK: one check against that platform's patterns.
 * BOTH: two required checks (Shopee link, TikTok link), the link weight split between them.
 * No platform: one check that accepts either platform (seed data and old callers).
 * `tiktok` is the oEmbed answer for the TikTok link (TikTok tab link, or the second link in Both).
 */
export function checkLinks(platform: Platform | undefined, links: { link: string; tiktokLink?: string | null }, products: Product[], tiktok?: TiktokLookup | null, shopee?: ReaderLookup | null): Check[] {
  if (platform === "BOTH") return [
    checkLink(links.link, products, "SHOPEE", WEIGHTS.link / 2, null, shopee),
    checkLink(links.tiktokLink ?? "", products, "TIKTOK", WEIGHTS.link / 2, tiktok),
  ]
  if (platform === "SHOPEE" || platform === "TIKTOK") {
    // A TikTok tab may receive its link in either field.
    const link = platform === "TIKTOK" && !links.link.trim() && links.tiktokLink ? links.tiktokLink : links.link
    return [checkLink(link, products, platform, WEIGHTS.link, tiktok, shopee)]
  }
  return [checkLink(links.link, products, undefined, WEIGHTS.link, tiktok, shopee)]
}

/** Hashtags: #himalayaid earns 8 of 12, the variant hashtag the other 4. The detail names what is missing. */
export function checkHashtags(caption: string, product: Product | null, products: Product[]): Check {
  const brand = hasTag(caption, "#himalayaid")
  const variants = product ? [product] : products
  const variant = variants.find((p) => hasTag(caption, p.variantHashtag))
  const variantName = product ? product.variantHashtag : "the product hashtag (for example #himalayaneem)"
  const points = (brand ? BRAND_TAG_POINTS : 0) + (variant ? WEIGHTS.hashtags - BRAND_TAG_POINTS : 0)
  const detail = brand && variant ? `#himalayaid and ${variant.variantHashtag} found.`
    : brand ? `#himalayaid found. Add ${variantName} for full points.`
    : variant ? `${variant.variantHashtag} found. Add #himalayaid for full points.`
    : `Missing #himalayaid and ${variantName}.`
  return scored({ key: "hashtags", label: "Hashtags", points, detail, required: false, weight: WEIGHTS.hashtags, source: SOURCES.caption })
}

export function checkMention(caption: string): Check {
  const pass = hasTag(caption, "@himalayaid")
  return allOrNothing(pass, { key: "mention", label: "Mention @himalayaid", detail: pass ? "@himalayaid found." : "Add @himalayaid to the caption.", required: false, weight: WEIGHTS.mention, source: SOURCES.caption })
}

export function findRestrictedWords(caption: string) {
  const clean = normalizeCaption(caption)
  return RESTRICTED_WORDS.filter((r) => r.pattern.test(clean)).map(({ word, suggestion }) => ({ word, suggestion }))
}

export function checkRestrictedWords(caption: string): Check {
  const found = findRestrictedWords(caption)
  return allOrNothing(found.length === 0, {
    key: "words", label: "No restricted words", required: false, weight: WEIGHTS.words, source: SOURCES.caption,
    detail: found.length ? found.map((f) => `"${f.word}": try "${f.suggestion}"`).join(". ") + "." : "No restricted words in the caption.",
  })
}

/** `linkAd`: the platform marks the post as an ad (TikTok isAd). It counts as the commercial content label. */
export function checkAdLabel(caption: string, commercialToggle: boolean, linkAd?: Pick<LinkMeta, "source" | "isAd"> | null): Check {
  const tag = hasTag(caption, "#ad") || hasTag(caption, "#iklan")
  const fromLink = !tag && !commercialToggle && linkAd?.isAd === true
  return allOrNothing(tag || commercialToggle || fromLink, {
    key: "adLabel", label: "Ad label", required: false, weight: WEIGHTS.adLabel, source: fromLink ? linkSource(linkAd!) : SOURCES.caption,
    detail: tag ? "#ad or #iklan found." : commercialToggle ? "Commercial content toggle is on."
      : fromLink ? `${linkAd!.source === "TIKTOK" ? "TikTok" : "Shopee"} marks this post as an ad (commercial content label).`
      : "Add #ad or #iklan, or turn on commercial content.",
  })
}

export interface VideoCheckInput {
  durationSec: number
  width: number
  height: number
  caption: string
  /** The platform tab: SHOPEE, TIKTOK or BOTH. Leave it out to accept either platform. */
  platform?: Platform
  /** The link. In the BOTH tab this is the Shopee link. */
  link: string
  /** The TikTok link in the BOTH tab. */
  tiktokLink?: string | null
  commercialToggle: boolean
  /** The oEmbed answer for the TikTok link, if it was looked up. */
  tiktok?: TiktokLookup | null
  /** The link reader's answer for the Shopee link, if a reader is set. */
  shopee?: ReaderLookup | null
  /**
   * Bulk check without a file (17 Dec 2026): length and resolution wait for the file. A given durationSec still scores
   * the length. Leave it out (or true) for a real file.
   */
  fileAttached?: boolean
  /**
   * What the link reader read (17 Dec 2026). Without a file it scores the length, vertical and resolution ("From TikTok"
   * or "From Shopee"); its ad flag counts as the commercial content label. With a file the file values win, and a
   * different link value is named in the detail.
   */
  fromLink?: LinkMeta | null
}

/** Resolution from the link: the size the platform serves, which is often below the original upload. */
function linkResolution(m: LinkMeta, name: string, source: string): Check {
  const c = checkResolution(m.width!, m.height!)
  const short = Math.min(m.width!, m.height!)
  return { ...c, source, detail: c.points >= WEIGHTS.resolution ? c.detail : `${short} px short side, as ${name} serves it. Full points from ${RES_FULL_SIDE} px.` }
}

export interface VideoCheckResult {
  checks: Check[]
  score: number
  status: VideoStatus
  product: Product | null
  platform: Platform | null
}

/** A file check that cannot run yet (bulk rows without a file). Not scored until the file is attached. */
export const WAITING_DETAIL = "Waiting for the file."
export function waitingCheck(c: Check, detail: string = WAITING_DETAIL): Check {
  return { ...c, state: "WAITING", pass: false, points: 0, detail }
}
export const isWaiting = (c: Check) => c.state === "WAITING"

/** Earned points over the maximum, as a percentage. Checks still waiting for the file are left out until it is attached. */
export function scoreOf(checks: Check[]): number {
  checks = checks.filter((c) => !isWaiting(c))
  const total = checks.reduce((sum, c) => sum + c.weight, 0)
  const got = checks.reduce((sum, c) => sum + Math.min(c.points, c.weight), 0)
  return total ? Math.round((got / total) * 100) : 0
}

/**
 * Required checks failed: NOT_USED. A restricted claim word never passes on its own: NEEDS_REVIEW (BPOM-safe wording).
 * Score at or over the pass mark: PASSED. Otherwise NEEDS_REVIEW.
 */
export function statusOf(checks: Check[], score: number): VideoStatus {
  if (checks.some((c) => c.required && isFail(c))) return "NOT_USED"
  if (checks.some((c) => c.key === "words" && !c.pass)) return "NEEDS_REVIEW"
  // A row checked without its file cannot pass yet. A person attaches the file to finish the checks.
  if (checks.some(isWaiting)) return "NEEDS_REVIEW"
  return score >= PASS_MARK ? "PASSED" : "NEEDS_REVIEW"
}

export function runChecks(input: VideoCheckInput, products: Product[]): VideoCheckResult {
  const only = input.platform === "SHOPEE" || input.platform === "TIKTOK" ? input.platform : input.platform === "BOTH" ? "SHOPEE" : undefined
  const primary = input.platform === "TIKTOK" && !input.link.trim() && input.tiktokLink ? input.tiktokLink : input.link
  const match = matchProductLink(primary, products, only)
  const second = input.platform === "BOTH" ? matchProductLink(input.tiktokLink ?? "", products, "TIKTOK") : null
  const read = input.shopee?.state === "FOUND" && input.shopee.reading.kind === "shopee-product" ? matchProductLink(input.shopee.reading.finalUrl, products, "SHOPEE") : null
  const product = match.ok ? match.product : second?.ok ? second.product : read?.ok ? read.product : null
  const noFile = input.fileAttached === false
  const hasLength = Number.isFinite(input.durationSec) && input.durationSec > 0
  const meta = input.fromLink ?? null
  const from = meta ? linkSource(meta) : null
  const name = meta?.source === "TIKTOK" ? "TikTok" : "Shopee"
  const metaSize = !!(meta?.width && meta.height)
  const waitDetail = meta ? `${name} did not share this. ${FILE_OPTIONAL_NOTE.replace(" (optional)", "")}` : WAITING_DETAIL
  // With a file: the file wins. A link value that differs is named, so a person sees both.
  const both = (c: Check, linkValue: string | null) => (linkValue ? { ...c, detail: `${c.detail} ${name} says ${linkValue}.` } : c)
  const lenDiff = meta?.durationSec && Math.abs(meta.durationSec - input.durationSec) >= 1 ? `${Math.round(meta.durationSec * 10) / 10} s` : null
  const sizeDiff = metaSize && (meta!.width !== input.width || meta!.height !== input.height) ? `${meta!.width} x ${meta!.height}` : null
  const checks = [
    !noFile ? both(checkDuration(input.durationSec), lenDiff)
      : meta?.durationSec ? { ...checkDuration(meta.durationSec), source: from! }
      : hasLength ? checkDuration(input.durationSec)
      : waitingCheck(checkDuration(0), meta ? waitDetail : "Waiting for the file. Add duration_sec or attach the file."),
    !noFile ? both(checkVertical(input.width, input.height), sizeDiff)
      : metaSize ? { ...checkVertical(meta!.width!, meta!.height!), source: from! } : waitingCheck(checkVertical(0, 0), waitDetail),
    !noFile ? both(checkResolution(input.width, input.height), sizeDiff)
      : metaSize ? linkResolution(meta!, name, from!) : waitingCheck(checkResolution(0, 0), waitDetail),
    ...checkLinks(input.platform, input, products, input.tiktok, input.shopee),
    checkHashtags(input.caption, product, products),
    checkMention(input.caption),
    checkRestrictedWords(input.caption),
    checkAdLabel(input.caption, input.commercialToggle, meta),
  ]
  const score = scoreOf(checks)
  const platform = input.platform ?? (match.ok ? match.platform : null)
  return { checks, score, status: statusOf(checks, score), product, platform }
}

/** The reviewer's human checklist as checks, so the UI can list them with the automatic ones. Not part of the score. */
export function reviewerChecks(list: { productVisible: boolean | null; packInFirst3s: boolean | null; face: "FACE" | "FACELESS" | null }): Check[] {
  const item = (key: string, label: string, value: boolean | null, yes: string, no: string): Check =>
    ({ key, label, pass: value === true, state: value === true ? "PASS" : "FAIL", points: 0, detail: value === null ? "Not ticked yet." : value ? yes : no, required: false, weight: 0, source: SOURCES.reviewer })
  return [
    item("productVisible", "Product visible", list.productVisible, "Product is visible.", "Product is not visible."),
    item("packInFirst3s", "Pack shown in first 3 s", list.packInFirst3s, "Pack shown in the first 3 seconds.", "Pack not shown in the first 3 seconds."),
    { key: "face", label: "Face or faceless tag", pass: list.face !== null, state: list.face !== null ? "PASS" : "FAIL", points: 0, detail: list.face === null ? "Not tagged yet." : list.face === "FACE" ? "Tagged: face." : "Tagged: faceless.", required: false, weight: 0, source: SOURCES.reviewer },
  ]
}

/** Face or faceless from the frames the face detector looked at. A tag only: it does not change the score. */
export function faceTagOf(framesWithFace: number, framesChecked: number): FaceTag {
  return { result: framesWithFace >= FACE_MIN_FRAMES ? "FACE" : "FACELESS", framesWithFace, framesChecked }
}
export const faceTagDetail = (t: FaceTag) => `${t.result === "FACE" ? "Face" : "Faceless"}: a face in ${t.framesWithFace} of ${t.framesChecked} frames.`
