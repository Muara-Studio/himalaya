// #/samples: sample requests. Status pipeline (Requested, Approved, Shipped, Delivered, plus Rejected), two routes
// (Seller Center for Nano, compiled by Desha 17; manual shipment for Micro and up, with address and tracking number),
// eligibility checks per row, bulk approve, and units this month against the plan.
import { useMemo, useState, type ReactNode } from "react"
import { ArrowRight, Check, CircleCheck, CircleX, Download, Package, Store, Truck, X } from "@/components/icons"
import {
  Button, DetailList, Dialog, Drawer, EmptyState, ErrorState, Field, Grid, Input, Loading, Notice, PageHead, Panel, Person, Pill,
  Progress, RowHint, Stat, Stats, Table, Tabs, Truncate, toast, type Column, type Tone,
} from "@/components/ui"
import { RecordActivity } from "@/features/activity"
import { completeStep } from "@/features/guide"
import { useRole } from "@/app/role"
import { useGql, useGqlMutation } from "@/gql/client"
import { SAMPLE_FIELDS } from "@/gql/fragments"
import type { SampleRequest, SampleStatus } from "@/gql/types"
import { downloadCsv } from "@/lib/csv"
import { date, num, pct, SAMPLE_STATUS_LABEL, TIER_LABEL } from "@/lib/format"
import { CURRENT_MONTH } from "@/store/seed"

const QUERY = /* GraphQL */ `query Samples { sampleRequests { ...SampleFields } } ${SAMPLE_FIELDS}`
const UPDATE = /* GraphQL */ `mutation UpdateSample($id: ID!, $status: SampleStatus!, $address: String, $tracking: String) {
  updateSample(id: $id, status: $status, address: $address, tracking: $tracking) { id status }
}`

/** Contract: about 3 SKUs per affiliate; plan of about 5,000 sample units a month. */
const MONTHLY_PLAN = 5000
const STAGES: SampleStatus[] = ["REQUESTED", "APPROVED", "SHIPPED", "DELIVERED"]
const TONE: Record<SampleStatus, Tone> = { REQUESTED: "warning", APPROVED: "brand", SHIPPED: "info", DELIVERED: "success", REJECTED: "danger" }
const ROUTE_LABEL = { SELLER_CENTER: "Seller Center", MANUAL: "Manual shipment" } as const

type Filter = SampleStatus | "ALL"
type RouteFilter = "ALL" | "SELLER_CENTER" | "MANUAL"
type Row = SampleRequest & { first: boolean; eligible: boolean }

