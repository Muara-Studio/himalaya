// Link reader parser tests. Run: npm test (app folder). The fixture text is written for the test, not copied from a creator.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { allowedOrigin, allowedUrl, classify, nextData, parseShopeeVideoHtml, parseTiktokOembed, shopeeVideoId } from "./parse.js"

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
