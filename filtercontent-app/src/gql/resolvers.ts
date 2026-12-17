// Resolvers for every query and mutation in schema.ts, over the local store.
// buildSchema resolvers: a root function gets (args, context). Nested fields that need a lookup
// are added as functions by the view helpers below (graphql-js calls them).
import { isFail, runChecks } from "@/lib/checks"
import type { TiktokLookup } from "@/lib/tiktok"
import type { LinkMeta } from "@/lib/link-reader"
import { monthLabel, TIERS } from "@/lib/format"
import { CURRENT_MONTH, COMMISSION, AGENCY, CONTENT_CHECK_SOURCE, NO_AGENCY, tierFor } from "@/store/seed"
import { decide, firstActivityInLock, isActive, LOCK_DAYS, lockEnds, normHandle, profileUrl, rivalClaim, shouldExpire, suggestDecision } from "@/lib/claims"
import { getDb, logActivity, mutate, nextId, resetDb } from "@/store/store"
import type { Affiliate, AffiliateStatus, Claim, ClaimDecision, ClaimStatus, Db, EvidenceKind, FaceTag, Platform, Role, SampleRequest, SampleStatus, Tier, TiktokVideo, Video, VideoStatus } from "@/store/types"

export interface GqlContext {
  role: Role
  /** Shown in the activity log: "Himalaya team", "Desha 17", or "@handle". */
  actor: string
}

const fmt = (n: number) => n.toLocaleString("en-US")

/** The claims table decides "duplicate across agencies": another agency claimed this handle earlier (16 Dec 2026). */
export const rivalFor = (db: Db, a: Affiliate) => rivalClaim(db.claims ?? [], a.handle, a.agency)
export const passesChecks = (a: Affiliate, db: Db = getDb()) => a.followersVerified && !a.duplicateOf && !rivalFor(db, a) && a.affiliateCenter
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
const conflictNote = (first: Claim) => `Conflict: claimed by ${first.agency} on ${shortDate(first.claimedAt)}`

/** Expires Claimed claims whose 14-day lock ended with no video and no sale, and logs each one. Runs before claim reads. */
export function sweepClaims() {
  const db = getDb()
  const now = Date.now()
  const dates = (c: Claim) => {
    const recs = db.affiliates.filter((a) => a.handle === c.handle)
    return [...recs.map((a) => a.lastSaleDate), ...db.videos.filter((v) => recs.some((a) => a.id === v.affiliateId)).map((v) => v.createdAt)]
  }
  const met = db.claims.filter((c) => isActive(c) && !c.lockMetAt).map((c) => [c, firstActivityInLock(c, dates(c))] as const).filter(([, d]) => d)
  const expire = db.claims.filter((c) => !met.some(([m]) => m === c) && shouldExpire(c, now))
  if (!met.length && !expire.length) return
  mutate((draft) => {
    met.forEach(([c, d]) => { c.lockMetAt = d })
    expire.forEach((c) => {
      c.status = "EXPIRED"
      c.endedAt = lockEnds(c)
      logActivity(draft, { actor: "Himalaya Hub", role: "TEAM", action: `Claim on @${c.handle} expired`, detail: `${c.agency}: no video and no sale within ${LOCK_DAYS} days. Open for any agency.`, targetIds: [c.id, ...(c.affiliateId ? [c.affiliateId] : [])] })
    })
  })
}

function claimView(c: Claim) {
  const db = getDb()
  const first = c.conflictWith ? db.claims.find((x) => x.id === c.conflictWith) ?? null : null
  return {
    ...c,
    conflictNote: c.status === "CONFLICT" && first ? conflictNote(first) : null,
    agencySlug: db.agencies.find((a) => a.name === c.agency)?.slug ?? "",
    first: () => (first ? claimView(first) : null),
    suggestion: () => (c.status === "CONFLICT" && first ? suggestDecision(first, c) : null),
    rivals: () => db.claims.filter((x) => x.id !== c.id && x.handle === c.handle).sort((a, b) => a.claimedAt.localeCompare(b.claimedAt)).map(claimView),
    openConflicts: () => db.claims.filter((x) => x.status === "CONFLICT" && x.conflictWith === c.id).length,
    affiliate: () => { const a = db.affiliates.find((x) => x.id === c.affiliateId); return a ? affiliateView(a) : null },
  }
}

const PUBLIC_BASE = "https://muara-studio.github.io/himalaya/filtercontent/"
function agencyView(name: string) {
  const db = getDb()
  const ag = db.agencies.find((a) => a.name === name)!
  return {
    ...ag,
    dashboardUrl: `${PUBLIC_BASE}#/agency/${ag.slug}`,
    claims: () => db.claims.filter((c) => c.agency === name).sort((a, b) => b.claimedAt.localeCompare(a.claimedAt)).map(claimView),
    affiliates: () => db.affiliates.filter((a) => a.agency === name).map(affiliateView),
    owned: () => db.claims.filter((c) => c.agency === name && c.status === "CLAIMED").length,
    conflicts: () => db.claims.filter((c) => c.status === "CONFLICT" && (c.agency === name || db.claims.find((f) => f.id === c.conflictWith)?.agency === name)).length,
  }
}

