import { NextResponse } from 'next/server'
import { getCosting, saveCosting } from '@/lib/costing-store'
import { checkCosting } from '@/lib/costing'

// The Costing tab's Save button. POST { data, rev } → plain JSON.
// Owners only (lib/costing-store.ts) — a signed-in staff member gets a 403.
export const dynamic = 'force-dynamic'

const no = (message: string, status: number) => NextResponse.json({ ok: false, message }, { status })

export async function POST(req: Request) {
  const mine = await getCosting()
  if (!mine) return no('Only the owners can change the costing.', 403)
  const body = await req.json().catch(() => null)
  const wrong = checkCosting(body?.data)
  if (wrong) return no(wrong, 400)
  try {
    const rev = await saveCosting(mine.row, body.data, Number(body.rev), mine.email)
    if (rev === null) return no('Someone else saved changes while you were editing. Copy down your changes, then reload the page to see theirs.', 409)
    return NextResponse.json({ ok: true, rev, message: 'Saved.' })
  } catch (e) {
    return no(`Couldn't save: ${String((e as Error)?.message || e)}`, 500)
  }
}
