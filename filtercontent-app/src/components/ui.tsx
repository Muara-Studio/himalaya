// UI primitives. Patterns from the Providea Loyalty owner dashboard (features/owner/ui.tsx), Himalaya green accent.
// Styles live in src/styles/app.css (hcf- classes). Import from "@/components/ui".
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { ChevronDown, CircleCheck, Database, Info, Search as SearchIcon, X, type IconType } from "./icons"
import { initials } from "@/lib/format"

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ")

// ---------- Button ----------
type ButtonVariant = "primary" | "outline" | "ghost" | "danger"
export function Button({ variant = "outline", size, icon: Icon, className, children, type = "button", ...props }:
  ComponentProps<"button"> & { variant?: ButtonVariant; size?: "sm"; icon?: IconType }) {
  const iconOnly = !children
  return <button type={type} className={cx("hcf-btn", "is-" + variant, size && "is-" + size, iconOnly && "is-icon", className)} {...props}>
    {Icon && <Icon size={size === "sm" ? 15 : 17} />}{children}
  </button>
}

/** A link that looks like a button (for router links, pass the class to <Link>: buttonClass()). */
export const buttonClass = (variant: ButtonVariant = "outline", size?: "sm") => cx("hcf-btn", "is-" + variant, size && "is-" + size)

// ---------- Page head ----------
export function PageHead({ title, subtitle, badge, children, tour }: { title: string; subtitle?: ReactNode; badge?: ReactNode; children?: ReactNode; tour?: string }) {
  return <header className="hcf-page-head" data-tour={tour}>
    <div className="hcf-page-heading">
      <div className="hcf-page-heading-line"><h1>{title}</h1>{badge ?? <SampleTag />}</div>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {children && <div className="hcf-actions">{children}</div>}
  </header>
}

/** "Sample data" tag. Every screen shows one (the page head adds it by default). */
export function SampleTag({ label = "Sample data" }: { label?: string }) {
  return <span className="hcf-sample-tag"><Database size={13} />{label}</span>
}

// ---------- Panel and card ----------
export function Panel({ title, icon: Icon, count, hint, action, children, pad = true, className, tour }: {
  title?: string; icon?: IconType; count?: ReactNode; hint?: ReactNode; action?: ReactNode; children: ReactNode; pad?: boolean; className?: string; tour?: string
}) {
  return <section className={cx("hcf-panel", className)} data-tour={tour}>
    {title && <header className="hcf-panel-head">
      <h2 className="hcf-panel-title">{Icon && <Icon size={17} />}{title}{count !== undefined && <span className="hcf-panel-count">{count}</span>}</h2>
      {(hint || action) && <div className="flex items-center gap-2 ml-auto">{hint && <span className="hcf-panel-hint">{hint}</span>}{action}</div>}
    </header>}
    <div className={cx("hcf-panel-body", pad && "pad")}>{children}</div>
  </section>
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("hcf-card", className)} {...props} />
}

/** Equal-height columns. cols is the desktop count; it drops to 1 under 1024 px. */
export function Grid({ cols = 2, className, style, ...props }: ComponentProps<"div"> & { cols?: number }) {
  return <div className={cx("hcf-grid", className)} style={{ ["--cols" as string]: cols, ...style }} {...props} />
}

// ---------- Stat tile ----------
export function Stats({ cols = 4, children, tour }: { cols?: number; children: ReactNode; tour?: string }) {
  return <div className="hcf-stats" style={{ ["--cols" as string]: cols }} data-tour={tour}>{children}</div>
}
export function Stat({ label, value, of, note, icon: Icon, children }: { label: string; value: ReactNode; of?: ReactNode; note?: ReactNode; icon?: IconType; children?: ReactNode }) {
  return <div className="hcf-stat">
    <span className="hcf-stat-label">{Icon && <Icon size={15} />}{label}</span>
    <span className="hcf-stat-value">{value}{of !== undefined && <small> / {of}</small>}</span>
    {children}
    {note && <span className="hcf-stat-note">{note}</span>}
  </div>
}

// ---------- Progress ----------
export function Progress({ value, max = 100, thin, label, color }: { value: number; max?: number; thin?: boolean; label?: string; color?: string }) {
  const p = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return <span className={cx("hcf-progress", thin && "is-thin")} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
    <span style={{ width: `${p}%`, background: color }} />
  </span>
}