/** Creates one claim for an agency. Skips when the agency already holds an active claim. Conflict when another agency is earlier. */
function addClaim(db: Db, input: { handle: string; agency: string; at: string; targetedCampaign: boolean; affiliateId?: string | null; profileUrl?: string | null }) {
  const handle = normHandle(input.handle)
  const own = db.claims.find((c) => c.handle === handle && c.agency === input.agency && isActive(c))
  if (own) return { claim: own, created: false }
  const first = rivalClaim(db.claims, handle, input.agency)
  const claim: Claim = {
    id: nextId(db, "clm"), handle, profileUrl: input.profileUrl?.trim() || profileUrl(handle), agency: input.agency, claimedAt: input.at,
    targetedCampaign: input.targetedCampaign, targetedAt: input.targetedCampaign ? input.at : null, evidence: [],
    status: first ? "CONFLICT" : "CLAIMED", conflictWith: first?.id ?? null, resolution: null, lockMetAt: null, endedAt: null,
    affiliateId: input.affiliateId ?? null,
  }
  db.claims.unshift(claim)
  return { claim, created: true, first }
}

// ---------- views: records plus lookups ----------
function affiliateView(a: Affiliate) {
  const db = getDb()
  const rival = rivalFor(db, a)
  const dupId = a.duplicateOf ?? (rival ? rival.affiliateId ?? rival.id : null)
  return {
    ...a,
    duplicateOf: dupId,
    passesChecks: passesChecks(a, db),
    claimedBy: rival ? { claimId: rival.id, agency: rival.agency, claimedAt: rival.claimedAt } : null,
    duplicate: () => { const d = dupId ? db.affiliates.find((x) => x.id === dupId) : null; return d ? affiliateView(d) : null },
    videos: () => db.videos.filter((v) => v.affiliateId === a.id).map(videoView),
    sampleRequests: () => db.samples.filter((s) => s.affiliateId === a.id).map(sampleView),
    activity: () => db.activity.filter((x) => x.targetIds.includes(a.id)),
  }
}

function videoView(v: Video) {
  const db = getDb()
  return {
    ...v,
    affiliate: () => { const a = db.affiliates.find((x) => x.id === v.affiliateId); return a ? affiliateView(a) : null },
    product: () => db.products.find((p) => p.id === v.productId) ?? null,
  }
}

function sampleView(s: SampleRequest) {
  const db = getDb()
  return {
    ...s,
    affiliate: () => { const a = db.affiliates.find((x) => x.id === s.affiliateId); return a ? affiliateView(a) : null },
    products: () => s.skus.map((id) => db.products.find((p) => p.id === id)).filter(Boolean),
  }
}

function submissionView(db: Db, month: string) {
  // Desha 17's list, plus creators added from a content check this month: they wait for the same decision (17 Dec 2026).
  const rows = db.affiliates.filter((a) => a.submittedMonth === month && (a.agency === AGENCY || a.source === CONTENT_CHECK_SOURCE))
  const hidden = db.counters.hiddenSubmission[month] ?? { total: 0, approved: 0, rejected: 0, waiting: 0 }
  const count = (s: AffiliateStatus) => rows.filter((a) => a.status === s).length
  return {
    month,
    agency: AGENCY,
    total: hidden.total + rows.length,
    // An approved name that already sells counts as approved for the list.
    approved: hidden.approved + count("APPROVED") + count("ACTIVE"),
    rejected: hidden.rejected + count("REJECTED"),
    waiting: hidden.waiting + count("WAITING"),
    waitingPassing: rows.filter((a) => a.status === "WAITING" && passesChecks(a, db)).length,
    affiliates: () => rows.map(affiliateView),
  }
}

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = list.find((x) => x.id === id)
  if (!item) throw new Error(`${what} ${id} was not found.`)
  return item
}

// ---------- video and new-creator helpers (17 Dec 2026) ----------
type VideoInput = { affiliateId?: string | null; fileName: string; durationSec: number; width: number; height: number; frames?: string[]; caption: string; platform: Platform; link: string; tiktokLink?: string | null; commercialToggle?: boolean; fileAttached?: boolean | null; faceTag?: FaceTag | null; tiktokVideo?: TiktokVideo | null; fromLink?: LinkMeta | null }
type NewCreatorInput = { handle: string; platform: Platform; followers?: number | null; agency?: string | null }
const STATUS_WORD: Record<VideoStatus, string> = { PASSED: "passed", NEEDS_REVIEW: "needs review", NOT_USED: "not used" }

const tiktokOf = (tv: TiktokVideo | null | undefined): TiktokLookup | null => !tv ? null
  : tv.state === "FOUND" ? { state: "FOUND", handle: tv.handle ?? "", authorName: tv.authorName ?? "", title: "", thumbnailUrl: tv.thumbnailUrl ?? "" }
  : tv.state === "LIMITED" ? { state: "LIMITED", videoId: "" } : { state: "FAILED" }

