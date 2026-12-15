// The "Check a video" flow, shared by #/videos (team) and #/creator/upload (creator, simpler).
// Results update while typing (runChecks in the browser); Save stores the result with the checkVideo mutation.
import { useEffect, useMemo, useState } from "react"
import { keepPreviousData } from "@tanstack/react-query"
import { CircleCheck, ListCheck, Video as VideoIcon, X } from "@/components/icons"
import { Button, Field, Grid, Panel, Pill, SearchInput, Switch, toast } from "@/components/ui"
import { useGql, useGqlMutation } from "@/gql/client"
import type { Tier, VideoStatus } from "@/gql/types"
import { runChecks } from "@/lib/checks"
import type { SampleVideo } from "@/lib/samples"
import { followers, TIER_LABEL } from "@/lib/format"
import { PRODUCTS } from "@/store/products"
import type { Platform } from "@/store/types"
import { pickFile, pickSample, rememberFile, type PickedVideo } from "./files"
import { CheckList, LinkFields, ScoreCard, VideoPicker } from "./parts"

const CHECK = /* GraphQL */ `mutation CheckVideo($input: VideoInput!) { checkVideo(input: $input) { id score status fileName } }`

export interface SavedVideo { id: string; score: number; status: VideoStatus; fileName: string }
type Who = { id: string; handle: string; name: string; tier: Tier; followers?: number }

export function VideoChecker({ variant, platform, affiliateId, onSaved, tour }: {
  variant: "team" | "creator"
  platform: Platform
  /** Creator variant: the creator the video belongs to. */
  affiliateId?: string | null
  onSaved?: (v: SavedVideo) => void
  tour?: string
}) {
  const [picked, setPicked] = useState<PickedVideo | null>(null)
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState<string | null>(null)
  const [caption, setCaption] = useState("")
  const [link, setLink] = useState("")
  const [tiktokLink, setTiktokLink] = useState("")
  const [commercial, setCommercial] = useState(false)
  const [who, setWho] = useState<Who | null>(null)
  const [sent, setSent] = useState(false)
  useEffect(() => setSent(false), [picked, caption, link, tiktokLink, commercial])
  const save = useGqlMutation<{ checkVideo: SavedVideo }>(CHECK)

  const live = useMemo(() => runChecks({
    durationSec: picked?.info.durationSec ?? 0, width: picked?.info.width ?? 0, height: picked?.info.height ?? 0,
    caption, platform, link, tiktokLink: platform === "BOTH" ? tiktokLink : null, commercialToggle: commercial,
  }, PRODUCTS), [picked, caption, platform, link, tiktokLink, commercial])

  const read = async (job: Promise<PickedVideo>, sample?: SampleVideo) => {
    setReading(true); setReadError(null)
    try {
      const next = await job
      setPicked(next)
      if (sample) {
        // Samples come with a caption and link written to show one result each.
        setCaption(sample.caption)
        setCommercial(sample.commercialToggle)
        const isTiktok = /tiktok\.com/i.test(sample.link)
        if (platform === "BOTH" && isTiktok) setTiktokLink(sample.link)
        else setLink(sample.link)
      }
    } catch (e) {
      setReadError(e instanceof Error ? e.message : "This file could not be read as a video.")
    } finally { setReading(false) }
  }

  const reset = () => { setPicked(null); setCaption(""); setLink(""); setTiktokLink(""); setCommercial(false); setReadError(null); setWho(null) }

  const submit = async () => {
    if (!picked) return
    try {
      const res = await save.mutateAsync({ input: {
        affiliateId: variant === "creator" ? affiliateId ?? null : who?.id ?? null,
        fileName: picked.fileName, durationSec: picked.info.durationSec, width: picked.info.width, height: picked.info.height,
        frames: picked.info.frames.filter(Boolean), caption, platform, link: link.trim(),
        tiktokLink: platform === "BOTH" ? tiktokLink.trim() : null, commercialToggle: commercial,
      } })
      rememberFile(res.checkVideo.id, picked.url)
      toast(variant === "creator" ? "Video sent. Your score is saved." : `Saved to the queue: score ${res.checkVideo.score}%`)
      onSaved?.(res.checkVideo)
      if (variant === "team") reset()
      else setSent(true)
    } catch (e) {
      toast(e instanceof Error ? e.message : "The result could not be saved.")
    }
  }

  const team = variant === "team"
  const form = <div className="vf-form">
    <VideoPicker picked={picked} reading={reading} error={readError} compact={!team}
      onFile={(f) => read(pickFile(f))} onSample={(s) => read(pickSample(s), s)} />
    {team && <AffiliatePicker value={who} onChange={setWho} />}
    <Field label="Caption" hint={team ? "Paste the caption as posted. Hashtags, mention, restricted words and the ad label are read from it." : "Paste your caption as you will post it."}>
      <textarea value={caption} onChange={(e) => setCaption(e.target.value)} name="caption" placeholder="Your caption with #himalayaid, the variant hashtag and @himalayaid" />
    </Field>
    <LinkFields platform={platform} link={link} tiktokLink={tiktokLink} onLink={setLink} onTiktokLink={setTiktokLink} showHints />
    <Switch label="Commercial content label" hint="On when the post uses the platform's commercial content toggle. Counts as the ad label." checked={commercial} onChange={(e) => setCommercial(e.target.checked)} />
    <div className="vf-foot">
      <span className="muted text-xs">{picked ? (team ? (who ? `Saved for @${who.handle}` : "No creator chosen. You can still save.") : sent ? "Sent. Clear to check another video." : "Ready to send") : "Pick a video to save the result."}</span>
      <div className="flex gap-2">
        {(picked || caption || link) && <Button variant="ghost" onClick={reset}>Clear</Button>}
        <Button variant="primary" icon={CircleCheck} disabled={!picked || save.isPending || sent || (!team && !affiliateId)} onClick={submit}>{team ? "Save result" : sent ? "Sent" : "Send for review"}</Button>
      </div>
    </div>
  </div>

  const result = <div className="grid gap-4">
    <ScoreCard score={live.score} status={live.status} checks={live.checks} pending={!picked} />
    <CheckList checks={live.checks} caption={caption} pendingFile={!picked} label="Live check results" />
  </div>

  if (!team) return <div className="grid gap-3" data-tour={tour}>
    <div className="hcf-card">{form}</div>
    <div className="hcf-card" aria-live="polite"><h3 className="hcf-section-title">Your score</h3>{result}</div>
  </div>

  return <Grid cols={2}>
    <Panel title="Check a video" icon={VideoIcon} tour={tour} hint="Nothing leaves this browser">{form}</Panel>
    <Panel title="Live result" icon={ListCheck} hint="Updates as you type"><div aria-live="polite">{result}</div></Panel>
  </Grid>
}

