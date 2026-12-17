// Shared video check pieces for #/videos and the creator upload: status pill, score, check rows with their source,
// frame strip, file readout, platform tabs, the video picker and the link fields.
import { useRef, useState, type ReactNode } from "react"
import { CircleCheck, CircleDashed, CircleHalf, CircleX, FaceScan, Loader, Offline, Photo, Store, TikTok, Upload } from "@/components/icons"
import { Button, Field, Input, Notice, Pill, Tabs, type Tone } from "@/components/ui"
import { FACE_SAMPLE_FRAMES, faceTagDetail, findRestrictedWords, isFail, PASS_MARK, PLATFORM_HINTS, SOURCES } from "@/lib/checks"
import { LIVE_SYSTEM_NOTE, playerUrl, tiktokVideoLinkKind, videoIdFromLink, type TiktokLookup } from "@/lib/tiktok"
import { FILE_OPTIONAL_NOTE, metaLine, metaOf, READER_FAILED_NOTE, READER_OFF_NOTE, readerUrl, shopeeVideoIdFromLink, shopeeVideoLinkKind, type LinkReading, type ReaderLookup } from "@/lib/link-reader"
import { num } from "@/lib/format"
import type { FaceTag } from "@/store/types"
import { sampleVideos, type SampleVideo } from "@/lib/samples"
import { VIDEO_STATUS_LABEL } from "@/lib/format"
import type { Check, Platform, VideoStatus } from "@/store/types"
import { fileSize, type PickedVideo } from "./files"

const STATUS_TONE: Record<VideoStatus, Tone> = { PASSED: "success", NEEDS_REVIEW: "warning", NOT_USED: "danger" }
export const VideoStatusPill = ({ status }: { status: VideoStatus }) => <Pill tone={STATUS_TONE[status]}>{VIDEO_STATUS_LABEL[status]}</Pill>

export const PLATFORM_TABS: { value: Platform; label: string; icon: typeof Store }[] = [
  { value: "SHOPEE", label: "Shopee", icon: Store },
  { value: "TIKTOK", label: "TikTok", icon: TikTok },
  { value: "BOTH", label: "Both", icon: Store },
]

export function PlatformTabs({ value, onChange, counts, tour }: { value: Platform; onChange: (p: Platform) => void; counts?: Partial<Record<Platform, number>>; tour?: string }) {
  return <Tabs label="Platform" value={value} onChange={onChange} tour={tour}
    options={PLATFORM_TABS.map((t) => ({ value: t.value, label: t.label, icon: t.value === "BOTH" ? undefined : t.icon, count: counts?.[t.value] }))} />
}

/** Why the video got its status, in one plain sentence. */
export function statusReason(status: VideoStatus, checks: Check[]) {
  if (status === "NOT_USED") {
    const failed = checks.filter((c) => c.required && isFail(c)).map((c) => c.label)
    return `Not used. Failed: ${failed.join(", ")}. Length and link are required.`
  }
  if (status === "NEEDS_REVIEW" && checks.some((c) => c.key === "words" && !c.pass)) return "A restricted word holds the video for a person to review."
  if (status === "NEEDS_REVIEW" && checks.some((c) => c.state === "WAITING")) return "Waiting for the file. Attach it to finish the length, vertical and resolution checks. The score counts the link and caption checks so far."
  if (status === "NEEDS_REVIEW") return `Under the ${PASS_MARK}% pass mark. A person reviews it.`
  return `At or over the ${PASS_MARK}% pass mark, and the length and link checks are met.`
}

export function ScoreCard({ score, status, checks, pending }: { score: number; status: VideoStatus; checks: Check[]; pending?: boolean }) {
  const tone = status === "PASSED" ? "" : status === "NEEDS_REVIEW" ? "is-low" : "is-off"
  return <div className="vf-score">
    <div className="vf-score-line">
      <span className="vf-score-value">{pending ? "--" : score}<small>{pending ? "" : "%"} score</small></span>
      {pending ? <Pill>Waiting for a link or a video</Pill> : <VideoStatusPill status={status} />}
    </div>
    <div className={"vf-bar " + (pending ? "" : tone)} role="img" aria-label={pending ? "No score yet" : `Score ${score}%, pass mark ${PASS_MARK}%`}>
      <span style={{ width: `${pending ? 0 : score}%` }} />
      <i style={{ left: `${PASS_MARK}%` }} title={`Pass mark ${PASS_MARK}%`} />
    </div>
    <div className="vf-bar-legend"><span>0</span><span>Pass mark {PASS_MARK}%</span><span>100</span></div>
    <p className="sec text-[13px]">{pending ? "Paste the video link. The reader fills the creator, caption and length. Or pick a video file or a sample." : statusReason(status, checks)}</p>
  </div>
}