/** The link facts as stored: SHOPEE or TIKTOK only, numbers or null. */
const linkMetaOf = (m: LinkMeta | null | undefined): LinkMeta | null => !m || (m.source !== "TIKTOK" && m.source !== "SHOPEE") ? null : {
  source: m.source, durationSec: m.durationSec ?? null, width: m.width ?? null, height: m.height ?? null, isAd: m.isAd ?? null, views: m.views ?? null, likes: m.likes ?? null,
}

/** Runs the checks for one input and stores the video (newest first). No activity entry: the caller logs. */
function storeVideo(db: Db, input: VideoInput): Video {
  const tv = input.tiktokVideo ?? null
  const fileAttached = input.fileAttached !== false
  const fromLink = linkMetaOf(input.fromLink)
  const res = runChecks({ ...input, commercialToggle: !!input.commercialToggle, tiktok: tiktokOf(tv), fileAttached, fromLink }, db.products)
  const aff = input.affiliateId ? db.affiliates.find((a) => a.id === input.affiliateId) : undefined
  const video: Video = {
    id: nextId(db, "vid"), affiliateId: aff?.id ?? null, fileName: input.fileName,
    durationSec: input.durationSec, width: fileAttached ? input.width : 0, height: fileAttached ? input.height : 0, frames: (input.frames ?? []).slice(0, 4),
    caption: input.caption, link: input.link, tiktokLink: input.platform === "BOTH" ? input.tiktokLink ?? "" : null, platform: input.platform,
    commercialToggle: !!input.commercialToggle, productId: res.product?.id ?? null,
    checks: res.checks, score: res.score, status: res.status,
    reviewerChecklist: { productVisible: null, packInFirst3s: null, face: null }, reviewedBy: null,
    faceTag: input.faceTag ? { result: input.faceTag.result, framesWithFace: input.faceTag.framesWithFace, framesChecked: input.faceTag.framesChecked } : null,
    tiktokVideo: tv ? { state: tv.state, handle: tv.handle ?? null, authorName: tv.authorName ?? null, thumbnailUrl: tv.thumbnailUrl ?? null } : null,
    fromLink,
    createdAt: new Date().toISOString(),
  }
  db.videos.unshift(video)
  return video
}

/**
 * A creator who is not in the database yet (17 Dec 2026). WAITING for the current month, source "Added from content check".
 * Followers are optional: they set the tier. An agency other than "No agency" registers a claim, as a list upload does.
 */
