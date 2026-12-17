// #/submissions: Desha 17's monthly list. Row checks, bulk approve/reject with a reason, and upload or paste of a new list as Desha 17.
import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { Check, Download, FileText, ListCheck, Upload, X } from "@/components/icons"
import { Button, EmptyState, ErrorState, Field, Loading, Notice, PageHead, Pager, Panel, Person, Pill, Progress, Select, Stat, Stats, Table, Tabs, toast, type Column } from "@/components/ui"
import { AffiliateDrawer, checkProblems, RejectDialog, RowChecks, StatusPill } from "@/features/affiliate"
import { completeStep } from "@/features/guide"
import { setRole, useRole } from "@/app/role"
import { gql, useGql, useGqlMutation } from "@/gql/client"
import { AFFILIATE_FIELDS } from "@/gql/fragments"
import type { Affiliate, Platform, Submission } from "@/gql/types"
import { downloadCsv, parseCsv } from "@/lib/csv"
import { followers, monthLabel, num, pct, PLATFORM_LABEL, TIER_LABEL } from "@/lib/format"
import { tierFor } from "@/store/seed"

const QUERY = /* GraphQL */ `
  query Submission($month: String!) {
    months
    submission(month: $month) { month agency total approved rejected waiting waitingPassing affiliates { ...AffiliateFields } }
  }
  ${AFFILIATE_FIELDS}
`
const DECIDE = `mutation Decide($ids: [ID!]!, $decision: Decision!, $reason: String) { decideAffiliates(ids: $ids, decision: $decision, reason: $reason) { id } }`
const SUBMIT = `mutation Submit($month: String!, $rows: [AffiliateRowInput!]!) { submitList(month: $month, rows: $rows) { month total waiting } }`

type View = "WAITING" | "FAILS" | "APPROVED" | "REJECTED" | "ALL"
const PAGE = 25

