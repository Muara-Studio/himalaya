// Seed data. About 300 sample creator records plus counters, so the screens read the contract numbers:
// active 6,912 of 15,000; December list 1,734 names, 1,528 approved, 206 waiting; Nano 6,410, Micro 402, Macro 86, Mega 14.
// Names, handles, followers and GMV are made up sample data. Deterministic: the same seed every time.
import { runChecks } from "../lib/checks"
import { PRODUCTS } from "./products"
import type { Activity, Affiliate, AffiliateStatus, Db, Platform, SampleRequest, SampleStatus, Tier, Video } from "./types"

export const SEED_VERSION = 8 // 8: checks earn points (length and resolution scales, partial hashtags), face tag (16 Dec review). 7: 7: sample requests mix both routes, newest requests still waiting (samples page agent, 16 Dec)
export const CURRENT_MONTH = "2026-12"
export const TODAY = "2026-12-16"
export const AGENCY = "Desha 17"
export const OTHER_AGENCY = "Other agency"

export const CONTRACT_TOTALS = {
  active: 6912,
  target: 15000,
  byTier: { NANO: 6410, MICRO: 402, MACRO: 86, MEGA: 14 } as Record<Tier, number>,
  december: { total: 1734, approved: 1528, waiting: 206, rejected: 0 },
}

export const COMMISSION: Record<Tier, number> = { NANO: 7, MICRO: 15, MACRO: 20, MEGA: 25 }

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

export function tierFor(followers: number): Tier {
  if (followers >= 1_000_000) return "MEGA"
  if (followers >= 100_000) return "MACRO"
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
    tier === "NANO" ? between(1200, 9800) : tier === "MICRO" ? between(10500, 96000) : tier === "MACRO" ? between(104000, 880000) : between(1_050_000, 2_400_000)
  const platformFor = (): Platform => { const x = r(); return x < 0.55 ? "SHOPEE" : x < 0.8 ? "BOTH" : "TIKTOK" }

  function make(tier: Tier, status: AffiliateStatus, month: string, agency: string, extra: Partial<Affiliate> = {}): Affiliate {
    n += 1
    const first = pick(FIRST), last = pick(LAST)
    let handle = `${first}.${last}`.toLowerCase()
    while (usedHandles.has(handle)) handle = `${first.toLowerCase()}${last.toLowerCase().slice(0, 3)}${between(2, 98)}`
    usedHandles.add(handle)
    const active = status === "ACTIVE"
    const gmv = !active ? 0 : tier === "NANO" ? between(150, 3000) * 1000 : tier === "MICRO" ? between(2000, 12000) * 1000 : tier === "MACRO" ? between(8000, 30000) * 1000 : between(25000, 60000) * 1000
    return {
      id: `aff-${String(n).padStart(4, "0")}`,
      handle, name: `${first} ${last}`, city: pick(CITIES),
      platform: platformFor(), tier, followers: followersFor(tier), agency, status, submittedMonth: month,
      affiliateCenter: true, followersVerified: true, duplicateOf: null,
      samplesSent: active ? 3 : 0,
      lastSaleDate: active ? ago(between(0, 20)).slice(0, 10) : null,
      commissionRate: COMMISSION[tier],
      gmv, orders: active ? Math.max(1, Math.round(gmv / between(70000, 110000))) : 0,
      decisionReason: null,
      decidedBy: status === "WAITING" ? null : "Himalaya team",
      decidedAt: status === "WAITING" ? null : ago(between(2, 40)),
      ...extra,
    }
  }

  const affiliates: Affiliate[] = []

  // 60 active affiliates from earlier months (with sales), split over both agencies.
  const activeTiers: Tier[] = [...Array(40).fill("NANO"), ...Array(12).fill("MICRO"), ...Array(6).fill("MACRO"), ...Array(2).fill("MEGA")]
  const months = ["2026-09", "2026-10", "2026-11"]
  activeTiers.forEach((tier, i) => affiliates.push(make(tier, "ACTIVE", months[i % 3], i % 4 === 3 ? OTHER_AGENCY : AGENCY)))
  const otherAgencyActive = affiliates.filter((a) => a.agency === OTHER_AGENCY)

  // 6 rejected in November, with a reason.
  const reasons = ["Followers could not be verified", "Content does not fit the brand", "Already listed by another agency", "No Affiliate Center access"]
  for (let i = 0; i < 6; i++) affiliates.push(make(i < 5 ? "NANO" : "MICRO", "REJECTED", "2026-11", AGENCY, { decisionReason: reasons[i % reasons.length] }))

  // December list from Desha 17: 40 approved sample records.
  const decApprovedTiers: Tier[] = [...Array(32).fill("NANO"), ...Array(6).fill("MICRO"), ...Array(2).fill("MACRO")]
  decApprovedTiers.forEach((tier) => affiliates.push(make(tier, "APPROVED", CURRENT_MONTH, AGENCY, { decidedAt: ago(between(1, 10)) })))

  // December list: 206 waiting. 165 pass every check; 41 fail one (14 duplicates, 15 not verified, 12 no Affiliate Center).
  const waitTiers: Tier[] = [...Array(170).fill("NANO"), ...Array(28).fill("MICRO"), ...Array(7).fill("MACRO"), "MEGA"]
  const waiting = waitTiers.map((tier) => make(tier, "WAITING", CURRENT_MONTH, AGENCY))
  // Spread the failing rows through the list so they are not all on page one or all at the end.
  const failIdx = waiting.map((_, i) => i).filter((i) => i % 5 === 2).slice(0, 41)
  failIdx.forEach((i, k) => {
    const a = waiting[i]
    if (k < 14) {
      const original = otherAgencyActive[k % otherAgencyActive.length]
      a.duplicateOf = original.id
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
  const bigPool = [...affiliates.filter((a) => a.status === "APPROVED" && a.tier !== "NANO"), ...active.filter((a) => a.tier === "MICRO" || a.tier === "MACRO")]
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

  const seedActiveByTier = (tier: Tier) => affiliates.filter((a) => a.status === "ACTIVE" && a.tier === tier).length
  const dec = affiliates.filter((a) => a.submittedMonth === CURRENT_MONTH)
  const D = CONTRACT_TOTALS.december

  return {
    version: SEED_VERSION,
    affiliates,
    products: PRODUCTS,
    videos,
    samples,
    activity,
    counters: {
      target: CONTRACT_TOTALS.target,
      hiddenActiveByTier: {
        NANO: CONTRACT_TOTALS.byTier.NANO - seedActiveByTier("NANO"),
        MICRO: CONTRACT_TOTALS.byTier.MICRO - seedActiveByTier("MICRO"),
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