function createCreator(db: Db, input: NewCreatorInput, ctx: GqlContext): { affiliate: Affiliate; created: boolean } {
  const handle = normHandle(input.handle)
  if (!/^[a-z0-9._]{2,30}$/.test(handle)) throw new Error(`@${handle || "?"} is not a valid username: 2 to 30 letters, numbers, dots or underscores.`)
  const existing = db.affiliates.find((a) => a.handle.toLowerCase() === handle && !a.duplicateOf)
  if (existing) return { affiliate: existing, created: false }
  const agency = input.agency?.trim() || NO_AGENCY
  if (agency !== NO_AGENCY && !db.agencies.some((a) => a.name === agency)) throw new Error("Choose Desha 17, Agency B, Agency C or No agency.")
  const known = typeof input.followers === "number" && Number.isFinite(input.followers) && input.followers > 0
  const followers = known ? Math.round(input.followers!) : 0
  const tier = tierFor(followers)
  const a: Affiliate = {
    id: nextId(db, "aff"), handle, name: handle, city: "", platform: input.platform, tier, followers, agency, status: "WAITING", submittedMonth: CURRENT_MONTH,
    affiliateCenter: input.platform !== "TIKTOK", followersVerified: known && followers >= 1000, duplicateOf: null,
    samplesSent: 0, lastSaleDate: null, commissionRate: COMMISSION[tier], gmv: 0, nmv: 0, orders: 0,
    decisionReason: null, decidedBy: null, decidedAt: null, source: CONTENT_CHECK_SOURCE,
  }
  // Newest first, so the record shows on page one of the database and the monthly list.
  db.affiliates.unshift(a)
  if (agency !== NO_AGENCY) {
    const res = addClaim(db, { handle, agency, at: new Date().toISOString(), targetedCampaign: false, affiliateId: a.id })
    if (res.first) logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Claimed @${handle}`, detail: conflictNote(res.first), targetIds: [res.claim.id, res.first.id, a.id] })
  }
  return { affiliate: a, created: true }
}

// ---------- root ----------
export const rootValue = {
  // Queries
  stats() {
    const db = getDb()
    const activeByTier = (t: Tier) => db.counters.hiddenActiveByTier[t] + db.affiliates.filter((a) => a.status === "ACTIVE" && a.tier === t).length
    const byTier = TIERS.map((key) => ({ key, count: activeByTier(key) }))
    const countBy = (key: (a: Affiliate) => string) => {
      const map = new Map<string, number>()
      db.affiliates.forEach((a) => map.set(key(a), (map.get(key(a)) ?? 0) + 1))
      return [...map].map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count)
    }
    return {
      activeCount: byTier.reduce((s, t) => s + t.count, 0),
      target: db.counters.target,
      byTier,
      byPlatform: countBy((a) => a.platform),
      byAgency: countBy((a) => a.agency),
      waitingCount: submissionView(db, CURRENT_MONTH).waiting,
      currentMonth: CURRENT_MONTH,
      videosToReview: db.videos.filter((v) => v.status === "NEEDS_REVIEW").length,
      samplesToApprove: db.samples.filter((s) => s.status === "REQUESTED").length,
      openConflicts: (sweepClaims(), getDb().claims.filter((c) => c.status === "CONFLICT").length),
      sampleRecords: db.affiliates.length,
    }
  },

  affiliates({ filter, search, page = 1, pageSize = 25 }: { filter?: { tier?: Tier; platform?: Platform; agency?: string; status?: AffiliateStatus; month?: string; failsChecks?: boolean; source?: string }; search?: string; page?: number; pageSize?: number }) {
    const q = search?.trim().toLowerCase().replace(/^@/, "")
    const rows = getDb().affiliates.filter((a) =>
      (!filter?.tier || a.tier === filter.tier) &&
      (!filter?.platform || a.platform === filter.platform || (filter.platform !== "BOTH" && a.platform === "BOTH")) &&
      (!filter?.agency || a.agency === filter.agency) &&
      (!filter?.status || a.status === filter.status) &&
      (!filter?.month || a.submittedMonth === filter.month) &&
      (!filter?.source || a.source === filter.source) &&
      (filter?.failsChecks === undefined || filter.failsChecks === null || filter.failsChecks === !passesChecks(a, getDb())) &&
      (!q || a.handle.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || a.city.toLowerCase().includes(q)))
    const size = Math.max(1, Math.min(pageSize, 1000))
    const pages = Math.max(1, Math.ceil(rows.length / size))
    const current = Math.min(Math.max(1, page), pages)
    return { items: rows.slice((current - 1) * size, current * size).map(affiliateView), total: rows.length, page: current, pageSize: size, pages }
  },

  affiliate({ id }: { id: string }) {
    const a = getDb().affiliates.find((x) => x.id === id)
    return a ? affiliateView(a) : null
  },

  affiliateByHandle({ handle }: { handle: string }) {
    const h = handle.trim().toLowerCase().replace(/^@/, "")
    const a = getDb().affiliates.find((x) => x.handle.toLowerCase() === h && !x.duplicateOf)
    return a ? affiliateView(a) : null
  },

  affiliatesByHandles({ handles }: { handles: string[] }) {
    const want = new Set(handles.map((h) => normHandle(h)))
    return getDb().affiliates.filter((a) => !a.duplicateOf && want.has(a.handle.toLowerCase())).map(affiliateView)
  },

  submission({ month }: { month: string }) {
    return submissionView(getDb(), month)
  },

  months() {
    return [...new Set(getDb().affiliates.filter((a) => a.agency === AGENCY).map((a) => a.submittedMonth))].sort().reverse()
  },

  videos({ status, platform, affiliateId }: { status?: VideoStatus; platform?: Platform; affiliateId?: string }) {
    const onPlatform = (v: Video) => !platform || v.platform === platform || (platform !== "BOTH" && v.platform === "BOTH")
    return getDb().videos.filter((v) => (!status || v.status === status) && onPlatform(v) && (!affiliateId || v.affiliateId === affiliateId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(videoView)
  },

  video({ id }: { id: string }) {
    const v = getDb().videos.find((x) => x.id === id)
    return v ? videoView(v) : null
  },

  sampleRequests({ status, affiliateId }: { status?: SampleStatus; affiliateId?: string }) {
    return getDb().samples.filter((s) => (!status || s.status === status) && (!affiliateId || s.affiliateId === affiliateId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(sampleView)
  },

  products() {
    return getDb().products
  },

  agencies() {
    return getDb().agencies.map((a) => agencyView(a.name))
  },

  agency({ slug }: { slug: string }) {
    sweepClaims()
    const a = getDb().agencies.find((x) => x.slug === slug)
    return a ? agencyView(a.name) : null
  },

  claims({ status, agency, handle }: { status?: ClaimStatus; agency?: string; handle?: string }) {
    sweepClaims()
    const h = handle ? normHandle(handle) : ""
    return getDb().claims.filter((c) => (!status || c.status === status) && (!agency || c.agency === agency) && (!h || c.handle.includes(h)))
      .sort((a, b) => b.claimedAt.localeCompare(a.claimedAt)).map(claimView)
  },

  claim({ id }: { id: string }) {
    const c = getDb().claims.find((x) => x.id === id)
    return c ? claimView(c) : null
  },

  activity({ limit = 20, targetId }: { limit?: number; targetId?: string }) {
    return getDb().activity.filter((a) => !targetId || a.targetIds.includes(targetId)).slice(0, limit)
  },

  // Mutations
  submitList({ month, rows }: { month: string; rows: { handle: string; name?: string; platform?: Platform; followers: number; city?: string; affiliateCenter?: boolean }[] }, ctx: GqlContext) {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("Month must look like 2027-01.")
    if (!rows.length) throw new Error("The list has no rows.")
    return mutate((db) => {
      const added: string[] = []
      const claimIds: string[] = []
      const conflicts: string[] = []
      for (const row of rows) {
        const handle = row.handle.trim().replace(/^@/, "").toLowerCase()
        if (!handle) continue
        const followers = Math.max(0, Math.round(row.followers || 0))
        const tier = tierFor(followers)
        // An earlier list from the same agency. Other agencies are checked through the claims table below.
        const existing = db.affiliates.find((a) => a.handle.toLowerCase() === handle && a.agency === AGENCY && !a.duplicateOf)
        // Followers are "verified" when the number is plausible and the handle looks real. A demo rule, stated in the UI.
        const verified = followers >= 1000 && /^[a-z0-9._]{3,30}$/.test(handle)
        const id = nextId(db, "aff")
        db.affiliates.push({
          id, handle, name: row.name?.trim() || handle, city: row.city?.trim() || "",
          platform: row.platform ?? "SHOPEE", tier, followers, agency: AGENCY, status: "WAITING", submittedMonth: month,
          affiliateCenter: row.affiliateCenter ?? true, followersVerified: verified, duplicateOf: existing?.id ?? null,
          samplesSent: 0, lastSaleDate: null, commissionRate: COMMISSION[tier], gmv: 0, nmv: 0, orders: 0,
          decisionReason: null, decidedBy: null, decidedAt: null,
        })
        added.push(id)
        // The upload registers a claim for each name, timestamped now (16 Dec 2026). Not yet in the Targeted Campaign.
        const res = addClaim(db, { handle, agency: AGENCY, at: new Date().toISOString(), targetedCampaign: false, affiliateId: id })
        if (res.created) claimIds.push(res.claim.id)
        if (res.first) conflicts.push(res.claim.id)
      }
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Uploaded ${fmt(added.length)} names`, detail: `${monthLabel(month)} list`, targetIds: added })
      if (claimIds.length) logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Registered ${fmt(claimIds.length)} creator ${claimIds.length === 1 ? "claim" : "claims"}`, detail: conflicts.length ? `${fmt(conflicts.length)} in conflict with an earlier claim` : "From the list upload", targetIds: claimIds })
      return submissionView(db, month)
    })
  },

  decideAffiliates({ ids, decision, reason }: { ids: string[]; decision: "APPROVE" | "REJECT"; reason?: string }, ctx: GqlContext) {
    if (decision === "REJECT" && !reason?.trim()) throw new Error("Add a reason. Desha 17 sees it.")
    return mutate((db) => {
      const now = new Date().toISOString()
      const changed = ids.map((id) => find(db.affiliates, id, "Affiliate")).filter((a) => a.status === "WAITING" || a.status === "APPROVED" || a.status === "REJECTED")
      changed.forEach((a) => {
        a.status = decision === "APPROVE" ? "APPROVED" : "REJECTED"
        a.decisionReason = decision === "REJECT" ? reason!.trim() : reason?.trim() || null
        a.decidedBy = ctx.actor
        a.decidedAt = now
      })
      logActivity(db, {
        actor: ctx.actor, role: ctx.role,
        action: `${decision === "APPROVE" ? "Approved" : "Rejected"} ${fmt(changed.length)} ${changed.length === 1 ? "name" : "names"}`,
        detail: reason?.trim() || (changed.length === 1 ? `@${changed[0].handle}` : ""), targetIds: changed.map((a) => a.id),
      })
      return changed.map(affiliateView)
    })
  },

  checkVideo({ input }: { input: VideoInput }, ctx: GqlContext) {
    return mutate((db) => {
      const video = storeVideo(db, input)
      const aff = video.affiliateId
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: "Checked a video", detail: `${video.fileName || "No file yet"}, score ${video.score}, ${STATUS_WORD[video.status]}`, targetIds: [video.id, ...(aff ? [aff] : [])] })
      return videoView(video)
    })
  },

  // Bulk check (17 Dec 2026): every row is a video. Rows without a file wait for it (fileAttached false).
  checkVideos({ inputs }: { inputs: VideoInput[] }, ctx: GqlContext) {
    if (!inputs.length) throw new Error("The bulk check has no rows.")
    if (inputs.length > 500) throw new Error("Check up to 500 rows at a time.")
    return mutate((db) => {
      const videos = inputs.map((input) => storeVideo(db, input))
      const by = (s: VideoStatus) => videos.filter((v) => v.status === s).length
      logActivity(db, {
        actor: ctx.actor, role: ctx.role, action: `Bulk checked ${fmt(videos.length)} ${videos.length === 1 ? "video" : "videos"}`,
        detail: `${by("PASSED")} passed, ${by("NEEDS_REVIEW")} need review, ${by("NOT_USED")} not used`,
        targetIds: [...videos.map((v) => v.id), ...new Set(videos.flatMap((v) => (v.affiliateId ? [v.affiliateId] : [])))],
      })
      return videos.map(videoView)
    })
  },

  attachVideoFile({ id, file }: { id: string; file: { fileName: string; durationSec: number; width: number; height: number; frames?: string[]; faceTag?: FaceTag | null } }, ctx: GqlContext) {
    return mutate((db) => {
      const v = find(db.videos, id, "Video")
      const res = runChecks({ durationSec: file.durationSec, width: file.width, height: file.height, caption: v.caption, platform: v.platform, link: v.link, tiktokLink: v.tiktokLink, commercialToggle: v.commercialToggle, tiktok: tiktokOf(v.tiktokVideo), fromLink: v.fromLink ?? null }, db.products)
      Object.assign(v, {
        fileName: file.fileName, durationSec: file.durationSec, width: file.width, height: file.height, frames: (file.frames ?? []).slice(0, 4),
        checks: res.checks, score: res.score, status: res.status, productId: res.product?.id ?? v.productId,
        faceTag: file.faceTag ? { result: file.faceTag.result, framesWithFace: file.faceTag.framesWithFace, framesChecked: file.faceTag.framesChecked } : v.faceTag,
      })
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: "Attached the video file", detail: `${file.fileName}, score ${res.score}, ${STATUS_WORD[res.status]}`, targetIds: [v.id, ...(v.affiliateId ? [v.affiliateId] : [])] })
      return videoView(v)
    })
  },

  addCreator({ input }: { input: NewCreatorInput }, ctx: GqlContext) {
    return mutate((db) => {
      const { affiliate, created } = createCreator(db, input, ctx)
      if (created) logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Added @${affiliate.handle} as a new creator`, detail: `${CONTENT_CHECK_SOURCE}, ${affiliate.agency}, waiting for approval`, targetIds: [affiliate.id] })
      return affiliateView(affiliate)
    })
  },

  addCreators({ inputs }: { inputs: NewCreatorInput[] }, ctx: GqlContext) {
    return mutate((db) => {
      const out = inputs.map((input) => createCreator(db, input, ctx))
      const added = out.filter((o) => o.created).map((o) => o.affiliate)
      if (added.length) logActivity(db, {
        actor: ctx.actor, role: ctx.role, action: `Added ${fmt(added.length)} new ${added.length === 1 ? "creator" : "creators"}`,
        detail: `${CONTENT_CHECK_SOURCE} (bulk check): ${added.slice(0, 5).map((a) => `@${a.handle}`).join(", ")}${added.length > 5 ? ` and ${added.length - 5} more` : ""}. Waiting for approval.`,
        targetIds: added.map((a) => a.id),
      })
      return out.map((o) => affiliateView(o.affiliate))
    })
  },

  reviewVideo({ id, checklist, decision }: { id: string; checklist?: Partial<Video["reviewerChecklist"]>; decision?: VideoStatus }, ctx: GqlContext) {
    return mutate((db) => {
      const v = find(db.videos, id, "Video")
      if (checklist) v.reviewerChecklist = { ...v.reviewerChecklist, ...Object.fromEntries(Object.entries(checklist).filter(([, x]) => x !== undefined)) }
      if (decision) {
        if (decision === "NEEDS_REVIEW") throw new Error("Choose PASSED or NOT_USED.")
        if (decision === "PASSED" && v.checks.some((c) => c.required && isFail(c))) throw new Error("A video that fails the length or link check cannot pass.")
        if (decision === "PASSED" && v.checks.some((c) => c.state === "WAITING")) throw new Error("Attach the file first.")
        v.status = decision
      }
      v.reviewedBy = ctx.actor
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: decision ? `Marked a video ${decision === "PASSED" ? "passed" : "not used"}` : "Filled the video checklist", detail: v.fileName, targetIds: [v.id, ...(v.affiliateId ? [v.affiliateId] : [])] })
      return videoView(v)
    })
  },

  requestSample({ affiliateId, skus }: { affiliateId: string; skus: string[] }, ctx: GqlContext) {
    if (!skus.length) throw new Error("Choose at least one product.")
    if (skus.length > 3) throw new Error("Choose up to 3 products.")
    return mutate((db) => {
      const a = find(db.affiliates, affiliateId, "Affiliate")
      const now = new Date().toISOString()
      const req: SampleRequest = { id: nextId(db, "smp"), affiliateId, skus, route: a.tier === "NANO" ? "SELLER_CENTER" : "MANUAL", status: "REQUESTED", createdAt: now, updatedAt: now }
      db.samples.unshift(req)
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Requested ${skus.length} ${skus.length === 1 ? "sample" : "samples"}`, detail: `@${a.handle}, ${req.route === "SELLER_CENTER" ? "Seller Center" : "manual shipment"}`, targetIds: [req.id, a.id] })
      return sampleView(req)
    })
  },

  updateSample({ id, status, address, tracking }: { id: string; status: SampleStatus; address?: string | null; tracking?: string | null }, ctx: GqlContext) {
    return mutate((db) => {
      const s = find(db.samples, id, "Sample request")
      // Manual shipments need an address and a tracking number before they can be marked shipped (samples page agent, 16 Dec).
      if (address !== undefined && address !== null) s.address = address.trim() || null
      if (tracking !== undefined && tracking !== null) s.tracking = tracking.trim() || null
      if (status === "SHIPPED" && s.route === "MANUAL" && (!s.address || !s.tracking)) throw new Error("Add the address and the tracking number first.")
      s.status = status
      s.updatedAt = new Date().toISOString()
      const a = db.affiliates.find((x) => x.id === s.affiliateId)
      if (status === "DELIVERED" && a) a.samplesSent += s.skus.length
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Sample request ${status.toLowerCase()}`, detail: (a ? `@${a.handle}` : "") + (status === "SHIPPED" && s.tracking ? `, tracking ${s.tracking}` : ""), targetIds: [s.id, s.affiliateId] })
      return sampleView(s)
    })
  },

  // Tier upgrade from #/commission (commission page agent, 16 Dec). Upper tiers are Proposed rates.
  upgradeTier({ affiliateId, tier, reason }: { affiliateId: string; tier: Tier; reason?: string }, ctx: GqlContext) {
    return mutate((db) => {
      const a = find(db.affiliates, affiliateId, "Affiliate")
      if (TIERS.indexOf(tier) <= TIERS.indexOf(a.tier)) throw new Error("Choose a higher tier.")
      const from = a.tier
      a.tier = tier
      a.commissionRate = COMMISSION[tier]
      const name = (t: Tier) => t.charAt(0) + t.slice(1).toLowerCase()
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Upgraded a creator to ${name(tier)}`, detail: `@${a.handle}, ${name(from)} to ${name(tier)}, ${COMMISSION[tier]}% (Proposed)${reason?.trim() ? `. ${reason.trim()}` : ""}`, targetIds: [a.id] })
      return affiliateView(a)
    })
  },

  // affiliateCenter: optional arg added 16 Dec by the videos/creator agent (the sign-up form asks for it).
  signUpCreator({ handle, name, platform, followers, affiliateCenter }: { handle: string; name: string; platform: Platform; followers: number; affiliateCenter?: boolean | null }, ctx: GqlContext) {
    return mutate((db) => {
      const h = handle.trim().replace(/^@/, "").toLowerCase()
      if (!h) throw new Error("Add your handle.")
      const existing = db.affiliates.find((a) => a.handle.toLowerCase() === h && !a.duplicateOf)
      if (existing) return affiliateView(existing)
      const tier = tierFor(followers)
      const a: Affiliate = {
        id: nextId(db, "aff"), handle: h, name: name.trim() || h, city: "", platform, tier, followers, agency: AGENCY,
        status: "WAITING", submittedMonth: CURRENT_MONTH, affiliateCenter: affiliateCenter ?? platform !== "TIKTOK", followersVerified: true, duplicateOf: null,
        samplesSent: 0, lastSaleDate: null, commissionRate: COMMISSION[tier], gmv: 0, nmv: 0, orders: 0, decisionReason: null, decidedBy: null, decidedAt: null,
      }
      db.affiliates.push(a)
      logActivity(db, { actor: `@${h}`, role: ctx.role, action: "Signed up as a creator", detail: `${platform === "BOTH" ? "Shopee and TikTok" : platform === "SHOPEE" ? "Shopee" : "TikTok"}, waiting for approval`, targetIds: [a.id] })
      return affiliateView(a)
    })
  },

  claimCreator({ handle, agency, targetedCampaign, profileUrl: url, evidence }: { handle: string; agency?: string | null; targetedCampaign?: boolean | null; profileUrl?: string | null; evidence?: { kind: EvidenceKind; fileName: string; dataUrl: string } | null }, ctx: GqlContext) {
    const h = normHandle(handle)
    if (!/^[a-z0-9._]{3,30}$/.test(h)) throw new Error("Add a Shopee username: 3 to 30 letters, numbers, dots or underscores.")
    const who = ctx.role === "DESHA" ? ctx.actor : agency?.trim()
    if (!who || !getDb().agencies.some((a) => a.name === who)) throw new Error("Choose the agency.")
    if (evidence && !/^data:image\//.test(evidence.dataUrl)) throw new Error("Evidence must be an image.")
    return mutate((db) => {
      const recs = db.affiliates.filter((a) => a.handle === h && a.agency === who)
      const res = addClaim(db, { handle: h, agency: who, at: new Date().toISOString(), targetedCampaign: !!targetedCampaign, affiliateId: recs[0]?.id ?? null, profileUrl: url })
      if (!res.created) throw new Error(`${who} already holds a claim on @${h}.`)
      if (evidence) res.claim.evidence.push({ id: nextId(db, "evd"), kind: evidence.kind, fileName: evidence.fileName, dataUrl: evidence.dataUrl, addedAt: res.claim.claimedAt, addedBy: ctx.actor })
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Claimed @${h}`, detail: res.first ? conflictNote(res.first) : `${who}, ${targetedCampaign ? "in the Targeted Campaign" : "not in the Targeted Campaign yet"}`, targetIds: [res.claim.id, ...(res.first ? [res.first.id] : []), ...recs.map((a) => a.id)] })
      return claimView(res.claim)
    })
  },

  markTargetedCampaign({ id }: { id: string }, ctx: GqlContext) {
    return mutate((db) => {
      const c = find(db.claims, id, "Claim")
      if (!isActive(c)) throw new Error("This claim is no longer active.")
      if (ctx.role === "DESHA" && c.agency !== ctx.actor) throw new Error("Only the agency that holds the claim can change it.")
      if (!c.targetedCampaign) { c.targetedCampaign = true; c.targetedAt = new Date().toISOString() }
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Added @${c.handle} to the Targeted Campaign`, detail: c.agency, targetIds: [c.id] })
      return claimView(c)
    })
  },

  addClaimEvidence({ id, kind, fileName, dataUrl }: { id: string; kind: EvidenceKind; fileName: string; dataUrl: string }, ctx: GqlContext) {
    if (!/^data:image\//.test(dataUrl)) throw new Error("Evidence must be an image.")
    if (dataUrl.length > 400_000) throw new Error("The image is too large. Use a smaller screenshot.")
    return mutate((db) => {
      const c = find(db.claims, id, "Claim")
      if (ctx.role === "DESHA" && c.agency !== ctx.actor) throw new Error("Only the agency that holds the claim can add evidence.")
      if (c.evidence.length >= 4) throw new Error("A claim holds up to 4 images.")
      c.evidence.push({ id: nextId(db, "evd"), kind, fileName: fileName.slice(0, 80), dataUrl, addedAt: new Date().toISOString(), addedBy: ctx.actor })
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Added evidence to the claim on @${c.handle}`, detail: kind === "CHAT" ? "Outreach chat" : "Sample approval", targetIds: [c.id] })
      return claimView(c)
    })
  },

  resolveClaim({ id, decision, note }: { id: string; decision: ClaimDecision; note?: string | null }, ctx: GqlContext) {
    if (ctx.role !== "TEAM") throw new Error("Only the Himalaya team resolves a conflict.")
    return mutate((db) => {
      const later = find(db.claims, id, "Claim")
      if (later.status !== "CONFLICT") throw new Error("This claim has no open conflict.")
      const first = find(db.claims, later.conflictWith ?? "", "Earlier claim")
      const next = decide(decision)
      const now = new Date().toISOString()
      const text = note?.trim() ?? ""
      const apply = (c: Claim, status: ClaimStatus) => {
        if (c.status !== status && status === "RELEASED") c.endedAt = now
        c.status = status
        c.resolution = { decision, note: text, by: ctx.actor, at: now }
      }
      apply(first, next.first)
      apply(later, next.later)
      // Other open conflicts that pointed at a claim released now: point them at the current holder, or they own the creator.
      db.claims.filter((x) => x.status === "CONFLICT" && x.id !== later.id && (x.conflictWith === first.id || x.conflictWith === later.id) && db.claims.find((y) => y.id === x.conflictWith)?.status === "RELEASED")
        .forEach((x) => {
          const next = rivalClaim(db.claims.filter((y) => y.id !== x.id), x.handle, x.agency)
          if (next) x.conflictWith = next.id // the team decides again against the current holder
          else { x.status = "CLAIMED"; x.conflictWith = null }
          logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Updated ${x.agency}'s claim on @${x.handle}`, detail: x.status === "CLAIMED" ? "No earlier claim is left, so this claim now owns the creator" : `Now in conflict with ${db.claims.find((y) => y.id === x.conflictWith)!.agency}`, targetIds: [x.id] })
        })
      // A transfer restarts nothing: the new owner keeps its own claim time and lock.
      const what = decision === "KEEP_FIRST" ? `Kept ${first.agency}'s claim on @${later.handle}` : decision === "TRANSFER" ? `Transferred @${later.handle} to ${later.agency}` : `Released @${later.handle}`
      const detail = decision === "KEEP_FIRST" ? `${later.agency}'s later claim released` : decision === "TRANSFER" ? `${first.agency}'s claim released` : "Both claims released. Any agency can claim again."
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: what, detail: detail + (text ? `. ${text}` : ""), targetIds: [later.id, first.id, ...[later.affiliateId, first.affiliateId].filter((x): x is string => !!x)] })
      return [claimView(first), claimView(later)]
    })
  },

  resetDemo() {
    resetDb()
    return true
  },
}
