// 👉 Roadmap — only the big things (a launch, an exhibition, a new channel):
//    two or more people, more than a month of work. Day-to-day dates belong on
//    the Production Timeline, not here.
import { getRecords, todayISO } from '@/lib/records'
import RoadmapBoard from '@/app/_components/RoadmapBoard'

export const dynamic = 'force-dynamic'

export default async function Roadmap() {
  const rows = (await getRecords())
    .filter(r => r.category === 'roadmap')
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.id - b.id)

  return (
    <>
      <h1 className="ph">Roadmap 🗺️</h1>
      <p className="cap">The big things only: who leads, where it stands, what is happening now.</p>
      <RoadmapBoard rows={rows} thisMonth={todayISO().slice(0, 7)} />
    </>
  )
}
