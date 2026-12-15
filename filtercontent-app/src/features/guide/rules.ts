// Rule tables for the guide ("How video checks work") and Settings ("Automatic or human").
// Video rules read their numbers from lib/checks.ts, so the tables never drift from the real checks.
import { MAX_SEC, MIN_SEC, MIN_SHORT_SIDE, PASS_MARK, RESTRICTED_WORDS, SOURCES, WEIGHTS } from "@/lib/checks"

export interface VideoRule {
  key: string
  rule: string
  detail: string
  source: string
  automatic: boolean
  required: boolean
  /** Points out of 100. 0 means not scored. */
  weight: number
}

export const VIDEO_RULES: VideoRule[] = [
  { key: "duration", rule: `Length ${MIN_SEC} to ${MAX_SEC} sec`, detail: "Read from the file when it loads.", source: SOURCES.file, automatic: true, required: true, weight: WEIGHTS.duration },
  { key: "vertical", rule: "Vertical 9:16", detail: "Height is more than width and the ratio is close to 9:16.", source: SOURCES.file, automatic: true, required: false, weight: WEIGHTS.vertical },
  { key: "resolution", rule: "At least 720p", detail: `The short side is ${MIN_SHORT_SIDE} px or more.`, source: SOURCES.file, automatic: true, required: false, weight: WEIGHTS.resolution },
  { key: "link", rule: "Himalaya product link", detail: "Matches a Himalaya product or a registered short link. With Both, the Shopee and TikTok links count 10 points each.", source: SOURCES.link, automatic: true, required: true, weight: WEIGHTS.link },
  { key: "hashtags", rule: "Hashtags", detail: "#himalayaid and the product hashtag, for example #himalayaneem.", source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.hashtags },
  { key: "mention", rule: "Mention @himalayaid", detail: "Upper or lower case both count.", source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.mention },
  { key: "words", rule: "No restricted words", detail: `${RESTRICTED_WORDS.map((w) => `"${w.word}"`).join(", ")}. A safer word is suggested. A restricted word holds the video for review.`, source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.words },
  { key: "adLabel", rule: "Ad label", detail: "#ad or #iklan in the caption, or the commercial content toggle is on.", source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.adLabel },
  { key: "productVisible", rule: "Product visible", detail: "The reviewer looks at the frame strip.", source: SOURCES.reviewer, automatic: false, required: false, weight: 0 },
  { key: "pack", rule: "Pack shown in the first 3 sec", detail: "Frames at 0.5, 1.5 and 2.5 sec help the reviewer.", source: SOURCES.reviewer, automatic: false, required: false, weight: 0 },
  { key: "face", rule: "Face or faceless tag", detail: "For reporting. It does not change the score.", source: SOURCES.reviewer, automatic: false, required: false, weight: 0 },
]

export const SCORE_RULE = `Score out of 100. Passed at ${PASS_MARK} or more when length and link both pass. A failed length or link check means Not used. A restricted word means Needs review.`

export interface ProgrammeRule {
  rule: string
  where: string
  automatic: boolean
  detail: string
}

/** Every rule in the Content Filter, and who applies it. */
export const PROGRAMME_RULES: ProgrammeRule[] = [
  { rule: "Followers verified", where: "Monthly list", automatic: true, detail: "Demo rule: 1,000 followers or more and a valid handle." },
  { rule: "Duplicate across agencies", where: "Monthly list", automatic: true, detail: "The same handle already sits with another agency or an earlier list." },
  { rule: "Affiliate Center access", where: "Monthly list, Samples", automatic: true, detail: "Read from the row Desha 17 uploads." },
  { rule: "Approve or reject a name", where: "Monthly list", automatic: false, detail: "Himalaya team. A rejection needs a reason that Desha 17 sees." },
  { rule: "Tier from followers", where: "Monthly list, Commission", automatic: true, detail: "Nano under 10K, Micro 10K to 100K, Macro 100K to 1M, Mega over 1M." },
  { rule: "Video checks", where: "Videos, Creator portal", automatic: true, detail: "Length, format, link, hashtags, mention, claim words and ad label. No AI." },
  { rule: "Reviewer checklist and final call", where: "Videos", automatic: false, detail: "Product visible, pack in the first 3 sec, face or faceless. Passed or not used." },
  { rule: "Sample route", where: "Samples", automatic: true, detail: "Nano goes through Shopee Seller Center. Micro and up are shipped by hand." },
  { rule: "Approve, ship and deliver a sample", where: "Samples", automatic: false, detail: "Himalaya team. A manual shipment needs an address and a tracking number." },
  { rule: "Tier upgrade", where: "Commission", automatic: false, detail: "The demo suggests candidates. A person decides." },
  { rule: "Commission tracking", where: "Commission, Reports", automatic: true, detail: "The rate follows the tier. Shopee and TikTok pay the commission; this demo only tracks it." },
]
