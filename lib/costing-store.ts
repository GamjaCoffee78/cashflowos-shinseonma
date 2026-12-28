import 'server-only'
import { cookies } from 'next/headers'
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { supabase, supabaseConfigured } from './supabase'
import { SESSION_COOKIE, googleConfig, readGoogleSession } from './session'
import type { Costing } from './costing'

// The one private row behind the Costing tab (category 'costing').
//   meta.owners  — the Google emails that may set or change the password
//   meta.lock    — the tab's password (scrambled, never readable) and wrong tries
//   meta.data    — the figures (lib/costing.ts → Costing)
//   meta.rev     — goes up by one on every save
//   meta.history — the last 20 versions, so a bad save can be put back
//
// Anyone signed in to the dashboard who knows the password can look AND
// save (owner's call, 2026-12-28). Owners need the password too. Until an
// owner sets one, only owners see the tab. meta.history says who saved what.
//
// 'costing' is in HEAVY_CATEGORIES (lib/records.ts), which keeps the row out of
// getRecords() — and so out of Abang's answers and the 08:15 group brief, both
// of which pass a row's whole `meta` along. Don't take it off that list.

type Lock = { id: string; salt: string; hash: string; seq: number; tries: Record<string, { n: number; until: number }> }
export type CostingRow = { id: number; meta: { owners: string[]; lock?: Lock; data: Costing; rev: number; saved_at?: string; saved_by?: string; history?: any[] } }
export type Visit = { email: string; owner: boolean; row: CostingRow; state: 'setup' | 'locked' | 'open'; until: number }

export const OPEN_COOKIE = 'costing_open'
export const OPEN_MINUTES = 60
const MAX_TRIES = 5
const WAIT_MINUTES = 15

async function signedInEmail(): Promise<string | null> {
  const google = googleConfig()
  if (!google || !supabaseConfigured) return null
  return readGoogleSession((await cookies()).get(SESSION_COOKIE)?.value, google.secret)
}

const isOwner = (owners: unknown, email: string) =>
  Array.isArray(owners) && owners.some(o => String(o).toLowerCase() === email)

// The proof that this person typed the password. Tied to their email and to
// this password, so it is useless to anyone else and dies when it is changed.
const sign = (body: string) => createHmac('sha256', `costing:${googleConfig()!.secret}`).update(body).digest('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const scramble = (password: string, salt: string) => scryptSync(password, salt, 32).toString('hex')

export function openToken(email: string, lockId: string) {
  const until = Date.now() + OPEN_MINUTES * 60_000
  return { until, token: `${until}.${sign(`${until}|${email}|${lockId}`)}` }
}
function openUntil(token: string | undefined, email: string, lockId: string): number {
  const [until, sig] = (token ?? '').split('.')
  if (!until || !sig || !(Number(until) > Date.now())) return 0
  return same(sig, sign(`${until}|${email}|${lockId}`)) ? Number(until) : 0
}

// Should the menu show the tab? Runs on every page, so it reads only the names.
export async function canSeeCosting(): Promise<boolean> {
  const email = await signedInEmail()
  if (!email) return false
  const { data } = await supabase.from('records').select('owners:meta->owners, lock:meta->lock->>id').eq('category', 'costing').order('id').limit(1).maybeSingle()
  return !!data?.lock || isOwner(data?.owners, email)
}

// Who is here and may they look? Callers must not send any figures to the
// browser unless state is 'open'.
export async function visitCosting(): Promise<Visit | null> {
  const email = await signedInEmail()
  if (!email) return null
  const { data, error } = await supabase.from('records').select('id, meta').eq('category', 'costing').order('id').limit(1).maybeSingle()
  if (error) { console.warn('[CFO] could not read costing:', error.message); return null }
  if (!data?.meta?.data) return null
  const row = data as CostingRow, owner = isOwner(row.meta.owners, email), lock = row.meta.lock
  if (!lock) return owner ? { email, owner, row, state: 'setup', until: 0 } : null
  const until = openUntil((await cookies()).get(OPEN_COOKIE)?.value, email, lock.id)
  return { email, owner, row, state: until ? 'open' : 'locked', until }
}

// Writes the lock only if neither the figures nor the lock moved since we read.
async function writeLock(row: CostingRow, lock: Lock): Promise<boolean> {
  let q = supabase.from('records').update({ meta: { ...row.meta, lock } }).eq('id', row.id).eq('category', 'costing').eq('meta->>rev', String(row.meta.rev))
  q = row.meta.lock ? q.eq('meta->lock->>seq', String(row.meta.lock.seq)) : q.is('meta->lock', null)
  const { data, error } = await q.select('id')
  if (error) throw new Error(error.message)
  return !!data?.length
}

const BUSY = 'Please try again.'

export async function setPassword(v: Visit, password: string): Promise<{ id: string } | { error: string }> {
  const salt = randomBytes(16).toString('hex')
  const lock: Lock = { id: randomBytes(8).toString('hex'), salt, hash: scramble(password, salt), seq: (v.row.meta.lock?.seq ?? 0) + 1, tries: {} }
  return (await writeLock(v.row, lock)) ? { id: lock.id } : { error: BUSY }
}

// Counts the try BEFORE checking it, so many guesses at once can't slip past.
export async function tryPassword(v: Visit, password: string): Promise<{ id: string } | { error: string }> {
  const lock = v.row.meta.lock!, now = Date.now()
  const before = lock.tries[v.email]
  if (before && before.until > now) return { error: `Too many wrong tries. Try again in ${Math.ceil((before.until - now) / 60_000)} minutes.` }
  const n = (before?.until ? 0 : before?.n ?? 0) + 1
  const counted: Lock = { ...lock, seq: lock.seq + 1, tries: { ...lock.tries, [v.email]: { n, until: n >= MAX_TRIES ? now + WAIT_MINUTES * 60_000 : 0 } } }
  if (!(await writeLock(v.row, counted))) return { error: BUSY }
  if (!same(scramble(password, lock.salt), lock.hash))
    return { error: n >= MAX_TRIES ? `Too many wrong tries. Try again in ${WAIT_MINUTES} minutes.` : 'That password is not right.' }
  const { [v.email]: _, ...tries } = counted.tries
  await writeLock({ ...v.row, meta: { ...v.row.meta, lock: counted } }, { ...counted, seq: counted.seq + 1, tries })
  return { id: lock.id }
}

// Saves only if nobody else saved since `rev` was read. Returns the new rev, or
// null when someone did. Touches this one row by id, never anything else.
// If only the lock moved (someone typed a password), read again and retry, so a
// save can never put an old password back.
export async function saveCosting(first: CostingRow, data: Costing, rev: number, email: string): Promise<number | null> {
  let row = first
  for (let i = 0; i < 4; i++) {
    const m = row.meta
    if (m.rev !== rev || m.lock?.id !== first.meta.lock?.id) return null
    const history = [...(m.history ?? []), { rev: m.rev, saved_at: m.saved_at, saved_by: m.saved_by, data: m.data }].slice(-20)
    const meta = { ...m, data, rev: rev + 1, saved_at: new Date().toISOString(), saved_by: email, history }
    const { data: done, error } = await supabase.from('records').update({ meta }).eq('id', row.id).eq('category', 'costing')
      .eq('meta->>rev', String(rev)).eq('meta->lock->>seq', String(m.lock?.seq)).select('id')
    if (error) throw new Error(error.message)
    if (done?.length) return rev + 1
    const again = await supabase.from('records').select('id, meta').eq('id', row.id).eq('category', 'costing').maybeSingle()
    if (!again.data) return null
    row = again.data as CostingRow
  }
  return null
}
