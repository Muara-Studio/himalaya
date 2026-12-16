// #/claims: Creator claims. Replaces the shared Google Sheet between the brand, Desha 17 and other agencies (16 Dec 2026).
// First agency to register a username and add the creator to its Targeted Campaign owns the commission. Conflicts go to the
// Himalaya team (keep the first, transfer, release). 14-day lock: no video and no sale means Expired.
import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { Download, External, Hourglass, Plus, UserCheck } from "@/components/icons"
import { Button, EmptyState, ErrorState, Loading, PageHead, Pager, Panel, Person, SearchInput, Select, Stat, Stats, Table, Tabs, Truncate, toast, type Column } from "@/components/ui"
import { CampaignPill, canSeeEvidence, ClaimDialog, ClaimDrawer, ClaimStatusCell, EvidenceDrawer, EvidenceThumbs, LOCK_LINE, Rule, RULE_LINE, CLAIM_STATUS_LABEL } from "@/features/claims"
import { completeStep } from "@/features/guide"
import { useAgency, useRole } from "@/app/role"
import { useGql } from "@/gql/client"
import { CLAIM_FIELDS } from "@/gql/fragments"
import type { Claim, ClaimStatus, Evidence } from "@/gql/types"
import { lockState } from "@/lib/claims"
import { downloadCsv } from "@/lib/csv"
import { dateTime, num } from "@/lib/format"
import { AGENCIES } from "@/store/seed"

const QUERY = /* GraphQL */ `query Claims { claims { ...ClaimFields } } ${CLAIM_FIELDS}`
type View = "ALL" | ClaimStatus
const PAGE = 25

