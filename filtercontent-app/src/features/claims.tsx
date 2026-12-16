// Shared creator-claim pieces (16 Dec 2026): status pill, lock countdown, evidence thumbnails and drawer,
// the claim drawer (side-by-side conflict view and the Himalaya team's decision), the register dialog, and the PoC banner.
import { useState, type ReactNode } from "react"
import { CircleCheck, External, Scale, Upload } from "@/components/icons"
import { Button, buttonClass, DetailList, Dialog, Drawer, Field, Input, Loading, Notice, Pill, Select, Checkbox, Truncate, toast, type Tone } from "@/components/ui"
import { RecordActivity } from "@/features/activity"
import { completeStep } from "@/features/guide"
import { getAgency, useRole } from "@/app/role"
import { useGql, useGqlMutation } from "@/gql/client"
import { CLAIM_FIELDS } from "@/gql/fragments"
import type { Claim, ClaimDecision, ClaimStatus, Evidence, EvidenceKind } from "@/gql/types"
import { gapLabel, LOCK_DAYS, lockLabel, lockState } from "@/lib/claims"
import { downscaleImage } from "@/lib/image"
import { dateTime } from "@/lib/format"
import { AGENCIES } from "@/store/seed"

export const CLAIM_STATUS_LABEL: Record<ClaimStatus, string> = { CLAIMED: "Claimed", CONFLICT: "Conflict", RELEASED: "Released", EXPIRED: "Expired" }
const CLAIM_TONE: Record<ClaimStatus, Tone> = { CLAIMED: "success", CONFLICT: "danger", RELEASED: "neutral", EXPIRED: "warning" }
export const EVIDENCE_LABEL: Record<EvidenceKind, string> = { CHAT: "Outreach chat", SAMPLE_APPROVAL: "Sample approval" }
export const DECISION_LABEL: Record<ClaimDecision, string> = { KEEP_FIRST: "Kept the first claim", TRANSFER: "Transferred", RELEASE: "Released" }
export const RULE_LINE = "The first agency to register a Shopee username and add the creator to its Targeted Campaign owns that creator's commission."
export const LOCK_LINE = `A claimed creator with no video and no sale within ${LOCK_DAYS} days becomes Expired. Another agency can claim them then.`
export const CAMPAIGN_LINE = "Each agency runs its own Targeted Campaign in Shopee AMS, so its sales report stays separate."

export const ClaimStatusPill = ({ status }: { status: ClaimStatus }) => <Pill tone={CLAIM_TONE[status]}>{CLAIM_STATUS_LABEL[status]}</Pill>

/** Status with the line under it: the conflict note, the lock countdown, or when it ended. */
export function ClaimStatusCell({ c }: { c: Claim }) {
  const sub = c.status === "CONFLICT" ? c.conflictNote
    : c.status === "CLAIMED" ? lockLabel(lockState(c, Date.now()))
    : c.status === "EXPIRED" ? `No video or sale in ${LOCK_DAYS} days`
    : c.resolution ? DECISION_LABEL[c.resolution.decision] : ""
  return <div className="grid gap-0.5 justify-items-start min-w-0 max-w-[240px]">
    <ClaimStatusPill status={c.status} />
    {sub && <Truncate as="small" className={"text-xs max-w-full " + (c.status === "CONFLICT" ? "text-danger" : "muted")} text={sub} />}
    {c.status === "CLAIMED" && c.openConflicts > 0 && <small className="text-xs text-danger">Contested by a later claim</small>}
  </div>
}

export const CampaignPill = ({ c }: { c: Pick<Claim, "targetedCampaign"> }) => c.targetedCampaign ? <Pill tone="brand">Added</Pill> : <Pill tone="warning">Not yet</Pill>

/** Agencies see only their own evidence; the Himalaya team sees all. */
export const canSeeEvidence = (c: Pick<Claim, "agency">, role: string) => role === "TEAM" || c.agency === getAgency().name

