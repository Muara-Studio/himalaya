// Link reader client and Shopee Video link check tests. Run: npm test.
import { test } from "node:test"
import assert from "node:assert/strict"
import { lengthNote, parseReading, readLink, shopeeVideoIdFromLink, shopeeVideoLinkKind } from "./link-reader.ts"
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
  assert.equal(lengthNote(11.666), "Length from Shopee: 11.7 s, check with the file")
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
