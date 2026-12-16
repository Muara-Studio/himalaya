// App shell: sidebar with groups, top bar (breadcrumb, Sample data, role switcher, Guide, Reset demo), phone drawer.
// Copied from the Providea Loyalty DashboardShell pattern. Navigation per role lives in nav.ts.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router"
import { Book, ChevronDown, Lock, Menu, Mountain, Refresh, X } from "@/components/icons"
import { Button, Dialog, SampleTag, Toaster, toast } from "@/components/ui"
import { CoachMarks, resetGuide, startTour, useFirstVisitTour } from "@/features/guide"
import { gql, queryClient, useGql } from "@/gql/client"
import { initials } from "@/lib/format"
import type { Role } from "@/store/types"
import { navFor, pageTitle, type NavItem } from "./nav"
import { ROLES, roleInfo, setCreatorId, setRole, useAgency, useRole } from "./role"

const COUNTS = /* GraphQL */ `query ShellCounts { stats { waitingCount videosToReview samplesToApprove openConflicts } }`

export function Shell() {
  const role = useRole()
  useAgency() // re-render the sidebar and role label when the agency view changes
  const path = useRouterState({ select: (s) => s.location.pathname })
  const drawer = useRef<HTMLDialogElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const navigate = useNavigate()
  useFirstVisitTour(role)

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)")
    const onChange = (e: MediaQueryListEvent) => { if (e.matches) drawer.current?.close() }
    wide.addEventListener("change", onChange)
    return () => wide.removeEventListener("change", onChange)
  }, [])

  useEffect(() => { drawer.current?.close(); window.scrollTo(0, 0) }, [path])

  const title = pageTitle(path, role)
  const switchRole = (next: Role) => {
    setRole(next)
    navigate({ to: roleInfo(next).home })
    toast(`Now viewing as ${roleInfo(next).label}`)
  }
  const reset = async () => {
    await gql(`mutation { resetDemo }`)
    resetGuide()
    setCreatorId(null)
    await queryClient.resetQueries()
    setConfirmReset(false)
    toast("Demo reset to the sample data")
  }

  const actions = (inDrawer = false) => <>
    {!inDrawer && <SampleTag />}
    <RoleSwitcher role={role} onSelect={switchRole} inline={inDrawer} />
    <Button size="sm" icon={Book} onClick={() => { drawer.current?.close(); startTour(role) }} data-tour="top-guide">Guide</Button>
    <Button size="sm" variant="ghost" icon={Refresh} onClick={() => { drawer.current?.close(); setConfirmReset(true) }}>Reset demo</Button>
  </>

  return <div className="hcf-app">
    <aside className="hcf-sidebar" aria-label="Main menu"><Sidebar role={role} path={path} /></aside>
    <dialog className="hcf-nav-drawer" ref={drawer} aria-label="Main menu" onClick={(e) => { if (e.target === e.currentTarget) drawer.current?.close() }}>
      <div className="hcf-sidebar">
        <Sidebar role={role} path={path} close={() => drawer.current?.close()} />
        <div className="hcf-drawer-shortcuts">{actions(true)}</div>
      </div>
    </dialog>
    <div className="hcf-main">
      <header className="hcf-topbar">
        <nav className="hcf-breadcrumb" aria-label="Location"><span>Content Filter</span><span aria-hidden>/</span><strong>{title}</strong></nav>
        <div className="hcf-top-actions">{actions()}</div>
      </header>
      <header className="hcf-mobile-bar">
        <button className="hcf-menu-toggle" type="button" aria-haspopup="dialog" aria-label="Open menu" onClick={() => drawer.current?.showModal()}><Menu size={20} /></button>
        <span>{title}</span>
        <SampleTag />
      </header>
      <main className="hcf-content" id="main"><Outlet /></main>
    </div>
    <Dialog open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset the demo?"
      footer={<><Button onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="primary" onClick={reset}>Reset demo</Button></>}>
      <p className="sec">Every change you made in this browser goes back to the sample data: decisions, uploads, videos, samples and guide progress. Nothing leaves your browser.</p>
    </Dialog>
    <CoachMarks />
    <Toaster />
  </div>
}

