// Bulk check (17 Dec 2026): many videos at once from a CSV, pasted rows or a row editor.
// Columns: creator, platform, link, caption, duration_sec (optional). Rows have no file yet: vertical and resolution wait
// for the file, and so does the length unless duration_sec is given. Pure functions, tested by src/lib/bulk.test.ts.
import type { Check, Platform, Product } from "../store/types"
import { parseCsv } from "./csv.ts"
import { isWaiting, runChecks, type VideoCheckResult } from "./checks.ts"
import type { LinkMeta } from "./link-reader.ts"

export const BULK_COLUMNS = ["creator", "platform", "link", "caption", "duration_sec"] as const
export const BULK_MAX_ROWS = 500

export interface BulkRow {
  /** Row number as the person sees it (1 is the first data row). */
  n: number
  creator: string
  platform: Platform
  /** The link. For Both, the Shopee link. */
  link: string
  /** For Both: the TikTok link (second link in the cell, after "|"). */
  tiktokLink: string | null
  caption: string
  durationSec: number | null
  /** What the link reader read for this row (17 Dec 2026). Scores the length, vertical and resolution without a file. */
  fromLink?: LinkMeta | null
}

/** The link readers in the bulk check run this many at a time. */
export const READ_AT_ONCE = 2

/** A row the reader should read: no caption, no length or no creator yet. */
export const needsReading = (r: Pick<BulkRow, "caption" | "durationSec" | "creator">) => !r.caption.trim() || r.durationSec === null || !r.creator.trim()

/** Runs `fn` over the items, at most `limit` at a time, and keeps the order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i) } }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker))
  return out
}

export interface BulkProblem { n: number; message: string }

/** "shopee", "tiktok", "both" (also "Shopee and TikTok", "SHOPEE"). Null when it is something else. */
export function parsePlatform(value: string): Platform | null {
  const v = value.trim().toLowerCase().replace(/\s+/g, " ")
  if (v === "shopee") return "SHOPEE"
  if (v === "tiktok" || v === "tik tok") return "TIKTOK"
  if (v === "both" || v === "shopee and tiktok" || v === "shopee & tiktok" || v === "shopee+tiktok") return "BOTH"
  return null
}

/** One link, or for Both two links split by "|" or a space. The Shopee one comes first, whatever order they are in. */
export function splitLinks(value: string, platform: Platform): { link: string; tiktokLink: string | null } {
  const parts = value.split(/\s*\|\s*|\s+/).map((p) => p.trim()).filter(Boolean)
  if (platform !== "BOTH") return { link: parts[0] ?? "", tiktokLink: null }
  const tiktok = parts.find((p) => /tiktok\.com/i.test(p)) ?? null
  const shopee = parts.find((p) => p !== tiktok) ?? ""
  return { link: shopee, tiktokLink: tiktok }
}

/** Seconds from "11.7", "11,7", "42 s". Null when empty. NaN when it is not a number. */
export function parseSeconds(value: string): number | null {
  const v = value.trim().replace(/\s*(s|sec|secs|seconds|detik)$/i, "").replace(",", ".")
  if (!v) return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : NaN
}

/** Rows from parsed CSV cells. A first row that names the columns sets their order; otherwise the order is the template's. */
export function rowsFromCells(cells: string[][]): { rows: BulkRow[]; problems: BulkProblem[] } {
  const rows: BulkRow[] = []
  const problems: BulkProblem[] = []
  if (!cells.length) return { rows, problems }
  const head = cells[0].map((c) => c.trim().toLowerCase().replace(/[\s-]+/g, "_"))
  const hasHead = head.includes("creator") && head.includes("link")
  const col = (name: string, fallback: number) => (hasHead ? head.indexOf(name) : fallback)
  const at = { creator: col("creator", 0), platform: col("platform", 1), link: col("link", 2), caption: col("caption", 3), duration: hasHead ? Math.max(head.indexOf("duration_sec"), head.indexOf("duration")) : 4 }
  const body = hasHead ? cells.slice(1) : cells
  body.slice(0, BULK_MAX_ROWS).forEach((r, i) => {
    const n = i + 1
    const get = (k: number) => (k >= 0 ? (r[k] ?? "").trim() : "")
    if (r.every((c) => !c.trim())) return
    const creator = get(at.creator).replace(/^@/, "").toLowerCase()
    const platform = parsePlatform(get(at.platform) || "shopee")
    const seconds = parseSeconds(get(at.duration))
    if (!creator) problems.push({ n, message: `Row ${n}: add the creator handle.` })
    if (!platform) problems.push({ n, message: `Row ${n}: platform must be shopee, tiktok or both.` })
    if (Number.isNaN(seconds)) problems.push({ n, message: `Row ${n}: duration_sec must be a number of seconds, or empty.` })
    if (!creator || !platform || Number.isNaN(seconds)) return
    rows.push({ n, creator, platform, ...splitLinks(get(at.link), platform), caption: get(at.caption), durationSec: seconds })
  })
  if (body.length > BULK_MAX_ROWS) problems.push({ n: BULK_MAX_ROWS + 1, message: `Only the first ${BULK_MAX_ROWS} rows are read.` })
  return { rows, problems }
}

