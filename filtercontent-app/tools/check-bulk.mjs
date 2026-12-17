// Browser check for the 17 Dec 2026 review: Shopee Video links, "Add @handle as a new creator", and the bulk check.
// node tools/check-bulk.mjs http://127.0.0.1:3048/filtercontent/ <outDir> [readerUrl]
// With a reader URL (node tools/link-reader/local.mjs runs one on http://127.0.0.1:8787/) it also checks the filled result.
import { createRequire } from "node:module"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
const require = createRequire("/Users/thomasarya/MCP Figma - Muara/motoijo-web/tools/package.json")
const { chromium } = require("playwright")
const base = process.argv[2] ?? "http://127.0.0.1:3048/filtercontent/"
const out = process.argv[3] ?? "/private/tmp/hcf-bulk-shots"
const reader = process.argv[4] ?? ""
const samples = fileURLToPath(new URL("../public/samples/", import.meta.url))
mkdirSync(out, { recursive: true })
const errors = [], fails = []
const expect = (name, ok, got) => { console.log(ok ? "ok  " : "FAIL", name, got ?? ""); if (!ok) fails.push(name) }
const THOMAS_LINK = "https://id.shp.ee/94dy5ry6?fromSource=copy_link&smtt=0.0.9"

const browser = await chromium.launch({ channel: "chrome", headless: true })
for (const width of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 }, acceptDownloads: true })
  const page = await ctx.newPage()
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`[${width}] ${m.type()}: ${m.text()}`) })
  page.on("pageerror", (e) => errors.push(`[${width}] ${e.message}`))
  const shot = (n, full = false) => page.screenshot({ path: `${out}/${width}-${n}.png`, fullPage: full })
  await page.goto(base + "#/videos?platform=shopee&tour=off", { waitUntil: "networkidle" })
  await page.evaluate(() => { localStorage.setItem("hcf:tour-seen", JSON.stringify(["TEAM", "DESHA", "CREATOR"])); localStorage.removeItem("hcf:link-reader-url") })
  await page.goto(base + "#/videos?platform=shopee", { waitUntil: "networkidle" })

  // 1. Thomas's Shopee Video short link, no reader: the link passes and the screen explains the reader.
  expect(`[${width}] Shopee field label`, await page.getByText("Shopee Video or product link", { exact: true }).count() > 0)
  await page.fill('input[name="shopee-link"]', THOMAS_LINK)
  // A build with VITE_LINK_READER_URL always has a reader, so accept the filled state too.
  await page.waitForSelector('[data-shopee-lookup="off"], [data-shopee-lookup="found"]', { timeout: 20000 })
  const builtIn = await page.locator('[data-shopee-lookup="found"]').count() > 0
  expect(`[${width}] reader ${builtIn ? "built in, filled" : "off message"}`, builtIn || (await page.locator('[data-shopee-lookup="off"]').innerText()).includes("Shopee does not let a web page read this link directly"))
  expect(`[${width}] Shopee Video link passes`, await page.locator('[aria-label="Live check results"] [data-check="link.shopee"]').getAttribute("data-pass") === "true")
  // With the built-in reader the detail names the creator and the video ("Shopee Video link by @x (video id).").
  const detail = await page.locator('[aria-label="Live check results"] [data-check="link.shopee"] p').innerText()
  expect(`[${width}] link detail`, detail.startsWith("Shopee Video link") && detail.includes("The Himalaya product tag is confirmed from the AMS report"), detail)
  await page.fill('input[name="shopee-link"]', "https://sv.shopee.co.id/share-video/oEOkmXh7CgBBFqAhAAAAAA==?c=share_web")
  await page.waitForSelector("[data-shopee-video-id]", { timeout: 20000 })
  expect(`[${width}] pasted share-video id`, (await page.locator("[data-shopee-video-id]").innerText()).includes("oEOkmXh7CgBBFqAhAAAAAA=="))

  // 2. A creator who is not in the database: search, "Add @handle as a new creator", the inline form.
  const handle = `new.creator${width}`
  await page.locator('.vf-form [role="combobox"]').fill(handle)
  await page.waitForSelector(`.vf-picker-list [data-add-creator="${handle}"]`, { timeout: 5000 })
  await page.locator(`.vf-picker-list [data-add-creator="${handle}"]`).click()
  await page.waitForSelector("[data-new-creator-form]")
  await page.fill('input[name="new-followers"]', "240000")
  expect(`[${width}] followers set the tier`, (await page.locator("[data-new-creator-form]").innerText()).includes("Sets the tier: Mid."))
  await page.selectOption('select[name="new-agency"]', { label: "Desha 17" })
  if (width === 1440) await shot("new-creator-form")
  await page.getByRole("button", { name: "Add creator" }).click()
  await page.waitForSelector(`.vf-chosen:has-text("@${handle}")`, { timeout: 5000 })
  expect(`[${width}] new creator chosen`, true)
  await page.locator('[data-sample="good"]').click()
  await page.waitForSelector('[data-readout="Length"]', { timeout: 15000 })
  await page.getByRole("button", { name: "Check content" }).click()
  await page.waitForSelector(".hcf-drawer[open]", { timeout: 15000 })
  await page.keyboard.press("Escape")
  await page.goto(base + `#/database?q=${handle}`, { waitUntil: "networkidle" })
  await page.locator('input[type="search"], [aria-label="Search the database"]').first().fill(handle)
  await page.waitForTimeout(500)
  const dbText = await page.locator("main").innerText()
  expect(`[${width}] database shows the new creator`, dbText.includes(`@${handle}`) && dbText.includes("From content check"))
  await page.goto(base + "#/submissions", { waitUntil: "networkidle" })
  const listed = await page.waitForSelector(`main :text("@${handle}")`, { timeout: 8000 }).then(() => true, () => false)
  expect(`[${width}] monthly list shows the new creator`, listed)
  const logged = await page.evaluate(() => JSON.parse(localStorage.getItem("hcf:db")).activity.slice(0, 5).map((a) => a.action))
  expect(`[${width}] activity logged`, logged.some((a) => a.startsWith(`Added @${handle} as a new creator`)), logged[0])

  // 3. Bulk check: example rows, one confirmation for new creators, results, drawer, attach the file, CSV.
  await page.goto(base + "#/videos?platform=shopee&mode=bulk", { waitUntil: "networkidle" })
  await page.locator("[data-bulk-example]").click()
  await page.waitForSelector('[data-bulk-row="5"]', { timeout: 5000 })
  expect(`[${width}] 5 example rows`, await page.locator("[data-bulk-row]").count() === 5)
  await page.locator("[data-bulk-run]").click()
  await page.waitForSelector("[data-bulk-confirm]", { timeout: 5000 })
  const dialog = await page.locator("dialog[open]").last().innerText()
  expect(`[${width}] confirm lists 3 new creators`, /Add 3 new creators/.test(dialog), dialog.split("\n")[0])
  if (width === 1440) await shot("bulk-confirm")
  await page.locator("[data-bulk-confirm]").click()
  await page.waitForSelector('[aria-label="Bulk results"] tbody tr', { timeout: 10000 })
  await page.waitForTimeout(400)
  const rows = await page.locator('[aria-label="Bulk results"] tbody tr').count()
  expect(`[${width}] 5 result rows`, rows === 5, rows)
  const resText = await page.locator('[aria-label="Bulk results"]').innerText()
  expect(`[${width}] waiting for the file shown`, width < 768 ? resText.includes("Needs review") : resText.includes("Waiting for the file"))
  expect(`[${width}] a not-used row`, resText.includes("Not used"))
  await shot("bulk-results", true)
  if (width === 1440) {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("[data-bulk-export]").click()])
    const csv = readFileSync(await dl.path(), "utf8")
    expect("results CSV has a header and 5 rows", csv.trim().split(/\r?\n/).length === 6 && csv.includes("failed_checks"), dl.suggestedFilename())
    const [tpl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Template" }).click()])
    expect("template CSV", readFileSync(await tpl.path(), "utf8").includes("creator") , tpl.suggestedFilename())
    // Open the first row and attach a real file.
    await page.locator('[aria-label="Bulk results"] tbody tr').first().click()
    await page.waitForSelector("[data-attach-file]", { timeout: 5000 })
    await page.setInputFiles('[data-testid="attach-file"]', samples + "sample-30s.mp4")
    await page.waitForSelector("[data-attach-file]", { state: "detached", timeout: 30000 })
    const drawer = await page.locator(".hcf-drawer[open]").innerText()
    expect("file attached: checks ran", drawer.includes("1080 x 1920"))
    await shot("bulk-attached")
    await page.keyboard.press("Escape")
    // Paste rows and upload a CSV.
    await page.getByRole("tab", { name: "Paste rows" }).click()
    await page.fill('textarea[name="bulk-paste"]', "creator\tplatform\tlink\tcaption\tduration_sec\npaste.one\ttiktok\thttps://vt.tiktok.com/ZSa1b2c/\tcap #himalayaid\t\npaste.two\tshopee\thttps://id.shp.ee/hmNeem01\tcap\t20")
    await page.getByRole("button", { name: "Read rows" }).click()
    await page.waitForSelector('[data-bulk-row="2"]')
    expect("paste: 2 rows", await page.locator("[data-bulk-row]").count() === 2)
    const tmp = out + "/upload.csv"
    writeFileSync(tmp, "creator,platform,link,caption,duration_sec\nup.one,shopee,https://id.shp.ee/hmNeem01,cap,30\nup.two,both,https://id.shp.ee/hmAloe04 | https://vt.tiktok.com/ZSa1b2c/,cap,\n,shopee,x,y,\n")
    await page.getByRole("tab", { name: "Upload CSV" }).click()
    await page.setInputFiles('[data-testid="bulk-csv"]', tmp)
    await page.waitForSelector('[data-bulk-row="2"]')
    expect("upload: 2 rows, 1 problem", await page.locator("[data-bulk-row]").count() === 2 && await page.locator("[data-bulk-problems]").count() === 1)
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  const dash = await page.evaluate(() => document.body.innerText.includes("—"))
  expect(`[${width}] no em dash, no sideways scroll`, !wide && !dash, JSON.stringify({ wide, dash }))

  // 4. With a link reader: the caption and creator fill in from Shopee.
  if (reader && width === 1440) {
    await page.goto(base + "#/settings", { waitUntil: "networkidle" })
    await page.fill('input[name="link-reader-url"]', reader)
    await page.getByRole("button", { name: "Save", exact: true }).click()
    expect("reader saved", await page.locator('[data-reader-active="on"]').count() === 1)
    await page.goto(base + "#/videos?platform=shopee", { waitUntil: "networkidle" })
    await page.fill('input[name="shopee-link"]', THOMAS_LINK)
    await page.waitForSelector('[data-shopee-lookup="found"]', { timeout: 20000 })
    expect("reader: length from Shopee", (await page.locator("[data-shopee-length]").innerText()).startsWith("11.7 s"))
    expect("reader: length scored from Shopee", (await page.locator(`[aria-label="Live check results"] [data-check="duration"]`).innerText()).includes("From Shopee"))
    expect("reader: caption filled", (await page.inputValue('textarea[name="caption"]')).length > 5)
    await shot("reader-found")
    await page.evaluate(() => localStorage.removeItem("hcf:link-reader-url"))
  }
  await ctx.close()
}
await browser.close()
const real = errors.filter((e) => !/favicon|ERR_BLOCKED_BY_CLIENT|odml|INFO: |Created TensorFlow/i.test(e))
console.log(real.length ? "console:\n" + real.join("\n") : "console: none")
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "All bulk and new-creator checks passed.")
process.exit(fails.length || real.length ? 1 : 0)
