// Display helpers. English UI, Indonesian Rupiah.
import type { AffiliateStatus, Platform, SampleStatus, Tier, VideoStatus } from "@/store/types"

/** "2026-12" to "December 2026" */
export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
}

export const num = (n: number) => n.toLocaleString("en-US")
export const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

/** Short followers: 9,800 / 45.2K / 1.2M */
export function followers(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
  if (n >= 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K`
  return num(n)
}

/** Rp 4.1M, Rp 850K, Rp 0 */
export function rupiah(n: number) {
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
  if (n >= 1000) return `Rp ${Math.round(n / 1000)}K`
  return `Rp ${num(n)}`
}

export const date = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? iso + "T12:00:00+07:00" : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }) : ""

export function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.round(diff / 60000)
  if (min < 1) return "Just now"
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 8) return `${d} ${d === 1 ? "day" : "days"} ago`
  return date(iso)
}

/** Every tier, smallest first. Mid (100K to 500K) added 17 Dec 2026, Proposed. */
export const TIERS: Tier[] = ["NANO", "MICRO", "MID", "MACRO", "MEGA"]
export const TIER_LABEL: Record<Tier, string> = { NANO: "Nano", MICRO: "Micro", MID: "Mid", MACRO: "Macro", MEGA: "Mega" }
export const TIER_RANGE: Record<Tier, string> = { NANO: "Under 10K", MICRO: "10K to 100K", MID: "100K to 500K", MACRO: "500K to 1M", MEGA: "Over 1M" }
export const TIER_COLOR: Record<Tier, string> = { NANO: "var(--dot-nano)", MICRO: "var(--dot-micro)", MID: "var(--dot-mid)", MACRO: "var(--dot-macro)", MEGA: "var(--dot-mega)" }
export const PLATFORM_LABEL: Record<Platform, string> = { SHOPEE: "Shopee", TIKTOK: "TikTok", BOTH: "Shopee and TikTok" }
export const STATUS_LABEL: Record<AffiliateStatus, string> = { WAITING: "Waiting", APPROVED: "Approved", ACTIVE: "Active", REJECTED: "Rejected" }
export const VIDEO_STATUS_LABEL: Record<VideoStatus, string> = { PASSED: "Passed", NEEDS_REVIEW: "Needs review", NOT_USED: "Not used" }
export const SAMPLE_STATUS_LABEL: Record<SampleStatus, string> = { REQUESTED: "Requested", APPROVED: "Approved", SHIPPED: "Shipped", DELIVERED: "Delivered", REJECTED: "Rejected" }

export const initials = (name: string) => name.trim().replace(/^@/, "").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase()

/** "3 Dec 2026, 14:05" in Jakarta time. */
export const dateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }) : ""
