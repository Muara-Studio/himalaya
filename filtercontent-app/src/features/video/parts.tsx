// Shared video check pieces for #/videos and the creator upload: status pill, score, check rows with their source,
// frame strip, file readout, platform tabs, the video picker and the link fields.
import { useRef, type ReactNode } from "react"
import { CircleCheck, CircleDashed, CircleX, Photo, Store, TikTok, Upload } from "@/components/icons"
import { Button, Field, Input, Notice, Pill, Tabs, type Tone } from "@/components/ui"
import { findRestrictedWords, PASS_MARK, PLATFORM_HINTS, SOURCES } from "@/lib/checks"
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
    const failed = checks.filter((c) => c.required && !c.pass).map((c) => c.label)
    return `Not used. Failed: ${failed.join(", ")}. Length and link are required.`
  }
  if (status === "NEEDS_REVIEW" && checks.some((c) => c.key === "words" && !c.pass)) return "A restricted word holds the video for a person to review."
  if (status === "NEEDS_REVIEW") return `Under the ${PASS_MARK}% pass mark. A person reviews it.`
  return `At or over the ${PASS_MARK}% pass mark, and both required checks pass.`
}

export function ScoreCard({ score, status, checks, pending }: { score: number; status: VideoStatus; checks: Check[]; pending?: boolean }) {
  const tone = status === "PASSED" ? "" : status === "NEEDS_REVIEW" ? "is-low" : "is-off"
  return <div className="vf-score">
    <div className="vf-score-line">
      <span className="vf-score-value">{pending ? "--" : score}<small>{pending ? "" : "%"} score</small></span>
      {pending ? <Pill>Waiting for a video</Pill> : <VideoStatusPill status={status} />}
    </div>
    <div className={"vf-bar " + (pending ? "" : tone)} role="img" aria-label={pending ? "No score yet" : `Score ${score}%, pass mark ${PASS_MARK}%`}>
      <span style={{ width: `${pending ? 0 : score}%` }} />
      <i style={{ left: `${PASS_MARK}%` }} title={`Pass mark ${PASS_MARK}%`} />
    </div>
    <div className="vf-bar-legend"><span>0</span><span>Pass mark {PASS_MARK}%</span><span>100</span></div>
    <p className="sec text-[13px]">{pending ? "Pick a video file or a sample. The length and frame checks read the file." : statusReason(status, checks)}</p>
  </div>
}

const FILE_KEYS = new Set(["duration", "vertical", "resolution"])

/** Every check with pass or fail, the detail, its source and its weight. Restricted words show a safer word. */
export function CheckList({ checks, caption, pendingFile, label = "Checks" }: { checks: Check[]; caption?: string; pendingFile?: boolean; label?: string }) {
  return <ul className="vf-checks" aria-label={label}>
    {checks.map((c) => {
      const wait = pendingFile && FILE_KEYS.has(c.key)
      const state = wait ? "is-wait" : c.pass ? "is-pass" : "is-fail"
      const swaps = c.key === "words" && !c.pass && caption ? findRestrictedWords(caption) : []
      return <li key={c.key} className={"vf-check " + state} data-check={c.key} data-pass={wait ? "wait" : String(c.pass)}>
        {wait ? <CircleDashed size={18} aria-label="Waiting" /> : c.pass ? <CircleCheck size={18} aria-label="Pass" /> : <CircleX size={18} aria-label="Fail" />}
        <div className="vf-check-main">
          <strong>{c.label}</strong>
          {swaps.length ? <ul className="vf-swaps" aria-label="Safer words">
            {swaps.map((s) => <li key={s.word}><s>{s.word}</s><span className="muted">try</span><b>{s.suggestion}</b></li>)}
          </ul> : <p>{wait ? "Pick a video to read this from the file." : c.detail}</p>}
        </div>
        <div className="vf-check-side">
          <Pill tone={c.source === SOURCES.reviewer ? "info" : "neutral"}>{c.source}</Pill>
          <small>{c.weight ? `${c.required ? "Required, " : ""}${c.weight} pts` : "Not scored"}</small>
        </div>
      </li>
    })}
  </ul>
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

/** One link field per platform tab; two in the Both tab. */
export function LinkFields({ platform, link, tiktokLink, onLink, onTiktokLink, showHints = true }: {
  platform: Platform; link: string; tiktokLink: string; onLink: (v: string) => void; onTiktokLink: (v: string) => void; showHints?: boolean
}) {
  return <div className="grid gap-2">
    <div className={"vf-links" + (platform === "BOTH" ? " is-both" : "")}>
      {platform !== "TIKTOK" && <Field label="Shopee share link"><Input value={link} onChange={(e) => onLink(e.target.value)} placeholder="https://id.shp.ee/..." inputMode="url" name="shopee-link" /></Field>}
      {platform === "TIKTOK" && <Field label="TikTok Shop link"><Input value={link} onChange={(e) => onLink(e.target.value)} placeholder="https://vt.tiktok.com/..." inputMode="url" name="tiktok-link" /></Field>}
      {platform === "BOTH" && <Field label="TikTok Shop link"><Input value={tiktokLink} onChange={(e) => onTiktokLink(e.target.value)} placeholder="https://vt.tiktok.com/..." inputMode="url" name="tiktok-link" /></Field>}
    </div>
    {showHints && <ul className="vf-hints">{PLATFORM_HINTS[platform].map((h) => <li key={h}>{h}</li>)}</ul>}
  </div>
}
