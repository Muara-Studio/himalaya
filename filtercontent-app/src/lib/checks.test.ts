// Quick tests for the video checks. Run: npm test (node --test, types stripped by Node 22).
import { test } from "node:test"
import assert from "node:assert/strict"
import { checkLink, checkLinks, checkAdLabel, checkDuration, checkResolution, checkVertical, reviewerChecks, checkHashtags, checkMention, durationPoints, faceTagOf, findRestrictedWords, hasTag, matchProductLink, normalizeCaption, resolutionPoints, runChecks } from "./checks.ts"
import { fetchOembed, oembedUrl, parseOembed, playerUrl, tiktokVideoLinkKind, videoIdFromLink } from "./tiktok.ts"
import { PRODUCTS } from "../store/products.ts"

test("length: 0 under 15 s, 8 at 15 s, straight line to 20 at 60 s, no upper limit", () => {
  assert.equal(durationPoints(10), 0)
  assert.equal(durationPoints(14.9), 0)
  assert.equal(durationPoints(15), 8)
  assert.equal(durationPoints(30), 12)
  assert.equal(durationPoints(37.5), 14)
  assert.equal(durationPoints(45), 16)
  assert.equal(durationPoints(60), 20)
  assert.equal(durationPoints(75), 20)
  assert.equal(durationPoints(138), 20)
  assert.equal(durationPoints(NaN), 0)
  const short = checkDuration(10)
  assert.deepEqual([short.state, short.points, short.required], ["FAIL", 0, true])
  assert.deepEqual([checkDuration(30).state, checkDuration(30).points], ["PARTIAL", 12])
  const long = checkDuration(138.2)
  assert.deepEqual([long.state, long.points, long.pass], ["PASS", 20, true])
  assert.equal(long.label, "Length (15 s minimum, longer is better)")
  assert.equal(checkDuration(NaN).state, "FAIL")
})

test("resolution: short side 360 px or less is 0, straight line to 10 at 1080 px", () => {
  assert.equal(resolutionPoints(360, 640), 0)
  assert.equal(resolutionPoints(480, 854), 2)
  assert.equal(resolutionPoints(576, 1024), 3)
  assert.equal(resolutionPoints(720, 1280), 5)
  assert.equal(resolutionPoints(1080, 1920), 10)
  assert.equal(resolutionPoints(2160, 3840), 10)
  assert.equal(resolutionPoints(1920, 1080), 10)
  assert.equal(resolutionPoints(0, 0), 0)
  const thomas = checkResolution(576, 1024)
  assert.deepEqual([thomas.state, thomas.points, thomas.weight, thomas.required], ["PARTIAL", 3, 10, false])
  assert.equal(thomas.detail, "576 px short side. Downloaded copies are often lower than the original.")
  assert.equal(checkResolution(1080, 1920).state, "PASS")
  assert.equal(checkResolution(360, 640).state, "FAIL")
})

