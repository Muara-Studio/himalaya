// Resolvers for every query and mutation in schema.ts, over the local store.
// buildSchema resolvers: a root function gets (args, context). Nested fields that need a lookup
// are added as functions by the view helpers below (graphql-js calls them).
import { isFail, runChecks } from "@/lib/checks"
import type { TiktokLookup } from "@/lib/tiktok"
import { monthLabel } from "@/lib/format"
import { CURRENT_MONTH, COMMISSION, AGENCY, tierFor } from "@/store/seed"
import { getDb, logActivity, mutate, nextId, resetDb } from "@/store/store"
import type { Affiliate, AffiliateStatus, Db, FaceTag, Platform, Role, SampleRequest, SampleStatus, Tier, TiktokVideo, Video, VideoStatus } from "@/store/types"

export interface GqlContext {
  role: Role
  /** Shown in the activity log: "Himalaya team", "Desha 17", or "@handle". */
  actor: string
}

const TIERS: Tier[] = ["NANO", "MICRO", "MACRO", "MEGA"]
const fmt = (n: number) => n.toLocaleString("en-US")

export const passesChecks = (a: Affiliate) => a.followersVerified && !a.duplicateOf && a.affiliateCenter

// ---------- views: records plus lookups ----------
function affiliateView(a: Affiliate) {
  const db = getDb()
  return {
    ...a,
    passesChecks: passesChecks(a),
    duplicate: () => (a.duplicateOf ? affiliateView(db.affiliates.find((x) => x.id === a.duplicateOf)!) : null),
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
  const rows = db.affiliates.filter((a) => a.submittedMonth === month && a.agency === AGENCY)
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
    waitingPassing: rows.filter((a) => a.status === "WAITING" && passesChecks(a)).length,
    affiliates: () => rows.map(affiliateView),
  }
}

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = list.find((x) => x.id === id)
  if (!item) throw new Error(`${what} ${id} was not found.`)
  return item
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
      sampleRecords: db.affiliates.length,
    }
  },

  affiliates({ filter, search, page = 1, pageSize = 25 }: { filter?: { tier?: Tier; platform?: Platform; agency?: string; status?: AffiliateStatus; month?: string; failsChecks?: boolean }; search?: string; page?: number; pageSize?: number }) {
    const q = search?.trim().toLowerCase().replace(/^@/, "")
    const rows = getDb().affiliates.filter((a) =>
      (!filter?.tier || a.tier === filter.tier) &&
      (!filter?.platform || a.platform === filter.platform || (filter.platform !== "BOTH" && a.platform === "BOTH")) &&
      (!filter?.agency || a.agency === filter.agency) &&
      (!filter?.status || a.status === filter.status) &&
      (!filter?.month || a.submittedMonth === filter.month) &&
      (filter?.failsChecks === undefined || filter.failsChecks === null || filter.failsChecks === !passesChecks(a)) &&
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

  activity({ limit = 20, targetId }: { limit?: number; targetId?: string }) {
    return getDb().activity.filter((a) => !targetId || a.targetIds.includes(targetId)).slice(0, limit)
  },

  // Mutations
  submitList({ month, rows }: { month: string; rows: { handle: string; name?: string; platform?: Platform; followers: number; city?: string; affiliateCenter?: boolean }[] }, ctx: GqlContext) {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("Month must look like 2027-01.")
    if (!rows.length) throw new Error("The list has no rows.")
    return mutate((db) => {
      const added: string[] = []
      for (const row of rows) {
        const handle = row.handle.trim().replace(/^@/, "").toLowerCase()
        if (!handle) continue
        const followers = Math.max(0, Math.round(row.followers || 0))
        const tier = tierFor(followers)
        const existing = db.affiliates.find((a) => a.handle.toLowerCase() === handle && !a.duplicateOf)
        // Followers are "verified" when the number is plausible and the handle looks real. A demo rule, stated in the UI.
        const verified = followers >= 1000 && /^[a-z0-9._]{3,30}$/.test(handle)
        const id = nextId(db, "aff")
        db.affiliates.push({
          id, handle, name: row.name?.trim() || handle, city: row.city?.trim() || "",
          platform: row.platform ?? "SHOPEE", tier, followers, agency: AGENCY, status: "WAITING", submittedMonth: month,
          affiliateCenter: row.affiliateCenter ?? true, followersVerified: verified, duplicateOf: existing?.id ?? null,
          samplesSent: 0, lastSaleDate: null, commissionRate: COMMISSION[tier], gmv: 0, orders: 0,
          decisionReason: null, decidedBy: null, decidedAt: null,
        })
        added.push(id)
      }
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: `Uploaded ${fmt(added.length)} names`, detail: `${monthLabel(month)} list`, targetIds: added })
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

  checkVideo({ input }: { input: { affiliateId?: string; fileName: string; durationSec: number; width: number; height: number; frames?: string[]; caption: string; platform: Platform; link: string; tiktokLink?: string | null; commercialToggle?: boolean; faceTag?: FaceTag | null; tiktokVideo?: TiktokVideo | null } }, ctx: GqlContext) {
    return mutate((db) => {
      const tv = input.tiktokVideo ?? null
      const tiktok: TiktokLookup | null = !tv ? null
        : tv.state === "FOUND" ? { state: "FOUND", handle: tv.handle ?? "", authorName: tv.authorName ?? "", title: "", thumbnailUrl: tv.thumbnailUrl ?? "" }
        : tv.state === "LIMITED" ? { state: "LIMITED", videoId: "" } : { state: "FAILED" }
      const res = runChecks({ ...input, commercialToggle: !!input.commercialToggle, tiktok }, db.products)
      const aff = input.affiliateId ? db.affiliates.find((a) => a.id === input.affiliateId) : undefined
      const video: Video = {
        id: nextId(db, "vid"), affiliateId: aff?.id ?? null, fileName: input.fileName,
        durationSec: input.durationSec, width: input.width, height: input.height, frames: (input.frames ?? []).slice(0, 4),
        caption: input.caption, link: input.link, tiktokLink: input.platform === "BOTH" ? input.tiktokLink ?? "" : null, platform: input.platform,
        commercialToggle: !!input.commercialToggle, productId: res.product?.id ?? null,
        checks: res.checks, score: res.score, status: res.status,
        reviewerChecklist: { productVisible: null, packInFirst3s: null, face: null }, reviewedBy: null,
        faceTag: input.faceTag ? { result: input.faceTag.result, framesWithFace: input.faceTag.framesWithFace, framesChecked: input.faceTag.framesChecked } : null,
        tiktokVideo: tv ? { state: tv.state, handle: tv.handle ?? null, authorName: tv.authorName ?? null, thumbnailUrl: tv.thumbnailUrl ?? null } : null,
        createdAt: new Date().toISOString(),
      }
      db.videos.unshift(video)
      const label = { PASSED: "passed", NEEDS_REVIEW: "needs review", NOT_USED: "not used" }[res.status]
      logActivity(db, { actor: ctx.actor, role: ctx.role, action: "Checked a video", detail: `${input.fileName}, score ${res.score}, ${label}`, targetIds: [video.id, ...(aff ? [aff.id] : [])] })
      return videoView(video)
    })
  },

  reviewVideo({ id, checklist, decision }: { id: string; checklist?: Partial<Video["reviewerChecklist"]>; decision?: VideoStatus }, ctx: GqlContext) {
    return mutate((db) => {
      const v = find(db.videos, id, "Video")
      if (checklist) v.reviewerChecklist = { ...v.reviewerChecklist, ...Object.fromEntries(Object.entries(checklist).filter(([, x]) => x !== undefined)) }
      if (decision) {
        if (decision === "NEEDS_REVIEW") throw new Error("Choose PASSED or NOT_USED.")
        if (decision === "PASSED" && v.checks.some((c) => c.required && isFail(c))) throw new Error("A video that fails the length or link check cannot pass.")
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
        samplesSent: 0, lastSaleDate: null, commissionRate: COMMISSION[tier], gmv: 0, orders: 0, decisionReason: null, decidedBy: null, decidedAt: null,
      }
      db.affiliates.push(a)
      logActivity(db, { actor: `@${h}`, role: ctx.role, action: "Signed up as a creator", detail: `${platform === "BOTH" ? "Shopee and TikTok" : platform === "SHOPEE" ? "Shopee" : "TikTok"}, waiting for approval`, targetIds: [a.id] })
      return affiliateView(a)
    })
  },

  resetDemo() {
    resetDb()
    return true
  },
}
