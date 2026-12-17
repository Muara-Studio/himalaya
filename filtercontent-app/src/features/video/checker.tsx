// The "Check a video" flow, shared by #/videos (team) and #/creator/upload (creator, simpler).
// Link first: the link reader (built in, 17 Dec 2026) reads a TikTok or Shopee Video link and fills the creator, caption,
// length, frame size and the ad flag. The live result runs at once, without a file: length, vertical and resolution are
// scored "From TikTok" or "From Shopee". A file is optional: it adds the face tag and frames, and its values take over
// for the file checks. When the reader fails the manual flow stays: caption by hand, then the file.
// A creator who is not in the database can be added inline ("Add @handle as a new creator", 17 Dec 2026).
// Results update while typing (runChecks in the browser); "Check content" stores the result with the checkVideo mutation.
// The face detector (lib/face.ts, lazy) tags face or faceless from the file. It does not change the score.
import { useEffect, useMemo, useRef, useState } from "react"
import { keepPreviousData } from "@tanstack/react-query"
import { CircleCheck, ListCheck, Video as VideoIcon, X } from "@/components/icons"
import { Button, Field, Grid, Panel, Pill, SearchInput, Switch, toast } from "@/components/ui"
import { useGql, useGqlMutation } from "@/gql/client"
import type { Tier, VideoStatus } from "@/gql/types"
import { runChecks } from "@/lib/checks"
import { FILE_OPTIONAL_NOTE, metaOf } from "@/lib/link-reader"
import type { TiktokLookup } from "@/lib/tiktok"
import type { FaceTag, TiktokVideo } from "@/store/types"
import type { SampleVideo } from "@/lib/samples"
import { followers, TIER_LABEL } from "@/lib/format"
import { PRODUCTS } from "@/store/products"
import type { Platform } from "@/store/types"
import { pickFile, pickSample, rememberFile, type PickedVideo } from "./files"
import { CheckList, FaceTagRow, LinkFields, LinkLookup, ScoreCard, ShopeeLookup, VideoPicker, type FaceRun } from "./parts"
import { useTiktokLookup } from "./use-tiktok"
import { isRegisteredLink, useShopeeLookup } from "./use-shopee"
import { AddCreatorButton, NewCreatorForm, validHandle } from "./new-creator"

const CHECK = /* GraphQL */ `mutation CheckVideo($input: VideoInput!) { checkVideo(input: $input) { id score status fileName } }`
const BY_HANDLE = /* GraphQL */ `query ByHandle($handle: String!) { affiliateByHandle(handle: $handle) { id handle name tier followers } }`
const FACE_WAIT_MS = 10000

/** The oEmbed answer as stored on the video. Nothing while idle or loading. */
const toTiktokVideo = (l: TiktokLookup): TiktokVideo | null =>
  l.state === "FOUND" ? { state: "FOUND", handle: l.handle || null, authorName: l.authorName || null, thumbnailUrl: l.thumbnailUrl || null }
  : l.state === "LIMITED" || l.state === "FAILED" ? { state: l.state, handle: null, authorName: null, thumbnailUrl: null } : null

export interface SavedVideo { id: string; score: number; status: VideoStatus; fileName: string }
type Who = { id: string; handle: string; name: string; tier: Tier; followers?: number }

