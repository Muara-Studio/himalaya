// Albarsha performance fee tests. Run: npm test.
import { test } from "node:test"
import assert from "node:assert/strict"
import { ALBARSHA_FEE, albarshaFee, FEE_BASIS, FEE_TIERS, feeSummary, sampleNmv } from "./fees.ts"

test("rates (Thomas, 17 Dec): Nano, Micro and Mid 15%; Macro and Mega 10%", () => {
  assert.deepEqual(ALBARSHA_FEE, { MEGA: 10, MACRO: 10, MID: 15, MICRO: 15, NANO: 15 })
  assert.deepEqual(FEE_TIERS, ["NANO", "MICRO", "MID", "MACRO", "MEGA"])
  assert.match(FEE_BASIS, /NMV/)
})

test("fee is the tier rate of NMV, rounded to the Rupiah", () => {
  assert.equal(albarshaFee(1_000_000, "NANO"), 150_000)
  assert.equal(albarshaFee(1_000_000, "MICRO"), 150_000)
  assert.equal(albarshaFee(1_000_000, "MID"), 150_000)
  assert.equal(albarshaFee(1_000_000, "MACRO"), 100_000)
  assert.equal(albarshaFee(1_000_000, "MEGA"), 100_000)
  assert.equal(albarshaFee(333, "NANO"), 50)
  assert.equal(albarshaFee(0, "NANO"), 0)
  assert.equal(albarshaFee(-5, "MEGA"), 0)
  assert.equal(albarshaFee(NaN, "MEGA"), 0)
})

test("sample NMV is 86% to 94% of GMV and fixed per creator", () => {
  for (const id of ["aff-0001", "aff-0002", "aff-0042", "aff-0099"]) {
    const n = sampleNmv(10_000_000, id)
    assert.ok(n >= 8_600_000 && n <= 9_400_000, `${id}: ${n}`)
    assert.equal(n, sampleNmv(10_000_000, id))
  }
  assert.equal(sampleNmv(0, "aff-0001"), 0)
})

test("summary: by-tier fees add up to the total", () => {
  const rows = [
    { tier: "NANO" as const, gmv: 2_000_000, nmv: 1_800_000 },
    { tier: "NANO" as const, gmv: 1_000_000, nmv: 900_001 },
    { tier: "MICRO" as const, gmv: 10_000_000, nmv: 9_000_000 },
    { tier: "MID" as const, gmv: 20_000_000, nmv: 18_000_000 },
    { tier: "MEGA" as const, gmv: 50_000_000, nmv: 45_000_000 },
  ]
  const s = feeSummary(rows)
  assert.equal(s.fee, s.byTier.reduce((n, t) => n + t.fee, 0))
  assert.equal(s.nmv, 74_700_001)
  assert.equal(s.gmv, 83_000_000)
  assert.equal(s.byTier.length, 5)
  const nano = s.byTier.find((t) => t.tier === "NANO")!
  assert.deepEqual([nano.creators, nano.fee, nano.rate], [2, 270_000 + 135_000, 15])
  assert.equal(s.byTier.find((t) => t.tier === "MACRO")!.fee, 0)
  assert.equal(s.byTier.find((t) => t.tier === "MID")!.fee, 2_700_000)
  assert.equal(s.fee, 405_000 + 1_350_000 + 2_700_000 + 4_500_000)
})
