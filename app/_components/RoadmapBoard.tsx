'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { Rec } from '@/lib/records'
import { ROADMAP_OWNERS, ROADMAP_STATUSES, roadmapSpan, roadmapPeople, spanLabel } from '@/lib/roadmap'
import RoadmapYear from './RoadmapYear'

const monthLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(iso))
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short' }).format(new Date(iso))

export default function RoadmapBoard({ rows, thisMonth }: { rows: Rec[]; thisMonth: string }) {
  const [adding, setAdding] = useState(false)
  const [who, setWho] = useState('')
  const shown = who ? rows.filter(r => roadmapPeople(r).includes(who)) : rows
  const months = [...new Set(shown.map(r => r.due_date ?? ''))]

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

      {rows.length ? <RoadmapYear rows={shown} thisMonth={thisMonth} /> : null}

      {adding ? <ItemForm onClose={() => setAdding(false)} /> : null}

      {shown.length === 0 && !adding ? (
        <div className="empty">{who ? `Nothing for ${who} yet.` : 'No big items yet — add the first one.'}</div>
      ) : null}

      {months.map(m => (
        <section key={m}>
          <h2 className="rm-month">{m ? monthLabel(m) : 'No month'}</h2>
          {shown.filter(r => (r.due_date ?? '') === m).map(r => <Item key={r.id} row={r} />)}
        </section>
      ))}
    </div>
  )
}

function Item({ row }: { row: Rec }) {
  const [editing, setEditing] = useState(false)
  if (editing) return <ItemForm row={row} onClose={() => setEditing(false)} />

  const m = row.meta
  const status = ROADMAP_STATUSES.find(s => s.key === row.status) ?? ROADMAP_STATUSES[0]
  const { start, end } = roadmapSpan(row)
  const parts = ROADMAP_OWNERS.filter(o => m.parts?.[o])
  return (
    <article className="rm-card" id={`roadmap-${row.id}`}>
      <div className="rm-head">
        <strong>{row.title}</strong>
        <span className={`pill ${status.pill}`}>{status.label}</span>
        <button type="button" className="btn ghost" onClick={() => setEditing(true)}>Edit</button>
      </div>
      <dl>
        {start !== end ? <><dt>When</dt><dd>{spanLabel(start, end)}</dd></> : null}
        <dt>Lead</dt><dd>{m.owners?.length ? m.owners.join(', ') : 'Not picked yet'}</dd>
        {parts.length ? (
          <><dt>Who does what</dt><dd>{parts.map(o => <div key={o}><b>{o}</b> {m.parts[o]}</div>)}</dd></>
        ) : null}
        {m.goal ? <><dt>Goal</dt><dd>{m.goal}</dd></> : null}
        <dt>Now</dt><dd>{m.now || '—'}</dd>
        {m.stuck_reason ? <><dt>Stuck on</dt><dd>{m.stuck_reason}</dd></> : null}
        {m.decision || m.decision_date ? (
          <><dt>Next action</dt><dd>{[m.decision_date && `By ${dayLabel(m.decision_date)}`, m.decision].filter(Boolean).join('\n')}</dd></>
        ) : null}
      </dl>
      {m.updated_at ? <p className="rm-updated">Updated {dayLabel(m.updated_at)}</p> : null}
    </article>
  )
}

function ItemForm({ row, onClose }: { row?: Rec; onClose: () => void }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [error, setError] = useState('')
  const m = row?.meta ?? {}
  const [f, setF] = useState({
    title: row?.title ?? '',
    start: m.start ?? '',
    month: row?.due_date?.slice(0, 7) ?? '',
    status: row?.status ?? 'idea',
    owners: (m.owners ?? []) as string[],
    parts: (m.parts ?? {}) as Record<string, string>,
    goal: m.goal ?? '',
    now: m.now ?? '',
    stuck_reason: m.stuck_reason ?? '',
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
        <label>Work starts<input type="month" placeholder="2027-01" value={f.start} max={f.month || undefined} onChange={set('start')} /></label>
        <label>Launch / event month<input type="month" placeholder="2027-04" value={f.month} onChange={set('month')} required /></label>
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
      <label>Status
        <select value={f.status} onChange={set('status')}>
          {ROADMAP_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </label>
      {f.status === 'stuck' ? <label>Stuck on<input value={f.stuck_reason} onChange={set('stuck_reason')} maxLength={200} /></label> : null}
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
