// The demo role (top bar switcher). Stored as "hcf:role". Read it with useRole(), change it with setRole().
import { useSyncExternalStore } from "react"
import { storage } from "@/store/store"
import type { Role } from "@/store/types"
import { AGENCIES } from "@/store/seed"

export const ROLES: { id: Role; label: string; caption: string; actor: string; home: string }[] = [
  { id: "TEAM", label: "Himalaya team", caption: "Approves names, videos and samples", actor: "Himalaya team", home: "/" },
  { id: "DESHA", label: "Desha 17", caption: "Agency, submits the monthly list", actor: "Desha 17", home: "/submissions" },
  { id: "CREATOR", label: "Creator view", caption: "The creator portal on a phone", actor: "Creator", home: "/creator" },
]

let role: Role = storage.get<Role>("role", "TEAM")
const listeners = new Set<() => void>()

export const getRole = () => role
/** The agency the agency view acts as (16 Dec 2026). Desha 17 by default; #/agency/:slug switches it. Stored as "hcf:agency". */
let agencySlug: string = storage.get<string>("agency", "desha-17")
export const agencyBySlug = (slug: string) => AGENCIES.find((a) => a.slug === slug)
export const getAgency = () => agencyBySlug(agencySlug) ?? AGENCIES[0]
export function setAgency(slug: string) {
  if (!agencyBySlug(slug) || slug === agencySlug) return
  agencySlug = slug
  storage.set("agency", slug)
  listeners.forEach((fn) => fn())
}
export function useAgency() {
  const slug = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => agencySlug)
  return agencyBySlug(slug) ?? AGENCIES[0]
}
/** Role details. The agency role carries the current agency's name (Desha 17, or a sample agency). */
export const roleInfo = (r: Role = role) => {
  const base = ROLES.find((x) => x.id === r)!
  if (r !== "DESHA") return base
  const ag = getAgency()
  return ag.slug === "desha-17" ? base : { ...base, label: ag.name, actor: ag.name, caption: "Agency, registers creators", home: `/agency/${ag.slug}` }
}

export function setRole(next: Role) {
  role = next
  storage.set("role", next)
  listeners.forEach((fn) => fn())
}

export function useRole(): Role {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => role)
}

/** The creator the "Creator view" acts as. Stored as "hcf:creator" (an affiliate id). The creator agent owns sign-up. */
export const getCreatorId = () => storage.get<string | null>("creator", null)
export const setCreatorId = (id: string | null) => (id ? storage.set("creator", id) : storage.remove("creator"))
