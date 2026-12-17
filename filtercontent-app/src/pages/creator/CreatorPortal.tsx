// #/creator and #/creator/$section: the creator portal. A phone frame on desktop, full screen on a phone.
// Sections: home, signup, links, samples, upload, tier. The upload uses the shared check components (features/video).
import { useEffect, useState, type ReactNode } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { Bag, Check, Copy, LinkIcon, Mountain, Overview, Package, Target, Upload, User } from "@/components/icons"
import { Button, EmptyState, ErrorState, Field, Input, Loading, Notice, PageHead, Panel, Pill, Proposed, Switch, Tabs, toast, Truncate } from "@/components/ui"
import { getCreatorId, setCreatorId } from "@/app/role"
import { completeStep, GUIDE_STEPS, useGuide } from "@/features/guide"
import { PlatformTabs, VideoChecker, VideoStatusPill } from "@/features/video"
import { gql, useGql, useGqlMutation } from "@/gql/client"
import { AFFILIATE_FIELDS } from "@/gql/fragments"
import type { Affiliate, Platform, SampleStatus, Tier, VideoStatus } from "@/gql/types"
import { date, followers as fmtFollowers, num, SAMPLE_STATUS_LABEL, STATUS_LABEL, TIER_COLOR, TIER_LABEL, TIER_RANGE, timeAgo } from "@/lib/format"
import { tierFor } from "@/store/seed"
import { storage } from "@/store/store"

type Section = "home" | "signup" | "links" | "samples" | "upload" | "tier"
const SECTIONS: Section[] = ["home", "signup", "links", "samples", "upload", "tier"]

const ME = /* GraphQL */ `
  query CreatorMe($id: ID!) {
    affiliate(id: $id) {
      ...AffiliateFields
      videos { id fileName score status platform createdAt }
      sampleRequests { id skus status route createdAt updatedAt products { id short name } }
    }
  }
  ${AFFILIATE_FIELDS}
`
type Me = Affiliate & {
  videos: { id: string; fileName: string; score: number; status: VideoStatus; platform: Platform; createdAt: string }[]
  sampleRequests: { id: string; skus: string[]; status: SampleStatus; route: "SELLER_CENTER" | "MANUAL"; createdAt: string; updatedAt: string; products: { id: string; short: string; name: string }[] }[]
}
type Product = { id: string; name: string; short: string; bundle: boolean; shopeeExample: string; tiktokExample: string }

/** Commission per tier (CONTRACT.md). Nano is current; the rest are Proposed. */
const LADDER: { tier: Tier; min: number; rate: string; current: boolean }[] = [
  { tier: "NANO", min: 0, rate: "7% single, 10% bundle", current: true },
  { tier: "MICRO", min: 10_000, rate: "15%", current: false },
  { tier: "MID", min: 100_000, rate: "20%", current: false },
  { tier: "MACRO", min: 500_000, rate: "20%", current: false },
  { tier: "MEGA", min: 1_000_000, rate: "25%", current: false },
]

export function CreatorPortal({ section: raw }: { section: string }) {
  const section: Section = (SECTIONS as string[]).includes(raw) ? (raw as Section) : "home"
  const [, bump] = useState(0)
  const creatorId = getCreatorId()
  const { data, isLoading, error } = useGql<{ affiliate: Me | null }>(ME, { id: creatorId ?? "" }, { enabled: !!creatorId })
  const me = creatorId ? data?.affiliate ?? null : null
  const loading = !!creatorId && isLoading
  const setMe = (id: string | null) => { setCreatorId(id); bump((n) => n + 1) }

  let body: ReactNode
  if (loading) body = <Loading />
  else if (error) body = <ErrorState error={error} />
  else body = {
    home: <HomeSection me={me} setMe={setMe} />,
    signup: <SignupSection me={me} setMe={setMe} />,
    links: <LinksSection me={me} />,
    samples: <SamplesSection me={me} setMe={setMe} />,
    upload: <UploadSection me={me} setMe={setMe} />,
    tier: <TierSection me={me} />,
  }[section]

  return <>
    <div className="cp-page-head"><PageHead title="Creator portal" subtitle="What a creator sees on their phone. Every action here writes to the same demo data the Himalaya team reviews." /></div>
    <div className="cp-stage">
      <div className="cp-phone">
        <header className="cp-top">
          <Link to="/creator" className="cp-brand"><span className="hcf-logo-mark" aria-hidden><Mountain size={16} /></span><span><strong>Himalaya Creators</strong><small>Shopee and TikTok</small></span></Link>
          {me ? <Pill tone="brand"><Truncate text={"@" + me.handle} className="max-w-[120px]" /></Pill> : <Link to="/creator/$section" params={{ section: "signup" }} className="hcf-btn is-primary is-sm">Sign up</Link>}
        </header>
        <div className="cp-screen" key={section}>
          <div className="cp-section" data-tour={"creator-" + section}>{body}</div>
        </div>
        <TabBar section={section} />
      </div>
      <aside className="cp-aside"><CreatorSteps /></aside>
    </div>
  </>
}

