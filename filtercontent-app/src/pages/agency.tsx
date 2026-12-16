// #/agency/:slug: the scoped agency dashboard (proof of concept, 16 Dec 2026). Opening it switches the role view to that agency.
// Shows only that agency's creators, claims, conflicts, list approval status and the fee its creators generate.
import { useEffect, useState } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { ArrowRight, Hourglass, ListCheck, Percent, UserCheck, Users } from "@/components/icons"
import { buttonClass, EmptyState, ErrorState, Grid, Loading, Notice, PageHead, Pager, Panel, Person, Pill, Stat, Stats, StackedBar, Table, toast } from "@/components/ui"
import { StatusPill } from "@/features/affiliate"
import { CAMPAIGN_LINE, ClaimDrawer, ClaimStatusCell, CampaignPill, PocBanner } from "@/features/claims"
import { completeStep } from "@/features/guide"
import { agencyBySlug, getAgency, getRole, setAgency, setRole } from "@/app/role"
import { queryClient, useGql } from "@/gql/client"
import { CLAIM_FIELDS } from "@/gql/fragments"
import type { AffiliateStatus, Claim, Tier } from "@/gql/types"
import { lockState } from "@/lib/claims"
import { ALBARSHA_FEE, albarshaFee, FEE_BASIS, feeSummary } from "@/lib/fees"
import { dateTime, num, rupiah, STATUS_LABEL, TIER_COLOR, TIER_LABEL } from "@/lib/format"
import { NotFound } from "./not-found"

const QUERY = /* GraphQL */ `
  query AgencyDashboard($slug: String!) {
    agency(slug: $slug) {
      id slug name sample campaign dashboardUrl owned conflicts
      claims { ...ClaimFields }
      affiliates { id handle name tier status submittedMonth passesChecks }
    }
    claims(status: CONFLICT) { ...ClaimFields }
    active: affiliates(filter: { status: ACTIVE }, pageSize: 1000) { items { handle tier gmv nmv } }
  }
  ${CLAIM_FIELDS}
`
type Rec = { id: string; handle: string; name: string; tier: Tier; status: AffiliateStatus; submittedMonth: string; passesChecks: boolean }
type Data = {
  agency: { id: string; slug: string; name: string; sample: boolean; campaign: string; dashboardUrl: string; owned: number; conflicts: number; claims: Claim[]; affiliates: Rec[] } | null
  claims: Claim[]
  active: { items: { handle: string; tier: Tier; gmv: number; nmv: number }[] }
}
const STATUSES: AffiliateStatus[] = ["WAITING", "APPROVED", "ACTIVE", "REJECTED"]
const STATUS_COLOR: Record<AffiliateStatus, string> = { WAITING: "var(--status-warning)", APPROVED: "var(--hm-green)", ACTIVE: "var(--hm-green-deep)", REJECTED: "var(--status-danger)" }
const PAGE = 10

