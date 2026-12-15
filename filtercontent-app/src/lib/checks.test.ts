// Quick tests for the video checks. Run: npm test (node --test, types stripped by Node 22).
import { test } from "node:test"
import assert from "node:assert/strict"
import { checkLinks, checkAdLabel, checkDuration, checkResolution, checkVertical, reviewerChecks, checkHashtags, checkMention, findRestrictedWords, matchProductLink, runChecks } from "./checks.ts"
import { PRODUCTS } from "../store/products.ts"

test("duration 15 to 60 s", () => {
  assert.equal(checkDuration(10).pass, false)
  assert.equal(checkDuration(15).pass, true)
  assert.equal(checkDuration(60).pass, true)
  assert.equal(checkDuration(75).pass, false)
  assert.equal(checkDuration(NaN).pass, false)
})

test("product links", () => {
  assert.equal(matchProductLink("https://id.shp.ee/hmNeem01", PRODUCTS).ok, true)
  assert.equal(matchProductLink("https://vt.tiktok.com/ZShmBoba05/", PRODUCTS).ok, true)
  assert.equal(matchProductLink("https://shopee.co.id/Himalaya-Acne-Calming-Neem-Moisturizer-i.708.1945", PRODUCTS).ok, true)
  assert.equal(matchProductLink("https://shop.tiktok.com/view/product/1729384750013?x=1", PRODUCTS).ok, true)
  assert.equal(matchProductLink("https://shope.ee/unknown123", PRODUCTS).ok, false)
  assert.equal(matchProductLink("https://shopee.co.id/other-brand-serum-i.1.2", PRODUCTS).ok, false)
  assert.equal(matchProductLink("https://example.com/neem", PRODUCTS).ok, false)
  assert.equal(matchProductLink("", PRODUCTS).ok, false)
})

test("hashtags, mention, ad label", () => {
  const neem = PRODUCTS[0]
  assert.equal(checkHashtags("#HimalayaID #himalayaneem", neem, PRODUCTS).pass, true)
  assert.equal(checkHashtags("#himalayaid only", neem, PRODUCTS).pass, false)
  assert.equal(checkHashtags("#himalayaid #himalayaturmeric", neem, PRODUCTS).pass, false)
  assert.equal(checkHashtags("#himalayaidx #himalayaneem", neem, PRODUCTS).pass, false)
  assert.equal(checkMention("thanks @HimalayaID!").pass, true)
  assert.equal(checkMention("email me@himalayaid.com").pass, false)
  assert.equal(checkAdLabel("#iklan", false).pass, true)
  assert.equal(checkAdLabel("#adventure", false).pass, false)
  assert.equal(checkAdLabel("no tag", true).pass, true)
})

test("restricted words with suggestions", () => {
  const found = findRestrictedWords("It cures acne in 7 days. Before & after! Menghilangkan noda, antibacterial.")
  assert.deepEqual(found.map((f) => f.word), ["cures", "menghilangkan", "antibacterial", "7 days", "before after"])
  assert.ok(found.every((f) => f.suggestion.length > 0))
  assert.equal(findRestrictedWords("helps care for my skin").length, 0)
})

test("vertical 9:16 and 720p", () => {
  assert.equal(checkVertical(1080, 1920).pass, true)
  assert.equal(checkVertical(720, 1280).pass, true)
  assert.equal(checkVertical(1920, 1080).pass, false)
  assert.equal(checkVertical(1080, 1080).pass, false)
  assert.equal(checkVertical(1080, 1350).pass, false) // 4:5 is vertical but not 9:16
  assert.equal(checkVertical(0, 0).pass, false)
  assert.equal(checkResolution(1080, 1920).pass, true)
  assert.equal(checkResolution(720, 1280).pass, true)
  assert.equal(checkResolution(540, 960).pass, false)
  assert.equal(checkResolution(1920, 1080).pass, true)
})

