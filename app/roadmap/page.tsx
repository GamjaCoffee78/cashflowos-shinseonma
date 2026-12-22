// 👉 Roadmap — only the big things (a launch, an exhibition, a new channel):
//    two or more people, more than a month of work. Day-to-day dates belong on
//    the Production Timeline, not here.
import { getRecords, todayISO } from '@/lib/records'
import { ROADMAP_COLORS, roadmapSpan } from '@/lib/roadmap'
import RoadmapBoard from '@/app/_components/RoadmapBoard'

export const dynamic = 'force-dynamic'

export default async function Roadmap() {
  const all = (await getRecords())
    .filter(r => r.category === 'roadmap' || r.category === 'roadmap_deleted')
    .sort((a, b) => a.id - b.id)
  const colors = Object.fromEntries(all.map((r, i) => [r.id, ROADMAP_COLORS[i % ROADMAP_COLORS.length]]))
  // Whatever starts first (prep included) comes first, in the chart and the cards.
  const first = (r: (typeof all)[number]) => roadmapSpan(r).prep || roadmapSpan(r).start
  const rows = all
    .filter(r => r.category === 'roadmap')
    .sort((a, b) => first(a).localeCompare(first(b)) || (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.id - b.id)

  return (
    <>
      <h1 className="ph">Roadmap 🗺️</h1>
      <p className="cap">The big things only: who leads, what is happening now, what comes next.</p>
      <RoadmapBoard rows={rows} colors={colors} thisMonth={todayISO().slice(0, 7)} />
    </>
  )
}
