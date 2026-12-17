// #/database: one record per creator across agencies. Filters, search, detail drawer (?open=<id>), CSV export.
import { useEffect, useState } from "react"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { Download, Filter, Search } from "@/components/icons"
import { Button, EmptyState, ErrorState, Loading, PageHead, Pager, Panel, Person, Pill, RowHint, SearchInput, Select, Table, toast, type Column } from "@/components/ui"
import { AffiliateDrawer, RejectDialog, StatusPill } from "@/features/affiliate"
import { gql, useGql } from "@/gql/client"
import { AFFILIATE_FIELDS } from "@/gql/fragments"
import type { Affiliate } from "@/gql/types"
import { CONTENT_CHECK_SOURCE } from "@/store/seed"
import { downloadCsv } from "@/lib/csv"
import { date, followers, monthLabel, num, PLATFORM_LABEL, rupiah, STATUS_LABEL, TIER_LABEL, TIERS } from "@/lib/format"

const QUERY = /* GraphQL */ `
  query Database($filter: AffiliateFilter, $search: String, $page: Int, $pageSize: Int) {
    affiliates(filter: $filter, search: $search, page: $page, pageSize: $pageSize) { total page pages items { ...AffiliateFields } }
    months
    stats { activeCount sampleRecords byAgency { key count } }
  }
  ${AFFILIATE_FIELDS}
`

type Filters = { tier: string; platform: string; agency: string; status: string; month: string; source: string }
const EMPTY: Filters = { tier: "", platform: "", agency: "", status: "", month: "", source: "" }

