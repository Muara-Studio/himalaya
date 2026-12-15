// Browser check of the built demo. Serve himalaya-revamp/dist first, e.g.:
//   cd himalaya-revamp/dist && python3 -m http.server 3048 --bind 127.0.0.1
// Then: node tools/check.mjs [baseUrl] [outDir] [routes...]
// Uses Playwright from motoijo-web/tools and the system Google Chrome.
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
const require = createRequire("/Users/thomasarya/MCP Figma - Muara/motoijo-web/tools/package.json")
const { chromium } = require("playwright")

const base = process.argv[2] ?? "http://127.0.0.1:3048/filtercontent/"
const out = process.argv[3] ?? "/private/tmp/hcf-shots"
const routes = process.argv.slice(4).length ? process.argv.slice(4) : ["/", "/database", "/submissions", "/videos", "/samples", "/commission", "/reports", "/guide", "/settings", "/creator"]
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: "chrome", headless: true })
const problems = []

for (const width of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 500 ? 900 : 844 }, deviceScaleFactor: 1 })
  await ctx.addInitScript(() => { if (!localStorage.getItem("hcf:tour-seen")) localStorage.setItem("hcf:tour-seen", '["TEAM","DESHA","CREATOR"]') })
  const page = await ctx.newPage()
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`[${width}] console ${m.type()}: ${m.text()}`) })
  page.on("pageerror", (e) => problems.push(`[${width}] page error: ${e.message}`))
  for (const r of routes) {
    await page.goto(base + "#" + r, { waitUntil: "networkidle" })
    await page.waitForTimeout(400)
    const name = `${width}${r.replace(/[/?=&]+/g, "-") || "-home"}`.replace(/-$/, "")
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true })
    const found = await page.evaluate(() => {
      const issues = []
      const text = document.body.innerText
      if (text.includes("—")) issues.push("em dash in text")
      if (document.documentElement.scrollWidth > window.innerWidth + 1) issues.push(`page scrolls sideways: ${document.documentElement.scrollWidth}px`)
      for (const el of document.querySelectorAll("body *")) {
        if (!el.childNodes.length || el.closest(".sr-only") || el.closest("dialog:not([open])") || el.closest(".hcf-table-wrap")) continue
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        if (!own) continue
        const cs = getComputedStyle(el)
        if (cs.display === "none" || cs.visibility === "hidden") continue
        const clips = ["hidden", "clip"].includes(cs.overflowX)
        if (clips && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== "ellipsis") issues.push(`clipped: "${el.textContent.trim().slice(0, 50)}"`)
      }
      return issues
    })
    found.forEach((f) => problems.push(`[${width}] ${r}: ${f}`))
  }
  await ctx.close()
}
await browser.close()
console.log(problems.length ? problems.join("\n") : "No problems found.")
console.log("Screenshots in", out)
