// Seed data. About 300 sample creator records plus counters, so the screens read the contract numbers:
// active 6,912 of 15,000; December list 1,734 names, 1,528 approved, 206 waiting; Nano 6,410, Micro 402, Mid 58, Macro 28, Mega 14 (Macro 86 split by the Mid band, 17 Dec).
// Names, handles, followers and GMV are made up sample data. Deterministic: the same seed every time.
import { runChecks } from "../lib/checks"
import { sampleNmv } from "../lib/fees.ts"
import { LOCK_DAYS, profileUrl } from "../lib/claims.ts"
import { PRODUCTS } from "./products"
import type { Activity, Affiliate, AffiliateStatus, Agency, Claim, Db, Evidence, EvidenceKind, Platform, SampleRequest, SampleStatus, Tier, Video } from "./types"

export const SEED_VERSION = 10 // 10: Mid tier (100K to 500K): Macro 86 splits into Mid 58 and Macro 28; creators added from a content check (17 Dec review). 9: 9: creator claims, sample agencies B and C, NMV, 14-day claim lock (16 Dec, agency rules). 8: 8: checks earn points (length and resolution scales, partial hashtags), face tag (16 Dec review). 7: 7: sample requests mix both routes, newest requests still waiting (samples page agent, 16 Dec)
export const CURRENT_MONTH = "2026-12"
export const TODAY = "2026-12-16"
export const AGENCY = "Desha 17"
/** Neutral sample agencies (16 Dec 2026). Never invent real agency names. "Other agency" before seed 9. */
export const AGENCY_B = "Agency B (sample)"
export const AGENCY_C = "Agency C (sample)"
export const OTHER_AGENCY = AGENCY_B
/** A creator added from a video check may have no agency yet (17 Dec 2026). */
export const NO_AGENCY = "No agency"
/** Affiliate.source for creators added from #/videos (single check or bulk check). */
export const CONTENT_CHECK_SOURCE = "Added from content check"
const campaign = (name: string) => `${name.replace(" (sample)", "")} · Targeted Campaign`
export const AGENCIES: Agency[] = [
  { id: "agc-desha-17", slug: "desha-17", name: AGENCY, sample: false, campaign: campaign(AGENCY) },
  { id: "agc-agency-b", slug: "agency-b", name: AGENCY_B, sample: true, campaign: campaign(AGENCY_B) },
  { id: "agc-agency-c", slug: "agency-c", name: AGENCY_C, sample: true, campaign: campaign(AGENCY_C) },
]