export function EvidenceThumbs({ items, onOpen, large, hidden }: { items: Evidence[]; onOpen: (e: Evidence) => void; large?: boolean; hidden?: boolean }) {
  if (hidden) return <span className="muted text-xs whitespace-nowrap">{items.length ? `${items.length} private` : "None"}</span>
  if (!items.length) return <span className="muted text-xs whitespace-nowrap">None yet</span>
  return <span className="hcf-thumbs">
    {items.slice(0, 3).map((e) => <button key={e.id} type="button" className={"hcf-thumb" + (large ? " is-lg" : "")} onClick={(ev) => { ev.stopPropagation(); onOpen(e) }} aria-label={`Open evidence: ${EVIDENCE_LABEL[e.kind]}`} title={EVIDENCE_LABEL[e.kind]}>
      <img src={e.dataUrl} alt="" loading="lazy" />
    </button>)}
    {items.length > 3 && <span className="muted text-xs num">+{items.length - 3}</span>}
  </span>
}

export function EvidenceDrawer({ item, onClose }: { item: (Evidence & { handle?: string }) | null; onClose: () => void }) {
  return <Drawer open={!!item} onClose={onClose} title={item ? EVIDENCE_LABEL[item.kind] : "Evidence"} subtitle={item?.handle ? `@${item.handle}` : undefined}>
    {item && <>
      <div className="hcf-evidence-full"><img src={item.dataUrl} alt={`${EVIDENCE_LABEL[item.kind]}, ${item.fileName}`} /></div>
      <DetailList items={[["File", <Truncate text={item.fileName} />], ["Added by", item.addedBy], ["Added", dateTime(item.addedAt)]]} />
      <p className="sec text-[13px]">Kept in this browser as a small copy. Nothing is uploaded.</p>
    </>}
  </Drawer>
}

/** Pick an image, downscale it, and hand back the dataURL. */
export function EvidencePicker({ onPick, label = "Add evidence", busy }: { onPick: (kind: EvidenceKind, fileName: string, dataUrl: string) => void | Promise<void>; label?: string; busy?: boolean }) {
  const [kind, setKind] = useState<EvidenceKind>("CHAT")
  const [error, setError] = useState("")
  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError("")
    try { await onPick(kind, file.name, await downscaleImage(file)) } catch (e) { setError(e instanceof Error ? e.message : "This image could not be read.") }
  }
  return <div className="grid gap-2">
    <div className="flex flex-wrap items-end gap-2">
      <Select label="Evidence type" value={kind} onChange={(e) => setKind(e.target.value as EvidenceKind)} className="w-[190px]">
        <option value="CHAT">Outreach chat screenshot</option><option value="SAMPLE_APPROVAL">Sample approval</option>
      </Select>
      <label className={buttonClass("outline", "sm") + " hcf-file-btn"} aria-disabled={busy}>
        <Upload size={15} />{label}
        <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={label} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = "" }} disabled={busy} />
      </label>
    </div>
    {error && <Notice tone="danger">{error}</Notice>}
  </div>
}

// ---------- claim drawer ----------
const CLAIM_QUERY = /* GraphQL */ `
  query ClaimDetail($id: ID!) {
    claim(id: $id) { ...ClaimFields first { ...ClaimFields } rivals { ...ClaimFields } }
  }
  ${CLAIM_FIELDS}
`
const RESOLVE = `mutation Resolve($id: ID!, $decision: ClaimDecision!, $note: String) { resolveClaim(id: $id, decision: $decision, note: $note) { id status } }`
const EVIDENCE = `mutation Evidence($id: ID!, $kind: EvidenceKind!, $fileName: String!, $dataUrl: String!) { addClaimEvidence(id: $id, kind: $kind, fileName: $fileName, dataUrl: $dataUrl) { id } }`
const TARGETED = `mutation Targeted($id: ID!) { markTargetedCampaign(id: $id) { id } }`

type Detail = Claim & { first: Claim | null; rivals: Claim[] }