const FILE_KEYS = new Set(["duration", "vertical", "resolution"])

/** Points as "3 / 10 pts". Old stored checks without points count full or nothing. */
export const pointsOf = (c: Check) => c.points ?? (c.pass ? c.weight : 0)
const stateOf = (c: Check) => c.state ?? (c.pass ? "PASS" : "FAIL")

/** Every check with pass, part or fail, the detail, its source and its points. Restricted words show a safer word. */
export function CheckList({ checks, caption, pendingFile, label = "Checks", children }: { checks: Check[]; caption?: string; pendingFile?: boolean; label?: string; children?: ReactNode }) {
  return <ul className="vf-checks" aria-label={label}>
    {checks.map((c) => {
      const wait = (pendingFile && FILE_KEYS.has(c.key)) || c.state === "WAITING"
      const st = stateOf(c)
      const state = wait ? "is-wait" : st === "PASS" ? "is-pass" : st === "PARTIAL" ? "is-partial" : "is-fail"
      const swaps = c.key === "words" && !c.pass && caption ? findRestrictedWords(caption) : []
      return <li key={c.key} className={"vf-check " + state} data-check={c.key} data-pass={wait ? "wait" : st === "PARTIAL" ? "partial" : String(c.pass)} data-points={wait ? undefined : pointsOf(c)}>
        {wait ? <CircleDashed size={18} aria-label="Waiting" /> : st === "PASS" ? <CircleCheck size={18} aria-label="Pass" /> : st === "PARTIAL" ? <CircleHalf size={18} aria-label="Part of the points" /> : <CircleX size={18} aria-label="Fail" />}
        <div className="vf-check-main">
          <strong>{c.label}</strong>
          {swaps.length ? <ul className="vf-swaps" aria-label="Safer words">
            {swaps.map((s) => <li key={s.word}><s>{s.word}</s><span className="muted">try</span><b>{s.suggestion}</b></li>)}
          </ul> : <p>{wait ? (c.state === "WAITING" ? c.detail : "Pick a video to read this from the file.") : c.detail}</p>}
        </div>
        <div className="vf-check-side">
          <Pill tone={c.source === SOURCES.reviewer ? "info" : "neutral"}>{c.source}</Pill>
          <small>{c.weight ? `${c.required ? "Required, " : ""}${wait ? "--" : pointsOf(c)} / ${c.weight} pts` : "Not scored"}</small>
        </div>
      </li>
    })}
    {children}
  </ul>
}

/** The face detector run for the picked file. */
export type FaceRun = { state: "idle" } | { state: "loading" } | { state: "done"; tag: FaceTag } | { state: "failed" }

/** Face or faceless as a row in the check list: a tag, not scored. */
export function FaceTagRow({ run }: { run: FaceRun }) {
  const detail = run.state === "done" ? faceTagDetail(run.tag)
    : run.state === "loading" ? `Looking for a face in ${FACE_SAMPLE_FRAMES} frames.`
    : run.state === "failed" ? "The face detector could not load. The reviewer chooses face or faceless."
    : FILE_OPTIONAL_NOTE
  const label = run.state === "done" ? (run.tag.result === "FACE" ? "Face" : "Faceless") : run.state === "idle" ? "Face tag and frames" : "Face or faceless"
  return <li className={"vf-check " + (run.state === "done" ? "is-tag" : "is-wait")} data-check="faceTag" data-face={run.state === "done" ? run.tag.result : run.state}>
    {run.state === "loading" ? <Loader size={18} className="vf-spin" aria-label="Working" /> : <FaceScan size={18} aria-hidden />}
    <div className="vf-check-main"><strong>{label}</strong><p>{detail}</p></div>
    <div className="vf-check-side"><Pill>{SOURCES.faceDetector}</Pill><small>{run.state === "idle" ? "Optional, not scored" : "Tag, not scored"}</small></div>
  </li>
}

