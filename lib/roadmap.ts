// Shared by the Roadmap page and its API. One roadmap item = one row in
// `records`, category 'roadmap'. due_date = the 1st of the target month.
export const ROADMAP_OWNERS = ['Seonma', 'Enstein', 'Ivy', 'Hui Yee']

export const ROADMAP_STATUSES = [
  { key: 'idea', label: 'Idea', pill: 'nurture' },
  { key: 'preparing', label: 'Preparing', pill: 'active' },
  { key: 'stuck', label: 'Stuck', pill: 'overdue' },
  { key: 'done', label: 'Done', pill: 'done' },
]

type Item = { due_date: string | null; meta: Record<string, any> }

// First and last month ('YYYY-MM'). No start picked = a one-month item.
export function roadmapSpan(r: Item): { start: string; end: string } {
  const end = r.due_date?.slice(0, 7) ?? ''
  const start = r.meta.start && r.meta.start <= end ? r.meta.start : end
  return { start, end }
}

// Everyone involved: the leads, plus anyone who has a part written down.
export const roadmapPeople = (r: Item): string[] =>
  ROADMAP_OWNERS.filter(o => r.meta.owners?.includes(o) || r.meta.parts?.[o])

const monthName = (ym: string, year: boolean) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short', ...(year ? { year: 'numeric' } : {}) })
    .format(new Date(`${ym}-01`))

// 'Apr 2027' · 'Jan – Apr 2027' · 'Dec 2026 – Apr 2027'
export const spanLabel = (start: string, end: string) =>
  start === end
    ? monthName(end, true)
    : `${monthName(start, start.slice(0, 4) !== end.slice(0, 4))} – ${monthName(end, true)}`