export function ClaimDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const role = useRole()
  const { data, isLoading } = useGql<{ claim: Detail | null }>(CLAIM_QUERY, { id: id ?? "" }, { enabled: !!id })
  const resolve = useGqlMutation(RESOLVE)
  const addEvidence = useGqlMutation(EVIDENCE)
  const targeted = useGqlMutation(TARGETED)
  const [note, setNote] = useState("")
  const [evidence, setEvidence] = useState<(Evidence & { handle?: string }) | null>(null)
  const c = data?.claim
  const first = c?.first ?? null
  const isTeam = role === "TEAM"
  const mine = !!c && role === "DESHA" && c.agency === getAgency().name
  const open = c?.status === "CONFLICT" && !!first

  const doResolve = async (decision: ClaimDecision) => {
    if (!c || !first) return
    await resolve.mutateAsync({ id: c.id, decision, note: note.trim() || null })
    completeStep("team.resolve-claim")
    toast(decision === "KEEP_FIRST" ? `Kept ${first.agency}'s claim on @${c.handle}` : decision === "TRANSFER" ? `@${c.handle} now belongs to ${c.agency}` : `Released @${c.handle} for any agency`)
    setNote("")
    onClose()
  }
  const pickEvidence = async (kind: EvidenceKind, fileName: string, dataUrl: string) => {
    if (!c) return
    await addEvidence.mutateAsync({ id: c.id, kind, fileName, dataUrl })
    toast("Evidence added to the claim")
  }

  const footer = open && isTeam ? <>
    <Button onClick={() => doResolve("RELEASE")} disabled={resolve.isPending}>Release</Button>
    <Button onClick={() => doResolve("KEEP_FIRST")} disabled={resolve.isPending} variant={c!.suggestion === "KEEP_FIRST" ? "primary" : "outline"}>Keep the first</Button>
    <Button onClick={() => doResolve("TRANSFER")} disabled={resolve.isPending} variant={c!.suggestion === "TRANSFER" ? "primary" : "outline"} aria-label={`Transfer to ${c!.agency}`} title={`Transfer to ${c!.agency}`}>Transfer</Button>
  </> : undefined

  return <>
    <Drawer open={!!id} onClose={onClose} title={c ? `@${c.handle}` : "Claim"} subtitle={c ? (c.conflictNote ?? `${c.agency}, ${CLAIM_STATUS_LABEL[c.status].toLowerCase()}`) : undefined} footer={footer}>
      {isLoading || !c ? <Loading /> : <>
        <div className="flex flex-wrap gap-2 items-center"><ClaimStatusPill status={c.status} /><CampaignPill c={c} />
          <a href={c.profileUrl} target="_blank" rel="noreferrer noopener" className="sec text-[13px] inline-flex items-center gap-1 hover:text-brand">Shopee profile<External size={14} /></a>
        </div>

        {open && first && <section className="grid gap-3" aria-label="Compare the two claims">
          <h3 className="hcf-section-title !mb-0">Compare the claims</h3>
          <div className="hcf-compare">
            <ClaimCard label={first.claimedAt <= c.claimedAt ? "First claim" : "Current holder"} c={first} winner={c.suggestion === "KEEP_FIRST"} onEvidence={setEvidence} />
            <ClaimCard label="Later claim" c={c} winner={c.suggestion === "TRANSFER"} onEvidence={setEvidence} />
          </div>
          <p className="sec text-[13px]">{first.claimedAt <= c.claimedAt ? first.agency : c.agency} claimed {gapLabel(first.claimedAt, c.claimedAt)} earlier.</p>
          <Notice>
            <strong className="font-medium text-ink">Rule: </strong>{RULE_LINE}{" "}
            {c.suggestion === "TRANSFER"
              ? `${first.agency} has not added the creator to its Targeted Campaign. ${c.agency} has. The rule points to a transfer.`
              : `The rule points to keeping ${first.agency}'s claim.`}
          </Notice>
          {isTeam
            ? <Field label="Note (optional)" hint="Both agencies see it in the activity log.">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: chat screenshot dated before the other claim" />
              </Field>
            : <Notice>The Himalaya team decides: keep the first, transfer, or release.</Notice>}
          {resolve.error && <Notice tone="danger">{resolve.error.message}</Notice>}
        </section>}

        {!open && <section>
          <h3 className="hcf-section-title">Claim</h3>
          <DetailList items={[
            ["Agency", c.agency],
            ["Claimed", dateTime(c.claimedAt)],
            ["Targeted Campaign", c.targetedCampaign ? `Added ${dateTime(c.targetedAt)}` : "Not yet"],
            ["Lock", c.status === "CLAIMED" ? lockLabel(lockState(c, Date.now())) : c.status === "EXPIRED" ? `Expired ${dateTime(c.endedAt)}` : c.endedAt ? `Ended ${dateTime(c.endedAt)}` : ""],
            ...(c.resolution ? [["Decision", `${DECISION_LABEL[c.resolution.decision]} by ${c.resolution.by}, ${dateTime(c.resolution.at)}${c.resolution.note ? `. ${c.resolution.note}` : ""}`] as [string, string]] : []),
          ]} />
        </section>}

        <section className="grid gap-2">
          <h3 className="hcf-section-title !mb-0">Evidence</h3>
          <EvidenceThumbs items={c.evidence} onOpen={(e) => setEvidence({ ...e, handle: c.handle })} large hidden={!canSeeEvidence(c, role)} />
          {(isTeam || mine) && c.status !== "RELEASED" && c.status !== "EXPIRED" && <EvidencePicker onPick={pickEvidence} busy={addEvidence.isPending} />}
          {addEvidence.error && <Notice tone="danger">{addEvidence.error.message}</Notice>}
        </section>

        {(isTeam || mine) && !c.targetedCampaign && (c.status === "CLAIMED" || c.status === "CONFLICT") && <section className="grid gap-2">
          <p className="sec text-[13px]">Not in {c.agency}'s Targeted Campaign yet. Ownership needs both: the first claim and the campaign.</p>
          <Button size="sm" className="justify-self-start" icon={CircleCheck} onClick={async () => { await targeted.mutateAsync({ id: c.id }); toast(`@${c.handle} added to the Targeted Campaign`) }} disabled={targeted.isPending}>Mark added to the Targeted Campaign</Button>
        </section>}

        {c.rivals.length > 0 && <section className="grid gap-2">
          <h3 className="hcf-section-title !mb-0">Every claim on @{c.handle}</h3>
          <ul className="hcf-activity rounded-[12px] border border-line">
            {[...c.rivals, c].sort((a, b) => a.claimedAt.localeCompare(b.claimedAt)).map((r) => <li key={r.id}>
              <span className="min-w-0"><strong className="font-medium">{r.agency}</strong> <span className="sec">{dateTime(r.claimedAt)}</span></span>
              <ClaimStatusPill status={r.status} />
            </li>)}
          </ul>
        </section>}

        <section>
          <h3 className="hcf-section-title">Activity</h3>
          <div className="rounded-[12px] border border-line overflow-hidden"><RecordActivity targetId={c.id} /></div>
        </section>
      </>}
    </Drawer>
    <EvidenceDrawer item={evidence} onClose={() => setEvidence(null)} />
  </>
}