export function VideoChecker({ variant, platform, affiliateId, creatorHandle, onSaved, tour }: {
  variant: "team" | "creator"
  platform: Platform
  /** Creator variant: the creator the video belongs to. */
  affiliateId?: string | null
  /** Creator variant: the signed-in creator's handle, shown as the creator username. */
  creatorHandle?: string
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
  const [face, setFace] = useState<FaceRun>({ state: "idle" })
  const [waiting, setWaiting] = useState(false)
  const faceJob = useRef<Promise<FaceTag | null> | null>(null)
  useEffect(() => setSent(false), [picked, caption, link, tiktokLink, commercial])
  const save = useGqlMutation<{ checkVideo: SavedVideo }>(CHECK)

  // Link first: the TikTok link (TikTok tab, or the second link in Both) is looked up with oEmbed.
  const lookup = useTiktokLookup(platform === "TIKTOK" ? link : platform === "BOTH" ? tiktokLink : "")
  // The Shopee link (Shopee tab, or the first link in Both) goes through the link reader when one is set.
  const shopee = useShopeeLookup(platform === "TIKTOK" ? "" : link)
  const shopeeVideo = shopee.state === "FOUND" && shopee.reading.kind === "shopee-video" ? shopee.reading : null
  const [adding, setAdding] = useState<string | null>(null)
  const autoCaption = useRef("")
  const autoWho = useRef<string | null>(null)
  const readCaption = lookup.state === "FOUND" && lookup.title ? lookup.title : shopeeVideo?.caption ?? ""
  useEffect(() => {
    if (!readCaption) return
    // Fill the caption unless the person already wrote their own. It stays editable.
    setCaption((c) => (!c.trim() || c === autoCaption.current ? (autoCaption.current = readCaption) : c))
  }, [readCaption])
  // The link facts: TikTok first (TikTok tab, or the TikTok link in Both), then the Shopee Video reading.
  const linkMeta = useMemo(() => metaOf(lookup.state === "FOUND" ? lookup.reading : null) ?? metaOf(shopeeVideo), [lookup, shopeeVideo])
  const ready = !!picked || !!linkMeta
  const tiktokHandle = lookup.state === "FOUND" ? lookup.handle : ""
  const handle = tiktokHandle || shopeeVideo?.creator || ""
  const match = useGql<{ affiliateByHandle: Who | null }>(BY_HANDLE, { handle }, { enabled: !!handle })
  const found = handle && match.data ? match.data.affiliateByHandle : undefined
  useEffect(() => {
    if (variant !== "team" || !found) return
    // Choose the creator from TikTok, unless a person picked someone else by hand.
    setWho((w) => (!w || w.id === autoWho.current ? (autoWho.current = found.id, found) : w))
  }, [found?.id, variant])

  // Face or faceless from the file, on this device. Runs once per picked file.
  useEffect(() => {
    if (!picked) { setFace({ state: "idle" }); faceJob.current = null; return }
    let current = true
    setFace({ state: "loading" })
    const job = import("@/lib/face").then((m) => m.detectFaceTag(picked.url, picked.info.durationSec))
      .then((tag) => { if (current) setFace({ state: "done", tag }); return tag },
        () => { if (current) setFace({ state: "failed" }); return null })
    faceJob.current = job
    return () => { current = false }
  }, [picked])

  const live = useMemo(() => runChecks({
    durationSec: picked?.info.durationSec ?? linkMeta?.durationSec ?? 0, width: picked?.info.width ?? 0, height: picked?.info.height ?? 0,
    caption, platform, link, tiktokLink: platform === "BOTH" ? tiktokLink : null, commercialToggle: commercial, tiktok: lookup, shopee,
    // No file: the link facts score the file checks. With a file: the file wins and a different link value is named.
    fileAttached: picked ? true : linkMeta ? false : undefined, fromLink: linkMeta,
  }, PRODUCTS), [picked, caption, platform, link, tiktokLink, commercial, lookup, shopee, linkMeta])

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

  const reset = () => { setPicked(null); setCaption(""); setLink(""); setTiktokLink(""); setCommercial(false); setReadError(null); setWho(null); setAdding(null); autoCaption.current = ""; autoWho.current = null }

  const submit = async () => {
    if (!ready) return
    try {
      // The face tag is stored with the video. Wait a little for a detector that is still working.
      setWaiting(true)
      const faceTag = face.state === "done" ? face.tag
        : faceJob.current ? await Promise.race([faceJob.current, new Promise<null>((r) => window.setTimeout(() => r(null), FACE_WAIT_MS))]) : null
      setWaiting(false)
      const file = picked
        ? { fileName: picked.fileName, durationSec: picked.info.durationSec, width: picked.info.width, height: picked.info.height, frames: picked.info.frames.filter(Boolean), fileAttached: true }
        : { fileName: "", durationSec: linkMeta?.durationSec ?? 0, width: linkMeta?.width ?? 0, height: linkMeta?.height ?? 0, frames: [], fileAttached: false }
      const res = await save.mutateAsync({ input: {
        affiliateId: variant === "creator" ? affiliateId ?? null : who?.id ?? null,
        ...file, caption, platform, link: link.trim(),
        tiktokLink: platform === "BOTH" ? tiktokLink.trim() : null, commercialToggle: commercial,
        faceTag, tiktokVideo: toTiktokVideo(lookup), fromLink: linkMeta,
      } })
      if (picked) rememberFile(res.checkVideo.id, picked.url)
      toast(variant === "creator" ? "Video sent. Your score is saved." : `Checked and added to the queue: score ${res.checkVideo.score}%`)
      onSaved?.(res.checkVideo)
      if (variant === "team") reset()
      else setSent(true)
    } catch (e) {
      setWaiting(false)
      toast(e instanceof Error ? e.message : "The result could not be saved.")
    }
  }

  const team = variant === "team"
  const matchLine = !handle ? null
    : !match.data ? <small className="muted text-xs">Looking for @{handle} in the affiliate database.</small>
    : found ? <small className="sec text-xs" data-affiliate-match="found">{team ? (who?.id === found.id ? `@${found.handle} is in the affiliate database. Chosen as the creator.` : `@${found.handle} is in the affiliate database.`) : found.id === affiliateId ? "This video is on your account." : `@${found.handle} is in the affiliate database.`}</small>
    : <span className="grid gap-1.5 justify-items-start" data-affiliate-match="missing"><small className="sec text-xs">@{handle} is not in the affiliate database yet.</small>
        {team && !who && adding === null && validHandle(handle) && <AddCreatorButton handle={handle} onClick={() => setAdding(handle)} />}</span>
  const filled = !!readCaption && caption === autoCaption.current
  const filledFrom = lookup.state === "FOUND" && lookup.title ? "TikTok" : "Shopee"
  const form = <div className="vf-form">
    <div className="grid gap-2">
      <LinkFields platform={platform} link={link} tiktokLink={tiktokLink} onLink={setLink} onTiktokLink={setTiktokLink} showHints />
      {platform !== "TIKTOK" && <ShopeeLookup link={link} lookup={shopee} registered={isRegisteredLink(link)} match={!tiktokHandle && shopeeVideo?.creator ? matchLine : undefined} />}
      <LinkLookup platform={platform} link={platform === "BOTH" ? tiktokLink : link} lookup={lookup} match={tiktokHandle ? matchLine : undefined} />
    </div>
    {team ? (adding !== null
      ? <NewCreatorForm handle={adding} platform={platform} onCancel={() => setAdding(null)} onDone={(w) => { setAdding(null); autoWho.current = null; setWho(w) }} />
      : <AffiliatePicker value={who} onChange={(w) => { autoWho.current = null; setWho(w) }} onAdd={setAdding} />)
      : <div className="hcf-field" role="group" aria-labelledby="vf-creator-label"><span id="vf-creator-label">Creator username</span><div className="vf-chosen"><span className="hcf-trunc font-medium">{creatorHandle ? `@${creatorHandle}` : "Your account"}</span></div><small>Your account. The video is checked for you.</small></div>}
    <Field label="Caption" hint={filled ? `Filled from ${filledFrom}. You can still edit it.` : team ? "Paste the caption as posted. Hashtags, mention, restricted words and the ad label are read from it." : "Paste your caption as you will post it."}>
      <textarea value={caption} onChange={(e) => setCaption(e.target.value)} name="caption" placeholder="Your caption with #himalayaid, the variant hashtag and @himalayaid" />
    </Field>
    <div className="hcf-field" role="group" aria-labelledby="vf-file-label"><span id="vf-file-label">Video file</span><VideoPicker picked={picked} reading={reading} error={readError} compact={!team}
      onFile={(f) => read(pickFile(f))} onSample={(s) => read(pickSample(s), s)} /></div>
    <Switch label="Commercial content label" hint="On when the post uses the platform's commercial content toggle. Counts as the ad label." checked={commercial} onChange={(e) => setCommercial(e.target.checked)} />
    <div className="vf-foot">
      <span className="muted text-xs" data-foot-note>{waiting ? "Finishing the face check." : ready ? (team ? (who ? `Saved for @${who.handle}.` : "No creator chosen. You can still check it.") + (picked ? "" : ` ${FILE_OPTIONAL_NOTE}`) : sent ? "Sent. Clear to check another video." : picked ? "Ready to send" : `Ready to send. ${FILE_OPTIONAL_NOTE}`) : "Paste the video link or pick a video, then press Check content."}</span>
      <div className="flex gap-2">
        {(picked || caption || link || tiktokLink) && <Button variant="ghost" onClick={reset}>Clear</Button>}
        <Button variant="primary" icon={CircleCheck} disabled={!ready || save.isPending || waiting || sent || (!team && !affiliateId)} onClick={submit}>{!team && sent ? "Sent" : "Check content"}</Button>
      </div>
    </div>
  </div>

  const result = <div className="grid gap-4">
    <ScoreCard score={live.score} status={live.status} checks={live.checks} pending={!ready} />
    <CheckList checks={live.checks} caption={caption} pendingFile={!ready} label="Live check results"><FaceTagRow run={face} /></CheckList>
  </div>

  if (!team) return <div className="grid gap-3" data-tour={tour}>
    <div className="hcf-card">{form}</div>
    <div className="hcf-card" aria-live="polite"><h3 className="hcf-section-title">Your score</h3>{result}</div>
  </div>

  return <Grid cols={2}>
    <Panel title="Check a video" icon={VideoIcon} tour={tour} hint="The video file stays in this browser">{form}</Panel>
    <Panel title="Live result" icon={ListCheck} hint="Updates as you type"><div aria-live="polite">{result}</div></Panel>
  </Grid>
}

const SEARCH = /* GraphQL */ `query PickAffiliate($search: String) { affiliates(search: $search, pageSize: 6) { total items { id handle name tier followers } } }`

/** Searchable creator picker (team variant). */
export function AffiliatePicker({ value, onChange, onAdd }: { value: Who | null; onChange: (w: Who | null) => void; onAdd?: (handle: string) => void }) {
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const { data } = useGql<{ affiliates: { total: number; items: Who[] } }>(SEARCH, { search: q.trim() }, { enabled: open, placeholderData: keepPreviousData })
  const items = data?.affiliates.items ?? []
  useEffect(() => setActive(0), [q])
  // A handle that is not in the database can be added (17 Dec 2026). Offered when no record has exactly that handle.
  const typed = q.trim().replace(/^@/, "").toLowerCase()
  const canAdd = !!onAdd && !!data && validHandle(typed) && !items.some((a) => a.handle.toLowerCase() === typed)

  if (value) return <Field label="Creator username">
    <div className="vf-chosen">
      <span className="min-w-0 flex items-center gap-2"><span className="hcf-trunc font-medium">@{value.handle}</span><Pill>{TIER_LABEL[value.tier]}</Pill></span>
      <Button size="sm" variant="ghost" icon={X} aria-label="Change creator" onClick={() => { onChange(null); setQ("") }} />
    </div>
  </Field>

  const choose = (w: Who) => { onChange(w); setOpen(false) }
  return <div className="vf-picker">
    <Field label="Creator username" hint="Filled from the link when TikTok or Shopee shares it. Otherwise search by handle, name or city, or add a new creator.">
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
      {canAdd && <button type="button" className="vf-picker-add" data-add-creator={typed} onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(false); onAdd!(typed) }}>
        <span className="hcf-trunc font-medium">Add @{typed} as a new creator</span><small className="muted text-xs flex-none">Not in the database</small>
      </button>}
    </div>}
  </div>
}

