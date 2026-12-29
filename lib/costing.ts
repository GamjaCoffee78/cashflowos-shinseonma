// Costing — what each product earns on each sales channel.
//
// ⚠️ THIS REPO IS PUBLIC. No cost, price, fee or margin figure belongs in this
// file or anywhere else in git. Every number lives in ONE private `records` row
// (category 'costing', meta.data), read by lib/costing-store.ts. This file only
// knows HOW to add the numbers up, so it can be shared with the browser.

export type Product = { k: string; n: string; make: number; pack: number; ship: number; tray: number }
export type Fee = {
  n: string
  pct: number
  flat?: number      // plus a fixed amount per order
  tax?: number       // SST % charged on top of the fee
  onShelf?: boolean  // charged on the full shelf price, not on what we collect
}
export type Channel = {
  k: string
  n: string
  kind: 'retail' | 'online' | 'reseller'
  keep?: number                       // retail: % of the shelf price the shop keeps
  sgd?: boolean                       // prices and fees are in SGD
  supplies?: boolean                  // product cost includes the supplies charge
  fees: Fee[]
  vouchers?: { from: number; off: number }[] // biggest `from` first
  shipFree?: { from: number; cost: number; tax: number }
  refer?: { from: number; cost: number }
  shipBy?: PerOrder                   // seller-paid shipping per order size
  box?: PerOrder                      // packing per order size, always RM
  logo?: number                       // sticker per order, always RM
  monthly?: { cost: number; orders: number } // fixed running cost
  price: Record<string, number>       // product key → price per pack
}
// Per order size: `all` is the normal rate, `by` overrides one product.
export type PerOrder = { all: Record<string, number>; by?: Record<string, Record<string, number>> }
export type Deal = { n: string; kg: number; pack: number; price: number; cost: number }
// The courier's price list, to look up. West = West Malaysia, east = East
// Malaysia. `west`/`east` are the price per parcel after discount, before fuel
// and SST; `sheet` is the older West price in the cost sheet, for comparison.
export type Shipping = {
  courier: string
  asOf: string
  sst: number
  fuelWest: number   // fuel charge per kg
  fuelEast: number
  rows: { kg: number; west: number; east: number; sheet?: number }[]
  notes: string[]
  plan?: Plan
}
// Subsidy levels by order size, worked out on an average basket: what products
// cost as a share of the order, how heavy an order is, and packing per parcel.
export type Plan = {
  channel: string    // whose fees apply; its orders go to East Malaysia
  target: number
  costPct: number
  gramsPerRm: number
  pack: number
  voucher: boolean   // count the channel's referral voucher
  levels: { from: number; pay: number }[]
  use?: boolean      // Compare uses these levels instead of the channel's own rule
}
export type Costing = { shipping?: Shipping;  supplies: number; sgd: number; target: number; products: Product[]; channels: Channel[]; deals: Deal[] }

export const SIZES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
// The same channel for a customer who does not use the referral voucher.
export const noRefer = (c: Channel): Channel => ({ ...c, refer: undefined })

export type LineKind = 'take' | 'fee' | 'pack' | 'cost'
export type Result = { qty: number; paid: number; collected: number; price: string; lines: { kind: LineKind; label: string; rm: number; how: string }[]; profit: number; margin: number }

const perOrder = (t: PerOrder | undefined, product: string, qty: number): number => {
  const known = t?.by?.[product]?.[qty] ?? t?.all?.[qty]
  // No rate saved for 4 packs: halfway between 3 and 5, never a free 0.
  if (known === undefined && t && qty === 4) return (perOrder(t, product, 3) + perOrder(t, product, 5)) / 2
  if (known !== undefined || !t || qty <= 5) return Number(known ?? 0)
  // No rate saved for a big order: add up smaller ones, so 7 packs = 5 + 2.
  return perOrder(t, product, 5) + perOrder(t, product, qty - 5)
}

// What one parcel really costs: price + fuel, then SST on both.
export const parcel = (s: Shipping, kg: number, to: 'west' | 'east', price: number) =>
  (price + (to === 'west' ? s.fuelWest : s.fuelEast) * kg) * (1 + s.sst / 100)

export function planLevel(d: Costing, at: number, pay: number) {
  const h = d.shipping!, p = h.plan!, c = d.channels.find(x => x.k === p.channel)
  const fees = (c?.fees ?? []).reduce((s, f) => s + (at * f.pct / 100 + (f.flat ?? 0)) * (1 + (f.tax ?? 0) / 100), 0)
  const voucher = p.voucher && c?.refer && at >= c.refer.from ? c.refer.cost : 0
  const before = at * (1 - p.costPct / 100) - fees - voucher - p.pack
  const kg = at * p.gramsPerRm / 1000
  const row = h.rows.find(r => r.kg >= kg - 1e-9)
  const courier = row ? parcel(h, row.kg, 'east', row.east) : null
  // The courier's bill in its parts, at the weight step it charges for.
  const fuel = row ? h.fuelEast * row.kg : 0
  const bill = row ? { kg: row.kg, price: row.east, fuel, sst: (row.east + fuel) * h.sst / 100 } : null
  return {
    kg, courier, bill,
    margin: at > 0 ? (before - pay) / at : 0,
    most: Math.max(0, before - at * p.target / 100),
    customer: courier === null ? null : Math.max(0, courier - pay),
  }
}

