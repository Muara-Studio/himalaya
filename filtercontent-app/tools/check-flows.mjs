// Clicks through the foundation flows on the built demo and saves screenshots. Same setup as tools/check.mjs.
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
const require = createRequire("/Users/thomasarya/MCP Figma - Muara/motoijo-web/tools/package.json")
const { chromium } = require("playwright")
const base = process.argv[2] ?? "http://127.0.0.1:3048/filtercontent/"
const out = process.argv[3] ?? "/private/tmp/hcf-shots"
mkdirSync(out, { recursive: true })
const log = (...a) => console.log(...a)
const errors = []

const browser = await chromium.launch({ channel: "chrome", headless: true })
for (const width of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 }, acceptDownloads: true })
  const page = await ctx.newPage()
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[${width}] ${m.text()}`) })
  page.on("pageerror", (e) => errors.push(`[${width}] ${e.message}`))
  const shot = (n) => page.screenshot({ path: `${out}/flow-${width}-${n}.png` })

  // First visit: the tour starts by itself.
  await page.goto(base + "#/", { waitUntil: "networkidle" })
  await page.waitForSelector(".hcf-coach", { timeout: 4000 })
  await shot("tour-1")
  for (let i = 0; i < 3; i++) await page.locator(".hcf-coach").getByRole("button", { name: "Next" }).click()
  await page.waitForTimeout(500)
  await shot("tour-4")
  await page.locator(".hcf-coach").getByRole("button", { name: "Skip" }).click()

  // Overview numbers
  const text = await page.goto(base + "#/", { waitUntil: "networkidle" }).then(() => page.locator("main").innerText())
  log(width, "overview has 6,912:", text.includes("6,912"), "1,734:", text.includes("1,734"), "videos to check:", text.match(/Check (\d+) video/)?.[1])

  // Database: search, drawer, CSV
  await page.goto(base + "#/database", { waitUntil: "networkidle" })
  await page.getByPlaceholder("Search name, handle or city").fill("jakarta")
  await page.waitForTimeout(400)
  log(width, "search jakarta:", await page.locator(".hcf-panel-count").first().innerText())
  await page.locator("tbody tr.is-link").first().click()
  await page.waitForSelector(".hcf-drawer[open] .hcf-dl")
  await page.waitForTimeout(400)
  await shot("drawer")
  await page.keyboard.press("Escape")
  const dl = page.waitForEvent("download")
  await page.getByRole("button", { name: "Export CSV" }).click()
  log(width, "csv:", (await dl).suggestedFilename())

  if (width === 1440) {
    // Submissions: approve all passing, reject one failing with a reason
    await page.goto(base + "#/submissions", { waitUntil: "networkidle" })
    await page.getByRole("button", { name: /Approve 165 that pass all checks/ }).click()
    await page.waitForTimeout(300)
    log("after bulk approve, waiting tab:", await page.getByRole("tab", { name: /Waiting/ }).innerText())
    await page.locator("tbody tr").first().locator("input[type=checkbox]").check()
    await page.getByRole("button", { name: /^Reject 1$/ }).click()
    await page.getByRole("dialog", { name: /Reject 1 name/ }).getByRole("button", { name: "Reject" }).click()
    await page.waitForTimeout(300)
    log("after reject, rejected tab:", await page.getByRole("tab", { name: /Rejected/ }).innerText())
    await shot("submissions-after")

    // Desha 17: upload example rows
    await page.getByRole("button", { name: "Upload as Desha 17" }).click()
    await page.getByRole("button", { name: "Use example rows" }).click()
    await page.waitForTimeout(200)
    await shot("upload")
    await page.getByRole("button", { name: /Send 6 names/ }).click()
    await page.waitForTimeout(400)
    await shot("upload-done")
    const jan = await page.locator("main").innerText()
    log("january list shows 6 names:", /Names\s*\n?\s*6\b/.test(jan), "fails tab:", jan.match(/Failed a check\s*(\d+)/)?.[1])
    await page.goto(base + "#/guide", { waitUntil: "networkidle" })
    await shot("guide")
    // Reset
    await page.getByRole("button", { name: "Reset demo" }).first().click()
    await page.getByRole("dialog", { name: "Reset the demo?" }).getByRole("button", { name: "Reset demo" }).click()
    await page.waitForTimeout(300)
    await page.goto(base + "#/submissions", { waitUntil: "networkidle" })
    log("after reset waiting:", await page.getByRole("tab", { name: /Waiting/ }).innerText())
  } else {
    await page.goto(base + "#/", { waitUntil: "networkidle" })
    await page.getByRole("button", { name: "Open menu" }).click()
    await page.waitForTimeout(300)
    await shot("menu")
  }
  await ctx.close()
}
await browser.close()
console.log(errors.length ? "Errors:\n" + errors.join("\n") : "No console errors.")