test("Thomas's file, 138 s at 576 x 1024: length 20 of 20, resolution 3 of 10", () => {
  const res = runChecks({ durationSec: 138.1, width: 576, height: 1024, caption: "Rutin pagi#himalayaid#himalayaneem (@himalayaid) #iklan", platform: "SHOPEE", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  const by = Object.fromEntries(res.checks.map((c) => [c.key, c]))
  assert.deepEqual([by.duration.points, by.duration.weight], [20, 20])
  assert.deepEqual([by.resolution.points, by.resolution.weight, by.resolution.state], [3, 10, "PARTIAL"])
  assert.equal(by.hashtags.points, 12)
  assert.equal(by.mention.pass, true)
  assert.equal(res.score, 93) // 100 - 7 resolution points
  assert.equal(res.status, "PASSED")
})

test("caption normalisation: NFKC, zero-width characters, full-width # and @", () => {
  assert.equal(normalizeCaption("\uFF03himalayaid \uFF20himalayaid"), "#himalayaid @himalayaid")
  assert.equal(normalizeCaption("#hima\u200Blayaid @himalaya\u200Did\uFEFF \u2060x"), "#himalayaid @himalayaid x")
  assert.equal(normalizeCaption("\uFF28\uFF29"), "HI") // full-width letters
  assert.equal(hasTag("#hima\u200Clayaid", "#himalayaid"), true)
  assert.equal(hasTag("\uFF03HimalayaID", "#himalayaid"), true)
  assert.equal(hasTag("\uFF20himalayaid", "@himalayaid"), true)
})

test("glued tags count, longer tags do not", () => {
  for (const c of ["care#himalayaid", "#himalayaid#neem", "#HIMALAYAID.", "(#himalayaid)", "#himalayaid,", "#himalayaid\n"]) assert.equal(hasTag(c, "#himalayaid"), true, c)
  for (const c of ["#himalayaidn", "#himalayaid_x", "#himalayaid2", "#himalaya id", "himalayaid"]) assert.equal(hasTag(c, "#himalayaid"), false, c)
  for (const c of ["@himalayaid.", "(@himalayaid)", "thanks @HimalayaID!", "care@himalayaid", "@himalayaid#neem"]) assert.equal(checkMention(c).pass, true, c)
  for (const c of ["@himalayaid_x", "@himalayaidn", "@himalayaid9", "no mention"]) assert.equal(checkMention(c).pass, false, c)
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

test("hashtags: #himalayaid alone 8 of 12, with the variant 12, says what is missing", () => {
  const neem = PRODUCTS[0]
  const full = checkHashtags("#HimalayaID #himalayaneem", neem, PRODUCTS)
  assert.deepEqual([full.state, full.points], ["PASS", 12])
  const glued = checkHashtags("Neem care#himalayaid#himalayaneem", neem, PRODUCTS)
  assert.deepEqual([glued.state, glued.points], ["PASS", 12])
  const brand = checkHashtags("#himalayaid only", neem, PRODUCTS)
  assert.deepEqual([brand.state, brand.points], ["PARTIAL", 8])
  assert.match(brand.detail, /Add #himalayaneem/)
  const other = checkHashtags("#himalayaid #himalayaturmeric", neem, PRODUCTS)
  assert.deepEqual([other.state, other.points], ["PARTIAL", 8])
  const variant = checkHashtags("#himalayaidx #himalayaneem", neem, PRODUCTS)
  assert.deepEqual([variant.state, variant.points], ["PARTIAL", 4])
  assert.match(variant.detail, /Add #himalayaid/)
  const none = checkHashtags("nothing", null, PRODUCTS)
  assert.deepEqual([none.state, none.points], ["FAIL", 0])
  assert.match(none.detail, /Missing #himalayaid and the product hashtag/)
  assert.equal(checkHashtags("\uFF03himalayaid \uFF03himalayaneem", neem, PRODUCTS).points, 12)
})

test("ad label", () => {
  assert.equal(checkAdLabel("#iklan", false).pass, true)
  assert.equal(checkAdLabel("promo#ad", false).pass, true)
  assert.equal(checkAdLabel("#adventure", false).pass, false)
  assert.equal(checkAdLabel("no tag", true).pass, true)
})

test("restricted words with suggestions", () => {
  const found = findRestrictedWords("It cures acne in 7 days. Before & after! Menghilangkan noda, antibacterial.")
  assert.deepEqual(found.map((f) => f.word), ["cures", "menghilangkan", "antibacterial", "7 days", "before after"])
  assert.ok(found.every((f) => f.suggestion.length > 0))
  assert.equal(findRestrictedWords("helps care for my skin").length, 0)
})

test("vertical 9:16, resolution states", () => {
  assert.equal(checkVertical(1080, 1920).pass, true)
  assert.equal(checkVertical(720, 1280).pass, true)
  assert.equal(checkVertical(1920, 1080).pass, false)
  assert.equal(checkVertical(1080, 1080).pass, false)
  assert.equal(checkVertical(1080, 1350).pass, false) // 4:5 is vertical but not 9:16
  assert.equal(checkVertical(0, 0).pass, false)
  assert.equal(checkResolution(1080, 1920).pass, true)
  assert.equal(checkResolution(720, 1280).state, "PARTIAL")
  assert.equal(checkResolution(540, 960).points, 3)
  assert.equal(checkResolution(1920, 1080).pass, true)
})

test("every check names its source", () => {
  const res = runChecks({ durationSec: 30, width: 1080, height: 1920, caption: "x", link: "", commercialToggle: false }, PRODUCTS)
  assert.ok(res.checks.every((c) => ["From the video file", "From the caption", "From the link"].includes(c.source)))
  assert.ok(reviewerChecks({ productVisible: true, packInFirst3s: null, face: null }).every((c) => c.source === "Reviewer" && c.weight === 0 && c.points === 0))
  assert.ok(res.checks.every((c) => c.points >= 0 && c.points <= c.weight && Number.isInteger(c.points)))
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
  assert.deepEqual(both.map((c) => [c.key, c.pass, c.required, c.weight, c.points]), [["link.shopee", true, true, 10, 10], ["link.tiktok", true, true, 10, 10]])
  const swapped = checkLinks("BOTH", { link: tiktok, tiktokLink: shopee }, PRODUCTS)
  assert.deepEqual(swapped.map((c) => c.pass), [false, false])

  const V = { width: 1080, height: 1920, durationSec: 60, caption: "#himalayaid #himalayaneem #ad @himalayaid", commercialToggle: false }
  const r1 = runChecks({ ...V, platform: "BOTH", link: shopee, tiktokLink: "" }, PRODUCTS)
  assert.equal(r1.status, "NOT_USED")
  assert.equal(r1.score, 90)
  const r2 = runChecks({ ...V, platform: "BOTH", link: shopee, tiktokLink: tiktok }, PRODUCTS)
  assert.equal(r2.score, 100)
  assert.equal(r2.platform, "BOTH")
  assert.equal(runChecks({ ...V, platform: "TIKTOK", link: tiktok }, PRODUCTS).status, "PASSED")
  assert.equal(runChecks({ ...V, platform: "SHOPEE", link: tiktok }, PRODUCTS).status, "NOT_USED")
})

test("score adds earned points; status", () => {
  const V = { width: 1080, height: 1920 }
  const good = runChecks({ ...V, durationSec: 60, caption: "nice #himalayaid #himalayamicroboba #iklan @himalayaid", link: "https://id.shp.ee/hmBoba05", commercialToggle: false }, PRODUCTS)
  assert.equal(good.score, 100)
  assert.equal(good.status, "PASSED")
  assert.equal(good.product?.id, "boba")
  // 30 s earns 12 of 20 length points.
  const half = runChecks({ ...V, durationSec: 30, caption: "nice #himalayaid #himalayamicroboba #iklan @himalayaid", link: "https://id.shp.ee/hmBoba05", commercialToggle: false }, PRODUCTS)
  assert.equal(half.score, 92)

  const short = runChecks({ ...V, durationSec: 10, caption: "#himalayaid #himalayaneem #ad @himalayaid", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(short.status, "NOT_USED")

  // 20 s (9) + link 20 + vertical 10 + 1080p 10 + no restricted words 12 = 61, under the pass mark.
  const plain = runChecks({ ...V, durationSec: 20, caption: "nice", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(plain.score, 61)
  assert.equal(plain.status, "NEEDS_REVIEW")

  // Landscape 360p, restricted word: 9 + 20 = 29.
  const low = runChecks({ width: 640, height: 360, durationSec: 20, caption: "cures", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(low.score, 29)
  assert.equal(low.status, "NEEDS_REVIEW")

  // A restricted word holds a high score for review.
  const claim = runChecks({ ...V, durationSec: 60, caption: "cures acne #himalayaid #himalayaneem #ad @himalayaid", link: "https://id.shp.ee/hmNeem01", commercialToggle: false }, PRODUCTS)
  assert.equal(claim.score, 88)
  assert.equal(claim.status, "NEEDS_REVIEW")
})

test("TikTok video links: full and short forms", () => {
  assert.equal(tiktokVideoLinkKind("https://www.tiktok.com/@sari.glow/video/7451234567890123456"), "FULL")
  assert.equal(tiktokVideoLinkKind("tiktok.com/@sari_glow/video/7451234567890123456?is_from_webapp=1"), "FULL")
  assert.equal(tiktokVideoLinkKind("https://m.tiktok.com/@sari/video/7451234567890123456/"), "FULL")
  assert.equal(tiktokVideoLinkKind("https://vt.tiktok.com/ZSabc123/"), "SHORT")
  assert.equal(tiktokVideoLinkKind("https://vm.tiktok.com/ZMabc123/"), "SHORT")
  assert.equal(tiktokVideoLinkKind("https://www.tiktok.com/@/video/7627930071541583124"), "FULL") // TikTok's own redirect target
  assert.equal(videoIdFromLink("https://www.tiktok.com/@/video/7627930071541583124?_r=1"), "7627930071541583124")
  assert.equal(playerUrl("7627930071541583124"), "https://www.tiktok.com/player/v1/7627930071541583124")
  assert.equal(playerUrl("12\"><script>"), null)
  assert.equal(tiktokVideoLinkKind("https://www.tiktok.com/@sari"), null)
  assert.equal(tiktokVideoLinkKind("https://shop.tiktok.com/view/product/1729384750011"), null)
  assert.equal(tiktokVideoLinkKind("https://example.com/@sari/video/7451234567890123456"), null)
  assert.equal(oembedUrl(" https://vt.tiktok.com/ZSabc123/ "), "https://www.tiktok.com/oembed?url=https%3A%2F%2Fvt.tiktok.com%2FZSabc123%2F")
})

test("TikTok link check: oEmbed confirmed, offline, short link, registered", () => {
  const full = "https://www.tiktok.com/@sari.glow/video/7451234567890123456"
  const found = { state: "FOUND" as const, handle: "sari.glow", authorName: "Sari", title: "x", thumbnailUrl: "" }
  const ok = checkLink(full, PRODUCTS, "TIKTOK", 20, found)
  assert.equal(ok.pass, true)
  assert.equal(ok.detail, "TikTok video by @sari.glow. Yellow-cart product is confirmed from the TikTok Shop affiliate report in the live system.")
  const offline = checkLink(full, PRODUCTS, "TIKTOK", 20, { state: "FAILED" })
  assert.equal(offline.pass, true)
  assert.equal(offline.detail, "Link format is valid; video not confirmed (offline).")
  assert.equal(checkLink(full, PRODUCTS, "TIKTOK", 20, { state: "LIMITED", videoId: "" }).pass, true)
  assert.equal(checkLink(full, PRODUCTS, "SHOPEE").pass, false)
  // Short links: oEmbed must confirm them, unless they are registered product links.
  assert.equal(checkLink("https://vt.tiktok.com/ZSabc123/", PRODUCTS, "TIKTOK", 20, found).pass, true)
  const shortLink = checkLink("https://vm.tiktok.com/ZMabc123/", PRODUCTS, "TIKTOK", 20, { state: "FAILED" })
  assert.deepEqual([shortLink.pass, shortLink.detail], [true, "Short link, video not confirmed in this demo."])
  assert.equal(checkLink("https://www.tiktok.com/@/video/7627930071541583124", PRODUCTS, "TIKTOK", 20, { state: "LIMITED", videoId: "7627930071541583124" }).pass, true)
  assert.equal(checkLink("https://vt.tiktok.com/", PRODUCTS, "TIKTOK").pass, false)
  assert.equal(checkLink("https://vt.tiktok.com/ZShmNeem01/", PRODUCTS, "TIKTOK", 20, { state: "FAILED" }).pass, true)
  assert.equal(checkLink("https://shop.tiktok.com/view/product/1729384750011", PRODUCTS, "TIKTOK").pass, true)
  // Both tab: the oEmbed answer belongs to the TikTok link.
  const both = checkLinks("BOTH", { link: "https://id.shp.ee/hmNeem01", tiktokLink: full }, PRODUCTS, found)
  assert.deepEqual(both.map((c) => c.pass), [true, true])
  const r = runChecks({ durationSec: 60, width: 1080, height: 1920, caption: "#himalayaid #himalayaneem #ad @himalayaid", platform: "TIKTOK", link: full, commercialToggle: false, tiktok: found }, PRODUCTS)
  assert.equal(r.status, "PASSED")
  assert.equal(r.score, 100)
})

test("oEmbed answer, with a mocked fetch", async () => {
  const body = { version: "1.0", type: "video", title: "Rutin pagi#himalayaid @himalayaid", author_unique_id: "sari.glow", author_name: "Sari Glow", author_url: "https://www.tiktok.com/@sari.glow", thumbnail_url: "https://p16-sign.tiktokcdn.com/x.jpeg" }
  let asked = ""
  const mock = (async (url: string, init?: RequestInit) => { asked = `${init?.method} ${url}`; return new Response(JSON.stringify(body), { status: 200 }) }) as typeof fetch
  const res = await fetchOembed("https://vt.tiktok.com/ZSabc123/", { fetchImpl: mock })
  assert.equal(asked, "GET https://www.tiktok.com/oembed?url=https%3A%2F%2Fvt.tiktok.com%2FZSabc123%2F")
  assert.deepEqual(res, { state: "FOUND", handle: "sari.glow", authorName: "Sari Glow", title: "Rutin pagi#himalayaid @himalayaid", thumbnailUrl: "https://p16-sign.tiktokcdn.com/x.jpeg" })
  // The player-only answer TikTok sends today for some videos: no creator, no caption.
  assert.deepEqual(parseOembed({ version: "1.0", type: "video", html: "<iframe></iframe>", provider_name: "TikTok", embed_product_id: "7627930071541583124" }), { state: "LIMITED", videoId: "7627930071541583124" })
  assert.deepEqual(parseOembed({ html: "<iframe onload=x>", embed_product_id: "1\" onload=\"x" }), { state: "LIMITED", videoId: "" })
  // vt short link answer seen 16 Dec: HTTP 200 with an error body.
  assert.equal(parseOembed({ code: 400, message: "Something went wrong" }).state, "LIMITED")
  assert.equal(parseOembed({ author_url: "https://www.tiktok.com/@abc", title: "" }).state, "FOUND")
  const notFound = (async () => new Response("{}", { status: 404 })) as typeof fetch
  assert.deepEqual(await fetchOembed("https://vt.tiktok.com/x1234/", { fetchImpl: notFound }), { state: "FAILED" })
  const offline = (async () => { throw new TypeError("Failed to fetch") }) as typeof fetch
  assert.deepEqual(await fetchOembed("https://vt.tiktok.com/x1234/", { fetchImpl: offline }), { state: "FAILED" })
})

test("face tag: face in 2 or more of 8 frames", () => {
  assert.deepEqual(faceTagOf(5, 8), { result: "FACE", framesWithFace: 5, framesChecked: 8 })
  assert.equal(faceTagOf(2, 8).result, "FACE")
  assert.equal(faceTagOf(1, 8).result, "FACELESS")
  assert.equal(faceTagOf(0, 8).result, "FACELESS")
})