export const unitCost = (d: Costing, p: Product, supplies: boolean) =>
  (p.make + p.pack + p.ship) * (supplies ? 1 + d.supplies / 100 : 1)

// What Okmaya puts towards shipping on an order of this size, SST included.
export function shipPaid(d: Costing, c: Channel, paid: number): number {
  const plan = d.shipping?.plan
  if (plan?.use && plan.channel === c.k)
    return plan.levels.filter(l => paid >= l.from).sort((a, b) => b.from - a.from)[0]?.pay ?? 0
  return c.shipFree && paid >= c.shipFree.from ? c.shipFree.cost * (1 + c.shipFree.tax / 100) : 0
}

// A figure as written in the working: 15.90, 0.0648, never a long tail.
const fig = (n: number) => { const t = n.toFixed(4).replace(/0+$/, ''), [a, b = ''] = t.split('.'); return `${a}.${b.padEnd(2, '0')}` }

// Everything comes back in RM. Margin is always profit ÷ money collected. `how`
// is the working behind a line, shown so the owner can check it by hand.
export function calc(d: Costing, p: Product, c: Channel, size = 1, promo = 0, price = c.price[p.k] ?? 0): Result | null {
  if (!(price > 0)) return null
  const qty = c.kind === 'online' ? size : 1
  const rate = c.sgd ? d.sgd : 1
  const lines: Result['lines'] = []
  const fx = c.sgd ? ` × ${fig(d.sgd)}` : ''
  const add = (kind: LineKind, label: string, rm: number, how: string) => { if (rm) lines.push({ kind, label, rm, how }) }

  const list = price * qty
  const paid = list * (1 - promo / 100)
  let collected = paid
  let base: number // what percentage fees are charged on
  if (c.kind === 'retail') {
    // Rebates stay on the normal price even during a promo; the promo itself
    // comes out of our share at the same split the shop uses.
    const ours = 1 - (c.keep ?? 0) / 100
    base = list * ours
    collected = paid * ours
    add('take', `Shop keeps ${c.keep ?? 0}%`, paid - collected, `${fig(paid)} × ${c.keep ?? 0}%`)
  } else {
    const v = c.vouchers?.find(v => paid >= v.from)
    if (v) { collected -= v.off; add('take', 'Shop voucher', v.off * rate, `${fig(v.off)}${fx}`) }
    base = collected
  }

  for (const f of c.fees) {
    const on = f.onShelf ? list : base
    const sum = `${fig(on)} × ${f.pct}%`
    add('fee', `${f.n} ${f.pct}%${f.tax ? ' + SST' : ''}`, ((on * f.pct) / 100 + (f.flat ?? 0)) * (1 + (f.tax ?? 0) / 100) * rate,
      `${f.flat ? `(${sum} + ${fig(f.flat)})` : sum}${f.tax ? ` × ${fig(1 + f.tax / 100)}` : ''}${fx}`)
  }
  // Say so when an order is too small, so a missing subsidy never looks forgotten.
  if (c.shipFree && !shipPaid(d, c, paid)) {
    const plan = d.shipping?.plan
    const from = plan?.use && plan.channel === c.k ? Math.min(...plan.levels.filter(l => l.pay > 0).map(l => l.from)) : c.shipFree.from
    lines.push({ kind: 'fee', label: 'Shipping Okmaya pays', rm: 0, how: paid < from && Number.isFinite(from) ? `Order is under RM${from}` : 'Set to 0' })
  }
  add('fee', 'Shipping Okmaya pays', shipPaid(d, c, paid) * rate, `${fig(shipPaid(d, c, paid))}${fx}`)
  if (c.refer && paid >= c.refer.from) add('fee', 'Referral voucher', c.refer.cost * rate, `${fig(c.refer.cost)}${fx}`)
  else if (c.refer) lines.push({ kind: 'fee', label: 'Referral voucher', rm: 0, how: `Order is under ${c.sgd ? 'S$' : 'RM'}${c.refer.from}` })
  add('fee', 'Shipping', perOrder(c.shipBy, p.k, qty) * rate, `${fig(perOrder(c.shipBy, p.k, qty))}${fx}`)

  if (c.kind === 'retail') add('pack', 'Inner tray', p.tray, fig(p.tray))
  const box = perOrder(c.box, p.k, qty)
  if (box) add('pack', 'Box and sticker', box + (c.logo ?? 0), `${fig(box)} + ${fig(c.logo ?? 0)}`)
  add('cost', qty > 1 ? `Product cost × ${qty}` : 'Product cost', unitCost(d, p, !!c.supplies) * qty,
    `(${[p.make, p.pack, p.ship].filter(Boolean).map(fig).join(' + ')})${c.supplies ? ` × ${fig(1 + d.supplies / 100)}` : ''}${qty > 1 ? ` × ${qty}` : ''}`)

  const out = lines.filter(l => l.kind !== 'take').reduce((s, l) => s + l.rm, 0)
  const got = collected * rate
  const profit = got - out
  return { qty, price: `${fig(price)}${qty > 1 ? ` × ${qty}` : ''}${promo ? ` × ${100 - promo}%` : ''}${fx}`, paid: paid * rate, collected: got, lines, profit, margin: got > 0 ? profit / got : -1 }
}