export function SubmissionsPage() {
  const role = useRole()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as Record<string, string | undefined>
  const month = search.month ?? "2026-12"
  const [view, setView] = useState<View>(role === "DESHA" ? "ALL" : "WAITING")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string[]>([])
  const [uploadOpen, setUploadOpen] = useState(role === "DESHA")
  const decide = useGqlMutation(DECIDE)
  const { data, error, isLoading } = useGql<{ months: string[]; submission: Submission }>(QUERY, { month })

  useEffect(() => { completeStep(role === "DESHA" ? "desha.track-status" : "team.review-list") }, [role])
  useEffect(() => { setPage(1); setSelected(new Set()) }, [view, month])
  useEffect(() => { setUploadOpen(role === "DESHA"); setView(role === "DESHA" ? "ALL" : "WAITING") }, [role])

  const rows = data?.submission.affiliates ?? []
  const lists = useMemo(() => ({
    WAITING: rows.filter((a) => a.status === "WAITING"),
    FAILS: rows.filter((a) => a.status === "WAITING" && !a.passesChecks),
    APPROVED: rows.filter((a) => a.status === "APPROVED" || a.status === "ACTIVE"),
    REJECTED: rows.filter((a) => a.status === "REJECTED"),
    ALL: rows,
  }), [rows])
  const shown = lists[view]
  const pages = Math.max(1, Math.ceil(shown.length / PAGE))
  const pageRows = shown.slice((page - 1) * PAGE, page * PAGE)
  const passing = lists.WAITING.filter((a) => a.passesChecks)
  const isTeam = role === "TEAM"

  const approve = async (ids: string[]) => {
    await decide.mutateAsync({ ids, decision: "APPROVE" })
    completeStep("team.decide")
    setSelected(new Set())
    toast(`Approved ${num(ids.length)} ${ids.length === 1 ? "name" : "names"}. Desha 17 can see it now.`)
  }
  const onSelect = (keys: string[], on: boolean) => setSelected((prev) => {
    const next = new Set(prev)
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)))
    return next
  })
  const setMonth = (m: string) => navigate({ to: "/submissions", search: { month: m } } as never)

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />
  const s = data.submission
  const selectedWaiting = [...selected].filter((id) => rows.find((a) => a.id === id)?.status === "WAITING")
  const selectedFailing = selectedWaiting.filter((id) => !rows.find((a) => a.id === id)?.passesChecks).length

  const columns: Column<Affiliate>[] = [
    { key: "who", label: "Creator", cell: (a) => <div className="min-w-[110px] max-w-[240px]"><Person name={a.name} sub={`@${a.handle}`} />{a.source && <Pill className="mt-1" title={a.source}>From content check</Pill>}</div> },
    { key: "tier", label: "Tier", hide: "phone", cell: (a) => <Pill tone="brand">{TIER_LABEL[a.tier]}</Pill> },
    { key: "followers", label: "Followers", end: true, hide: "phone", cell: (a) => <span className="num">{followers(a.followers)}</span> },
    { key: "platform", label: "Platform", hide: "tablet", cell: (a) => <span className="whitespace-nowrap">{PLATFORM_LABEL[a.platform]}</span> },
    { key: "checks", label: "Checks", cell: (a) => <div className="flex items-center gap-2"><RowChecks a={a} />{!a.passesChecks && <span className="text-xs text-danger whitespace-nowrap hidden xl:inline">{checkProblems(a)[0]}</span>}</div> },
    { key: "status", label: "Status", hide: view === "WAITING" || view === "FAILS" ? "phone" : undefined, cell: (a) => <div className="grid gap-0.5"><StatusPill status={a.status} />{a.status === "REJECTED" && a.decisionReason && <small className="muted text-xs max-w-[220px] hcf-trunc" title={a.decisionReason}>{a.decisionReason}</small>}</div> },
  ]

  return <>
    <PageHead title="Monthly list" subtitle={`Desha 17 proposes names every month. Himalaya approves or rejects each one. ${role === "DESHA" ? "Each decision and its reason shows here." : "Each decision is logged with the time."}`}>
      <Select label="Month" hideLabel value={month} onChange={(e) => setMonth(e.target.value)}>
        {[...new Set([...data.months, month])].sort().reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
      </Select>
      {role === "DESHA"
        ? !uploadOpen && <Button variant="primary" icon={Upload} onClick={() => setUploadOpen(true)}>Upload a list</Button>
        : <Button icon={Upload} onClick={() => { setRole("DESHA"); setUploadOpen(true); toast("Now viewing as Desha 17") }}>Upload as Desha 17</Button>}
    </PageHead>

    <div className="hcf-stack">
      {uploadOpen && role === "DESHA" && <UploadPanel onClose={() => setUploadOpen(false)} onDone={(m) => { setMonth(m); setView("ALL") }} />}

      <Panel title={`${monthLabel(s.month)} list from Desha 17`} icon={ListCheck} pad={false} tour="submissions-status"
        hint={s.total !== rows.length ? `Totals include all ${num(s.total)} names. The table shows ${num(rows.length)} sample records.` : undefined}>
        <Stats cols={4}>
          <Stat label="Names" value={num(s.total)} note="Proposed by Desha 17" />
          <Stat label="Approved" value={num(s.approved)} note={`${pct(s.approved, s.total)}% of the list`}><Progress value={s.approved} max={s.total} thin label="Approved share" /></Stat>
          <Stat label="Waiting" value={num(s.waiting)} note={s.waiting ? `${num(s.waitingPassing)} pass every check` : "All decided"} />
          <Stat label="Rejected" value={num(s.rejected)} note="With a reason for Desha 17" />
        </Stats>
      </Panel>

      <Panel title="Names" icon={ListCheck} pad={false} tour="submissions-checks" count={num(shown.length)}
        hint="Checks: followers verified, not claimed earlier by another agency, Affiliate Center access">
        <div className="p-3 border-b border-line overflow-x-auto">
          <Tabs label="Show" value={view} onChange={setView} options={[
            { value: "WAITING", label: "Waiting", count: lists.WAITING.length },
            { value: "FAILS", label: "Failed a check", count: lists.FAILS.length },
            { value: "APPROVED", label: "Approved", count: lists.APPROVED.length },
            { value: "REJECTED", label: "Rejected", count: lists.REJECTED.length },
            { value: "ALL", label: "All", count: rows.length },
          ]} />
        </div>
        <Table label="Names in the monthly list" columns={columns} rows={pageRows} rowKey={(a) => a.id} onRowClick={(a) => setOpen(a.id)}
          selected={isTeam ? selected : undefined} onSelect={isTeam && view !== "APPROVED" && view !== "REJECTED" ? onSelect : undefined}
          empty={<EmptyState icon={Check} title={view === "WAITING" ? "No names wait for a decision" : "Nothing here"} text={view === "WAITING" ? "Every name in this list has a decision." : "Choose another view above."} />}
          footer={shown.length > PAGE && <><span className="num">{num((page - 1) * PAGE + 1)} to {num(Math.min(page * PAGE, shown.length))} of {num(shown.length)}</span><Pager page={page} pages={pages} onPage={setPage} /></>} />
      </Panel>
    </div>

    {isTeam && (passing.length > 0 || selected.size > 0) && <div className="hcf-bulk" data-tour="submissions-bulk" role="region" aria-label="Bulk decision">
      {selected.size > 0 ? <>
        <span><b className="num">{num(selected.size)}</b> selected{selectedFailing > 0 && <span className="opacity-80">, {num(selectedFailing)} failed a check</span>}</span>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={X} onClick={() => setSelected(new Set())}>Clear</Button>
          <Button size="sm" variant="outline" onClick={() => setRejecting(selectedWaiting)} disabled={!selectedWaiting.length}>Reject {num(selectedWaiting.length)}</Button>
          <Button size="sm" variant="primary" icon={Check} onClick={() => approve(selectedWaiting)} disabled={!selectedWaiting.length || decide.isPending}>Approve {num(selectedWaiting.length)}</Button>
        </div>
      </> : <>
        <span>{num(passing.length)} waiting {passing.length === 1 ? "name passes" : "names pass"} every check</span>
        <div className="flex flex-wrap gap-2">
          {lists.FAILS.length > 0 && <Button size="sm" variant="outline" onClick={() => setView("FAILS")}>See {num(lists.FAILS.length)} that failed</Button>}
          <Button size="sm" variant="primary" icon={Check} onClick={() => approve(passing.map((a) => a.id))} disabled={decide.isPending}>Approve {num(passing.length)} that pass all checks</Button>
        </div>
      </>}
    </div>}

    <AffiliateDrawer id={open} onClose={() => setOpen(null)} onReject={(id) => setRejecting([id])} />
    <RejectDialog ids={rejecting} onClose={() => setRejecting([])} onDone={() => setSelected(new Set())} />
  </>
}

