// #/videos: platform tabs (?platform=shopee|tiktok|both), "Check a video" with live results, the queue,
// and the reviewer drawer (player, frame strip, checks with their source, human checklist, decision).
import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { CircleCheck, CircleX, Eye, Inbox, Info, Video as VideoIcon } from "@/components/icons"
import { Button, Checkbox, DetailList, Drawer, EmptyState, ErrorState, Grid, Loading, Notice, PageHead, Panel, Pill, Table, Tabs, Truncate, RowHint, toast, type Column } from "@/components/ui"
import { completeStep } from "@/features/guide"
import { CheckList, FaceTagRow, FrameStrip, PlatformTabs, playableUrl, statusReason, toParam, toPlatform, VideoChecker, VideoStatusPill } from "@/features/video"
import { useGql, useGqlMutation } from "@/gql/client"
import { VIDEO_FIELDS } from "@/gql/fragments"
import type { Platform, ReviewerChecklist, Video, VideoStatus } from "@/gql/types"
import { BRAND_TAG_POINTS, faceTagDetail, FULL_SEC, isFail, MIN_SEC, PASS_MARK, RES_FULL_SIDE, RULES_ONLY_LINE, SOURCES } from "@/lib/checks"
import { PLATFORM_LABEL, timeAgo, TIER_LABEL, VIDEO_STATUS_LABEL } from "@/lib/format"

const QUEUE = /* GraphQL */ `
  query VideoQueue($platform: Platform) {
    videos(platform: $platform) { id fileName durationSec platform score status createdAt affiliate { id handle name tier } product { id short } }
    all: videos { id platform }
  }
`
const ONE = /* GraphQL */ `query VideoDetail($id: ID!) { video(id: $id) { ...VideoFields } } ${VIDEO_FIELDS}`
const REVIEW = /* GraphQL */ `mutation Review($id: ID!, $checklist: ChecklistInput, $decision: VideoStatus) { reviewVideo(id: $id, checklist: $checklist, decision: $decision) { id status } }`

type Row = Pick<Video, "id" | "fileName" | "durationSec" | "platform" | "score" | "status" | "createdAt" | "affiliate"> & { product: { id: string; short: string } | null }
type StatusView = "ALL" | VideoStatus

export function VideosPage() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as Record<string, string | undefined>
  const platform = toPlatform(search.platform)
  const [view, setView] = useState<StatusView>("ALL")
  const { data, error, isLoading } = useGql<{ videos: Row[]; all: { id: string; platform: Platform }[] }>(QUEUE, { platform })

  const go = (next: Record<string, string | undefined>) => navigate({ to: "/videos", search: { ...search, ...next } as never, replace: true })
  const setPlatform = (p: Platform) => go({ platform: toParam(p) })
  const openVideo = (id: string | undefined) => go({ open: id })

  const counts = useMemo(() => {
    const all = data?.all ?? []
    return { SHOPEE: all.filter((v) => v.platform !== "TIKTOK").length, TIKTOK: all.filter((v) => v.platform !== "SHOPEE").length, BOTH: all.filter((v) => v.platform === "BOTH").length }
  }, [data])
  const rows = data?.videos ?? []
  const byStatus = (s: StatusView) => (s === "ALL" ? rows : rows.filter((v) => v.status === s))
  const shown = byStatus(view)

  const columns: Column<Row>[] = [
    { key: "video", label: "Video", className: "max-w-[260px]", cell: (v) => <span className="grid min-w-0"><Truncate as="strong" className="font-medium" text={v.fileName} /><Truncate as="small" className="muted text-xs" text={v.affiliate ? `@${v.affiliate.handle}, ${TIER_LABEL[v.affiliate.tier]}` : "No creator linked"} /></span> },
    { key: "platform", label: "Platform", hide: "phone", cell: (v) => <Pill>{v.platform === "BOTH" ? "Both" : PLATFORM_LABEL[v.platform]}</Pill> },
    { key: "product", label: "Product", hide: "tablet", cell: (v) => v.product?.short ?? "" },
    { key: "length", label: "Length", hide: "phone", end: true, cell: (v) => <span className="num">{Math.round(v.durationSec)} s</span> },
    { key: "score", label: "Score", end: true, cell: (v) => <span className="num font-medium">{v.score}%</span> },
    { key: "status", label: "Status", cell: (v) => <VideoStatusPill status={v.status} /> },
    { key: "when", label: "Checked", hide: "tablet", cell: (v) => <span className="muted text-[13px] whitespace-nowrap">{timeAgo(v.createdAt)}</span> },
    { key: "hint", label: <span className="sr-only">Open</span>, hide: "phone", end: true, cell: () => <RowHint /> },
  ]

  return <>
    <PageHead title="Videos" subtitle={`Check a creator video before it goes to GMV Max. Paste the link, check the creator and caption, add the file, and press Check content. ${RULES_ONLY_LINE} Pass mark ${PASS_MARK}%.`} />
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <PlatformTabs value={platform} onChange={setPlatform} counts={data ? counts : undefined} tour="videos-platform" />
      <span className="muted text-[13px]">{platform === "BOTH" ? "Both: one Shopee and one TikTok link, each checked on its own." : `${PLATFORM_LABEL[platform]} links only. The queue also lists videos made for both.`}</span>
    </div>

    <VideoChecker key={platform} variant="team" platform={platform} tour="videos-check"
      onSaved={(v) => { completeStep("team.check-video"); openVideo(v.id) }} />

    <div className="mt-4">
      <Panel title="Queue" icon={Inbox} count={rows.length} pad={false}
        action={<Tabs label="Status" value={view} onChange={setView} options={(["ALL", "NEEDS_REVIEW", "PASSED", "NOT_USED"] as StatusView[]).map((s) => ({ value: s, label: s === "ALL" ? "All" : VIDEO_STATUS_LABEL[s], count: byStatus(s).length }))} />}>
        {isLoading ? <Loading /> : error ? <ErrorState error={error} />
          : rows.length === 0 ? <EmptyState icon={VideoIcon} title={`No ${PLATFORM_LABEL[platform]} videos yet`} text="Check a video above. It is added to this queue." />
          : <Table label="Video queue" columns={columns} rows={shown} rowKey={(v) => v.id} onRowClick={(v) => openVideo(v.id)}
              empty={`No videos with status ${view === "ALL" ? "" : VIDEO_STATUS_LABEL[view as VideoStatus].toLowerCase()} on this tab.`} />}
      </Panel>
    </div>

    <div className="mt-4"><RulesSummary /></div>

    <VideoDrawer id={search.open ?? null} onClose={() => openVideo(undefined)} />
  </>
}

