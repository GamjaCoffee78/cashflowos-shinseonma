// 👉 Ecomm — every online SALE (money in). Route stays /ecomm-sales.
//
// From ABANG.ecomm.liveFrom on, the figures are the ORDERS behind the four shop
// tabs (Shopee MY, Shopee SG, TikTok Shop, Website), added up per month with the
// from the same rows those tabs show, so the two can't disagree. Shopee SG is in
// Singapore dollars and is converted at ABANG.ecomm.sgdToMyr.
// (Owner's call, 2026-12-22: the owner sheet lagged months behind.)
//
// Before liveFrom the shops hold only scraps, so those years keep the owner
// sheet's rows: cash_in whose meta.group names one of the ECOMM_CHANNELS. The
// two sources never overlap, so no month is counted twice.
// LIVE AMOUNTS ARE WHAT YOU RECEIVE, after the marketplace's charges: the real
// payout per order (meta.net) where we have it, the rest at the share that shop
// has kept so far — see lib/payouts.ts. A shop with no payouts yet stays before
// charges and the page says so. Website is the full order: its Fiuu charge is
// about 1% and the owner said to ignore it. Cash In is still the sheet, so they can differ.
//
// Seller rows are NOT here: they have their own tab (app/sellers).
//
// YEAR FILTER: this tab deliberately IGNORES the app-wide money window
// (ABANG.moneyFrom) — the year chips decide the period instead.
import Link from 'next/link'
import { getRecords, rm, todayISO, type Rec, type ChannelTrend as Trend } from '@/lib/records'
import { ECOMM_CHANNELS, isEcomm, isWaiting, groupOf, salesYears } from '@/lib/ecomm'
import { ABANG } from '@/abang/config'
import { monthsWithPayout, received } from '@/lib/payouts'
import { fetchShopifyMonths } from '@/lib/shopify'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import GetPayouts from '@/app/_components/GetPayouts'
import ChannelTrend from '@/app/_components/ChannelTrend'

export const dynamic = 'force-dynamic'

// The ?y= value meaning "every year at once". A word, not a number, so it can
// never collide with a real year.
const ALL = 'all'

const { liveFrom, sgdToMyr } = ABANG.ecomm

type Month = { month: string; orders: number; revenue: number }

// A shop's orders as one row per month, the same grain as the sheet's rows.
// meta.orders keeps the real order count.
const liveRows = (group: string, months: Month[], rate = 1): Rec[] =>
  months.filter(m => m.month >= liveFrom.slice(0, 7)).map(m => ({
    id: `${group}-${m.month}` as unknown as number,   // only a React key; not a database row
    title: `${group} · ${m.orders.toLocaleString('en-MY')} order${m.orders === 1 ? '' : 's'}`,
    status: 'paid',
    amount: Math.round(m.revenue * rate * 100) / 100,
    category: 'cash_in',
    due_date: `${m.month}-01`,
    notes: null,
    meta: { group, orders: m.orders },
    created_at: '',
  }))