function TabBar({ section }: { section: Section }) {
  const items: { s: Section; label: string; icon: typeof Bag }[] = [
    { s: "home", label: "Home", icon: Overview }, { s: "links", label: "Links", icon: LinkIcon }, { s: "samples", label: "Samples", icon: Bag },
    { s: "upload", label: "Upload", icon: Upload }, { s: "tier", label: "Tier", icon: Target },
  ]
  return <nav className="cp-tabbar" aria-label="Creator menu">
    {items.map(({ s, label, icon: I }) => {
      const current = s === section || (s === "home" && section === "signup")
      const aria = current ? ("page" as const) : undefined
      return s === "home" ? <Link key={s} to="/creator" aria-current={aria}><I size={20} />{label}</Link>
        : <Link key={s} to="/creator/$section" params={{ section: s }} aria-current={aria}><I size={20} />{label}</Link>
    })}
  </nav>
}

function CreatorSteps() {
  const guide = useGuide()
  const steps = GUIDE_STEPS.filter((s) => s.role === "CREATOR")
  const { done, total } = guide.progress("CREATOR")
  return <Panel title="Creator steps" icon={User} count={`${done} of ${total}`}>
    <ol className="cp-steps">
      {steps.map((s, i) => <li key={s.id} className="cp-step">
        <span className={"hcf-step-mark" + (guide.isDone(s.id) ? " is-done" : "")} aria-hidden>{guide.isDone(s.id) ? <Check size={14} /> : i + 1}</span>
        <span className="min-w-0 grid"><Link to={s.to as never} className="font-medium hover:underline">{s.title}</Link><small className="muted text-xs">{s.text}</small></span>
      </li>)}
    </ol>
    <p className="sec text-[13px] mt-4">On a phone the portal fills the screen. Switch to "Himalaya team" in the top bar to see your video and sample requests arrive.</p>
  </Panel>
}

// ---------- home ----------
function UseSampleCreator({ setMe, label = "Use a sample creator" }: { setMe: (id: string) => void; label?: string }) {
  const pick = async () => {
    const res = await gql<{ affiliates: { items: { id: string; handle: string }[] } }>(`query { affiliates(filter: { status: ACTIVE, tier: NANO }, pageSize: 1) { items { id handle } } }`)
    const a = res.affiliates.items[0]
    if (!a) return toast("No sample creator found. Sign up instead.")
    setMe(a.id)
    toast(`Now acting as @${a.handle}`)
  }
  return <Button onClick={pick}>{label}</Button>
}

function NeedsSignup({ setMe, text }: { setMe: (id: string) => void; text: string }) {
  return <div className="hcf-card"><EmptyState icon={User} title="Sign up first" text={text}>
    <Link to="/creator/$section" params={{ section: "signup" }} className="hcf-btn is-primary">Sign up</Link>
    <UseSampleCreator setMe={setMe} />
  </EmptyState></div>
}

