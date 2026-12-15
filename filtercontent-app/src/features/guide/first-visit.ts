import { useEffect } from "react"
import type { Role } from "@/store/types"
import { hasSeenTour, startTour } from "./store"

/** Starts the role's tour once, on its first visit. Add ?tour=off to the URL hash to skip it (used by screenshots). */
export function useFirstVisitTour(role: Role) {
  useEffect(() => {
    if (/[?&]tour=off/.test(window.location.hash) || hasSeenTour(role)) return
    const timer = window.setTimeout(() => startTour(role), 700)
    return () => window.clearTimeout(timer)
  }, [role])
}
