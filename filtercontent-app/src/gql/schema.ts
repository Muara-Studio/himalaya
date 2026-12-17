// The Content Filter GraphQL schema (CONTRACT.md "GraphQL schema"), executed in the browser by graphql-js.
import { buildSchema } from "graphql"

export const typeDefs = /* GraphQL */ `
  enum Platform { SHOPEE TIKTOK BOTH }
  enum Tier { NANO MICRO MID MACRO MEGA }
  enum AffiliateStatus { WAITING APPROVED ACTIVE REJECTED }
  enum VideoStatus { PASSED NEEDS_REVIEW NOT_USED }
  enum SampleRoute { SELLER_CENTER MANUAL }
  enum SampleStatus { REQUESTED APPROVED SHIPPED DELIVERED REJECTED }
  enum Decision { APPROVE REJECT }
  enum Role { TEAM DESHA CREATOR }
  enum Face { FACE FACELESS }
  "PASS: full points. PARTIAL: some points. FAIL: no points (a failed required check means Not used). WAITING: needs the file (bulk check, 17 Dec)."
  enum CheckState { PASS PARTIAL FAIL WAITING }
  "FOUND: oEmbed gave the creator. LIMITED: TikTok answered without the creator or caption. FAILED: TikTok could not be reached."
  enum TiktokState { FOUND LIMITED FAILED }
  "Claimed: owns the creator. Conflict: another agency claimed earlier. Released: let go by a decision. Expired: no video and no sale in the 14-day lock."
  enum ClaimStatus { CLAIMED CONFLICT RELEASED EXPIRED }
  "KEEP_FIRST: the earlier claim stays. TRANSFER: the later claim owns the creator. RELEASE: both claims are released."
  enum ClaimDecision { KEEP_FIRST TRANSFER RELEASE }
  "CHAT: outreach chat screenshot. SAMPLE_APPROVAL: sample approval screenshot."
  enum EvidenceKind { CHAT SAMPLE_APPROVAL }

  type Evidence {
    id: ID!
    kind: EvidenceKind!
    fileName: String!
    "Small downscaled image as a dataURL, kept in this browser."
    dataUrl: String!
    addedAt: String!
    addedBy: String!
  }

  type ClaimResolution { decision: ClaimDecision! note: String! by: String! at: String! }

  "One agency's claim on a Shopee username. Replaces the shared Google Sheet (16 Dec 2026)."
  type Claim {
    id: ID!
    "Shopee username, lower case, no @."
    handle: String!
    profileUrl: String!
    agency: String!
    agencySlug: String!
    claimedAt: String!
    targetedCampaign: Boolean!
    targetedAt: String
    evidence: [Evidence!]!
    status: ClaimStatus!
    "The earlier claim this one collides with."
    conflictWith: ID
    first: Claim
    "Conflict: claimed by <agency> on <date>. Only while the conflict is open."
    conflictNote: String
    "What the rule says for an open conflict: the first claim in a Targeted Campaign owns the creator."
    suggestion: ClaimDecision
    resolution: ClaimResolution
    "First video or sale inside the 14-day lock."
    lockMetAt: String
    endedAt: String
    affiliateId: ID
    affiliate: Affiliate
    "Every other claim on the same username, oldest first."
    rivals: [Claim!]!
    "Open conflicts where this is the earlier claim."
    openConflicts: Int!
  }

  type Agency {
    id: ID!
    slug: String!
    name: String!
    "True for the neutral sample agencies."
    sample: Boolean!
    "Each agency runs its own Targeted Campaign in Shopee AMS."
    campaign: String!
    "Public dashboard link for the QR code (proof of concept)."
    dashboardUrl: String!
    claims: [Claim!]!
    affiliates: [Affiliate!]!
    "Creators the agency owns now (status Claimed)."
    owned: Int!
    "Open conflicts on either side."
    conflicts: Int!
  }

  type ClaimedBy { claimId: ID! agency: String! claimedAt: String! }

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
    "The earlier claim by another agency, from the claims table. Null when none."
    claimedBy: ClaimedBy
    "True when followers are verified, there is no duplicate, and Affiliate Center access is on."
    passesChecks: Boolean!
    samplesSent: Int!
    lastSaleDate: String
    "Percent. Nano is the current 7%; Micro, Mid, Macro and Mega are Proposed."
    commissionRate: Float!
    "Rupiah, last 30 days. Sample data."
    gmv: Float!
    "Rupiah, last 30 days: completed orders after cancellations and returns (AMS report). Sample data, about 90% of GMV."
    nmv: Float!
    orders: Int!
    decisionReason: String
    decidedBy: String
    decidedAt: String
    "How the record came in: Added from content check for a creator added from a video check. Null for list uploads."
    source: String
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
    "Only rows with this source, for example Added from content check."
    source: String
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

  "What the link reader read from the link (17 Dec 2026). Scores the length, vertical and resolution when there is no file."
  type LinkMeta {
    source: Platform!
    durationSec: Float
    width: Int
    height: Int
    "The platform marks the post as an ad. Counts as the commercial content label."
    isAd: Boolean
    "Small info, not scored."
    views: Float
    likes: Float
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
    fromLink: LinkMeta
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
    "Open claim conflicts."
    openConflicts: Int!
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
    "Records for many handles at once (bulk check). Handles without a record are left out."
    affiliatesByHandles(handles: [String!]!): [Affiliate!]!
    submission(month: String!): Submission!
    "Months that have a list, newest first."
    months: [String!]!
    "platform SHOPEE or TIKTOK also lists BOTH videos. BOTH lists only BOTH."
    videos(status: VideoStatus, platform: Platform, affiliateId: ID): [Video!]!
    video(id: ID!): Video
    sampleRequests(status: SampleStatus, affiliateId: ID): [SampleRequest!]!
    products: [Product!]!
    activity(limit: Int = 20, targetId: ID): [Activity!]!
    claims(status: ClaimStatus, agency: String, handle: String): [Claim!]!
    claim(id: ID!): Claim
    agencies: [Agency!]!
    agency(slug: String!): Agency
  }

  input EvidenceInput { kind: EvidenceKind! fileName: String! dataUrl: String! }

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
    "False for a bulk row without a file: length (unless durationSec is above 0), vertical and resolution wait for the file."
    fileAttached: Boolean = true
    faceTag: FaceTagInput
    "The oEmbed answer for the TikTok link, if it was looked up. Used by the TikTok link check."
    tiktokVideo: TiktokVideoInput
    "What the link reader read. With fileAttached false it scores the length, vertical and resolution."
    fromLink: LinkMetaInput
  }

  input LinkMetaInput {
    source: Platform!
    durationSec: Float
    width: Int
    height: Int
    isAd: Boolean
    views: Float
    likes: Float
  }

  "A creator who is not in the database yet, added from a video check (17 Dec 2026). Status WAITING."
  input NewCreatorInput {
    handle: String!
    platform: Platform!
    "Optional. Sets the tier. Left out: Nano, followers not verified."
    followers: Int
    "Desha 17, Agency B (sample), Agency C (sample) or No agency."
    agency: String
  }

  "The file for a video that was checked without one (bulk check). The file checks run again."
  input VideoFileInput {
    fileName: String!
    durationSec: Float!
    width: Int!
    height: Int!
    frames: [String!] = []
    faceTag: FaceTagInput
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
    "Bulk check (17 Dec 2026): runs the checks for every row and stores each video. One activity entry."
    checkVideos(inputs: [VideoInput!]!): [Video!]!
    "Attaches the file to a video checked without one, and runs the checks again."
    attachVideoFile(id: ID!, file: VideoFileInput!): Video!
    "Adds a creator who is not in the database, from a video check. Status WAITING, source Added from content check. An existing handle is returned as it is."
    addCreator(input: NewCreatorInput!): Affiliate!
    "addCreator for many rows (bulk check), confirmed once. One activity entry."
    addCreators(inputs: [NewCreatorInput!]!): [Affiliate!]!
    "Reviewer checklist and, optionally, a final decision (PASSED or NOT_USED)."
    reviewVideo(id: ID!, checklist: ChecklistInput, decision: VideoStatus): Video!
    requestSample(affiliateId: ID!, skus: [String!]!): SampleRequest!
    "address and tracking are for manual shipments; SHIPPED on a MANUAL request needs both (samples page agent, 16 Dec)."
    updateSample(id: ID!, status: SampleStatus!, address: String, tracking: String): SampleRequest!
    "Moves a creator one or more tiers up and sets that tier's commission. Logged. (commission page agent, 16 Dec)"
    upgradeTier(affiliateId: ID!, tier: Tier!, reason: String): Affiliate!
    "Creator sign-up in the portal. Creates a WAITING record for the current month. affiliateCenter: added 16 Dec by the videos/creator agent (sign-up form field). Optional; left out, Shopee sign-ups count as on."
    signUpCreator(handle: String!, name: String!, platform: Platform!, followers: Int!, affiliateCenter: Boolean): Affiliate!
    "Registers a claim. An agency claims for itself; the Himalaya team names the agency. A later claim on a claimed username is a Conflict."
    claimCreator(handle: String!, agency: String, targetedCampaign: Boolean, profileUrl: String, evidence: EvidenceInput): Claim!
    markTargetedCampaign(id: ID!): Claim!
    addClaimEvidence(id: ID!, kind: EvidenceKind!, fileName: String!, dataUrl: String!): Claim!
    "Himalaya team only. Returns the earlier and the later claim."
    resolveClaim(id: ID!, decision: ClaimDecision!, note: String): [Claim!]!
    resetDemo: Boolean!
  }
`

export const schema = buildSchema(typeDefs)