// ---------- upload (Desha 17) ----------
type Row = { handle: string; name?: string; platform?: Platform; followers: number; city?: string; affiliateCenter?: boolean }

const HEADER = ["handle", "name", "platform", "followers", "city", "affiliate_center"]

function parseFollowers(v: string) {
  const t = v.trim().toLowerCase().replace(/,/g, "")
  const m = t.match(/^([\d.]+)\s*([km])?$/)
  if (!m) return NaN
  return Math.round(parseFloat(m[1]) * (m[2] === "m" ? 1_000_000 : m[2] === "k" ? 1000 : 1))
}
const parsePlatform = (v = ""): Platform | undefined => /both|shopee.*tiktok|tiktok.*shopee/i.test(v) ? "BOTH" : /tik/i.test(v) ? "TIKTOK" : /shop/i.test(v) ? "SHOPEE" : undefined

export function parseRows(text: string): { rows: Row[]; errors: string[] } {
  const table = parseCsv(text)
  if (!table.length) return { rows: [], errors: [] }
  const first = table[0].map((c) => c.toLowerCase().replace(/\s+/g, "_"))
  const hasHeader = first.includes("handle")
  const idx = (name: string) => (hasHeader ? first.indexOf(name) : HEADER.indexOf(name))
  const rows: Row[] = []
  const errors: string[] = []
  table.slice(hasHeader ? 1 : 0).forEach((cells, i) => {
    const line = i + (hasHeader ? 2 : 1)
    const handle = (cells[idx("handle")] ?? "").replace(/^@/, "")
    const f = parseFollowers(cells[idx("followers")] ?? "")
    if (!handle) return errors.push(`Line ${line}: no handle.`)
    if (!Number.isFinite(f)) return errors.push(`Line ${line}: followers must be a number, like 12500 or 12.5K.`)
    const ac = (cells[idx("affiliate_center")] ?? "").trim().toLowerCase()
    rows.push({ handle, name: cells[idx("name")] || undefined, platform: parsePlatform(cells[idx("platform")]), followers: f, city: cells[idx("city")] || undefined, affiliateCenter: ac ? /^(y|yes|true|1|ya)$/.test(ac) : undefined })
  })
  return { rows, errors }
}

