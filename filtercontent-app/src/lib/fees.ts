// Albarsha performance fee (Full Commission model). Thomas, 16 Dec 2026; rates set 17 Dec 2026. Proposed.
// The fee is a % of NMV (completed affiliate orders, from the Shopee AMS report), charged to Himalaya.
// It sits on top of the creator commission, which Shopee or TikTok pays to the creator.
// Thomas, 17 Dec 2026: Nano, Micro and Mid 15%; Macro and Mega 10%. Mid (100K to 500K) is our band proposal.
// Pure functions, tested by src/lib/fees.test.ts (npm test).
import type { Tier } from "../store/types"

/** Smallest first. Same order as TIERS in format.ts (kept here so node --test needs no app aliases). */
export const FEE_TIERS: Tier[] = ["NANO", "MICRO", "MID", "MACRO", "MEGA"]

/** Albarsha fee in percent of NMV, per creator tier. */
export const ALBARSHA_FEE: Record<Tier, number> = { MEGA: 10, MACRO: 10, MID: 15, MICRO: 15, NANO: 15 }

export const FEE_BASIS = "% of NMV (completed affiliate orders, from the AMS report)"

/** Sample data: NMV is about 90% of GMV (cancellations and returns removed). 86% to 94%, fixed per creator id. */
export function sampleNmv(gmv: number, id: string): number {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const share = 0.86 + (h % 9) / 100
  return Math.round(gmv * share)
}

/** Fee in Rupiah for one creator, rounded to the Rupiah. */
export function albarshaFee(nmv: number, tier: Tier): number {
  if (!Number.isFinite(nmv) || nmv <= 0) return 0
  return Math.round((nmv * ALBARSHA_FEE[tier]) / 100)
}

export interface FeeRow { tier: Tier; gmv: number; nmv: number }
export interface TierFee { tier: Tier; creators: number; gmv: number; nmv: number; fee: number; rate: number }

/** Totals and a by-tier breakdown. The by-tier fees add up to the total fee. */
export function feeSummary(rows: FeeRow[]) {
  const byTier: TierFee[] = FEE_TIERS.map((tier) => {
    const list = rows.filter((r) => r.tier === tier)
    return {
      tier, rate: ALBARSHA_FEE[tier], creators: list.length,
      gmv: list.reduce((s, r) => s + r.gmv, 0),
      nmv: list.reduce((s, r) => s + r.nmv, 0),
      fee: list.reduce((s, r) => s + albarshaFee(r.nmv, r.tier), 0),
    }
  })
  return {
    gmv: byTier.reduce((s, t) => s + t.gmv, 0),
    nmv: byTier.reduce((s, t) => s + t.nmv, 0),
    fee: byTier.reduce((s, t) => s + t.fee, 0),
    byTier,
  }
}