// "2026-03" → "Mar 2026". en-US, not en-GB: en-GB abbreviates September as
// "Sept", the only four-letter month, which reads as a typo beside the others.
function monthLabel(key: string): string {
  const d = new Date(`${key}-01T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return key
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' }).format(d)
}

// Month on month for one channel, within the chosen year. This is deliberately
// NOT lib/records' getChannelMonthly: that one applies the app-wide money
// window, so it returns nothing for 2024 or 2025.
function trendFor(rows: Rec[], prefix: string): Trend | null {
  const needle = prefix.trim().toLowerCase()
  const perMonth = new Map<string, Map<string, number>>()
  const partNames = new Set<string>()

  for (const r of rows) {
    const group = groupOf(r)
    if (!group.toLowerCase().startsWith(needle)) continue
    const amount = Number(r.amount || 0)
    if (!(amount > 0)) continue
    const key = (r.due_date ?? '').slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(key)) continue
    partNames.add(group)
    const m = perMonth.get(key) ?? new Map<string, number>()
    m.set(group, (m.get(group) ?? 0) + amount)
    perMonth.set(key, m)
  }
  if (!perMonth.size) return null

  const parts = [...partNames].sort()
  const keys = [...perMonth.keys()].sort()
  const months = keys.map((key, i) => {
    const m = perMonth.get(key)!
    const amounts = parts.map(p => m.get(p) ?? 0)
    const total = amounts.reduce((a, b) => a + b, 0)
    let changePct: number | null = null
    if (i > 0) {
      const prev = [...(perMonth.get(keys[i - 1]) ?? new Map()).values()].reduce((a, b) => a + b, 0)
      // No percentage against a zero month — "up from nothing" is not a number.
      if (prev > 0) changePct = ((total - prev) / prev) * 100
    }
    return { key, label: monthLabel(key), parts: amounts, total, changePct }
  })
  return { channel: prefix, parts, months }
}

export default async function EcommSales({
  searchParams,
}: {
  searchParams: Promise<{ y?: string }>
}) {
  const { y } = await searchParams
  const [all, my, sg, tiktok, website] = await Promise.all([
    getRecords(),
    monthsWithPayout('shopee_order', liveFrom, 'MY'),
    monthsWithPayout('shopee_order', liveFrom, 'SG'),
    monthsWithPayout('tiktok_order', liveFrom),
    fetchShopifyMonths(),
  ])
  const paid = [
    { name: 'Shopee MY', shop: 'MY' as const, ...received(my) },
    { name: 'Shopee SG', shop: 'SG' as const, ...received(sg) },
    { name: 'TikTok Shop', shop: 'TIKTOK' as const, ...received(tiktok) },
  ]
  const live = [
    ...paid.flatMap(p => liveRows(p.name, p.months, p.shop === 'SG' ? sgdToMyr : 1)),
    ...liveRows('Website', website),
  ]
  // The sheet's marketplace sales, only for the time before the live orders.
  const everyYear = [...all.filter(r => r.category === 'cash_in' && isEcomm(r) && !!r.due_date && r.due_date < liveFrom), ...live]

  // Years come from ALL marketplace money, not just this tab's rows, so Ecomm
  // and Sellers always offer the same chips — see salesYears in lib/ecomm.ts.
  const years = [...new Set([...salesYears(all), ...live.map(r => (r.due_date as string).slice(0, 4))])].sort().reverse()
  // Default to this year; if it has nothing yet, show the most recent that does.
  const thisYear = todayISO().slice(0, 4)
  // years[0] is undefined when there are no rows at all, which would print
  // "sales in ." — fall back to this year so the caption always reads.
  const year =
    y && years.includes(y) ? y : years.includes(thisYear) ? thisYear : years[0] ?? thisYear
  // "All" is an explicit choice, never the default — the tab still opens on the
  // current year, which is what you want to see most days.
  const showAll = y === ALL
  // ChannelTrend renders "· since {period}", which would read "since all
  // years" — so All passes nothing and the heading stays "month on month".
  const period = showAll ? null : year

  const rows = showAll
    ? everyYear
    : everyYear.filter(r => (r.due_date as string).slice(0, 4) === year)

  const isOverdue = (r: Rec) => isWaiting(r) && !!r.due_date && r.due_date < todayISO()
  const total = (rs: Rec[]) => rs.reduce((s, r) => s + Number(r.amount || 0), 0)


  // One section per distinct meta.group, biggest seller first. Nothing is
  // hard-coded to Shopee, so TikTok Shop appears on its own the moment it lands.
  const groups = [...new Set(rows.map(groupOf))]
    .map(name => {
      const rs = rows.filter(r => groupOf(r) === name)
      return { name: name || 'Untagged', rs, sales: total(rs), orders: rs.reduce((n, r) => n + Number(r.meta?.orders ?? 1), 0) }
    })
    .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name))

  const showsLive = showAll || year >= liveFrom.slice(0, 4)
  const n = (v: number) => v.toLocaleString('en-MY')
  const unpaid = paid.filter(p => p.known < p.orders).map(p => ({ shop: p.shop, missing: p.orders - p.known }))
  // "≈" on any figure that isn't fully made of real payouts.
  const approx = new Set(showsLive ? paid.filter(p => p.known < p.orders).map(p => p.name) : [])
  const totalSales = total(rows)
  const waitingAmt = total(rows.filter(isWaiting))
  const paidAmt = total(rows.filter(r => !isWaiting(r)))

  // Waiting money first — that's what needs chasing.
  const sorted = (rs: Rec[]) => [...rs].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)))

  const Rows = ({ label, rs }: { label: string; rs: Rec[] }) => (
    <>
      <p className="rowlabel">{label} · {rs.length} row{rs.length === 1 ? '' : 's'}</p>
      <table className="tbl">
        <thead>
          <tr>
            <th>What</th>
            <th>Status</th>
            <th>Date</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {sorted(rs).map(r => {
            const shownStatus = isOverdue(r) ? 'overdue' : r.status || '—'
            return (
              <tr key={r.id}>
                <td data-label="What">{r.title}</td>
                <td data-label="Status">
                  <span className={`pill ${shownStatus}`}>{shownStatus}</span>
                </td>
                <td data-label="Date">{r.due_date || r.created_at?.slice(0, 10) || '—'}</td>
                <td data-label="Amount">{rm(r.amount)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )

  return (
    <>
      <h1 className="ph">Ecomm 🛒</h1>
      <p className="cap">
        Shopee MY, Shopee SG, TikTok Shop and Website — sales
        {showAll ? ' across every year' : ` in ${year}`}.{' '}
        {!showAll && year < liveFrom.slice(0, 4) ? (
          <>From the owner sheet: payouts after marketplace charges.</>
        ) : (
          <>
            What you receive after charges, from your live orders. Shopee SG is converted at S$1 = RM{sgdToMyr}.
            {showAll ? ` Before ${liveFrom.slice(0, 4)} it is the owner sheet's payouts.` : ''}
          </>
        )}
      </p>

      {/* The year chips ARE the period control for this tab. */}
      {years.length > 0 ? (
        <nav className="yearbar" aria-label="Year">
          {/* "All" first: it is the widest view, so it reads as the outer one. */}
          <Link
            href={`/ecomm-sales?y=${ALL}`}
            className={`yearchip${showAll ? ' active' : ''}`}
            aria-current={showAll ? 'page' : undefined}
          >
            All
          </Link>
          {years.map(k => (
            <Link
              key={k}
              href={`/ecomm-sales?y=${k}`}
              className={`yearchip${!showAll && k === year ? ' active' : ''}`}
              aria-current={!showAll && k === year ? 'page' : undefined}
            >
              {k}
            </Link>
          ))}
        </nav>
      ) : null}

      {showsLive ? (
        <>
          <ul className="cap">
            {paid.filter(p => p.orders > 0).map(p => (
              <li key={p.shop}>
                <b>{p.name}</b>:{' '}
                {p.keep == null
                  ? 'still BEFORE charges, no payouts fetched yet'
                  : p.known === p.orders
                    ? 'real payout for every order'
                    : `${n(p.known)} of ${n(p.orders)} orders have the real payout; the rest are estimated at ${Math.round(p.keep * 100)}% of the sale`}
              </li>
            ))}
            {website.length > 0 ? (
              <li><b>Website</b>: the full order amount</li>
            ) : null}
          </ul>
          {unpaid.length > 0 ? <GetPayouts shops={unpaid} /> : null}
        </>
      ) : null}

      <p className="rowlabel">Sales by channel</p>
      <div className="grid">
        {groups.map(g => <Stat key={g.name} label={g.name} value={`${approx.has(g.name) ? '≈ ' : ''}${rm(g.sales)}`} />)}
        <Stat label="Total sales" value={`${groups.some(g => approx.has(g.name)) ? '≈ ' : ''}${rm(totalSales)}`} />
      </div>

      {/* Live orders are all paid, so this only shows when a sheet row is waiting. */}
      {waitingAmt > 0 ? (
        <>
          <p className="rowlabel">Paid vs waiting</p>
          <div className="grid">
            <Stat label="Paid" value={rm(paidAmt)} />
            <Stat label="Waiting" value={rm(waitingAmt)} yes={waitingAmt > 0} />
          </div>
        </>
      ) : null}

      {/* Per-channel counts only make sense once there ARE channels — an empty
          heading over an empty grid is noise, so the whole block waits. */}
      {groups.length > 0 ? (
        <>
          <p className="rowlabel">Orders &amp; averages</p>
          <div className="grid">
            {groups.map(g => <Stat key={g.name} label={`${g.name} orders`} value={g.orders} />)}
            {groups.map(g => (
              <Stat
                key={`${g.name}-avg`}
                label={`${g.name} avg`}
                value={rm(g.orders > 0 ? g.sales / g.orders : 0)}
              />
            ))}
          </div>
        </>
      ) : null}

      {/* Month on month within the chosen year, one section per channel. */}
      {[...ECOMM_CHANNELS, 'Website'].map(c => (
        <ChannelTrend key={c} trend={trendFor(rows, c)} period={period} />
      ))}

      {all.length === 0 && live.length === 0 ? (
        <Empty />
      ) : everyYear.length === 0 ? (
        <Empty label="marketplace rows (nothing has a Shopee or TikTok meta.group)" />
      ) : rows.length === 0 ? (
        <Empty label={`marketplace sales${showAll ? '' : ` in ${year}`}`} />
      ) : (
        groups.map(g => <Rows key={g.name} label={g.name} rs={g.rs} />)
      )}
    </>
  )
}