function UploadPanel({ onClose, onDone }: { onClose: () => void; onDone: (month: string) => void }) {
  const [mode, setMode] = useState<"paste" | "file">("paste")
  const [month, setMonth] = useState("2027-01")
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState("")
  const submit = useGqlMutation(SUBMIT)
  const parsed = useMemo(() => parseRows(text), [text])

  const example = async () => {
    // One duplicate (a real record from another agency), one with low followers, one without Affiliate Center.
    const other = await gql<{ affiliates: { items: { handle: string; name: string; followers: number }[] } }>(
      `query { affiliates(filter: { agency: "Agency B (sample)", status: ACTIVE }, pageSize: 1) { items { handle name followers } } }`)
    const dup = other.affiliates.items[0]
    setText([
      HEADER.join(","),
      "nabila.kartika,Nabila Kartika,Shopee,8400,Bandung,yes",
      "olivia.tan,Olivia Tan,Both,23500,Jakarta,yes",
      "hana.prasetyo,Hana Prasetyo,TikTok,145000,Surabaya,yes",
      `${dup.handle},${dup.name},Shopee,${dup.followers},Medan,yes`,
      "zahra.amalia,Zahra Amalia,Shopee,640,Makassar,yes",
      "keisha.ramadhani,Keisha Ramadhani,Shopee,5200,Semarang,no",
    ].join("\n"))
    setMode("paste")
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setFileName(file.name)
    setText(await file.text())
  }

  const send = async () => {
    const res = await submit.mutateAsync({ month, rows: parsed.rows })
    completeStep("desha.upload-list")
    toast(`Sent ${num(parsed.rows.length)} names for ${monthLabel(month)}. Himalaya sees them now.`)
    setText("")
    setFileName("")
    onDone((res as { submitList: { month: string } }).submitList.month)
    onClose()
  }

  return <Panel title="Upload a monthly list" icon={Upload} tour="submissions-upload" action={<Button size="sm" variant="ghost" icon={X} aria-label="Close upload" onClick={onClose} />}>
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="List month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-[200px]">
          <option value="2027-01">January 2027</option><option value="2026-12">December 2026 (add names)</option>
        </Select>
        <Tabs label="How to add names" value={mode} onChange={setMode} options={[{ value: "paste", label: "Paste rows" }, { value: "file", label: "CSV file" }]} />
        <div className="flex flex-wrap gap-2 md:ml-auto">
          <Button size="sm" variant="ghost" icon={FileText} onClick={example}>Use example rows</Button>
          <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadCsv("desha17-list-template", [HEADER, ["dewi.wulandari", "Dewi Wulandari", "Shopee", 8400, "Surabaya", "yes"]])}>CSV template</Button>
        </div>
      </div>
      {mode === "paste"
        ? <Field label="Rows" hint="One creator per line: handle, name, platform, followers, city, affiliate_center (yes or no). A header line is optional.">
            <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={"handle,name,platform,followers,city,affiliate_center\ndewi.wulandari,Dewi Wulandari,Shopee,8400,Surabaya,yes"} />
          </Field>
        : <Field label="CSV file" hint={fileName ? `${fileName}: ${num(parsed.rows.length)} rows read.` : "Columns: handle, name, platform, followers, city, affiliate_center."}>
            <input type="file" accept=".csv,text/csv,text/plain" className="hcf-input !h-auto py-2" onChange={(e) => onFile(e.target.files?.[0])} />
          </Field>}

      {parsed.rows.length > 0 && <div className="rounded-[12px] border border-line overflow-hidden">
        <Table label="Preview of the rows" rowKey={(r) => r.handle + r.followers} rows={parsed.rows.slice(0, 8)} columns={[
          { key: "h", label: "Handle", cell: (r) => <span className="hcf-trunc max-w-[180px]">@{r.handle}</span> },
          { key: "f", label: "Followers", end: true, cell: (r) => <span className="num">{followers(r.followers)}</span> },
          { key: "t", label: "Tier", cell: (r) => TIER_LABEL[tierFor(r.followers)] },
          { key: "p", label: "Platform", hide: "phone", cell: (r) => PLATFORM_LABEL[r.platform ?? "SHOPEE"] },
        ]} footer={parsed.rows.length > 8 ? <span>And {num(parsed.rows.length - 8)} more rows</span> : undefined} />
      </div>}
      {parsed.errors.length > 0 && <Notice tone="warning">{parsed.errors.slice(0, 3).join(" ")}{parsed.errors.length > 3 ? ` And ${parsed.errors.length - 3} more.` : ""} These lines are skipped.</Notice>}
      {submit.error && <Notice tone="danger">{submit.error.message}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="sec text-[13px]">The checks run when you send: followers verified (1,000 or more, valid handle), duplicates across agencies (from the claims table), and Affiliate Center access. Each name is registered as a claim for Desha 17, timed at upload.</p>
        <Button variant="primary" icon={Upload} onClick={send} disabled={!parsed.rows.length || submit.isPending}>Send {parsed.rows.length ? num(parsed.rows.length) + " " : ""}names to Himalaya</Button>
      </div>
    </div>
  </Panel>
}
