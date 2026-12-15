// The Content Filter GraphQL schema (CONTRACT.md "GraphQL schema"), executed in the browser by graphql-js.
import { buildSchema } from "graphql"

export const typeDefs = /* GraphQL */ `
  enum Platform { SHOPEE TIKTOK BOTH }
  enum Tier { NANO MICRO MACRO MEGA }
  enum AffiliateStatus { WAITING APPROVED ACTIVE REJECTED }
  enum VideoStatus { PASSED NEEDS_REVIEW NOT_USED }
  enum SampleRoute { SELLER_CENTER MANUAL }
  enum SampleStatus { REQUESTED APPROVED SHIPPED DELIVERED REJECTED }
  enum Decision { APPROVE REJECT }
  enum Role { TEAM DESHA CREATOR }
  enum Face { FACE FACELESS }
  "PASS: full points. PARTIAL: some points. FAIL: no points (a failed required check means Not used)."
  enum CheckState { PASS PARTIAL FAIL }
  "FOUND: oEmbed gave the creator. LIMITED: TikTok answered without the creator or caption. FAILED: TikTok could not be reached."
  enum TiktokState { FOUND LIMITED FAILED }

  type Activity {
    id: ID!
    at: String!
    actor: String!
    role: Role!
    action: String!
    detail: String!
    targetIds: [ID!]!
  }

  type Affiliate {
    id: ID!
    handle: String!
    name: String!
    city: String!
    platform: Platform!
    tier: Tier!
    followers: Int!
    agency: String!
    status: AffiliateStatus!
    submittedMonth: String!
    affiliateCenter: Boolean!
    followersVerified: Boolean!
    "Id of the record this one duplicates (another agency or an earlier list)."
    duplicateOf: ID
    duplicate: Affiliate
    "True when followers are verified, there is no duplicate, and Affiliate Center access is on."
    passesChecks: Boolean!
    samplesSent: Int!
    lastSaleDate: String
    "Percent. Nano is the current 7%; Micro, Macro and Mega are Proposed."
    commissionRate: Float!
    "Rupiah, last 30 days. Sample data."
    gmv: Float!
    orders: Int!
    decisionReason: String
    decidedBy: String
    decidedAt: String
    videos: [Video!]!
    sampleRequests: [SampleRequest!]!
    activity: [Activity!]!
  }

  type AffiliatePage {
    items: [Affiliate!]!
    "Matching sample records."
    total: Int!
    page: Int!
    pageSize: Int!
    pages: Int!
  }

  input AffiliateFilter {
    tier: Tier
    platform: Platform
    agency: String
    status: AffiliateStatus
    month: String
    "Only rows that fail at least one automatic check (true) or pass all (false)."
    failsChecks: Boolean
  }

  type Submission {
    month: String!
    agency: String!
    "Totals include names outside the sample records."
    total: Int!
    approved: Int!
    rejected: Int!
    waiting: Int!
    "Waiting rows in the sample records that pass every automatic check."
    waitingPassing: Int!
    "Sample records in this list."
    affiliates: [Affiliate!]!
  }

  type Check {
    key: String!
    label: String!
    pass: Boolean!
    detail: String!
    required: Boolean!
    "Maximum points."
    weight: Int!
    "Points earned, 0 to weight. The score adds these up."
    points: Int!
    state: CheckState!
    "From the video file, From the caption, From the link, or Reviewer."
    source: String!
  }

  "Face or faceless from the on-device face detector. A tag only, not scored."
  type FaceTag {
    result: Face!
    framesWithFace: Int!
    framesChecked: Int!
  }

  "What TikTok oEmbed said about the TikTok video link."
  type TiktokVideo {
    state: TiktokState!
    handle: String
    authorName: String
    thumbnailUrl: String
  }

  type ReviewerChecklist {
    productVisible: Boolean
    packInFirst3s: Boolean
    face: Face
  }

  type Video {
    id: ID!
    affiliateId: ID
    affiliate: Affiliate
    fileName: String!
    durationSec: Float!
    width: Int!
    height: Int!
    "Reviewer frame strip: small JPEG dataURLs at 0.5 s, 1.5 s, 2.5 s and the middle."
    frames: [String!]!
    caption: String!
    "The link. For platform BOTH this is the Shopee link."
    link: String!
    "The TikTok link when platform is BOTH."
    tiktokLink: String
    "The platform tab chosen at check time."
    platform: Platform!
    commercialToggle: Boolean!
    productId: ID
    product: Product
    checks: [Check!]!
    score: Int!
    status: VideoStatus!
    reviewerChecklist: ReviewerChecklist!
    "From the on-device face detector. Null when it did not run. The reviewer checklist pre-fills face or faceless from it."
    faceTag: FaceTag
    tiktokVideo: TiktokVideo
    reviewedBy: String
    createdAt: String!
  }

  type SampleRequest {
    id: ID!
    affiliateId: ID!
    affiliate: Affiliate
    skus: [String!]!
    products: [Product!]!
    route: SampleRoute!
    status: SampleStatus!
    createdAt: String!
    updatedAt: String!
    "Manual shipment: delivery address and tracking number (samples page agent, 16 Dec)."
    address: String
    tracking: String
  }

  type Count {
    key: String!
    count: Int!
  }

  type Stats {
    "Active affiliates, all records (6,912 in the seed)."
    activeCount: Int!
    target: Int!
    "Active affiliates per tier, all records."
    byTier: [Count!]!
    "Sample records per platform."
    byPlatform: [Count!]!
    "Sample records per agency."
    byAgency: [Count!]!
    "Names waiting for a decision in the current month list, all records."
    waitingCount: Int!
    currentMonth: String!
    videosToReview: Int!
    samplesToApprove: Int!
    sampleRecords: Int!
  }

  type Product {
    id: ID!
    name: String!
    short: String!
    bundle: Boolean!
    variantHashtag: String!
    shopeeUrlPattern: String!
    tiktokUrlPattern: String!
    shopeeExample: String!
    tiktokExample: String!
  }

  type Query {
    stats: Stats!
    affiliates(filter: AffiliateFilter, search: String, page: Int = 1, pageSize: Int = 25): AffiliatePage!
    affiliate(id: ID!): Affiliate
    affiliateByHandle(handle: String!): Affiliate
    submission(month: String!): Submission!
    "Months that have a list, newest first."
    months: [String!]!
    "platform SHOPEE or TIKTOK also lists BOTH videos. BOTH lists only BOTH."
    videos(status: VideoStatus, platform: Platform, affiliateId: ID): [Video!]!
    video(id: ID!): Video
    sampleRequests(status: SampleStatus, affiliateId: ID): [SampleRequest!]!
    products: [Product!]!
    activity(limit: Int = 20, targetId: ID): [Activity!]!
  }

  input AffiliateRowInput {
    handle: String!
    name: String
    platform: Platform
    followers: Int!
    city: String
    affiliateCenter: Boolean
  }

  input ChecklistInput {
    productVisible: Boolean
    packInFirst3s: Boolean
    face: Face
  }

  input VideoInput {
    affiliateId: ID
    fileName: String!
    durationSec: Float!
    width: Int!
    height: Int!
    frames: [String!] = []
    caption: String!
    "The platform tab. SHOPEE and TIKTOK check against that platform only. BOTH needs link (Shopee) and tiktokLink."
    platform: Platform!
    link: String!
    tiktokLink: String
    commercialToggle: Boolean = false
    faceTag: FaceTagInput
    "The oEmbed answer for the TikTok link, if it was looked up. Used by the TikTok link check."
    tiktokVideo: TiktokVideoInput
  }

  input FaceTagInput {
    result: Face!
    framesWithFace: Int!
    framesChecked: Int!
  }

  input TiktokVideoInput {
    state: TiktokState!
    handle: String
    authorName: String
    thumbnailUrl: String
  }

  type Mutation {
    "Desha 17 uploads a CSV or pastes rows. Checks run per row."
    submitList(month: String!, rows: [AffiliateRowInput!]!): Submission!
    decideAffiliates(ids: [ID!]!, decision: Decision!, reason: String): [Affiliate!]!
    "Runs the video checks and stores the video."
    checkVideo(input: VideoInput!): Video!
    "Reviewer checklist and, optionally, a final decision (PASSED or NOT_USED)."
    reviewVideo(id: ID!, checklist: ChecklistInput, decision: VideoStatus): Video!
    requestSample(affiliateId: ID!, skus: [String!]!): SampleRequest!
    "address and tracking are for manual shipments; SHIPPED on a MANUAL request needs both (samples page agent, 16 Dec)."
    updateSample(id: ID!, status: SampleStatus!, address: String, tracking: String): SampleRequest!
    "Moves a creator one or more tiers up and sets that tier's commission. Logged. (commission page agent, 16 Dec)"
    upgradeTier(affiliateId: ID!, tier: Tier!, reason: String): Affiliate!
    "Creator sign-up in the portal. Creates a WAITING record for the current month. affiliateCenter: added 16 Dec by the videos/creator agent (sign-up form field). Optional; left out, Shopee sign-ups count as on."
    signUpCreator(handle: String!, name: String!, platform: Platform!, followers: Int!, affiliateCenter: Boolean): Affiliate!
    resetDemo: Boolean!
  }
`

export const schema = buildSchema(typeDefs)
