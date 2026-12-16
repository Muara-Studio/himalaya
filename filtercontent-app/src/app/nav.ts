// Sidebar groups per role. Add a page: add its route in src/router.tsx, then an item here.
import { Bag, Book, Database, ListCheck, Overview, Package, Percent, Phone, Report, Settings, Target, Upload, User, Video, Community, LinkIcon, QrCode, UserCheck, type IconType } from "@/components/icons"
import type { Role } from "@/store/types"
import { getAgency } from "./role"

export interface NavItem { to: string; label: string; icon: IconType; disabled?: boolean }
export interface NavGroup { label?: string; items: NavItem[] }

const crm: NavGroup = { label: "Community", items: [{ to: "", label: "Community CRM", icon: Community, disabled: true }] }

export function navFor(role: Role): NavGroup[] {
  if (role === "CREATOR") return [
    { items: [{ to: "/creator", label: "Creator home", icon: Phone }, { to: "/guide", label: "Guide", icon: Book }] },
    { label: "Creator portal", items: [
      { to: "/creator/signup", label: "Sign up", icon: User },
      { to: "/creator/links", label: "My links", icon: LinkIcon },
      { to: "/creator/samples", label: "Samples", icon: Bag },
      { to: "/creator/upload", label: "Upload video", icon: Upload },
      { to: "/creator/tier", label: "My tier", icon: Target },
    ] },
    { items: [{ to: "/settings", label: "Settings", icon: Settings }] },
  ]
  if (role === "DESHA") {
    const ag = getAgency()
    return [
    { items: [{ to: "/", label: "Overview", icon: Overview }, { to: "/guide", label: "Guide", icon: Book }] },
    { label: "Content Filter", items: [
      { to: `/agency/${ag.slug}`, label: "Agency dashboard", icon: Overview },
      // Only Desha 17 sends a monthly list in this demo.
      ...(ag.slug === "desha-17" ? [{ to: "/submissions", label: "Monthly list", icon: ListCheck }] : []),
      { to: "/claims", label: "Creator claims", icon: UserCheck },
      { to: "/database", label: "Affiliate database", icon: Database },
      { to: "/agencies", label: "Agency access", icon: QrCode },
    ] },
    crm,
    { items: [{ to: "/settings", label: "Settings", icon: Settings }] },
  ]
  }
  return [
    { items: [{ to: "/", label: "Overview", icon: Overview }, { to: "/guide", label: "Guide", icon: Book }] },
    { label: "Content Filter", items: [
      { to: "/database", label: "Affiliate database", icon: Database },
      { to: "/submissions", label: "Monthly list", icon: ListCheck },
      { to: "/videos", label: "Videos", icon: Video },
      { to: "/samples", label: "Samples", icon: Package },
      { to: "/claims", label: "Creator claims", icon: UserCheck },
    ] },
    { label: "Programme", items: [
      { to: "/commission", label: "Commission tiers", icon: Percent },
      { to: "/reports", label: "Reports", icon: Report },
      { to: "/agencies", label: "Agency access", icon: QrCode },
    ] },
    crm,
    { items: [{ to: "/settings", label: "Settings", icon: Settings }] },
  ]
}

const TITLES: Record<string, string> = {
  "/": "Overview", "/database": "Affiliate database", "/submissions": "Monthly list", "/videos": "Videos", "/samples": "Samples",
  "/commission": "Commission tiers", "/reports": "Reports", "/guide": "Guide", "/settings": "Settings", "/creator": "Creator portal",
  "/claims": "Creator claims", "/agencies": "Agency access",
}
export function pageTitle(path: string, role: Role) {
  if (TITLES[path]) return TITLES[path]
  const item = navFor(role).flatMap((g) => g.items).find((i) => i.to === path)
  if (path.startsWith("/agency/")) return "Agency dashboard"
  return item?.label ?? (path.startsWith("/creator") ? "Creator portal" : "Content Filter")
}