/** TikTok's player for a video id, built by us from the id (TikTok's oEmbed html is never injected). */
function TiktokPlayer({ videoId }: { videoId: string }) {
  // TikTok's player loads many TikTok scripts and trackers, so it loads only when the person asks for it.
  const [open, setOpen] = useState(false)
  const src = playerUrl(videoId)
  if (!src) return null
  if (!open) return <div><Button size="sm" icon={TikTok} onClick={() => setOpen(true)} data-load-player>Load TikTok player</Button><small className="block muted text-xs mt-1">Opens TikTok's own player. TikTok may set cookies.</small></div>
  return <iframe className="vf-player-tt" src={src} title={`TikTok video ${videoId}`} loading="lazy" referrerPolicy="no-referrer"
    sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" allow="encrypted-media; fullscreen; picture-in-picture" data-tiktok-player={videoId} />
}

/** The platform's cover. Signed cover URLs expire or refuse to load; the platform icon shows instead. */
function Cover({ src, alt, icon: Icon }: { src: string | null | undefined; alt: string; icon: typeof Store }) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return <span className="vf-lookup-thumb"><Icon size={20} aria-hidden /></span>
  return <img src={src} alt={alt} referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(src)} />
}

/** What the reader read: length and frame size (scored without a file), the ad flag, and views and likes (info only). */
function LinkFacts({ reading }: { reading: LinkReading }) {
  const meta = metaOf(reading)
  const name = reading.platform === "TIKTOK" ? "TikTok" : "Shopee"
  const views = reading.stats?.views ?? null, likes = reading.stats?.likes ?? reading.likes
  const stats = [views !== null ? `${num(views)} views` : "", likes !== null ? `${num(likes)} likes` : ""].filter(Boolean).join(", ")
  return <>
    {meta && metaLine(meta, reading.ratio) && <small className="sec text-xs" data-link-meta={meta.source} data-shopee-length={reading.platform === "SHOPEE" ? reading.durationSec ?? undefined : undefined}>
      {metaLine(meta, reading.ratio)}{!(meta.width && meta.height) ? `. ${name} does not share the frame size.` : ""}
    </small>}
    {reading.isAd && <small className="sec text-xs" data-link-ad>{name} marks this post as an ad.</small>}
    {stats && <small className="muted text-xs" data-link-stats>{stats}. Info only, not scored.</small>}
  </>
}

/**
 * Under the Shopee link field (17 Dec 2026): what the link reader read from a Shopee Video link, or why the caption stays
 * manual. Shopee sends no CORS headers, so without a reader the browser cannot read the link.
 */
export function ShopeeLookup({ link, lookup, match, registered }: { link: string; lookup: ReaderLookup; match?: ReactNode; registered?: boolean }) {
  if (!link.trim()) return null
  const kind = shopeeVideoLinkKind(link)
  if (!kind) return <p className="vf-lookup-note">A Shopee product link carries no caption. Paste the caption yourself.</p>
  if (registered) return <p className="vf-lookup-note">Registered product link from the product table. Paste the caption yourself.</p>
  const pastedId = kind === "VIDEO" ? shopeeVideoIdFromLink(link) : null
  const idLine = (id: string | null) => id ? <p className="vf-lookup-note" data-shopee-video-id={id}>Shopee Video {id}</p> : null
  if (lookup.state === "LOADING") return <p className="vf-lookup-note" data-shopee-lookup="loading"><Loader size={16} className="vf-spin" aria-hidden />Reading the video from Shopee: creator, caption and length.</p>
  if (lookup.state !== "FOUND") return <div className="grid gap-2" data-shopee-lookup={lookup.state === "FAILED" ? "failed" : "off"}>
    <p className="vf-lookup-note is-warn"><Offline size={16} aria-hidden />{lookup.state === "FAILED" ? READER_FAILED_NOTE : READER_OFF_NOTE}</p>
    {lookup.state === "FAILED" && <p className="vf-lookup-note muted">Link reader: {lookup.reason}</p>}
    {idLine(pastedId)}
  </div>
  const r = lookup.reading
  if (r.kind === "shopee-product") return <div className="grid gap-1" data-shopee-lookup="product">
    <p className="vf-lookup-note"><Store size={16} aria-hidden />The short link opens a Shopee product page. The product check reads it.</p>
    <p className="vf-lookup-note muted hcf-trunc" title={r.finalUrl}>{r.finalUrl}</p>
  </div>
  return <div className="vf-lookup" data-shopee-lookup="found">
    <Cover src={r.thumbnail} alt="Video cover from Shopee" icon={Store} />
    <div className="grid gap-1 min-w-0">
      <span className="flex flex-wrap items-center gap-2"><Pill tone="brand">Read from Shopee</Pill></span>
      {r.creator && <span className="hcf-trunc font-medium" title={`@${r.creator}`}>@{r.creator}</span>}
      <LinkFacts reading={r} />
      {r.videoId && <small className="muted text-xs hcf-trunc" title={r.videoId} data-shopee-video-id={r.videoId}>Shopee Video {r.videoId}</small>}
      {match}
    </div>
  </div>
}

