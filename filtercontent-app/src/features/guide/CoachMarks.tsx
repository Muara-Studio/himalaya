// Coach marks: spotlights the element with data-tour="<target>" for the current tour stop, with Back / Next / Skip.
// Mounted once in the app shell. Start a tour with startTour(role); the shell starts it on a role's first visit.
import { useEffect, useLayoutEffect, useState } from "react"
import { useNavigate, useRouterState } from "@tanstack/react-router"
import { Button } from "@/components/ui"
import { X } from "@/components/icons"
import { TOURS } from "./steps"
import { moveTour, stopTour, useTour } from "./store"

type Box = { top: number; left: number; width: number; height: number }
const PAD = 6

function findTarget(target: string): HTMLElement | null {
  // The first visible match (the sidebar exists twice: desktop and the phone drawer).
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`))
  return all.find((el) => el.getClientRects().length > 0) ?? null
}

export function CoachMarks() {
  const tour = useTour()
  const navigate = useNavigate()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const stop = tour ? TOURS[tour.role][tour.index] : null
  const total = tour ? TOURS[tour.role].length : 0
  const [box, setBox] = useState<Box | null>(null)
  const [ready, setReady] = useState(false)

  // Go to the stop's page.
  useEffect(() => {
    if (!stop) return
    if (path !== stop.to) navigate({ to: stop.to, search: stop.search ?? {} } as never)
  }, [stop, path, navigate])

  // Find the element (it may render a little later), scroll it into view, and track its box.
  useLayoutEffect(() => {
    setBox(null)
    setReady(false)
    if (!stop || path !== stop.to) return
    let tries = 0
    let el: HTMLElement | null = null
    let frame = 0
    const measure = () => {
      if (!el) return
      const r = el.getBoundingClientRect()
      setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 })
    }
    const look = () => {
      el = findTarget(stop.target)
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior })
        measure()
        setReady(true)
      } else if (tries++ < 15) frame = window.setTimeout(look, 100)
      else setReady(true) // no target on this page: show the card in the middle
    }
    look()
    const onMove = () => measure()
    window.addEventListener("resize", onMove)
    window.addEventListener("scroll", onMove, true)
    return () => { window.clearTimeout(frame); window.removeEventListener("resize", onMove); window.removeEventListener("scroll", onMove, true) }
  }, [stop, path])

  useEffect(() => {
    if (!tour) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") stopTour()
      if (e.key === "ArrowRight") moveTour(1)
      if (e.key === "ArrowLeft") moveTour(-1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [tour])

  if (!tour || !stop || !ready) return null

  // Card position: under the target if there is room, else above it, else in the middle. Phones: bottom of the screen.
  const vw = window.innerWidth, vh = window.innerHeight
  const cardW = Math.min(340, vw - 24)
  let style: React.CSSProperties
  if (vw < 640 || !box) style = vw < 640 ? { left: 12, right: 12, bottom: 12, width: "auto" } : { left: (vw - cardW) / 2, top: vh / 2 - 100 }
  else {
    const left = Math.min(Math.max(12, box.left), vw - cardW - 12)
    // The card is up to ~260 px tall; when neither side has room (tall targets), pin it to the bottom-right corner so Next stays clickable.
    style = box.top + box.height + 270 < vh ? { left, top: box.top + box.height + 10 }
      : box.top > 270 ? { left, top: box.top - 10, transform: "translateY(-100%)" }
      : { right: 24, bottom: 24 }
  }

  return <>
    <div className={"hcf-coach-scrim" + (box ? "" : " is-dim")} onClick={() => stopTour()} aria-hidden />
    {box && <div className="hcf-coach-spot" style={box} aria-hidden />}
    <div className="hcf-coach" role="dialog" aria-modal="false" aria-labelledby="hcf-coach-title" style={style}>
      <header><span className="num">Step {tour.index + 1} of {total}</span><Button variant="ghost" size="sm" icon={X} aria-label="Close the guide" onClick={stopTour} /></header>
      <h2 id="hcf-coach-title">{stop.title}</h2>
      <p>{stop.body}</p>
      <footer>
        <Button variant="ghost" size="sm" onClick={stopTour}>Skip</Button>
        <div className="flex gap-2">
          {tour.index > 0 && <Button size="sm" onClick={() => moveTour(-1)}>Back</Button>}
          <Button size="sm" variant="primary" onClick={() => moveTour(1)}>{tour.index + 1 === total ? "Done" : "Next"}</Button>
        </div>
      </footer>
    </div>
  </>
}
