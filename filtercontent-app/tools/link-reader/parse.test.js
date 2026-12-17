// Link reader parser tests. Run: npm test (app folder). The fixture text is written for the test, not copied from a creator.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { allowedOrigin, allowedUrl, classify, cleanTiktokUrl, nextData, parseShopeeVideoHtml, parseTiktokHtml, parseTiktokOembed, rehydrationData, shopeeVideoId } from "./parse.js"

const html = readFileSync(new URL("./fixtures/shopee-video.html", import.meta.url), "utf8")
const FINAL = "https://sv.shopee.co.id/share-video/oEOkSampleId0AAAAA==?c=share_web&fromSource=copy_link"

test("__NEXT_DATA__: caption, creator, length in seconds, likes, cover, video id", () => {
  const r = parseShopeeVideoHtml(html, FINAL)
  assert.equal(r.platform, "SHOPEE")
  assert.equal(r.kind, "shopee-video")
  assert.equal(r.creator, "sample.creator")
  assert.match(r.caption, /#himalayaid #himalayaneem @himalayaid #iklan$/)
  assert.equal(r.durationSec, 11.7) // 11666 ms
  assert.equal(r.likes, 42)
  assert.equal(r.thumbnail, "https://img.example.test/sample-cover.jpg")
  assert.equal(r.videoId, "oEOkSampleId0AAAAA==")
  assert.equal(r.finalUrl, FINAL)
})

test("no __NEXT_DATA__: falls back to og:title and og:description", () => {
  const bare = html.replace(/<script id="__NEXT_DATA__"[\s\S]*?<\/script>/, "")
  assert.equal(nextData(bare), null)
  const r = parseShopeeVideoHtml(bare, FINAL)
  assert.equal(r.creator, "sample.creator")
  assert.equal(r.caption, "Sample caption for the parser test #himalayaid")
  assert.equal(r.durationSec, null)
  assert.equal(r.likes, null)
  assert.equal(r.thumbnail, "https://img.example.test/sample-cover-og.jpg")
})

test("broken JSON or an empty page gives nulls, never a throw", () => {
  const r = parseShopeeVideoHtml('<script id="__NEXT_DATA__">{not json</script>', FINAL)
  assert.deepEqual([r.creator, r.caption, r.durationSec, r.thumbnail], [null, null, null, null])
  assert.equal(parseShopeeVideoHtml("", FINAL).kind, "shopee-video")
})

test("allowlist: only Shopee and TikTok hosts, no ports or user info", () => {
  assert.ok(allowedUrl("https://id.shp.ee/94dy5ry6?fromSource=copy_link"))
  assert.ok(allowedUrl("http://vt.tiktok.com/ZSabc/"))
  assert.equal(allowedUrl("http://vt.tiktok.com/ZSabc/").protocol, "https:")
  for (const bad of ["https://example.com/", "https://shopee.co.id.evil.test/", "https://user@id.shp.ee/x", "https://id.shp.ee:8443/x", "file:///etc/passwd", "javascript:alert(1)", "", null])
    assert.equal(allowedUrl(bad), null, String(bad))
})

test("classify and video id", () => {
  assert.equal(classify(FINAL), "shopee-video")
  assert.equal(classify("https://shopee.co.id/Himalaya-Neem-i.1.2"), "shopee-product")
  assert.equal(classify("https://www.tiktok.com/@someone/video/7627930071541583124"), "tiktok-video")
  assert.equal(classify("https://www.tiktok.com/@someone"), null)
  assert.equal(shopeeVideoId("https://sv.shopee.co.id/share-video/abc123XYZ=="), "abc123XYZ==")
  assert.equal(shopeeVideoId("https://shopee.co.id/x"), null)
})

test("TikTok oEmbed: creator and caption, or the handle from the URL", () => {
  const url = "https://www.tiktok.com/@someone/video/7627930071541583124"
  const full = parseTiktokOembed({ author_unique_id: "someone", title: "Sample #himalayaid", thumbnail_url: "https://p16.example.test/a.jpg" }, url)
  assert.deepEqual([full.creator, full.caption, full.videoId, full.thumbnail], ["someone", "Sample #himalayaid", "7627930071541583124", "https://p16.example.test/a.jpg"])
  const empty = parseTiktokOembed({}, url)
  assert.deepEqual([empty.creator, empty.caption], ["someone", null])
})

test("CORS: the published demo and localhost only", () => {
  assert.equal(allowedOrigin("https://muara-studio.github.io"), "https://muara-studio.github.io")
  assert.equal(allowedOrigin("http://127.0.0.1:3048"), "http://127.0.0.1:3048")
  assert.equal(allowedOrigin("http://localhost:3047"), "http://localhost:3047")
  assert.equal(allowedOrigin("https://evil.test"), null)
  assert.equal(allowedOrigin("http://localhost.evil.test"), null)
  assert.equal(allowedOrigin(null), null)
})

// TikTok video page (17 Dec 2026). The fixture is trimmed and written for the test: only the fields the parser reads.
const tiktokHtml = readFileSync(new URL("./fixtures/tiktok-video.html", import.meta.url), "utf8")
const TT_FINAL = "https://www.tiktok.com/@/video/7400000000000000123?_r=1&_d=trackingValue&u_code=abc&share_item_id=7400000000000000123&utm_source=short_fallback"

test("TikTok page: creator, caption, length, size, ad flag, stats, cover, clean URL", () => {
  const r = parseTiktokHtml(tiktokHtml, TT_FINAL)
  assert.equal(r.platform, "TIKTOK")
  assert.equal(r.kind, "tiktok-video")
  assert.equal(r.creator, "sample.creator")
  assert.match(r.caption, /7 days #himalayaid #himalayaneem @himalayaid$/)
  assert.deepEqual([r.durationSec, r.width, r.height, r.ratio, r.isAd], [138, 576, 1024, "540p", true])
  assert.deepEqual(r.stats, { views: 6789, likes: 321, comments: 45, shares: 12 })
  assert.equal(r.likes, 321)
  assert.equal(r.videoId, "7400000000000000123")
  assert.equal(r.thumbnail, "https://p16.example.test/sample-cover.jpeg")
  assert.equal(r.createTime, "2025-12-17T00:00:00.000Z")
  // Tracking values are gone, and the empty handle from TikTok's redirect is filled in.
  assert.equal(r.finalUrl, "https://www.tiktok.com/@sample.creator/video/7400000000000000123")
})

test("TikTok page without video data gives null, so the worker asks oEmbed", () => {
  assert.equal(rehydrationData("<html>bot check</html>"), null)
  assert.equal(parseTiktokHtml("<html>bot check</html>", TT_FINAL), null)
  assert.equal(parseTiktokHtml('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">{broken</script>', TT_FINAL), null)
  const gone = tiktokHtml.replace('"statusCode":0', '"statusCode":10204')
  assert.equal(parseTiktokHtml(gone, TT_FINAL), null)
  // Odd values are dropped, not passed on.
  const odd = tiktokHtml.replace('"height":1024', '"height":-5').replace('"cover":"https://p16.example.test/sample-cover.jpeg"', '"cover":"javascript:alert(1)"')
  const r = parseTiktokHtml(odd, TT_FINAL)
  assert.deepEqual([r.width, r.height], [null, null])
  assert.equal(r.thumbnail, "https://p16.example.test/sample-origin.jpeg")
})

test("every answer has the same shape: the TikTok-only fields are null elsewhere", () => {
  const keys = Object.keys(parseTiktokHtml(tiktokHtml, TT_FINAL)).sort()
  assert.deepEqual(Object.keys(parseShopeeVideoHtml(html, FINAL)).sort(), keys)
  assert.deepEqual(Object.keys(parseTiktokOembed({}, "https://www.tiktok.com/@a/video/7400000000000000123")).sort(), keys)
  const sv = parseShopeeVideoHtml(html, FINAL)
  assert.deepEqual([sv.width, sv.height, sv.isAd], [null, null, null])
  assert.deepEqual(sv.stats, { views: null, likes: 42, comments: null, shares: null })
  assert.equal(cleanTiktokUrl("https://www.tiktok.com/@x/video/7400000000000000123?u_code=1"), "https://www.tiktok.com/@x/video/7400000000000000123")
})
