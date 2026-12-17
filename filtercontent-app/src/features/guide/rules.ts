// Rule tables for the guide ("How video checks work") and Settings ("Automatic or human").
// Video rules read their numbers from lib/checks.ts, so the tables never drift from the real checks.
import { BRAND_TAG_POINTS, FACE_MIN_FRAMES, FACE_SAMPLE_FRAMES, FULL_SEC, MIN_SEC, MIN_SEC_POINTS, PASS_MARK, RES_FULL_SIDE, RES_ZERO_SIDE, RESTRICTED_WORDS, RULES_ONLY_LINE, SOURCES, WEIGHTS } from "@/lib/checks"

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
  { key: "duration", rule: `Length (${MIN_SEC} s minimum, longer is better)`, detail: `Read from the file. Under ${MIN_SEC} s the video is not used. ${MIN_SEC} s earns ${MIN_SEC_POINTS} points, rising to the full ${WEIGHTS.duration} at ${FULL_SEC} s. Longer videos keep the full ${WEIGHTS.duration}.`, source: SOURCES.file, automatic: true, required: true, weight: WEIGHTS.duration },
  { key: "vertical", rule: "Vertical 9:16", detail: "Height is more than width and the ratio is close to 9:16.", source: SOURCES.file, automatic: true, required: false, weight: WEIGHTS.vertical },
  { key: "resolution", rule: `Resolution (full points at ${RES_FULL_SIDE}p)`, detail: `The short side decides: ${RES_ZERO_SIDE} px or less earns 0, rising to ${WEIGHTS.resolution} at ${RES_FULL_SIDE} px. For example 576 px earns 3 and 720 px earns 5. Downloaded copies are often lower than the original.`, source: SOURCES.file, automatic: true, required: false, weight: WEIGHTS.resolution },
  { key: "link", rule: "Link", detail: "Shopee: a Himalaya product page or a registered short link. TikTok: the creator's own video link, confirmed with TikTok; the yellow-cart product is confirmed from the TikTok Shop affiliate report in the live system. With Both, each link counts 10 points.", source: SOURCES.link, automatic: true, required: true, weight: WEIGHTS.link },
  { key: "hashtags", rule: "Hashtags", detail: `#himalayaid earns ${BRAND_TAG_POINTS} points. The product hashtag, for example #himalayaneem, adds the rest. Tags glued together still count.`, source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.hashtags },
  { key: "mention", rule: "Mention @himalayaid", detail: "Upper or lower case both count, also inside brackets or before a full stop.", source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.mention },
  { key: "words", rule: "No restricted words", detail: `${RESTRICTED_WORDS.map((w) => `"${w.word}"`).join(", ")}. A safer word is suggested. A restricted word holds the video for review.`, source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.words },
  { key: "adLabel", rule: "Ad label", detail: "#ad or #iklan in the caption, or the commercial content toggle is on.", source: SOURCES.caption, automatic: true, required: false, weight: WEIGHTS.adLabel },
  { key: "productVisible", rule: "Product visible", detail: "The reviewer looks at the frame strip.", source: SOURCES.reviewer, automatic: false, required: false, weight: 0 },
  { key: "pack", rule: "Pack shown in the first 3 sec", detail: "Frames at 0.5, 1.5 and 2.5 sec help the reviewer.", source: SOURCES.reviewer, automatic: false, required: false, weight: 0 },
  { key: "faceTag", rule: "Face or faceless tag", detail: `A small face detector looks at ${FACE_SAMPLE_FRAMES} frames in this browser. A face in ${FACE_MIN_FRAMES} or more frames means Face. For reporting only.`, source: SOURCES.faceDetector, automatic: true, required: false, weight: 0 },
  { key: "face", rule: "Face or faceless, confirmed", detail: "Pre-filled from the face detector. The reviewer can change it.", source: SOURCES.reviewer, automatic: false, required: false, weight: 0 },
]

export const SCORE_RULE = `Score out of 100: the points each check earns. Passed at ${PASS_MARK} or more when the length and link checks are met. Under ${MIN_SEC} s or a failed link means Not used. A restricted word means Needs review. ${RULES_ONLY_LINE}`

export interface ProgrammeRule {
  rule: string
  where: string
  automatic: boolean
  detail: string
}

/** Every rule in the Content Filter, and who applies it. */
export const PROGRAMME_RULES: ProgrammeRule[] = [
  { rule: "Followers verified", where: "Monthly list", automatic: true, detail: "Demo rule: 1,000 followers or more and a valid handle." },
  { rule: "Duplicate across agencies", where: "Monthly list, Creator claims", automatic: true, detail: "From the claims table: another agency claimed the username earlier. The row names that agency and the date." },
  { rule: "Creator claim", where: "Creator claims", automatic: true, detail: "The first agency to register a Shopee username and add the creator to its Targeted Campaign owns the commission. A later claim is a Conflict." },
  { rule: "Resolve a claim conflict", where: "Creator claims", automatic: false, detail: "Himalaya team compares time and evidence: keep the first, transfer, or release. Logged." },
  { rule: "Claim lock, 14 days", where: "Creator claims", automatic: true, detail: "No video and no sale within 14 days of the claim: Expired, open for any agency. Logged." },
  { rule: "Albarsha performance fee", where: "Commission, Reports", automatic: true, detail: "Proposed. 10% Mega and Macro, 15% Mid, Micro and Nano, of NMV (completed affiliate orders, AMS report). Charged to Himalaya." },
  { rule: "Affiliate Center access", where: "Monthly list, Samples", automatic: true, detail: "Read from the row Desha 17 uploads." },
  { rule: "Approve or reject a name", where: "Monthly list", automatic: false, detail: "Himalaya team. A rejection needs a reason that Desha 17 sees." },
  { rule: "Tier from followers", where: "Monthly list, Commission", automatic: true, detail: "Nano under 10K, Micro 10K to 100K, Mid 100K to 500K, Macro 500K to 1M, Mega over 1M. Mid is Proposed." },
  { rule: "Video checks", where: "Videos, Creator portal", automatic: true, detail: `Length, format, resolution, link, hashtags, mention, claim words and ad label. ${RULES_ONLY_LINE}` },
  { rule: "Shopee Video link", where: "Videos", automatic: true, detail: "id.shp.ee, shope.ee, s.shopee.co.id and sv.shopee.co.id/share-video links pass. The Himalaya product tag is confirmed from the AMS report in the live system. A link reader fills the caption and creator when it is set." },
  { rule: "Bulk check", where: "Videos", automatic: true, detail: "Rows from a CSV, pasted rows or the row editor. Link and caption checks run now; length, vertical and resolution wait for the file unless the row gives the seconds." },
  { rule: "New creator from a content check", where: "Videos", automatic: false, detail: "A person adds a handle that is not in the database (once per bulk batch). It starts as Waiting, source Added from content check. Logged." },
  { rule: "Reviewer checklist and final call", where: "Videos", automatic: false, detail: "Product visible, pack in the first 3 sec, face or faceless. Passed or not used." },
  { rule: "Sample route", where: "Samples", automatic: true, detail: "Nano goes through Shopee Seller Center. Micro and up are shipped by hand." },
  { rule: "Approve, ship and deliver a sample", where: "Samples", automatic: false, detail: "Himalaya team. A manual shipment needs an address and a tracking number." },
  { rule: "Tier upgrade", where: "Commission", automatic: false, detail: "The demo suggests candidates. A person decides." },
  { rule: "Commission tracking", where: "Commission, Reports", automatic: true, detail: "The rate follows the tier. Shopee and TikTok pay the commission; this demo only tracks it." },
]
