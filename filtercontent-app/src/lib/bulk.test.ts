// Bulk check tests. Run: npm test.
import { test } from "node:test"
import assert from "node:assert/strict"
import { checkBulkRow, exampleRows, failedLabels, mapLimit, needsReading, parseBulk, parsePlatform, parseSeconds, rowToCells, splitLinks } from "./bulk.ts"
import { PRODUCTS } from "../store/products.ts"

test("platform and seconds", () => {
  assert.deepEqual(["Shopee", "TIKTOK", "both", "Shopee and TikTok", "ig"].map(parsePlatform), ["SHOPEE", "TIKTOK", "BOTH", "BOTH", null])
  assert.deepEqual(["42", "11,7", "30 s", "", "abc"].map(parseSeconds), [42, 11.7, 30, null, NaN])
})

test("Both: the Shopee link first, whatever the order", () => {
  assert.deepEqual(splitLinks("https://vt.tiktok.com/ZSa1/ | https://id.shp.ee/hmNeem01", "BOTH"), { link: "https://id.shp.ee/hmNeem01", tiktokLink: "https://vt.tiktok.com/ZSa1/" })
  assert.deepEqual(splitLinks("https://id.shp.ee/x https://id.shp.ee/y", "SHOPEE"), { link: "https://id.shp.ee/x", tiktokLink: null })
})

test("CSV with a header in any order, quoted commas, problems per row", () => {
  const csv = [
    "caption,link,creator,platform,duration_sec",
    '"Nice, calm #himalayaid",https://id.shp.ee/hmNeem01,@Dewi.Sample,shopee,42',
    ",https://id.shp.ee/x,,shopee,",
    "x,https://id.shp.ee/x,someone,instagram,",
    "x,https://id.shp.ee/x,someone,tiktok,abc",
    ",,,,",
  ].join("\n")
  const { rows, problems } = parseBulk(csv)
  assert.equal(rows.length, 1)
  assert.deepEqual([rows[0].creator, rows[0].platform, rows[0].caption, rows[0].durationSec, rows[0].n], ["dewi.sample", "SHOPEE", "Nice, calm #himalayaid", 42, 1])
  assert.deepEqual(problems.map((p) => p.n), [2, 3, 4])
})

test("pasted rows without a header use the template order (tabs)", () => {
  const { rows } = parseBulk("a.one\ttiktok\thttps://www.tiktok.com/@a.one/video/7400000000000000017\tcap #himalayaid\t\nb.two\tshopee\thttps://id.shp.ee/hmNeem01\tcap\t20")
  assert.deepEqual(rows.map((r) => [r.creator, r.platform, r.durationSec]), [["a.one", "TIKTOK", null], ["b.two", "SHOPEE", 20]])
})

test("no file: vertical and resolution wait; length waits unless duration_sec is given", () => {
  const base = { n: 1, creator: "x", platform: "SHOPEE" as const, link: "https://id.shp.ee/hmNeem01", tiktokLink: null, caption: "#himalayaid #himalayaneem @himalayaid #iklan" }
  const noLen = checkBulkRow({ ...base, durationSec: null }, PRODUCTS)
  const state = (r: typeof noLen, k: string) => r.checks.find((c) => c.key === k)!.state
  assert.deepEqual(["duration", "vertical", "resolution"].map((k) => state(noLen, k)), ["WAITING", "WAITING", "WAITING"])
  assert.equal(noLen.status, "NEEDS_REVIEW")
  assert.equal(noLen.score, 100) // link and caption checks only, all met
  assert.deepEqual(failedLabels(noLen.checks), ["Waiting for the file"])
  const withLen = checkBulkRow({ ...base, durationSec: 60 }, PRODUCTS)
  assert.deepEqual(["duration", "vertical"].map((k) => state(withLen, k)), ["PASS", "WAITING"])
  const short = checkBulkRow({ ...base, durationSec: 10 }, PRODUCTS)
  assert.equal(short.status, "NOT_USED")
  assert.deepEqual(failedLabels(short.checks), ["Length", "Waiting for the file"])
})

test("example rows: one of each result, and they round-trip through CSV cells", () => {
  const ex = exampleRows(["dewi.one", "rina.two"])
  const res = ex.map((r) => checkBulkRow({ ...r, n: 1 }, PRODUCTS).status)
  assert.deepEqual(res, ["NEEDS_REVIEW", "NEEDS_REVIEW", "NEEDS_REVIEW", "NEEDS_REVIEW", "NOT_USED"])
  const back = parseBulk(ex.map(rowToCells).map((c) => c.map((x) => `"${x}"`).join(",")).join("\n")).rows
  assert.deepEqual(back.map((r) => [r.creator, r.platform, r.link, r.tiktokLink, r.durationSec]), ex.map((r) => [r.creator, r.platform, r.link, r.tiktokLink, r.durationSec]))
})

test("link reader in bulk: which rows are read, and at most 2 links at a time in order", async () => {
  assert.equal(needsReading({ creator: "a", caption: "", durationSec: 30 }), true)
  assert.equal(needsReading({ creator: "a", caption: "x", durationSec: null }), true)
  assert.equal(needsReading({ creator: "", caption: "x", durationSec: 30 }), true)
  assert.equal(needsReading({ creator: "a", caption: "x", durationSec: 30 }), false)
  let open = 0, most = 0
  const out = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => { open++; most = Math.max(most, open); await new Promise((r) => setTimeout(r, n)); open--; return n * 10 })
  assert.deepEqual(out, [50, 10, 40, 20, 30])
  assert.equal(most, 2)
  assert.deepEqual(await mapLimit([], 2, async (n: number) => n), [])
})

test("a bulk row with link facts scores the file checks from the link", () => {
  const r = checkBulkRow({ n: 1, creator: "a", platform: "TIKTOK", link: "https://vt.tiktok.com/ZSsample1/", tiktokLink: null, caption: "Sample #himalayaid", durationSec: 70,
    fromLink: { source: "TIKTOK", durationSec: 70, width: 1080, height: 1920, isAd: false, views: null, likes: null } }, PRODUCTS)
  assert.ok(!r.checks.some((c) => c.state === "WAITING"))
  assert.equal(r.checks.find((c) => c.key === "vertical")!.source, "From TikTok")
})