export function DatabasePage() {
  const search = useSearch({ strict: false }) as Record<string, string | undefined>
  const navigate = useNavigate()
  const [filters, setFilters] = useState<Filters>({ ...EMPTY, ...pick(search) })
  const [q, setQ] = useState(search.q ?? "")
  const [debounced, setDebounced] = useState(q)
  const [page, setPage] = useState(1)
  const [rejecting, setRejecting] = useState<string[]>([])
  const open = search.open ?? null

  useEffect(() => { const t = window.setTimeout(() => setDebounced(q), 200); return () => window.clearTimeout(t) }, [q])
  useEffect(() => setPage(1), [filters, debounced])

  const filter = Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Partial<Filters>
  const vars = { filter, search: debounced || undefined, page, pageSize: 25 }
  const { data, error, isLoading } = useGql<{ affiliates: { total: number; page: number; pages: number; items: Affiliate[] }; months: string[]; stats: { activeCount: number; sampleRecords: number; byAgency: { key: string; count: number }[] } }>(QUERY, vars, { placeholderData: (prev) => prev })

  const setOpen = (id: string | null) => navigate({ to: "/database", search: (prev: Record<string, string>) => ({ ...prev, open: id ?? undefined }), replace: true } as never)
  const set = (key: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) => setFilters((f) => ({ ...f, [key]: e.target.value }))
  const filtered = Object.values(filters).some(Boolean) || !!debounced

  const exportCsv = async () => {
    const all = await gql<{ affiliates: { items: Affiliate[] } }>(QUERY, { ...vars, page: 1, pageSize: 1000 })
    const rows = all.affiliates.items
    downloadCsv(`himalaya-affiliates-sample-${new Date().toLocaleDateString("en-CA")}`, [
      ["Handle", "Name", "City", "Platform", "Tier", "Followers", "Agency", "Status", "Listed in", "Followers verified", "Duplicate", "Affiliate Center", "Commission %", "GMV 30 days (Rp)", "Orders 30 days", "Last sale", "Samples received", "Source"],
      ...rows.map((a) => [a.handle, a.name, a.city, PLATFORM_LABEL[a.platform], TIER_LABEL[a.tier], a.followers, a.agency, STATUS_LABEL[a.status], a.submittedMonth, a.followersVerified ? "Yes" : "No", a.duplicateOf ? "Yes" : "No", a.affiliateCenter ? "Yes" : "No", a.commissionRate, a.gmv, a.orders, a.lastSaleDate ?? "", a.samplesSent, a.source ?? ""]),
    ])
    toast(`Exported ${num(rows.length)} records to CSV`)
  }

  const columns: Column<Affiliate>[] = [
    { key: "who", label: "Creator", cell: (a) => <div className="min-w-[160px] max-w-[260px]"><Person name={a.name} sub={`@${a.handle}${a.city ? " · " + a.city : ""}`} />{a.source && <Pill className="mt-1" title={a.source}>From content check</Pill>}</div> },
    { key: "platform", label: "Platform", hide: "phone", cell: (a) => <span className="whitespace-nowrap">{PLATFORM_LABEL[a.platform]}</span> },
    { key: "tier", label: "Tier", cell: (a) => <Pill tone="brand">{TIER_LABEL[a.tier]}</Pill> },
    { key: "followers", label: "Followers", end: true, hide: "phone", cell: (a) => <span className="num">{followers(a.followers)}</span> },
    { key: "agency", label: "Agency", hide: "tablet", cell: (a) => <span className="whitespace-nowrap">{a.agency}</span> },
    { key: "status", label: "Status", cell: (a) => <StatusPill status={a.status} /> },
    { key: "month", label: "Listed in", hide: "tablet", cell: (a) => <span className="whitespace-nowrap sec">{monthLabel(a.submittedMonth)}</span> },
    { key: "gmv", label: "GMV, 30 days", end: true, hide: "phone", cell: (a) => a.status === "ACTIVE" ? <span className="num" title={a.lastSaleDate ? `Last sale ${date(a.lastSaleDate)}` : undefined}>{rupiah(a.gmv)}</span> : null },
    { key: "hint", label: <span className="sr-only">Open</span>, hide: "tablet", end: true, cell: () => <RowHint /> },
  ]

  return <>
    <PageHead title="Affiliate database" subtitle="One record per creator, shared by every agency. Data from Shopee Affiliate Center and TikTok, joined with the monthly lists.">
      <Button icon={Download} onClick={exportCsv} disabled={!data}>Export CSV</Button>
    </PageHead>

    <Panel title="Records" icon={Filter} count={data ? num(data.affiliates.total) : undefined} pad={false}
      hint={data ? `Sample records. The full database has ${num(data.stats.activeCount)} active affiliates.` : undefined}>
      <div className="grid gap-3 p-4 border-b border-line" data-tour="database-filters">
        <SearchInput placeholder="Search name, handle or city" value={q} onChange={(e) => setQ(e.target.value)} label="Search the database" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <Select label="Tier" value={filters.tier} onChange={set("tier")}><option value="">All tiers</option>{TIERS.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}</Select>
          <Select label="Platform" value={filters.platform} onChange={set("platform")}><option value="">All platforms</option><option value="SHOPEE">Shopee</option><option value="TIKTOK">TikTok</option><option value="BOTH">Shopee and TikTok only</option></Select>
          <Select label="Agency" value={filters.agency} onChange={set("agency")}><option value="">All agencies</option>{data?.stats.byAgency.map((a) => <option key={a.key} value={a.key}>{a.key}</option>)}</Select>
          <Select label="Status" value={filters.status} onChange={set("status")}><option value="">All statuses</option>{(["WAITING", "APPROVED", "ACTIVE", "REJECTED"] as const).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</Select>
          <Select label="Month" value={filters.month} onChange={set("month")}><option value="">All months</option>{data?.months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</Select>
          <Select label="Source" value={filters.source} onChange={set("source")}><option value="">All sources</option><option value={CONTENT_CHECK_SOURCE}>{CONTENT_CHECK_SOURCE}</option></Select>
        </div>
        {filtered && <div><Button size="sm" variant="ghost" onClick={() => { setFilters(EMPTY); setQ("") }}>Clear filters</Button></div>}
      </div>
      {isLoading && !data ? <Loading /> : error ? <ErrorState error={error} /> : data && <Table label="Affiliate records" columns={columns} rows={data.affiliates.items} rowKey={(a) => a.id} onRowClick={(a) => setOpen(a.id)}
        empty={<EmptyState icon={Search} title="No records match" text="Change a filter or the search words.">{filtered && <Button onClick={() => { setFilters(EMPTY); setQ("") }}>Clear filters</Button>}</EmptyState>}
        footer={data.affiliates.total > 0 && <>
          <span className="num">{num((data.affiliates.page - 1) * 25 + 1)} to {num(Math.min(data.affiliates.page * 25, data.affiliates.total))} of {num(data.affiliates.total)}</span>
          <Pager page={data.affiliates.page} pages={data.affiliates.pages} onPage={setPage} />
        </>} />}
    </Panel>

    <AffiliateDrawer id={open} onClose={() => setOpen(null)} onReject={(id) => setRejecting([id])} />
    <RejectDialog ids={rejecting} onClose={() => setRejecting([])} />
  </>
}

function pick(search: Record<string, string | undefined>): Partial<Filters> {
  const out: Partial<Filters> = {}
  for (const k of ["tier", "platform", "agency", "status", "month"] as const) if (search[k]) out[k] = search[k]!.toUpperCase() === search[k] || k === "agency" || k === "month" ? search[k] : search[k]!.toUpperCase()
  return out
}
