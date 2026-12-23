'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import s from './costing.module.css'

export const ask = async (body: object) => {
  try {
    const r = await fetch('/api/costing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return await r.json() as { ok: boolean; message?: string; left?: number }
  } catch { return { ok: false, message: 'Could not reach the dashboard. Check your internet and try again.' } }
}

// The password box. 'open' = type it, 'set' = the owner chooses it.
// Without onDone it reloads the tab, which then arrives with the figures.
export default function Lock({ mode, note, onDone, onCancel }: { mode: 'open' | 'set'; note?: string; onDone?: (left: number) => void; onCancel?: () => void }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [see, setSee] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = mode === 'set'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (set && password.length < 8) return setError('Use at least 8 characters.')
    if (set && password !== again) return setError('The two passwords are not the same.')
    setBusy(true); setError('')
    const r = await ask({ action: mode, password })
    if (!r.ok) { setBusy(false); return setError(r.message ?? 'Please try again.') }
    if (onDone) onDone(r.left ?? 0)
    else router.refresh()
  }

  return (
    <form className={s.lock} onSubmit={submit}>
      <h2 className={s.h}>{set ? 'Choose a password for Costing' : 'Enter the Costing password'}</h2>
      <p>{note ?? (set
        ? 'Anyone signed in to this dashboard who has this password can see your costs. Only you can save changes. Do not reuse your email password.'
        : 'Ask the owner if you do not have it.')}</p>
      <label><span>Password</span>
        <input className={s.name} type={see ? 'text' : 'password'} autoComplete={set ? 'new-password' : 'current-password'} maxLength={200} value={password} onChange={e => setPassword(e.target.value)} autoFocus /></label>
      {set ? <label><span>Type it again</span>
        <input className={s.name} type={see ? 'text' : 'password'} autoComplete="new-password" maxLength={200} value={again} onChange={e => setAgain(e.target.value)} /></label> : null}
      <label className={s.tick}><input type="checkbox" checked={see} onChange={e => setSee(e.target.checked)} /> Show password</label>
      {error ? <p className={s.bad} role="alert">{error}</p> : null}
      <div className={s.bar}>
        <button className="btn" type="submit" disabled={busy || !password}>{busy ? 'Please wait…' : set ? 'Save password' : 'Open Costing'}</button>
        {onCancel ? <button className="btn ghost" type="button" disabled={busy} onClick={onCancel}>Cancel</button> : null}
      </div>
    </form>
  )
}
