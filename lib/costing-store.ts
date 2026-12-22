import 'server-only'
import { cookies } from 'next/headers'
import { supabase, supabaseConfigured } from './supabase'
import { SESSION_COOKIE, googleConfig, readGoogleSession } from './session'
import type { Costing } from './costing'

// The one private row behind the Costing tab (category 'costing').
//   meta.owners  — the Google emails that may open the tab
//   meta.data    — the figures (lib/costing.ts → Costing)
//   meta.rev     — goes up by one on every save
//   meta.history — the last 20 versions, so a bad save can be put back
//
// Staff log in to this app too, so being signed in is NOT enough here: the
// email must be in meta.owners. No Google sign-in or no row = nobody gets in.
//
// 'costing' is in HEAVY_CATEGORIES (lib/records.ts), which keeps the row out of
// getRecords() — and so out of Abang's answers and the 08:15 group brief, both
// of which pass a row's whole `meta` along. Don't take it off that list.

export type CostingRow = { id: number; meta: { owners: string[]; data: Costing; rev: number; saved_at?: string; saved_by?: string; history?: any[] } }

async function signedInEmail(): Promise<string | null> {
  const google = googleConfig()
  if (!google || !supabaseConfigured) return null
  return readGoogleSession((await cookies()).get(SESSION_COOKIE)?.value, google.secret)
}

const isOwner = (owners: unknown, email: string) =>
  Array.isArray(owners) && owners.some(o => String(o).toLowerCase() === email)

// Should the menu show the tab? Runs on every page, so it reads only the names.
export async function canSeeCosting(): Promise<boolean> {
  const email = await signedInEmail()
  if (!email) return false
  const { data } = await supabase.from('records').select('owners:meta->owners').eq('category', 'costing').order('id').limit(1).maybeSingle()
  return isOwner(data?.owners, email)
}

export async function getCosting(): Promise<{ email: string; row: CostingRow } | null> {
  const email = await signedInEmail()
  if (!email) return null
  const { data, error } = await supabase.from('records').select('id, meta').eq('category', 'costing').order('id').limit(1).maybeSingle()
  if (error) { console.warn('[CFO] could not read costing:', error.message); return null }
  if (!data?.meta?.data || !isOwner(data.meta.owners, email)) return null
  return { email, row: data as CostingRow }
}

// Saves only if nobody else saved since `rev` was read. Returns the new rev, or
// null when someone did. Touches this one row by id, never anything else.
export async function saveCosting(row: CostingRow, data: Costing, rev: number, email: string): Promise<number | null> {
  const m = row.meta
  if (m.rev !== rev) return null
  const history = [...(m.history ?? []), { rev: m.rev, saved_at: m.saved_at, saved_by: m.saved_by, data: m.data }].slice(-20)
  const meta = { ...m, data, rev: rev + 1, saved_at: new Date().toISOString(), saved_by: email, history }
  const { data: done, error } = await supabase.from('records').update({ meta }).eq('id', row.id).eq('category', 'costing').eq('meta->>rev', String(rev)).select('id')
  if (error) throw new Error(error.message)
  return done?.length ? rev + 1 : null
}