export function AgencyPage({ slug }: { slug: string }) {
  const navigate = useNavigate()
  const known = !!agencyBySlug(slug)
  const [open, setOpen] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  // Opening the link switches the role view to this agency.
  useEffect(() => {
    if (!known) return
    const switched = getRole() !== "DESHA" || getAgency().slug !== slug
    setAgency(slug)
    setRole("DESHA")
    if (switched) { queryClient.invalidateQueries(); toast(`Now viewing as ${agencyBySlug(slug)!.name}`) }
    completeStep("desha.open-dashboard")
  }, [slug, known])

  const { data, error, isLoading } = useGql<Data>(QUERY, { slug }, { enabled: known })
  if (!known) return <NotFound />
  if (isLoading) return <Loading />
  if (error || !data?.agency) return <ErrorState error={error} />
  const ag = data.agency

  const mine = ag.claims
  const conflicts = data.claims.filter((c) => c.agency === ag.name || mine.some((m) => m.id === c.conflictWith))
  const owned = mine.filter((c) => c.status === "CLAIMED")
  const lockRunning = owned.filter((c) => lockState(c, Date.now()).state === "RUNNING")
  // Fee share: creators this agency owns, with their NMV from the active records (sample data).
  const sales = owned.flatMap((c) => { const s = data.active.items.find((a) => a.handle === c.handle); return s ? [{ ...s }] : [] })
  const fees = feeSummary(sales)
  const statusCount = (s: AffiliateStatus) => ag.affiliates.filter((a) => a.status === s).length
  const decided = statusCount("APPROVED") + statusCount("ACTIVE") + statusCount("REJECTED")
  const pages = Math.max(1, Math.ceil(mine.length / PAGE))

  return <>
    <PageHead title={`${ag.name} dashboard`} subtitle={<>{ag.campaign}. {CAMPAIGN_LINE}</>} />
    <div className="hcf-stack">
      <PocBanner />
      <Panel pad={false} tour="agency-stats">
        <Stats cols={4}>
          <Stat label="Creators you own" icon={UserCheck} value={num(owned.length)} note={`${num(lockRunning.length)} still in the 14-day lock`} />
          <Stat label="Open conflicts" icon={Users} value={num(conflicts.length)} note={conflicts.length ? "The Himalaya team decides" : "None open"} />
          <Stat label="Names decided" icon={ListCheck} value={num(decided)} of={num(ag.affiliates.length)} note={`${num(statusCount("WAITING"))} wait for Himalaya`} />
          <Stat label="Albarsha fee (est.)" icon={Percent} value={rupiah(fees.fee)} note={`On ${rupiah(fees.nmv)} NMV, sample data`} />
        </Stats>
      </Panel>

      {conflicts.length > 0 && <Panel title="Conflicts" icon={Users} pad={false} count={num(conflicts.length)} hint="Both claims are compared by time and evidence">
        <Table label="Conflicts" rows={conflicts} rowKey={(c) => c.id} onRowClick={(c) => setOpen(c.id)} columns={[
          { key: "who", label: "Shopee username", cell: (c) => <div className="min-w-[120px] max-w-[220px]"><Person name={`@${c.handle}`} sub={c.agency === ag.name ? "Your later claim" : `Later claim by ${c.agency}`} /></div> },
          { key: "at", label: "Claimed", hide: "phone", cell: (c) => <span className="num whitespace-nowrap text-[13px]">{dateTime(c.claimedAt)}</span> },
          { key: "status", label: "Status", cell: (c) => <ClaimStatusCell c={c} /> },
        ]} />
      </Panel>}

      <Grid cols={2}>
        <Panel title="List approval status" icon={ListCheck} hint="Your names in the sample records">
          {ag.affiliates.length ? <div className="grid gap-4">
            <StackedBar label="Names by status" parts={STATUSES.map((s) => ({ label: STATUS_LABEL[s], value: statusCount(s), color: STATUS_COLOR[s] }))} />
            <p className="sec text-[13px]">{num(ag.affiliates.filter((a) => a.status === "WAITING" && !a.passesChecks).length)} waiting names fail a check, for example a creator another agency claimed earlier.</p>
            {ag.slug === "desha-17" && <Link to="/submissions" className={buttonClass("outline", "sm") + " justify-self-start"}>Open the monthly list<ArrowRight size={14} /></Link>}
          </div> : <EmptyState icon={ListCheck} title="No list sent yet" text="Only Desha 17 sends a monthly list in this demo." />}
        </Panel>
        <Panel title="Fee from your creators" icon={Percent} hint="Est., sample data">
          <div className="grid gap-3">
            <ul className="grid text-[13px]">
              {fees.byTier.map((t) => <li key={t.tier} className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-3 py-2 border-t border-line first:border-t-0">
                <span className="inline-flex items-center gap-2 min-w-0"><i className="w-2 h-2 rounded-full flex-none" style={{ background: TIER_COLOR[t.tier] }} aria-hidden /><span className="font-medium">{TIER_LABEL[t.tier]}</span><span className="sec">{ALBARSHA_FEE[t.tier]}%, {num(t.creators)}</span></span>
                <span className="num text-right sec">{rupiah(t.nmv)}</span>
                <span className="num text-right font-medium min-w-[72px]">{rupiah(t.fee)}</span>
              </li>)}
            </ul>
            <p className="sec text-[13px]">Albarsha fee {FEE_BASIS}, charged to Himalaya. The agency's share of it is not set yet.</p>
          </div>
        </Panel>
      </Grid>

      <Panel title="Your claims" icon={UserCheck} pad={false} count={num(mine.length)} action={<Link to="/claims" search={{ agency: "mine" } as never} className={buttonClass("ghost", "sm")}>All claims<ArrowRight size={14} /></Link>}>
        <Table label="Your claims" rows={mine.slice((page - 1) * PAGE, page * PAGE)} rowKey={(c) => c.id} onRowClick={(c) => setOpen(c.id)}
          empty={<EmptyState icon={UserCheck} title="No claims yet" text="Register a claim on the Creator claims page." />}
          columns={[
            { key: "who", label: "Shopee username", cell: (c) => <div className="min-w-[120px] max-w-[220px]"><Person name={`@${c.handle}`} sub={dateTime(c.claimedAt)} /></div> },
            { key: "tc", label: "Targeted Campaign", hide: "phone", cell: (c) => <CampaignPill c={c} /> },
            { key: "fee", label: "Fee (est.)", end: true, hide: "tablet", cell: (c) => { const s = data.active.items.find((a) => a.handle === c.handle); return c.status === "CLAIMED" && s ? <span className="num">{rupiah(albarshaFee(s.nmv, s.tier))}</span> : <span className="muted">No sales</span> } },
            { key: "status", label: "Status", cell: (c) => <ClaimStatusCell c={c} /> },
          ]}
          footer={pages > 1 && <><span className="num">{num((page - 1) * PAGE + 1)} to {num(Math.min(page * PAGE, mine.length))} of {num(mine.length)}</span><Pager page={page} pages={pages} onPage={setPage} /></>} />
      </Panel>

      {ag.affiliates.length > 0 && <Panel title="Your creators" icon={Users} pad={false} count={num(ag.affiliates.length)} hint="Records listed by your agency"
        action={<button type="button" className={buttonClass("ghost", "sm")} onClick={() => navigate({ to: "/database", search: { agency: ag.name } } as never)}>Open in the database<ArrowRight size={14} /></button>}>
        <Table label="Your creators" rows={ag.affiliates.slice(0, 8)} rowKey={(a) => a.id} columns={[
          { key: "who", label: "Creator", cell: (a) => <div className="min-w-[120px] max-w-[220px]"><Person name={a.name} sub={`@${a.handle}`} /></div> },
          { key: "tier", label: "Tier", hide: "phone", cell: (a) => <Pill tone="brand">{TIER_LABEL[a.tier]}</Pill> },
          { key: "status", label: "Status", cell: (a) => <StatusPill status={a.status} /> },
        ]} footer={ag.affiliates.length > 8 ? <span>And {num(ag.affiliates.length - 8)} more in the database</span> : undefined} />
      </Panel>}
      {lockRunning.length > 0 && <Notice><span className="inline-flex items-center gap-1"><Hourglass size={14} />{num(lockRunning.length)} {lockRunning.length === 1 ? "claim needs" : "claims need"} a video or a sale before the 14-day lock ends, or another agency can claim the creator.</span></Notice>}
    </div>
    <ClaimDrawer id={open} onClose={() => setOpen(null)} />
  </>
}
