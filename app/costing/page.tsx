// 👉 Costing — profit per product on every sales channel, editable.
//    Owners only. The figures live in one private database row, never in this
//    (public) repo: see lib/costing-store.ts. The maths is lib/costing.ts.
import { notFound } from 'next/navigation'
import { getCosting } from '@/lib/costing-store'
import Costing from './Costing'

export const dynamic = 'force-dynamic'

export default async function CostingPage() {
  const mine = await getCosting()
  if (!mine) notFound()
  return (
    <>
      <h1 className="ph">Costing</h1>
      <p className="cap">What you earn on each product, on each channel. Only owners can see this tab.</p>
      <Costing initial={mine.row.meta.data} rev={mine.row.meta.rev} />
    </>
  )
}