function ClaimCard({ label, c, winner, onEvidence }: { label: string; c: Claim; winner: boolean; onEvidence: (e: Evidence & { handle?: string }) => void }) {
  const role = useRole()
  return <div className={"hcf-card" + (winner ? " is-winner" : "")}>
    <span className="flex items-center justify-between gap-2"><small className="muted text-xs">{label}</small>{winner && <Pill tone="brand">Rule</Pill>}</span>
    <Truncate as="strong" className="font-semibold" text={c.agency} />
    <span className="text-[13px] num">{dateTime(c.claimedAt)}</span>
    <span className="flex items-center gap-2 text-[13px]"><span className="sec">Campaign</span><CampaignPill c={c} /></span>
    <EvidenceThumbs items={c.evidence} onOpen={(e) => onEvidence({ ...e, handle: c.handle })} hidden={!canSeeEvidence(c, role)} />
  </div>
}

// ---------- register a claim ----------
const CLAIM = `mutation Claim($handle: String!, $agency: String, $targetedCampaign: Boolean, $profileUrl: String, $evidence: EvidenceInput) {
  claimCreator(handle: $handle, agency: $agency, targetedCampaign: $targetedCampaign, profileUrl: $profileUrl, evidence: $evidence) { id handle status conflictNote }
}`

