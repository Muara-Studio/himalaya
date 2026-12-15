// #/guide: one checklist per role. Steps tick themselves (features/guide completeStep), each step deep-links
// into its screen (switching role when needed), a progress bar per role and overall, "Start tour" per role,
// and "How video checks work": every rule, its source, and whether it is automatic.
import { Link } from "@tanstack/react-router"
import { ArrowRight, Book, Check, Play, Video } from "@/components/icons"
import { Button, PageHead, Panel, Pill, Progress, Table, buttonClass, toast } from "@/components/ui"
import { SCORE_RULE, startTour, useGuide, VIDEO_RULES, type GuideStep } from "@/features/guide"
import { ROLES, roleInfo, setRole, useRole } from "@/app/role"
import type { Role } from "@/store/types"

export function GuidePage() {
  const role = useRole()
  const guide = useGuide()
  // The current role first, then the others.
  const order = [role, ...ROLES.map((r) => r.id).filter((r) => r !== role)]
  const all = order.map((r) => guide.progress(r)).reduce((a, p) => ({ done: a.done + p.done, total: a.total + p.total }), { done: 0, total: 0 })

  const tour = (r: Role) => {
    if (r !== role) { setRole(r); toast(`Now viewing as ${roleInfo(r).label}`) }
    startTour(r)
  }
  const open = (s: GuideStep) => {
    if (s.role !== role) { setRole(s.role); toast(`Now viewing as ${roleInfo(s.role).label}`) }
  }

  return <>
    <PageHead title="Guide" subtitle="Each step opens the right screen and ticks itself when you do it in the demo.">
      <Button variant="primary" icon={Play} onClick={() => tour(role)}>Start the tour</Button>
    </PageHead>
    <div className="hcf-stack">
      <Panel>
        <div className="grid gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong className="font-semibold">Your progress</strong>
            <span className="sec text-[13px] num">{all.done} of {all.total} steps done</span>
          </div>
          <Progress value={all.done} max={all.total} label="Guide progress, all roles" />
          <p className="sec text-[13px]">A step for another role switches the role for you, so it can tick. Reset demo clears the progress.</p>
        </div>
      </Panel>

      {order.map((r) => {
        const info = roleInfo(r)
        const steps = guide.stepsFor(r)
        const p = guide.progress(r)
        return <Panel key={r} title={`${info.label}`} icon={Book} pad={false} tour={r === role ? "guide-list" : undefined}
          count={<span className="num">{p.done} of {p.total}</span>}
          action={<Button size="sm" icon={Play} onClick={() => tour(r)} aria-label={`Start the tour for ${info.label}`}>Start tour</Button>}>
          <div className="px-4 pt-3 pb-1 grid gap-1">
            <span className="sec text-[13px]">{info.caption}.{r === role ? " You are viewing as this role." : ""}</span>
            <Progress value={p.done} max={p.total} thin label={`${info.label} progress`} />
          </div>
          <ol className="hcf-steps">
            {steps.map((s, i) => {
              const done = guide.isDone(s.id)
              return <li key={s.id} className={done ? "is-done" : undefined}>
                <span className="hcf-step-mark" aria-label={done ? "Done" : `Step ${i + 1}, not done`}>{done ? <Check size={15} stroke={2.5} /> : i + 1}</span>
                <span className="flex-1 min-w-0">
                  <strong className="block font-medium">{s.title}</strong>
                  <small className="block sec text-[13px]">{s.text}</small>
                </span>
                {done && <Pill tone="success" className="hidden sm:inline-flex">Done</Pill>}
                <Link to={s.to} search={(s.search ?? {}) as never} onClick={() => open(s)} className={buttonClass(done ? "ghost" : "outline", "sm")} aria-label={`Open: ${s.title}`}>
                  Open<ArrowRight size={14} />
                </Link>
              </li>
            })}
          </ol>
        </Panel>
      })}

      <Panel title="How video checks work" icon={Video} pad={false} hint={SCORE_RULE}>
        <Table label="Video check rules" rows={VIDEO_RULES} rowKey={(r) => r.key} columns={[
          { key: "rule", label: "Rule", cell: (r) => <div className="grid gap-0.5 min-w-[140px]"><span className="font-medium">{r.rule}{r.required && <span className="sec font-normal">, required</span>}</span><small className="sec text-xs md:hidden">{r.source}</small></div> },
          { key: "source", label: "Source", hide: "phone", cell: (r) => <span className="whitespace-nowrap">{r.source}</span> },
          { key: "auto", label: "Applied by", cell: (r) => r.automatic ? <Pill tone="brand">Automatic</Pill> : <Pill tone="info">Reviewer</Pill> },
          { key: "points", label: "Points", end: true, hide: "phone", cell: (r) => <span className="num whitespace-nowrap">{r.weight || "Not scored"}</span> },
          { key: "detail", label: "How", hide: "tablet", cell: (r) => <span className="sec">{r.detail}</span> },
        ]} />
      </Panel>
    </div>
  </>
}