/** One bar split in parts, with a legend. */
export function StackedBar({ parts, label }: { parts: { label: string; value: number; color: string }[]; label: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  return <div className="grid gap-2">
    <div className="hcf-stacked" role="img" aria-label={label + ": " + parts.map((p) => `${p.label} ${p.value.toLocaleString("en-US")}`).join(", ")}>
      {parts.map((p) => <span key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
    </div>
    <div className="hcf-legend">{parts.map((p) => <span key={p.label}><i style={{ background: p.color }} />{p.label} <b className="num font-medium text-ink">{p.value.toLocaleString("en-US")}</b></span>)}</div>
  </div>
}

// ---------- Pill / badge ----------
export type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info" | "proposed"
export function Pill({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return <span className={cx("hcf-pill", "tone-" + tone, className)} title={title}>{children}</span>
}
/** Orange-dot pill for proposed commission rates. */
export const Proposed = () => <Pill tone="proposed">Proposed</Pill>

// ---------- Truncate with tooltip ----------
/** Clips long text with an ellipsis and shows the full text in a tooltip only when it is clipped. */
export function Truncate({ text, className, as: As = "span" }: { text: string; className?: string; as?: "span" | "strong" | "small" }) {
  const ref = useRef<HTMLElement>(null)
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const show = () => {
    const el = ref.current
    if (!el || el.scrollWidth <= el.clientWidth + 1) return
    const r = el.getBoundingClientRect()
    setTip({ x: Math.min(r.left, window.innerWidth - 330), y: r.bottom + 6 })
  }
  return <>
    <As ref={ref as never} className={cx("hcf-trunc", className)} onMouseEnter={show} onMouseLeave={() => setTip(null)} onFocus={show} onBlur={() => setTip(null)}>{text}</As>
    {tip && createPortal(<span className="hcf-tip" role="tooltip" style={{ left: Math.max(8, tip.x), top: tip.y }}>{text}</span>, document.body)}
  </>
}

export function Person({ name, sub }: { name: string; sub?: string }) {
  return <span className="hcf-person">
    <span className="hcf-person-mark" aria-hidden>{initials(name)}</span>
    <span><Truncate as="strong" text={name} />{sub && <Truncate as="small" text={sub} />}</span>
  </span>
}

// ---------- Form controls ----------
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx("hcf-input", className)} {...props} />
}

export function Field({ label, hint, children, hideLabel, className }: { label: string; hint?: ReactNode; children: ReactNode; hideLabel?: boolean; className?: string }) {
  return <label className={cx("hcf-field", className)}><span className={hideLabel ? "sr-only" : undefined}>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

export function Select({ label, hideLabel, children, className, ...props }: ComponentProps<"select"> & { label: string; hideLabel?: boolean }) {
  return <label className={cx("hcf-field", className)}>
    <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
    <span className="hcf-select"><select {...props}>{children}</select><ChevronDown size={16} /></span>
  </label>
}

export function SearchInput({ label = "Search", className, ...props }: ComponentProps<"input"> & { label?: string }) {
  return <label className={cx("hcf-search", className)}><span className="sr-only">{label}</span><SearchIcon size={16} /><input type="search" className="hcf-input" {...props} /></label>
}

export function Checkbox({ label, hideLabel, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string; hideLabel?: boolean }) {
  return <label className="hcf-check"><input type="checkbox" {...props} /><span className={hideLabel ? "sr-only" : undefined}>{label}</span></label>
}

export function Switch({ label, hint, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string; hint?: string }) {
  return <label className="hcf-switch"><span><span className="block font-medium">{label}</span>{hint && <small className="block muted text-xs">{hint}</small>}</span><input type="checkbox" role="switch" {...props} /></label>
}

// ---------- Tabs (segmented) ----------
export function Tabs<T extends string>({ value, onChange, options, label, tour }: {
  value: T; onChange: (value: T) => void; options: { value: T; label: string; count?: number; icon?: IconType }[]; label: string; tour?: string
}) {
  return <div className="hcf-tabs" role="tablist" aria-label={label} data-tour={tour}>
    {options.map((o) => <button key={o.value} type="button" role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}>
      {o.icon && <o.icon size={15} />}{o.label}{o.count !== undefined && <span className="num">{o.count.toLocaleString("en-US")}</span>}
    </button>)}
  </div>
}

// ---------- Table ----------
export type Column<T> = { key: string; label: ReactNode; cell: (row: T) => ReactNode; className?: string; hide?: "phone" | "tablet"; end?: boolean }

export function Table<T>({ columns, rows, rowKey, onRowClick, empty, selected, onSelect, footer, label }: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  empty?: ReactNode
  /** Row selection (checkbox column) */
  selected?: Set<string>
  onSelect?: (keys: string[], on: boolean) => void
  footer?: ReactNode
  label: string
}) {
  const cls = (c: Column<T>) => cx(c.className, c.hide && "hide-" + c.hide, c.end && "is-end")
  const allOn = !!selected && rows.length > 0 && rows.every((r) => selected.has(rowKey(r)))
  return <div>
    <div className="hcf-table-wrap">
      <table className="hcf-table" aria-label={label}>
        <thead><tr>
          {onSelect && <th className="is-check"><Checkbox label="Select all rows on this page" hideLabel checked={allOn} onChange={(e) => onSelect(rows.map(rowKey), e.target.checked)} /></th>}
          {columns.map((c) => <th key={c.key} scope="col" className={cls(c)}>{c.label}</th>)}
        </tr></thead>
        <tbody>
          {rows.length ? rows.map((row) => {
            const key = rowKey(row)
            return <tr key={key} className={cx(onRowClick && "is-link", selected?.has(key) && "is-selected")}
              onClick={onRowClick ? (e) => { if (!(e.target as HTMLElement).closest("button, a, input, label, select")) onRowClick(row) } : undefined}
              onKeyDown={onRowClick ? (e) => { if (e.key === "Enter" && e.target === e.currentTarget) onRowClick(row) } : undefined}
              tabIndex={onRowClick ? 0 : undefined}>
              {onSelect && <td className="is-check"><Checkbox label="Select row" hideLabel checked={!!selected?.has(key)} onChange={(e) => onSelect([key], e.target.checked)} /></td>}
              {columns.map((c) => <td key={c.key} className={cls(c)}>{c.cell(row)}</td>)}
            </tr>
          }) : <tr><td className="hcf-table-empty" colSpan={columns.length + (onSelect ? 1 : 0)}>{empty ?? "Nothing to show."}</td></tr>}
        </tbody>
      </table>
    </div>
    {footer && <div className="hcf-table-foot">{footer}</div>}
  </div>
}

/** "Lihat detail"-style hint that appears when a row is hovered. */
export const RowHint = ({ children = "See detail" }: { children?: ReactNode }) => <span className="hcf-hover-hint">{children}</span>

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  return <div className="flex items-center gap-2">
    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
    <span className="num">Page {page} of {pages}</span>
    <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
  </div>
}

