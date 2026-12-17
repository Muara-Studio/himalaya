// Proof screenshots for the deck (17 Dec 2026): 1440 x 900, no toasts, tour closed.
// node tools/proof-shots.mjs <baseUrl> <outDir> <videoFile> [readerUrl]
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
const require = createRequire("/Users/thomasarya/MCP Figma - Muara/motoijo-web/tools/package.json")
const { chromium } = require("playwright")
const [base, out, videoFile, reader = ""] = process.argv.slice(2)
const samples = fileURLToPath(new URL("../public/samples/", import.meta.url))
mkdirSync(out, { recursive: true })
const CAPTION = "Rutin pagi dengan neem, kulit terasa segar. #himalayaid #himalayaneem @himalayaid #iklan"
const browser = await chromium.launch({ channel: "chrome", headless: true })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()) })
await page.goto(base + "#/videos?tour=off", { waitUntil: "networkidle" })
await page.evaluate(() => { localStorage.setItem("hcf:tour-seen", JSON.stringify(["TEAM", "DESHA", "CREATOR"])); localStorage.removeItem("hcf:link-reader-url") })
const clean = () => page.addStyleTag({ content: ".hcf-toasts{display:none!important} .hcf-coach{display:none!important}" })
const top = async (sel, pad = 64) => { await page.evaluate(([s, p]) => { const el = document.querySelector(s); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - p) }, [sel, pad]); await page.waitForTimeout(300) }
const panelOf = (title) => `section:has(> header :text-is("${title}")), .hcf-panel:has(:text-is("${title}"))`

// 1. TikTok tab: link, Thomas's real file, caption, score.
await page.goto(base + "#/videos?platform=tiktok", { waitUntil: "networkidle" }); await clean()
await page.fill('input[name="tiktok-link"]', "https://vt.tiktok.com/ZSHbvewwV/")
await page.setInputFiles('[data-testid="video-file"]', videoFile)
await page.waitForSelector('[data-readout="Length"]', { timeout: 30000 })
await page.fill('textarea[name="caption"]', CAPTION)
await page.waitForSelector('[data-check="faceTag"][data-face="FACE"], [data-check="faceTag"][data-face="FACELESS"], [data-check="faceTag"][data-face="failed"]', { timeout: 30000 }).catch(() => {})
await top('[data-tour="videos-check"]')
await page.screenshot({ path: `${out}/proof-tiktok-upload.png` })
console.log("tiktok score", await page.locator(".vf-score-value").first().innerText())

// 2. Shopee tab: Thomas's Shopee Video link and a sample video. Reader off first, then (if given) the filled result.
const shopee = async (name, withReader = false) => {
  await page.goto(base + "#/videos?platform=shopee", { waitUntil: "networkidle" }); await page.reload({ waitUntil: "networkidle" }); await clean()
  // The sample comes with its own link and caption, so pick it first, then paste Thomas's link over it.
  await page.locator('[data-sample="good"]').click()
  await page.waitForSelector('[data-readout="Length"]', { timeout: 15000 })
  if (withReader) await page.fill('textarea[name="caption"]', "")
  else await page.fill('textarea[name="caption"]', CAPTION)
  await page.fill('input[name="shopee-link"]', "https://id.shp.ee/94dy5ry6")
  await page.waitForSelector(withReader ? '[data-shopee-lookup="found"]' : '[data-shopee-lookup="off"]', { timeout: 20000 })
    .catch(async (e) => { console.log("lookup now:", await page.locator("[data-shopee-lookup]").getAttribute("data-shopee-lookup").catch(() => "none"), await page.evaluate(() => localStorage.getItem("hcf:link-reader-url"))); throw e })
  await page.waitForTimeout(1500)
  await top('[data-tour="videos-check"]')
  await page.screenshot({ path: `${out}/${name}.png` })
  console.log(name, "score", await page.locator(".vf-score-value").first().innerText())
}
await shopee(reader ? "proof-shopee-link-noreader" : "proof-shopee-link")
if (reader) {
  await page.evaluate((r) => localStorage.setItem("hcf:link-reader-url", JSON.stringify(r)), reader)
  await shopee("proof-shopee-link", true)
  await page.evaluate(() => localStorage.removeItem("hcf:link-reader-url"))
}

// 3. Bulk results.
await page.goto(base + "#/videos?platform=shopee&mode=bulk", { waitUntil: "networkidle" }); await clean()
await page.locator("[data-bulk-example]").click()
await page.waitForSelector('[data-bulk-row="5"]')
await page.locator("[data-bulk-run]").click()
await page.locator("[data-bulk-confirm]").click()
await page.waitForSelector('[aria-label="Bulk results"] tbody tr')
await page.waitForTimeout(600)
await top('[data-tour="videos-bulk-results"]', 64)
await page.mouse.move(5, 5)
await page.screenshot({ path: `${out}/proof-bulk.png` })
await browser.close()
console.log(errors.length ? "errors:\n" + errors.join("\n") : "no console errors")
