// Shared by the Roadmap page and its API. One roadmap item = one row in
// `records`, category 'roadmap'. due_date = the 1st of the target month.
export const ROADMAP_OWNERS = ['Seonma', 'Enstein', 'Ivy', 'Hui Yee']

// One colour per project. The page hands them out in the order projects were
// added (deleted ones still count), so a project never changes colour.
export const ROADMAP_COLORS = [
  '#7C3AED', '#EC4899', '#F97316', '#10B981', '#3B82F6',
  '#EAB308', '#EF4444', '#06B6D4', '#84CC16', '#D946EF',
]

type Item = { due_date: string | null; meta: Record<string, any> }

// start–end = when it really happens ('YYYY-MM'; no start picked = one month).
// prep = the month the team starts preparing, before start; '' = none.
export function roadmapSpan(r: Item): { prep: string; start: string; end: string } {
  const end = r.due_date?.slice(0, 7) ?? ''
  const start = r.meta.start && r.meta.start <= end ? r.meta.start : end
  const prep = r.meta.prep && r.meta.prep < start ? r.meta.prep : ''
  return { prep, start, end }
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