function HomeSection({ me, setMe }: { me: Me | null; setMe: (id: string | null) => void }) {
  const guide = useGuide()
  const steps = GUIDE_STEPS.filter((s) => s.role === "CREATOR")
  if (!me) return <>
    <h2>Earn with Himalaya</h2>
    <p className="cp-lead">Share Himalaya skin care on Shopee and TikTok. You keep the full commission. There are no paid posts.</p>
    <div className="flex flex-wrap gap-2">
      <Link to="/creator/$section" params={{ section: "signup" }} className="hcf-btn is-primary">Sign up</Link>
      <UseSampleCreator setMe={setMe} />
    </div>
    <div className="hcf-card"><h3 className="hcf-section-title">How it works</h3><StepList steps={steps} isDone={guide.isDone} /></div>
  </>
  const next = steps.find((s) => !guide.isDone(s.id))
  return <>
    <div className="grid gap-1"><h2 className="hcf-trunc">Hi, {me.name.split(" ")[0]}</h2><span className="flex flex-wrap items-center gap-2"><Pill tone={me.status === "WAITING" ? "warning" : me.status === "REJECTED" ? "danger" : "success"}>{me.status === "WAITING" ? "Waiting for approval" : STATUS_LABEL[me.status]}</Pill><Pill>{TIER_LABEL[me.tier]}</Pill></span></div>
    <div className="hcf-card grid gap-3">
      <div className="flex items-start justify-between gap-3">
        <span className="grid"><small className="muted text-xs">Your commission</small><strong className="text-[20px] leading-7 font-semibold num">{LADDER.find((l) => l.tier === me.tier)!.rate}</strong></span>
        {me.tier !== "NANO" && <Proposed />}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Mini label="Followers" value={fmtFollowers(me.followers)} /><Mini label="Videos" value={num(me.videos.length)} /><Mini label="Sample requests" value={num(me.sampleRequests.length)} />
      </div>
    </div>
    {next && <div className="hcf-card grid gap-2"><small className="muted text-xs">Next step</small><strong>{next.title}</strong><p className="sec text-[13px]">{next.text}</p><Link to={next.to as never} className="hcf-btn is-primary justify-self-start">Go</Link></div>}
    <div className="hcf-card"><h3 className="hcf-section-title">Your steps</h3><StepList steps={steps} isDone={guide.isDone} /></div>
    <Button variant="ghost" onClick={() => { setMe(null); toast("Signed out of the creator view") }}>Sign out</Button>
  </>
}

const Mini = ({ label, value }: { label: string; value: string }) => <span className="grid gap-0.5 rounded-lg bg-[var(--bg-subtle)] p-2"><b className="num font-semibold">{value}</b><small className="muted text-[11px] leading-4">{label}</small></span>

function StepList({ steps, isDone }: { steps: typeof GUIDE_STEPS; isDone: (id: string) => boolean }) {
  return <ol className="cp-steps">
    {steps.map((s, i) => <li key={s.id} className="cp-step">
      <span className={"hcf-step-mark" + (isDone(s.id) ? " is-done" : "")} aria-hidden>{isDone(s.id) ? <Check size={14} /> : i + 1}</span>
      <Link to={s.to as never} className="min-w-0"><Truncate text={s.title} className="font-medium" /></Link>
    </li>)}
  </ol>
}