/** A drawn sample image (SVG), labelled as sample evidence. Real uploads are downscaled JPEG dataURLs. */
export function sampleEvidenceImage(kind: EvidenceKind, handle: string, agency: string) {
  const esc = (t: string) => t.replace(/[<>&"]/g, "")
  const title = kind === "CHAT" ? "Outreach chat" : "Sample approval"
  const lines = kind === "CHAT"
    ? [["in", `Hi @${esc(handle)}, we work with Himalaya.`], ["in", "Would you join the Targeted Campaign?"], ["out", "Yes, please send the link."], ["in", "Added. Welcome aboard."]]
    : [["in", `Request from @${esc(handle)}`], ["in", "3 SKUs, Seller Center"], ["out", "Approved by the brand"]]
  const bubbles = lines.map(([who, t], i) => {
    const y = 96 + i * 62, x = who === "out" ? 110 : 24, fill = who === "out" ? "#E3F1EF" : "#FFFFFF"
    return `<rect x="${x}" y="${y}" width="226" height="44" rx="12" fill="${fill}" stroke="#E1E7E6"/><text x="${x + 12}" y="${y + 27}" font-size="13" fill="#0E1F1E">${t}</text>`
  }).join("")
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="400" viewBox="0 0 360 400" font-family="Inter, Arial, sans-serif"><rect width="360" height="400" fill="#F4F7F6"/><rect width="360" height="64" fill="#006768"/><text x="24" y="30" font-size="15" font-weight="600" fill="#FFFFFF">${title}</text><text x="24" y="50" font-size="12" fill="#E3F1EF">${esc(agency)}</text>${bubbles}<text x="24" y="384" font-size="12" fill="#556563">Sample evidence, drawn for the demo</text></svg>`
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
}

export const CONTRACT_TOTALS = {
  active: 6912,
  target: 15000,
  byTier: { NANO: 6410, MICRO: 402, MID: 58, MACRO: 28, MEGA: 14 } as Record<Tier, number>,
  december: { total: 1734, approved: 1528, waiting: 206, rejected: 0 },
}

export const COMMISSION: Record<Tier, number> = { NANO: 7, MICRO: 15, MID: 20, MACRO: 20, MEGA: 25 }

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST = ["Dewi", "Rina", "Sari", "Nadia", "Putri", "Citra", "Kiki", "Sekar", "Bening", "Sasa", "Ayu", "Intan", "Wulan", "Maya", "Laras", "Tasya", "Fitri", "Nisa", "Anisa", "Melati", "Dinda", "Rara", "Yuni", "Indah", "Salsa", "Vina", "Tiara", "Gita", "Lia", "Mira", "Ari", "Bayu", "Dimas", "Raka", "Fajar", "Rizky", "Yoga", "Kevin", "Andre", "Bima"]
const LAST = ["Wulandari", "Saputri", "Anggraini", "Pratiwi", "Lestari", "Permata", "Kusuma", "Rahayu", "Hidayat", "Nugroho", "Santoso", "Wijaya", "Halim", "Siregar", "Lubis", "Utami", "Maharani", "Puspita", "Purnama", "Setiawan"]
const CITIES = ["Jakarta", "Surabaya", "Bandung", "Makassar", "Semarang", "Medan", "Depok", "Yogyakarta", "Malang", "Denpasar", "Palembang", "Tangerang"]

const ago = (days: number, hour = 10) => {
  const d = new Date(`${TODAY}T${String(hour).padStart(2, "0")}:00:00+07:00`)
  d.setDate(d.getDate() - days)
  return d.toISOString()
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })

export function tierFor(followers: number): Tier {
  if (followers >= 1_000_000) return "MEGA"
  if (followers >= 500_000) return "MACRO"
  if (followers >= 100_000) return "MID"
  if (followers >= 10_000) return "MICRO"
  return "NANO"
}

export function buildSeed(): Db {
  const r = rng(20261216)
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)]
  const between = (min: number, max: number) => Math.round(min + r() * (max - min))
  const usedHandles = new Set<string>()
  let n = 0

  const followersFor = (tier: Tier) =>
    tier === "NANO" ? between(1200, 9800) : tier === "MICRO" ? between(10500, 96000) : tier === "MID" ? between(104000, 480000) : tier === "MACRO" ? between(520000, 960000) : between(1_050_000, 2_400_000)
  const platformFor = (): Platform => { const x = r(); return x < 0.55 ? "SHOPEE" : x < 0.8 ? "BOTH" : "TIKTOK" }

  function make(tier: Tier, status: AffiliateStatus, month: string, agency: string, extra: Partial<Affiliate> = {}): Affiliate {
    n += 1
    const first = pick(FIRST), last = pick(LAST)
    let handle = `${first}.${last}`.toLowerCase()
    while (usedHandles.has(handle)) handle = `${first.toLowerCase()}${last.toLowerCase().slice(0, 3)}${between(2, 98)}`
    usedHandles.add(handle)
    const active = status === "ACTIVE"
    const gmv = !active ? 0 : tier === "NANO" ? between(150, 3000) * 1000 : tier === "MICRO" ? between(2000, 12000) * 1000 : tier === "MID" ? between(8000, 22000) * 1000 : tier === "MACRO" ? between(14000, 32000) * 1000 : between(25000, 60000) * 1000
    return {
      id: `aff-${String(n).padStart(4, "0")}`,
      handle, name: `${first} ${last}`, city: pick(CITIES),
      platform: platformFor(), tier, followers: followersFor(tier), agency, status, submittedMonth: month,
      affiliateCenter: true, followersVerified: true, duplicateOf: null,
      samplesSent: active ? 3 : 0,
      lastSaleDate: active ? ago(between(0, 20)).slice(0, 10) : null,
      commissionRate: COMMISSION[tier],
      gmv, nmv: 0, orders: active ? Math.max(1, Math.round(gmv / between(70000, 110000))) : 0,
      decisionReason: null,
      decidedBy: status === "WAITING" ? null : "Himalaya team",
      decidedAt: status === "WAITING" ? null : ago(between(2, 40)),
      ...extra,
    }
  }

  const affiliates: Affiliate[] = []

  // 60 active affiliates from earlier months (with sales), split over both agencies.
  const activeTiers: Tier[] = [...Array(40).fill("NANO"), ...Array(12).fill("MICRO"), ...Array(4).fill("MID"), ...Array(2).fill("MACRO"), ...Array(2).fill("MEGA")]
  const months = ["2026-09", "2026-10", "2026-11"]
  activeTiers.forEach((tier, i) => affiliates.push(make(tier, "ACTIVE", months[i % 3], i % 8 === 3 ? AGENCY_B : i % 8 === 7 ? AGENCY_C : AGENCY)))
  // Sample NMV: completed orders after cancellations and returns, about 90% of GMV.
  affiliates.forEach((a) => { a.nmv = sampleNmv(a.gmv, a.id) })
  const otherAgencyActive = affiliates.filter((a) => a.agency !== AGENCY)

  // 6 rejected in November, with a reason.
  const reasons = ["Followers could not be verified", "Content does not fit the brand", "Already listed by another agency", "No Affiliate Center access"]
  for (let i = 0; i < 6; i++) affiliates.push(make(i < 5 ? "NANO" : "MICRO", "REJECTED", "2026-11", AGENCY, { decisionReason: reasons[i % reasons.length] }))

  // December list from Desha 17: 40 approved sample records.
  const decApprovedTiers: Tier[] = [...Array(32).fill("NANO"), ...Array(6).fill("MICRO"), "MID", "MACRO"]
  decApprovedTiers.forEach((tier) => affiliates.push(make(tier, "APPROVED", CURRENT_MONTH, AGENCY, { decidedAt: ago(between(1, 10)) })))

  // December list: 206 waiting. 165 pass every check; 41 fail one (14 duplicates, 15 not verified, 12 no Affiliate Center).
  const waitTiers: Tier[] = [...Array(170).fill("NANO"), ...Array(28).fill("MICRO"), ...Array(5).fill("MID"), ...Array(2).fill("MACRO"), "MEGA"]
  const waiting = waitTiers.map((tier) => make(tier, "WAITING", CURRENT_MONTH, AGENCY))
  // Spread the failing rows through the list so they are not all on page one or all at the end.
  const failIdx = waiting.map((_, i) => i).filter((i) => i % 5 === 2).slice(0, 41)
  failIdx.forEach((i, k) => {
    const a = waiting[i]
    if (k < 14) {
      const original = otherAgencyActive[k % otherAgencyActive.length]
      // The duplicate comes from the claims table (seed 9): the other agency claimed this handle earlier.
      a.handle = original.handle
      a.name = original.name
      a.tier = original.tier
      a.followers = original.followers
      a.platform = original.platform
    } else if (k < 29) a.followersVerified = false
    else { a.affiliateCenter = false; a.tier = "NANO"; a.followers = between(1200, 9800); a.commissionRate = COMMISSION.NANO }
  })
  affiliates.push(...waiting)

  // Videos from active creators, run through the same checks as the live form.
  const active = affiliates.filter((a) => a.status === "ACTIVE")
  // [creator index, seconds, caption, link, commercial toggle, width, height]
  const videoSeeds: [number, number, string, string, boolean, number?, number?][] = [
    [0, 32, "Gel texture with Micro Boba, nice to use in the morning. #himalayaid #himalayamicroboba #iklan @himalayaid", "https://id.shp.ee/hmBoba05", false],
    [1, 45, "My calm skin routine with neem. #himalayaid #himalayaneem @himalayaid #ad", "https://id.shp.ee/hmNeem01", false],
    [2, 28, "Turmeric for an even look. #himalayaid #himalayaturmeric @himalayaid", "https://vt.tiktok.com/ZShmTurm02/", true],
    [3, 52, "Vitamin C orange moisturizer, light and fresh. #himalayaid #himalayavitaminc #iklan @himalayaid", "https://shopee.co.id/Himalaya-Brightening-Vitamin-C-Orange-i.708.2201", false],
    [4, 38, "This neem moisturizer cures acne in 7 days #himalayaid #himalayaneem #ad", "https://id.shp.ee/hmNeem01", false],
    [5, 19, "Aloe vera gel for hot days #himalayaid #himalayaaloevera", "https://id.shp.ee/hmAloe04", false, 720, 1280],
    [6, 41, "Before after pakai turmeric, menghilangkan noda #himalayaid #himalayaturmeric #iklan @himalayaid", "https://vt.tiktok.com/ZShmTurm02/", false],
    [7, 12, "Quick look at the bundle #himalayaid #himalayabundle #ad @himalayaid", "https://id.shp.ee/hmBndl06", false],
    [8, 26, "Morning routine with Micro Boba #himalayaid #himalayamicroboba @himalayaid", "https://shopee.co.id/other-brand-gel-i.1.2", true, 1920, 1080],
    [9, 58, "Neem moisturizer, my daily pick. #himalayaid #himalayaneem #iklan @himalayaid", "https://shop.tiktok.com/view/product/1729384750011", false],
    [10, 35, "Aloe vera after a long day", "https://id.shp.ee/hmAloe04", false, 960, 540],
    [11, 72, "Full routine, slow version. #himalayaid #himalayavitaminc #ad @himalayaid", "https://id.shp.ee/hmVitc03", false],
  ]
  const videos: Video[] = videoSeeds.map(([who, sec, caption, link, toggle, width = 1080, height = 1920], i) => {
    const res = runChecks({ durationSec: sec, width, height, caption, link, commercialToggle: toggle }, PRODUCTS)
    const aff = active[who]
    const reviewed = i < 3
    return {
      id: `vid-${String(i + 1).padStart(3, "0")}`,
      affiliateId: aff.id,
      fileName: `${aff.handle.replace(/\W/g, "-")}-${i + 1}.mp4`,
      durationSec: sec, width, height, frames: [], caption, link, tiktokLink: null,
      platform: res.platform ?? (link.includes("tiktok") ? "TIKTOK" : "SHOPEE"),
      commercialToggle: toggle,
      productId: res.product?.id ?? null,
      checks: res.checks, score: res.score, status: res.status,
      reviewerChecklist: reviewed ? { productVisible: true, packInFirst3s: true, face: i === 1 ? "FACELESS" : "FACE" } : { productVisible: null, packInFirst3s: null, face: null },
      reviewedBy: reviewed ? "Himalaya team" : null,
      faceTag: null, tiktokVideo: null,
      createdAt: ago(12 - i, 9 + (i % 8)),
    }
  })

  // Sample requests: about 3 SKUs each. Nano goes through Seller Center, larger tiers are shipped by hand.
  const skuSets = [["neem", "turmeric", "orange"], ["boba", "aloe", "neem"], ["orange", "aloe", "boba"], ["bundle", "neem", "turmeric"], ["turmeric", "boba", "aloe"]]
  const sampleStatuses: SampleStatus[] = ["REQUESTED", "REQUESTED", "REQUESTED", "REQUESTED", "REQUESTED", "REQUESTED", "APPROVED", "APPROVED", "APPROVED", "APPROVED", "SHIPPED", "SHIPPED", "SHIPPED", "DELIVERED", "DELIVERED", "DELIVERED"]
  // Samples page agent, 16 Dec: mix both routes (Micro and Macro go by manual shipment), and give one creator a
  // second request so the "first request" check has a failing row. Index i matches sampleStatuses[i].
  const nanoPool = [...affiliates.filter((a) => a.status === "APPROVED" && a.tier === "NANO").slice(0, 10), ...active.slice(20, 26)]
  const bigPool = [...affiliates.filter((a) => a.status === "APPROVED" && a.tier !== "NANO"), ...active.filter((a) => a.tier === "MICRO" || a.tier === "MID" || a.tier === "MACRO")]
  const manualAt = new Set([1, 4, 7, 9, 11, 14])
  let nanoN = 0, bigN = 0
  const requesters = sampleStatuses.map((_, i) => (manualAt.has(i) ? bigPool[bigN++ % bigPool.length] : nanoPool[nanoN++ % nanoPool.length]))
  requesters[5] = requesters[13] // a repeat request: delivered earlier, asks again
  const samples: SampleRequest[] = sampleStatuses.map((status, i) => {
    const aff = requesters[i % requesters.length]
    return {
      id: `smp-${String(i + 1).padStart(3, "0")}`,
      affiliateId: aff.id,
      skus: skuSets[i % skuSets.length],
      route: aff.tier === "NANO" ? "SELLER_CENTER" : "MANUAL",
      status,
      // Newest requests wait; older ones moved further along.
      createdAt: ago(Math.round(1 + i * 0.8), 11),
      updatedAt: status === "REQUESTED" ? ago(Math.round(1 + i * 0.8), 11) : ago(Math.max(0, Math.round(i / 4)), 15),
      // Manual shipments already sent carry a made-up address and tracking number.
      ...(aff.tier !== "NANO" && (status === "SHIPPED" || status === "DELIVERED") ? { address: `Sample address, ${aff.city}`, tracking: `JNE 8800 41${String(20 + i)} 7731` } : {}),
    }
  })

  const activity: Activity[] = [
    { at: ago(15, 9), actor: "Desha 17", role: "DESHA" as const, action: "Uploaded the December 2026 list", detail: "1,734 names", targetIds: [] },
    { at: ago(12, 14), actor: "Himalaya team", role: "TEAM" as const, action: "Approved 1,488 names", detail: "December 2026 list, all checks passed", targetIds: [] },
    { at: ago(8, 10), actor: "Himalaya team", role: "TEAM" as const, action: "Approved 40 names", detail: "December 2026 list", targetIds: affiliates.filter((a) => a.status === "APPROVED").map((a) => a.id) },
    { at: ago(4, 16), actor: "Himalaya team", role: "TEAM" as const, action: "Reviewed 3 videos", detail: "Checklist filled, all passed", targetIds: videos.slice(0, 3).map((v) => v.id) },
    { at: ago(2, 11), actor: "Himalaya team", role: "TEAM" as const, action: "Marked 3 sample requests delivered", detail: "Seller Center and manual shipment", targetIds: samples.filter((s) => s.status === "DELIVERED").map((s) => s.id) },
    { at: ago(1, 9), actor: `@${active[4].handle}`, role: "CREATOR" as const, action: "Uploaded a video", detail: "Flagged for restricted words", targetIds: [videos[4].id, active[4].id] },
  ].map((a, i) => ({ ...a, id: `act-${String(i + 1).padStart(3, "0")}` })).reverse()

  // ---------- creator claims (seed 9) ----------
  const r2 = rng(16122026)
  const btw = (min: number, max: number) => Math.round(min + r2() * (max - min))
  const at = (days: number, hour = 10) => ago(days, hour)
  const plus = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86400000).toISOString()
  const claims: Claim[] = []
  let c = 0
  const ev = (kind: EvidenceKind, handle: string, agency: string, addedAt: string): Evidence =>
    ({ id: `evd-${String(claims.length + 1).padStart(3, "0")}-${kind === "CHAT" ? "c" : "s"}`, kind, fileName: kind === "CHAT" ? `outreach-${handle}.png` : `sample-approval-${handle}.png`, dataUrl: sampleEvidenceImage(kind, handle, agency), addedAt, addedBy: agency })
  const claim = (handle: string, agency: string, claimedAt: string, extra: Partial<Claim> = {}): Claim => {
    c += 1
    const item: Claim = {
      id: `clm-${String(c).padStart(3, "0")}`, handle, profileUrl: profileUrl(handle), agency, claimedAt,
      targetedCampaign: true, targetedAt: plus(claimedAt, 0.2), evidence: [], status: "CLAIMED", conflictWith: null,
      resolution: null, lockMetAt: null, endedAt: null, affiliateId: null, ...extra,
    }
    claims.push(item)
    return item
  }
  const monthAgo: Record<string, [number, number]> = { "2026-09": [100, 80], "2026-10": [70, 50], "2026-11": [40, 22] }
  // Active creators: claimed in their month, in the Targeted Campaign, first sale inside the lock.
  const firstClaim = new Map<string, Claim>()
  for (const a of affiliates.filter((x) => x.status === "ACTIVE")) {
    const [from, to] = monthAgo[a.submittedMonth]
    const when = at(btw(to, from), 9 + btw(0, 8))
    const item = claim(a.handle, a.agency, when, { lockMetAt: plus(when, btw(2, 9)), affiliateId: a.id, evidence: r2() < 0.35 ? [ev("CHAT", a.handle, a.agency, when)] : [] })
    firstClaim.set(a.handle, item)
  }
  // December approved (Desha 17): the 14-day lock still runs. Every fifth is not in the Targeted Campaign yet.
  const decApproved = affiliates.filter((a) => a.status === "APPROVED" && a.submittedMonth === CURRENT_MONTH)
  decApproved.forEach((a, i) => {
    const when = at(btw(3, 11), 9 + btw(0, 8))
    const inCampaign = i % 5 !== 4
    claim(a.handle, AGENCY, when, { affiliateId: a.id, targetedCampaign: inCampaign, targetedAt: inCampaign ? plus(when, 0.3) : null, evidence: i % 3 === 0 ? [ev("SAMPLE_APPROVAL", a.handle, AGENCY, when)] : [] })
  })
  // December duplicates: Desha 17 listed creators another agency claimed earlier. 11 were decided (first kept), 3 are open conflicts.
  const dupRows = waiting.filter((a) => otherAgencyActive.some((o) => o.handle === a.handle))
  const activity2: Omit<Activity, "id">[] = []
  dupRows.forEach((a, k) => {
    const first = firstClaim.get(a.handle)!
    const when = at(8 - (k % 4), 10 + (k % 6))
    const open = k < 3
    const item = claim(a.handle, AGENCY, when, {
      affiliateId: a.id, conflictWith: first.id, status: open ? "CONFLICT" : "RELEASED",
      targetedCampaign: k !== 1, targetedAt: k !== 1 ? plus(when, 0.1) : null,
      evidence: open ? [ev("CHAT", a.handle, AGENCY, when)] : [],
      resolution: open ? null : { decision: "KEEP_FIRST", note: `First claim kept. ${first.agency} registered the creator earlier and has sales.`, by: "Himalaya team", at: at(5, 15) },
      endedAt: open ? null : at(5, 15),
    })
    if (open && !first.evidence.length) first.evidence.push(ev("SAMPLE_APPROVAL", a.handle, first.agency, first.claimedAt))
    if (open) activity2.push({ at: when, actor: AGENCY, role: "DESHA", action: `Claimed @${a.handle}`, detail: `Conflict: claimed by ${first.agency} on ${shortDate(first.claimedAt)}`, targetIds: [item.id, first.id, a.id] })
  })
  if (dupRows.length > 3) activity2.push({ at: at(5, 15), actor: "Himalaya team", role: "TEAM", action: `Kept the first claim on ${dupRows.length - 3} creators`, detail: "Later claims by Desha 17 released", targetIds: claims.filter((x) => x.status === "RELEASED").map((x) => x.id) })
  // A fourth conflict: Agency C claims a Desha 17 creator who is not in Desha 17's Targeted Campaign yet. The rule suggests a transfer.
  const notInCampaign = claims.find((x) => x.agency === AGENCY && !x.targetedCampaign && x.status === "CLAIMED")!
  notInCampaign.evidence = []
  const cClaim = claim(notInCampaign.handle, AGENCY_C, at(2, 13), { status: "CONFLICT", conflictWith: notInCampaign.id, evidence: [ev("CHAT", notInCampaign.handle, AGENCY_C, at(2, 13)), ev("SAMPLE_APPROVAL", notInCampaign.handle, AGENCY_C, at(2, 14))] })
  activity2.push({ at: cClaim.claimedAt, actor: AGENCY_C, role: "DESHA", action: `Claimed @${cClaim.handle}`, detail: `Conflict: claimed by ${AGENCY} on ${shortDate(notInCampaign.claimedAt)}`, targetIds: [cClaim.id, notInCampaign.id] })
  // New creators claimed by the sample agencies: two expired (no video and no sale in 14 days), three with the lock running.
  const fresh = (i: number) => `${FIRST[(i * 7) % FIRST.length]}.${LAST[(i * 3 + 5) % LAST.length]}${i}`.toLowerCase()
  ;[[AGENCY_B, 26], [AGENCY_B, 19]].forEach(([agency, days], i) => {
    const when = at(days as number, 11)
    const item = claim(fresh(i + 1), agency as string, when, { status: "EXPIRED", endedAt: plus(when, LOCK_DAYS), evidence: [ev("CHAT", fresh(i + 1), agency as string, when)] })
    activity2.push({ at: item.endedAt!, actor: "Himalaya Hub", role: "TEAM", action: `Claim on @${item.handle} expired`, detail: `${agency}: no video and no sale within ${LOCK_DAYS} days. Open for any agency.`, targetIds: [item.id] })
  })
  ;[[AGENCY_C, 6], [AGENCY_C, 1], [AGENCY_B, 4]].forEach(([agency, days], i) => {
    const when = at(days as number, 14)
    claim(fresh(i + 4), agency as string, when, { targetedCampaign: i !== 1, targetedAt: i !== 1 ? plus(when, 0.2) : null, evidence: i === 0 ? [ev("CHAT", fresh(i + 4), agency as string, when)] : [] })
  })

  const seedActiveByTier = (tier: Tier) => affiliates.filter((a) => a.status === "ACTIVE" && a.tier === tier).length
  const dec = affiliates.filter((a) => a.submittedMonth === CURRENT_MONTH)
  const D = CONTRACT_TOTALS.december

  return {
    version: SEED_VERSION,
    affiliates,
    products: PRODUCTS,
    videos,
    samples,
    activity: [...activity, ...activity2.map((a, i) => ({ ...a, id: `act-c${String(i + 1).padStart(3, "0")}` }))].sort((a, b) => b.at.localeCompare(a.at)),
    agencies: AGENCIES,
    claims,
    counters: {
      target: CONTRACT_TOTALS.target,
      hiddenActiveByTier: {
        NANO: CONTRACT_TOTALS.byTier.NANO - seedActiveByTier("NANO"),
        MICRO: CONTRACT_TOTALS.byTier.MICRO - seedActiveByTier("MICRO"),
        MID: CONTRACT_TOTALS.byTier.MID - seedActiveByTier("MID"),
        MACRO: CONTRACT_TOTALS.byTier.MACRO - seedActiveByTier("MACRO"),
        MEGA: CONTRACT_TOTALS.byTier.MEGA - seedActiveByTier("MEGA"),
      },
      hiddenSubmission: {
        [CURRENT_MONTH]: {
          total: D.total - dec.length,
          approved: D.approved - dec.filter((a) => a.status === "APPROVED").length,
          waiting: D.waiting - dec.filter((a) => a.status === "WAITING").length,
          rejected: D.rejected - dec.filter((a) => a.status === "REJECTED").length,
        },
      },
    },
    seq: 1000,
  }
}