export function LinkLookup({ platform, link, lookup, match }: { platform: Platform; link: string; lookup: TiktokLookup; match?: ReactNode }) {
  if (platform === "SHOPEE") return null
  if (lookup.state === "IDLE") return null
  if (lookup.state === "LOADING") return <p className="vf-lookup-note" data-lookup="loading"><Loader size={16} className="vf-spin" aria-hidden />Reading the video from TikTok: creator, caption, length and size.</p>
  if (lookup.state === "FAILED" || lookup.state === "LIMITED") {
    const short = tiktokVideoLinkKind(link) === "SHORT"
    const id = videoIdFromLink(link) || (lookup.state === "LIMITED" ? lookup.videoId : "")
    const reader = !!readerUrl()
    return <div className="grid gap-2" data-lookup={lookup.state === "FAILED" ? "failed" : "limited"}>
      <p className="vf-lookup-note is-warn"><Offline size={16} aria-hidden />{lookup.state === "FAILED" ? READER_FAILED_NOTE : "TikTok shared the video, but not the caption or creator. Paste the caption and pick the video file."}</p>
      {lookup.state === "FAILED" && lookup.reason && <p className="vf-lookup-note muted">Link reader: {lookup.reason}</p>}
      {short && !reader && <p className="vf-lookup-note" data-lookup-tip>Open the link and copy the full tiktok.com/@user/video/... address to load the preview.</p>}
      {id && <p className="vf-lookup-note" data-video-id={id}>TikTok video {id}</p>}
      {id && lookup.state === "LIMITED" && <TiktokPlayer videoId={id} />}
      <p className="vf-lookup-note muted" data-live-note>{LIVE_SYSTEM_NOTE}</p>
    </div>
  }
  return <div className="vf-lookup" data-lookup="found">
    <Cover src={lookup.thumbnailUrl} alt="Video cover from TikTok" icon={TikTok} />
    <div className="grid gap-1 min-w-0">
      <span className="flex flex-wrap items-center gap-2"><Pill tone="brand">Read from TikTok</Pill></span>
      {lookup.handle && <span className="hcf-trunc font-medium" title={lookup.authorName}>@{lookup.handle}{lookup.authorName ? `, ${lookup.authorName}` : ""}</span>}
      {lookup.reading && <LinkFacts reading={lookup.reading} />}
      {match}
    </div>
  </div>
}

const FRAME_LABELS = ["0.5 s", "1.5 s", "2.5 s", "Middle"]
export function FrameStrip({ frames, durationSec }: { frames: string[]; durationSec: number }) {
  return <div className="vf-frames" aria-label="Frame strip">
    {FRAME_LABELS.map((l, i) => <figure key={l}>
      <div className="vf-frame">{frames[i] ? <img src={frames[i]} alt={`Frame at ${l}`} /> : <Photo size={20} aria-label="No frame" />}</div>
      <figcaption>{i === 3 && durationSec ? `${Math.round(durationSec / 2 * 10) / 10} s` : l}</figcaption>
    </figure>)}
  </div>
}