export function SamplesPage() {
  const role = useRole()
  const { data, error, isLoading } = useGql<{ sampleRequests: SampleRequest[] }>(QUERY)
  const update = useGqlMutation(UPDATE)
  const [stage, setStage] = useState<Filter>("REQUESTED")
  const [route, setRoute] = useState<RouteFilter>("ALL")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)
  const [shipping, setShipping] = useState<Row | null>(null)
  const [busy, setBusy] = useState(false)
  const isTeam = role === "TEAM"

  const rows: Row[] = useMemo(() => {
    const list = data?.sampleRequests ?? []
    return list.map((s) => {
      // First request: no earlier request from the same creator that was not rejected.
      const first = !list.some((o) => o.id !== s.id && o.affiliateId === s.affiliateId && o.status !== "REJECTED" && o.createdAt < s.createdAt)
      return { ...s, first, eligible: first && !!s.affiliate?.affiliateCenter }
    })
  }, [data])

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />

  const count = (st: SampleStatus, r: RouteFilter = "ALL") => rows.filter((s) => s.status === st && (r === "ALL" || s.route === r)).length
  const shown = rows.filter((s) => (stage === "ALL" || s.status === stage) && (route === "ALL" || s.route === route))
  const thisMonth = rows.filter((s) => s.createdAt.slice(0, 7) === CURRENT_MONTH && s.status !== "REJECTED")
  const units = thisMonth.reduce((n, s) => n + s.skus.length, 0)
  const avgSkus = thisMonth.length ? units / thisMonth.length : 0
  const sentUnits = rows.filter((s) => s.status === "SHIPPED" || s.status === "DELIVERED").reduce((n, s) => n + s.skus.length, 0)
  const eligibleWaiting = rows.filter((s) => s.status === "REQUESTED" && s.eligible)
  const selectedWaiting = [...selected].filter((id) => rows.find((s) => s.id === id)?.status === "REQUESTED")
  const scBatch = rows.filter((s) => s.route === "SELLER_CENTER" && s.status === "APPROVED")
  const current = rows.find((s) => s.id === open) ?? null

  const set = async (s: Row, status: SampleStatus, extra: { address?: string; tracking?: string } = {}) => {
    await update.mutateAsync({ id: s.id, status, ...extra })
    if (status === "APPROVED") completeStep("team.approve-sample")
    toast(`@${s.affiliate?.handle ?? "creator"}: ${SAMPLE_STATUS_LABEL[status].toLowerCase()}`)
  }
  const approveMany = async (ids: string[]) => {
    setBusy(true)
    try {
      for (const id of ids) await update.mutateAsync({ id, status: "APPROVED" })
      completeStep("team.approve-sample")
      setSelected(new Set())
      toast(`Approved ${num(ids.length)} sample ${ids.length === 1 ? "request" : "requests"}`)
    } finally { setBusy(false) }
  }
  const markShipped = (s: Row) => (s.route === "MANUAL" ? setShipping(s) : set(s, "SHIPPED"))
  const onSelect = (keys: string[], on: boolean) => setSelected((prev) => {
    const next = new Set(prev)
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)))
    return next
  })
  const exportBatch = () => {
    downloadCsv(`seller-center-batch-${CURRENT_MONTH}`, [
      ["request_id", "handle", "name", "tier", "sku_1", "sku_2", "sku_3", "affiliate_center", "requested"],
      ...scBatch.map((s) => [s.id, s.affiliate?.handle ?? "", s.affiliate?.name ?? "", s.affiliate ? TIER_LABEL[s.affiliate.tier] : "",
        s.products[0]?.name ?? "", s.products[1]?.name ?? "", s.products[2]?.name ?? "", s.affiliate?.affiliateCenter ? "yes" : "no", s.createdAt.slice(0, 10)]),
    ])
    toast(`Downloaded the Seller Center batch: ${num(scBatch.length)} ${scBatch.length === 1 ? "request" : "requests"}`)
  }

  const actions = (s: Row, full = false): ReactNode => {
    if (!isTeam) return null
    const sm = full ? undefined : "sm" as const
    if (s.status === "REQUESTED") return <>
      <Button size={sm} variant="ghost" className={full ? undefined : "max-md:hidden"} onClick={() => set(s, "REJECTED")} disabled={update.isPending}>Reject</Button>
      <Button size={sm} variant="primary" icon={Check} onClick={() => set(s, "APPROVED")} disabled={update.isPending}>Approve</Button>
    </>
    if (s.status === "APPROVED") return <Button size={sm} icon={Truck} onClick={() => markShipped(s)} disabled={update.isPending}>Mark shipped</Button>
    if (s.status === "SHIPPED") return <Button size={sm} icon={CircleCheck} onClick={() => set(s, "DELIVERED")} disabled={update.isPending}>Mark delivered</Button>
    return null
  }

  const columns: Column<Row>[] = [
    { key: "who", label: "Creator", cell: (s) => <div className="min-w-[120px] max-w-[220px]"><Person name={s.affiliate?.name ?? "Unknown creator"} sub={s.affiliate ? `@${s.affiliate.handle}` : undefined} /></div> },
    { key: "tier", label: "Tier", hide: "phone", cell: (s) => s.affiliate ? <Pill tone="brand">{TIER_LABEL[s.affiliate.tier]}</Pill> : null },
    { key: "skus", label: `Products`, hide: "phone", cell: (s) => <div className="max-w-[220px] min-w-[120px]"><Truncate text={s.products.map((p) => p.short).join(", ")} /><small className="muted text-xs num">{s.skus.length} {s.skus.length === 1 ? "SKU" : "SKUs"}</small></div> },
    { key: "route", label: "Route", hide: "tablet", cell: (s) => <span className="whitespace-nowrap">{ROUTE_LABEL[s.route]}</span> },
    { key: "checks", label: "Checks", cell: (s) => <Eligibility s={s} /> },
    { key: "status", label: "Status", hide: stage === "ALL" ? undefined : "phone", cell: (s) => <div className="grid gap-0.5"><Pill tone={TONE[s.status]}>{SAMPLE_STATUS_LABEL[s.status]}</Pill>{s.tracking && <small className="muted text-xs hcf-trunc max-w-[140px]" title={s.tracking}>{s.tracking}</small>}</div> },
    { key: "do", label: "", end: true, cell: (s) => <div className="flex justify-end items-center gap-2 whitespace-nowrap">{actions(s) ?? <RowHint />}</div> },
  ]

  return <>
    <PageHead title="Samples" subtitle="Creators ask for about 3 SKUs to try. Nano requests go through Shopee Seller Center. Micro, Macro and Mega are shipped by hand." />

    <div className="hcf-stack">
      <Panel pad={false}>
        <Stats cols={4}>
          <Stat label="Waiting for approval" icon={Package} value={num(count("REQUESTED"))} note={`${num(eligibleWaiting.length)} pass both checks`} />
          <Stat label="To ship" icon={Truck} value={num(count("APPROVED"))} note={`${num(count("APPROVED", "SELLER_CENTER"))} Seller Center, ${num(count("APPROVED", "MANUAL"))} manual`} />
          <Stat label="Units sent" icon={CircleCheck} value={num(sentUnits)} note={`${num(count("SHIPPED"))} on the way, ${num(count("DELIVERED"))} delivered`} />
          <Stat label="Units this month" value={num(units)} of={`about ${num(MONTHLY_PLAN)}`} note={`${pct(units, MONTHLY_PLAN)}% of the monthly plan. ${avgSkus ? avgSkus.toFixed(1) : "0"} SKUs per request. Sample records only.`}>
            <Progress value={units} max={MONTHLY_PLAN} thin label="Units against the monthly plan" />
          </Stat>
        </Stats>
      </Panel>

      <Grid cols={2}>
        <RouteCard icon={Store} title="Seller Center, Nano" pills={[`${num(count("REQUESTED", "SELLER_CENTER"))} requested`, `${num(scBatch.length)} in the batch`]}
          text="Desha 17 compiles the approved Nano requests into one Seller Center batch. Shopee sends the samples."
          action={<Button size="sm" icon={Download} onClick={exportBatch} disabled={!scBatch.length}>Download batch for Desha 17</Button>} />
        <RouteCard icon={Truck} title="Manual shipment, Micro, Macro and Mega" pills={[`${num(count("REQUESTED", "MANUAL"))} requested`, `${num(count("APPROVED", "MANUAL"))} to ship`]}
          text="Himalaya ships these by courier. Add the address and the tracking number when you mark a request shipped."
          action={<Button size="sm" variant="ghost" onClick={() => { setRoute("MANUAL"); setStage("APPROVED") }}>Show requests to ship<ArrowRight size={14} /></Button>} />
      </Grid>

      <Panel title="Requests" icon={Package} pad={false} tour="samples-pipeline" count={num(shown.length)} hint="Checks: Affiliate Center access, first request">
        <div className="p-3 border-b border-line grid gap-3">
          <Pipeline value={stage} onChange={(v) => { setStage(v); setSelected(new Set()) }} counts={Object.fromEntries([...STAGES, "REJECTED" as const].map((s) => [s, count(s, route)])) as Record<SampleStatus, number>} total={rows.filter((s) => route === "ALL" || s.route === route).length} />
          <div className="overflow-x-auto">
            <Tabs label="Route" value={route} onChange={(v) => { setRoute(v); setSelected(new Set()) }} options={[
              { value: "ALL", label: "Both routes" },
              { value: "SELLER_CENTER", label: "Seller Center", icon: Store },
              { value: "MANUAL", label: "Manual shipment", icon: Truck },
            ]} />
          </div>
        </div>
        <Table label="Sample requests" columns={columns} rows={shown} rowKey={(s) => s.id} onRowClick={(s) => setOpen(s.id)}
          selected={isTeam && stage === "REQUESTED" ? selected : undefined} onSelect={isTeam && stage === "REQUESTED" ? onSelect : undefined}
          empty={<EmptyState icon={Package} title={stage === "REQUESTED" ? "No requests wait for approval" : "No requests here"} text="Choose another stage or route above." />} />
      </Panel>
      {!isTeam && <Notice>You are viewing as {role === "DESHA" ? "Desha 17" : "a creator"}. Switch to Himalaya team in the top bar to approve and ship samples.</Notice>}
    </div>

    {isTeam && stage === "REQUESTED" && (eligibleWaiting.length > 0 || selected.size > 0) && <div className="hcf-bulk" role="region" aria-label="Bulk approve">
      {selected.size > 0 ? <>
        <span><b className="num">{num(selected.size)}</b> selected</span>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={X} onClick={() => setSelected(new Set())}>Clear</Button>
          <Button size="sm" variant="primary" icon={Check} onClick={() => approveMany(selectedWaiting)} disabled={!selectedWaiting.length || busy}>Approve {num(selectedWaiting.length)}</Button>
        </div>
      </> : <>
        <span>{num(eligibleWaiting.length)} {eligibleWaiting.length === 1 ? "request passes" : "requests pass"} both checks</span>
        <Button size="sm" variant="primary" icon={Check} onClick={() => approveMany(eligibleWaiting.map((s) => s.id))} disabled={busy}>Approve {num(eligibleWaiting.length)} that pass</Button>
      </>}
    </div>}

    <Drawer open={!!current} onClose={() => setOpen(null)} title={current ? `@${current.affiliate?.handle ?? "creator"}` : ""}
      subtitle={current ? `${ROUTE_LABEL[current.route]}, requested ${date(current.createdAt)}` : undefined}
      footer={current && actions(current, true) ? <>{actions(current, true)}</> : undefined}>
      {current && <>
        <DetailList items={[
          ["Status", <Pill tone={TONE[current.status]}>{SAMPLE_STATUS_LABEL[current.status]}</Pill>],
          ["Creator", `${current.affiliate?.name ?? ""}${current.affiliate ? `, ${TIER_LABEL[current.affiliate.tier]}` : ""}`],
          ["Products", <ul className="grid gap-0.5">{current.products.map((p) => <li key={p.id}>{p.name}</li>)}</ul>],
          ["Route", current.route === "SELLER_CENTER" ? "Shopee Seller Center. Desha 17 adds it to the monthly batch." : "Manual shipment by Himalaya"],
          ["Checks", <Eligibility s={current} long />],
          ...(current.route === "MANUAL" ? [["Address", current.address ?? ""], ["Tracking number", current.tracking ?? ""]] as [ReactNode, ReactNode][] : []),
          ["Last change", date(current.updatedAt)],
        ]} />
        <div><h3 className="hcf-section-title">Activity</h3><div className="rounded-[12px] border border-line"><RecordActivity targetId={current.id} /></div></div>
      </>}
    </Drawer>

    <ShipDialog s={shipping} onClose={() => setShipping(null)} onShip={async (address, tracking) => {
      await set(shipping!, "SHIPPED", { address, tracking })
      setShipping(null)
    }} error={update.error?.message} />
  </>
}