/** Plain words: which rules the browser checks, which a person checks. */
function RulesSummary() {
  const auto = [
    ["Length", `${MIN_SEC} s minimum, longer is better: full points from ${FULL_SEC} s. Read from the file. Required.`],
    ["Link", "A Himalaya product link on Shopee, or the creator's own TikTok video link (yellow cart). Required."],
    ["Vertical and sharp", `Vertical 9:16. Resolution earns more points up to ${RES_FULL_SIDE}p. Read from the file.`],
    ["Caption", `#himalayaid (${BRAND_TAG_POINTS} points) and the product hashtag, @himalayaid, an ad label, and no restricted claim words.`],
    ["Face or faceless", "A small face detector in this browser tags the video. It does not change the score."],
  ]
  const human = [
    ["Product visible", "A person looks at the frame strip or plays the video."],
    ["Pack in the first 3 s", "The pack shows before second 3."],
    ["Face or faceless", "Pre-filled from the face detector. A person can change it."],
    ["Decision", "Approve for GMV Max, or mark as not used."],
  ]
  const list = (items: string[][], icon: typeof CircleCheck) => <ul className="vf-rules">
    {items.map(([k, v]) => { const I = icon; return <li key={k}><I size={16} /><span><b>{k}.</b> {v}</span></li> })}
  </ul>
  return <Panel title="What is automatic, what is human" icon={Info}>
    <Grid cols={2}>
      <div className="grid gap-2 content-start"><h3 className="hcf-section-title mb-0">The browser checks (automatic)</h3>{list(auto, CircleCheck)}</div>
      <div className="grid gap-2 content-start"><h3 className="hcf-section-title mb-0">A person checks (not scored)</h3>{list(human, Eye)}</div>
    </Grid>
    <p className="sec text-[13px] mt-4">{RULES_ONLY_LINE} If the video is under {MIN_SEC} s or the link fails, the video is not used. A restricted word always goes to a person. Otherwise a score of {PASS_MARK}% or more passes. There is no revision step: the creator posts a new video.</p>
  </Panel>
}

function VideoDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, isLoading, error } = useGql<{ video: Video | null }>(ONE, { id }, { enabled: !!id })
  const v = data?.video
  // The reviewer checklist is shared by the body (form) and the footer (decision buttons).
  const [list, setList] = useState<ReviewerChecklist>({ productVisible: null, packInFirst3s: null, face: null })
  // Face or faceless is pre-filled from the face detector until a person chooses.
  useEffect(() => { if (v) setList({ ...v.reviewerChecklist, face: v.reviewerChecklist.face ?? v.faceTag?.result ?? null }) }, [v?.id])
  const set = (patch: Partial<ReviewerChecklist>) => setList((l) => ({ ...l, ...patch }))
  return <Drawer open={!!id} onClose={onClose} title={v?.fileName ?? "Video"} subtitle={v ? (v.affiliate ? `@${v.affiliate.handle}, ${TIER_LABEL[v.affiliate.tier]}` : "No creator linked") : undefined}
    footer={v ? <ReviewActions video={v} list={list} onDone={onClose} /> : undefined}>
    {isLoading ? <Loading /> : error ? <ErrorState error={error} /> : !v ? <EmptyState title="Video not found" text="It may have been removed by Reset demo." /> : <VideoDetail video={v} list={list} set={set} />}
  </Drawer>
}