const SEARCH = /* GraphQL */ `query PickAffiliate($search: String) { affiliates(search: $search, pageSize: 6) { total items { id handle name tier followers } } }`

/** Searchable creator picker (team variant). */
export function AffiliatePicker({ value, onChange }: { value: Who | null; onChange: (w: Who | null) => void }) {
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const { data } = useGql<{ affiliates: { total: number; items: Who[] } }>(SEARCH, { search: q.trim() }, { enabled: open, placeholderData: keepPreviousData })
  const items = data?.affiliates.items ?? []
  useEffect(() => setActive(0), [q])

  if (value) return <Field label="Creator">
    <div className="vf-chosen">
      <span className="min-w-0 flex items-center gap-2"><span className="hcf-trunc font-medium">@{value.handle}</span><Pill>{TIER_LABEL[value.tier]}</Pill></span>
      <Button size="sm" variant="ghost" icon={X} aria-label="Change creator" onClick={() => { onChange(null); setQ("") }} />
    </div>
  </Field>

  const choose = (w: Who) => { onChange(w); setOpen(false) }
  return <div className="vf-picker">
    <Field label="Creator" hint="Search the affiliate database by handle, name or city.">
      <SearchInput label="Search creators" value={q} placeholder="Search handle or name" role="combobox" aria-expanded={open} aria-controls="vf-aff-list" aria-autocomplete="list"
        onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(items.length - 1, i + 1)) }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)) }
          if (e.key === "Enter" && items[active]) { e.preventDefault(); choose(items[active]) }
          if (e.key === "Escape") setOpen(false)
        }} />
    </Field>
    {open && <div className="vf-picker-list" id="vf-aff-list" role="listbox">
      {items.length ? items.map((a, i) => <button key={a.id} type="button" role="option" aria-selected={i === active} data-active={i === active} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(a)}>
        <span className="min-w-0 grid"><span className="hcf-trunc font-medium">@{a.handle}</span><small className="hcf-trunc muted text-xs">{a.name}</small></span>
        <span className="flex items-center gap-2 flex-none"><small className="muted text-xs num">{followers(a.followers ?? 0)}</small><Pill>{TIER_LABEL[a.tier]}</Pill></span>
      </button>) : <div className="vf-picker-empty">{data ? "No creator matches." : "Searching…"}</div>}
    </div>}
  </div>
}

