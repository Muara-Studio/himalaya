// "Bulk check" on #/videos (17 Dec 2026): many videos at once from a CSV, pasted rows or the row editor.
// Each row runs the link and caption checks (lib/bulk.ts). Rows have no file yet, so vertical and resolution wait for it,
// and so does the length unless duration_sec is given. Creators who are not in the database are added after one
// confirmation for the whole batch (addCreators). Rows are saved with checkVideos. Each result opens the reviewer drawer,
// where the file can be attached later to finish the file checks.
// Link reader (17 Dec 2026): a row with no caption, length or creator is read from its link first, 2 links at a time.
// The reader fills the empty cells only, and its length and frame size score the file checks ("From TikTok").
import { useMemo, useRef, useState } from "react"
import { CircleCheck, Download, FileText, ListCheck, Plus, Upload, X } from "@/components/icons"
import { Button, Dialog, EmptyState, Input, Notice, Panel, Pill, RowHint, Select, Table, Tabs, toast, Truncate, type Column } from "@/components/ui"
import { gql, useGql, useGqlMutation } from "@/gql/client"
import type { Platform, VideoStatus } from "@/gql/types"
import { BULK_MAX_ROWS, checkBulkRow, exampleRows, failedLabels, mapLimit, needsReading, parseBulk, READ_AT_ONCE, TEMPLATE_ROWS, type BulkProblem, type BulkRow } from "@/lib/bulk"
import { metaOf, readerUrl, readLink, shopeeVideoLinkKind } from "@/lib/link-reader"
import { tiktokVideoLinkKind } from "@/lib/tiktok"
import { isRegisteredLink } from "./use-shopee"
import { downloadCsv } from "@/lib/csv"
import { PLATFORM_LABEL, VIDEO_STATUS_LABEL } from "@/lib/format"
import { PRODUCTS } from "@/store/products"
import { NO_AGENCY } from "@/store/seed"
import { VideoStatusPill } from "./parts"
import { AGENCY_CHOICES } from "./new-creator"

const KNOWN = /* GraphQL */ `query Known($handles: [String!]!) { affiliatesByHandles(handles: $handles) { id handle } }`
const EXAMPLE_KNOWN = /* GraphQL */ `query ExampleKnown { affiliates(filter: { status: ACTIVE }, pageSize: 2) { items { handle } } }`
const ADD_MANY = /* GraphQL */ `mutation AddCreators($inputs: [NewCreatorInput!]!) { addCreators(inputs: $inputs) { id handle } }`
const CHECK_MANY = /* GraphQL */ `mutation CheckVideos($inputs: [VideoInput!]!) { checkVideos(inputs: $inputs) { id } }`
const RESULTS = /* GraphQL */ `query BulkResults { videos { id score status checks { key label state } } }`

type Draft = Omit<BulkRow, "n"> & { key: number; readFrom?: "TIKTOK" | "SHOPEE" }
type Ready = Draft & { n: number }
type Result = { videoId: string; row: Draft & { n: number }; isNew: boolean }
type Live = { id: string; score: number; status: VideoStatus; checks: { key: string; label: string; state: string }[] }
type Source = "ROWS" | "PASTE" | "UPLOAD"

let keySeq = 1
const blank = (platform: Platform): Draft => ({ key: keySeq++, creator: "", platform: platform === "BOTH" ? "BOTH" : platform, link: "", tiktokLink: null, caption: "", durationSec: null })
const draftOf = (r: Omit<BulkRow, "n">): Draft => ({ ...r, key: keySeq++ })

