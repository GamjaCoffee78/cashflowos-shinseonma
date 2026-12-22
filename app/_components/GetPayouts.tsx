'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Fetches the real payout of every order that doesn't have one, shop by shop.
// Shopee and TikTok answer one order at a time, so this repeats short rounds
// until done. Safe to stop: everything found is already saved.
const NAMES: Record<string, string> = { MY: 'Shopee MY', SG: 'Shopee SG', TIKTOK: 'TikTok Shop' }

export default function GetPayouts({ shops }: { shops: { shop: 'MY' | 'SG' | 'TIKTOK'; missing: number }[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [lines, setLines] = useState<string[]>([])

  async function run() {
    setLines([])
    for (const { shop, missing } of shops) {
      let before: number | undefined
      let checked = 0, found = 0, problem = ''
      for (;;) {
        setBusy(`${NAMES[shop]}: ${checked.toLocaleString('en-MY')} of about ${missing.toLocaleString('en-MY')} checked…`)
        try {
          const res = await fetch('/api/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source: 'payouts', shop, before }),
          })
          const r = await res.json().catch(() => null)
          checked += r?.checked ?? 0
          found += r?.found ?? 0
          if (!r?.ok) { problem = r?.message || `the server answered HTTP ${res.status}`; break }
          if (r.next == null) break
          before = r.next
        } catch (e) {
          problem = `couldn't reach the server (${String((e as Error)?.message || e)})`
          break
        }
      }
      setLines(l => [...l, `${problem ? '⚠️' : '✅'} ${NAMES[shop]}: ${found.toLocaleString('en-MY')} payouts saved${problem ? `. Stopped: ${problem}` : ''}`])
      router.refresh()
    }
    setBusy('')
  }

  return (
    <div className="tt-sync">
      <button type="button" className="btn sync" disabled={!!busy} onClick={run}>
        {busy ? 'Getting payouts…' : '💰 Get real payouts'}
      </button>
      {busy && <span className="cap" role="status"> {busy} Keep this page open.</span>}
      {lines.map(l => <p key={l} className="cap" role="status">{l}</p>)}
    </div>
  )
}
