// Link reader client and Shopee Video link check tests. Run: npm test.
import { test } from "node:test"
import assert from "node:assert/strict"
import { metaLine, metaOf, parseReading, readLink, shopeeVideoIdFromLink, shopeeVideoLinkKind } from "./link-reader.ts"
import { checkLink, runChecks, SHOPEE_CONFIRMED } from "./checks.ts"
import { PRODUCTS } from "../store/products.ts"

const READING = { platform: "SHOPEE", kind: "shopee-video", finalUrl: "https://sv.shopee.co.id/share-video/oEOkSample0AAAAA==", videoId: "oEOkSample0AAAAA==", creator: "sample.creator", caption: "Sample #himalayaid", durationSec: 11.7, likes: 3, thumbnail: "https://img.example.test/c.jpg" }

test("Shopee link kinds and a pasted share-video id", () => {
  assert.equal(shopeeVideoLinkKind("https://id.shp.ee/94dy5ry6?fromSource=copy_link&smtt=0.0.9"), "SHORT")
  assert.equal(shopeeVideoLinkKind("shope.ee/abc123"), "SHORT")
  assert.equal(shopeeVideoLinkKind("https://s.shopee.co.id/7AbCdE"), "SHORT")
  assert.equal(shopeeVideoLinkKind("https://sv.shopee.co.id/share-video/oEOkmXh7CgBBFqAhAAAAAA==?c=share_web"), "VIDEO")
  assert.equal(shopeeVideoLinkKind("https://shopee.co.id/Himalaya-Neem-i.1.2"), null)
  assert.equal(shopeeVideoLinkKind("https://id.shp.ee/"), null)
  assert.equal(shopeeVideoIdFromLink("https://sv.shopee.co.id/share-video/oEOkmXh7CgBBFqAhAAAAAA==?c=share_web"), "oEOkmXh7CgBBFqAhAAAAAA==")
  assert.equal(metaLine({ source: "SHOPEE", durationSec: 11.666, width: null, height: null, isAd: null, views: null, likes: null }), "11.7 s")
})

test("Shopee Video links pass the Shopee link check; product rules stay", () => {
  const thomas = checkLink("https://id.shp.ee/94dy5ry6?fromSource=copy_link&smtt=0.0.9", PRODUCTS, "SHOPEE")
  assert.deepEqual([thomas.pass, thomas.detail], [true, `Shopee Video link. ${SHOPEE_CONFIRMED}`])
  assert.equal(thomas.detail, "Shopee Video link. The Himalaya product tag is confirmed from the AMS report in the live system.")
  const sv = checkLink("https://sv.shopee.co.id/share-video/oEOkmXh7CgBBFqAhAAAAAA==", PRODUCTS, "SHOPEE")
  assert.equal(sv.pass, true)
  assert.match(sv.detail, /video oEOkmXh7CgBBFqAhAAAAAA==/)
  assert.equal(checkLink("https://s.shopee.co.id/7AbCdE", PRODUCTS, "SHOPEE").pass, true)
  // Registered product links still name the product. Other brands still fail. The TikTok tab refuses Shopee links.
  assert.match(checkLink("https://id.shp.ee/hmNeem01", PRODUCTS, "SHOPEE").detail, /Registered Shopee link/)
  assert.equal(checkLink("https://shopee.co.id/other-brand-gel-i.1.2", PRODUCTS, "SHOPEE").pass, false)
  assert.equal(checkLink("https://id.shp.ee/94dy5ry6", PRODUCTS, "TIKTOK").pass, false)
  assert.equal(checkLink("https://sv.shopee.co.id/share-video/oEOkmXh7CgBBFqAhAAAAAA==", PRODUCTS, "TIKTOK").pass, false)
})

