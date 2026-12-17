// #/commission: the tier table (Nano current, Micro, Mid, Macro and Mega Proposed), full commission with no paid posts,
// upgrade candidates with an "Upgrade tier" action (upgradeTier mutation, logged), and who pays the commission.
import { useState } from "react"
import { ArrowRight, Info, Percent, Trending, Users } from "@/components/icons"
import {
  Button, Dialog, EmptyState, ErrorState, Field, Grid, Input, Loading, Notice, PageHead, Panel, Person, Pill, Progress, Proposed,
  Table, Tabs, toast, type Column,
} from "@/components/ui"
import { useRole } from "@/app/role"
import { ALBARSHA_FEE, FEE_BASIS } from "@/lib/fees"
import { useGql, useGqlMutation } from "@/gql/client"
import { AFFILIATE_FIELDS } from "@/gql/fragments"
import type { Affiliate, Tier } from "@/gql/types"
import { followers as fmtFollowers, num, rupiah, TIER_COLOR, TIER_LABEL, TIER_RANGE, TIERS } from "@/lib/format"

const QUERY = /* GraphQL */ `
  query Commission {
    stats { byTier { key count } }
    affiliates(filter: { status: ACTIVE }, pageSize: 1000) { items { ...AffiliateFields } }
  }
  ${AFFILIATE_FIELDS}
`
const UPGRADE = /* GraphQL */ `mutation Upgrade($affiliateId: ID!, $tier: Tier!, $reason: String) { upgradeTier(affiliateId: $affiliateId, tier: $tier, reason: $reason) { id tier commissionRate } }`

const RATE: Record<Tier, string> = { NANO: "7% single SKU, 10% bundle", MICRO: "15%", MID: "20%", MACRO: "20%", MEGA: "25%" }
const ROUTE: Record<Tier, string> = { NANO: "Shopee Seller Center", MICRO: "Manual shipment", MID: "Manual shipment", MACRO: "Manual shipment", MEGA: "Manual shipment" }
/** Follower count where the next tier starts. */
const NEXT_AT: Partial<Record<Tier, number>> = { NANO: 10_000, MICRO: 100_000, MID: 500_000, MACRO: 1_000_000 }
/** Demo rules for a candidate: 80% of the next threshold, or 30-day GMV at this bar. Stated on the screen. */
const NEAR = 0.8
const SALES_BAR: Partial<Record<Tier, number>> = { NANO: 2_500_000, MICRO: 10_000_000, MID: 18_000_000, MACRO: 25_000_000 }

type Candidate = Affiliate & { next: Tier; near: boolean; strong: boolean }
type Show = "ALL" | "FOLLOWERS" | "SALES"

