'use client'

import { useState, useTransition, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import type { Rec } from '@/lib/records'
import { ROADMAP_OWNERS, roadmapSpan, roadmapPeople, spanLabel } from '@/lib/roadmap'
import RoadmapYear from './RoadmapYear'

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short' }).format(new Date(iso))

export default function RoadmapBoard({ rows, colors, thisMonth }: { rows: Rec[]; colors: Record<number, string>; thisMonth: string }) {
  const [adding, setAdding] = useState(false)
  const [who, setWho] = useState('')
  const shown = who ? rows.filter(r => roadmapPeople(r).includes(who)) : rows

  return (
    <div className="rm">
      <div className="rm-bar">
        <button type="button" className="btn" onClick={() => setAdding(true)}>+ New big item</button>
        {['', ...ROADMAP_OWNERS].map(o => (
          <button type="button" key={o} className={`btn ghost${who === o ? ' rm-on' : ''}`} onClick={() => setWho(o)}>
            {o || 'Everyone'}
          </button>
        ))}
      </div>

      {rows.length ? <RoadmapYear rows={shown} colors={colors} thisMonth={thisMonth} /> : null}

      {adding ? <ItemForm onClose={() => setAdding(false)} /> : null}

      {shown.length === 0 && !adding ? (
        <div className="empty">{who ? `Nothing for ${who} yet.` : 'No big items yet — add the first one.'}</div>
      ) : null}

      {shown.map(r => <Item key={r.id} row={r} color={colors[r.id]} thisMonth={thisMonth} />)}
    </div>
  )
}

function Item({ row, color, thisMonth }: { row: Rec; color: string; thisMonth: string }) {
  const [editing, setEditing] = useState(false)
  if (editing) return <ItemForm row={row} onClose={() => setEditing(false)} />

  const m = row.meta
  const parts = ROADMAP_OWNERS.filter(o => m.parts?.[o])
  return (
    <article className="rm-card" id={`roadmap-${row.id}`} style={{ '--c': color } as CSSProperties}>
      <div className="rm-head">
        <i className="rm-dot" aria-hidden="true" />
        <strong>{row.title}</strong>
        <button type="button" className="btn ghost" onClick={() => setEditing(true)}>Edit</button>
      </div>
      <dl>
        <Period row={row} thisMonth={thisMonth} />
        <dt>Lead</dt><dd>{m.owners?.length ? m.owners.join(', ') : 'Not picked yet'}</dd>
        {parts.length ? (
          <><dt>Who does what</dt><dd>{parts.map(o => <div key={o}><b>{o}</b> {m.parts[o]}</div>)}</dd></>
        ) : null}
        <dt>Now</dt><dd>{m.now || '—'}</dd>
        <dt>Next action</dt>
        <dd>{[m.decision_date && `By ${dayLabel(m.decision_date)}`, m.decision].filter(Boolean).join('\n') || '—'}</dd>
      </dl>
      {m.updated_at ? <p className="rm-updated">Updated {dayLabel(m.updated_at)}</p> : null}
    </article>
  )
}

// When it happens, and when preparing starts. Changed right on the card; each
// pick saves by itself.
function Period({ row, thisMonth }: { row: Rec; thisMonth: string }) {
  const router = useRouter()
  const [busy, startSave] = useTransition()
  const [error, setError] = useState('')
  const { prep, start, end } = roadmapSpan(row)
  // Six months back to three years ahead, plus whatever is already picked.
  const monthAt = (i: number) => {
    const d = new Date(`${thisMonth}-01T00:00:00Z`)
    d.setUTCMonth(d.getUTCMonth() + i)
    return d.toISOString().slice(0, 7)
  }
  const months = [...new Set([
    prep,
    start,
    end,
    ...Array.from({ length: 43 }, (_, i) => monthAt(i - 6)),
  ])].filter(Boolean).sort()

  const save = (from: string, to: string, prepFrom = prep) =>
    startSave(async () => {
      setError('')
      const out = await fetch('/api/roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'period', id: row.id, start: from, month: to, prep: prepFrom < from ? prepFrom : '' }),
      }).then(r => r.json()).catch(() => null)
      if (!out?.ok) return setError(out?.message ?? "Couldn't save. Try again.")
      router.refresh()
    })
  const option = (m: string) => <option key={m} value={m}>{spanLabel(m, m)}</option>
  const options = months.map(option)

  return (
    <>
    <dt>Period</dt>
    <dd className="rm-period">
      {/* Picking a start after the end (or the reverse) moves the other one along. */}
      <select aria-label="Period starts" value={start} disabled={busy} onChange={e => save(e.target.value, e.target.value > end ? e.target.value : end)}>{options}</select>
      <span>to</span>
      <select aria-label="Period ends" value={end} disabled={busy} onChange={e => save(e.target.value < start ? e.target.value : start, e.target.value)}>{options}</select>
      {busy ? <small>Saving…</small> : null}
      {error ? <small className="rm-error">{error}</small> : null}
    </dd>
    <dt>Prep from</dt>
    <dd className="rm-period">
      <select aria-label="Prep from" value={prep} disabled={busy} onChange={e => save(start, end, e.target.value)}>
        <option value="">No prep</option>
        {months.filter(m => m < start).map(option)}
      </select>
    </dd>
    </>
  )
}