test("reader answer: creator in the detail; a product page is matched to the product table", () => {
  const found = checkLink("https://id.shp.ee/94dy5ry6", PRODUCTS, "SHOPEE", 20, null, { state: "FOUND", reading: parseReading(READING)! })
  assert.match(found.detail, /^Shopee Video link by @sample\.creator \(video oEOkSample0AAAAA==\)\./)
  const product = parseReading({ ...READING, kind: "shopee-product", finalUrl: PRODUCTS[0].shopeeExample, creator: null })!
  const res = runChecks({ durationSec: 30, width: 1080, height: 1920, caption: "", platform: "SHOPEE", link: "https://id.shp.ee/zzz999", commercialToggle: false, shopee: { state: "FOUND", reading: product } }, PRODUCTS)
  assert.equal(res.product?.id, PRODUCTS[0].id)
  const other = parseReading({ ...READING, kind: "shopee-product", finalUrl: "https://shopee.co.id/other-brand-gel-i.1.2" })!
  assert.equal(checkLink("https://id.shp.ee/zzz999", PRODUCTS, "SHOPEE", 20, null, { state: "FOUND", reading: other }).pass, false)
})

test("parseReading refuses bad answers and non-https thumbnails", () => {
  assert.equal(parseReading(null), null)
  assert.equal(parseReading({ kind: "instagram", finalUrl: "x" }), null)
  const r = parseReading({ ...READING, thumbnail: "http://insecure.test/a.jpg", creator: "@sample.creator", durationSec: -1 })!
  assert.deepEqual([r.thumbnail, r.creator, r.durationSec, r.platform], [null, "sample.creator", null, "SHOPEE"])
  assert.equal(parseReading({ ...READING, kind: "tiktok-video" })!.platform, "TIKTOK")
})

test("readLink: OFF without a reader, FOUND, FAILED with the reader's reason, FAILED offline", async () => {
  assert.deepEqual(await readLink("https://id.shp.ee/94dy5ry6", { reader: "" }), { state: "OFF" })
  assert.deepEqual(await readLink("https://id.shp.ee/94dy5ry6", { reader: "not a url" }), { state: "OFF" })
  let asked = ""
  const ok = (async (u: string) => { asked = u; return new Response(JSON.stringify(READING), { status: 200 }) }) as unknown as typeof fetch
  const found = await readLink("https://id.shp.ee/94dy5ry6?fromSource=copy_link", { reader: "https://reader.example.test/", fetchImpl: ok })
  assert.equal(found.state, "FOUND")
  assert.equal(new URL(asked).searchParams.get("url"), "https://id.shp.ee/94dy5ry6?fromSource=copy_link")
  const refused = (async () => new Response(JSON.stringify({ error: "Not allowed." }), { status: 400 })) as unknown as typeof fetch
  assert.deepEqual(await readLink("https://id.shp.ee/x1", { reader: "https://reader.example.test/", fetchImpl: refused }), { state: "FAILED", reason: "Not allowed." })
  const offline = (async () => { throw new TypeError("Failed to fetch") }) as unknown as typeof fetch
  assert.equal((await readLink("https://id.shp.ee/x1", { reader: "https://reader.example.test/", fetchImpl: offline })).state, "FAILED")
})

// Link-only scoring (17 Dec 2026). The caption is written for the test.
const TT = { platform: "TIKTOK", kind: "tiktok-video", finalUrl: "https://www.tiktok.com/@sample.creator/video/7400000000000000123", videoId: "7400000000000000123",
  creator: "sample.creator", caption: "Calm skin in 7 days #himalayaid #himalayaneem @himalayaid", durationSec: 138, likes: 321, thumbnail: null,
  width: 576, height: 1024, ratio: "540p", isAd: true, createTime: "2025-12-17T00:00:00.000Z", stats: { views: 6789, likes: 321, comments: 45, shares: 12 } }
const TT_LINK = "https://vt.tiktok.com/ZSsample1/"