// ---------- sign up ----------
const SIGNUP = /* GraphQL */ `
  mutation SignUp($handle: String!, $name: String!, $platform: Platform!, $followers: Int!, $affiliateCenter: Boolean) {
    signUpCreator(handle: $handle, name: $name, platform: $platform, followers: $followers, affiliateCenter: $affiliateCenter) { id handle tier }
  }
`
function SignupSection({ me, setMe }: { me: Me | null; setMe: (id: string | null) => void }) {
  const navigate = useNavigate()
  const signUp = useGqlMutation<{ signUpCreator: { id: string; handle: string; tier: Tier } }>(SIGNUP)
  const [name, setName] = useState("")
  const [handle, setHandle] = useState("")
  const [followers, setFollowers] = useState("")
  const [center, setCenter] = useState(true)
  const [tiktok, setTiktok] = useState(false)
  const [tiktokHandle, setTiktokHandle] = useState("")
  const [instagram, setInstagram] = useState("")
  const [err, setErr] = useState<string | null>(null)

  if (me) return <>
    <h2>You are signed up</h2>
    <div className="hcf-card grid gap-2">
      <strong>@{me.handle}</strong>
      <span className="sec text-[13px]">{TIER_LABEL[me.tier]} tier, {fmtFollowers(me.followers)} followers. {me.affiliateCenter ? "Affiliate Center access on." : "No Affiliate Center access yet."}</span>
      <Pill tone={me.status === "WAITING" ? "warning" : "success"} className="justify-self-start">{me.status === "WAITING" ? "Waiting for approval by the Himalaya team" : STATUS_LABEL[me.status]}</Pill>
    </div>
    <Button onClick={() => setMe(null)}>Sign up someone else</Button>
  </>

  const count = Number(followers.replace(/[^\d]/g, ""))
  const tier = followers ? tierFor(count) : null
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const h = handle.trim().replace(/^@/, "")
    if (!/^[a-zA-Z0-9._]{3,30}$/.test(h)) return setErr("Use 3 to 30 letters, numbers, dots or underscores for the Shopee username.")
    if (!followers || !Number.isFinite(count)) return setErr("Add your follower count.")
    setErr(null)
    try {
      const res = await signUp.mutateAsync({ handle: h, name: name.trim() || h, platform: tiktok ? "BOTH" : "SHOPEE", followers: count, affiliateCenter: center })
      storage.set("creator-profile:" + res.signUpCreator.id, { tiktok: tiktok ? tiktokHandle.trim().replace(/^@/, "") : "", instagram: instagram.trim().replace(/^@/, "") })
      setMe(res.signUpCreator.id)
      completeStep("creator.signup")
      toast(`Welcome, @${res.signUpCreator.handle}. The Himalaya team reviews your account.`)
      navigate({ to: "/creator/$section", params: { section: "links" } })
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Could not sign up.") }
  }

  return <form className="grid gap-3" onSubmit={submit} noValidate>
    <h2>Sign up</h2>
    <p className="cp-lead">Start with Shopee. Add TikTok and Instagram if you post there too.</p>
    <div className="hcf-card grid gap-3">
      <div className="flex items-center justify-between gap-2"><h3 className="hcf-section-title mb-0">1. Shopee</h3><Pill tone="brand">First</Pill></div>
      <Field label="Your name"><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" name="name" placeholder="Name on your profile" /></Field>
      <Field label="Shopee username"><Input value={handle} onChange={(e) => setHandle(e.target.value)} name="handle" placeholder="@yourname" autoCapitalize="none" /></Field>
      <Field label="Followers" hint={tier ? `${TIER_LABEL[tier]} tier (${TIER_RANGE[tier].toLowerCase()} followers)` : "Your biggest account. It sets your tier."}>
        <Input value={followers} onChange={(e) => setFollowers(e.target.value)} name="followers" inputMode="numeric" placeholder="For example 4800" />
      </Field>
      <Switch label="Affiliate Center access" hint="You can open Shopee Affiliate Center. Nano creators request samples through it." checked={center} onChange={(e) => setCenter(e.target.checked)} />
    </div>
    <div className="hcf-card grid gap-3">
      <div className="flex items-center justify-between gap-2"><h3 className="hcf-section-title mb-0">2. TikTok and Instagram</h3><Pill>Optional</Pill></div>
      <Switch label="I also post on TikTok" hint="You get TikTok Shop links too." checked={tiktok} onChange={(e) => setTiktok(e.target.checked)} />
      {tiktok && <Field label="TikTok username"><Input value={tiktokHandle} onChange={(e) => setTiktokHandle(e.target.value)} name="tiktok" placeholder="@yourname" autoCapitalize="none" /></Field>}
      <Field label="Instagram username" hint="For reference only. Links are for Shopee and TikTok."><Input value={instagram} onChange={(e) => setInstagram(e.target.value)} name="instagram" placeholder="@yourname" autoCapitalize="none" /></Field>
    </div>
    {err && <Notice tone="danger">{err}</Notice>}
    <Button type="submit" variant="primary" disabled={signUp.isPending}>Create my account</Button>
  </form>
}

// ---------- links ----------
async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0"
    document.body.appendChild(t); t.select()
    const ok = document.execCommand("copy"); t.remove(); return ok
  }
}

function LinksSection({ me }: { me: Me | null }) {
  const [tab, setTab] = useState<"SHOPEE" | "TIKTOK">("SHOPEE")
  const [copied, setCopied] = useState<string | null>(null)
  const { data, isLoading, error } = useGql<{ products: Product[] }>(`query CreatorProducts { products { id name short bundle shopeeExample tiktokExample } }`)
  const copy = async (p: Product) => {
    const link = tab === "SHOPEE" ? p.shopeeExample : p.tiktokExample
    await copyText(link)
    setCopied(p.id + tab)
    completeStep("creator.copy-link")
    toast(`Copied the ${tab === "SHOPEE" ? "Shopee" : "TikTok"} link for ${p.short}`)
  }
  return <>
    <h2>Your links</h2>
    <p className="cp-lead">Copy a product link and paste it in your post or yellow cart.</p>
    <Tabs label="Link type" value={tab} onChange={setTab} options={[{ value: "SHOPEE", label: "Shopee share link" }, { value: "TIKTOK", label: "TikTok Shop link" }]} />
    {isLoading ? <Loading /> : error ? <ErrorState error={error} /> : <ul className="grid gap-2" aria-label="Product links">
      {data!.products.map((p) => {
        const link = tab === "SHOPEE" ? p.shopeeExample : p.tiktokExample
        return <li key={p.id} className="cp-copy">
          <span><Truncate as="strong" className="font-medium" text={p.name} /><Truncate as="small" text={link} /></span>
          <Button size="sm" icon={copied === p.id + tab ? Check : Copy} onClick={() => copy(p)} aria-label={`Copy link for ${p.name}`}>{copied === p.id + tab ? "Copied" : "Copy"}</Button>
        </li>
      })}
    </ul>}
    <CommissionCard me={me} />
  </>
}

