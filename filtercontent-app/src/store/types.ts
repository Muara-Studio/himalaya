// Shapes kept in the local store. GraphQL types in src/gql/schema.ts mirror these.

export type Platform = "SHOPEE" | "TIKTOK" | "BOTH"
export type Tier = "NANO" | "MICRO" | "MACRO" | "MEGA"
export type AffiliateStatus = "WAITING" | "APPROVED" | "ACTIVE" | "REJECTED"
export type VideoStatus = "PASSED" | "NEEDS_REVIEW" | "NOT_USED"
export type SampleRoute = "SELLER_CENTER" | "MANUAL"
export type SampleStatus = "REQUESTED" | "APPROVED" | "SHIPPED" | "DELIVERED" | "REJECTED"
export type Role = "TEAM" | "DESHA" | "CREATOR"

export interface Affiliate {
  id: string
  handle: string
  name: string
  city: string
  platform: Platform
  tier: Tier
  followers: number
  agency: string
  status: AffiliateStatus
  submittedMonth: string // "2026-12"
  affiliateCenter: boolean
  followersVerified: boolean
  duplicateOf: string | null // id of the record this one duplicates
  samplesSent: number
  lastSaleDate: string | null // ISO date
  commissionRate: number // percent, e.g. 7
  gmv: number // Rupiah, last 30 days
  orders: number // last 30 days
  decisionReason: string | null
  decidedBy: string | null
  decidedAt: string | null
}

export interface Product {
  id: string
  name: string
  short: string
  variantHashtag: string // e.g. "#himalayaneem"
  bundle: boolean
  shopeeUrlPattern: string // RegExp source
  tiktokUrlPattern: string // RegExp source
  shopeeExample: string
  tiktokExample: string
  registeredLinks: string[] // short links registered in the product table
}

/** PASS: full points. PARTIAL: some points (shown amber). FAIL: no points; a failed required check means Not used. */
export type CheckState = "PASS" | "PARTIAL" | "FAIL"

export interface Check {
  key: string
  label: string
  /** True only at full points (state PASS). */
  pass: boolean
  state: CheckState
  detail: string
  required: boolean
  /** Maximum points. */
  weight: number
  /** Points earned, 0 to weight. */
  points: number
  /** "From the video file" | "From the caption" | "From the link" | "Reviewer" */
  source: string
}

export interface ReviewerChecklist {
  productVisible: boolean | null
  packInFirst3s: boolean | null
  face: "FACE" | "FACELESS" | null
}

export interface Video {
  id: string
  affiliateId: string | null
  fileName: string
  durationSec: number
  width: number
  height: number
  /** Small JPEG dataURLs at 0.5 s, 1.5 s, 2.5 s and the middle. Empty for seeded videos. */
  frames: string[]
  caption: string
  /** The link. For platform BOTH this is the Shopee link. */
  link: string
  /** The TikTok link when platform is BOTH. */
  tiktokLink: string | null
  /** The platform tab chosen at check time. */
  platform: Platform
  commercialToggle: boolean
  productId: string | null
  checks: Check[]
  score: number
  status: VideoStatus
  reviewerChecklist: ReviewerChecklist
  /** Face or faceless from the on-device face detector. Null when it did not run or could not load. */
  faceTag: FaceTag | null
  /** What TikTok oEmbed said about the TikTok video link, when one was looked up. */
  tiktokVideo: TiktokVideo | null
  reviewedBy: string | null
  createdAt: string
}

export interface FaceTag {
  result: "FACE" | "FACELESS"
  framesWithFace: number
  framesChecked: number
}

/** FOUND: oEmbed gave the creator. LIMITED: TikTok answered without the creator or caption. FAILED: TikTok could not be reached. */
export interface TiktokVideo {
  state: "FOUND" | "LIMITED" | "FAILED"
  handle: string | null
  authorName: string | null
  thumbnailUrl: string | null
}

export interface SampleRequest {
  id: string
  affiliateId: string
  skus: string[] // product ids
  route: SampleRoute
  status: SampleStatus
  createdAt: string
  updatedAt: string
  /** Manual shipment only (samples page agent, 16 Dec): delivery address and courier tracking number. Optional, so the seed stays valid. */
  address?: string | null
  tracking?: string | null
}

export interface Activity {
  id: string
  at: string // ISO
  actor: string // "Himalaya team", "Desha 17", "@handle"
  role: Role
  action: string // short verb phrase, e.g. "Approved 12 names"
  detail: string
  targetIds: string[]
}

/** Totals that sit behind the ~300 sample records, so the screens read the contract numbers. */
export interface Counters {
  target: number
  /** Active affiliates not in the sample records, per tier. */
  hiddenActiveByTier: Record<Tier, number>
  /** Per month list totals not in the sample records. */
  hiddenSubmission: Record<string, { total: number; approved: number; rejected: number; waiting: number }>
}

export interface Db {
  version: number
  affiliates: Affiliate[]
  products: Product[]
  videos: Video[]
  samples: SampleRequest[]
  activity: Activity[]
  counters: Counters
  seq: number
}
