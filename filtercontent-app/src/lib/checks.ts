// Video checks for the Content Filter. Pure functions, no AI, no network.
// Rules: CONTRACT.md "Video checks". Every check says where it is read from (source). Tested by src/lib/checks.test.ts (npm test).
import type { Check, Platform, Product, VideoStatus } from "../store/types"

export const PASS_MARK = 65
export const MIN_SEC = 15
export const MAX_SEC = 60

export const WEIGHTS = { duration: 20, link: 20, vertical: 10, resolution: 10, hashtags: 12, mention: 8, words: 12, adLabel: 8 } as const
export const MIN_SHORT_SIDE = 720
/** 9:16 is 0.5625. Accept a little crop either way (phones record 9:19.5 too, but those are flagged). */
export const VERTICAL_RATIO = 9 / 16
export const RATIO_TOLERANCE = 0.06

/** Where each rule is read from. The UI shows it next to every check. */
export const SOURCES = { file: "From the video file", caption: "From the caption", link: "From the link", reviewer: "Reviewer" } as const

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
const SHOPEE_SHORT = ["shope.ee", "id.shp.ee"]
const TIKTOK_SHORT = ["vt.tiktok.com", "vm.tiktok.com"]
export const platformName = (p: Platform) => (p === "SHOPEE" ? "Shopee" : p === "TIKTOK" ? "TikTok" : "Shopee and TikTok")