// The lowest price that reaches the target margin, or null when none does.
// Vouchers and free shipping kick in at a spend, so this walks up in 10-sen
// steps instead of solving a formula.
export function priceFor(d: Costing, p: Product, c: Channel, size: number, promo: number, target: number): number | null {
  for (let i = 1; i <= 5000; i++) {
    const r = calc(d, p, c, size, promo, i / 10)
    if (r && r.collected > 0 && r.margin >= target / 100) return i / 10
  }
  return null
}

// Rounded the way it is shown, so a "30%" cell never reads as below 30%.
export const rate = (margin: number, target: number): 'ok' | 'near' | 'low' => {
  const v = Math.round(margin * 100)
  return v >= target ? 'ok' : v >= target - 10 ? 'near' : 'low'
}

// Is this really a Costing? The API runs it before every save, so a half-sent
// or hand-made request can never overwrite good figures with broken ones.
export function checkCosting(x: any): string | null {
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9
  const optNum = (v: unknown) => v === undefined || num(v)
  const name = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 80
  const list = (v: unknown, max: number): v is any[] => Array.isArray(v) && v.length <= max
  const table = (v: any) => v === undefined || (v?.all && [v.all, ...Object.values(v.by ?? {})].every(t => Object.values(t as object).every(num)))
  if (!x || !num(x.supplies) || !num(x.target) || !num(x.sgd) || x.sgd <= 0) return 'Check the supplies charge, target margin and SGD rate.'
  if (!list(x.products, 200) || !list(x.channels, 40) || !list(x.deals, 200)) return 'The costing is incomplete.'
  for (const p of x.products)
    if (!name(p?.k) || !name(p?.n) || ![p.make, p.pack, p.ship, p.tray].every(num)) return `Check the costs of ${p?.n || 'the product without a name'}.`
  if (new Set(x.products.map((p: Product) => p.k)).size !== x.products.length) return 'Two products share the same key.'
  for (const c of x.channels) {
    const ok =
      name(c?.k) && name(c?.n) && ['retail', 'online', 'reseller'].includes(c.kind) && optNum(c.keep) && (c.keep ?? 0) <= 100 && optNum(c.logo) &&
      list(c.fees, 20) && c.fees.every((f: any) => name(f?.n) && num(f.pct) && optNum(f.flat) && optNum(f.tax)) &&
      (c.vouchers === undefined || (list(c.vouchers, 10) && c.vouchers.every((v: any) => num(v?.from) && num(v?.off)))) &&
      (c.shipFree === undefined || [c.shipFree?.from, c.shipFree?.cost, c.shipFree?.tax].every(num)) &&
      (c.refer === undefined || [c.refer?.from, c.refer?.cost].every(num)) &&
      (c.monthly === undefined || [c.monthly?.cost, c.monthly?.orders].every(num)) &&
      table(c.box) && table(c.shipBy) && c.price && typeof c.price === 'object' && Object.values(c.price).every(num)
    if (!ok) return `Check the figures for ${c?.n || 'a channel'}.`
  }
  const h = x.shipping
  if (h !== undefined && !(name(h?.courier) && typeof h.asOf === 'string' && h.asOf.length <= 80 && [h.sst, h.fuelWest, h.fuelEast].every(num) &&
    list(h.rows, 60) && h.rows.every((r: any) => [r?.kg, r?.west, r?.east].every(num) && optNum(r.sheet)) &&
    list(h.notes, 20) && h.notes.every((t: any) => typeof t === 'string' && t.length <= 400))) return 'Check the shipping rates.'
  const pl = h?.plan
  if (pl !== undefined && !(name(pl?.channel) && [pl.target, pl.costPct, pl.gramsPerRm, pl.pack].every(num) && typeof pl.voucher === 'boolean' && (pl.use === undefined || typeof pl.use === 'boolean') &&
    list(pl.levels, 20) && pl.levels.every((l: any) => num(l?.from) && num(l?.pay)))) return 'Check the East Malaysia subsidy levels.'
  for (const b of x.deals) if (!name(b?.n) || ![b.kg, b.pack, b.price, b.cost].every(num)) return `Check the bulk deal ${b?.n || ''}.`
  return null
}
