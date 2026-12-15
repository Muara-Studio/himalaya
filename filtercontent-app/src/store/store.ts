// The typed local store. One JSON object in localStorage under "hcf:db".
// Only GraphQL resolvers (src/gql/resolvers.ts) should write to it, through mutate().
import { buildSeed, SEED_VERSION } from "./seed"
import type { Activity, Db, Role } from "./types"

export const PREFIX = "hcf:"
const DB_KEY = PREFIX + "db"

/** Small prefixed localStorage helpers. Every key the demo writes starts with "hcf:". */
export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(PREFIX + key)
      return raw === null ? fallback : (JSON.parse(raw) as T)
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)) } catch { /* private mode or full: keep in memory */ }
  },
  remove(key: string) {
    try { localStorage.removeItem(PREFIX + key) } catch { /* ignore */ }
  },
}

function load(): Db {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Db
      if (parsed.version === SEED_VERSION) return parsed
    }
  } catch { /* fall through to the seed */ }
  const seed = buildSeed()
  save(seed)
  return seed
}

function save(next: Db) {
  try { localStorage.setItem(DB_KEY, JSON.stringify(next)) } catch { /* ignore */ }
}

let db: Db = load()
const listeners = new Set<() => void>()

export function getDb(): Db {
  return db
}

/** Runs a change on the store, saves it, and tells listeners. */
export function mutate<T>(change: (draft: Db) => T): T {
  const result = change(db)
  save(db)
  listeners.forEach((fn) => fn())
  return result
}

export function resetDb() {
  db = buildSeed()
  save(db)
  listeners.forEach((fn) => fn())
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function nextId(draft: Db, prefix: string) {
  draft.seq += 1
  return `${prefix}-${draft.seq}`
}

export function logActivity(draft: Db, entry: { actor: string; role: Role; action: string; detail?: string; targetIds?: string[] }): Activity {
  const item: Activity = { id: nextId(draft, "act"), at: new Date().toISOString(), detail: "", targetIds: [], ...entry }
  draft.activity.unshift(item)
  if (draft.activity.length > 300) draft.activity.length = 300
  return item
}
