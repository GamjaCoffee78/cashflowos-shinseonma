import { ABANG } from '@/abang/config'
import { supabase, supabaseConfigured } from './supabase'
import { todayISO, type Rec } from './records'
import { daysAgoISO, num } from './ads-daily'

// The Okmaya website (Shopify) → the ONE `records` table.
//
// One row per order in its own category, `shopify_order`, shown on the Website
// tab. Same reasoning as lib/shopee.ts and lib/tiktok-shop.ts: a separate
// category so Cash In, Ecomm and the Dashboard totals are never touched or
// double-counted.
//
// READ ONLY. The one GraphQL document below is a query; nothing here can change
// the store, and it must stay that way (owner's rule).
//
// Secrets: SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET (server-only, Vercel env),
// from the "Okmaya Claude" app in Shopify's Dev Dashboard. They are swapped for
// a 24-hour token on each sync, so there is no token to store. The app also
// needs "Protected customer data" switched on, or Shopify refuses every order.
// No buyer names, emails or addresses are asked for.

const CLIENT_ID = (process.env.SHOPIFY_CLIENT_ID || '').trim()
const CLIENT_SECRET = (process.env.SHOPIFY_CLIENT_SECRET || '').trim()
const HOST = `https://${ABANG.shopify.store}`
const API_VERSION = '2026-10'

export const shopifyConfigured = !!(CLIENT_ID && CLIENT_SECRET)
export const CATEGORY = 'shopify_order'

// Payment states that are not money (yet, or any more).
const NOT_PAID = new Set(['PENDING', 'EXPIRED', 'VOIDED', 'REFUNDED'])
// Orders another channel put into Shopify. Shopee and TikTok have their own
// tabs, so counting a copy here would show the same sale twice.
const OTHER_CHANNEL = /shopee|tiktok|lazada|^pos$/i

