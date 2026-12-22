'use client'

import { useState } from 'react'
import type { Rec } from '@/lib/records'
import { ROADMAP_STATUSES, roadmapSpan, roadmapPeople, spanLabel } from '@/lib/roadmap'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The year at a glance: one bar per big item, from its first month to its last.
// Opens on the year of the next unfinished item.
export default function RoadmapYear({ rows, thisMonth }: { rows: Rec[]; thisMonth: string }) {
  const next = rows
    .filter(r => r.status !== 'done')
    .map(r => roadmapSpan(r).end)
    .filter(end => end >= thisMonth)
    .sort()[0]
  const [year, setYear] = useState(Number((next ?? thisMonth).slice(0, 4)))

  const shown = rows
    .map(r => ({ r, ...roadmapSpan(r) }))
    .filter(x => x.end && x.start <= `${year}-12` && x.end >= `${year}-01`)
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
  const now = thisMonth.startsWith(`${year}-`) ? Number(thisMonth.slice(5)) : 0

  return (
    <section className="ry" aria-label={`Roadmap ${year}`}>
      <div className="ry-top">
        <button type="button" className="btn ghost" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
        <h2>{year}</h2>
        <button type="button" className="btn ghost" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
        <span className="ry-key">
          {ROADMAP_STATUSES.map(s => <span key={s.key}><i className={`ry-bar ${s.key}`} />{s.label}</span>)}
        </span>
      </div>
      <div className="ry-row ry-months" aria-hidden="true">
        {MONTHS.map((m, i) => <span key={m} className={i + 1 === now ? 'now' : ''}>{m}</span>)}
      </div>
      <div className="ry-lanes">
        {shown.map(({ r, start, end }) => {
          const status = ROADMAP_STATUSES.find(s => s.key === r.status) ?? ROADMAP_STATUSES[0]
          const from = start < `${year}-01` ? 1 : Number(start.slice(5))
          const to = end > `${year}-12` ? 12 : Number(end.slice(5))
          const people = roadmapPeople(r)
          const detail = `${r.title} · ${status.label} · ${spanLabel(start, end)}${people.length ? ` · ${people.join(', ')}` : ''}`
          // The name sits on the bar and may run past its end. Late in the year
          // there is no room on the right, so it runs to the left instead.
          const late = from > 7
          return (
            <button
              type="button"
              key={r.id}
              className="ry-row"
              title={r.title}
              aria-label={detail}
              onClick={() => document.getElementById(`roadmap-${r.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            >
              <span className={`ry-bar ${status.key}${late ? ' late' : ''}`} style={{ gridColumn: `${from} / ${to + 1}` }} />
              <span className={`ry-name${late ? ' late' : ''}`} style={{ gridColumn: late ? `1 / ${to + 1}` : `${from} / 13` }}>
                {r.title}
              </span>
            </button>
          )
        })}
      </div>
      {shown.length === 0 ? <p className="ry-none">No big items in {year}.</p> : null}
    </section>
  )
}