function Eligibility({ s, long }: { s: Row; long?: boolean }) {
  const items = [
    { ok: !!s.affiliate?.affiliateCenter, yes: "Affiliate Center access", no: "No Affiliate Center access" },
    { ok: s.first, yes: "First request", no: "Not the first request" },
  ]
  if (long) return <ul className="grid gap-1">{items.map((i) => <li key={i.yes} className="flex items-center gap-2">
    {i.ok ? <CircleCheck size={16} className="text-success" /> : <CircleX size={16} className="text-danger" />}{i.ok ? i.yes : i.no}
  </li>)}</ul>
  return <span className="hcf-check-icons" role="list" aria-label="Eligibility checks">
    {items.map((i) => <span key={i.yes} role="listitem" className={i.ok ? "is-pass" : "is-fail"} title={i.ok ? i.yes : i.no} aria-label={i.ok ? i.yes : i.no}>
      {i.ok ? <CircleCheck size={15} /> : <CircleX size={15} />}
    </span>)}
  </span>
}

function RouteCard({ icon: Icon, title, text, pills, action }: { icon: typeof Store; title: string; text: string; pills: string[]; action: ReactNode }) {
  return <div className="hcf-card flex flex-col gap-3">
    <div className="flex items-center gap-2 min-w-0"><Icon size={18} className="text-brand flex-none" /><Truncate as="strong" className="font-semibold" text={title} /></div>
    <p className="sec text-[13px]">{text}</p>
    <div className="flex flex-wrap items-center gap-2 mt-auto">
      {pills.map((p) => <Pill key={p}>{p}</Pill>)}
      <span className="ml-auto">{action}</span>
    </div>
  </div>
}