// ---- 1) Token. ----
async function getToken(): Promise<string> {
  const res = await fetch(`${HOST}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
    signal: AbortSignal.timeout(15_000),
  })
  const json: any = await res.json().catch(() => ({}))
  if (!res.ok || !json?.access_token) {
    const why = json?.error_description || json?.error || `HTTP ${res.status}`
    throw new Error(`Shopify refused the sign-in: ${String(why).slice(0, 200)}. Check SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET in Vercel.`)
  }
  return String(json.access_token)
}

// ---- 2) Orders. ----
// Small pages: Shopify prices a query by orders × line items, max 1,000 points.
// 20 different products in one order is far above a real basket here.
const ORDERS_QUERY = `query Orders($q: String!, $after: String) {
  orders(first: 10, after: $after, query: $q, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      legacyResourceId name createdAt cancelledAt test sourceName
      displayFinancialStatus displayFulfillmentStatus
      totalPriceSet { shopMoney { amount currencyCode } }
      currentTotalPriceSet { shopMoney { amount } }
      totalRefundedSet { shopMoney { amount } }
      lineItems(first: 20) {
        nodes { title variantTitle currentQuantity discountedUnitPriceSet { shopMoney { amount } } }
      }
    }
  }
}`

async function fetchPage(token: string, q: string, after: string | null): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${HOST}/admin/api/${API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-shopify-access-token': token },
      body: JSON.stringify({ query: ORDERS_QUERY, variables: { q, after } }),
      signal: AbortSignal.timeout(20_000),
    })
    const json: any = await res.json().catch(() => ({}))
    const errors: any[] = Array.isArray(json?.errors) ? json.errors : []
    // Shopify answers 200 with an errors list, throttling included.
    if ((res.status === 429 || errors.some(e => e?.extensions?.code === 'THROTTLED')) && attempt < 4) {
      await new Promise(r => setTimeout(r, 2000))
      continue
    }
    if (errors.some(e => e?.extensions?.code === 'ACCESS_DENIED')) {
      throw new Error('Shopify won’t let the app read orders yet — in the Dev Dashboard open the app → Settings → Access requests and switch on Protected customer data.')
    }
    if (!res.ok || errors.length || !json?.data?.orders) {
      const why = errors[0]?.message || (typeof json?.errors === 'string' ? json.errors : `HTTP ${res.status}`)
      throw new Error(`Shopify said no: ${String(why).slice(0, 250)}`)
    }
    return json.data.orders
  }
}

const set = (s: any) => num(s?.shopMoney?.amount)

// What the shop kept: the order total, less any refund. Returned items already
// lower currentTotalPrice, so the two are never both subtracted.
function keptAmount(o: any): number {
  const current = set(o.currentTotalPriceSet)
  const refunded = set(o.totalRefundedSet)
  if (refunded <= 0) return current
  return Math.max(0, Math.min(current, Math.round((set(o.totalPriceSet) - refunded) * 100) / 100))
}

// ";" separates items and "@" the price in the summary every tab parses.
const clean = (s: unknown) => String(s ?? '').replace(/\bokmaya\b/gi, '').replace(/[;@]/g, ' ').replace(/\s+/g, ' ').trim()

export type ShopifyRow = ReturnType<typeof toRecord>

export function toRecord(o: any) {
  const lines = (o.lineItems?.nodes ?? [])
    .map((li: any) => ({
      name: clean(li.title) || 'item',
      variation: li.variantTitle && li.variantTitle !== 'Default Title' ? clean(li.variantTitle) : '',
      qty: num(li.currentQuantity),
      price: set(li.discountedUnitPriceSet),
    }))
    .filter((li: any) => li.qty > 0)
  const parts: string[] = lines.map((i: any) => `${i.qty}× ${i.name}${i.variation ? ` (${i.variation})` : ''}`)
  const qty = lines.reduce((s: number, i: any) => s + i.qty, 0)
  const financial = String(o.displayFinancialStatus || '')
  const counts = !o.cancelledAt && !NOT_PAID.has(financial)
  const amount = keptAmount(o)
  return {
    title: `Website ${o.name} — ${parts.slice(0, 2).join(', ')}${parts.length > 2 ? ` +${parts.length - 2} more` : ''}`,
    // Only 'paid' rows are read back. An order cancelled or refunded after it
    // was synced drops out of the figures but its row is kept.
    status: counts ? 'paid' : 'cancelled',
    amount,
    category: CATEGORY,
    // The day it was ordered, in Malaysian time.
    due_date: new Date(o.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }),
    notes: `${qty} item${qty === 1 ? '' : 's'} · Shopify: ${financial}`,
    meta: {
      source: 'shopify',
      platform: 'Website',
      currency: String(o.totalPriceSet?.shopMoney?.currencyCode || 'MYR').toUpperCase(),
      shopify_order_id: String(o.legacyResourceId),
      order_name: String(o.name || ''),
      order_source: String(o.sourceName || ''),
      financial_status: financial,
      shopify_status: String(o.displayFulfillmentStatus || ''),
      items: lines.map((i: any) => `${i.qty}× ${i.name}${i.variation ? ` (${i.variation})` : ''} @ RM${i.price}`).join('; '),
      synced_at: new Date().toISOString(),
    },
  }
}

const sameRow = (was: any, row: ShopifyRow) =>
  was.status === row.status &&
  Math.abs(num(was.amount) - row.amount) < 0.005 &&
  was.meta?.shopify_status === row.meta.shopify_status &&
  was.meta?.financial_status === row.meta.financial_status &&
  was.meta?.items === row.meta.items

// ---- 3) The sync the cron and the Sync now button call. ----
// Asks by UPDATED date, not order date, so a refund on a month-old order is
// still picked up. The first ever sync goes back `backfillDays`.
export async function syncShopify(opts: { days?: number } = {}) {
  if (!shopifyConfigured) return { skipped: 'SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET not set' as const }
  if (!supabaseConfigured) return { skipped: 'Supabase not configured' as const }

  let days = opts.days
  if (!days) {
    const { count, error } = await supabase.from('records').select('id', { count: 'exact', head: true }).eq('category', CATEGORY)
    if (error) throw new Error(`could not read existing website orders: ${error.message}`)
    days = count ? ABANG.shopify.syncDays : ABANG.shopify.backfillDays
  }
  const from = daysAgoISO(days)

  // Everything is fetched before anything is written, so a sync that dies
  // half way leaves no partial history behind.
  const token = await getToken()
  const orders: any[] = []
  let after: string | null = null
  do {
    const page = await fetchPage(token, `updated_at:>='${from}T00:00:00+08:00'`, after)
    orders.push(...page.nodes)
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null
  } while (after)

  // Keyed by order id: an order edited mid-sync can appear on two pages.
  const rows = new Map<string, ShopifyRow>()
  for (const o of orders) {
    if (o.test || OTHER_CHANNEL.test(String(o.sourceName || ''))) continue
    const row = toRecord(o)
    rows.set(row.meta.shopify_order_id, row)
  }

  const existing = new Map<string, any>()
  const ids = [...rows.keys()]
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from('records').select('id, amount, status, meta').eq('category', CATEGORY)
      .in('meta->>shopify_order_id', ids.slice(i, i + 100))
    if (error) throw new Error(`could not read existing website orders: ${error.message}`)
    for (const r of data ?? []) existing.set(String(r.meta?.shopify_order_id), r)
  }

  let inserted = 0, updated = 0, cancelled = 0
  const toInsert: ShopifyRow[] = []
  for (const [id, row] of rows) {
    const was = existing.get(id)
    if (!was) {
      if (row.status === 'paid') toInsert.push(row)
      else cancelled++               // never paid, so never stored
      continue
    }
    if (sameRow(was, row)) continue
    const { error } = await supabase.from('records').update(row).eq('id', was.id)
    if (error) throw new Error(`update order ${row.meta.order_name} failed: ${error.message}`)
    if (row.status === 'paid') updated++
    else cancelled++
  }
  for (let i = 0; i < toInsert.length; i += 500) {
    const batch = toInsert.slice(i, i + 500)
    const { error } = await supabase.from('records').insert(batch)
    if (error) throw new Error(`insert failed: ${error.message}`)
    inserted += batch.length
  }
  return { from, to: todayISO(), fetched: orders.length, inserted, updated, cancelled }
}

// ---- 4) Reads for the tab. Narrow queries, like the other shops: never getRecords(). ----
async function readPaid(columns: string, sinceISO?: string): Promise<any[]> {
  if (!supabaseConfigured) return []
  const PAGE = 1000
  const all: any[] = []
  for (let start = 0; ; start += PAGE) {
    let query = supabase.from('records').select(columns).eq('category', CATEGORY).eq('status', 'paid')
    if (sinceISO) query = query.gte('due_date', sinceISO)
    const { data, error } = await query
      .order('due_date', { ascending: false }).order('id', { ascending: false }).range(start, start + PAGE - 1)
    if (error) { console.warn('[CFO] could not read website orders:', error.message); break }
    all.push(...(data ?? []))
    if (!data || data.length < PAGE) break
  }
  return all
}

export async function fetchShopifyOrders(days = 62): Promise<Rec[]> {
  return (await readPaid('*', daysAgoISO(days))).map(r => ({ ...r, meta: r.meta ?? {} })) as Rec[]
}

export async function fetchShopifyMonths() {
  const tally = new Map<string, { orders: number; revenue: number }>()
  for (const r of await readPaid('due_date, amount')) {
    const month = String(r.due_date || '').slice(0, 7)
    if (!month) continue
    const t = tally.get(month) ?? { orders: 0, revenue: 0 }
    t.orders++
    t.revenue += num(r.amount)
    tally.set(month, t)
  }
  return [...tally.entries()].sort(([a], [b]) => (a < b ? 1 : -1)).map(([month, t]) => ({ month, ...t }))
}
