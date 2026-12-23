import { NextResponse } from 'next/server'
import { OPEN_COOKIE, OPEN_MINUTES, openToken, saveCosting, setPassword, tryPassword, visitCosting } from '@/lib/costing-store'
import { checkCosting } from '@/lib/costing'
import { cookieOptions } from '@/lib/session'

// The Costing tab's buttons. Always POST → plain JSON.
//   { data, rev }                    Save (owners, with the password entered)
//   { action: 'open', password }     type the password
//   { action: 'set', password }      owner sets the first password, or changes it
//   { action: 'lock' }               lock it again on this browser
export const dynamic = 'force-dynamic'

const no = (message: string, status: number, more = {}) => NextResponse.json({ ok: false, message, ...more }, { status })

function opened(email: string, lockId: string, body: object) {
  const { token } = openToken(email, lockId)
  const res = NextResponse.json({ ok: true, left: OPEN_MINUTES * 60_000, ...body })
  res.cookies.set(OPEN_COOKIE, token, { ...cookieOptions, maxAge: OPEN_MINUTES * 60 })
  return res
}

export async function POST(req: Request) {
  const v = await visitCosting()
  if (!v) return no('You cannot open the costing.', 403)
  const body = await req.json().catch(() => null)
  try {
    if (body?.action === 'lock') {
      const res = NextResponse.json({ ok: true })
      res.cookies.set(OPEN_COOKIE, '', { ...cookieOptions, maxAge: 0 })
      return res
    }
    if (body?.action === 'open' || body?.action === 'set') {
      const password = typeof body.password === 'string' ? body.password : ''
      if (password.length > 200) return no('That password is too long.', 400)
      if (body.action === 'set') {
        if (!v.owner) return no('Only the owner can set the password.', 403)
        if (v.state === 'locked') return no('Enter the current password first.', 403)
        if (password.length < 8) return no('Use at least 8 characters.', 400)
      } else if (v.state === 'setup') return no('No password is set yet.', 400)
      const r = body.action === 'set' ? await setPassword(v, password) : await tryPassword(v, password)
      return 'error' in r ? no(r.error, 403) : opened(v.email, r.id, {})
    }

    if (v.state !== 'open') return no('Costing is locked. Enter the password, then save again.', 423, { locked: true })
    if (!v.owner) return no('Only the owner can save changes.', 403)
    const wrong = checkCosting(body?.data)
    if (wrong) return no(wrong, 400)
    const rev = await saveCosting(v.row, body.data, Number(body.rev), v.email)
    if (rev === null) return no('Someone else saved changes while you were editing. Copy down your changes, then reload the page to see theirs.', 409)
    return opened(v.email, v.row.meta.lock!.id, { rev, message: 'Saved.' })
  } catch (e) {
    return no(`That did not work: ${String((e as Error)?.message || e)}`, 500)
  }
}