export function ClaimDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: (id: string) => void }) {
  const role = useRole()
  const claim = useGqlMutation<{ claimCreator: { id: string; handle: string; status: ClaimStatus; conflictNote: string | null } }>(CLAIM)
  const [handle, setHandle] = useState("")
  const [agency, setAgencyName] = useState(AGENCIES[0].name)
  const [inCampaign, setInCampaign] = useState(true)
  const [ev, setEv] = useState<{ kind: EvidenceKind; fileName: string; dataUrl: string } | null>(null)
  const who = role === "DESHA" ? getAgency().name : agency
  const clean = handle.trim().replace(/^@/, "").toLowerCase()

  const submit = async () => {
    const res = await claim.mutateAsync({ handle: clean, agency: role === "DESHA" ? null : agency, targetedCampaign: inCampaign, evidence: ev })
    const c = res.claimCreator
    toast(c.status === "CONFLICT" ? `@${c.handle}: ${c.conflictNote}` : `${who} claimed @${c.handle}`)
    setHandle(""); setEv(null); setInCampaign(true)
    onDone?.(c.id)
    onClose()
  }

  return <Dialog open={open} onClose={onClose} title="Register a claim"
    footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} disabled={!clean || claim.isPending}>Register claim</Button></>}>
    <p className="sec text-[13px]">{RULE_LINE} The claim time is now.</p>
    <Field label="Shopee username" hint={clean ? `Profile: shopee.co.id/${clean}` : "Without the @."}>
      <Input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="dewi.wulandari" autoComplete="off" />
    </Field>
    {role === "DESHA"
      ? <p className="text-[13px]"><span className="sec">Agency: </span><strong className="font-medium">{who}</strong></p>
      : <Select label="Agency" value={agency} onChange={(e) => setAgencyName(e.target.value)}>{AGENCIES.map((a) => <option key={a.id}>{a.name}</option>)}</Select>}
    <Checkbox label={`Added to ${who}'s Targeted Campaign`} checked={inCampaign} onChange={(e) => setInCampaign(e.target.checked)} />
    <div className="grid gap-2">
      <EvidencePicker label={ev ? "Change image" : "Add evidence"} onPick={(kind, fileName, dataUrl) => setEv({ kind, fileName, dataUrl })} />
      {ev && <span className="flex items-center gap-2 text-[13px]"><span className="hcf-thumb"><img src={ev.dataUrl} alt="" /></span><Truncate text={`${EVIDENCE_LABEL[ev.kind]}, ${ev.fileName}`} /></span>}
    </div>
    {claim.error && <Notice tone="danger">{claim.error.message}</Notice>}
  </Dialog>
}

/** The proof-of-concept banner on the agency pages. */
export function PocBanner() {
  return <Notice tone="warning"><strong className="font-semibold">Planned feature.</strong> This is a proof of concept: in the live system each agency signs in to its own dashboard at himalaya.albarsha.group. Here the link opens a demo view with sample data.</Notice>
}

export const Rule = ({ icon: Icon = Scale, children }: { icon?: typeof Scale; children: ReactNode }) =>
  <p className="sec text-[13px] flex gap-2 items-start"><Icon size={16} className="text-brand flex-none mt-0.5" /><span>{children}</span></p>

