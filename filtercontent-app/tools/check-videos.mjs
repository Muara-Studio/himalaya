// Browser check for #/videos and the creator portal (Playwright from motoijo-web/tools, system Chrome).
// node tools/check-videos.mjs http://localhost:5181/ <outDir>
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
const require = createRequire("/Users/thomasarya/MCP Figma - Muara/motoijo-web/tools/package.json")
const { chromium } = require("playwright")
const base = process.argv[2] ?? "http://localhost:5181/"
const out = process.argv[3] ?? "/private/tmp/hcf-video-shots"
const samples = fileURLToPath(new URL("../public/samples/", import.meta.url))
mkdirSync(out, { recursive: true })
const errors = []
const fails = []
const log = (...a) => console.log(...a)
const expect = (name, ok, got) => { log(ok ? "ok  " : "FAIL", name, got ?? ""); if (!ok) fails.push(name) }

const browser = await chromium.launch({ channel: "chrome", headless: true })
for (const width of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 }, permissions: ["clipboard-read", "clipboard-write"] })
  const page = await ctx.newPage()
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`[${width}] ${m.type()}: ${m.text()}`) })
  page.on("pageerror", (e) => errors.push(`[${width}] ${e.message}`))
  const shot = (n, full = false) => page.screenshot({ path: `${out}/${width}-${n}.png`, fullPage: full })
  const pass = (key) => page.locator(`[aria-label="Live check results"] [data-check="${key}"]`).getAttribute("data-pass")
  const readout = (k) => page.locator(`[data-readout="${k}"]`).innerText()
  const score = () => page.locator(".vf-score-value").first().innerText()
  // Visual order (top to bottom by position on screen), not only DOM order.
  const inOrder = (sels) => page.evaluate((sels) => { const ys = sels.map((s) => { const el = document.querySelector(s); if (!el) return NaN; const r = (el.getClientRects().length ? el : el.parentElement).getBoundingClientRect(); return r.top }); return ys.every((y, i) => !Number.isNaN(y) && (i === 0 || y > ys[i - 1])) || JSON.stringify(ys) }, sels)

  await page.goto(base + "#/videos?platform=shopee&tour=off", { waitUntil: "networkidle" })
  await page.evaluate(() => localStorage.setItem("hcf:tour-seen", JSON.stringify(["TEAM", "DESHA", "CREATOR"])))
  await page.goto(base + "#/videos?platform=shopee", { waitUntil: "networkidle" })
  await shot("videos-empty", true)

  if (width === 1440) {
    // Samples: real files read in the browser
    const cases = [
      ["restricted", "10 s", "1080 x 1920", { duration: "false", vertical: "true", resolution: "true" }],
      ["good", "30 s", "1080 x 1920", { duration: "partial", vertical: "true", resolution: "true" }],
      ["foreign-link", "75 s", "1920 x 1080", { duration: "true", vertical: "false", resolution: "true" }],
    ]
    for (const [id, len, frame, want] of cases) {
      await page.click(`[data-sample="${id}"]`)
      await page.waitForFunction((t) => document.querySelector('[data-readout="Length"]')?.textContent === t, len, { timeout: 15000 })
      const got = { duration: await pass("duration"), vertical: await pass("vertical"), resolution: await pass("resolution") }
      expect(`sample ${id}: length ${len}, frame ${frame}`, (await readout("Length")) === len && (await readout("Frame")) === frame, `${await readout("Length")} ${await readout("Frame")} ${await readout("File size")}`)
      expect(`sample ${id}: file checks`, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got))
      log("    score", await score(), "link", await pass("link.shopee"))
      await shot("sample-" + id, true)
    }
    // Link first (the field sits above the file picker), then a real file from disk through the file input
    await page.getByRole("button", { name: "Clear" }).click()
    expect("shopee tab order: Shopee link, creator, caption, video file, label, Check content", true === await inOrder(['input[name="shopee-link"]', '.vf-form [role="combobox"]', 'textarea[name="caption"]', '[data-testid="video-file"]', '.vf-form .hcf-switch, .vf-form [role="switch"], .vf-form input[type="checkbox"]', '.vf-foot .hcf-btn.is-primary']))
    await page.fill('input[name="shopee-link"]', "https://id.shp.ee/hmNeem01")
    expect("shopee: registered product link, caption stays manual", (await page.locator(".vf-lookup-note").first().innerText()).startsWith("Registered product link from the product table"))
    await page.setInputFiles('[data-testid="video-file"]', samples + "sample-30s.mp4")
    await page.waitForFunction(() => document.querySelector('[data-readout="Length"]')?.textContent === "30 s", null, { timeout: 15000 })
    expect("file input 30 s: 12 of 20 length points", (await pass("duration")) === "partial" && (await page.locator('[aria-label="Live check results"] [data-check="duration"]').getAttribute("data-points")) === "12")
    await page.waitForFunction(() => ["FACE", "FACELESS", "failed"].includes(document.querySelector('[data-check="faceTag"]')?.getAttribute("data-face") ?? ""), null, { timeout: 60000 })
    expect("sample card video tagged faceless", (await page.locator('[data-check="faceTag"]').getAttribute("data-face")) === "FACELESS", await page.locator('[data-check="faceTag"] p').innerText())
    // Restricted words (with a good link, so only the words hold it)
    await page.fill('textarea[name="caption"]', "This neem cures acne in 7 days #himalayaid #himalayaneem @himalayaid #ad")
    expect("restricted words fail", (await pass("words")) === "false")
    expect("safer word shown", (await page.locator(".vf-swaps").innerText()).includes("helps care for"))
    expect("status needs review", (await page.locator(".vf-score .hcf-pill").first().innerText()) === "Needs review")
    // Non-Himalaya link
    await page.fill('input[name="shopee-link"]', "https://shopee.co.id/other-brand-serum-i.12345.67890")
    expect("non-Himalaya link fails", (await pass("link.shopee")) === "false", await page.locator('[data-check="link.shopee"] p').innerText())
    expect("status not used", (await page.locator(".vf-score .hcf-pill").first().innerText()) === "Not used")
    await shot("restricted-foreign", true)
    // Good: fix both, choose a creator, save
    await page.fill('textarea[name="caption"]', "Neem helps care for my skin. #himalayaid #himalayaneem @himalayaid #iklan")
    await page.fill('input[name="shopee-link"]', "https://id.shp.ee/hmNeem01")
    expect("good live score 92 (30 s earns 12 of 20)", (await score()).startsWith("92"), await score())
    await page.getByRole("combobox").fill("a")
    await page.locator(".vf-picker-list [role=option]").first().click()
    await page.getByRole("button", { name: "Check content" }).click()
    await page.waitForSelector(".hcf-drawer[open] .vf-player", { timeout: 5000 })
    await page.waitForTimeout(400)
    expect("drawer frames drawn", (await page.locator(".hcf-drawer[open] .vf-frames img").count()) === 4)
    await shot("drawer")
    await page.locator(".hcf-drawer[open]").getByLabel("Product visible").check()
    await page.locator(".hcf-drawer[open]").getByLabel("Pack shown in the first 3 s").check()
    expect("drawer face pre-filled faceless", (await page.locator('.hcf-drawer[open] [role="tab"][aria-selected="true"]').allInnerTexts()).includes("Faceless"))
    await page.getByRole("button", { name: "Approve for GMV Max" }).click()
    await page.waitForTimeout(300)
    expect("drawer closed after approve", (await page.locator(".hcf-drawer[open]").count()) === 0)
    // Both tab with one bad link
    await page.getByRole("tab", { name: /^Both/ }).click()
    await page.waitForTimeout(200)
    expect("url has platform=both", page.url().includes("platform=both"), page.url())
    await page.click('[data-sample="good"]')
    await page.waitForFunction(() => document.querySelector('[data-readout="Length"]')?.textContent === "30 s", null, { timeout: 15000 })
    expect("both tab order: TikTok Shop link first, then Shopee Shop link", true === await inOrder(['input[name="tiktok-link"]', 'input[name="shopee-link"]', '.vf-form [role="combobox"]', 'textarea[name="caption"]', '[data-testid="video-file"]']))
    await page.fill('input[name="tiktok-link"]', "https://www.tiktok.com/@nothimalaya")
    expect("both: shopee link passes", (await pass("link.shopee")) === "true")
    expect("both: tiktok link fails", (await pass("link.tiktok")) === "false", await page.locator('[data-check="link.tiktok"] p').innerText())
    expect("both: not used", (await page.locator(".vf-score .hcf-pill").first().innerText()) === "Not used")
    await shot("both-bad-link", true)
    // Queue filters
    await page.getByRole("tab", { name: /^Needs review/ }).click()
    await shot("queue-needs-review", true)
  } else {
    await page.click('[data-sample="good"]')
    await page.waitForFunction(() => document.querySelector('[data-readout="Length"]')?.textContent === "30 s", null, { timeout: 15000 })
    await shot("videos-good", true)
    await page.locator("tbody tr.is-link").first().click()
    await page.waitForSelector(".hcf-drawer[open]")
    await page.waitForTimeout(400)
    await shot("drawer")
    await page.keyboard.press("Escape")
  }

  // Creator flow
  await page.goto(base + "#/creator", { waitUntil: "networkidle" })
  await shot("creator-home")
  await page.locator(".cp-section").getByRole("link", { name: "Sign up", exact: true }).click()
  await page.fill('input[name="name"]', "Sari Test")
  await page.fill('input[name="handle"]', "@saritest" + width)
  await page.fill('input[name="followers"]', "4800")
  await page.getByLabel("I also post on TikTok").check()
  await page.fill('input[name="tiktok"]', "saritest")
  await shot("creator-signup", true)
  await page.getByRole("button", { name: "Create my account" }).click()
  await page.waitForURL(/creator\/links/)
  await page.getByRole("button", { name: /Copy link for Acne/ }).click()
  await page.getByRole("tab", { name: "TikTok Shop link" }).click()
  await shot("creator-links")
  await page.locator(".cp-tabbar").getByRole("link", { name: "Samples" }).click()
  for (const n of ["Acne", "Dark Spot", "Hydra"]) await page.locator(".cp-sku", { hasText: n }).locator("input").check()
  await page.getByRole("button", { name: /Request 3 samples/ }).click()
  await page.waitForSelector('[data-sample-request="REQUESTED"]')
  expect(`[${width}] sample requested`, true)
  await shot("creator-samples")
  await page.locator(".cp-tabbar").getByRole("link", { name: "Upload" }).click()
  expect(`[${width}] creator order: link, creator, caption, video file, Check content`, (await inOrder(['input[name="shopee-link"], input[name="tiktok-link"]', '#vf-creator-label', 'textarea[name="caption"]', '[data-testid="video-file"]', '.vf-foot .hcf-btn.is-primary'])) === true)
  expect(`[${width}] no "Save result" anywhere`, !(await page.content()).includes("Save result"))
  await page.click('[data-sample="good"]')
  await page.waitForFunction(() => document.querySelector('[data-readout="Length"]')?.textContent === "30 s", null, { timeout: 15000 })
  await page.waitForFunction(() => ["FACE", "FACELESS", "failed"].includes(document.querySelector('[data-check="faceTag"]')?.getAttribute("data-face") ?? ""), null, { timeout: 60000 })
  await page.getByRole("button", { name: "Check content" }).click()
  await page.waitForTimeout(400)
  expect(`[${width}] creator video listed`, (await page.locator('[aria-label="Your videos"] li').count()) >= 1)
  await shot("creator-upload")
  await page.locator(".cp-tabbar").getByRole("link", { name: "Tier" }).click()
  await page.waitForTimeout(200)
  await shot("creator-tier")
  await page.locator(".cp-tabbar").getByRole("link", { name: "Home" }).click()
  await page.waitForTimeout(200)
  const doneSteps = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("hcf:guide") || "{}")))
  expect(`[${width}] creator steps done`, ["creator.signup", "creator.copy-link", "creator.request-samples", "creator.upload-video", "creator.see-tier"].every((s) => doneSteps.includes(s)), doneSteps.join(","))
  await shot("creator-home-after")
  // Em dash and sideways scroll checks
  for (const route of ["#/videos?platform=tiktok", "#/creator/upload"]) {
    await page.goto(base + route, { waitUntil: "networkidle" })
    const r = await page.evaluate(() => ({ dash: document.body.innerText.includes("—"), wide: document.documentElement.scrollWidth > window.innerWidth + 1 }))
    expect(`[${width}] ${route} no em dash, no sideways scroll`, !r.dash && !r.wide, JSON.stringify(r))
  }
  await ctx.close()
}
await browser.close()
log("console:", errors.length ? errors.join("\n") : "none")
log(fails.length ? `FAILED: ${fails.join("; ")}` : "all passed")
