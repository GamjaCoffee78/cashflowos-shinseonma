// 👉 Costing — profit per product on every sales channel, editable by anyone with its password.
//    Opens with its own password. The figures live in one private database row,
//    never in this (public) repo: see lib/costing-store.ts. Maths: lib/costing.ts.
import { notFound } from 'next/navigation'
import { visitCosting } from '@/lib/costing-store'
import Costing from './Costing'
import Lock from './Lock'

export const dynamic = 'force-dynamic'

export default async function CostingPage() {
  const v = await visitCosting()
  if (!v) notFound()
  return (
    <>
      <h1 className="ph">Costing</h1>
      <p className="cap">What you earn on each product, on each channel.</p>
      {v.state === 'open'
        ? <Costing initial={v.row.meta.data} rev={v.row.meta.rev} owner={v.owner} left={v.until - Date.now()} />
        : <Lock mode={v.state === 'setup' ? 'set' : 'open'} />}
    </>
  )
}
