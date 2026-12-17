// #/ Overview: KPIs, progress 6,912 / 15,000, this month's list, to-dos, activity.
import { Link } from "@tanstack/react-router"
import { ArrowRight, Clock, ListCheck, Package, Target, Upload, UserCheck, Users, Video } from "@/components/icons"
import { ErrorState, Grid, Loading, PageHead, Panel, Progress, StackedBar, Stat, Stats, buttonClass } from "@/components/ui"
import { ActivityList } from "@/features/activity"
import { useGql } from "@/gql/client"
import { ACTIVITY_FIELDS } from "@/gql/fragments"
import type { Activity, Stats as StatsT, Submission } from "@/gql/types"
import { useRole } from "@/app/role"
import { monthLabel, num, pct, TIER_COLOR, TIER_LABEL } from "@/lib/format"

const QUERY = /* GraphQL */ `
  query Overview($month: String!) {
    stats { activeCount target waitingCount currentMonth videosToReview samplesToApprove sampleRecords openConflicts byTier { key count } }
    submission(month: $month) { month total approved rejected waiting waitingPassing }
    activity(limit: 8) { ...ActivityFields }
  }
  ${ACTIVITY_FIELDS}
`

export function OverviewPage() {
  const role = useRole()
  const { data, error, isLoading } = useGql<{ stats: StatsT; submission: Omit<Submission, "affiliates">; activity: Activity[] }>(QUERY, { month: "2026-12" })
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />
  const { stats, submission: list, activity } = data
  const desha = role === "DESHA"

  const todos = desha ? [
    { to: "/submissions", icon: Upload, label: "Upload the January 2027 list", note: "CSV or paste. Checks run on every row." },
    { to: "/submissions", icon: ListCheck, label: `${num(list.waiting)} names wait for Himalaya`, note: `${monthLabel(list.month)} list` },
    { to: "/claims", icon: UserCheck, label: "Check your creator claims", note: "Who you own, the 14-day lock, conflicts" },
  ] : [
    { to: "/submissions", icon: ListCheck, label: `Review ${num(list.waiting)} waiting names`, note: `${num(list.waitingPassing)} in the sample records pass every check` },
    { to: "/videos", icon: Video, label: `Check ${num(stats.videosToReview)} ${stats.videosToReview === 1 ? "video" : "videos"}`, note: "Score under the 65% pass mark" },
    { to: "/claims", icon: UserCheck, label: `Resolve ${num(stats.openConflicts)} claim ${stats.openConflicts === 1 ? "conflict" : "conflicts"}`, note: "Two agencies claimed the same creator" },
    { to: "/samples", icon: Package, label: `Approve ${num(stats.samplesToApprove)} sample ${stats.samplesToApprove === 1 ? "request" : "requests"}`, note: "3 SKUs per creator on average" },
  ]

  return <>
    <PageHead title={desha ? "Desha 17 overview" : "Overview"}
      subtitle={desha ? "Your monthly lists to Himalaya and where each name stands." : "Shopee and TikTok affiliates for Himalaya: the database, the monthly list from Desha 17, videos and samples."} />

    <div className="hcf-stack">
      <Panel title="Key numbers" icon={Target} pad={false} tour="overview-progress" hint={`Total across all records. The tables hold ${num(stats.sampleRecords)} sample records.`}>
        <Stats cols={4}>
          <Stat label="Active affiliates" icon={Users} value={num(stats.activeCount)} of={num(stats.target)} note={`${pct(stats.activeCount, stats.target)}% of the target`}>
            <Progress value={stats.activeCount} max={stats.target} label="Active affiliates against the target" />
          </Stat>
          <Stat label={`${monthLabel(list.month)} list`} icon={ListCheck} value={num(list.total)} note="Names from Desha 17" />
          <Stat label="Approved" icon={Target} value={num(list.approved)} note={`${pct(list.approved, list.total)}% of the list`}>
            <Progress value={list.approved} max={list.total} thin label="Approved share of the list" />
          </Stat>
          <Stat label="Waiting for a decision" icon={Clock} value={num(list.waiting)} note={list.rejected ? `${num(list.rejected)} rejected` : "None rejected yet"} />
        </Stats>
      </Panel>

      <Grid cols={2}>
        <Panel title={desha ? "Next steps" : "To-dos"} icon={ListCheck} pad={false} tour="overview-todo">
          <ul className="hcf-activity">
            {todos.map((t) => <li key={t.label} className="!pl-4 !pr-3">
              <Link to={t.to} className="flex items-center gap-3 min-w-0 group">
                <span className="hcf-empty-icon !w-9 !h-9 !rounded-[10px] shrink-0"><t.icon size={18} /></span>
                <span className="min-w-0 flex-1"><strong className="block font-medium group-hover:text-brand">{t.label}</strong><small className="block muted text-xs">{t.note}</small></span>
                <ArrowRight size={16} className="text-brand shrink-0" />
              </Link>
            </li>)}
          </ul>
        </Panel>

        <Panel title="Active affiliates by tier" icon={Users} hint="All records">
          <div className="grid gap-5">
            <StackedBar label="Active affiliates by tier" parts={stats.byTier.map((t) => ({ label: TIER_LABEL[t.key], value: t.count, color: TIER_COLOR[t.key] }))} />
            <p className="sec text-[13px]">Nano creators bring volume through share links. Micro, Mid, Macro and Mega bring reach. The target is 15,000 active affiliates.</p>
            <Link to="/commission" className={buttonClass("outline", "sm") + " justify-self-start"}>See commission tiers</Link>
          </div>
        </Panel>
      </Grid>

      <Panel title="Activity" icon={Clock} pad={false} hint="Every change in the demo is logged" tour="overview-activity">
        <ActivityList items={activity} />
      </Panel>
    </div>
  </>
}