test("every check names its source", () => {
  const res = runChecks({ durationSec: 30, width: 1080, height: 1920, caption: "x", link: "", commercialToggle: false }, PRODUCTS)
  assert.ok(res.checks.every((c) => ["From the video file", "From the caption", "From the link"].includes(c.source)))
  assert.ok(reviewerChecks({ productVisible: true, packInFirst3s: null, face: null }).every((c) => c.source === "Reviewer" && c.weight === 0))
})

test("platform tabs: Shopee, TikTok, Both", () => {
  const shopee = "https://id.shp.ee/hmNeem01", tiktok = "https://vt.tiktok.com/ZShmNeem01/"
  assert.equal(matchProductLink(shopee, PRODUCTS, "SHOPEE").ok, true)
  assert.equal(matchProductLink(tiktok, PRODUCTS, "SHOPEE").ok, false)
  assert.equal(matchProductLink(tiktok, PRODUCTS, "TIKTOK").ok, true)
  assert.equal(matchProductLink("https://shop.tiktok.com/view/product/1729384750011", PRODUCTS, "TIKTOK").ok, true)
  assert.equal(matchProductLink("https://shop.tiktok.com/view/product/1729384750011", PRODUCTS, "SHOPEE").ok, false)
  assert.equal(matchProductLink("https://shopee.co.id/Himalaya-Neem-Moisturizer-i.1.2", PRODUCTS, "TIKTOK").ok, false)
  assert.match((matchProductLink(tiktok, PRODUCTS, "SHOPEE") as { reason: string }).reason, /TikTok link/)

  const both = checkLinks("BOTH", { link: shopee, tiktokLink: tiktok }, PRODUCTS)
  assert.deepEqual(both.map((c) => [c.key, c.pass, c.required, c.weight]), [["link.shopee", true, true, 10], ["link.tiktok", true, true, 10]])
  const swapped = checkLinks("BOTH", { link: tiktok, tiktokLink: shopee }, PRODUCTS)
  assert.deepEqual(swapped.map((c) => c.pass), [false, false])

  const V = { width: 1080, height: 1920, durationSec: 30, caption: "#himalayaid #himalayaneem #ad @himalayaid", commercialToggle: false }
  const r1 = runChecks({ ...V, platform: "BOTH", link: shopee, tiktokLink: "" }, PRODUCTS)
  assert.equal(r1.status, "NOT_USED")
  assert.equal(r1.score, 90)
  const r2 = runChecks({ ...V, platform: "BOTH", link: shopee, tiktokLink: tiktok }, PRODUCTS)
  assert.equal(r2.score, 100)
  assert.equal(r2.platform, "BOTH")
  assert.equal(runChecks({ ...V, platform: "TIKTOK", link: tiktok }, PRODUCTS).status, "PASSED")
  assert.equal(runChecks({ ...V, platform: "SHOPEE", link: tiktok }, PRODUCTS).status, "NOT_USED")
})

test("score and status", () => {
  const V = { width: 1080, height: 1920 }
  const good = runChecks({ ...V, durationSec: 30, caption: "nice #himalayaid #himalayamicroboba #iklan @himalayaid", link: "https://id.shp.ee/hmBoba05", commercialToggle: false }, PRODUCTS)
  assert.equal(good.score, 100)
  assert.equal(good.status, "PASSED")
  assert.equal(good.product?.id, "boba")

  const short = runChecks({ ...V, durationSec: 10, caption: "#himalayaid #himalayaneem #ad @himalayaid", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(short.status, "NOT_USED")

  // Required checks pass, file checks pass, caption checks mostly fail: 20 + 20 + 10 + 10 + 12 = 72.
  const plain = runChecks({ ...V, durationSec: 20, caption: "nice", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(plain.score, 72)
  assert.equal(plain.status, "PASSED")

  // Landscape, low resolution, restricted word: 20 + 20 = 40.
  const low = runChecks({ width: 640, height: 360, durationSec: 20, caption: "cures", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(low.score, 40)
  assert.equal(low.status, "NEEDS_REVIEW")

  // A restricted word holds a high score for review.
  const claim = runChecks({ ...V, durationSec: 30, caption: "cures acne #himalayaid #himalayaneem #ad @himalayaid", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(claim.score, 88)
  assert.equal(claim.status, "NEEDS_REVIEW")
})
