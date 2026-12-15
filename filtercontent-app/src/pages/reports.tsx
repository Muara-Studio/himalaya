// #/reports: the weekly report from the seed sample data. GMV per creator, approved videos, tier mix,
// Shopee against TikTok, samples sent. Charts are plain divs with one accent colour. CSV export.
import { useEffect, useState } from "react"
import { Download, Package, Report, Users, Video } from "@/components/icons"
import { Button, ErrorState, Grid, Loading, PageHead, Pager, Panel, Person, Pill, StackedBar, Stat, Stats, Table, Truncate, toast } from "@/components/ui"
import { completeStep } from "@/features/guide"
import { useGql } from "@/gql/client"
import type { Platform, SampleStatus, Tier, VideoStatus } from "@/gql/types"
import { downloadCsv } from "@/lib/csv"
import { date, num, PLATFORM_LABEL, rupiah, SAMPLE_STATUS_LABEL, TIER_COLOR, TIER_LABEL, VIDEO_STATUS_LABEL } from "@/lib/format"
import { TODAY } from "@/store/seed"

const QUERY = /* GraphQL */ `
  query WeeklyReport {
    stats { activeCount target byTier { key count } }
    affiliates(filter: { status: ACTIVE }, pageSize: 1000) { items { id handle name tier platform gmv orders samplesSent } }
    videos { id status platform createdAt affiliateId }
    sampleRequests { id status route skus updatedAt }
  }
`
type Creator = { id: string; handle: string; name: string; tier: Tier; platform: Platform; gmv: number; orders: number; samplesSent: number }
type Data = {
  stats: { activeCount: number; target: number; byTier: { key: Tier; count: number }[] }
  affiliates: { items: Creator[] }
  videos: { id: string; status: VideoStatus; platform: Platform; createdAt: string; affiliateId: string | null }[]
  sampleRequests: { id: string; status: SampleStatus; route: string; skus: string[]; updatedAt: string }[]
}

const TIERS: Tier[] = ["NANO", "MICRO", "MACRO", "MEGA"]
const WEEK_END = new Date(`${TODAY}T23:59:59+07:00`)
const WEEK_START = new Date(WEEK_END.getTime() - 7 * 86400000 + 1000)
const inWeek = (iso: string) => { const t = new Date(iso).getTime(); return t >= WEEK_START.getTime() && t <= WEEK_END.getTime() }
const PAGE = 10
const RATE_SHORT: Record<Tier, string> = { NANO: "7% or 10%", MICRO: "15%, Proposed", MACRO: "20%, Proposed", MEGA: "25%, Proposed" }

