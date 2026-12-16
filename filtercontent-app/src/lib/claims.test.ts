// Creator claim rules. Run: npm test.
import { test } from "node:test"
import assert from "node:assert/strict"
import { decide, firstActivityInLock, gapLabel, isActive, lockLabel, lockState, normHandle, profileUrl, rivalClaim, shouldExpire, suggestDecision } from "./claims.ts"
import type { Claim } from "../store/types"

const base = (over: Partial<Claim>): Claim => ({
  id: "c", handle: "dewi.wulandari", profileUrl: "", agency: "Desha 17", claimedAt: "2026-12-01T03:00:00.000Z", targetedCampaign: true, targetedAt: null,
  evidence: [], status: "CLAIMED", conflictWith: null, resolution: null, lockMetAt: null, endedAt: null, affiliateId: null, ...over,
})
const DAY = 86_400_000

test("username and profile link", () => {
  assert.equal(normHandle(" @Dewi.Wulandari "), "dewi.wulandari")
  assert.equal(profileUrl("@Dewi.W"), "https://shopee.co.id/dewi.w")
})

test("rival: the earlier active claim by another agency", () => {
  const a = base({ id: "a", agency: "Agency B (sample)", claimedAt: "2026-11-01T00:00:00Z" })
  const b = base({ id: "b", agency: "Desha 17", claimedAt: "2026-12-01T00:00:00Z", status: "CONFLICT" })
  assert.equal(rivalClaim([a, b], "dewi.wulandari", "Desha 17")?.id, "a")
  assert.equal(rivalClaim([a, b], "dewi.wulandari", "Agency B (sample)"), null, "the first claim has no rival")
  assert.equal(rivalClaim([a, b], "someone.else", "Desha 17"), null)
  assert.equal(rivalClaim([{ ...a, status: "RELEASED" }, b], "dewi.wulandari", "Desha 17"), null, "released claims do not count")
  assert.equal(rivalClaim([{ ...a, status: "EXPIRED" }, b], "dewi.wulandari", "Desha 17"), null, "expired claims do not count")
  assert.equal(rivalClaim([a], "dewi.wulandari", "Agency C (sample)")?.id, "a", "no own claim: any active rival")
  assert.ok(isActive({ status: "CONFLICT" }) && !isActive({ status: "EXPIRED" }))
})

test("decisions: keep the first, transfer, release", () => {
  assert.deepEqual(decide("KEEP_FIRST"), { first: "CLAIMED", later: "RELEASED" })
  assert.deepEqual(decide("TRANSFER"), { first: "RELEASED", later: "CLAIMED" })
  assert.deepEqual(decide("RELEASE"), { first: "RELEASED", later: "RELEASED" })
})

test("suggestion: first claim in a Targeted Campaign wins", () => {
  const early = "2026-12-01T00:00:00Z", late = "2026-12-05T00:00:00Z"
  assert.equal(suggestDecision({ claimedAt: early, targetedCampaign: true }, { claimedAt: late, targetedCampaign: true }), "KEEP_FIRST")
  assert.equal(suggestDecision({ claimedAt: early, targetedCampaign: false }, { claimedAt: late, targetedCampaign: true }), "TRANSFER")
  assert.equal(suggestDecision({ claimedAt: early, targetedCampaign: false }, { claimedAt: late, targetedCampaign: false }), "KEEP_FIRST")
})

test("14-day lock: countdown, met, ended, expiry", () => {
  const c = base({})
  const start = new Date(c.claimedAt).getTime()
  const s8 = lockState(c, start + 8 * DAY)
  assert.deepEqual([s8.state, s8.state === "RUNNING" && s8.daysLeft], ["RUNNING", 6])
  assert.equal(lockLabel(s8), "Lock ends in 6 days")
  assert.equal(lockLabel(lockState(c, start + 13.5 * DAY)), "Lock ends in 1 day")
  assert.equal(lockState(c, start + 14 * DAY).state, "ENDED")
  assert.ok(shouldExpire(c, start + 15 * DAY))
  assert.ok(!shouldExpire(c, start + 10 * DAY))
  assert.ok(!shouldExpire({ ...c, status: "CONFLICT" }, start + 30 * DAY), "a conflict waits for the team")
  assert.ok(!shouldExpire({ ...c, lockMetAt: "2026-12-04T00:00:00Z" }, start + 30 * DAY), "posted or sold")
  assert.equal(lockLabel(lockState({ ...c, lockMetAt: "2026-12-04T00:00:00Z" }, start)), "Lock met: posted or sold")
})

test("activity inside the lock window", () => {
  const c = base({})
  assert.equal(firstActivityInLock(c, ["2026-12-20", "2026-12-05T10:00:00Z", null]), "2026-12-05T10:00:00Z")
  assert.equal(firstActivityInLock(c, ["2026-12-01"]), "2026-12-01", "a sale on the claim day counts")
  assert.equal(firstActivityInLock(c, ["2026-12-16T03:00:01Z", "2026-11-20"]), null, "after the lock or long before it")
})

test("gap between two claims", () => {
  assert.equal(gapLabel("2026-12-01T00:00:00Z", "2026-12-07T03:00:00Z"), "6 days 3 h")
  assert.equal(gapLabel("2026-12-01T00:00:00Z", "2026-12-01T04:00:00Z"), "4 h")
  assert.equal(gapLabel("2026-12-01T00:00:00Z", "2026-12-01T00:12:00Z"), "12 min")
})
