// "Add @handle as a new creator" (17 Dec 2026): a small inline form in "Check a video" for a creator who is not in the
// database. It creates a WAITING record with source "Added from content check" (addCreator mutation, logged).
import { useState } from "react"
import { Plus, UserCheck } from "@/components/icons"
import { Button, Field, Input, Notice, Select, toast } from "@/components/ui"
import { useGqlMutation } from "@/gql/client"
import type { Tier } from "@/gql/types"
import { normHandle } from "@/lib/claims"
import { TIER_LABEL } from "@/lib/format"
import { AGENCIES, NO_AGENCY, tierFor } from "@/store/seed"
import type { Platform } from "@/store/types"

const ADD = /* GraphQL */ `mutation AddCreator($input: NewCreatorInput!) { addCreator(input: $input) { id handle name tier followers source } }`

export type NewCreator = { id: string; handle: string; name: string; tier: Tier; followers?: number; source?: string | null }
/** Choices in the order Thomas named them. Values are the agency names in the store. */
export const AGENCY_CHOICES = [...AGENCIES.map((a) => ({ value: a.name, label: a.name.replace(" (sample)", "") })), { value: NO_AGENCY, label: NO_AGENCY }]
export const validHandle = (h: string) => /^[a-z0-9._]{2,30}$/.test(normHandle(h))

/** The button that opens the form. */
export function AddCreatorButton({ handle, onClick }: { handle: string; onClick: () => void }) {
  return <Button size="sm" icon={Plus} onClick={onClick} data-add-creator={normHandle(handle)}>Add @{normHandle(handle)} as a new creator</Button>
}

export function NewCreatorForm({ handle: start, platform: startPlatform, onDone, onCancel }: {
  handle: string
  platform: Platform
  onDone: (who: NewCreator) => void
  onCancel: () => void
}) {
  const [handle, setHandle] = useState(normHandle(start))
  const [platform, setPlatform] = useState<Platform>(startPlatform)
  const [followers, setFollowers] = useState("")
  const [agency, setAgency] = useState(NO_AGENCY)
  const add = useGqlMutation<{ addCreator: NewCreator }>(ADD)
  const count = followers.trim() ? Number(followers.replace(/[.,\s]/g, "")) : null
  const tier: Tier = tierFor(count && count > 0 ? count : 0)
  const ok = validHandle(handle) && (count === null || (Number.isFinite(count) && count >= 0))

  const save = async () => {
    try {
      const res = await add.mutateAsync({ input: { handle: normHandle(handle), platform, followers: count, agency } })
      toast(`@${res.addCreator.handle} added. Waiting for approval.`)
      onDone(res.addCreator)
    } catch { /* the error shows below */ }
  }

  return <div className="vf-newcreator" role="group" aria-label="Add a new creator" data-new-creator-form>
    <strong className="text-[13px] font-semibold flex items-center gap-2"><UserCheck size={16} className="text-brand" />New creator</strong>
    <div className="vf-newcreator-grid">
      <Field label="Handle"><Input value={handle} onChange={(e) => setHandle(e.target.value)} name="new-handle" autoComplete="off" /></Field>
      <Select label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)} name="new-platform">
        <option value="SHOPEE">Shopee</option><option value="TIKTOK">TikTok</option><option value="BOTH">Shopee and TikTok</option>
      </Select>
      <Field label="Followers (optional)" hint={`Sets the tier: ${TIER_LABEL[tier]}.`}><Input value={followers} onChange={(e) => setFollowers(e.target.value)} inputMode="numeric" name="new-followers" placeholder="For example 24000" /></Field>
      <Select label="Agency" value={agency} onChange={(e) => setAgency(e.target.value)} name="new-agency">
        {AGENCY_CHOICES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
      </Select>
    </div>
    <small className="muted text-xs">The record starts as Waiting, with the source "Added from content check". The Himalaya team approves it in the monthly list.</small>
    {!validHandle(handle) && handle && <Notice tone="warning">Use 2 to 30 letters, numbers, dots or underscores.</Notice>}
    {add.error && <Notice tone="danger">{add.error.message}</Notice>}
    <div className="flex justify-end gap-2">
      <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      <Button variant="primary" icon={Plus} onClick={save} disabled={!ok || add.isPending}>Add creator</Button>
    </div>
  </div>
}
