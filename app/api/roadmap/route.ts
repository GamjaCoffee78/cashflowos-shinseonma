import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { ROADMAP_OWNERS, ROADMAP_STATUSES } from '@/lib/roadmap'

// Add, save or delete one Roadmap item. Only ever touches category 'roadmap',
// one row by id. Delete hides the row ('roadmap_deleted'), it is not erased.
export const dynamic = 'force-dynamic'

const bad = (message: string) => NextResponse.json({ ok: false, message }, { status: 400 })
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

  const title = text(body?.title, 120)
  if (!title) return bad('Give it a name.')
  const month = text(body?.month, 7)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return bad('Pick a month.')
  const start = text(body?.start, 7)
  if (start && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(start) || start > month)) return bad('The start month must be on or before the launch / event month.')
  const status = ROADMAP_STATUSES.some(s => s.key === body?.status) ? String(body.status) : 'idea'
  const picked: unknown[] = Array.isArray(body?.owners) ? body.owners : []
  const row = {
    title,
    status,
    due_date: `${month}-01`,
    meta: {
      owners: ROADMAP_OWNERS.filter(o => picked.includes(o)),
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
