// Link-only scoring check (17 Dec 2026): paste a TikTok short link on #/videos, no file, and the score runs.
// Needs the built-in link reader (VITE_LINK_READER_URL) and the network. Playwright from motoijo-web/tools, system Chrome.
// node tools/check-link.mjs http://127.0.0.1:3049/filtercontent/ <outDir> [tiktok link] [expected handle]
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
const require = createRequire("/Users/thomasarya/MCP Figma - Muara/motoijo-web/tools/package.json")
const { chromium } = require("playwright")
const base = process.argv[2] ?? "http://127.0.0.1:3049/filtercontent/"
const out = process.argv[3] ?? "/private/tmp/hcf-link-shots"
const link = process.argv[4] ?? "https://vt.tiktok.com/ZSHbvewwV/"
const handle = process.argv[5] ?? "shaaaqy"
mkdirSync(out, { recursive: true })
const fails = [], errors = []
const expect = (name, ok, got) => { console.log(ok ? "ok  " : "FAIL", name, got ?? ""); if (!ok) fails.push(name) }

const browser = await chromium.launch({ channel: "chrome", headless: true })
for (const width of [1440, 390]) {
  const page = await (await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 } })).newPage()
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[${width}] ${m.text()}`) })
  page.on("pageerror", (e) => errors.push(`[${width}] ${e.message}`))
  const row = (key) => page.locator(`[aria-label="Live check results"] [data-check="${key}"]`)

  await page.goto(base + "#/videos?platform=tiktok&tour=off", { waitUntil: "networkidle" })
  await page.fill('input[name="tiktok-link"]', link)
  await page.waitForSelector('[data-lookup="found"], [data-lookup="failed"], [data-lookup="limited"]', { timeout: 25000 })
  const state = await page.locator("[data-lookup]").getAttribute("data-lookup")
  expect(`[${width}] reader filled the link`, state === "found", state)
  if (state !== "found") continue
  expect(`[${width}] creator @${handle}`, (await page.locator('[data-lookup="found"]').innerText()).includes(`@${handle}`))
  expect(`[${width}] link facts shown`, (await page.locator("[data-link-meta]").innerText()).includes(" x "), await page.locator("[data-link-meta]").innerText())
  expect(`[${width}] views and likes shown, not scored`, (await page.locator("[data-link-stats]").innerText()).includes("not scored"))
  expect(`[${width}] caption filled`, (await page.inputValue('textarea[name="caption"]')).length > 10)
  expect(`[${width}] length 20/20 from TikTok`, await row("duration").getAttribute("data-points") === "20" && (await row("duration").innerText()).includes("From TikTok"), await row("duration").innerText())
  expect(`[${width}] vertical from TikTok`, (await row("vertical").innerText()).includes("From TikTok"))
  expect(`[${width}] resolution partial`, await row("resolution").getAttribute("data-pass") === "partial", await row("resolution").getAttribute("data-points"))
  expect(`[${width}] restricted word "7 days" flagged`, await row("words").getAttribute("data-pass") === "false" && (await row("words").innerText()).includes("7 days"))
  const score = await page.locator(".vf-score-value").first().innerText()
  expect(`[${width}] score shown without a file`, /^\d+/.test(score), score)
  expect(`[${width}] face tag optional`, (await page.locator('[data-check="faceTag"]').innerText()).includes("Upload the file to add the face tag and frames (optional)"))
  await page.locator(".vf-score").first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${out}/${width}-link-only.png`, fullPage: width > 500 })

  // Save without a file: the drawer offers the optional file.
  const btn = page.getByRole("button", { name: "Check content" })
  expect(`[${width}] Check content enabled without a file`, await btn.isEnabled())
  await btn.click()
  await page.waitForSelector("[data-attach-file]", { timeout: 10000 }).catch(() => null)
  expect(`[${width}] saved, drawer offers the file`, await page.locator("[data-attach-file]").count() === 1)
  if (width > 500) await page.screenshot({ path: `${out}/${width}-link-only-saved.png` })
}
await browser.close()
console.log(errors.length ? "console:\n" + errors.join("\n") : "console: none")
console.log(fails.length ? `FAILED ${fails.length}: ${fails.join(", ")}` : "ALL OK")
process.exit(fails.length ? 1 : 0)
