// Shared affiliate pieces: status and tier pills, the check icons, and the record drawer (used by Database and Monthly list).
import { Link } from "@tanstack/react-router"
import { CircleCheck, CircleX } from "@/components/icons"
import { useState } from "react"
import { Button, DetailList, Dialog, Drawer, Field, Loading, Notice, Pill, Proposed, Select, toast, type Tone } from "@/components/ui"
import { useGql, useGqlMutation } from "@/gql/client"
import { AFFILIATE_FIELDS } from "@/gql/fragments"
import type { Affiliate, AffiliateStatus } from "@/gql/types"
import { date, followers as fmtFollowers, monthLabel, num, PLATFORM_LABEL, rupiah, STATUS_LABEL, TIER_LABEL, TIER_RANGE } from "@/lib/format"
import { completeStep } from "@/features/guide"
import { useRole } from "@/app/role"
import { RecordActivity } from "./activity"

const STATUS_TONE: Record<AffiliateStatus, Tone> = { WAITING: "warning", APPROVED: "brand", ACTIVE: "success", REJECTED: "danger" }
export const StatusPill = ({ status }: { status: AffiliateStatus }) => <Pill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Pill>

type CheckFields = Pick<Affiliate, "followersVerified" | "duplicateOf" | "affiliateCenter"> & { claimedBy?: Affiliate["claimedBy"] }
/** "Claimed by Agency B (sample) on 3 Dec 2026" from the claims table, or the plain duplicate text. */
export const duplicateText = (a: CheckFields) => a.claimedBy ? `Claimed by ${a.claimedBy.agency} on ${date(a.claimedBy.claimedAt)}` : "Duplicate across agencies"

export function RowChecks({ a }: { a: CheckFields }) {
  const items = [
    { ok: a.followersVerified, yes: "Followers verified", no: "Followers not verified" },
    { ok: !a.duplicateOf, yes: "No earlier claim by another agency", no: duplicateText(a) },
    { ok: a.affiliateCenter, yes: "Affiliate Center access", no: "No Affiliate Center access" },
  ]
  return <span className="hcf-check-icons" role="list" aria-label="Automatic checks">
    {items.map((i) => <span key={i.yes} role="listitem" className={i.ok ? "is-pass" : "is-fail"} title={i.ok ? i.yes : i.no} aria-label={i.ok ? i.yes : i.no}>
      {i.ok ? <CircleCheck size={15} /> : <CircleX size={15} />}
    </span>)}
  </span>
}

export const checkProblems = (a: CheckFields) =>
  [!a.followersVerified && "Followers not verified", a.duplicateOf && duplicateText(a), !a.affiliateCenter && "No Affiliate Center access"].filter(Boolean) as string[]

const QUERY = /* GraphQL */ `
  query AffiliateDetail($id: ID!) {
    affiliate(id: $id) {
      ...AffiliateFields
      duplicate { id handle agency status }
      videos { id fileName score status }
      sampleRequests { id status skus route }
    }
  }
  ${AFFILIATE_FIELDS}
`
const DECIDE = `mutation Decide($ids: [ID!]!, $decision: Decision!, $reason: String) { decideAffiliates(ids: $ids, decision: $decision, reason: $reason) { id status } }`

type Detail = Affiliate & {
  duplicate: { id: string; handle: string; agency: string; status: AffiliateStatus } | null
  videos: { id: string; fileName: string; score: number; status: string }[]
  sampleRequests: { id: string; status: string; skus: string[]; route: string }[]
}

