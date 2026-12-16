// Albarsha performance fee (Full Commission model). Thomas, 16 Dec 2026. Proposed.
// The fee is a % of NMV (completed affiliate orders, from the Shopee AMS report), charged to Himalaya.
// It sits on top of the creator commission, which Shopee or TikTok pays to the creator.
// Thomas wrote "med and micro". There is no Mid tier, so 15% maps to Micro (open question in keputusan.md).
// Pure functions, tested by src/lib/fees.test.ts (npm test).
import type { Tier } from "../store/types"

/** Albarsha fee in percent of NMV, per creator tier. */
export const ALBARSHA_FEE: Record<Tier, number> = { MEGA: 10, MACRO: 10, MICRO: 15, NANO: 18 }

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
  const tiers: Tier[] = ["NANO", "MICRO", "MACRO", "MEGA"]
  const byTier: TierFee[] = tiers.map((tier) => {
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