/** Requested, Approved, Shipped, Delivered as one strip of filter buttons, plus Rejected and All. */
function Pipeline({ value, onChange, counts, total }: { value: Filter; onChange: (v: Filter) => void; counts: Record<SampleStatus, number>; total: number }) {
  const btn = (v: Filter, label: string, n: number) => <button type="button" aria-pressed={value === v} onClick={() => onChange(v)}
    className={"flex flex-col items-start gap-0.5 min-w-[96px] flex-1 rounded-[10px] border px-3 py-2 text-left transition-colors " +
      (value === v ? "border-[var(--action-primary)] bg-mint" : "border-line bg-surface hover:bg-subtle")}>
    <span className="text-[12px] sec font-medium whitespace-nowrap">{label}</span>
    <span className="num text-[20px] leading-7 font-semibold">{num(n)}</span>
  </button>
  return <div className="flex items-stretch gap-2 overflow-x-auto pb-1" role="group" aria-label="Pipeline stage">
    {STAGES.map((s, i) => <div key={s} className="contents">
      {i > 0 && <span className="self-center flex-none muted" aria-hidden><ArrowRight size={14} /></span>}
      {btn(s, SAMPLE_STATUS_LABEL[s], counts[s])}
    </div>)}
    <span className="self-stretch w-px bg-[var(--border-default)] flex-none mx-1" aria-hidden />
    {btn("REJECTED", "Rejected", counts.REJECTED)}
    {btn("ALL", "All", total)}
  </div>
}