/** The record drawer. Pass the id to open it, null to close. onReject opens your reject dialog (the reason is required). */
export function AffiliateDrawer({ id, onClose, onReject }: { id: string | null; onClose: () => void; onReject?: (id: string) => void }) {
  const role = useRole()
  const { data, isLoading } = useGql<{ affiliate: Detail | null }>(QUERY, { id: id ?? "" }, { enabled: !!id })
  const decide = useGqlMutation(DECIDE)
  const a = data?.affiliate
  const canDecide = role === "TEAM" && a && (a.status === "WAITING")

  const approve = async () => {
    if (!a) return
    await decide.mutateAsync({ ids: [a.id], decision: "APPROVE" })
    completeStep("team.decide")
    toast(`Approved @${a.handle}`)
  }

  return <Drawer open={!!id} onClose={onClose} title={a ? a.name : "Affiliate"} subtitle={a ? `@${a.handle}` : undefined}
    footer={canDecide ? <>
      <Button variant="danger" onClick={() => onReject?.(a!.id)} disabled={!onReject}>Reject</Button>
      <Button variant="primary" onClick={approve} disabled={decide.isPending}>Approve</Button>
    </> : undefined}>
    {isLoading || !a ? <Loading /> : <>
      <div className="flex flex-wrap gap-2"><StatusPill status={a.status} /><Pill tone="brand">{TIER_LABEL[a.tier]}</Pill><Pill>{PLATFORM_LABEL[a.platform]}</Pill></div>
      <section>
        <h3 className="hcf-section-title">Record</h3>
        <DetailList items={[
          ["Followers", <span className="num">{num(a.followers)}{a.followers >= 10000 ? ` (${fmtFollowers(a.followers)})` : ""}</span>],
          ["Tier", `${TIER_LABEL[a.tier]}, ${TIER_RANGE[a.tier].replace(/^U/, "u").replace(/^O/, "o")} followers`],
          ["Commission", <span className="inline-flex items-center gap-2"><span className="num">{a.commissionRate}%</span>{a.tier === "NANO" ? <span className="muted text-xs">Current, 10% for a bundle</span> : <Proposed />}</span>],
          ["Agency", a.agency],
          ...(a.source ? [["Source", a.source] as [string, string]] : []),
          ["City", a.city || "Not given"],
          ["Listed in", monthLabel(a.submittedMonth)],
          ["GMV, 30 days", a.status === "ACTIVE" ? <span className="num">{rupiah(a.gmv)} from {num(a.orders)} orders</span> : "No sales yet"],
          ["Last sale", a.lastSaleDate ? date(a.lastSaleDate) : "No sales yet"],
          ["Samples received", <span className="num">{a.samplesSent} SKUs</span>],
          ...(a.decidedBy ? [["Decision", `${STATUS_LABEL[a.status]} by ${a.decidedBy}, ${date(a.decidedAt)}`] as [string, string]] : []),
          ...(a.decisionReason ? [["Reason", a.decisionReason] as [string, string]] : []),
        ]} />
      </section>
      <section>
        <h3 className="hcf-section-title">Automatic checks</h3>
        <ul className="hcf-checks">
          <CheckRow ok={a.followersVerified} yes="Followers verified against the platform data" no="Followers could not be verified" />
          <CheckRow ok={!a.duplicateOf} yes="No earlier claim by another agency" no={a.claimedBy ? <>{duplicateText(a)}. <Link to="/claims" search={{ open: a.claimedBy.claimId, agency: "all" } as never} className="text-brand">See the claim</Link></> : a.duplicate ? <>Same creator as <b>@{a.duplicate.handle}</b>, listed by {a.duplicate.agency}</> : "Duplicate across agencies"} />
          <CheckRow ok={a.affiliateCenter} yes="Has Shopee Affiliate Center access" no="No Affiliate Center access, so no Seller Center samples" />
        </ul>
      </section>
      {(a.videos.length > 0 || a.sampleRequests.length > 0) && <section className="grid gap-2">
        <h3 className="hcf-section-title !mb-0">Content and samples</h3>
        {a.videos.length > 0 && <Link to="/videos" className="sec hover:text-brand">{a.videos.length} {a.videos.length === 1 ? "video" : "videos"} checked, best score {Math.max(...a.videos.map((v) => v.score))}</Link>}
        {a.sampleRequests.length > 0 && <Link to="/samples" className="sec hover:text-brand">{a.sampleRequests.length} sample {a.sampleRequests.length === 1 ? "request" : "requests"}</Link>}
      </section>}
      <section>
        <h3 className="hcf-section-title">Activity</h3>
        <div className="rounded-[12px] border border-line overflow-hidden"><RecordActivity targetId={a.id} /></div>
      </section>
    </>}
  </Drawer>
}

function CheckRow({ ok, yes, no }: { ok: boolean; yes: React.ReactNode; no: React.ReactNode }) {
  return <li>{ok ? <CircleCheck size={18} className="is-pass" /> : <CircleX size={18} className="is-fail" />}<span>{ok ? yes : no}</span></li>
}

export const REJECT_REASONS = [
  "Followers could not be verified",
  "Already listed by another agency",
  "No Affiliate Center access",
  "Content does not fit the brand",
  "Other",
]

/** Reject one or more names with a reason. Desha 17 sees the reason. */
export function RejectDialog({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone?: () => void }) {
  const decide = useGqlMutation(DECIDE)
  const [reason, setReason] = useState(REJECT_REASONS[0])
  const [note, setNote] = useState("")
  const full = reason === "Other" ? note.trim() : note.trim() ? `${reason}. ${note.trim()}` : reason
  const submit = async () => {
    await decide.mutateAsync({ ids, decision: "REJECT", reason: full })
    completeStep("team.decide")
    toast(`Rejected ${num(ids.length)} ${ids.length === 1 ? "name" : "names"}. Desha 17 sees the reason.`)
    onDone?.()
    onClose()
  }
  return <Dialog open={ids.length > 0} onClose={onClose} title={`Reject ${num(ids.length)} ${ids.length === 1 ? "name" : "names"}`}
    footer={<><Button onClick={onClose}>Cancel</Button><Button variant="danger" onClick={submit} disabled={!full || decide.isPending}>Reject</Button></>}>
    <Select label="Reason" value={reason} onChange={(e) => setReason(e.target.value)}>{REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}</Select>
    <Field label={reason === "Other" ? "Reason for Desha 17" : "Note for Desha 17 (optional)"}>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: send the follower screenshot again next month." />
    </Field>
    {decide.error && <Notice tone="danger">{decide.error.message}</Notice>}
  </Dialog>
}