/** CSV text or pasted rows (comma, semicolon or tab). */
export const parseBulk = (text: string) => rowsFromCells(parseCsv(text))

/** Runs the same checks as "Check a video", without a file. */
export function checkBulkRow(row: BulkRow, products: Product[]): VideoCheckResult {
  return runChecks({
    durationSec: row.durationSec ?? 0, width: 0, height: 0, caption: row.caption, platform: row.platform,
    link: row.link, tiktokLink: row.tiktokLink, commercialToggle: false, fileAttached: false, fromLink: row.fromLink ?? null,
  }, products)
}

/** The failed checks as short labels, and "Waiting for the file" once when file checks wait. */
export function failedLabels(checks: Pick<Check, "label" | "state" | "key">[]): string[] {
  const failed = checks.filter((c) => c.state === "FAIL").map((c) => c.label.replace(/ \(.*\)$/, ""))
  return checks.some((c) => isWaiting(c as Check)) ? [...failed, "Waiting for the file"] : failed
}

/** Back to CSV cells, for the row editor's download and the template. */
export function rowToCells(r: Omit<BulkRow, "n">): string[] {
  const p = r.platform.toLowerCase()
  return [r.creator, p, r.platform === "BOTH" ? [r.link, r.tiktokLink ?? ""].filter(Boolean).join(" | ") : r.link, r.caption, r.durationSec === null ? "" : String(r.durationSec)]
}

/** Example rows written for the demo. `known` are handles already in the database, so the example mixes known and new. */
export function exampleRows(known: string[]): Omit<BulkRow, "n">[] {
  const [a = "sample.creator1", b = "sample.creator2"] = known
  return [
    { creator: a, platform: "SHOPEE", link: "https://id.shp.ee/hmNeem01", tiktokLink: null, caption: "Calm skin routine with the neem moisturizer. #himalayaid #himalayaneem @himalayaid #iklan", durationSec: 42 },
    { creator: b, platform: "TIKTOK", link: `https://www.tiktok.com/@${b}/video/7400000000000000017`, tiktokLink: null, caption: "Micro Boba gel in the morning #himalayaid #himalayamicroboba @himalayaid #ad", durationSec: null },
    { creator: "rani.newcreator", platform: "SHOPEE", link: "https://id.shp.ee/94dy5ry6", tiktokLink: null, caption: "Vitamin C moisturizer before work #himalayaid #himalayavitaminc @himalayaid #iklan", durationSec: 31 },
    { creator: "bima.newcreator", platform: "BOTH", link: "https://id.shp.ee/hmAloe04", tiktokLink: "https://vt.tiktok.com/ZShmAloe5/", caption: "Aloe vera gel after the gym #himalayaid #himalayaaloevera", durationSec: 64 },
    { creator: "sari.newcreator", platform: "SHOPEE", link: "https://shopee.co.id/other-brand-gel-i.1.2", tiktokLink: null, caption: "This gel cures acne in 7 days #himalayaid", durationSec: 12 },
  ]
}

export const TEMPLATE_ROWS: string[][] = [
  [...BULK_COLUMNS],
  ["your.creator", "shopee", "https://id.shp.ee/...", "Your caption with #himalayaid, the variant hashtag, @himalayaid and #iklan", "45"],
  ["another.creator", "both", "https://id.shp.ee/... | https://vt.tiktok.com/...", "Caption as posted", ""],
]
