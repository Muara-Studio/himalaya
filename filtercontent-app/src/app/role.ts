// The demo role (top bar switcher). Stored as "hcf:role". Read it with useRole(), change it with setRole().
import { useSyncExternalStore } from "react"
import { storage } from "@/store/store"
import type { Role } from "@/store/types"

export const ROLES: { id: Role; label: string; caption: string; actor: string; home: string }[] = [
  { id: "TEAM", label: "Himalaya team", caption: "Approves names, videos and samples", actor: "Himalaya team", home: "/" },
  { id: "DESHA", label: "Desha 17", caption: "Agency, submits the monthly list", actor: "Desha 17", home: "/submissions" },
  { id: "CREATOR", label: "Creator view", caption: "The creator portal on a phone", actor: "Creator", home: "/creator" },
]

let role: Role = storage.get<Role>("role", "TEAM")
const listeners = new Set<() => void>()

export const getRole = () => role
export const roleInfo = (r: Role = role) => ROLES.find((x) => x.id === r)!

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