test("parseReading keeps size, ad flag and stats; metaOf gives the link facts", () => {
  const r = parseReading(TT)!
  assert.deepEqual([r.width, r.height, r.ratio, r.isAd], [576, 1024, "540p", true])
  assert.deepEqual(r.stats, { views: 6789, likes: 321, comments: 45, shares: 12 })
  assert.deepEqual(metaOf(r), { source: "TIKTOK", durationSec: 138, width: 576, height: 1024, isAd: true, views: 6789, likes: 321 })
  assert.equal(metaLine(metaOf(r)!, r.ratio), "138 s, 576 x 1024 (540p)")
  // Half a size is no size. An old answer without the new fields still reads.
  assert.deepEqual([parseReading({ ...TT, width: 576, height: 0 })!.width, parseReading({ ...TT, width: 576, height: 0 })!.height], [null, null])
  assert.equal(parseReading(READING)!.stats, null)
  assert.equal(metaOf(parseReading({ ...READING, kind: "shopee-product" })), null)
  assert.deepEqual(metaOf(parseReading(READING)), { source: "SHOPEE", durationSec: 11.7, width: null, height: null, isAd: null, views: null, likes: 3 })
})

test("no file: length, vertical and resolution are scored from TikTok; isAd is the ad label", () => {
  const fromLink = metaOf(parseReading(TT))
  const res = runChecks({ durationSec: 0, width: 0, height: 0, caption: TT.caption, platform: "TIKTOK", link: TT_LINK, commercialToggle: false, fileAttached: false, fromLink }, PRODUCTS)
  const by = Object.fromEntries(res.checks.map((c) => [c.key, c]))
  assert.deepEqual([by.duration.points, by.duration.source], [20, "From TikTok"])
  assert.deepEqual([by.vertical.state, by.vertical.source], ["PASS", "From TikTok"])
  assert.deepEqual([by.resolution.state, by.resolution.points, by.resolution.source], ["PARTIAL", 3, "From TikTok"])
  assert.match(by.resolution.detail, /576 px short side, as TikTok serves it/)
  assert.deepEqual([by.adLabel.pass, by.adLabel.source], [true, "From TikTok"])
  assert.equal(by.words.pass, false)
  assert.ok(!res.checks.some((c) => c.state === "WAITING"))
  assert.equal(res.status, "NEEDS_REVIEW") // the restricted word holds it for a person
  assert.ok(res.score > 0)
})

test("no file, Shopee without a frame size: length from Shopee, vertical and resolution wait", () => {
  const fromLink = metaOf(parseReading(READING))
  const res = runChecks({ durationSec: 0, width: 0, height: 0, caption: "x #himalayaid", platform: "SHOPEE", link: "https://id.shp.ee/94dy5ry6", commercialToggle: false, fileAttached: false, fromLink }, PRODUCTS)
  const by = Object.fromEntries(res.checks.map((c) => [c.key, c]))
  assert.deepEqual([by.duration.state, by.duration.source], ["FAIL", "From Shopee"]) // 11.7 s is under 15 s
  assert.equal(by.vertical.state, "WAITING")
  assert.match(by.vertical.detail, /^Shopee did not share this\. Upload the file/)
  assert.equal(res.status, "NOT_USED")
})

test("with a file the file wins; a different link value is named", () => {
  const fromLink = metaOf(parseReading(TT))
  const res = runChecks({ durationSec: 40, width: 1080, height: 1920, caption: "", platform: "TIKTOK", link: TT_LINK, commercialToggle: false, fromLink }, PRODUCTS)
  const by = Object.fromEntries(res.checks.map((c) => [c.key, c]))
  assert.equal(by.duration.source, "From the video file")
  assert.match(by.duration.detail, /^40 s\..* TikTok says 138 s\.$/)
  assert.deepEqual([by.resolution.points, by.resolution.source], [10, "From the video file"])
  assert.match(by.resolution.detail, /TikTok says 576 x 1024\.$/)
  const same = runChecks({ durationSec: 138.2, width: 576, height: 1024, caption: "", platform: "TIKTOK", link: TT_LINK, commercialToggle: false, fromLink }, PRODUCTS)
  assert.ok(!same.checks.some((c) => /TikTok says/.test(c.detail)))
})