function ItemForm({ row, onClose }: { row?: Rec; onClose: () => void }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [error, setError] = useState('')
  const m = row?.meta ?? {}
  const [f, setF] = useState({
    title: row?.title ?? '',
    prep: m.prep ?? '',
    start: m.start ?? '',
    month: row?.due_date?.slice(0, 7) ?? '',
    owners: (m.owners ?? []) as string[],
    parts: (m.parts ?? {}) as Record<string, string>,
    goal: m.goal ?? '',
    now: m.now ?? '',
    decision: m.decision ?? '',
    decision_date: m.decision_date ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const send = (body: object) =>
    start(async () => {
      try {
        const res = await fetch('/api/roadmap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const out = await res.json()
        if (!out.ok) return setError(out.message)
        router.refresh()
        onClose()
      } catch {
        setError("Couldn't save. Check the connection and try again.")
      }
    })

  return (
    <form className="rm-card rm-form" onSubmit={e => { e.preventDefault(); send({ ...f, id: row?.id }) }}>
      <label>Big item<input value={f.title} onChange={set('title')} required maxLength={120} /></label>
      <div className="rm-two">
        <label>Prep from (optional)<input type="month" placeholder="2027-01" value={f.prep} onChange={set('prep')} /></label>
        <label>Period starts<input type="month" placeholder="2027-01" value={f.start} max={f.month || undefined} onChange={set('start')} /></label>
        <label>Period ends (launch / event)<input type="month" placeholder="2027-04" value={f.month} onChange={set('month')} required /></label>
      </div>
      <fieldset>
        <legend>Lead (tick one or more)</legend>
        {ROADMAP_OWNERS.map(o => (
          <label key={o} className="rm-check">
            <input
              type="checkbox"
              checked={f.owners.includes(o)}
              onChange={e => setF({ ...f, owners: e.target.checked ? [...f.owners, o] : f.owners.filter(x => x !== o) })}
            />
            {o}
          </label>
        ))}
      </fieldset>
      <fieldset className="rm-parts">
        <legend>Who does what (leave blank if not involved)</legend>
        {ROADMAP_OWNERS.map(o => (
          <label key={o}>
            <span>{o}</span>
            <input value={f.parts[o] ?? ''} maxLength={200}
              onChange={e => setF({ ...f, parts: { ...f.parts, [o]: e.target.value } })} />
          </label>
        ))}
      </fieldset>
      <label>Goal<input value={f.goal} onChange={set('goal')} maxLength={200} /></label>
      <label>What is happening now<textarea rows={5} value={f.now} onChange={set('now')} maxLength={3000} /></label>
      <label>Next action<textarea rows={5} value={f.decision} onChange={set('decision')} maxLength={3000} /></label>
      <label>Do by<input type="date" value={f.decision_date} onChange={set('decision_date')} /></label>
      {error ? <p className="rm-error">{error}</p> : null}
      <div className="rm-bar">
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        {row ? (
          <button type="button" className="btn danger" disabled={busy}
            onClick={() => { if (confirm(`Delete "${row.title}"?`)) send({ action: 'delete', id: row.id }) }}>
            Delete
          </button>
        ) : null}
      </div>
    </form>
  )
}
