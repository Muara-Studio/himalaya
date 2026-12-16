// #/agencies: Agency access (proof of concept, 16 Dec 2026). One card per agency with a QR code to its dashboard link,
// Open dashboard, Copy link and Download QR. QR codes are made in this browser by the pinned `qrcode` package (no QR web service).
import { useEffect, useState } from "react"
import { Link } from "@tanstack/react-router"
import QRCode from "qrcode"
import { ArrowRight, Copy, Download, QrCode, UserCheck } from "@/components/icons"
import { Button, buttonClass, ErrorState, Grid, Loading, PageHead, Pill, Truncate, toast } from "@/components/ui"
import { CAMPAIGN_LINE, PocBanner } from "@/features/claims"
import { useGql } from "@/gql/client"
import type { Agency } from "@/gql/types"
import { num } from "@/lib/format"

const QUERY = /* GraphQL */ `query Agencies { agencies { id slug name sample campaign dashboardUrl owned conflicts } }`

/** A QR code for a link as a PNG dataURL, made offline. */
export function useQr(text: string) {
  const [src, setSrc] = useState("")
  useEffect(() => {
    let live = true
    QRCode.toDataURL(text, { margin: 1, width: 480, errorCorrectionLevel: "M", color: { dark: "#00403F", light: "#FFFFFF" } })
      .then((url) => { if (live) setSrc(url) }).catch(() => { if (live) setSrc("") })
    return () => { live = false }
  }, [text])
  return src
}

export function AgenciesPage() {
  const { data, error, isLoading } = useGql<{ agencies: Agency[] }>(QUERY)
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorState error={error} />
  return <>
    <PageHead title="Agency access" subtitle="Each agency opens its own dashboard from a QR code or a short link." />
    <div className="hcf-stack">
      <PocBanner />
      <Grid cols={3} data-tour="agencies-cards">
        {data.agencies.map((a) => <AgencyCard key={a.id} a={a} />)}
      </Grid>
      <p className="sec text-[13px]">{CAMPAIGN_LINE}</p>
    </div>
  </>
}

function AgencyCard({ a }: { a: Agency }) {
  const qr = useQr(a.dashboardUrl)
  const copy = async () => {
    try { await navigator.clipboard.writeText(a.dashboardUrl); toast(`Copied the link for ${a.name}`) }
    catch { toast("Copy did not work in this browser. Select the link and copy it.") }
  }
  const download = () => {
    if (!qr) return
    const link = document.createElement("a")
    link.href = qr
    link.download = `qr-${a.slug}.png`
    link.click()
    toast(`Downloaded the QR for ${a.name}`)
  }
  return <article className="hcf-card flex flex-col gap-3" aria-label={a.name} data-agency={a.slug}>
    <div className="flex items-start justify-between gap-2 min-w-0">
      <div className="grid min-w-0">
        <Truncate as="strong" className="font-semibold" text={a.name} />
        <Truncate as="small" className="sec text-[13px]" text={a.campaign} />
      </div>
      {a.sample ? <Pill>Sample</Pill> : <Pill tone="brand">Albarsha group</Pill>}
    </div>
    <div className="hcf-qr">{qr ? <img src={qr} alt={`QR code for the ${a.name} dashboard`} data-qr-for={a.dashboardUrl} /> : <QrCode size={40} className="muted" />}</div>
    <Truncate className="sec text-xs text-center" text={a.dashboardUrl.replace("https://", "")} />
    <div className="flex gap-4 justify-center text-[13px]">
      <span className="inline-flex items-center gap-1"><UserCheck size={15} className="text-brand" /><b className="num font-medium">{num(a.owned)}</b> creators</span>
      <span className={a.conflicts ? "text-danger" : "sec"}><b className="num font-medium">{num(a.conflicts)}</b> {a.conflicts === 1 ? "conflict" : "conflicts"}</span>
    </div>
    <div className="mt-auto grid gap-2">
      <Link to="/agency/$slug" params={{ slug: a.slug }} className={buttonClass("primary") + " justify-center"} aria-label={`Open dashboard: ${a.name}`}>Open dashboard<ArrowRight size={16} /></Link>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" icon={Copy} onClick={copy} aria-label={`Copy link: ${a.name}`}>Copy link</Button>
        <Button size="sm" icon={Download} onClick={download} disabled={!qr} aria-label={`Download QR: ${a.name}`}>Download QR</Button>
      </div>
    </div>
  </article>
}