/** Hints shown in each platform tab of the link and video check. */
export const PLATFORM_HINTS: Record<Platform, string[]> = {
  SHOPEE: [
    "Paste your Shopee share link: a shopee.co.id Himalaya product page, or a shope.ee or id.shp.ee short link from the product table.",
    "Share links bring 70% of Himalaya's Shopee affiliate sales today.",
    "Nano creators need Affiliate Center access to request samples through Seller Center.",
  ],
  TIKTOK: [
    "Paste the TikTok Shop product link or a registered vt.tiktok.com short link.",
    "Pin the product to the yellow cart before you post.",
    "Turn on the commercial content toggle when you post.",
  ],
  BOTH: [
    "Add one Shopee link and one TikTok link. Each is checked against its own platform.",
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
  const isShopeeHost = host === "shopee.co.id" || SHOPEE_SHORT.includes(host)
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

export function checkDuration(durationSec: number): Check {
  const sec = Math.round(durationSec * 10) / 10
  const known = Number.isFinite(durationSec) && durationSec > 0
  const pass = known && durationSec >= MIN_SEC && durationSec <= MAX_SEC
  const detail = !known ? "The video length could not be read."
    : durationSec < MIN_SEC ? `${sec} s. Shorter than ${MIN_SEC} s.`
    : durationSec > MAX_SEC ? `${sec} s. Longer than ${MAX_SEC} s.`
    : `${sec} s. Inside ${MIN_SEC} to ${MAX_SEC} s.`
  return { key: "duration", label: `Length ${MIN_SEC} to ${MAX_SEC} sec`, pass, detail, required: true, weight: WEIGHTS.duration, source: SOURCES.file }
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
  return { key: "vertical", label: "Vertical 9:16", pass, detail, required: false, weight: WEIGHTS.vertical, source: SOURCES.file }
}

/** At least 720p: the short side is 720 px or more. */
export function checkResolution(width: number, height: number): Check {
  const known = width > 0 && height > 0
  const short = Math.min(width, height)
  const pass = known && short >= MIN_SHORT_SIDE
  const detail = !known ? "The frame size could not be read." : pass ? `Short side ${short} px.` : `Short side ${short} px. Needs at least ${MIN_SHORT_SIDE} px.`
  return { key: "resolution", label: "At least 720p", pass, detail, required: false, weight: WEIGHTS.resolution, source: SOURCES.file }
}

export function checkLink(link: string, products: Product[], only?: LinkPlatform, weight: number = WEIGHTS.link): Check {
  const match = matchProductLink(link, products, only)
  return {
    key: only ? `link.${only.toLowerCase()}` : "link",
    label: only ? `Himalaya ${platformName(only)} link` : "Himalaya product link",
    pass: match.ok, detail: match.ok ? match.detail : match.reason, required: true, weight, source: SOURCES.link,
  }
}

/**
 * The link checks for a platform tab. SHOPEE and TIKTOK: one check against that platform's patterns.
 * BOTH: two required checks (Shopee link, TikTok link), the link weight split between them.
 * No platform: one check that accepts either platform (seed data and old callers).
 */
export function checkLinks(platform: Platform | undefined, links: { link: string; tiktokLink?: string | null }, products: Product[]): Check[] {
  if (platform === "BOTH") return [
    checkLink(links.link, products, "SHOPEE", WEIGHTS.link / 2),
    checkLink(links.tiktokLink ?? "", products, "TIKTOK", WEIGHTS.link / 2),
  ]
  if (platform === "SHOPEE" || platform === "TIKTOK") {
    // A TikTok tab may receive its link in either field.
    const link = platform === "TIKTOK" && !links.link.trim() && links.tiktokLink ? links.tiktokLink : links.link
    return [checkLink(link, products, platform)]
  }
  return [checkLink(links.link, products)]
}

const hasTag = (caption: string, tag: string) => new RegExp(`(^|[^\\w#])${tag}(?![\\w])`, "i").test(caption)

export function checkHashtags(caption: string, product: Product | null, products: Product[]): Check {
  const brand = hasTag(caption, "#himalayaid")
  const variants = product ? [product] : products
  const variant = variants.find((p) => hasTag(caption, p.variantHashtag))
  const missing = [!brand && "#himalayaid", !variant && (product ? product.variantHashtag : "the variant hashtag")].filter(Boolean)
  return {
    key: "hashtags", label: "Hashtags", pass: missing.length === 0, required: false, weight: WEIGHTS.hashtags, source: SOURCES.caption,
    detail: missing.length ? `Missing ${missing.join(" and ")}.` : `#himalayaid and ${variant!.variantHashtag} found.`,
  }
}

export function checkMention(caption: string): Check {
  const pass = /(^|[^\w@])@himalayaid(?!\w)/i.test(caption)
  return { key: "mention", label: "Mention @himalayaid", pass, detail: pass ? "@himalayaid found." : "Add @himalayaid to the caption.", required: false, weight: WEIGHTS.mention, source: SOURCES.caption }
}

export function findRestrictedWords(caption: string) {
  return RESTRICTED_WORDS.filter((r) => r.pattern.test(caption)).map(({ word, suggestion }) => ({ word, suggestion }))
}

export function checkRestrictedWords(caption: string): Check {
  const found = findRestrictedWords(caption)
  return {
    key: "words", label: "No restricted words", pass: found.length === 0, required: false, weight: WEIGHTS.words, source: SOURCES.caption,
    detail: found.length ? found.map((f) => `"${f.word}": try "${f.suggestion}"`).join(". ") + "." : "No restricted words in the caption.",
  }
}

export function checkAdLabel(caption: string, commercialToggle: boolean): Check {
  const tag = /(^|[^\w#])#(ad|iklan)(?!\w)/i.test(caption)
  const pass = tag || commercialToggle
  return {
    key: "adLabel", label: "Ad label", pass, required: false, weight: WEIGHTS.adLabel, source: SOURCES.caption,
    detail: tag ? "#ad or #iklan found." : commercialToggle ? "Commercial content toggle is on." : "Add #ad or #iklan, or turn on commercial content.",
  }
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
}

export interface VideoCheckResult {
  checks: Check[]
  score: number
  status: VideoStatus
  product: Product | null
  platform: Platform | null
}

export function scoreOf(checks: Check[]): number {
  const total = checks.reduce((sum, c) => sum + c.weight, 0)
  const got = checks.reduce((sum, c) => sum + (c.pass ? c.weight : 0), 0)
  return total ? Math.round((got / total) * 100) : 0
}

/**
 * Required checks failed: NOT_USED. A restricted claim word never passes on its own: NEEDS_REVIEW (BPOM-safe wording).
 * Score at or over the pass mark: PASSED. Otherwise NEEDS_REVIEW.
 */
export function statusOf(checks: Check[], score: number): VideoStatus {
  if (checks.some((c) => c.required && !c.pass)) return "NOT_USED"
  if (checks.some((c) => c.key === "words" && !c.pass)) return "NEEDS_REVIEW"
  return score >= PASS_MARK ? "PASSED" : "NEEDS_REVIEW"
}

export function runChecks(input: VideoCheckInput, products: Product[]): VideoCheckResult {
  const only = input.platform === "SHOPEE" || input.platform === "TIKTOK" ? input.platform : input.platform === "BOTH" ? "SHOPEE" : undefined
  const primary = input.platform === "TIKTOK" && !input.link.trim() && input.tiktokLink ? input.tiktokLink : input.link
  const match = matchProductLink(primary, products, only)
  const second = input.platform === "BOTH" ? matchProductLink(input.tiktokLink ?? "", products, "TIKTOK") : null
  const product = match.ok ? match.product : second?.ok ? second.product : null
  const checks = [
    checkDuration(input.durationSec),
    checkVertical(input.width, input.height),
    checkResolution(input.width, input.height),
    ...checkLinks(input.platform, input, products),
    checkHashtags(input.caption, product, products),
    checkMention(input.caption),
    checkRestrictedWords(input.caption),
    checkAdLabel(input.caption, input.commercialToggle),
  ]
  const score = scoreOf(checks)
  const platform = input.platform ?? (match.ok ? match.platform : null)
  return { checks, score, status: statusOf(checks, score), product, platform }
}

/** The reviewer's human checklist as checks, so the UI can list them with the automatic ones. Not part of the score. */
export function reviewerChecks(list: { productVisible: boolean | null; packInFirst3s: boolean | null; face: "FACE" | "FACELESS" | null }): Check[] {
  const item = (key: string, label: string, value: boolean | null, yes: string, no: string): Check =>
    ({ key, label, pass: value === true, detail: value === null ? "Not ticked yet." : value ? yes : no, required: false, weight: 0, source: SOURCES.reviewer })
  return [
    item("productVisible", "Product visible", list.productVisible, "Product is visible.", "Product is not visible."),
    item("packInFirst3s", "Pack shown in first 3 s", list.packInFirst3s, "Pack shown in the first 3 seconds.", "Pack not shown in the first 3 seconds."),
    { key: "face", label: "Face or faceless tag", pass: list.face !== null, detail: list.face === null ? "Not tagged yet." : list.face === "FACE" ? "Tagged: face." : "Tagged: faceless.", required: false, weight: 0, source: SOURCES.reviewer },
  ]
}