function ShipDialog({ s, onClose, onShip, error }: { s: Row | null; onClose: () => void; onShip: (address: string, tracking: string) => Promise<void>; error?: string }) {
  const [address, setAddress] = useState("")
  const [tracking, setTracking] = useState("")
  const [tried, setTried] = useState(false)
  const [key, setKey] = useState<string | null>(null)
  if (s && key !== s.id) { setKey(s.id); setAddress(s.address ?? ""); setTracking(s.tracking ?? ""); setTried(false) }
  const ok = address.trim().length >= 10 && tracking.trim().length >= 6
  return <Dialog open={!!s} onClose={onClose} title="Mark as shipped"
    footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={Truck} onClick={() => { setTried(true); if (ok) onShip(address, tracking) }}>Mark shipped</Button></>}>
    <p className="sec">Manual shipment to @{s?.affiliate?.handle}: {s?.products.map((p) => p.short).join(", ")}.</p>
    <Field label="Delivery address" hint={tried && address.trim().length < 10 ? "Add the full address: street, city and postcode." : "Street, city and postcode."}>
      <textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Jl. Melati No. 12, Kebayoran Baru, Jakarta Selatan 12160" />
    </Field>
    <Field label="Tracking number" hint={tried && tracking.trim().length < 6 ? "Add the courier tracking number." : "From the courier receipt."}>
      <Input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="JNE 0123 4567 8901" />
    </Field>
    {error && tried && <Notice tone="danger">{error}</Notice>}
  </Dialog>
}
