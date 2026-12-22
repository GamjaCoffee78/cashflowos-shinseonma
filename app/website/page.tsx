// 👉 Website 🌐 — orders from okmayaofficial.com, straight from Shopify
// (lib/shopify.ts), in their own `shopify_order` rows. Same layout as the
// Shopee and TikTok tabs, and the same rule: nothing here touches the money
// tabs' figures.
import { todayISO } from '@/lib/records'
import { fetchShopifyOrders, fetchShopifyMonths, shopifyConfigured } from '@/lib/shopify'
import { money } from '@/lib/tiktok-shop'
import ShopOrdersView, { type ShopRow } from '@/app/_components/ShopOrdersView'
import SyncNow from '@/app/_components/SyncNow'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Shopify's delivery states, in plain words.
const STATUS: Record<string, { label: string; pill: string }> = {
  FULFILLED: { label: 'Shipped', pill: 'paid' },
  PARTIALLY_FULFILLED: { label: 'Part shipped', pill: 'open' },
  IN_PROGRESS: { label: 'Packing', pill: 'open' },
  UNFULFILLED: { label: 'To ship', pill: 'pending' },
  ON_HOLD: { label: 'On hold', pill: 'pending' },
}
const statusOf = (s: string) => STATUS[s] ?? { label: s ? s.replace(/_/g, ' ').toLowerCase() : '—', pill: '' }

export default async function Website() {
  const [recs, months] = await Promise.all([fetchShopifyOrders(), fetchShopifyMonths()])
  const rows: ShopRow[] = recs.map(r => ({
    id: r.id,
    ref: String(r.meta?.order_name ?? '').replace(/^#/, ''),
    date: r.due_date ?? '',
    buyer: '',
    items: String(r.meta?.items ?? ''),
    amount: Number(r.amount || 0),
    currency: String(r.meta?.currency ?? ''),
    status: String(r.meta?.shopify_status ?? ''),
  }))

  return (
    <ShopOrdersView
      title="Website 🌐"
      caption="Orders from okmayaofficial.com (Shopify) · paid orders, less refunds · synced every morning"
      rows={rows}
      months={months}
      currency="MYR"
      money={money}
      statusOf={statusOf}
      today={todayISO()}
      toolbar={shopifyConfigured && <SyncNow source="shopify" label="🌐 Sync now" hint="Asking Shopify for the latest orders…" />}
      empty={
        !shopifyConfigured ? (
          <>
            The website isn&apos;t linked yet. Add <code>SHOPIFY_CLIENT_ID</code> and <code>SHOPIFY_CLIENT_SECRET</code> in
            Vercel (Shopify Dev Dashboard → your app → Settings), then redeploy.
          </>
        ) : (
          <>No website orders in the last two months yet — press <b>Sync now</b>, or wait for the 8:15am run.</>
        )
      }
    />
  )
}