export function ClaimsPage() {
  const role = useRole()
  const agency = useAgency()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as Record<string, string | undefined>
  const view = (search.status?.toUpperCase() as View) || "ALL"
  // ?agency=mine is the agency's own claims, ?agency=all every agency. An agency sees its own by default, the team sees all.
  const agencyFilter = search.agency === "all" ? "" : search.agency === "mine" ? (role === "DESHA" ? agency.name : "") : search.agency ?? (role === "DESHA" ? agency.name : "")
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<string | null>(search.open ?? null)
  const [registering, setRegistering] = useState(false)
  const [evidence, setEvidence] = useState<(Evidence & { handle?: string }) | null>(null)
  const { data, error, isLoading } = useGql<{ claims: Claim[] }>(QUERY)

  useEffect(() => { if (role === "DESHA") completeStep("desha.check-claims") }, [role])
  useEffect(() => { setPage(1) }, [view, agencyFilter, q])

  const all = data?.claims ?? []
  const scoped = useMemo(() => all.filter((c) => (!agencyFilter || c.agency === agencyFilter || (c.status === "CONFLICT" && all.find((f) => f.id === c.conflictWith)?.agency === agencyFilter))
    && (!q.trim() || c.handle.includes(q.trim().replace(/^@/, "").toLowerCase()))), [all, agencyFilter, q])
  const shown = view === "ALL" ? scoped : scoped.filter((c) => c.status === view)
  const pages = Math.max(1, Math.ceil(shown.length / PAGE))
  const count = (s: ClaimStatus) => scoped.filter((c) => c.status === s).length
  const running = scoped.filter((c) => c.status === "CLAIMED" && lockState(c, Date.now()).state === "RUNNING").length

  const setParam = (patch: Record<string, string | undefined>) => navigate({ to: "/claims", search: { ...search, ...patch, open: undefined } } as never)

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />

  const exportCsv = () => {
    downloadCsv("himalaya-creator-claims", [
      ["shopee_username", "profile_link", "agency", "claimed_at", "targeted_campaign", "evidence_images", "status", "note"],
      ...shown.map((c) => [c.handle, c.profileUrl, c.agency, c.claimedAt, c.targetedCampaign ? "Added" : "Not yet", c.evidence.length, CLAIM_STATUS_LABEL[c.status], c.conflictNote ?? c.resolution?.note ?? ""]),
    ])
    toast("Downloaded the claims as CSV")
  }

  const columns: Column<Claim>[] = [
    { key: "who", label: "Shopee username", cell: (c) => <div className="min-w-[120px] max-w-[200px]"><Person name={`@${c.handle}`} sub={c.agency} /></div> },
    { key: "link", label: "Profile link", hide: "tablet", cell: (c) => <a href={c.profileUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 sec hover:text-brand max-w-[180px]" onClick={(e) => e.stopPropagation()}><Truncate text={c.profileUrl.replace("https://", "")} /><External size={13} className="flex-none" /></a> },
    { key: "agency", label: "Agency", hide: "phone", cell: (c) => <span className="whitespace-nowrap">{c.agency}</span> },
    { key: "at", label: "Claimed", hide: "phone", cell: (c) => <span className="num whitespace-nowrap text-[13px]">{dateTime(c.claimedAt)}</span> },
    { key: "tc", label: "Targeted Campaign", hide: "tablet", cell: (c) => <CampaignPill c={c} /> },
    { key: "ev", label: "Evidence", hide: "phone", cell: (c) => <EvidenceThumbs items={c.evidence} onOpen={(e) => setEvidence({ ...e, handle: c.handle })} hidden={!canSeeEvidence(c, role)} /> },
    { key: "status", label: "Status", cell: (c) => <ClaimStatusCell c={c} /> },
  ]

  return <>
    <PageHead title="Creator claims" subtitle="Who owns each creator's commission between agencies. This replaces the shared Google Sheet.">
      <Button icon={Download} onClick={exportCsv}>Export CSV</Button>
      <Button variant="primary" icon={Plus} onClick={() => setRegistering(true)}>Register a claim</Button>
    </PageHead>
    <div className="hcf-stack">
      <Panel pad={false} tour="claims-stats">
        <Stats cols={4}>
          <Stat label="Claimed" icon={UserCheck} value={num(count("CLAIMED"))} note={`${num(running)} with the 14-day lock running`} />
          <Stat label="Conflicts to resolve" value={num(count("CONFLICT"))} note={role === "TEAM" ? "The Himalaya team decides" : "Waiting for the Himalaya team"} />
          <Stat label="Expired" icon={Hourglass} value={num(count("EXPIRED"))} note="Open for any agency" />
          <Stat label="Released" value={num(count("RELEASED"))} note="After a decision" />
        </Stats>
      </Panel>

      <Panel>
        <div className="grid gap-2">
          <Rule>{RULE_LINE} A later claim by another agency is a Conflict until the Himalaya team keeps the first, transfers, or releases.</Rule>
          <Rule icon={Hourglass}>{LOCK_LINE}</Rule>
        </div>
      </Panel>

      <Panel title="Claims" icon={UserCheck} pad={false} count={num(shown.length)} tour="claims-table">
        <div className="p-3 border-b border-line flex flex-wrap items-end gap-3">
          <div className="overflow-x-auto max-w-full">
            <Tabs label="Status" value={view} onChange={(v) => setParam({ status: v === "ALL" ? undefined : v.toLowerCase() })} options={[
              { value: "ALL", label: "All", count: scoped.length },
              { value: "CONFLICT", label: "Conflict", count: count("CONFLICT") },
              { value: "CLAIMED", label: "Claimed", count: count("CLAIMED") },
              { value: "EXPIRED", label: "Expired", count: count("EXPIRED") },
              { value: "RELEASED", label: "Released", count: count("RELEASED") },
            ]} />
          </div>
          <Select label="Agency" hideLabel value={agencyFilter} onChange={(e) => setParam({ agency: e.target.value || "all" })} className="w-[200px]">
            <option value="">All agencies</option>
            {AGENCIES.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
          </Select>
          <SearchInput label="Search username" placeholder="Search username" value={q} onChange={(e) => setQ(e.target.value)} className="w-[220px] md:ml-auto" />
        </div>
        <Table label="Creator claims" columns={columns} rows={shown.slice((page - 1) * PAGE, page * PAGE)} rowKey={(c) => c.id} onRowClick={(c) => setOpen(c.id)}
          empty={<EmptyState icon={UserCheck} title={view === "CONFLICT" ? "No open conflicts" : "No claims here"} text={view === "CONFLICT" ? "Every claim has one owner." : "Choose another status or agency."} />}
          footer={shown.length > PAGE && <><span className="num">{num((page - 1) * PAGE + 1)} to {num(Math.min(page * PAGE, shown.length))} of {num(shown.length)}</span><Pager page={page} pages={pages} onPage={setPage} /></>} />
      </Panel>
    </div>

    <ClaimDrawer id={open} onClose={() => setOpen(null)} />
    <EvidenceDrawer item={evidence} onClose={() => setEvidence(null)} />
    <ClaimDialog open={registering} onClose={() => setRegistering(false)} onDone={(id) => setOpen(id)} />
  </>
}