export function CommissionPage() {
  const role = useRole()
  const { data, error, isLoading } = useGql<{ stats: { byTier: { key: Tier; count: number }[] }; affiliates: { items: Affiliate[] } }>(QUERY)
  const upgrade = useGqlMutation(UPGRADE)
  const [show, setShow] = useState<Show>("ALL")
  const [picked, setPicked] = useState<Candidate | null>(null)
  const [note, setNote] = useState("")

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />

  const active = (t: Tier) => data.stats.byTier.find((x) => x.key === t)?.count ?? 0
  const candidates: Candidate[] = data.affiliates.items.flatMap((a) => {
    const at = NEXT_AT[a.tier]
    if (!at) return []
    const near = a.followers >= at * NEAR
    const strong = a.gmv >= (SALES_BAR[a.tier] ?? Infinity)
    return near || strong ? [{ ...a, next: TIERS[TIERS.indexOf(a.tier) + 1], near, strong }] : []
  }).sort((a, b) => Number(b.near && b.strong) - Number(a.near && a.strong) || b.gmv - a.gmv)
  const shown = candidates.filter((c) => show === "ALL" || (show === "FOLLOWERS" ? c.near : c.strong))

  const doUpgrade = async () => {
    if (!picked) return
    await upgrade.mutateAsync({ affiliateId: picked.id, tier: picked.next, reason: note || null })
    toast(`@${picked.handle} is now ${TIER_LABEL[picked.next]}, ${RATE[picked.next]} (Proposed)`)
    setPicked(null)
    setNote("")
  }

  const columns: Column<Candidate>[] = [
    { key: "who", label: "Creator", cell: (c) => <div className="min-w-[120px] max-w-[220px]"><Person name={c.name} sub={`@${c.handle}`} /></div> },
    { key: "move", label: "Tier", hide: "phone", cell: (c) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Pill tone="brand">{TIER_LABEL[c.tier]}</Pill><ArrowRight size={13} className="muted" /><Pill tone="proposed">{TIER_LABEL[c.next]}</Pill></span> },
    { key: "followers", label: "Followers", hide: "phone", cell: (c) => <div className="grid gap-1 min-w-[120px]">
      <span className="num text-[13px]">{fmtFollowers(c.followers)} <span className="muted">of {fmtFollowers(NEXT_AT[c.tier]!)}</span></span>
      <Progress value={c.followers} max={NEXT_AT[c.tier]!} thin label="Followers toward the next tier" />
    </div> },
    { key: "gmv", label: "GMV 30 days", end: true, hide: "tablet", cell: (c) => <span className="num">{rupiah(c.gmv)}</span> },
    { key: "why", label: "Why", hide: "phone", cell: (c) => <div className="flex flex-wrap gap-1">{c.near && <Pill>Near the next tier</Pill>}{c.strong && <Pill tone="success">Strong sales</Pill>}</div> },
    { key: "do", label: "", end: true, cell: (c) => role === "TEAM"
      ? <Button size="sm" onClick={() => setPicked(c)} aria-label={`Upgrade tier: @${c.handle} to ${TIER_LABEL[c.next]}`}><span className="max-md:hidden">Upgrade tier</span><span className="md:hidden">To {TIER_LABEL[c.next]}</span></Button>
      : <span className="muted text-xs whitespace-nowrap">Himalaya team decides</span> },
  ]

  return <>
    <PageHead title="Commission tiers" subtitle="Commission follows the creator's tier. Nano is today's rate. The upper tiers are a proposal." />
    <div className="hcf-stack">
      <Panel title="Tiers" icon={Percent} pad={false} hint="Active creators, all records">
        <Table label="Commission tiers" rowKey={(t) => t} rows={TIERS} columns={[
          { key: "tier", label: "Tier", cell: (t) => <span className="inline-flex items-center gap-2 font-medium"><i className="w-2 h-2 rounded-full" style={{ background: TIER_COLOR[t] }} aria-hidden />{TIER_LABEL[t]}</span> },
          { key: "f", label: "Followers", hide: "phone", cell: (t) => <span className="whitespace-nowrap">{TIER_RANGE[t]}</span> },
          { key: "rate", label: "Commission", cell: (t) => <span className="whitespace-nowrap font-medium"><span className="max-md:hidden">{RATE[t]}</span><span className="md:hidden">{t === "NANO" ? "7% or 10%" : RATE[t]}</span></span> },
          { key: "state", label: "Rate", cell: (t) => t === "NANO" ? <Pill tone="success">Current</Pill> : <Proposed /> },
          { key: "route", label: "Sample route", hide: "phone", cell: (t) => <span className="whitespace-nowrap">{ROUTE[t]}</span> },
          { key: "n", label: "Active", end: true, cell: (t) => <span className="num">{num(active(t))}</span> },
        ]} />
      </Panel>

      <Grid cols={2}>
        <div className="hcf-card flex flex-col gap-2">
          <strong className="font-semibold flex items-center gap-2"><Percent size={17} className="text-brand" />Full commission, no paid posts</strong>
          <p className="sec text-[13px]">Creators earn the full commission on every sale through their link. Himalaya does not pay for posts. Samples are the only upfront cost.</p>
        </div>
        <div className="hcf-card flex flex-col gap-2">
          <strong className="font-semibold flex items-center gap-2"><Info size={17} className="text-brand" />Who pays the commission</strong>
          <p className="sec text-[13px]">Shopee and TikTok pay the commission to the creator through their affiliate programmes. This platform does not pay anyone. It only tracks the rate, the sales and the tier.</p>
        </div>
      </Grid>

      <Panel title="Albarsha performance fee" icon={Percent} pad={false} action={<Proposed />} tour="commission-fee"
        hint="Full Commission model">
        <div className="px-4 py-3 border-b border-line grid gap-1">
          <p className="text-[13px]">Albarsha's fee is charged to Himalaya on affiliate sales. It is separate from the creator commission, which Shopee or TikTok pays to the creator.</p>
          <p className="sec text-[13px]">Fee basis: {FEE_BASIS}. NMV counts completed orders only, after cancellations and returns. GMV counts orders when they are created.</p>
        </div>
        <Table label="Albarsha performance fee by tier" rowKey={(t) => t} rows={[...TIERS].reverse()} columns={[
          { key: "tier", label: "Tier", cell: (t) => <span className="inline-flex items-center gap-2 font-medium"><i className="w-2 h-2 rounded-full" style={{ background: TIER_COLOR[t] }} aria-hidden />{TIER_LABEL[t]}</span> },
          { key: "fee", label: "Albarsha fee", cell: (t) => <span className="font-medium whitespace-nowrap"><span className="num">{ALBARSHA_FEE[t]}%</span> <span className="sec font-normal max-md:hidden">of NMV</span></span> },
          { key: "paid", label: "Paid by", hide: "phone", cell: () => <span className="whitespace-nowrap">Himalaya, to Albarsha</span> },
          { key: "creator", label: "Creator commission", hide: "phone", cell: (t) => <span className="whitespace-nowrap sec">{RATE[t]}, paid by Shopee or TikTok</span> },
          { key: "state", label: "Rate", end: true, cell: () => <Proposed /> },
        ]} />
      </Panel>

      <Panel title="Upgrade candidates" icon={Trending} pad={false} count={num(candidates.length)}
        hint={`Near the next tier: ${NEAR * 100}% of its follower count. Strong sales: 30-day GMV at ${rupiah(SALES_BAR.NANO!)} (Nano), ${rupiah(SALES_BAR.MICRO!)} (Micro), ${rupiah(SALES_BAR.MID!)} (Mid), ${rupiah(SALES_BAR.MACRO!)} (Macro).`}>
        <div className="p-3 border-b border-line overflow-x-auto">
          <Tabs label="Show" value={show} onChange={setShow} options={[
            { value: "ALL", label: "All", count: candidates.length },
            { value: "FOLLOWERS", label: "Near the next tier", count: candidates.filter((c) => c.near).length },
            { value: "SALES", label: "Strong sales", count: candidates.filter((c) => c.strong).length },
          ]} />
        </div>
        <Table label="Upgrade candidates" columns={columns} rows={shown} rowKey={(c) => c.id}
          empty={<EmptyState icon={Users} title="No candidates right now" text="Creators show here when they near the next follower count or sell strongly." />} />
      </Panel>
      {role !== "TEAM" && <Notice>Only the Himalaya team can upgrade a tier. Switch role in the top bar to try it.</Notice>}
    </div>

    <Dialog open={!!picked} onClose={() => setPicked(null)} title={picked ? `Upgrade @${picked.handle} to ${TIER_LABEL[picked.next]}?` : "Upgrade tier"}
      footer={<><Button onClick={() => setPicked(null)}>Cancel</Button><Button variant="primary" onClick={doUpgrade} disabled={upgrade.isPending}>Upgrade to {picked ? TIER_LABEL[picked.next] : ""}</Button></>}>
      {picked && <>
        <p className="sec">The commission moves from {RATE[picked.tier]} to {RATE[picked.next]}. The {TIER_LABEL[picked.next]} rate is still Proposed. Samples move to {ROUTE[picked.next].toLowerCase()}. The change is logged.</p>
        <Field label="Note (optional)" hint="Shows in the activity log.">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={picked.strong ? "Strong sales in the last 30 days" : "Close to the next follower count"} />
        </Field>
        {upgrade.error && <Notice tone="danger">{upgrade.error.message}</Notice>}
      </>}
    </Dialog>
  </>
}