/** What was read from the real file. */
export function FileReadout({ picked }: { picked: PickedVideo }) {
  const { durationSec, width, height } = picked.info
  const vertical = height > width
  const items: [string, ReactNode][] = [
    ["Length", `${Math.round(durationSec * 10) / 10} s`],
    ["Frame", `${width} x ${height}`],
    ["Shape", vertical ? "Vertical" : width === height ? "Square" : "Landscape"],
    ["File size", fileSize(picked.sizeBytes)],
  ]
  return <div className="vf-readout" aria-label="Read from the video file">
    {items.map(([k, v]) => <div key={k}><small>{k}</small><b data-readout={k}>{v}</b></div>)}
  </div>
}

/** Pick a file or a sample. The parent reads the file (pickFile / pickSample). */
export function VideoPicker({ picked, reading, error, onFile, onSample, compact }: {
  picked: PickedVideo | null; reading: boolean; error: string | null; onFile: (f: File) => void; onSample: (s: SampleVideo) => void; compact?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return <div className="vf-drop">
    <div className="vf-drop-row">
      <Button variant="primary" icon={Upload} onClick={() => input.current?.click()} disabled={reading}>{picked ? "Pick another video" : "Pick a video file"}</Button>
      <input ref={input} className="vf-file-input" type="file" accept="video/*" aria-label="Video file" data-testid="video-file"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = "" }} />
      <span className="sec text-[13px] min-w-0">{reading ? "Reading the file…" : picked ? <span className="hcf-trunc" title={picked.fileName}>{picked.fileName}</span> : "Stays in this browser. Nothing is uploaded."}</span>
    </div>
    <div className="grid gap-1.5">
      <small className="muted text-xs">{compact ? "No video at hand? Try a sample." : "Or use a sample video (made for this demo, no people)"}</small>
      <div className="vf-samples">
        {sampleVideos.map((s) => <button key={s.id} type="button" className="vf-sample" aria-pressed={picked?.sample?.id === s.id} disabled={reading} onClick={() => onSample(s)} data-sample={s.id}>
          <strong>Sample {s.durationSec} s</strong><span>{s.label.replace(/^\d+ s,? ?/, "")}</span>
        </button>)}
      </div>
    </div>
    {picked && <FileReadout picked={picked} />}
    {error && <Notice tone="danger">{error}</Notice>}
  </div>
}

/** One link field per platform tab; two in the Both tab, TikTok first (Thomas, 16 Dec). */
export function LinkFields({ platform, link, tiktokLink, onLink, onTiktokLink, showHints = true }: {
  platform: Platform; link: string; tiktokLink: string; onLink: (v: string) => void; onTiktokLink: (v: string) => void; showHints?: boolean
}) {
  return <div className="grid gap-2">
    <div className={"vf-links" + (platform === "BOTH" ? " is-both" : "")}>
      {platform === "TIKTOK" && <Field label="TikTok Shop link" hint="Your TikTok video link with the yellow cart, or a TikTok Shop product link."><Input value={link} onChange={(e) => onLink(e.target.value)} placeholder="https://www.tiktok.com/@you/video/..." inputMode="url" name="tiktok-link" /></Field>}
      {platform === "BOTH" && <Field label="TikTok Shop link" hint="Your TikTok video link with the yellow cart, or a TikTok Shop product link."><Input value={tiktokLink} onChange={(e) => onTiktokLink(e.target.value)} placeholder="https://www.tiktok.com/@you/video/..." inputMode="url" name="tiktok-link" /></Field>}
      {platform !== "TIKTOK" && <Field label="Shopee Video or product link" hint={platform === "BOTH" ? "Shopee Video share link, or the Himalaya product link." : undefined}><Input value={link} onChange={(e) => onLink(e.target.value)} placeholder="https://id.shp.ee/..." inputMode="url" name="shopee-link" /></Field>}
    </div>
    {showHints && <ul className="vf-hints">{PLATFORM_HINTS[platform].map((h) => <li key={h}>{h}</li>)}</ul>}
  </div>
}