export function ReportsPage() {
  const { data, error, isLoading } = useGql<Data>(QUERY)
  const [page, setPage] = useState(1)
  useEffect(() => { completeStep("team.read-report") }, [])

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />

  const creators = [...data.affiliates.items].sort((a, b) => b.gmv - a.gmv)
  const totalGmv = creators.reduce((s, c) => s + c.gmv, 0)
  const passed = data.videos.filter((v) => v.status === "PASSED")
  const passedWeek = passed.filter((v) => inWeek(v.createdAt)).length
  const videosBy = (s: VideoStatus) => data.videos.filter((v) => v.status === s).length
  const approvedFor = (id: string) => passed.filter((v) => v.affiliateId === id).length
  // Shopee against TikTok: a creator on both counts on both bars, so the split is per platform, not a share.
  const onPlatform = (p: "SHOPEE" | "TIKTOK") => creators.filter((c) => c.platform === p || c.platform === "BOTH")
  const platformRows = (["SHOPEE", "TIKTOK"] as const).map((p) => ({ p, creators: onPlatform(p).length, gmv: onPlatform(p).reduce((s, c) => s + c.gmv, 0), videos: passed.filter((v) => v.platform === p || v.platform === "BOTH").length }))
  const sent = data.sampleRequests.filter((s) => s.status === "SHIPPED" || s.status === "DELIVERED")
  const sentUnits = sent.reduce((n, s) => n + s.skus.length, 0)
  const sentWeek = sent.filter((s) => inWeek(s.updatedAt))
  const samplesBy = (s: SampleStatus) => data.sampleRequests.filter((x) => x.status === s).length
  const top = creators.slice(0, 8)
  const tierCount = (t: Tier) => data.stats.byTier.find((x) => x.key === t)?.count ?? 0
  const share = (n: number) => { const p = (n / Math.max(1, data.stats.activeCount)) * 100; return p >= 1 ? `${Math.round(p)}%` : `${p.toFixed(1)}%` }
  const pages = Math.max(1, Math.ceil(creators.length / PAGE))
  const weekLabel = `${date(WEEK_START.toISOString())} to ${date(WEEK_END.toISOString())}`

  const exportCsv = () => {
    downloadCsv(`himalaya-weekly-report-${TODAY}`, [
      ["Himalaya Content Filter, weekly report", weekLabel, "Sample data"],
      [],
      ["Summary", "Value"],
      ["Active creators, all records", data.stats.activeCount],
      ["GMV 30 days, sample records (Rp)", totalGmv],
      ["Approved videos", passed.length],
      ["Approved videos this week", passedWeek],
      ["Sample units sent", sentUnits],
      ...TIERS.map((t) => [`Active ${TIER_LABEL[t]}`, data.stats.byTier.find((x) => x.key === t)?.count ?? 0]),
      ...platformRows.map((r) => [`GMV 30 days on ${PLATFORM_LABEL[r.p]} (Rp)`, r.gmv]),
      [],
      ["handle", "name", "tier", "platform", "gmv_30_days_rp", "orders_30_days", "approved_videos", "samples_sent"],
      ...creators.map((c) => [c.handle, c.name, TIER_LABEL[c.tier], PLATFORM_LABEL[c.platform], c.gmv, c.orders, approvedFor(c.id), c.samplesSent]),
    ])
    toast("Downloaded the weekly report as CSV")
  }

  return <>
    <PageHead title="Weekly report" subtitle={`Week of ${weekLabel}. GMV is the last 30 days on each creator record.`}>
      <Button variant="primary" icon={Download} onClick={exportCsv}>Export CSV</Button>
    </PageHead>
    <div className="hcf-stack">
      <Panel pad={false}>
        <Stats cols={4}>
          <Stat label="GMV, 30 days" icon={Report} value={rupiah(totalGmv)} note={`${num(creators.length)} active creators in the sample records`} />
          <Stat label="Approved videos" icon={Video} value={num(passed.length)} note={`${num(passedWeek)} this week, ${num(videosBy("NEEDS_REVIEW"))} wait for review`} />
          <Stat label="Active creators" icon={Users} value={num(data.stats.activeCount)} of={num(data.stats.target)} note="All records" />
          <Stat label="Sample units sent" icon={Package} value={num(sentUnits)} note={`${num(sentWeek.length)} ${sentWeek.length === 1 ? "request" : "requests"} moved this week`} />
        </Stats>
      </Panel>

      <Grid cols={2}>
        <Panel title="GMV per creator" hint="Top 8, last 30 days">
          <Bars label="GMV per creator" items={top.map((c) => ({ key: c.id, label: `@${c.handle}`, value: c.gmv, text: rupiah(c.gmv) }))} />
        </Panel>
        <Panel title="Shopee and TikTok" hint="Creators on both count on each">
          <div className="grid gap-5">
            <Bars label="GMV by platform" items={platformRows.map((r) => ({ key: r.p, label: PLATFORM_LABEL[r.p], value: r.gmv, text: rupiah(r.gmv) }))} />
            <dl className="grid grid-cols-3 gap-2 text-[13px]">
              <dt className="sec" />
              {platformRows.map((r) => <dd key={r.p} className="font-medium text-right">{PLATFORM_LABEL[r.p]}</dd>)}
              <dt className="sec">Creators</dt>
              {platformRows.map((r) => <dd key={r.p} className="num text-right">{num(r.creators)}</dd>)}
              <dt className="sec">Approved videos</dt>
              {platformRows.map((r) => <dd key={r.p} className="num text-right">{num(r.videos)}</dd>)}
            </dl>
          </div>
        </Panel>
      </Grid>

      <Grid cols={2}>
        <Panel title="Tier mix" hint="Active creators, all records">
          <div className="grid gap-5">
            <StackedBar label="Active creators by tier" parts={TIERS.map((t) => ({ label: TIER_LABEL[t], value: tierCount(t), color: TIER_COLOR[t] }))} />
            <ul className="grid text-[13px]">
              {TIERS.map((t) => <li key={t} className="grid grid-cols-[minmax(0,1fr)_auto_56px] gap-3 py-2 border-t border-line first:border-t-0">
                <span className="inline-flex items-center gap-2 min-w-0"><i className="w-2 h-2 rounded-full flex-none" style={{ background: TIER_COLOR[t] }} aria-hidden /><span className="font-medium">{TIER_LABEL[t]}</span><span className="sec hcf-trunc">{RATE_SHORT[t]}</span></span>
                <span className="num text-right">{num(tierCount(t))}</span>
                <span className="num text-right sec">{share(tierCount(t))}</span>
              </li>)}
            </ul>
          </div>
        </Panel>
        <Panel title="Videos and samples" hint="Sample records">
          <div className="grid gap-5">
            <h3 className="text-[13px] font-medium -mb-3">Videos by status</h3>
            <Bars label="Videos by status" items={(["PASSED", "NEEDS_REVIEW", "NOT_USED"] as VideoStatus[]).map((s) => ({ key: s, label: VIDEO_STATUS_LABEL[s], value: videosBy(s), text: num(videosBy(s)) }))} />
            <h3 className="text-[13px] font-medium -mb-3">Sample requests by stage</h3>
            <Bars label="Sample requests by stage" items={(["REQUESTED", "APPROVED", "SHIPPED", "DELIVERED"] as SampleStatus[]).map((s) => ({ key: s, label: SAMPLE_STATUS_LABEL[s], value: samplesBy(s), text: num(samplesBy(s)) }))} />
          </div>
        </Panel>
      </Grid>

      <Panel title="Creators" icon={Users} pad={false} count={num(creators.length)} hint="Active sample records, by GMV">
        <Table label="Creators by GMV" rows={creators.slice((page - 1) * PAGE, page * PAGE)} rowKey={(c) => c.id} columns={[
          { key: "who", label: "Creator", cell: (c) => <div className="min-w-[120px] max-w-[240px]"><Person name={c.name} sub={`@${c.handle}`} /></div> },
          { key: "tier", label: "Tier", hide: "phone", cell: (c) => <Pill tone="brand">{TIER_LABEL[c.tier]}</Pill> },
          { key: "platform", label: "Platform", hide: "tablet", cell: (c) => <span className="whitespace-nowrap">{PLATFORM_LABEL[c.platform]}</span> },
          { key: "gmv", label: "GMV 30 days", end: true, cell: (c) => <span className="num">{rupiah(c.gmv)}</span> },
          { key: "orders", label: "Orders", end: true, hide: "phone", cell: (c) => <span className="num">{num(c.orders)}</span> },
          { key: "videos", label: "Approved videos", end: true, hide: "tablet", cell: (c) => <span className="num">{num(approvedFor(c.id))}</span> },
        ]} footer={pages > 1 && <><span className="num">{num((page - 1) * PAGE + 1)} to {num(Math.min(page * PAGE, creators.length))} of {num(creators.length)}</span><Pager page={page} pages={pages} onPage={setPage} /></>} />
      </Panel>
    </div>
  </>
}

/** Horizontal bars. One accent colour; the value sits at the end of each row. */
function Bars({ items, label }: { items: { key: string; label: string; value: number; text: string }[]; label: string }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return <ul className="grid gap-2.5" aria-label={label}>
    {items.map((i) => <li key={i.key} className="grid grid-cols-[minmax(0,120px)_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
      <Truncate className="sec" text={i.label} />
      <span className="block h-2 rounded-full bg-active overflow-hidden" aria-hidden>
        <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(i.value ? 2 : 0, (i.value / max) * 100)}%` }} />
      </span>
      <span className="num font-medium text-right min-w-[64px]">{i.text}</span>
    </li>)}
  </ul>
}
