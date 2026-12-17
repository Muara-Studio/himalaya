// Shared field lists. Use them inside queries: `query { affiliate(id: $id) { ...AffiliateFields } } ${AFFILIATE_FIELDS}`
export const AFFILIATE_FIELDS = /* GraphQL */ `
  fragment AffiliateFields on Affiliate {
    id handle name city platform tier followers agency status submittedMonth
    affiliateCenter followersVerified duplicateOf passesChecks samplesSent lastSaleDate
    commissionRate gmv nmv orders decisionReason decidedBy decidedAt source
    claimedBy { claimId agency claimedAt }
  }
`

export const CHECK_FIELDS = /* GraphQL */ `
  fragment CheckFields on Check { key label pass state detail required weight points source }
`

export const VIDEO_FIELDS = /* GraphQL */ `
  fragment VideoFields on Video {
    id affiliateId fileName durationSec width height frames caption link tiktokLink platform commercialToggle productId
    checks { ...CheckFields } score status reviewedBy createdAt
    reviewerChecklist { productVisible packInFirst3s face }
    faceTag { result framesWithFace framesChecked }
    tiktokVideo { state handle authorName thumbnailUrl }
    fromLink { source durationSec width height isAd views likes }
    affiliate { id handle name tier }
    product { id name short }
  }
  ${CHECK_FIELDS}
`

export const SAMPLE_FIELDS = /* GraphQL */ `
  fragment SampleFields on SampleRequest {
    id affiliateId skus route status createdAt updatedAt address tracking
    affiliate { id handle name tier platform affiliateCenter }
    products { id name short }
  }
`

export const ACTIVITY_FIELDS = /* GraphQL */ `
  fragment ActivityFields on Activity { id at actor role action detail targetIds }
`

export const CLAIM_FIELDS = /* GraphQL */ `
  fragment ClaimFields on Claim {
    id handle profileUrl agency agencySlug claimedAt targetedCampaign targetedAt status conflictWith conflictNote suggestion
    lockMetAt endedAt affiliateId openConflicts
    evidence { id kind fileName dataUrl addedAt addedBy }
    resolution { decision note by at }
  }
`