function CommissionCard({ me }: { me: Me | null }) {
  return <div className="hcf-card grid gap-2">
    <div className="flex items-center justify-between gap-2"><h3 className="hcf-section-title mb-0">Commission</h3><small className="muted text-xs">Full commission, no paid posts</small></div>
    <ul className="cp-list">
      {LADDER.map((l) => <li key={l.tier}>
        <span className="flex items-center gap-2"><i className="inline-block size-2 rounded-full" style={{ background: TIER_COLOR[l.tier] }} /><strong className="font-medium">{TIER_LABEL[l.tier]}</strong>{me?.tier === l.tier && <Pill tone="brand">You</Pill>}</span>
        <span className="flex items-center gap-2 num">{l.rate}{l.current ? <Pill tone="success">Current</Pill> : <Proposed />}</span>
      </li>)}
    </ul>
  </div>
}

// ---------- samples ----------
const REQUEST = /* GraphQL */ `mutation RequestSample($affiliateId: ID!, $skus: [String!]!) { requestSample(affiliateId: $affiliateId, skus: $skus) { id route status } }`
const TRACK: SampleStatus[] = ["REQUESTED", "APPROVED", "SHIPPED", "DELIVERED"]

function SamplesSection({ me, setMe }: { me: Me | null; setMe: (id: string) => void }) {
  const [skus, setSkus] = useState<string[]>([])
  const request = useGqlMutation(REQUEST)
  const { data } = useGql<{ products: Product[] }>(`query CreatorProducts { products { id name short bundle shopeeExample tiktokExample } }`)
  if (!me) return <><h2>Samples</h2><NeedsSignup setMe={setMe} text="Sign up to request up to 3 products to try." /></>
  const nano = me.tier === "NANO"
  const toggle = (id: string) => setSkus((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 3 ? s : [...s, id]))
  const send = async () => {
    try {
      await request.mutateAsync({ affiliateId: me.id, skus })
      completeStep("creator.request-samples")
      toast(`Requested ${skus.length} ${skus.length === 1 ? "sample" : "samples"}`)
      setSkus([])
    } catch (e) { toast(e instanceof Error ? e.message : "Could not request samples.") }
  }
  return <>
    <h2>Samples</h2>
    <p className="cp-lead">Pick 3 products to try. {nano ? "As a Nano creator you request them in Shopee Seller Center." : "For your tier the Himalaya team ships them by hand."}</p>
    {nano && !me.affiliateCenter && <Notice tone="warning">Seller Center requests need Affiliate Center access. Turn it on in Shopee first.</Notice>}
    <div className="cp-skus" role="group" aria-label="Products">
      {(data?.products ?? []).map((p) => {
        const on = skus.includes(p.id)
        const off = !on && skus.length >= 3
        return <label key={p.id} className={"cp-sku" + (on ? " is-on" : "")} aria-disabled={off}>
          <input type="checkbox" checked={on} disabled={off} onChange={() => toggle(p.id)} />
          <span className="min-w-0 flex-1"><Truncate text={p.name} className="font-medium" /></span>
          {p.bundle && <Pill>Bundle</Pill>}
        </label>
      })}
    </div>
    <div className="flex items-center justify-between gap-2">
      <small className="muted text-xs num">{skus.length} of 3 chosen. Route: {nano ? "Seller Center" : "manual shipment"}</small>
      <Button variant="primary" icon={Package} disabled={!skus.length || request.isPending} onClick={send}>Request {skus.length || ""} {skus.length === 1 ? "sample" : "samples"}</Button>
    </div>
    <h3 className="hcf-section-title mb-0 mt-2">Your requests</h3>
    {me.sampleRequests.length === 0 ? <p className="sec text-[13px]">No requests yet.</p> : <ul className="grid gap-2" aria-label="Your sample requests">
      {me.sampleRequests.map((r) => <li key={r.id} className="hcf-card grid gap-2" data-sample-request={r.status}>
        <div className="flex items-start justify-between gap-2">
          <span className="min-w-0 grid"><Truncate as="strong" className="font-medium" text={r.products.map((p) => p.short).join(", ")} /><small className="muted text-xs">{r.route === "SELLER_CENTER" ? "Seller Center" : "Manual shipment"}, {date(r.createdAt)}</small></span>
          <Pill tone={r.status === "REJECTED" ? "danger" : r.status === "DELIVERED" ? "success" : "brand"}>{SAMPLE_STATUS_LABEL[r.status]}</Pill>
        </div>
        {r.status !== "REJECTED" && <div className="cp-track" aria-label={`Status ${SAMPLE_STATUS_LABEL[r.status]}`}>
          {TRACK.map((s, i) => <span key={s} className={i <= TRACK.indexOf(r.status) ? "is-on" : ""}>{SAMPLE_STATUS_LABEL[s]}</span>)}
        </div>}
      </li>)}
    </ul>}
  </>
}