function VideoDetail({ video: v, list, set }: { video: Video; list: ReviewerChecklist; set: (p: Partial<ReviewerChecklist>) => void }) {
  const url = playableUrl(v)
  const links: [string, React.ReactNode][] = v.platform === "BOTH"
    ? [["Shopee link", <Truncate text={v.link || "None"} />], ["TikTok link", <Truncate text={v.tiktokLink || "None"} />]]
    : [[`${PLATFORM_LABEL[v.platform]} link`, <Truncate text={v.link || "None"} />]]
  return <>
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2"><span className="vf-score-value">{v.score}<small>% score</small></span><VideoStatusPill status={v.status} /></div>
      <p className="sec text-[13px]">{statusReason(v.status, v.checks)}</p>
    </div>
    {url ? <video className="vf-player" src={url} controls muted playsInline preload="metadata" aria-label="Video player" />
      : <Notice>The file stays on the creator's phone for seed data. Upload a file on this page to play it here.</Notice>}
    <section className="grid gap-2">
      <h3 className="hcf-section-title mb-0">Frame strip</h3>
      <FrameStrip frames={v.frames} durationSec={v.durationSec} />
      {!v.frames.length && <small className="muted text-xs">No frames for seed videos. Frames are drawn when a file is checked.</small>}
    </section>
    <DetailList items={[["Platform", v.platform === "BOTH" ? "Shopee and TikTok" : PLATFORM_LABEL[v.platform]], ["Product", v.product?.name ?? "Not matched"], ...links,
      ...(v.tiktokVideo?.handle ? [["TikTok creator", `@${v.tiktokVideo.handle}${v.tiktokVideo.authorName ? `, ${v.tiktokVideo.authorName}` : ""}`] as [string, string]] : []),
      ["Caption", v.caption || "No caption"], ["Checked", timeAgo(v.createdAt)], ...(v.reviewedBy ? [["Reviewed by", v.reviewedBy] as [string, string]] : [])]} />
    <section><h3 className="hcf-section-title">Automatic checks</h3><CheckList checks={v.checks} caption={v.caption}>{v.faceTag && <FaceTagRow run={{ state: "done", tag: v.faceTag }} />}</CheckList></section>
    <ReviewerChecklistForm list={list} set={set} detected={v.faceTag ? faceTagDetail(v.faceTag) : null} />
  </>
}

function ReviewerChecklistForm({ list, set, detected }: { list: ReviewerChecklist; set: (p: Partial<ReviewerChecklist>) => void; detected: string | null }) {
  return <section className="vf-review" data-tour="videos-review">
    <div className="vf-review-row"><h3 className="hcf-section-title mb-0">Reviewer checklist</h3><Pill tone="info">Reviewer</Pill></div>
    <Checkbox label="Product visible" checked={!!list.productVisible} onChange={(e) => set({ productVisible: e.target.checked })} />
    <Checkbox label="Pack shown in the first 3 s" checked={!!list.packInFirst3s} onChange={(e) => set({ packInFirst3s: e.target.checked })} />
    <div className="vf-review-row">
      <span className="text-[13px] font-medium">Face or faceless</span>
      <Tabs label="Face or faceless" value={list.face ?? ("NONE" as never)} onChange={(f) => set({ face: f as "FACE" | "FACELESS" })}
        options={[{ value: "FACE", label: "Face" }, { value: "FACELESS", label: "Faceless" }]} />
    </div>
    <small className="muted text-xs" data-face-prefill>{detected ? `Pre-filled ${SOURCES.faceDetector.toLowerCase()}. ${detected} Change it if it is wrong.` : "Choose by looking at the frames or the video."}</small>
  </section>
}

function ReviewActions({ video, list, onDone }: { video: Video; list: ReviewerChecklist; onDone: () => void }) {
  const review = useGqlMutation(REVIEW)
  const requiredFail = video.checks.some((c) => c.required && isFail(c))
  const checklistDone = !!list.productVisible && !!list.packInFirst3s && !!list.face
  const run = async (decision?: "PASSED" | "NOT_USED") => {
    try {
      await review.mutateAsync({ id: video.id, checklist: list, decision })
      completeStep("team.check-video")
      toast(decision === "PASSED" ? "Approved for GMV Max" : decision === "NOT_USED" ? "Marked as not used" : "Checklist saved")
      if (decision) onDone()
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save the review.") }
  }
  return <div className="grid gap-2 w-full">
    {requiredFail ? <small className="muted text-xs">The length or link check failed, so this video cannot be approved.</small>
      : !checklistDone ? <small className="muted text-xs">Tick product visible and pack in the first 3 s, and choose face or faceless, to approve.</small> : null}
    <div className="flex flex-wrap justify-end gap-2">
      <Button size="sm" onClick={() => run()} disabled={review.isPending}>Save checklist</Button>
      <Button size="sm" variant="danger" icon={CircleX} onClick={() => run("NOT_USED")} disabled={review.isPending || video.status === "NOT_USED"}>Mark as not used</Button>
      <Button size="sm" variant="primary" icon={CircleCheck} onClick={() => run("PASSED")} disabled={review.isPending || requiredFail || !checklistDone}>Approve for GMV Max</Button>
    </div>
  </div>
}
