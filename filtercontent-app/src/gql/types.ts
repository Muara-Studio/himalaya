// Plain types for query results (what gql() returns). Store types are re-exported for enums.
export type { Platform, Tier, AffiliateStatus, VideoStatus, SampleRoute, SampleStatus, Role, Check, CheckState, ReviewerChecklist, Activity, FaceTag, TiktokVideo } from "@/store/types"
import type { Affiliate as StoreAffiliate, Check, FaceTag, ReviewerChecklist, SampleRoute, SampleStatus, Platform, Tier, TiktokVideo, VideoStatus } from "@/store/types"

export type Affiliate = StoreAffiliate & { passesChecks: boolean; claimedBy: { claimId: string; agency: string; claimedAt: string } | null }

export type { ClaimStatus, ClaimDecision, EvidenceKind, Evidence } from "@/store/types"
import type { Claim as StoreClaim, ClaimDecision } from "@/store/types"
export type Claim = StoreClaim & { agencySlug: string; conflictNote: string | null; suggestion: ClaimDecision | null; openConflicts: number }
export interface Agency {
  id: string; slug: string; name: string; sample: boolean; campaign: string; dashboardUrl: string; owned: number; conflicts: number
}

import type { LinkMeta } from "@/lib/link-reader"

export interface Video {
  id: string; affiliateId: string | null; fileName: string; durationSec: number; width: number; height: number; frames: string[]
  caption: string; link: string; tiktokLink: string | null; platform: Platform; commercialToggle: boolean; productId: string | null
  checks: Check[]; score: number; status: VideoStatus; reviewedBy: string | null; createdAt: string
  reviewerChecklist: ReviewerChecklist
  faceTag: FaceTag | null
  tiktokVideo: TiktokVideo | null
  fromLink: LinkMeta | null
  affiliate: { id: string; handle: string; name: string; tier: Tier } | null
  product: { id: string; name: string; short: string } | null
}

export interface SampleRequest {
  id: string; affiliateId: string; skus: string[]; route: SampleRoute; status: SampleStatus; createdAt: string; updatedAt: string
  address?: string | null; tracking?: string | null
  affiliate: { id: string; handle: string; name: string; tier: Tier; platform: Platform; affiliateCenter: boolean } | null
  products: { id: string; name: string; short: string }[]
}

export interface Stats {
  activeCount: number; target: number; waitingCount: number; currentMonth: string
  videosToReview: number; samplesToApprove: number; sampleRecords: number; openConflicts: number
  byTier: { key: Tier; count: number }[]; byPlatform: { key: Platform; count: number }[]; byAgency: { key: string; count: number }[]
}

export interface Submission {
  month: string; agency: string; total: number; approved: number; rejected: number; waiting: number; waitingPassing: number
  affiliates: Affiliate[]
}