function Sidebar({ role, path, close }: { role: Role; path: string; close?: () => void }) {
  const { data } = useGql<{ stats: { waitingCount: number; videosToReview: number; samplesToApprove: number; openConflicts: number } }>(COUNTS)
  const counts: Record<string, number | undefined> = role === "TEAM" ? { "/submissions": data?.stats.waitingCount, "/videos": data?.stats.videosToReview, "/samples": data?.stats.samplesToApprove, "/claims": data?.stats.openConflicts } : {}
  const info = roleInfo(role)
  const current = (item: NavItem) => item.to === "/" ? path === "/" : item.to === "/creator" ? path === "/creator" : path === item.to || path.startsWith(item.to + "/")

  return <>
    <div className="hcf-brand-head">
      <Link to="/" className="hcf-logo" onClick={close}>
        <span className="hcf-logo-mark" aria-hidden><Mountain size={17} /></span>
        <span><strong>Himalaya Hub</strong><small>by Albarsha</small></span>
      </Link>
      {close && <button className="hcf-menu-toggle" type="button" aria-label="Close menu" onClick={close}><X size={17} /></button>}
    </div>
    <nav className="hcf-nav" aria-label="Pages">
      {navFor(role).map((group, i) => <div className="hcf-nav-group" key={i}>
        {group.label && <small>{group.label}</small>}
        {group.items.map((item) => item.disabled
          ? <span key={item.label} className="hcf-nav-item" aria-disabled="true" title="Comes after the Content Filter">
              <Lock size={18} /><span className="grid leading-tight"><span className="hcf-trunc">{item.label}</span><em>Coming next</em></span>
            </span>
          : <Link key={item.to} to={item.to} className={"hcf-nav-item" + (current(item) ? " is-current" : "")} aria-current={current(item) ? "page" : undefined}
              data-tour={"nav-" + (item.to === "/" ? "overview" : item.to.slice(1).replace(/\//g, "-"))} onClick={close}>
              <item.icon size={19} /><span>{item.label}</span>
              {!!counts[item.to] && <b className="hcf-nav-count num">{counts[item.to]!.toLocaleString("en-US")}</b>}
            </Link>)}
      </div>)}
    </nav>
    <div className="hcf-user">
      <span className="hcf-avatar" aria-hidden>{initials(info.label)}</span>
      <span><strong>{info.label}</strong><small>{role === "TEAM" ? "Himalaya Wellness ID" : role === "DESHA" ? (info.label === "Desha 17" ? "Agency, Albarsha group" : "Sample agency") : "Creator portal"}</small></span>
    </div>
  </>
}

function RoleSwitcher({ role, onSelect, inline }: { role: Role; onSelect: (r: Role) => void; inline?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false }
    document.addEventListener("click", onDoc)
    return () => document.removeEventListener("click", onDoc)
  }, [])
  const menu: ReactNode = <div className="hcf-role-menu" role="group" aria-label="View as">
    {ROLES.map((x) => roleInfo(x.id)).map((r) => <button key={r.id} type="button" aria-pressed={r.id === role} onClick={() => { if (ref.current) ref.current.open = false; if (r.id !== role) onSelect(r.id) }}>
      <span className="hcf-role-dot" aria-hidden>{r.id === role ? <CheckSmall /> : null}</span>
      <span><strong>{r.label}</strong><small>{r.caption}</small></span>
    </button>)}
  </div>
  if (inline) return <div><small className="block px-2 pb-1 muted text-xs">View as</small>{menu}</div>
  return <details className="hcf-role" ref={ref} data-tour="top-role">
    <summary aria-label={`View as: ${roleInfo(role).label}. Change role`}><span className="hcf-role-dot" aria-hidden><UserSmall /></span>{roleInfo(role).label}<ChevronDown size={14} /></summary>
    {menu}
  </details>
}

const CheckSmall = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12l5 5l10 -10" /></svg>
const UserSmall = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" /><path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" /></svg>
