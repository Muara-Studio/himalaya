// Activity log views. Every mutation writes one entry (who, what, when).
// <ActivityList items /> for a list you already queried; <RecordActivity targetId /> for one record.
import { useGql } from "@/gql/client"
import { ACTIVITY_FIELDS } from "@/gql/fragments"
import type { Activity } from "@/gql/types"
import { date, timeAgo } from "@/lib/format"
import { EmptyState } from "@/components/ui"
import { Clock } from "@/components/icons"

export function ActivityList({ items, empty = "No activity yet." }: { items: Activity[]; empty?: string }) {
  if (!items.length) return <EmptyState icon={Clock} title={empty} />
  return <ul className="hcf-activity">
    {items.map((a) => <li key={a.id}>
      <span><strong className="font-medium">{a.actor}</strong> <span className="sec">{lower(a.action)}</span>{a.detail && <span className="sec">. {a.detail}</span>}</span>
      <small title={date(a.at)}>{timeAgo(a.at)}</small>
    </li>)}
  </ul>
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

const QUERY = `query RecordActivity($id: ID!) { activity(limit: 30, targetId: $id) { ...ActivityFields } } ${ACTIVITY_FIELDS}`

export function RecordActivity({ targetId }: { targetId: string }) {
  const { data } = useGql<{ activity: Activity[] }>(QUERY, { id: targetId })
  return <ActivityList items={data?.activity ?? []} empty="No changes to this record in the demo yet." />
}
