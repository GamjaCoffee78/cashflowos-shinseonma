import { supabase, supabaseConfigured } from './supabase'
import { num } from './ads-daily'

// What the shop actually RECEIVES for an order, after the marketplace's charges.
// It is kept on the order's own row as meta.net; the order amount never changes.
//
// Both marketplaces only answer one order at a time, so the back-fill runs in
// short rounds: the button on the Ecomm tab keeps asking for the next round.

export type PayoutRound = {
  checked: number
  found: number
  next: number | null      // row id to carry on from; null = reached the end
  error?: string           // why it stopped early, in the marketplace's words
}

// `lookup` returns the payout, or null when the marketplace has none yet. It
// throws when it is refused; the round stops if nothing but refusals come back.
export async function fillPayouts(opts: {
  category: string
  region?: string
  status?: { key: string; value: string }
  before?: number
  budgetMs?: number
  lookup: (meta: any) => Promise<number | null>
}): Promise<PayoutRound> {
  const stopAt = Date.now() + (opts.budgetMs ?? 28_000)   // + one 25s timeout still fits in 60s
  let cursor = opts.before ?? Number.MAX_SAFE_INTEGER
  let checked = 0, found = 0, refusedInARow = 0
  while (Date.now() < stopAt) {
    let q = supabase.from('records').select('id, meta').eq('category', opts.category).is('meta->>net', null).lt('id', cursor)
    if (opts.region) q = q.filter('meta->>shop_region', 'eq', opts.region)
    if (opts.status) q = q.filter(`meta->>${opts.status.key}`, 'eq', opts.status.value)
    const { data, error } = await q.order('id', { ascending: false }).limit(8)
    if (error) throw new Error(`could not read orders: ${error.message}`)
    if (!data?.length) return { checked, found, next: null }

    let refusal = ''
    let answered = 0
    await Promise.all(data.map(async r => {
      let net: number | null
      try {
        net = await opts.lookup(r.meta ?? {})
        answered++
      } catch (e: any) {
        refusal ||= String(e?.message || e).slice(0, 250)
        return
      }
      if (net == null) return
      const { error } = await supabase.from('records').update({ meta: { ...r.meta, net } }).eq('id', r.id)
      if (error) throw new Error(`could not save a payout: ${error.message}`)
      found++
    }))
    checked += data.length
    // A whole batch refused: wait and try the SAME batch again, then give up.
    if (refusal && !answered) {
      if (++refusedInARow >= 3) return { checked, found, next: null, error: refusal }
      await new Promise(r => setTimeout(r, 2000))
      continue
    }
    refusedInARow = 0
    cursor = data[data.length - 1].id
  }
  return { checked, found, next: cursor }
}

export type MonthPaid = { month: string; orders: number; revenue: number; paidOrders: number; paidRevenue: number; net: number }

// Per month: every order, and separately the ones whose payout is known.
export async function monthsWithPayout(category: string, sinceISO: string, region?: string): Promise<MonthPaid[]> {
  if (!supabaseConfigured) return []
  const PAGE = 1000
  const tally = new Map<string, MonthPaid>()
  for (let start = 0; ; start += PAGE) {
    let q = supabase.from('records').select('due_date, amount, net:meta->>net').eq('category', category).gte('due_date', sinceISO)
    if (region) q = q.filter('meta->>shop_region', 'eq', region)
    const { data, error } = await q
      .order('due_date', { ascending: false }).order('id', { ascending: false }).range(start, start + PAGE - 1)
    if (error) { console.warn('[CFO] could not read payouts:', error.message); break }
    for (const r of (data ?? []) as any[]) {
      const month = String(r.due_date || '').slice(0, 7)
      if (!month) continue
      const t = tally.get(month) ?? { month, orders: 0, revenue: 0, paidOrders: 0, paidRevenue: 0, net: 0 }
      t.orders++
      t.revenue += num(r.amount)
      if (r.net != null) { t.paidOrders++; t.paidRevenue += num(r.amount); t.net += num(r.net) }
      tally.set(month, t)
    }
    if (!data || data.length < PAGE) break
  }
  return [...tally.values()]
}

// Fewer known payouts than this is too thin a sample to estimate the rest from.
const MIN_SAMPLE = 20

// Turns months into "what you receive": real payouts, plus the remaining orders
// at the share this shop has kept so far. `keep` is null when that is unknown,
// and then the amounts are still BEFORE charges — the page must say so.
export function received(months: MonthPaid[]) {
  const sum = (k: 'orders' | 'paidOrders' | 'paidRevenue' | 'net') => months.reduce((s, m) => s + m[k], 0)
  const orders = sum('orders'), known = sum('paidOrders'), base = sum('paidRevenue')
  const keep = base > 0 && (known >= MIN_SAMPLE || known === orders) ? sum('net') / base : null
  return {
    orders, known, keep,
    months: months.map(m => ({
      month: m.month,
      orders: m.orders,
      revenue: keep == null ? m.revenue : m.net + (m.revenue - m.paidRevenue) * keep,
    })),
  }
}
