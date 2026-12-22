'use client'

import { useState } from 'react'
import type { Rec } from '@/lib/records'
import { ROADMAP_STATUSES, roadmapSpan, roadmapPeople, spanLabel } from '@/lib/roadmap'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The year at a glance: one bar per big item. Light = preparing, dark = the
// months it really happens.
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
    .map(x => ({ ...x, first: x.prep || x.start }))
    .filter(x => x.end && x.first <= `${year}-12` && x.end >= `${year}-01`)
    .sort((a, b) => a.first.localeCompare(b.first) || a.end.localeCompare(b.end))
  const now = thisMonth.startsWith(`${year}-`) ? Number(thisMonth.slice(5)) : 0

  return (
    <section className="ry" aria-label={`Roadmap ${year}`}>
      <div className="ry-top">
        <button type="button" className="btn ghost" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
        <h2>{year}</h2>
        <button type="button" className="btn ghost" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
        <span className="ry-key">
          <span>Light = prep, dark = happening</span>
          {ROADMAP_STATUSES.map(s => <span key={s.key}><i className={`ry-bar ${s.key}`} />{s.label}</span>)}
        </span>
      </div>
      <div className="ry-row ry-months" aria-hidden="true">
        {MONTHS.map((m, i) => <span key={m} className={i + 1 === now ? 'now' : ''}>{m}</span>)}
      </div>
      <div className="ry-lanes">
        {shown.map(({ r, prep, start, end, first }) => {
          const status = ROADMAP_STATUSES.find(s => s.key === r.status) ?? ROADMAP_STATUSES[0]
          // Month column in this year: 0 = before January, 13 = after December.
          const col = (ym: string) => (ym < `${year}-01` ? 0 : ym > `${year}-12` ? 13 : Number(ym.slice(5)))
          const from = Math.max(1, col(first))
          const to = Math.min(12, col(end))
          const event = Math.max(1, col(start))
          const people = roadmapPeople(r)
          const detail = `${r.title} · ${status.label} · ${spanLabel(start, end)}${prep ? ` · prep from ${spanLabel(prep, prep)}` : ''}${people.length ? ` · ${people.join(', ')}` : ''}`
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
              {from < event ? <span className={`ry-bar prep ${status.key}`} style={{ gridColumn: `${from} / ${event}` }} /> : null}
              {event <= 12 ? <span className={`ry-bar ${status.key}`} style={{ gridColumn: `${event} / ${to + 1}` }} /> : null}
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
