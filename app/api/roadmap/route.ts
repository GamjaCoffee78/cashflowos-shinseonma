import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { ROADMAP_OWNERS, ROADMAP_STATUSES } from '@/lib/roadmap'

// Add, save or delete one Roadmap item. Only ever touches category 'roadmap',
// one row by id. Delete hides the row ('roadmap_deleted'), it is not erased.
export const dynamic = 'force-dynamic'

const bad = (message: string) => NextResponse.json({ ok: false, message }, { status: 400 })
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

export async function POST(req: Request) {
  if (!supabaseConfigured) return bad('The database is not connected.')
  const body = await req.json().catch(() => ({}))
  const id = Number(body?.id) || 0
  const done = (message: string) => {
    revalidatePath('/roadmap')
    return NextResponse.json({ ok: true, message })
  }

  if (body?.action === 'delete') {
    if (!id) return bad('Which item?')
    const { error } = await supabase.from('records')
      .update({ category: 'roadmap_deleted' }).eq('id', id).eq('category', 'roadmap')
    return error ? bad(`Couldn't delete: ${error.message}`) : done('Deleted.')
  }

  // The period picker on the card: only the months change, the rest of the row
  // is read back first so nobody else's edit is overwritten.
  if (body?.action === 'period') {
    const from = text(body?.start, 7)
    const to = text(body?.month, 7)
    if (!id) return bad('Which item?')
    if (!MONTH.test(from) || !MONTH.test(to) || from > to) return bad('Pick a start month and an end month.')
    const prep = text(body?.prep, 7)
    if (prep && (!MONTH.test(prep) || prep >= from)) return bad('Prep must start before the period.')
    const { data: row, error: readErr } = await supabase.from('records')
      .select('meta').eq('id', id).eq('category', 'roadmap').maybeSingle()
    if (readErr) return bad(`Couldn't read the item: ${readErr.message}`)
    if (!row) return bad('That item is not on the roadmap any more.')
    const { error } = await supabase.from('records')
      .update({ due_date: `${to}-01`, meta: { ...row.meta, prep, start: from, updated_at: new Date().toISOString() } })
      .eq('id', id).eq('category', 'roadmap')
    return error ? bad(`Couldn't save: ${error.message}`) : done('Saved.')
  }

  const title = text(body?.title, 120)
  if (!title) return bad('Give it a name.')
  const month = text(body?.month, 7)
  if (!MONTH.test(month)) return bad('Pick a month.')
  const start = text(body?.start, 7)
  if (start && (!MONTH.test(start) || start > month)) return bad('The period must start on or before the month it ends.')
  const prep = text(body?.prep, 7)
  if (prep && (!MONTH.test(prep) || prep >= (start || month))) return bad('Prep must start before the period.')
  const status = ROADMAP_STATUSES.some(s => s.key === body?.status) ? String(body.status) : 'idea'
  const picked: unknown[] = Array.isArray(body?.owners) ? body.owners : []
  const row = {
    title,
    status,
    due_date: `${month}-01`,
    meta: {
      owners: ROADMAP_OWNERS.filter(o => picked.includes(o)),
      prep,
      start,
      // What each person does; blank = not involved.
      parts: Object.fromEntries(ROADMAP_OWNERS.map(o => [o, text(body?.parts?.[o], 200)]).filter(([, v]) => v)),
      goal: text(body?.goal, 200),
      now: text(body?.now, 3000),
      stuck_reason: status === 'stuck' ? text(body?.stuck_reason, 200) : '',
      // Shown as "Next action" / "Do by"; the keys keep their first name.
      decision: text(body?.decision, 3000),
      decision_date: /^\d{4}-\d{2}-\d{2}$/.test(body?.decision_date) ? body.decision_date : '',
      updated_at: new Date().toISOString(),
    },
  }

  const { error, data } = id
    ? await supabase.from('records').update(row).eq('id', id).eq('category', 'roadmap').select('id')
    : await supabase.from('records').insert({ ...row, amount: 0, category: 'roadmap' }).select('id')
  if (error) return bad(`Couldn't save: ${error.message}`)
  if (!data?.length) return bad('That item is not on the roadmap any more.')
  return done('Saved.')
}
