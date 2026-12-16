// Creator claims: who owns a creator's commission between agencies. Replaces the shared Google Sheet (Thomas, 16 Dec 2026).
// Rule: the first agency to register a Shopee username and add the creator to its Targeted Campaign owns that creator.
// A later claim by another agency is a Conflict until the Himalaya team keeps the first, transfers, or releases.
// Lock period: a claimed creator with no video and no sale within 14 days of the claim becomes Expired; another agency can claim then.
// Pure functions, tested by src/lib/claims.test.ts (npm test).
import type { Claim, ClaimDecision } from "../store/types"

export const LOCK_DAYS = 14
const DAY = 86_400_000

export const normHandle = (h: string) => h.trim().replace(/^@/, "").toLowerCase()
export const profileUrl = (handle: string) => `https://shopee.co.id/${normHandle(handle)}`

/** Claimed and Conflict claims still count. Released and Expired do not. */
export const isActive = (c: Pick<Claim, "status">) => c.status === "CLAIMED" || c.status === "CONFLICT"

/**
 * The earlier active claim by another agency that beats this agency on a handle, or null.
 * With an active own claim, only a rival claimed before it counts. Without one, any active rival counts.
 */
export function rivalClaim(claims: Claim[], handle: string, agency: string): Claim | null {
  const h = normHandle(handle)
  const onHandle = claims.filter((c) => c.handle === h && isActive(c)).sort((a, b) => a.claimedAt.localeCompare(b.claimedAt))
  const own = onHandle.find((c) => c.agency === agency)
  return onHandle.find((c) => c.agency !== agency && (!own || c.claimedAt < own.claimedAt)) ?? null
}

/** When the 14-day lock ends. */
export const lockEnds = (c: Pick<Claim, "claimedAt">) => new Date(new Date(c.claimedAt).getTime() + LOCK_DAYS * DAY).toISOString()

/** The first video or sale inside the lock window, or null. */
export function firstActivityInLock(c: Pick<Claim, "claimedAt">, dates: (string | null | undefined)[]): string | null {
  const start = new Date(c.claimedAt).getTime() - DAY // a sale date has no time, so allow the claim day
  const end = new Date(lockEnds(c)).getTime()
  const inside = dates.filter((d): d is string => !!d).filter((d) => { const t = new Date(d).getTime(); return t >= start && t <= end }).sort()
  return inside[0] ?? null
}

export type LockState = { state: "MET"; at: string } | { state: "RUNNING"; daysLeft: number; ends: string } | { state: "ENDED"; ends: string }

/** MET: posted or sold inside the lock. RUNNING: countdown. ENDED: no activity and the 14 days are over. */
export function lockState(c: Pick<Claim, "claimedAt" | "lockMetAt">, now: number): LockState {
  if (c.lockMetAt) return { state: "MET", at: c.lockMetAt }
  const ends = lockEnds(c)
  const left = new Date(ends).getTime() - now
  return left > 0 ? { state: "RUNNING", daysLeft: Math.ceil(left / DAY), ends } : { state: "ENDED", ends }
}

/** A Claimed claim expires when its lock ended without a video or a sale. Conflicts wait for the Himalaya team. */
export const shouldExpire = (c: Pick<Claim, "status" | "claimedAt" | "lockMetAt">, now: number) => c.status === "CLAIMED" && lockState(c, now).state === "ENDED"

/** "Lock ends in 6 days" */
export function lockLabel(s: LockState) {
  if (s.state === "MET") return "Lock met: posted or sold"
  if (s.state === "ENDED") return "Lock ended"
  return s.daysLeft <= 1 ? "Lock ends in 1 day" : `Lock ends in ${s.daysLeft} days`
}

/**
 * What the rule says for a conflict: the owner is the earliest claim that is in its agency's Targeted Campaign.
 * If neither is, the earliest claim. KEEP_FIRST or TRANSFER.
 */
export function suggestDecision(first: Pick<Claim, "claimedAt" | "targetedCampaign">, later: Pick<Claim, "claimedAt" | "targetedCampaign">): Exclude<ClaimDecision, "RELEASE"> {
  if (first.targetedCampaign || !later.targetedCampaign) return "KEEP_FIRST"
  return "TRANSFER"
}

/** New statuses after a decision on a conflict. KEEP_FIRST: later released. TRANSFER: first released, later claimed. RELEASE: both released. */
export function decide(decision: ClaimDecision): { first: Claim["status"]; later: Claim["status"] } {
  if (decision === "KEEP_FIRST") return { first: "CLAIMED", later: "RELEASED" }
  if (decision === "TRANSFER") return { first: "RELEASED", later: "CLAIMED" }
  return { first: "RELEASED", later: "RELEASED" }
}

/** Time between two claims in words: "6 days 3 h", "4 h", "12 min". */
export function gapLabel(a: string, b: string) {
  const ms = Math.abs(new Date(b).getTime() - new Date(a).getTime())
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000)
  if (d) return `${d} ${d === 1 ? "day" : "days"}${h ? ` ${h} h` : ""}`
  if (h) return `${h} h${m ? ` ${m} min` : ""}`
  return `${m} min`
}