// ---------- upload ----------
function UploadSection({ me, setMe }: { me: Me | null; setMe: (id: string) => void }) {
  const [platform, setPlatform] = useState<Platform>(me?.platform === "TIKTOK" ? "TIKTOK" : "SHOPEE")
  if (!me) return <><h2>Upload a video</h2><NeedsSignup setMe={setMe} text="Sign up to send videos and see your score." /></>
  return <>
    <h2>Upload a video</h2>
    <p className="cp-lead">Paste your shop link first, check the caption, then add the video. Scoring uses rules only. The face tag uses a small face detector that runs on your phone. You see your score straight away.</p>
    <PlatformTabs value={platform} onChange={setPlatform} />
    <VideoChecker key={platform} variant="creator" platform={platform} affiliateId={me.id} creatorHandle={me.handle} onSaved={() => completeStep("creator.upload-video")} />
    <h3 className="hcf-section-title mb-0 mt-2">Your videos</h3>
    {me.videos.length === 0 ? <p className="sec text-[13px]">No videos yet.</p> : <ul className="cp-list hcf-card" aria-label="Your videos">
      {me.videos.map((v) => <li key={v.id}>
        <span className="grid min-w-0"><Truncate text={v.fileName} className="font-medium" /><small className="muted text-xs">{timeAgo(v.createdAt)}, score {v.score}%</small></span>
        <VideoStatusPill status={v.status} />
      </li>)}
    </ul>}
  </>
}

// ---------- tier ----------
function TierSection({ me }: { me: Me | null }) {
  useEffect(() => { completeStep("creator.see-tier") }, [])
  const idx = me ? LADDER.findIndex((l) => l.tier === me.tier) : -1
  const next = idx >= 0 ? LADDER[idx + 1] : undefined
  return <>
    <h2>Your tier</h2>
    {me ? <div className="hcf-card grid gap-2">
      <small className="muted text-xs">Current tier</small>
      <strong className="text-[20px] leading-7 font-semibold">{TIER_LABEL[me.tier]}, {LADDER[idx].rate}</strong>
      <span className="sec text-[13px] num">{num(me.followers)} followers. {next ? `${num(next.min - me.followers)} more followers to reach ${TIER_LABEL[next.tier]} (${next.rate}, proposed).` : "You are on the top tier."}</span>
    </div> : <p className="cp-lead">Your tier follows your follower count. Sign up to see where you stand.</p>}
    <div className="cp-ladder" aria-label="Tier ladder">
      {[...LADDER].reverse().map((l) => <div key={l.tier} className={"cp-rung" + (me?.tier === l.tier ? " is-current" : "")} aria-current={me?.tier === l.tier ? "step" : undefined}>
        <i style={{ background: TIER_COLOR[l.tier] }} />
        <span className="min-w-0"><strong>{TIER_LABEL[l.tier]}</strong>{me?.tier === l.tier && <> <Pill tone="brand">You</Pill></>}<small>{TIER_RANGE[l.tier]} followers, {l.tier === "NANO" ? "Seller Center samples" : "manual shipment"}</small></span>
        <span className="cp-rate"><b>{l.rate}</b>{l.current ? <Pill tone="success">Current</Pill> : <Proposed />}</span>
      </div>)}
    </div>
    <p className="sec text-[13px]">Rates above Nano are proposed and not final. Full commission, no paid posts.</p>
  </>
}