export function BulkCheck({ platform, onOpen }: { platform: Platform; onOpen: (videoId: string) => void }) {
  const [source, setSource] = useState<Source>("ROWS")
  const [rows, setRows] = useState<Draft[]>(() => [blank(platform)])
  const [paste, setPaste] = useState("")
  const [problems, setProblems] = useState<BulkProblem[]>([])
  const [confirm, setConfirm] = useState<{ handles: { handle: string; platform: Platform }[]; known: Map<string, string>; ready: Ready[] } | null>(null)
  const [agency, setAgency] = useState(NO_AGENCY)
  const [results, setResults] = useState<Result[]>([])
  const [busy, setBusy] = useState(false)
  const [readingLinks, setReadingLinks] = useState<{ done: number; total: number } | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const addMany = useGqlMutation<{ addCreators: { id: string; handle: string }[] }>(ADD_MANY)
  const checkMany = useGqlMutation<{ checkVideos: { id: string }[] }>(CHECK_MANY)
  const live = useGql<{ videos: Live[] }>(RESULTS, undefined, { enabled: results.length > 0 })
  const byId = useMemo(() => new Map((live.data?.videos ?? []).map((v) => [v.id, v])), [live.data])

  const filled = rows.filter((r) => r.creator.trim() || r.link.trim() || r.caption.trim())
  const preview = useMemo(() => filled.map((r) => checkBulkRow({ ...r, n: 0, creator: r.creator.trim().replace(/^@/, "").toLowerCase() }, PRODUCTS)), [filled])
  const set = (key: number, patch: Partial<Draft>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const load = (text: string, from: string) => {
    const parsed = parseBulk(text)
    setProblems(parsed.problems)
    if (!parsed.rows.length) { toast(`No rows found in the ${from}.`); return }
    setRows(parsed.rows.map(draftOf))
    setSource("ROWS")
    toast(`${parsed.rows.length} ${parsed.rows.length === 1 ? "row" : "rows"} read from the ${from}${parsed.problems.length ? `, ${parsed.problems.length} skipped` : ""}.`)
  }
  const loadExample = async () => {
    const known = await gql<{ affiliates: { items: { handle: string }[] } }>(EXAMPLE_KNOWN).then((d) => d.affiliates.items.map((a) => a.handle)).catch(() => [])
    setRows(exampleRows(known).map(draftOf)); setProblems([]); setSource("ROWS")
  }

  // Step 0: read the links of rows that miss the caption, the length or the creator. Fills empty cells only.
  const readRows = async (list: Draft[]): Promise<Draft[]> => {
    if (!readerUrl()) return list
    const linkOf = (r: Draft) => (r.platform === "BOTH" && r.tiktokLink && tiktokVideoLinkKind(r.tiktokLink) ? r.tiktokLink : r.link).trim()
    const readable = (r: Draft) => { const l = linkOf(r); return !r.fromLink && needsReading(r) && !!l && !isRegisteredLink(l) && (!!tiktokVideoLinkKind(l) || !!shopeeVideoLinkKind(l)) }
    const todo = list.filter(readable)
    if (!todo.length) return list
    let done = 0
    setReadingLinks({ done, total: todo.length })
    const read = await mapLimit(todo, READ_AT_ONCE, async (r) => {
      const res = await readLink(linkOf(r)).catch(() => null)
      setReadingLinks({ done: ++done, total: todo.length })
      return res?.state === "FOUND" ? res.reading : null
    })
    setReadingLinks(null)
    const byKey = new Map(todo.map((r, i) => [r.key, read[i]]))
    const next = list.map((r) => {
      const got = byKey.get(r.key)
      if (!got) return r
      return { ...r, creator: r.creator.trim() || got.creator || "", caption: r.caption.trim() ? r.caption : got.caption ?? "",
        durationSec: r.durationSec ?? got.durationSec, fromLink: metaOf(got), readFrom: got.platform }
    })
    const ok = read.filter(Boolean).length
    toast(`Read ${ok} of ${todo.length} ${todo.length === 1 ? "link" : "links"}${ok < todo.length ? ". The rest stay as typed." : "."}`)
    setRows((cur) => cur.map((r) => next.find((x) => x.key === r.key) ?? r))
    return next
  }

  // Step 1: read the links, then find the creators. Unknown handles wait for one confirmation.
  const start = async () => {
    setBusy(true)
    const list = await readRows(filled).catch(() => filled)
    setBusy(false)
    const ready = list.map((r, i) => ({ ...r, n: i + 1, creator: r.creator.trim().replace(/^@/, "").toLowerCase() }))
    const missing = ready.filter((r) => !r.creator)
    if (missing.length) { setProblems(missing.map((r) => ({ n: r.n, message: `Row ${r.n}: add the creator handle.` }))); return }
    setBusy(true)
    try {
      const handles = [...new Set(ready.map((r) => r.creator))]
      const found = await gql<{ affiliatesByHandles: { id: string; handle: string }[] }>(KNOWN, { handles })
      const known = new Map(found.affiliatesByHandles.map((a) => [a.handle.toLowerCase(), a.id]))
      const unknown = handles.filter((h) => !known.has(h)).map((h) => ({ handle: h, platform: ready.find((r) => r.creator === h)!.platform }))
      if (unknown.length) { setConfirm({ handles: unknown, known, ready }); setBusy(false); return }
      await finish(known, new Set(), ready)
    } catch (e) { setBusy(false); toast(e instanceof Error ? e.message : "The bulk check could not run.") }
  }

  // Step 2: add the new creators (after the confirmation), then save every row with checkVideos.
  const finish = async (known: Map<string, string>, created: Set<string>, ready: Ready[]) => {
    setBusy(true)
    try {
      const res = await checkMany.mutateAsync({ inputs: ready.map((r) => ({
        affiliateId: known.get(r.creator) ?? null, fileName: "", durationSec: r.durationSec ?? 0, width: 0, height: 0, frames: [],
        caption: r.caption, platform: r.platform, link: r.link.trim(), tiktokLink: r.platform === "BOTH" ? (r.tiktokLink ?? "").trim() : null,
        commercialToggle: false, fileAttached: false, fromLink: r.fromLink ?? null,
        tiktokVideo: r.readFrom === "TIKTOK" && r.creator ? { state: "FOUND", handle: r.creator, authorName: null, thumbnailUrl: null } : null,
      })) })
      setResults(res.checkVideos.map((v, i) => ({ videoId: v.id, row: ready[i], isNew: created.has(ready[i].creator) })))
      toast(`Checked ${res.checkVideos.length} ${res.checkVideos.length === 1 ? "row" : "rows"}. Results are below and in the queue.`)
    } catch (e) { toast(e instanceof Error ? e.message : "The rows could not be saved.") }
    finally { setBusy(false) }
  }

  const confirmNew = async () => {
    if (!confirm) return
    try {
      const res = await addMany.mutateAsync({ inputs: confirm.handles.map((h) => ({ handle: h.handle, platform: h.platform, followers: null, agency })) })
      const known = new Map(confirm.known)
      res.addCreators.forEach((a) => known.set(a.handle.toLowerCase(), a.id))
      setConfirm(null)
      await finish(known, new Set(confirm.handles.map((h) => h.handle)), confirm.ready)
    } catch { /* the error shows in the dialog */ }
  }

  const exportResults = () => downloadCsv("bulk-check-results.csv", [
    ["row", "creator", "new_creator", "platform", "link", "score_pct", "status", "failed_checks", "video_id"],
    ...results.map((r) => { const v = byId.get(r.videoId); return [r.row.n, r.row.creator, r.isNew ? "yes" : "no", PLATFORM_LABEL[r.row.platform], [r.row.link, r.row.tiktokLink].filter(Boolean).join(" | "), v?.score ?? "", v ? statusText(v) : "", v ? failedLabels(v.checks as never).join("; ") : "", r.videoId] }),
  ])

  const editor = <div className="hcf-table-wrap vb-editor">
    <table className="hcf-table" aria-label="Bulk rows">
      <thead><tr><th scope="col">#</th><th scope="col">Creator</th><th scope="col">Platform</th><th scope="col">Link</th><th scope="col">Caption</th><th scope="col" className="is-end">Seconds</th><th scope="col" className="is-end">Score now</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
      <tbody>{rows.map((r, i) => {
        const at = filled.indexOf(r)
        const p = at >= 0 ? preview[at] : null
        return <tr key={r.key} data-bulk-row={i + 1}>
          <td className="num muted">{i + 1}</td>
          <td><Input aria-label={`Row ${i + 1} creator`} value={r.creator} onChange={(e) => set(r.key, { creator: e.target.value })} placeholder="handle" name="bulk-creator" /></td>
          <td><Select label={`Row ${i + 1} platform`} hideLabel value={r.platform} onChange={(e) => set(r.key, { platform: e.target.value as Platform })}>
            <option value="SHOPEE">Shopee</option><option value="TIKTOK">TikTok</option><option value="BOTH">Both</option></Select></td>
          <td><Input aria-label={`Row ${i + 1} link`} value={r.platform === "BOTH" ? [r.link, r.tiktokLink ?? ""].filter(Boolean).join(" | ") : r.link} placeholder={r.platform === "BOTH" ? "Shopee link | TikTok link" : "https://..."} inputMode="url"
            onChange={(e) => { const v = e.target.value; if (r.platform !== "BOTH") set(r.key, { link: v }); else { const [a, b] = v.split("|"); set(r.key, { link: (a ?? "").trim(), tiktokLink: b === undefined ? null : b.trim() }) } }} /></td>
          <td><Input aria-label={`Row ${i + 1} caption`} value={r.caption} onChange={(e) => set(r.key, { caption: e.target.value })} placeholder="Caption as posted" /></td>
          <td className="is-end"><Input aria-label={`Row ${i + 1} seconds`} className="vb-sec" value={r.durationSec ?? ""} inputMode="decimal" placeholder="opt."
            onChange={(e) => { const n = Number(e.target.value.replace(",", ".")); set(r.key, { durationSec: e.target.value.trim() && Number.isFinite(n) ? n : null }) }} /></td>
          <td className="is-end num">{p ? `${p.score}%` : ""}</td>
          <td className="is-end"><Button size="sm" variant="ghost" icon={X} aria-label={`Remove row ${i + 1}`} onClick={() => setRows((list) => (list.length > 1 ? list.filter((x) => x.key !== r.key) : [blank(platform)]))} /></td>
        </tr>
      })}</tbody>
    </table>
  </div>

  const columns: Column<Result>[] = [
    { key: "n", label: "Row", hide: "phone", cell: (r) => <span className="num muted">{r.row.n}</span> },
    { key: "who", label: "Creator", className: "max-w-[200px] max-md:max-w-[150px]", cell: (r) => <span className="inline-flex items-center gap-2 min-w-0"><Truncate className="font-medium" text={`@${r.row.creator}`} />{r.isNew && <Pill tone="proposed">New</Pill>}</span> },
    { key: "platform", label: "Platform", hide: "phone", cell: (r) => <Pill>{r.row.platform === "BOTH" ? "Both" : PLATFORM_LABEL[r.row.platform]}</Pill> },
    { key: "score", label: "Score", end: true, cell: (r) => <span className="num font-medium">{byId.get(r.videoId)?.score ?? ""}{byId.get(r.videoId) ? "%" : ""}</span> },
    { key: "status", label: "Status", cell: (r) => { const v = byId.get(r.videoId); return v ? <span className="inline-flex flex-wrap gap-1"><VideoStatusPill status={v.status} />{v.checks.some((c) => c.state === "WAITING") && v.status !== "NOT_USED" && <span className="max-md:hidden"><Pill>Waiting for the file</Pill></span>}</span> : null } },
    { key: "failed", label: "Failed checks", hide: "phone", className: "max-w-[280px]", cell: (r) => { const v = byId.get(r.videoId); const f = v ? failedLabels(v.checks as never) : []; return <Truncate className="sec text-[13px]" text={f.length ? f.join(", ") : "None"} /> } },
    { key: "hint", label: <span className="sr-only">Open</span>, hide: "phone", end: true, cell: () => <RowHint>Open</RowHint> },
  ]

  return <div className="grid gap-4 grid-cols-[minmax(0,1fr)]" data-tour="videos-bulk">
    <Panel title="Bulk check" icon={ListCheck} hint={`Up to ${BULK_MAX_ROWS} rows. Columns: creator, platform, link, caption, duration_sec (optional).`}
      action={<Button size="sm" icon={Download} onClick={() => downloadCsv("bulk-check-template.csv", TEMPLATE_ROWS)}>Template</Button>}>
      <div className="grid gap-3 grid-cols-[minmax(0,1fr)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs label="Rows from" value={source} onChange={setSource} options={[{ value: "ROWS", label: "Row editor" }, { value: "PASTE", label: "Paste rows" }, { value: "UPLOAD", label: "Upload CSV" }]} />
          <Button size="sm" variant="ghost" icon={FileText} onClick={loadExample} data-bulk-example>Load example rows</Button>
        </div>
        {source === "PASTE" && <div className="grid gap-2">
          <textarea className="vb-paste" value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Paste rows" name="bulk-paste"
            placeholder={"creator, platform, link, caption, duration_sec\nyour.creator, shopee, https://id.shp.ee/..., Caption #himalayaid, 45"} />
          <div><Button variant="primary" onClick={() => load(paste, "pasted rows")} disabled={!paste.trim()}>Read rows</Button></div>
          <small className="muted text-xs">Copy rows from a spreadsheet: tabs, commas or semicolons all work. A first row with the column names is optional.</small>
        </div>}
        {source === "UPLOAD" && <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" icon={Upload} onClick={() => file.current?.click()}>Choose a CSV file</Button>
          <input ref={file} type="file" accept=".csv,text/csv,text/plain" className="vf-file-input" aria-label="CSV file" data-testid="bulk-csv"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) load(await f.text(), "file"); e.target.value = "" }} />
          <small className="muted text-xs">Use the template. The file is read in this browser.</small>
        </div>}
        {source === "ROWS" && <>
          {editor}
          <div><Button size="sm" icon={Plus} onClick={() => setRows((list) => [...list, blank(platform)])}>Add a row</Button></div>
        </>}
        {problems.length > 0 && <Notice tone="warning"><span data-bulk-problems={problems.length}>{problems.slice(0, 4).map((p) => p.message).join(" ")}{problems.length > 4 ? ` And ${problems.length - 4} more.` : ""}</span></Notice>}
        <div className="vf-foot">
          <span className="muted text-xs" data-bulk-note>{readingLinks ? `Reading links: ${readingLinks.done} of ${readingLinks.total}.` : filled.length ? `${filled.length} ${filled.length === 1 ? "row" : "rows"} ready. Rows without a caption or seconds are read from their TikTok or Shopee link first. Checks the link cannot answer wait for the file.` : "Add rows, paste them, or upload a CSV."}</span>
          <Button variant="primary" icon={CircleCheck} disabled={!filled.length || busy} onClick={start} data-bulk-run>Check {filled.length || ""} {filled.length === 1 ? "row" : "rows"}</Button>
        </div>
      </div>
    </Panel>

    {results.length > 0 && <Panel title="Bulk results" icon={ListCheck} count={results.length} pad={false} tour="videos-bulk-results"
      hint="Open a row to review it or attach the file."
      action={<Button size="sm" icon={Download} onClick={exportResults} data-bulk-export>Export CSV</Button>}>
      <div className="px-4 py-3 border-b border-line flex flex-wrap gap-2" aria-label="Result counts">
        {(["PASSED", "NEEDS_REVIEW", "NOT_USED"] as VideoStatus[]).map((s) => <Pill key={s}>{VIDEO_STATUS_LABEL[s]} {results.filter((r) => byId.get(r.videoId)?.status === s).length}</Pill>)}
        <Pill tone="proposed">New creators {new Set(results.filter((r) => r.isNew).map((r) => r.row.creator)).size}</Pill>
      </div>
      <Table label="Bulk results" columns={columns} rows={results} rowKey={(r) => r.videoId} onRowClick={(r) => onOpen(r.videoId)}
        empty={<EmptyState title="No results" />} />
    </Panel>}

    <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={confirm ? `Add ${confirm.handles.length} new ${confirm.handles.length === 1 ? "creator" : "creators"}?` : "Add new creators"}
      footer={<><Button onClick={() => setConfirm(null)}>Cancel</Button><Button variant="primary" onClick={confirmNew} disabled={addMany.isPending || busy} data-bulk-confirm>Add and check</Button></>}>
      {confirm && <div className="grid gap-3">
        <p className="sec">These handles are not in the affiliate database. They are added as Waiting, with the source "Added from content check". The Himalaya team approves them in the monthly list.</p>
        <ul className="vb-new-list">{confirm.handles.map((h) => <li key={h.handle}><span className="hcf-trunc font-medium">@{h.handle}</span><small className="muted">{PLATFORM_LABEL[h.platform]}</small></li>)}</ul>
        <Select label="Agency for these creators" value={agency} onChange={(e) => setAgency(e.target.value)}>
          {AGENCY_CHOICES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </Select>
        <small className="muted text-xs">Followers are not known yet, so they start as Nano. Change the tier after the check.</small>
        {addMany.error && <Notice tone="danger">{addMany.error.message}</Notice>}
      </div>}
    </Dialog>
  </div>
}

const statusText = (v: Live) => (v.checks.some((c) => c.state === "WAITING") && v.status !== "NOT_USED" ? "Waiting for the file" : VIDEO_STATUS_LABEL[v.status])
