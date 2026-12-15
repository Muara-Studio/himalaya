// Guide state: which steps are done ("hcf:guide"), which roles saw the tour ("hcf:tour-seen"), and the running tour.
import { useSyncExternalStore } from "react"
import { storage } from "@/store/store"
import type { Role } from "@/store/types"
import { GUIDE_STEPS, TOURS } from "./steps"

interface State {
  done: Record<string, string> // step id -> ISO time
  seen: Role[]
  tour: { role: Role; index: number } | null
}

let state: State = { done: storage.get("guide", {}), seen: storage.get("tour-seen", []), tour: null }
const listeners = new Set<() => void>()
const set = (next: Partial<State>) => {
  state = { ...state, ...next }
  storage.set("guide", state.done)
  storage.set("tour-seen", state.seen)
  listeners.forEach((fn) => fn())
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

/** Ticks a guide step. Safe to call many times. Unknown ids are ignored with a console warning in dev. */
export function completeStep(id: string) {
  if (state.done[id]) return
  if (!GUIDE_STEPS.some((s) => s.id === id)) { if (import.meta.env.DEV) console.warn("Unknown guide step", id); return }
  set({ done: { ...state.done, [id]: new Date().toISOString() } })
}

export const isStepDone = (id: string) => !!state.done[id]

export function resetGuide() {
  set({ done: {}, tour: null })
}

export function useGuide() {
  const s = useSyncExternalStore(subscribe, () => state)
  return {
    done: s.done,
    isDone: (id: string) => !!s.done[id],
    stepsFor: (role: Role) => GUIDE_STEPS.filter((x) => x.role === role),
    progress: (role: Role) => {
      const steps = GUIDE_STEPS.filter((x) => x.role === role)
      return { done: steps.filter((x) => s.done[x.id]).length, total: steps.length }
    },
  }
}

// ---- tour ----
export function startTour(role: Role, index = 0) {
  set({ tour: { role, index }, seen: state.seen.includes(role) ? state.seen : [...state.seen, role] })
}
export function stopTour() {
  set({ tour: null })
}
export function moveTour(by: number) {
  if (!state.tour) return
  const index = state.tour.index + by
  if (index < 0) return
  if (index >= TOURS[state.tour.role].length) return stopTour()
  set({ tour: { ...state.tour, index } })
}
export const hasSeenTour = (role: Role) => state.seen.includes(role)
export function useTour() {
  return useSyncExternalStore(subscribe, () => state.tour)
}
