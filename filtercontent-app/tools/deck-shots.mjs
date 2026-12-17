// Deck screenshots (17 Dec 2026): page shots + the 4-step video-check walkthrough. 1440 x 900, JPEG q82, tour closed, no toasts.
// node tools/deck-shots.mjs <baseUrl> <outDir> <videoFile>
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
const require = createRequire("/Users/thomasarya/MCP Figma - Muara/motoijo-web/tools/package.json")
const { chromium } = require("playwright")
const [base, out, videoFile] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const CAPTION = "Rutin pagi dengan neem, kulit terasa segar. #himalayaid #himalayaneem @himalayaid #iklan"
const browser = await chromium.launch({ channel: "chrome", headless: true })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on("pageerror", (e) => errors.push(e.message))
const CSS = ".hcf-toasts{display:none!important} .hcf-coach{display:none!important}"
const clean = async () => { await page.addStyleTag({ content: CSS }); await page.keyboard.press("Escape").catch(() => {}); await page.mouse.move(5, 5) }
const shot = async (name) => { if (!name.startsWith("walk-a")) await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 82 }); console.log("ok", name) }
const go = async (hash) => { await page.goto(base + hash, { waitUntil: "networkidle" }); await clean(); await page.waitForTimeout(400) }
const top = async (sel, pad = 64) => { await page.evaluate(([s, p]) => { const el = document.querySelector(s); if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - p) }, [sel, pad]); await page.waitForTimeout(300) }
const tryShot = async (name, fn) => { try { await fn(); await shot(name) } catch (e) { console.log("FAILED", name, e.message.split("\n")[0]) } }

// Clean state: Reset demo, then mark the tour as seen.
await go("#/?tour=off")
await page.getByRole("button", { name: "Reset demo" }).first().click()
await page.getByRole("dialog").getByRole("button", { name: "Reset demo" }).click()
await page.waitForTimeout(800)
await page.evaluate(() => localStorage.setItem("hcf:tour-seen", JSON.stringify(["TEAM", "DESHA", "CREATOR"])))

if (!process.env.WALK) {
await tryShot("shot-overview", () => go("#/"))
await tryShot("shot-database", () => go("#/database"))
await tryShot("shot-submissions", () => go("#/submissions"))
await tryShot("shot-claims", async () => { await go("#/claims"); await page.getByText("Targeted Campaign").first().waitFor() })
await tryShot("shot-agencies", async () => { await go("#/agencies"); await page.locator("img[src^='data:image/png']").first().waitFor({ timeout: 10000 }) })
await tryShot("shot-samples", async () => { await go("#/samples"); await page.getByText("Seller Center, Nano").first().scrollIntoViewIfNeeded() })
await tryShot("shot-reports", async () => { await go("#/reports"); await top('[data-tour="reports-fee"]', 300) })
await tryShot("shot-videos", () => go("#/videos?platform=tiktok"))
}

// Walkthrough a-d on the TikTok tab.
await go("#/videos?platform=tiktok")
await tryShot("walk-a-link", async () => {
  await page.fill('input[name="tiktok-link"]', "https://vt.tiktok.com/ZSHbvewwV/")
  await page.waitForTimeout(2500)
  await top('[data-tour="videos-check"]')
})
await tryShot("walk-b-creator", async () => {
  await page.fill('textarea[name="caption"]', CAPTION)
  const s = page.getByRole("combobox", { name: "Search creators" })
  await s.click(); await s.fill("maya")
  await page.locator('#vf-aff-list [role="option"]').first().click({ timeout: 8000 })
  await page.mouse.move(5, 5)
  await top('[data-tour="videos-check"]')
})
await tryShot("walk-c-file", async () => {
  await page.setInputFiles('[data-testid="video-file"]', videoFile)
  await page.waitForSelector('[data-readout="Length"]', { timeout: 30000 })
  await page.waitForFunction(() => !/Looking for a face/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => console.log("face still running"))
  await top('[data-tour="videos-check"]', -200)
  await page.locator('[data-readout="Length"]').scrollIntoViewIfNeeded()
})
await tryShot("walk-d-result", async () => {
  await page.getByRole("button", { name: "Check content" }).click()
  await page.getByRole("dialog").first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(2500)
  await page.addStyleTag({ content: CSS }); await page.mouse.move(5, 5)
})
await browser.close()
console.log(errors.length ? "page errors:\n" + errors.join("\n") : "no page errors")