// ---------- Drawer and dialog (native <dialog>) ----------
function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const onCancel = (e: Event) => { e.preventDefault(); onClose() }
    d.addEventListener("cancel", onCancel)
    return () => d.removeEventListener("cancel", onCancel)
  }, [onClose])
  return ref
}

/** Side panel for a record. Closes on Escape and on a click outside. */
export function Drawer({ open, onClose, title, subtitle, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useDialog(open, onClose)
  return <dialog ref={ref} className="hcf-drawer" onClick={(e) => { if (e.target === e.currentTarget) onClose() }} aria-label={typeof title === "string" ? title : "Detail"}>
    {open && <div className="hcf-drawer-inner">
      <header className="hcf-drawer-head">
        <div className="min-w-0"><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <Button variant="ghost" icon={X} aria-label="Close" onClick={onClose} />
      </header>
      <div className="hcf-drawer-body">{children}</div>
      {footer && <footer className="hcf-drawer-foot">{footer}</footer>}
    </div>}
  </dialog>
}

export function Dialog({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useDialog(open, onClose)
  return <dialog ref={ref} className="hcf-dialog" onClick={(e) => { if (e.target === e.currentTarget) onClose() }} aria-label={title}>
    {open && <div className="hcf-dialog-body">
      <h2>{title}</h2>
      {children}
      {footer && <div className="flex flex-wrap justify-end gap-2">{footer}</div>}
    </div>}
  </dialog>
}

// ---------- Empty state, notice, detail list ----------
export function EmptyState({ icon: Icon = Database, title, text, children }: { icon?: IconType; title: string; text?: ReactNode; children?: ReactNode }) {
  return <div className="hcf-empty">
    <span className="hcf-empty-icon"><Icon size={22} /></span>
    <strong>{title}</strong>
    {text && <p>{text}</p>}
    {children && <div className="hcf-actions justify-center">{children}</div>}
  </div>
}

export function Notice({ tone, children }: { tone?: "warning" | "danger"; children: ReactNode }) {
  return <div className={cx("hcf-note", tone && "tone-" + tone)} role={tone === "danger" ? "alert" : undefined}><Info size={16} /><div>{children}</div></div>
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return <div className="hcf-empty" aria-busy="true"><span className="muted">{label}…</span></div>
}

export function ErrorState({ error }: { error: unknown }) {
  return <div className="p-4"><Notice tone="danger">{error instanceof Error ? error.message : "Something went wrong. Try Reset demo in Settings."}</Notice></div>
}

export function DetailList({ items }: { items: [ReactNode, ReactNode][] }) {
  return <dl className="hcf-dl">{items.map(([k, v], i) => <div className="contents" key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}

// ---------- Toast ----------
type ToastItem = { id: number; text: string }
let toasts: ToastItem[] = []
const toastListeners = new Set<() => void>()
const emit = () => toastListeners.forEach((fn) => fn())

/** Shows a short confirmation at the bottom of the screen. */
export function toast(text: string) {
  const id = Date.now() + Math.random()
  toasts = [...toasts, { id, text }].slice(-3)
  emit()
  window.setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); emit() }, 3600)
}

export function Toaster() {
  const list = useSyncExternalStore((fn) => { toastListeners.add(fn); return () => { toastListeners.delete(fn) } }, () => toasts)
  return <div className="hcf-toasts" aria-live="polite">{list.map((t) => <div className="hcf-toast" key={t.id}><CircleCheck size={18} />{t.text}</div>)}</div>
}
